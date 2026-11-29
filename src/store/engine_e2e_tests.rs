//! End-to-end against a real Engine, ignored by default because it needs one:
//!
//! ```text
//! # in the mundus checkout, on the commit Atlas is written against
//! MUNDUS_DATA_DIR=<dir> ./target/debug/mundus-engine.exe
//! ATLAS_E2E_DATA_DIR=<dir> cargo test --bin atlas -- --ignored --nocapture
//! ```
//!
//! What it pins, end to end: the kernel's `core.task`, `core.project` and
//! `core.note` are the ones Atlas writes, a journal entry lands as a note with
//! `kind = "journal"` and its clip in `voice`, and a second connection — a
//! WebSocket subscriber — is told about that write and about nothing else.
use super::{ops, Engine};
use crate::model::{new_todo, Status};
use serde_json::{json, Value};
use std::time::Duration;

const NOW: &str = "2026-11-07T00:00:00.000Z";
/// Every test object carries this prefix so leftovers are recognisable.
const TAG: &str = "atlas-e2e";

fn test_engine() -> Engine {
    let directory = std::env::var("ATLAS_E2E_DATA_DIR")
        .expect("set ATLAS_E2E_DATA_DIR to a running Engine data dir (see this module's docs)");
    let mut engine = Engine::default();
    engine.data_dir = Some(directory.into());
    engine
}

fn event_socket(engine: &Engine) -> tungstenite::WebSocket<std::net::TcpStream> {
    let lock = engine.lock().unwrap();
    let port = lock.ws_port.expect("Engine advertises ws_port");
    let stream = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
    stream
        .set_read_timeout(Some(Duration::from_secs(1)))
        .unwrap();
    stream
        .set_write_timeout(Some(Duration::from_secs(1)))
        .unwrap();
    let (mut socket, _) = tungstenite::client(format!("ws://127.0.0.1:{port}"), stream).unwrap();
    socket
        .send(tungstenite::Message::Text(
            json!({
                "kind": "hello", "apiVersion": "1.0.0", "token": lock.auth_token,
                "pid": std::process::id(), "clientClass": "atlas-e2e",
                "clientVersion": env!("CARGO_PKG_VERSION")
            })
            .to_string()
            .into(),
        ))
        .unwrap();
    let reply = socket.read().unwrap().into_text().unwrap();
    assert_eq!(
        serde_json::from_str::<Value>(&reply).unwrap()["kind"],
        "hello_ok"
    );
    socket
}

