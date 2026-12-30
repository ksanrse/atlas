//! The crash the previous run left behind, and the report the next start sends
//! about it by itself.
//!
//! A panic leaves a marker in the app's own folder; a host that keeps a log file
//! (`process.logFile`) and no marker is read by its log instead, where a Rust
//! panic is the line that ends the file. The report is the `crash` kind of
//! `report.rs`: the same body, one hour of the log when there is a log at all,
//! and the words «Автоматический отчёт о сбое при запуске».
//!
//! The folder is the app's own (`<config>/Atlas`) and not the Engine's: a crash
//! report matters most when the Engine is the thing that broke. It holds the
//! switch («Автоматически отправлять отчёты о сбоях», on until it is turned off),
//! an id made once for this installation — the endpoint rate-limits a device by
//! it and never asks who the person is — and the signature of the crash last
//! reported, so the same one does not go out twice. The check runs on its own
//! thread: nothing about a report may hold the window up.

use std::{
    path::{Path, PathBuf},
    thread,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use super::{body, logs, send::post, Report};

/// The app's own folder beside the Engine's data dir (`crate::brand::FOLDER`):
/// the same one the rolling log sits in (`crate::logging`).
const FOLDER: &str = crate::brand::FOLDER;
/// The id of this installation, the switch and the crash last reported.
const STATE: &str = "report.json";
/// What the panic hook leaves for the next start.
const MARKER: &str = "crash.json";

/// The words an automatic report carries.
const DESCRIPTION: &str = "Автоматический отчёт о сбое при запуске";

/// A crash's title, cut to what a ticket line reads.
const TITLE_BYTES: usize = 160;

/// The window the automatic report attaches: a crash at start is the end of the
/// log, so an hour carries the way up to it.
const SPAN: Duration = Duration::from_secs(60 * 60);

fn enabled() -> bool {
    true
}

/// What the app keeps about the reports on this machine.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct State {
    /// An id made for this installation and kept: not an address, not a host
    /// name, and nothing that names the person.
    #[serde(default)]
    device_key: String,
    /// «Автоматически отправлять отчёты о сбоях».
    #[serde(default = "enabled")]
    crash_reports: bool,
    /// The signature of the crash last reported from here.
    #[serde(default)]
    reported: String,
}

impl Default for State {
    fn default() -> Self {
        Self {
            device_key: String::new(),
            crash_reports: true,
            reported: String::new(),
        }
    }
}

/// A crash as a report carries it: the first line of the panic, and what tells it
/// from another.
#[derive(Clone, Debug, PartialEq)]
struct Crash {
    title: String,
    signature: String,
}

impl Crash {
    fn of(line: &str) -> Crash {
        let title = cut(line.trim());
        Crash {
            signature: signature(&title),
            title,
        }
    }
}

/// The switch as the settings screen reads it: on until the file says otherwise,
/// and on a machine with no config dir at all.
pub(super) fn settings() -> Value {
    let state = folder().map(|dir| state(&dir)).unwrap_or_default();
    json!({ "crashReports": state.crash_reports })
}

/// The switch's new value, kept for the next start.
pub(super) fn set_enabled(enabled: bool) {
    let Some(dir) = folder() else {
        return;
    };
    let mut state = state(&dir);
    state.crash_reports = enabled;
    save(&dir, &state);
}

/// The anonymous id of this installation, `None` when there is nowhere to keep
/// it: a report then goes without one, which the endpoint takes.
pub(super) fn device_key() -> Option<String> {
    let dir = folder()?;
    let key = state(&dir).device_key;
    (!key.is_empty()).then_some(key)
}

/// What the panic hook leaves behind: the crash the next start reports.
pub(crate) fn note(message: &str) {
    if let Some(dir) = folder() {
        note_in(&dir, message);
    }
}

/// A start's own look at the crash the previous one left behind, on its own
/// thread.
pub(super) fn check(log_file: Option<PathBuf>) {
    thread::spawn(move || start(log_file.as_deref()));
}

/// The check itself: the crash, the switch, the endpoint.
fn start(log_file: Option<&Path>) {
    let Some(dir) = folder() else {
        return;
    };
    let Some(crash) = detect(&dir, log_file) else {
        return;
    };
    let marker = dir.join(MARKER);
    let mut state = state(&dir);
    if !should_send(&state, &crash) {
        // Turned off, or already reported: the marker goes too, so a crash from
        // months ago is not filed the day the switch comes back on.
        let _ = std::fs::remove_file(&marker);
        return;
    }
    if send(&crash, log_file, &state.device_key) {
        state.reported = crash.signature;
        save(&dir, &state);
        let _ = std::fs::remove_file(&marker);
    }
    // A report that did not reach the endpoint keeps the marker: the next start
    // tries again, and the endpoint's own rate limit bounds it.
}

