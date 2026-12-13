//! `atlas.report`: the one request to the ingest endpoint, and what its answer
//! means. The words, the log window and the fields of `meta` are
//! `report.rs`; this file writes them nowhere but the wire.
//!
//! The endpoint is a Cloudflare Worker (`reports-ingest`) that files the report
//! in Linear. It answers 5xx while it is being deployed, and a report offered
//! once during such a deploy looked like a broken dialog: «Повторить» answered
//! with the same error (ATL-31). So a server error is repeated once, after a
//! pause; a refusal that names the report itself is not.

use std::{thread, time::Duration};

use serde_json::Value;

/// Where a report goes: the ingest endpoint of Mundus' issue intake, which
/// files it in Linear. The token is the one the endpoint hands every app; it
/// names the app, not the person sending the report.
const ENDPOINT: &str = "https://mundus-reports.kazajackyyy.workers.dev/ingest";
const TOKEN: &str = "09372943d42ff8c6e450aea9f6ec13ddb5e607ada647da5a";

/// The endpoint's own patience, and ours: a report not sent in this is
/// reported as failed rather than waited on.
const TIMEOUT: Duration = Duration::from_secs(20);

/// How many times one report is offered: the first attempt and one repeat after
/// a server error of the endpoint. A refusal that names a problem with the
/// report itself (400, 401, 413, 429) is not repeated.
const ATTEMPTS: usize = 2;
/// The pause before the repeat: the endpoint answers 502 while it is being
/// deployed, which is the answer that made the repeat necessary (ATL-31).
const RETRY_DELAY: Duration = Duration::from_millis(1500);

/// What one attempt came to.
enum Sent {
    /// The report was accepted: the endpoint's answer.
    Filed(Value),
    /// The endpoint failed on its side; the same report may be offered again.
    Transient(String),
    /// The report or the token was refused, or the answer is not the JSON the
    /// endpoint promises: another attempt says the same thing.
    Refused(String),
}

/// `body` to the endpoint; the server's own words when it refuses.
pub(super) fn post(body: &Value) -> Result<Value, String> {
    send(RETRY_DELAY, || attempt(body))
}

/// Offers the report until it is filed or the endpoint refuses it. `attempt` is
/// the request, `delay` the pause before a repeat — a test passes no pause.
fn send(delay: Duration, mut attempt: impl FnMut() -> Sent) -> Result<Value, String> {
    let mut offered = 0;
    loop {
        offered += 1;
        match attempt() {
            Sent::Filed(value) => return Ok(value),
            Sent::Refused(error) => return Err(error),
            Sent::Transient(error) => {
                if offered == ATTEMPTS {
                    return Err(error);
                }
                thread::sleep(delay);
            }
        }
    }
}

/// One request: the body, the endpoint's answer, and the reason when the answer
/// is a refusal.
fn attempt(body: &Value) -> Sent {
    let request = ureq::post(ENDPOINT)
        .timeout(TIMEOUT)
        .set("authorization", &format!("Bearer {TOKEN}"))
        .set("content-type", "application/json");
    match request.send_json(body) {
        Ok(response) => match response.into_json::<Value>() {
            Ok(value) => Sent::Filed(value),
            Err(error) => Sent::Refused(format!("ответ сервера не разобран: {error}")),
        },
        // 401, 400, 413, 429 and 502 carry `{ok: false, error}`: that text is
        // what the screen shows. The whole body also goes to the app log —
        // `detail` there says why the endpoint refused, and without it an
        // outage is a bare `create_failed` (ATL-29).
        Err(ureq::Error::Status(code, response)) => {
            let body = response.into_string().unwrap_or_default();
            eprintln!("{}", ingest_log_line(code, &body));
            let error = match refusal_detail(&body) {
                Some(detail) => format!("сервер ответил {code}: {detail}"),
                None => format!("сервер ответил {code}"),
            };
            if (500..600).contains(&code) {
                Sent::Transient(error)
            } else {
                Sent::Refused(error)
            }
        }
        Err(ureq::Error::Transport(error)) => {
            Sent::Refused(format!("нет связи с сервером отчётов: {error}"))
        }
    }
}

/// The line the app log gets when the endpoint refuses: the status and the body
/// as it came, `detail` and all. The screen shows `error` alone, so this is
/// where the rest of the answer survives.
pub(super) fn ingest_log_line(code: u16, body: &str) -> String {
    let body = body.trim();
    if body.is_empty() {
        format!("[atlas-report] ingest failed: {code}")
    } else {
        format!("[atlas-report] ingest failed: {code} {body}")
    }
}

/// The `error` field of a refusal body, `None` when the body is not the JSON
/// the endpoint promises.
pub(super) fn refusal_detail(body: &str) -> Option<String> {
    serde_json::from_str::<Value>(body)
        .ok()?
        .get("error")?
        .as_str()
        .map(str::to_owned)
}

#[cfg(test)]
#[path = "report_send_tests.rs"]
mod tests;
