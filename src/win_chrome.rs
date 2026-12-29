//! Native actions for Atlas's custom window controls. Empty drag regions start
//! a system move on Windows and use GPUI's window move elsewhere.
use gpui::Window;

use crate::leave;

#[cfg(windows)]
pub(crate) fn trace(message: &str) {
    use std::io::Write;
    // The app's own logs folder (beside app.log), not a hardcoded dev path.
    let Some(dir) =
        crate::logging::directory(&|key| std::env::var_os(key).map(std::path::PathBuf::from))
    else {
        return;
    };
    let line = format!("{:?} {message}\n", std::time::SystemTime::now());
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("atlas-life.log"))
    {
        let _ = file.write_all(line.as_bytes());
    }
}

#[cfg(not(windows))]
pub(crate) fn trace(_message: &str) {}

pub(crate) fn drag(window: &Window) {
    trace("drag");
    #[cfg(windows)]
    drag_windows(window);
    #[cfg(not(windows))]
    window.start_window_move();
}

pub(crate) fn titlebar_double_click(window: &Window) {
    #[cfg(target_os = "macos")]
    window.titlebar_double_click();
    #[cfg(not(target_os = "macos"))]
    toggle_zoom(window);
}

pub(crate) fn toggle_zoom(window: &Window) {
    #[cfg(windows)]
    zoom_windows(window);
    #[cfg(not(windows))]
    window.zoom_window();
}

/// Moves and sizes the window in logical pixels. A maximized window is
/// restored first, otherwise the size is applied to the maximized frame.
pub(crate) fn place_window(window: &mut Window, x: f32, y: f32, width: f32, height: f32) {
    if window.is_maximized() {
        restore_window(window);
    }
    move_origin(window, x, y);
    window.resize(gpui::size(gpui::px(width), gpui::px(height)));
}

pub(crate) fn maximize_window(window: &Window) {
    #[cfg(windows)]
    show(window, SW_MAXIMIZE);
    #[cfg(not(windows))]
    {
        let _ = window;
    }
}

fn restore_window(window: &Window) {
    #[cfg(windows)]
    show(window, SW_RESTORE);
    #[cfg(not(windows))]
    {
        let _ = window;
    }
}

pub(crate) fn request_close(window: &mut Window) {
    trace("request_close");
    // `remove_window` takes the window down without the should-close handlers,
    // and a posted WM_CLOSE never reaches them on this GPUI build: unsaved text
    // is asked about here.
    if leave::ask(leave::Way::Window) == leave::Answer::Now {
        window.remove_window();
    }
}

/// Keeps one Atlas window: a second launch focuses the running window and
/// exits instead of stacking another one on top of it (two windows look like
/// two sets of title-bar controls). `ATLAS_ALLOW_MULTIPLE=1` opts out.
///
/// The name is scoped to this executable, so an installed Atlas and a debug
/// build do not fight over it.
pub(crate) fn claim_single_instance() -> bool {
    if std::env::var("ATLAS_ALLOW_MULTIPLE").is_ok() {
        return true;
    }
    #[cfg(windows)]
    {
        windows_instance::claim()
    }
    #[cfg(not(windows))]
    {
        true
    }
}

#[cfg(windows)]
mod windows_instance {
    use std::ffi::c_void;

    const ERROR_ALREADY_EXISTS: u32 = 183;
    const SW_RESTORE: i32 = 9;

    fn mutex_name() -> Vec<u16> {
        // One mutex per executable: a debug build and an installed one are
        // different apps for this purpose.
        let path = std::env::current_exe()
            .map(|path| path.to_string_lossy().to_lowercase())
            .unwrap_or_else(|_| "atlas".into());
        let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
        for byte in path.as_bytes() {
            hash ^= u64::from(*byte);
            hash = hash.wrapping_mul(0x100_0000_01b3);
        }
        let mut name: Vec<u16> = format!("Local\\MundusAtlas-{hash:016x}")
            .encode_utf16()
            .collect();
        name.push(0);
        name
    }

    fn title() -> Vec<u16> {
        let mut title: Vec<u16> = "Atlas".encode_utf16().collect();
        title.push(0);
        title
    }

    pub(super) fn claim() -> bool {
        let name = mutex_name();
        // SAFETY: every handle comes from these same Win32 calls and is checked
        // for null before use; the mutex name and window title are
        // null-terminated UTF-16 buffers that outlive the calls; the mutex
        // handle is intentionally never closed — it stays open for the life of
        // the process, which is the single-instance semantics.
        unsafe {
            let handle = CreateMutexW(std::ptr::null_mut(), 0, name.as_ptr());
            if handle.is_null() {
                return true;
            }
            if GetLastError() != ERROR_ALREADY_EXISTS {
                // Stays open for the life of the process, which is the point.
                return true;
            }
            let window = FindWindowW(std::ptr::null(), title().as_ptr());
            if !window.is_null() {
                ShowWindowAsync(window, SW_RESTORE);
                SetForegroundWindow(window);
            }
            false
        }
    }

