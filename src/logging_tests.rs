use std::path::{Path, PathBuf};

use super::{directory, install_in};

/// A fresh directory under the system's temporary one.
fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("atlas-logging-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
}

#[test]
fn the_log_lives_in_the_apps_own_folder() {
    // Every name the config dir is read from answers, so the test asks the shape
    // of the path rather than which of them `config_base` took on this OS.
    let dir = directory(&|_| Some(PathBuf::from("/cfg"))).expect("a config dir");
    assert!(dir.ends_with(Path::new(crate::brand::FOLDER).join("logs")));
}

#[test]
fn a_machine_without_a_config_dir_keeps_no_file() {
    assert_eq!(directory(&|_| None), None);
}

#[test]
fn install_writes_the_log_and_points_the_screens_at_it() {
    let dir = temp_dir("install");
    // The process's one logger: whatever the order the tests run in, this is the
    // call that puts it in place, and a second one could only answer `false`.
    assert!(install_in(Some(dir.join("logs"))));

    let file = nsh_core::log_file::path().expect("process.logFile");
    assert_eq!(file, dir.join("logs").join("app.log"));

    // A panic is what the logger always writes, whatever the filter: the line a
    // crash report is read from (`nsh_bridge/report_crash.rs`).
    let message = "atlas logging test panic";
    let panicked = std::panic::catch_unwind(|| panic!("{message}"));
    assert!(panicked.is_err());

    let text = std::fs::read_to_string(file).expect("the log file a panic wrote");
    // The record's first line, which is the one a crash report is read from: the
    // message itself continues it, the way Rust's own hook prints a panic.
    assert!(text.contains(message));
    let line = text
        .lines()
        .find(|line| line.contains(" ERROR panic: "))
        .expect("the panic's record");
    // The report reads a line's own time as its first token (`report_logs.rs`),
    // so a line without one would be filtered out of every window.
    let stamp = line.split(' ').next().expect("a timestamp");
    assert!(stamp.ends_with('Z'));
    assert!(chrono::DateTime::parse_from_rfc3339(stamp).is_ok());

    let _ = std::fs::remove_dir_all(dir);
}
