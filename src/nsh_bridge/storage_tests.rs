//! What the shell tells the screens about storage: `storage_state` is what the
//! task page reads on its first frame, before any list has loaded.

use super::storage_state;
use serde_json::json;

#[test]
fn a_finished_load_reads_as_ok() {
    assert_eq!(
        storage_state(false, true, None),
        json!({ "state": "ok", "message": null })
    );
}

#[test]
fn the_demo_has_nothing_to_load_and_is_ok() {
    assert_eq!(
        storage_state(true, false, None),
        json!({ "state": "ok", "message": null })
    );
}

#[test]
fn a_load_still_running_is_loading_not_empty() {
    // The difference matters: "no tasks yet" under a running load reads as a
    // healthy, empty account.
    assert_eq!(
        storage_state(false, false, None),
        json!({ "state": "loading", "message": null })
    );
}

#[test]
fn an_error_outranks_a_ready_load_and_carries_its_text() {
    // A later successful load clears the error, but while it is set the screens
    // must show it even if an earlier load had already answered.
    assert_eq!(
        storage_state(false, true, Some("Engine не отвечает")),
        json!({ "state": "error", "message": "Engine не отвечает" })
    );
}