    unsafe extern "system" {
        fn CreateMutexW(attributes: *mut c_void, owner: i32, name: *const u16) -> *mut c_void;
        fn GetLastError() -> u32;
        fn FindWindowW(class: *const u16, window: *const u16) -> *mut c_void;
        fn ShowWindowAsync(window: *mut c_void, command: i32) -> i32;
        fn SetForegroundWindow(window: *mut c_void) -> i32;
    }
}

#[cfg(windows)]
fn hwnd(window: &Window) -> Option<*mut std::ffi::c_void> {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    match HasWindowHandle::window_handle(window).ok()?.as_raw() {
        RawWindowHandle::Win32(handle) => Some(handle.hwnd.get() as *mut std::ffi::c_void),
        _ => None,
    }
}

#[cfg(windows)]
fn drag_windows(window: &Window) {
    let Some(hwnd) = hwnd(window) else {
        trace("drag: no window handle");
        return;
    };
    // SAFETY: `hwnd` is the live GPUI window's raw handle (null-checked above);
    // ReleaseCapture takes no arguments and PostMessageW only the handle and
    // plain message values, so no pointer outlives its owner.
    unsafe {
        let released = ReleaseCapture();
        let posted = PostMessageW(hwnd, WM_SYSCOMMAND, SC_MOVE | HTCAPTION, 0);
        trace(&format!("drag: release={released} posted={posted}"));
    }
}

#[cfg(windows)]
fn zoom_windows(window: &Window) {
    let Some(hwnd) = hwnd(window) else {
        return;
    };
    let command = if window.is_maximized() {
        SW_RESTORE
    } else {
        SW_MAXIMIZE
    };
    // SAFETY: `hwnd` is the live GPUI window's raw handle (null-checked above);
    // ShowWindowAsync takes only the handle and a plain show command.
    unsafe {
        ShowWindowAsync(hwnd, command);
    }
}

#[cfg(windows)]
fn move_origin(window: &Window, x: f32, y: f32) {
    let Some(hwnd) = hwnd(window) else {
        return;
    };
    let scale = window.scale_factor();
    let x = (x * scale).round() as i32;
    let y = (y * scale).round() as i32;
    // SAFETY: `hwnd` is the live GPUI window's raw handle (null-checked above);
    // the insert-after handle is null, which SWP_NOZORDER ignores, and every
    // other argument is a plain value.
    unsafe {
        SetWindowPos(
            hwnd,
            std::ptr::null_mut(),
            x,
            y,
            0,
            0,
            SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }
}

#[cfg(not(windows))]
fn move_origin(window: &Window, x: f32, y: f32) {
    let _ = (window, x, y);
}

#[cfg(windows)]
fn show(window: &Window, command: i32) {
    let Some(hwnd) = hwnd(window) else {
        return;
    };
    // SAFETY: `hwnd` is the live GPUI window's raw handle (null-checked above);
    // ShowWindow takes only the handle and a plain show command.
    unsafe {
        ShowWindow(hwnd, command);
    }
}

#[cfg(windows)]
const WM_SYSCOMMAND: u32 = 0x0112;
#[cfg(windows)]
const SC_MOVE: usize = 0xF010;
#[cfg(windows)]
const HTCAPTION: usize = 2;
#[cfg(windows)]
const SW_MAXIMIZE: i32 = 3;
#[cfg(windows)]
const SW_RESTORE: i32 = 9;

#[cfg(windows)]
const SWP_NOSIZE: u32 = 0x0001;
#[cfg(windows)]
const SWP_NOZORDER: u32 = 0x0004;
#[cfg(windows)]
const SWP_NOACTIVATE: u32 = 0x0010;

#[cfg(windows)]
unsafe extern "system" {
    fn ReleaseCapture() -> i32;
    fn PostMessageW(hwnd: *mut std::ffi::c_void, msg: u32, wparam: usize, lparam: isize) -> i32;
    fn ShowWindowAsync(hwnd: *mut std::ffi::c_void, cmd: i32) -> i32;
    fn ShowWindow(hwnd: *mut std::ffi::c_void, cmd: i32) -> i32;
    fn SetWindowPos(
        hwnd: *mut std::ffi::c_void,
        insert_after: *mut std::ffi::c_void,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        flags: u32,
    ) -> i32;
}
