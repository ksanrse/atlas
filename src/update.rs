//! Search, download and prepare the next Atlas on the way out.
//!
//! This file starts and ends a search: the screen asks, `nsh/updater` does the
//! work. The package's manifest URL, its key and its channels come from
//! `nsh-updater.json`, which the release lays beside the executable, and the
//! engine's HTTP stack carries every request. Atlas adds three things a host
//! of an embedded screen must do itself: hand the file to the engine, wait for
//! the instance an update replaced, and start the new version once this one
//! has exited.

use std::{
    env,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};

/// Whether this run starts the app again when it ends: the person pressed
/// "Обновить и перезапустить". A plain quit leaves it false, and the update
/// waits for the next start.
static RELAUNCH: AtomicBool = AtomicBool::new(false);

/// Whether the work of a quit has run: an update installs once, and a quit
/// reaches this file more than once on some platforms.
static FINISHED: AtomicBool = AtomicBool::new(false);

/// Where the release put the update file: `nsh/assets/nsh-updater.json` in the
/// app's resources, which is the file the installer compares byte for byte
/// before it replaces anything (a mismatch means an update meant for another
/// build).
fn config_path() -> Option<PathBuf> {
    let exe = env::current_exe().ok()?;
    Some(
        resources(exe.parent()?)
            .join("nsh")
            .join("assets")
            .join("nsh-updater.json"),
    )
}

/// The directory an app's package keeps its resources in, given the directory
/// its executable sits in: `Contents/Resources` inside a bundle on macOS, and
/// the executable's own directory elsewhere.
fn resources(exe_dir: &Path) -> PathBuf {
    // `<app>.app/Contents/MacOS/<exe>`: the resources live beside `MacOS`.
    #[cfg(target_os = "macos")]
    match exe_dir.parent() {
        Some(contents) if exe_dir.file_name() == Some("MacOS".as_ref()) => {
            contents.join("Resources")
        }
        _ => exe_dir.to_owned(),
    }
    #[cfg(not(target_os = "macos"))]
    exe_dir.to_owned()
}

/// The update file, as the release wrote it; nothing for a development run,
/// which has no package around it.
pub(crate) fn config() -> Option<Vec<u8>> {
    std::fs::read(config_path()?).ok()
}

/// Remembers that this run starts the app again as it ends.
pub(crate) fn request_relaunch() {
    RELAUNCH.store(true, Ordering::SeqCst);
}

/// The person stayed: a later quit is a plain one.
pub(crate) fn cancel_relaunch() {
    RELAUNCH.store(false, Ordering::SeqCst);
}

/// Finishes what the update prepared: an update staged by `installOnQuit`
/// moves into place now, and then the app starts again, when the person asked
/// for that.
///
/// A quit runs this through [`nsh_core::restart::run_at_exit`]'s host, which is
/// `app.on_app_quit`: on macOS the app quits through AppKit, and the code that
/// follows `app.run` never runs there. The guard keeps a second call from
/// installing the same update again.
pub(crate) fn finish_exit() {
    if FINISHED.swap(true, Ordering::SeqCst) {
        return;
    }
    nsh_core::restart::run_at_exit();
    if !RELAUNCH.swap(false, Ordering::SeqCst) {
        return;
    }
    if let Err(error) = nsh_core::restart::spawn_after_exit() {
        eprintln!("atlas: cannot start the new version: {error}");
    }
}

/// Waits for the instance an update replaced, before this one takes the
/// single-instance lock: two Atlas windows would fight for the same mutex, and
/// the younger one would exit at once.
///
/// On macOS and Linux a shell waits instead, so this does nothing.
pub(crate) fn wait_for_replaced_process() {
    #[cfg(windows)]
    {
        let Some(pid) = nsh_core::restart::wait_for_pid() else {
            return;
        };
        // The variable belongs to this start alone: a program Atlas starts must
        // not wait for a process that is long gone.
        // SAFETY: this runs once at startup (src/main.rs calls
        // `wait_for_replaced_process` before the app and its threads exist), so
        // no other thread reads the process environment while it is removed.
        unsafe { env::remove_var(nsh_core::restart::WAIT_FOR_ENV) };
        wait_for_pid(pid);
    }
}

/// Blocks until process `pid` is gone, for no longer than the update allows.
#[cfg(windows)]
fn wait_for_pid(pid: u32) {
    use std::{ffi::c_void, time::Instant};

    const SYNCHRONIZE: u32 = 0x0010_0000;
    const WAIT_TIMEOUT: u32 = 258;
    const POLL: std::time::Duration = std::time::Duration::from_millis(50);

    unsafe extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
        fn WaitForSingleObject(handle: *mut c_void, millis: u32) -> u32;
        fn CloseHandle(handle: *mut c_void) -> i32;
    }
    let started = Instant::now();
    // The handle is opened again on every turn: the process may be exiting, and
    // an open handle keeps a zombie until it is closed.
    while started.elapsed() < nsh_core::restart::WAIT_LIMIT {
        // SAFETY: `pid` is the previous Atlas process, read from this run's own
        // launcher variable; SYNCHRONIZE is wait-only access, and a null handle
        // (process already gone) is checked right below.
        let handle = unsafe { OpenProcess(SYNCHRONIZE, 0, pid) };
        if handle.is_null() {
            return;
        }
        let spent = u32::try_from(started.elapsed().as_millis()).unwrap_or(u32::MAX);
        let left = nsh_core::restart::WAIT_LIMIT
            .as_millis()
            .saturating_sub(u128::from(spent));
        // SAFETY: `handle` is the live SYNCHRONIZE handle from OpenProcess
        // above; the timeout is bounded by WAIT_LIMIT.
        let status = unsafe { WaitForSingleObject(handle, u32::try_from(left).unwrap_or(0)) };
        // SAFETY: `handle` was opened above and is closed exactly once per turn.
        unsafe { CloseHandle(handle) };
        if status != WAIT_TIMEOUT {
            return;
        }
        std::thread::sleep(POLL);
    }
}

#[cfg(test)]
mod tests {
    use super::{config_path, resources};
    use std::path::Path;

    #[test]
    fn the_update_file_lives_among_the_resources() {
        let path = config_path().expect("a path beside the running executable");
        assert!(path.ends_with("nsh/assets/nsh-updater.json"), "{path:?}");
    }

    #[test]
    fn a_bundle_keeps_its_resources_beside_macos() {
        let resources = resources(Path::new("/Applications/Atlas.app/Contents/MacOS"));
        #[cfg(target_os = "macos")]
        assert_eq!(
            resources,
            Path::new("/Applications/Atlas.app/Contents/Resources")
        );
        // Anywhere else — the archive an update unpacks, a development build —
        // the files sit next to the executable.
        #[cfg(not(target_os = "macos"))]
        assert_eq!(
            resources,
            Path::new("/Applications/Atlas.app/Contents/MacOS")
        );
    }
}
