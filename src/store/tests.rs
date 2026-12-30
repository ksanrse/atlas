use super::*;
use crate::model::{is_due_this_week, today_key, week_bounds, Status};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
    process::Command as Process,
};

pub(super) fn snapshot(object: Option<&Value>, revision: Option<&str>) -> Value {
    match object {
        Some(object) => json!({"exists":true,"typeId":object["typeId"],
            "typeVersion":object["typeVersion"],"revision":revision}),
        None => json!({"exists":false,"typeId":null,"typeVersion":null,"revision":revision}),
    }
}

#[test]
fn mapping_preserves_unrepresented_fields() {
    let original = json!({"id":"real-id","typeId":mapping::TASK_TYPE,"typeVersion":"0.1.0",
        "title":"From Vue","createdAt":"2026-09-20T10:00:00Z","updatedAt":"2026-09-20T10:00:00Z",
        "contentJson":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rich notes","marks":[{"type":"bold"}]}]}]},
        "propsJson":{"state":{"kind":"inProgress","at":null},
            "planning":{"kind":"date","period":"any","date":today_key()},
            "priority":"high",
            "checklist":[{"id":"item-1","text":"Keep this","done":true,"rank":"a0"}],
            "extensions":{"linked_todo_ids":["other-task"],"foreign":{"secret":"preserved"},
                "significance":7,"price":150.75}},"deletedAt":null});
    let before = mapping::read(&original).unwrap();
    assert_eq!(before.status, Status::Todo);
    assert_eq!(before.notes.as_deref(), Some("Rich notes"));
    assert_eq!(before.project_id, None);
    assert!(is_due_this_week(
        &before,
        &week_bounds(&today_key()).unwrap()
    ));
    let mut edited = before.clone();
    edited.title = "Renamed".into();
    let written = mapping::write(original.clone(), Some(&before), &edited).unwrap();
    assert_eq!(written["contentJson"], original["contentJson"]);
    assert_eq!(written["propsJson"], original["propsJson"]);
    assert_eq!(mapping::read(&written).unwrap(), edited);
    edited.is_someday = true;
    let deferred = mapping::write(written, Some(&before), &edited).unwrap();
    assert!(mapping::read(&deferred).unwrap().is_someday);
    assert_eq!(deferred["propsJson"]["extensions"]["price"], json!(150.75));
    edited.is_someday = false;
    let resumed = mapping::write(deferred, None, &edited).unwrap();
    assert!(!mapping::read(&resumed).unwrap().is_someday);
}

