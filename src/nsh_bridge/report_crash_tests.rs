//! The automatic report: how a crash is told from a clean start, what it carries,
//! and the switch that stops it. No request is made here.

use std::path::PathBuf;

use serde_json::json;

use super::{body, note_in, report_of, should_send, signature, Crash, Report, State, SPAN};

/// A folder of this run's own, so a test never reads the machine's state.
fn folder() -> PathBuf {
    let dir = std::env::temp_dir().join(format!("atlas-crash-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn log(dir: &std::path::Path, text: &str) -> PathBuf {
    let file = dir.join("app.log");
    std::fs::write(&file, text).unwrap();
    file
}

fn on() -> State {
    State {
        device_key: "0b5c9d2e-0000-4000-8000-000000000001".to_owned(),
        crash_reports: true,
        reported: String::new(),
    }
}

#[test]
fn a_panic_leaves_a_marker_the_next_start_reads_as_a_crash() {
    let dir = folder();
    note_in(
        &dir,
        "panic panicked at src/main.rs:12:5: no window\nbacktrace follows",
    );
    // The title is the first line of the panic, not the backtrace under it.
    let value: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(dir.join("crash.json")).unwrap()).unwrap();
    assert_eq!(
        value["title"],
        json!("panic panicked at src/main.rs:12:5: no window")
    );
    let crash = super::detect(&dir, None).expect("the marker is a crash");
    assert!(crash.title.contains("no window"), "{crash:?}");
    assert_eq!(crash.signature.len(), 16);
}

#[test]
fn a_clean_start_has_nothing_to_report() {
    let dir = folder();
    assert!(super::detect(&dir, None).is_none(), "no marker, no log");
}

#[test]
fn a_log_that_holds_a_panic_reads_as_a_crash() {
    let dir = folder();
    let file = log(
        &dir,
        "2025-01-05T10:00:00.000Z INFO atlas: start\n\
         2025-01-05T10:00:01.000Z ERROR atlas: panic panicked at src/app.rs:9:1: bad state\n\
         2025-01-05T10:00:02.000Z INFO atlas: start\n",
    );
    let crash = super::detect(&dir, Some(&file)).expect("the panic in the tail is a crash");
    assert!(crash.title.contains("bad state"), "{crash:?}");
}

#[test]
fn a_log_of_a_quiet_run_reads_as_nothing() {
    let dir = folder();
    let file = log(
        &dir,
        "2025-01-05T10:00:00.000Z INFO atlas: start\n\
         2025-01-05T10:05:00.000Z INFO atlas: quit\n",
    );
    assert!(super::detect(&dir, Some(&file)).is_none());
}

#[test]
fn the_crash_report_carries_the_id_and_no_logs_when_the_host_keeps_none() {
    let crash = Crash::of("panic panicked at src/main.rs:12:5: no window");
    let value = body(&report_of(&crash, None), Some("0b5c9d2e"));
    assert_eq!(value["app"], json!("atlas"));
    assert_eq!(value["kind"], json!("crash"));
    assert_eq!(
        value["title"],
        json!("panic panicked at src/main.rs:12:5: no window")
    );
    assert_eq!(
        value["description"],
        json!("Автоматический отчёт о сбое при запуске")
    );
    assert_eq!(value["meta"]["deviceKey"], json!("0b5c9d2e"));
    // No log file: nothing about logs at all, which the endpoint takes.
    assert!(value.get("logs").is_none(), "{value}");
}

#[test]
fn the_crash_report_attaches_an_hour_of_the_log_it_is_given() {
    let dir = folder();
    let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    let file = log(
        &dir,
        &format!("{now} ERROR atlas: panic panicked at src/main.rs:12:5: no window\n"),
    );
    let crash = Crash::of("panic panicked at src/main.rs:12:5: no window");
    let value = body(&report_of(&crash, Some(&file)), None);
    let logs = value["logs"].as_str().expect("the window is attached");
    assert!(logs.contains("no window"), "{logs}");
    // A machine without an id sends the rest of `meta` and no `deviceKey`.
    assert!(value["meta"].get("deviceKey").is_none(), "{value}");
    assert_eq!(
        report_of(&crash, Some(&file)).span,
        SPAN,
        "the crash window is an hour"
    );
}

#[test]
fn the_reports_do_not_go_out_with_the_switch_off() {
    let crash = Crash::of("panic panicked at src/main.rs:12:5: no window");
    let mut off = on();
    off.crash_reports = false;
    assert!(!should_send(&off, &crash));
    assert!(should_send(&on(), &crash));
}

#[test]
fn the_same_crash_is_not_reported_twice() {
    let crash = Crash::of("panic panicked at src/main.rs:12:5: no window");
    let mut reported = on();
    reported.reported = crash.signature.clone();
    assert!(!should_send(&reported, &crash));
    // Another panic is another report.
    assert!(should_send(
        &reported,
        &Crash::of("panic panicked elsewhere")
    ));
}

#[test]
fn the_id_of_the_installation_is_made_once_and_kept() {
    let dir = folder();
    let first = super::state(&dir).device_key;
    assert_eq!(first.len(), 36, "a v4 uuid: {first}");
    assert_eq!(super::state(&dir).device_key, first, "the same one after");
    let saved = std::fs::read_to_string(dir.join("report.json")).unwrap();
    assert!(saved.contains(&first), "{saved}");
    // A file from an older build keeps its id and takes the default switch.
    assert!(saved.contains("\"crashReports\": true"), "{saved}");
}

#[test]
fn the_switch_is_kept_between_starts() {
    let dir = folder();
    super::state(&dir);
    let mut off = super::state(&dir);
    off.crash_reports = false;
    super::save(&dir, &off);
    assert!(!super::state(&dir).crash_reports);
}

#[test]
fn a_parsed_crash_report_always_asks_for_an_hour() {
    let report = Report::parse(&json!({
        "kind": "crash",
        "title": "panic panicked",
        "window": "24h",
    }))
    .expect("crash is a kind");
    assert_eq!(report.kind, "crash");
    assert_eq!(report.span, SPAN);
}

#[test]
fn a_signature_is_the_same_for_the_same_words_and_not_for_others() {
    assert_eq!(signature("panic at once"), signature("panic at once"));
    assert_ne!(signature("panic at once"), signature("panic twice"));
}
