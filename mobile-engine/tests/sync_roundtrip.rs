use std::time::{Duration, Instant};

use atlas_mobile::MobileCore;
use serde_json::{json, Value};

// Pull desktop Atlas's own canonical schema constants directly so any future
// schema bump in `src/store/types.rs` is validated against `kernel` here.
#[path = "../../src/store/types.rs"]
#[allow(dead_code, reason = "test only checks the active note and task types")]
mod atlas_types;

fn atlas_note(id: &str, title: &str, text: &str, now: &str) -> Value {
    json!({
        "id": id,
        "typeId": atlas_types::NOTE_TYPE,
        "typeVersion": atlas_types::NOTE_VERSION,
        "title": title,
        "createdAt": now,
        "updatedAt": now,
        "deletedAt": Value::Null,
        "contentJson": {
            "type": "doc",
            "content": [{"type": "paragraph", "content": [{"type": "text", "text": text}]}]
        },
        "propsJson": {
            "description": text,
            "kind": "note"
        }
    })
}

fn atlas_journal(id: &str, text: &str, now: &str) -> Value {
    json!({
        "id": id,
        "typeId": atlas_types::NOTE_TYPE,
        "typeVersion": atlas_types::NOTE_VERSION,
        "title": "Запись",
        "createdAt": now,
        "updatedAt": now,
        "deletedAt": Value::Null,
        "contentJson": {
            "type": "doc",
            "content": [{"type": "paragraph", "content": [{"type": "text", "text": text}]}]
        },
        "propsJson": {
            "description": text,
            "kind": "journal",
            "voice": Value::Null
        }
    })
}

fn atlas_task(id: &str, title: &str, now: &str) -> Value {
    json!({
        "id": id,
        "typeId": atlas_types::TASK_TYPE,
        "typeVersion": atlas_types::TASK_VERSION,
        "title": title,
        "createdAt": now,
        "updatedAt": now,
        "deletedAt": Value::Null,
        "contentJson": {"type": "doc", "content": []},
        "propsJson": {
            "state": {"kind": "open", "at": Value::Null},
            "planning": {"kind": "inbox", "date": Value::Null, "period": "any"},
            "deadline": Value::Null,
            "reminders": [],
            "recurrence": Value::Null,
            "priority": "none",
            "checklist": [],
            "extensions": {
                "description": Value::Null,
                "scheduled_date": Value::Null,
                "sort_order": 0,
                "status": "inbox"
            }
        }
    })
}

fn free_port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0")
        .expect("bind ephemeral port")
        .local_addr()
        .expect("local addr")
        .port()
}