#[test]
#[ignore = "needs a running Engine: set ATLAS_E2E_DATA_DIR"]
fn registers_types_saves_both_object_eras_and_a_socket_hears_it() {
    let engine = test_engine();

    // 1. The kernel declares the types Atlas writes; Atlas registers nothing of
    //    its own any more, so a missing one is the kernel's release, not ours.
    let types = engine.rpc("types.list", json!({})).unwrap();
    for (id, version) in [
        (super::types::TASK_TYPE, super::types::TASK_VERSION),
        (super::types::PROJECT_TYPE, super::types::PROJECT_VERSION),
        (super::types::NOTE_TYPE, super::types::NOTE_VERSION),
    ] {
        let listed = types
            .as_array()
            .and_then(|list| list.iter().find(|item| item["typeId"] == id))
            .unwrap_or_else(|| panic!("{id} is missing from types.list: {types}"));
        assert_eq!(listed["currentVersion"], version, "{id}");
        // The kernel owns it, not Atlas. Its owner id is one of the kernel's own
        // namespaces — `core`, or the legacy `com.kosmos.core` the signed
        // catalog keeps (mundus `docs/brand-legacy-identifiers.md`).
        let owner = listed["ownerId"].as_str().unwrap_or_default();
        assert!(
            matches!(owner, "core" | "com.kosmos.core"),
            "{id} is not the kernel's: {owner:?}"
        );
    }

    // 2. A separate authenticated socket is ready before the write. Inspect the
    //    actual event ID, not a reload callback (which also fires after greeting).
    let mut events = event_socket(&engine);

    // 3. A new task is written under `core.task` and reads back through the same
    //    mapping.
    let run = uuid::Uuid::new_v4();
    let fresh_id = format!("{TAG}-{run}-fresh");
    let mut fresh = new_todo(&fresh_id, "Новая задача");
    fresh.created_at = NOW.into();
    fresh.status = Status::Done;
    fresh.is_completed = true;
    fresh.completed_at = Some(NOW.into());
    engine.save(None, &fresh).unwrap();
    let written = engine
        .rpc(ops::OBJECTS_GET, json!({"id": fresh_id}))
        .unwrap();
    assert_eq!(written["typeId"], super::types::TASK_TYPE);
    assert_eq!(written["typeVersion"], super::types::TASK_VERSION);
    // 4. A journal entry is a note: `kind` decides, the clip rides in `voice`.
    let clip = json!({"durationMs":900,"peaks":[0.25,0.5],"data":"AAAA"});
    let entry = engine.journal_create_voice("Запись", clip.clone()).unwrap();
    let note = engine
        .rpc(ops::OBJECTS_GET, json!({"id": entry.id}))
        .unwrap();
    assert_eq!(note["typeId"], super::types::NOTE_TYPE);
    assert_eq!(note["typeVersion"], super::types::NOTE_VERSION);
    assert_eq!(note["propsJson"]["kind"], "journal");
    assert_eq!(note["propsJson"]["voice"], clip);
    assert!(note["propsJson"].get("extensions").is_none(), "{note}");
    // The journal and the notes screen split on `kind`, not on a type id.
    let journal_ids: Vec<String> = engine
        .journal_list()
        .unwrap()
        .into_iter()
        .map(|e| e.id)
        .collect();
    assert!(journal_ids.contains(&entry.id));
    assert!(!engine
        .notes_list()
        .unwrap()
        .iter()
        .any(|n| n.id == entry.id));

    // 5. An ordinary note says so and carries no bag.
    let doc = json!({"type":"doc","content":[{"type":"paragraph",
        "content":[{"type":"text","text":"Текст"}]}]});
    let plain = engine.notes_create("Мысль", &doc).unwrap();
    let object = engine
        .rpc(ops::OBJECTS_GET, json!({"id": plain.id}))
        .unwrap();
    assert_eq!(object["propsJson"]["kind"], "note");
    assert!(object["propsJson"].get("extensions").is_none(), "{object}");

    // 6. Only the exact fresh-object event satisfies this assertion. Greeting,
    // reconnect, unrelated writes, and periodic reloads cannot produce it.
    let deadline = std::time::Instant::now() + Duration::from_secs(10);
    loop {
        assert!(
            std::time::Instant::now() < deadline,
            "fresh task event missing"
        );
        let text = match events.read() {
            Ok(tungstenite::Message::Text(text)) => text,
            Ok(_) => continue,
            Err(tungstenite::Error::Io(error))
                if matches!(
                    error.kind(),
                    std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
                ) =>
            {
                continue
            }
            Err(error) => panic!("event socket: {error}"),
        };
        let event: Value = serde_json::from_str(&text).unwrap();
        if event["event"] == "objects.changed" && event["id"] == fresh_id {
            assert_eq!(event["typeId"], super::types::TASK_TYPE);
            assert!(super::live::relevant(&text, &[super::types::TASK_TYPE]));
            assert!(!super::live::relevant(&text, &["core.note"]));
            break;
        }
    }

    // 7. Leave the scratch database as it was found. A delete carries the
    //    snapshot it expects to drop, so a concurrent edit cannot be lost.
    for id in [fresh_id, entry.id, plain.id] {
        let snapshot = engine
            .rpc(ops::OBJECTS_SNAPSHOT, json!({"id": id}))
            .unwrap();
        engine
            .rpc(
                ops::OBJECTS_DELETE,
                json!({"id": id, "expectedSnapshot": snapshot}),
            )
            .unwrap();
    }
}
