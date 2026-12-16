//! `atlas.report`: «Сообщить об ошибке» and «Предложить идею» from Settings.
//!
//! The screen owns what the person wrote and how much log to attach; this file
//! owns everything the screen cannot know — the lines of the rolling log, the
//! version and the platform, the anonymizing, and the one request to the
//! ingest endpoint. The answer is the created Linear ticket (or the server's
//! reason) and goes back to the screen as the `report` event.
//!
//! Nothing about the person leaves the machine: `meta` is the build, the platform
//! and an id made once for this installation (`report_crash.rs`), and the text
//! and the log arrive with the home directory and the addresses taken out
//! (`report_logs::redact`).
//!
//! The request runs on its own thread: a slow network is not a frozen window.

#[path = "report_crash.rs"]
mod crash;
#[path = "report_logs.rs"]
mod logs;
#[cfg(test)]
#[path = "report_tests.rs"]
mod tests;

use std::{path::PathBuf, thread, time::Duration};

use chrono::Utc;
use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

/// Where a report goes: the ingest endpoint of Mundus' issue intake, which
/// files it in Linear. The token is the one the endpoint hands every app; it
/// names the app, not the person sending the report.
const ENDPOINT: &str = "https://mundus-reports.kazajackyyy.workers.dev/ingest";
const TOKEN: &str = "09372943d42ff8c6e450aea9f6ec13ddb5e607ada647da5a";

/// The endpoint's own patience, and ours: a report not sent in this is
/// reported as failed rather than waited on.
const TIMEOUT: Duration = Duration::from_secs(20);

/// A `report.submit` as the screen sends it.
struct Report {
    request_id: Option<String>,
    kind: &'static str,
    title: String,
    description: String,
    span: Duration,
    log_file: Option<PathBuf>,
}

impl Report {
    /// `args` as a report, `None` when they are not one: a request without a
    /// kind or a title is dropped, the way the bridge drops any malformed
    /// command.
    fn parse(args: &Value) -> Option<Report> {
        let kind = match args.get("kind").and_then(Value::as_str)? {
            "bug" => "bug",
            "feature" => "feature",
            // The automatic report of a crash at start (`report_crash.rs`).
            "crash" => "crash",
            _ => return None,
        };
        let title = args.get("title").and_then(Value::as_str)?.trim();
        if title.is_empty() {
            return None;
        }
        let description = args
            .get("description")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim();
        Some(Report {
            request_id: args
                .get("requestId")
                .and_then(Value::as_str)
                .map(str::to_owned),
            kind,
            title: title.to_owned(),
            description: description.to_owned(),
            // A crash has no window of its own: it is the end of the log.
            span: match args.get("window").and_then(Value::as_str) {
                Some("3h") if kind != "crash" => Duration::from_secs(3 * 60 * 60),
                Some("24h") if kind != "crash" => Duration::from_secs(24 * 60 * 60),
                _ => Duration::from_secs(60 * 60),
            },
            log_file: args
                .get("logFile")
                .and_then(Value::as_str)
                .filter(|path| !path.is_empty())
                .map(PathBuf::from),
        })
    }
}

/// Takes a report off the screen's hands: reads the log window, redacts it, and
/// answers with `report` once the endpoint has spoken.
pub(super) fn submit(context: ComponentContext, args: &Value) {
    let Some(report) = Report::parse(args) else {
        return;
    };
    thread::spawn(move || {
        let reply = answer(&report);
        context.emit("report", reply);
    });
}

/// The switch of the automatic crash reports, as the settings screen draws it.
pub(super) fn crash_settings() -> Value {
    crash::settings()
}

/// The switch's new value; the manual report of the dialog is not affected by
/// it.
pub(super) fn set_crash_reports(enabled: bool) {
    crash::set_enabled(enabled);
}

/// A start's own look at the crash the previous one left behind: `args` carries
/// the log path the screen knows (`process.logFile`), `null` on a build that
/// keeps no log. The send happens in the background.
pub(super) fn check_crash(args: &Value) {
    crash::check(
        args.get("logFile")
            .and_then(Value::as_str)
            .filter(|path| !path.is_empty())
            .map(PathBuf::from),
    );
}

/// The panic the app just hit, kept for the report the next start sends.
pub(crate) fn note_panic(message: &str) {
    crash::note(message);
}

/// Sends the report, and answers the screen with what came of it.
fn answer(report: &Report) -> Value {
    let device_key = crash::device_key();
    match post(&body(report, device_key.as_deref())) {
        Ok(value) => filed(&value, report.request_id.as_deref()),
        Err(error) => json!({
            "requestId": report.request_id,
            "ok": false,
            "error": error,
        }),
    }
}