fn wait_until<F>(timeout: Duration, mut predicate: F) -> bool
where
    F: FnMut() -> bool,
{
    let start = Instant::now();
    while start.elapsed() < timeout {
        if predicate() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    false
}

#[test]
fn atlas_objects_persist_across_reopen() {
    let dir = tempfile::tempdir().expect("tempdir");
    let now = "2026-12-31T10:00:00.000Z";

    let first_device_id = {
        let core = MobileCore::open(dir.path()).expect("open core");
        let note = atlas_note("note:mobile-1", "План на день", "Проверить синк", now);
        assert_eq!(
            core.call("objects.upsert", json!({"object": note}))["ok"],
            json!(true)
        );

        let journal = atlas_journal("journal:mobile-1", "Мысль из телефона", now);
        assert_eq!(
            core.call("objects.upsert", json!({"object": journal}))["ok"],
            json!(true)
        );

        let task = atlas_task("task:mobile-1", "Купить кофе", now);
        let task_res = core.call("objects.upsert", json!({"object": task}));
        assert_eq!(
            task_res["ok"],
            json!(true),
            "upsert task failed: {task_res}"
        );

        let id = core.device_id().to_owned();
        core.shutdown();
        id
    };

    let reopened = MobileCore::open(dir.path()).expect("reopen core");
    assert_eq!(reopened.device_id(), first_device_id);

    let notes = reopened.call("objects.list", json!({"typeId": atlas_types::NOTE_TYPE}));
    assert_eq!(notes["ok"], json!(true));
    assert_eq!(notes["data"].as_array().expect("notes array").len(), 2);

    let tasks = reopened.call("objects.list", json!({"typeId": atlas_types::TASK_TYPE}));
    assert_eq!(tasks["ok"], json!(true));
    assert_eq!(tasks["data"].as_array().expect("tasks array").len(), 1);

    reopened.shutdown();
}

#[test]
fn p2p_pairing_and_atlas_note_sync_roundtrip() {
    let phone_dir = tempfile::tempdir().expect("phone dir");
    let desktop_dir = tempfile::tempdir().expect("desktop dir");
    let now = "2026-12-31T11:00:00.000Z";

    let phone = MobileCore::open(phone_dir.path()).expect("open phone");
    let desktop = MobileCore::open(desktop_dir.path()).expect("open desktop");

    for (node, name) in [
        (&phone, "Atlas Phone Test"),
        (&desktop, "Atlas Desktop Test"),
    ] {
        let res = node.call(
            "sync.start",
            json!({
                "space_id": "mundus-default",
                "device_id": node.device_id(),
                "device_name": name,
                "port": free_port(),
                "seed_addresses": Value::Null,
                "use_iroh": true,
                "bind": "loopback",
                "app_version": "atlas-mobile/0.1.0"
            }),
        );
        assert_eq!(res["ok"], json!(true), "{name} sync.start: {res}");
    }

    let mut ticket = None;
    let got_ticket = wait_until(Duration::from_secs(12), || {
        let res = desktop.call("sync.ticket", json!({}));
        if let Some(t) = res["data"].as_str().filter(|s| !s.is_empty()) {
            ticket = Some(t.to_owned());
            return true;
        }
        false
    });
    assert!(got_ticket, "desktop iroh ticket never became ready");

    let connect = phone.call(
        "sync.pair.connect",
        json!({"pairing_code": ticket.expect("ticket"), "bind": "loopback"}),
    );
    assert_eq!(
        connect["ok"],
        json!(true),
        "phone connect failed: {connect}"
    );

    let phone_id = phone.device_id().to_owned();
    let saw_request = wait_until(Duration::from_secs(15), || {
        let snap = desktop.call("sync.snapshot", json!({}));
        snap["data"]["incoming_pairing_requests"]
            .as_array()
            .is_some_and(|reqs| reqs.iter().any(|r| r["device_id"] == phone_id))
    });
    assert!(saw_request, "desktop never saw incoming pairing request");

    let accepted = desktop.call("sync.pair.accept", json!({"device_id": phone_id}));
    assert_eq!(
        accepted["ok"],
        json!(true),
        "desktop accept failed: {accepted}"
    );

    let j_res = phone.call(
        "objects.upsert",
        json!({"object": atlas_journal("journal:from-phone", "Синхронизация с телефона", now)}),
    );
    assert_eq!(j_res["ok"], json!(true));

    let n_res = desktop.call(
        "objects.upsert",
        json!({"object": atlas_note("note:from-desktop", "С ПК", "Привет из desktop Atlas", now)}),
    );
    assert_eq!(n_res["ok"], json!(true));

    assert!(
        wait_until(Duration::from_secs(15), || {
            desktop.call("objects.get", json!({"id": "journal:from-phone"}))["data"]["id"]
                == "journal:from-phone"
        }),
        "phone journal entry did not replicate to desktop"
    );
    assert!(
        wait_until(Duration::from_secs(15), || {
            phone.call("objects.get", json!({"id": "note:from-desktop"}))["data"]["id"]
                == "note:from-desktop"
        }),
        "desktop note did not replicate to phone"
    );

    // Edit the replicated note on the phone and verify the updated title and
    // body replicate back to the desktop peer.
    let edited = json!({
        "id": "note:from-desktop",
        "typeId": atlas_types::NOTE_TYPE,
        "typeVersion": atlas_types::NOTE_VERSION,
        "title": "С телефона (обновлено)",
        "createdAt": now,
        "updatedAt": "2026-12-31T10:05:00.000Z",
        "deletedAt": null,
        "contentJson": {
            "type": "doc",
            "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Изменено на телефоне"}]}]
        },
        "propsJson": {
            "description": "Изменено на телефоне",
            "kind": "note"
        }
    });
    let edit_res = phone.call("objects.upsert", json!({"object": edited}));
    assert_eq!(
        edit_res["ok"],
        json!(true),
        "phone note edit failed: {edit_res}"
    );

    assert!(
        wait_until(Duration::from_secs(15), || {
            let got = desktop.call("objects.get", json!({"id": "note:from-desktop"}));
            got["data"]["title"] == "С телефона (обновлено)"
                && got["data"]["propsJson"]["description"] == "Изменено на телефоне"
        }),
        "phone note edit did not replicate back to desktop"
    );

    phone.shutdown();
    desktop.shutdown();
}

#[test]
fn sync_start_falls_back_when_default_port_21531_is_occupied() {
    let dir = tempfile::tempdir().expect("tempdir");
    // Hold 127.0.0.1:21531 if nothing else already holds it; either way the
    // default LAN sync port is occupied while `sync.start` runs with port: null.
    let _occupier = std::net::TcpListener::bind("127.0.0.1:21531").ok();

    let phone = MobileCore::open(dir.path()).expect("open phone core");
    let res = phone.call(
        "sync.start",
        json!({
            "space_id": "atlas-port-conflict-test",
            "device_id": phone.device_id(),
            "device_name": "Atlas Phone",
            "port": null,
            "seed_addresses": null,
            "use_iroh": true,
            "bind": "loopback",
            "app_version": "atlas-mobile/test",
        }),
    );
    assert_eq!(
        res["ok"],
        json!(true),
        "sync.start should fall back from 21531: {res}"
    );

    let snap = phone.call("sync.snapshot", json!({}));
    assert_eq!(snap["ok"], json!(true));
    assert_eq!(snap["data"]["running"], json!(true));

    phone.shutdown();
}