#[test]
fn persistence_across_client_processes() {
    let directory =
        std::env::temp_dir().join(format!("agenda-engine-test-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir(&directory).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    std::fs::write(
        directory.join("engine.lock.json"),
        json!({"format_version":1,
        "official_build":false, "api_version":{"major":1},"http_port":port,"auth_token":"a".repeat(64)})
        .to_string(),
    )
    .unwrap();
    let path = directory.join("fixture-store.json");
    std::fs::write(&path, "{}").unwrap();
    let server = std::thread::spawn(move || {
        let mut revisions = std::collections::HashMap::<String, String>::new();
        let mut sequence = 0;
        for connection in listener.incoming() {
            let mut socket = connection.unwrap();
            let mut reader = BufReader::new(socket.try_clone().unwrap());
            let mut first = String::new();
            reader.read_line(&mut first).unwrap();
            if first.contains("/stop") {
                break;
            }
            assert!(first.starts_with("POST /v1/rpc "));
            let mut length = 0;
            let mut authenticated = false;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if line == "\r\n" {
                    break;
                }
                if let Some(value) = line.to_lowercase().strip_prefix("content-length:") {
                    length = value.trim().parse().unwrap();
                }
                if line.trim() == format!("Authorization: Bearer {}", "a".repeat(64)) {
                    authenticated = true;
                }
            }
            assert!(authenticated);
            let mut bytes = vec![0; length];
            reader.read_exact(&mut bytes).unwrap();
            let request: Value = serde_json::from_slice(&bytes).unwrap();
            let mut objects: serde_json::Map<String, Value> =
                serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
            let response = match request["operation"].as_str().unwrap() {
                "types.register" => json!({"ok":true,"data":{"typeId":request["typeId"],"version":request["version"]}}),
                "objects.list" => json!({"ok":true,"data":objects.values().filter(|v| v["typeId"] == request["typeId"]).collect::<Vec<_>>()}),
                "objects.snapshot" => {
                    let id = request["id"].as_str().unwrap();
                    json!({"ok":true,"data":snapshot(objects.get(id), revisions.get(id).map(String::as_str))})
                }
                "objects.get" => json!({"ok":true,"data":objects.get(request["id"].as_str().unwrap())}),
                "objects.upsert" if request["object"]["title"] == "REJECT" => json!({"ok":false,"error":"rejected"}),
                "objects.upsert" => {
                    let object = &request["object"];
                    if request.get("expectedSnapshot").is_some() {
                        let id = object["id"].as_str().unwrap();
                        assert_eq!(request["expectedSnapshot"], snapshot(objects.get(id), revisions.get(id).map(String::as_str)));
                    }
                    sequence += 1;
                    revisions.insert(object["id"].as_str().unwrap().into(), format!("r{sequence}"));
                    objects.insert(object["id"].as_str().unwrap().into(), object.clone());
                    std::fs::write(&path, serde_json::to_vec(&objects).unwrap()).unwrap();
                    json!({"ok":true,"data":true})
                }
                // Links live in the same store under a `link:` key prefix.
                "links.list" => json!({"ok":true,"data":objects.iter().filter(|(k, _)| k.starts_with("link:")).map(|(_, v)| v).collect::<Vec<_>>()}),
                // Engine semantics: drop other links of the same source and type, then upsert.
                "links.replace" => {
                    let link = request["object_link"].clone();
                    assert!(objects.contains_key(link["sourceObjectId"].as_str().unwrap()));
                    assert!(objects.contains_key(link["targetObjectId"].as_str().unwrap()));
                    objects.retain(|k, v| !(k.starts_with("link:") && v["sourceObjectId"] == link["sourceObjectId"] && v["linkType"] == link["linkType"]));
                    objects.insert(format!("link:{}", link["id"].as_str().unwrap()), link.clone());
                    std::fs::write(&path, serde_json::to_vec(&objects).unwrap()).unwrap();
                    json!({"ok":true,"data":link})
                }
                "links.delete" => {
                    objects.remove(&format!("link:{}", request["id"].as_str().unwrap()));
                    std::fs::write(&path, serde_json::to_vec(&objects).unwrap()).unwrap();
                    json!({"ok":true,"data":true})
                }
                _ => panic!("unexpected operation"),
            }.to_string();
            write!(socket, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", response.len(), response).unwrap();
        }
    });
    for mode in [
        "create",
        "edit",
        "complete",
        "trash",
        "restore",
        "verify",
        "rejected",
        "conflict",
        "recurrence",
        "project",
        "unproject",
    ] {
        let output = Process::new(std::env::current_exe().unwrap())
            .args([
                "--ignored",
                "--exact",
                "store::restart_tests::restart_client",
                "--nocapture",
            ])
            .env("MUNDUS_DATA_DIR", &directory)
            .env("ATLAS_TEST_CLIENT", mode)
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{mode}: {} {}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
    }
    let mut stop = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
    stop.write_all(b"GET /stop HTTP/1.1\r\n\r\n").unwrap();
    server.join().unwrap();
    std::fs::remove_dir_all(directory).unwrap();
}

/// Error classification keeps the real Engine code and maps to a class.
#[test]
fn engine_error_codes_map_to_kinds() {
    for (raw, kind) in [
        (
            "canonical_ingress:invalid_request:canonical_field:/recurrence/dayOfMonth",
            ErrorKind::InvalidRequest,
        ),
        ("invalid-request", ErrorKind::InvalidRequest),
        ("forbidden", ErrorKind::Forbidden),
        ("object_conflict:stale_snapshot", ErrorKind::Conflict),
        ("conflict", ErrorKind::Conflict),
        ("not-found", ErrorKind::NotFound),
        ("timeout", ErrorKind::Timeout),
        ("Engine RPC timed out", ErrorKind::Unknown),
        ("unavailable", ErrorKind::Unavailable),
        ("some future engine error", ErrorKind::Unknown),
    ] {
        assert_eq!(ErrorKind::from_engine_code(raw), kind, "{raw}");
    }
    for kind in [
        ErrorKind::NotRunning,
        ErrorKind::NotCompatible,
        ErrorKind::Transport,
        ErrorKind::InvalidRequest,
        ErrorKind::Forbidden,
        ErrorKind::Conflict,
        ErrorKind::NotFound,
        ErrorKind::Timeout,
        ErrorKind::Unavailable,
        ErrorKind::Malformed,
        ErrorKind::Unknown,
    ] {
        let e = EngineError {
            kind,
            detail: "x".into(),
        };
        assert!(!e.message().is_empty(), "{kind:?} needs user text");
    }
}