/// Whether `crash` goes out at all: not with the reports turned off, and not when
/// this very crash was already reported from here.
fn should_send(state: &State, crash: &Crash) -> bool {
    state.crash_reports && state.reported != crash.signature
}

/// The crash the previous run left behind: the marker the panic hook wrote, or —
/// for a host that keeps a log and no marker — a log that holds a panic. `None`
/// when the run before ended the way it should have.
fn detect(dir: &Path, log_file: Option<&Path>) -> Option<Crash> {
    if let Some(crash) = marker(dir) {
        return Some(crash);
    }
    Some(Crash::of(&crash_line(log_file?)?))
}

/// The newest line of the log that reads like a crash. A start's own first lines
/// are in the log by the time the check runs, so the crash is looked for in the
/// tail instead of being required to be its very last line.
fn crash_line(log_file: &Path) -> Option<String> {
    logs::newest(log_file)
        .lines()
        .rev()
        .find(|line| reads_like_crash(line))
        .map(|line| line.trim().to_owned())
}

/// A line a crash leaves in a log: a Rust panic. Only that word is trusted —
/// `abort` also ends TCP connections, and a report about one helps nobody.
fn reads_like_crash(line: &str) -> bool {
    line.to_ascii_lowercase().contains("panic")
}

/// The marker a panic wrote, `None` when there is none to read.
fn marker(dir: &Path) -> Option<Crash> {
    let text = std::fs::read_to_string(dir.join(MARKER)).ok()?;
    let value: Value = serde_json::from_str(&text).ok()?;
    let title = value.get("title").and_then(Value::as_str)?.trim();
    if title.is_empty() {
        return None;
    }
    let signature = value
        .get("signature")
        .and_then(Value::as_str)
        .filter(|hash| !hash.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| signature(title));
    Some(Crash {
        title: title.to_owned(),
        signature,
    })
}

/// The marker `message` writes: the first line of the panic, and its signature.
fn note_in(dir: &Path, message: &str) {
    let line = message.lines().next().unwrap_or_default().trim();
    if line.is_empty() {
        return;
    }
    let crash = Crash::of(line);
    let marker = json!({ "title": crash.title, "signature": crash.signature });
    write(&dir.join(MARKER), &marker.to_string());
}

/// The report `crash` makes, with an hour of `log_file` when the host keeps one
/// and nothing but the words when it does not.
fn report_of(crash: &Crash, log_file: Option<&Path>) -> Report {
    Report {
        request_id: None,
        kind: "crash",
        title: crash.title.clone(),
        description: DESCRIPTION.to_owned(),
        span: SPAN,
        log_file: log_file.map(Path::to_path_buf),
    }
}

/// `crash` to the endpoint, `true` when it was filed.
fn send(crash: &Crash, log_file: Option<&Path>, device_key: &str) -> bool {
    post(&body(&report_of(crash, log_file), Some(device_key))).is_ok()
}

/// The folder the app keeps its own files in, `None` on a machine that names no
/// config dir at all.
fn folder() -> Option<PathBuf> {
    let get = |key: &str| std::env::var_os(key).map(PathBuf::from);
    let base = crate::store::data_dir::config_base(&get)?;
    let guard = crate::store::data_dir::Guard::this_build();
    Some(guard.admit(base.join(FOLDER)).ok()?.path().to_path_buf())
}

/// The state the folder holds, the defaults when the file is not there yet. The
/// id of the installation is made here, once, and written back.
fn state(dir: &Path) -> State {
    let mut state: State = std::fs::read_to_string(dir.join(STATE))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    if state.device_key.is_empty() {
        state.device_key = uuid::Uuid::new_v4().to_string();
        save(dir, &state);
    }
    state
}

fn save(dir: &Path, state: &State) {
    if let Ok(text) = serde_json::to_string_pretty(state) {
        write(&dir.join(STATE), &text);
    }
}

/// `text` to `path`, the folder made when it is not there yet. Best effort: the
/// panic hook writes here, and a hook that panics ends the process.
fn write(path: &Path, text: &str) {
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(path, text);
}

/// `line` cut to [`TITLE_BYTES`] on a character boundary.
fn cut(line: &str) -> String {
    if line.len() <= TITLE_BYTES {
        return line.to_owned();
    }
    let mut end = TITLE_BYTES;
    while end > 0 && !line.is_char_boundary(end) {
        end -= 1;
    }
    line[..end].to_owned()
}

/// FNV-1a of the words: the same panic reads the same, and another does not.
fn signature(text: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in text.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{hash:016x}")
}

#[cfg(test)]
#[path = "report_crash_tests.rs"]
mod tests;