/// The body the endpoint takes: the words, the log window, and the fields of
/// `meta`. Nothing that names the person, and no `logs` when there are none.
fn body(report: &Report, device_key: Option<&str>) -> Value {
    let mut body = json!({
        "app": "atlas",
        "kind": report.kind,
        // The words go through the same sieve as the log: a pasted path or
        // address is the same path or address.
        "title": logs::redact(&report.title),
        "description": logs::redact(&report.description),
        "meta": meta(device_key),
    });
    if let Some(text) = attached(report) {
        body["logs"] = json!(text);
    }
    body
}

/// A 200 answer as the screen reads it: the ticket the endpoint filed.
fn filed(value: &Value, request_id: Option<&str>) -> Value {
    json!({
        "requestId": request_id,
        "ok": true,
        "deduplicated": value["deduplicated"].as_bool().unwrap_or(false),
        "identifier": field(value, "/issue/identifier"),
        "url": field(value, "/issue/url"),
    })
}

/// The lines of the chosen window, `None` when the host keeps no log file: the
/// report then goes without logs, which the endpoint accepts.
fn attached(report: &Report) -> Option<String> {
    let file = report.log_file.as_deref()?;
    let text = logs::window(file, report.span, Utc::now());
    let text = text.trim();
    if text.is_empty() {
        None
    } else {
        Some(logs::redact(text))
    }
}

/// The fields a report says about the build it came from, and the id of the
/// installation when there is one to say.
fn meta(device_key: Option<&str>) -> Value {
    let mut meta = json!({
        "version": env!("CARGO_PKG_VERSION"),
        // A trial build is named `X.Y.Z-nightly.N` and everything else is a
        // stable one (`scripts/release.py`).
        "channel": channel(),
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
    });
    if let Some(key) = device_key.filter(|key| !key.is_empty()) {
        meta["deviceKey"] = json!(key);
    }
    meta
}

fn channel() -> &'static str {
    if env!("CARGO_PKG_VERSION").contains("-nightly") {
        "nightly"
    } else {
        "stable"
    }
}

/// `body` to the endpoint; the server's own words when it refuses.
fn post(body: &Value) -> Result<Value, String> {
    let request = ureq::post(ENDPOINT)
        .header("authorization", format!("Bearer {TOKEN}"))
        .header("content-type", "application/json")
        .config()
        .timeout_global(Some(TIMEOUT))
        // A refusal carries `{ok: false, error}`; the screen shows that text, so
        // the body has to survive the status that came with it.
        .http_status_as_error(false)
        // ureq 3 would otherwise take a proxy from `HTTP_PROXY`; the report went
        // straight out before, and a report is not worth a new failure mode.
        .proxy(None)
        .build();
    let mut response = match request.send_json(body) {
        Ok(response) => response,
        Err(error) => return Err(format!("нет связи с сервером отчётов: {error}")),
    };
    let status = response.status();
    if status.is_success() {
        return response
            .body_mut()
            .read_json::<Value>()
            .map_err(|error| format!("ответ сервера не разобран: {error}"));
    }
    // 401, 400, 413, 429 and 502 carry `{ok: false, error}`: that text is
    // what the screen shows. The whole body also goes to the app log —
    // `detail` there says why the endpoint refused, and without it an
    // outage is a bare `create_failed` (ATL-29).
    let code = status.as_u16();
    let body = response.body_mut().read_to_string().unwrap_or_default();
    eprintln!("{}", ingest_log_line(code, &body));
    Err(match refusal_detail(&body) {
        Some(detail) => format!("сервер ответил {code}: {detail}"),
        None => format!("сервер ответил {code}"),
    })
}

/// The line the app log gets when the endpoint refuses: the status and the body
/// as it came, `detail` and all. The screen shows `error` alone, so this is
/// where the rest of the answer survives.
fn ingest_log_line(code: u16, body: &str) -> String {
    let body = body.trim();
    if body.is_empty() {
        format!("[atlas-report] ingest failed: {code}")
    } else {
        format!("[atlas-report] ingest failed: {code} {body}")
    }
}

/// The `error` field of a refusal body, `None` when the body is not the JSON
/// the endpoint promises.
fn refusal_detail(body: &str) -> Option<String> {
    serde_json::from_str::<Value>(body)
        .ok()?
        .get("error")?
        .as_str()
        .map(str::to_owned)
}

/// A string field of a JSON pointer, empty when it is not there.
fn field(value: &Value, pointer: &str) -> String {
    value
        .pointer(pointer)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned()
}
