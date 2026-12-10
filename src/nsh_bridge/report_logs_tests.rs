//! What a report attaches and what it never attaches: the log window is the
//! lines of the last hour (or three, or a day), and the paths and addresses in
//! them are gone before the report leaves the machine.

use std::time::Duration;

use chrono::{TimeZone, Utc};

use super::{files, redact_with, window, MAX_BYTES};

/// A directory of this test's own: the log files are made here and read back.
fn directory(tag: &str) -> std::path::PathBuf {
    let path = std::env::temp_dir().join(format!("atlas-report-{tag}-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&path).expect("a directory for the log files");
    path
}

fn line(time: chrono::DateTime<Utc>, message: &str) -> String {
    format!(
        "{} INFO atlas: {message}\n",
        time.to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
    )
}

#[test]
fn the_window_keeps_the_lines_of_the_last_hour_only() {
    let now = Utc.with_ymd_and_hms(2026, 5, 6, 12, 0, 0).unwrap();
    let root = directory("window");
    let log = root.join("app.log");
    let text = [
        line(now - chrono::Duration::minutes(5), "свежая строка"),
        line(
            now - chrono::Duration::minutes(50),
            "строка в пределах часа",
        ),
        line(now - chrono::Duration::hours(2), "вчерашняя строка"),
    ]
    .concat();
    std::fs::write(&log, text).unwrap();

    let kept = window(&log, Duration::from_secs(3600), now);
    assert!(kept.contains("свежая строка"));
    assert!(kept.contains("строка в пределах часа"));
    assert!(!kept.contains("вчерашняя строка"), "{kept}");
}

#[test]
fn a_continuation_without_a_stamp_stays_with_its_record() {
    let now = Utc.with_ymd_and_hms(2026, 5, 6, 12, 0, 0).unwrap();
    let root = directory("continuation");
    let log = root.join("app.log");
    let text = format!(
        "{}{}{}",
        line(now - chrono::Duration::minutes(2), "паника"),
        "    stack backtrace:\n    0: atlas::main\n",
        line(now - chrono::Duration::hours(3), "старая строка"),
    );
    std::fs::write(&log, text).unwrap();

    let kept = window(&log, Duration::from_secs(3600), now);
    assert!(kept.contains("0: atlas::main"), "{kept}");
    assert!(!kept.contains("старая строка"), "{kept}");
}

#[test]
fn the_rolled_over_files_are_read_oldest_first() {
    let now = Utc.with_ymd_and_hms(2026, 5, 6, 12, 0, 0).unwrap();
    let root = directory("rolled");
    let log = root.join("app.log");
    std::fs::write(
        &log,
        line(now - chrono::Duration::minutes(1), "сегодняшняя"),
    )
    .unwrap();
    std::fs::write(
        root.join("app.1.log"),
        line(now - chrono::Duration::minutes(90), "предыдущая"),
    )
    .unwrap();
    std::fs::write(
        root.join("app.3.log"),
        line(now - chrono::Duration::hours(5), "позапрошлая"),
    )
    .unwrap();

    let kept = window(&log, Duration::from_secs(24 * 60 * 60), now);
    let previous = kept.find("предыдущая").expect("the rolled file is read");
    let today = kept.find("сегодняшняя").expect("the live file is read");
    assert!(previous < today, "{kept}");
    assert!(kept.contains("позапрошлая"), "{kept}");
}

#[test]
fn a_file_without_stamps_is_kept_whole_instead_of_read_as_empty() {
    let now = Utc.with_ymd_and_hms(2026, 5, 6, 12, 0, 0).unwrap();
    let root = directory("foreign");
    let log = root.join("app.log");
    std::fs::write(
        &log,
        "чужой формат: строка один\nчужой формат: строка два\n",
    )
    .unwrap();

    let kept = window(&log, Duration::from_secs(3600), now);
    assert!(kept.contains("строка один"), "{kept}");
    assert!(kept.contains("строка два"), "{kept}");
}

#[test]
fn a_window_larger_than_the_cap_keeps_its_newest_lines() {
    let now = Utc.with_ymd_and_hms(2026, 5, 6, 12, 0, 0).unwrap();
    let root = directory("cap");
    let log = root.join("app.log");
    let payload = "x".repeat(1024);
    let mut text = String::new();
    text.push_str(&line(now - chrono::Duration::minutes(30), "старое начало"));
    for _ in 0..(MAX_BYTES / 1024 + 40) {
        text.push_str(&line(now - chrono::Duration::minutes(1), &payload));
    }
    text.push_str(&line(now - chrono::Duration::seconds(1), "самый конец"));
    std::fs::write(&log, text).unwrap();

    let kept = window(&log, Duration::from_secs(3600), now);
    assert!(kept.len() <= MAX_BYTES, "{}", kept.len());
    assert!(kept.contains("самый конец"), "the tail is what survives");
    assert!(!kept.contains("старое начало"));
}

#[test]
fn a_missing_log_file_attaches_nothing() {
    let now = Utc.with_ymd_and_hms(2026, 5, 6, 12, 0, 0).unwrap();
    let root = directory("missing");
    let kept = window(&root.join("app.log"), Duration::from_secs(3600), now);
    assert!(kept.is_empty());
}

#[test]
fn the_home_directory_becomes_a_tilde() {
    let homes = vec!["/Users/jack".to_owned()];
    let text = "error: /Users/jack/Library/Mundus/engine.lock.json unreadable";
    assert_eq!(
        redact_with(text, &homes),
        "error: ~/Library/Mundus/engine.lock.json unreadable"
    );
}

#[test]
fn a_windows_home_becomes_a_tilde_too() {
    let homes = vec![r"C:\Users\jack".to_owned()];
    let text = r"open C:\Users\jack\AppData\Roaming\Mundus failed";
    assert_eq!(
        redact_with(text, &homes),
        r"open ~\AppData\Roaming\Mundus failed"
    );
}

#[test]
fn addresses_are_replaced_and_clock_times_are_not() {
    let text = "connection to 192.168.1.42 refused at 12:30:05, retry in 5 s";
    assert_eq!(
        redact_with(text, &[]),
        "connection to <ip> refused at 12:30:05, retry in 5 s"
    );
}

#[test]
fn a_bracketed_ipv6_address_is_replaced() {
    let text = "listen on [::1]:8123 and [2001:db8::1]:443";
    assert_eq!(redact_with(text, &[]), "listen on <ip>:8123 and <ip>:443");
}

#[test]
fn a_version_number_is_not_an_address() {
    let text = "atlas 0.0.4 against engine api 1.2.3";
    assert_eq!(redact_with(text, &[]), text);
}

#[test]
fn the_rolled_files_are_the_ones_beside_the_live_one() {
    let log = std::path::Path::new("/tmp/atlas/logs/app.log");
    let names: Vec<String> = files(log)
        .iter()
        .map(|file| file.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    assert_eq!(
        names,
        vec!["app.3.log", "app.2.log", "app.1.log", "app.log"],
        "oldest first, the live file last"
    );
}
