//! What the request repeats and what it does not: the endpoint's server error is
//! offered once more, a refusal of the report itself is not. The pause between
//! attempts is the caller's, so these run without waiting.

use std::time::Duration;

use serde_json::json;

use super::{send, Sent};

/// ATL-31: the endpoint answers 502 while it is deployed, and the report that
/// met that answer looked unsendable. One repeat is what the dialog's
/// «Повторить» should have been able to do on its own.
#[test]
fn a_server_error_is_offered_once_more() {
    let mut tried = 0;
    let filed = send(Duration::ZERO, || {
        tried += 1;
        if tried == 1 {
            Sent::Transient("сервер ответил 502: error code: 1016".to_owned())
        } else {
            Sent::Filed(json!({ "ok": true }))
        }
    })
    .unwrap();

    assert_eq!(tried, 2);
    assert_eq!(filed["ok"], json!(true));
}

/// A refusal that names the report or the token is not repeated: the endpoint
/// would answer the same thing, and the person waits for nothing.
#[test]
fn a_refusal_is_not_offered_again() {
    let mut tried = 0;
    let error = send(Duration::ZERO, || {
        tried += 1;
        Sent::Refused("сервер ответил 429: слишком много отчётов".to_owned())
    })
    .unwrap_err();

    assert_eq!(tried, 1);
    assert!(error.contains("429"), "текст: {error}");
}

/// The endpoint is asked twice and no more: the second server error is the one
/// the dialog shows, and a report is never left retrying.
#[test]
fn the_endpoint_is_asked_twice_and_no_more() {
    let mut tried = 0;
    let error = send(Duration::ZERO, || {
        tried += 1;
        Sent::Transient(format!("сервер ответил 502, попытка {tried}"))
    })
    .unwrap_err();

    assert_eq!(tried, 2);
    assert!(error.contains("попытка 2"), "текст: {error}");
}
