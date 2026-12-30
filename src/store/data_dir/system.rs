//! Where the person's config dir really is. The environment alone is not
//! believed: a run may be given a `HOME` of its own, and the live folders stay
//! where the system says they are.

use std::ffi::OsString;
use std::path::PathBuf;

use super::config_base;

/// Every place the person's config dir may be: by the system's record of the
/// user and by the environment. Empty, so that nothing is admitted, when the
/// system does not answer: the environment alone may name a made-up home.
pub(super) fn config_dirs(env: &dyn Fn(&str) -> Option<OsString>) -> Vec<PathBuf> {
    let get = |key: &str| env(key).filter(|v| !v.is_empty()).map(PathBuf::from);
    let Some(recorded) = recorded() else {
        return Vec::new();
    };
    config_base(&get).into_iter().chain([recorded]).collect()
}

#[cfg(unix)]
fn recorded() -> Option<PathBuf> {
    use std::ffi::CStr;
    use std::os::unix::ffi::OsStringExt;

    let mut buffer = vec![0; 16 * 1024];
    // SAFETY: `passwd` is plain data the call below fills in.
    let mut entry: libc::passwd = unsafe { std::mem::zeroed() };
    let mut found = std::ptr::null_mut();
    // SAFETY: every pointer is to a live local, and the length is the buffer's.
    let code = unsafe {
        libc::getpwuid_r(
            libc::getuid(),
            &mut entry,
            buffer.as_mut_ptr(),
            buffer.len(),
            &mut found,
        )
    };
    if code != 0 || found.is_null() || entry.pw_dir.is_null() {
        return None;
    }
    // SAFETY: on success `pw_dir` is a NUL-ended string inside `buffer`.
    let home = unsafe { CStr::from_ptr(entry.pw_dir) };
    let home = PathBuf::from(OsString::from_vec(home.to_bytes().to_vec()));
    if cfg!(target_os = "macos") {
        Some(home.join("Library/Application Support"))
    } else {
        Some(home.join(".config"))
    }
}

/// The known folder `RoamingAppData`, whatever `%APPDATA%` says.
#[cfg(windows)]
fn recorded() -> Option<PathBuf> {
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStringExt;

    #[repr(C)]
    struct Guid(u32, u16, u16, [u8; 8]);
    const ROAMING_APP_DATA: Guid = Guid(
        0x3EB6_85DB,
        0x65F9,
        0x4CF6,
        [0xA0, 0x3A, 0xE3, 0xEF, 0x65, 0x72, 0x9F, 0x3D],
    );

    #[link(name = "shell32")]
    extern "system" {
        fn SHGetKnownFolderPath(
            id: *const Guid,
            flags: u32,
            token: *mut c_void,
            path: *mut *mut u16,
        ) -> i32;
    }
    #[link(name = "ole32")]
    extern "system" {
        fn CoTaskMemFree(memory: *mut c_void);
    }

    let mut wide = std::ptr::null_mut();
    // SAFETY: the id and the out pointer are live; no token means this user.
    let result =
        unsafe { SHGetKnownFolderPath(&ROAMING_APP_DATA, 0, std::ptr::null_mut(), &mut wide) };
    let path = (result == 0 && !wide.is_null()).then(|| {
        // SAFETY: on success `wide` is a NUL-ended UTF-16 string.
        let text = unsafe {
            let length = (0..).take_while(|&i| *wide.add(i) != 0).count();
            std::slice::from_raw_parts(wide, length)
        };
        PathBuf::from(OsString::from_wide(text))
    });
    // SAFETY: the call's memory is freed once, also when it failed.
    unsafe { CoTaskMemFree(wide.cast()) };
    path
}
