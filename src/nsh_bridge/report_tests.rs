//! What a report says about itself: the fields of `meta`, the words, the log
//! window with the paths and addresses taken out, and how the endpoint's answer
//! reads back to the screen. The request itself is not made here.

use std::{path::PathBuf, time::Duration};

use serde_json::json;

use super::send::{ingest_log_line, refusal_detail};
use super::{body, filed, Report};

fn report(log_file: Option<PathBuf>) -> Report {
    Report {
        request_id: Some("report-7".to_owned()),
        kind: "bug",
        title: "окно не открывается".to_owned(),
        description: "после обновления".to_owned(),
        span: Duration::from_secs(60 * 60),
        log_file,
    }
}

#[test]
fn the_body_names_the_app_the_kind_and_the_build() {
    let value = body(&report(None), None);
    assert_eq!(value["app"], json!("atlas"));
    assert_eq!(value["kind"], json!("bug"));
    assert_eq!(value["title"], json!("окно не открывается"));
    assert_eq!(value["description"], json!("после обновления"));
    assert_eq!(value["meta"]["version"], json!(env!("CARGO_PKG_VERSION")));
    assert_eq!(value["meta"]["os"], json!(std::env::consts::OS));
    assert_eq!(value["meta"]["arch"], json!(std::env::consts::ARCH));
    assert!(matches!(
        value["meta"]["channel"].as_str(),
        Some("stable") | Some("nightly")
    ));
    // No log file: the body carries no `logs` at all, which the endpoint takes.
    assert!(value.get("logs").is_none(), "{value}");
}

#[test]
fn the_logs_go_out_with_the_home_directory_and_the_addresses_cut_out() {
    let home = std::env::var("HOME").unwrap_or_else(|_| "/home/jack".to_owned());
    let directory =
        std::env::temp_dir().join(format!("atlas-report-body-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&directory).unwrap();
    let log = directory.join("app.log");
    let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    std::fs::write(
        &log,
        format!(
            "{now} ERROR atlas: open {home}/Library/Mundus/engine.lock.json failed\n\
             {now} INFO atlas: connecting to 192.168.1.7:4310\n"
        ),
    )
    .unwrap();

    let value = body(&report(Some(log)), None);
    let logs = value["logs"].as_str().expect("the window is attached");
    assert!(logs.contains("engine.lock.json failed"), "{logs}");
    assert!(!logs.contains(home.as_str()), "{logs}");
    assert!(logs.contains("~/Library/Mundus"), "{logs}");
    assert!(logs.contains("<ip>"), "{logs}");
    assert!(!logs.contains("192.168.1.7"), "{logs}");
}

#[test]
fn a_path_pasted_into_the_description_is_cut_out_too() {
    let home = std::env::var("HOME").unwrap_or_else(|_| "/home/jack".to_owned());
    let mut report = report(None);
    report.description = format!("падает на {home}/Mundus/app.log");
    let value = body(&report, None);
    assert_eq!(value["description"], json!("падает на ~/Mundus/app.log"));
}

#[test]
fn a_filed_ticket_reads_back_with_its_identifier_and_url() {
    let answer = filed(
        &json!({
            "ok": true,
            "deduplicated": false,
            "issue": {
                "identifier": "ATL-19",
                "url": "https://linear.app/mundus/issue/ATL-19",
            },
        }),
        Some("report-7"),
    );
    assert_eq!(answer["requestId"], json!("report-7"));
    assert_eq!(answer["ok"], json!(true));
    assert_eq!(answer["deduplicated"], json!(false));
    assert_eq!(answer["identifier"], json!("ATL-19"));
    assert_eq!(
        answer["url"],
        json!("https://linear.app/mundus/issue/ATL-19")
    );
}

#[test]
fn a_repeated_report_says_so() {
    let answer = filed(&json!({ "ok": true, "deduplicated": true }), None);
    assert_eq!(answer["deduplicated"], json!(true));
    assert_eq!(answer["requestId"], json!(null));
    assert_eq!(answer["identifier"], json!(""));
}

#[test]
fn a_refusal_reaches_the_app_log_with_its_detail() {
    // The answer of 11 Dec 2026: the screen showed `create_failed` alone.
    let body = r#"{"ok":false,"error":"create_failed","detail":"Error: linear: 403"}"#;
    let line = ingest_log_line(502, body);
    assert!(line.starts_with("[atlas-report] ingest failed: "), "{line}");
    assert!(line.contains("502"), "{line}");
    assert!(line.contains("create_failed"), "{line}");
    assert!(line.contains("Error: linear: 403"), "{line}");
    // The screen keeps what it always showed: `error`, and nothing more.
    assert_eq!(
        refusal_detail(body).as_deref(),
        Some("create_failed"),
        "{line}"
    );
}

#[test]
fn a_refusal_without_a_detail_logs_the_whole_body() {
    let body = r#"{"ok":false,"error":"rate_limited"}"#;
    let line = ingest_log_line(429, body);
    assert!(line.contains("429"), "{line}");
    assert!(line.contains("rate_limited"), "{line}");
    assert_eq!(refusal_detail(body).as_deref(), Some("rate_limited"));

    // An empty or unparsable body is a status and nothing else.
    assert_eq!(
        ingest_log_line(502, "  \n"),
        "[atlas-report] ingest failed: 502"
    );
    assert_eq!(refusal_detail("502 Bad Gateway"), None);
}

#[test]
fn a_report_without_a_title_or_a_known_kind_is_dropped() {
    assert!(Report::parse(&json!({ "kind": "bug", "title": "   " })).is_none());
    assert!(Report::parse(&json!({ "kind": "idea", "title": "окно" })).is_none());
    assert!(Report::parse(&json!({ "title": "окно" })).is_none());
    assert!(Report::parse(&json!({ "kind": "feature", "title": "окно" })).is_some());
}

#[test]
fn the_window_name_selects_the_span_it_says() {
    let span = |value: &serde_json::Value| Report::parse(value).unwrap().span;
    assert_eq!(
        span(&json!({ "kind": "bug", "title": "окно" })),
        Duration::from_secs(60 * 60),
        "an hour when the screen says nothing"
    );
    assert_eq!(
        span(&json!({ "kind": "bug", "title": "окно", "window": "3h" })),
        Duration::from_secs(3 * 60 * 60)
    );
    assert_eq!(
        span(&json!({ "kind": "bug", "title": "окно", "window": "24h" })),
        Duration::from_secs(24 * 60 * 60)
    );
}

#[test]
fn an_empty_log_path_means_no_logs() {
    let report = Report::parse(&json!({
        "kind": "bug",
        "title": "окно",
        "logFile": "",
    }))
    .unwrap();
    assert!(report.log_file.is_none());
}
