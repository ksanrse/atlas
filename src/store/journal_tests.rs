use super::Engine;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    sync::{Arc, Mutex},
    time::Duration,
};

#[test]
fn journal_filter_order_and_crud_use_expected_snapshots() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../fixtures/engine/today-journal-note.json"
    ))
    .unwrap();
    let mut old = fixture.clone();
    old["id"] = json!("journal:2026-10-23");
    old["createdAt"] = json!("2026-10-23T09:00:00.000Z");
    old["updatedAt"] = json!("2026-10-23T09:00:00.000Z");
    let regular_note = json!({
        "id":"note:unrelated", "typeId":"core.note", "typeVersion":"0.1.0",
        "title":"Not a journal", "createdAt":"2026-10-22T09:00:00.000Z",
        "updatedAt":"2026-10-22T09:00:00.000Z", "contentJson":{"type":"doc","content":[]},
        "propsJson":{"description":"Чужая заметка","extensions":{"entry_kind":"meeting"}},
        "deletedAt":null
    });
    let atlas_note = json!({
        "id":"journal:2026-10-25", "typeId":"com.mundus.atlas.journal", "typeVersion":"0.1.0",
        "title":"Запись", "createdAt":"2026-10-25T09:00:00.000Z",
        "updatedAt":"2026-10-25T09:00:00.000Z",
        "contentJson":{"type":"doc","content":[{"type":"paragraph",
            "content":[{"type":"text","text":"Новая запись"}]}]},
        "propsJson":{"description":"Новая запись","extensions":{"entry_kind":"journal"}},
        "deletedAt":null
    });
    let fake = FakeEngine::start(vec![fixture, old, regular_note, atlas_note]);
    let engine = fake.client();

    let entries = engine.journal_list().unwrap();
    assert_eq!(
        entries.len(),
        3,
        "the journal type and notes tagged entry_kind=journal are shown; \\
         a plain core.note is not"
    );
    assert_eq!(entries[0].id, "journal:2026-10-23");
    assert_eq!(entries[1].id, "journal:2026-10-24");
    assert_eq!(entries[1].text, "Запись за сегодня");
    assert_eq!(entries[2].id, "journal:2026-10-25");

    let created = engine.journal_create("Первая запись").unwrap();
    assert!(created.id.starts_with("journal:"));
    assert_ne!(
        created.id, "journal:2026-10-24",
        "new entries do not reuse daily-note ids"
    );
    let stored = fake.object(&created.id);
    assert_eq!(stored["typeId"], "core.note");
    assert_eq!(stored["typeVersion"], "0.2.0");
    assert_eq!(
        stored["contentJson"]["content"][0]["content"][0]["text"],
        "Первая запись"
    );
    assert_eq!(stored["propsJson"]["kind"], "journal");
    assert_eq!(stored["propsJson"]["description"], "Первая запись");
    assert_eq!(stored["propsJson"]["voice"], serde_json::Value::Null);
    assert_eq!(stored["propsJson"].as_object().unwrap().len(), 3);

    // A clip written by an older Atlas sits in the bag: an edit of the text is
    // not the place to drop it, so it moves to `voice` and the bag goes.
    let clip = json!({"durationMs":700,"peaks":[0.5],"data":"AAAA"});
    let mut with_clip = stored;
    with_clip["propsJson"]["extensions"] = json!({"entry_kind":"journal","voice":clip});
    fake.replace_object(&created.id, with_clip);
    let base = engine
        .journal_list()
        .unwrap()
        .into_iter()
        .find(|entry| entry.id == created.id)
        .unwrap();
    assert_eq!(base.voice, Some(clip.clone()), "an old clip still opens");
    let updated = engine
        .journal_update(&base.id, &base.version, "Изменённая запись")
        .unwrap();
    assert_eq!(updated.text, "Изменённая запись");
    assert_eq!(updated.voice, Some(clip.clone()));
    let after = fake.object(&created.id);
    assert_eq!(after["propsJson"]["voice"], clip);
    assert!(
        after["propsJson"].get("extensions").is_none(),
        "the bag is closed: {after}"
    );

    engine
        .journal_delete(&updated.id, &updated.version)
        .unwrap();
    let entries = engine.journal_list().unwrap();
    assert_eq!(entries.len(), 3);
    assert!(!entries.iter().any(|entry| entry.id == created.id));
    fake.stop();
}

/// A stand-in for the Engine: JSON bodies over one connection per request, the
/// snapshots a write has to expect, and nothing else. Shared with
/// `migrate_tests`, which needs the same guard.
pub(super) struct FakeEngine {
    directory: std::path::PathBuf,
    state: Arc<Mutex<State>>,
    port: u16,
    server: Option<std::thread::JoinHandle<()>>,
}

#[derive(Default)]
struct State {
    objects: HashMap<String, Value>,
    revisions: HashMap<String, u64>,
    links: Vec<Value>,
    sequence: u64,
    /// Every request so far: the operation and the object id it names.
    requests: Vec<(String, String)>,
    /// What another writer stores right after the next read of the same id.
    edit_after_get: Option<Value>,
    /// What another writer stores right after the next write.
    edit_after_write: Option<Value>,
}

impl State {
    fn store(&mut self, id: &str, object: Value) {
        self.sequence += 1;
        self.revisions.insert(id.to_owned(), self.sequence);
        self.objects.insert(id.to_owned(), object);
    }
}

impl FakeEngine {
    pub(super) fn start(objects: Vec<Value>) -> Self {
        let directory =
            std::env::temp_dir().join(format!("atlas-journal-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&directory).unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::fs::write(
            directory.join("engine.lock.json"),
            json!({"format_version":1,"official_build":false,"api_version":{"major":1},"http_port":port,"auth_token":"a".repeat(64)}).to_string(),
        ).unwrap();
        let state = Arc::new(Mutex::new(State::default()));
        {
            let mut state = state.lock().unwrap();
            for object in objects {
                let id = object["id"].as_str().unwrap().to_owned();
                state.store(&id, object);
            }
        }
        let shared = state.clone();
        let server = std::thread::spawn(move || {
            for connection in listener.incoming() {
                let Ok(socket) = connection else { break };
                if !serve(socket, &shared) {
                    break;
                }
            }
        });
        Self {
            directory,
            state,
            port,
            server: Some(server),
        }
    }

    pub(super) fn client(&self) -> Engine {
        let mut engine = Engine::with_timeout(Duration::from_secs(3));
        engine.data_dir = Some(crate::store::data_dir::admitted(self.directory.clone()));
        engine
    }

    pub(super) fn object(&self, id: &str) -> Value {
        self.state.lock().unwrap().objects[id].clone()
    }

    /// Stores `object` as a writer outside Atlas would: a new object, or a
    /// replaced one.
    pub(super) fn insert(&self, object: Value) {
        let id = object["id"].as_str().unwrap().to_owned();
        self.replace_object(&id, object);
    }

    /// The ids `operation` was asked for, in order.
    pub(super) fn requested(&self, operation: &str) -> Vec<String> {
        let state = self.state.lock().unwrap();
        let of_operation = state.requests.iter().filter(|(name, _)| name == operation);
        of_operation.map(|(_, id)| id.clone()).collect()
    }

    /// Another writer stores `object` between the next read of its id and
    /// whatever the reader writes back.
    pub(super) fn edit_after_get(&self, object: Value) {
        self.state.lock().unwrap().edit_after_get = Some(object);
    }

    /// Another writer stores `object` before the writer reads its own back.
    pub(super) fn edit_after_write(&self, object: Value) {
        self.state.lock().unwrap().edit_after_write = Some(object);
    }

    /// A link another writer left behind. The pass rewrites objects only, so a
    /// migrated object keeps every link that points at it.
    pub(super) fn add_link(&self, link: Value) {
        self.state.lock().unwrap().links.push(link);
    }

    fn replace_object(&self, id: &str, object: Value) {
        self.state.lock().unwrap().store(id, object);
    }

    pub(super) fn stop(mut self) {
        let _ = TcpStream::connect(("127.0.0.1", self.port))
            .and_then(|mut socket| socket.write_all(b"GET /stop HTTP/1.1\r\n\r\n"));
        if let Some(server) = self.server.take() {
            server.join().unwrap();
        }
        std::fs::remove_dir_all(&self.directory).unwrap();
    }
}

fn serve(mut socket: TcpStream, shared: &Arc<Mutex<State>>) -> bool {
    let mut reader = BufReader::new(socket.try_clone().unwrap());
    let mut first = String::new();
    reader.read_line(&mut first).unwrap();
    if first.contains("/stop") {
        return false;
    }
    let mut length = 0usize;
    loop {
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        if line == "\r\n" {
            break;
        }
        if let Some(value) = line.to_lowercase().strip_prefix("content-length:") {
            length = value.trim().parse().unwrap();
        }
    }
    let mut bytes = vec![0; length];
    reader.read_exact(&mut bytes).unwrap();
    let request: Value = serde_json::from_slice(&bytes).unwrap();
    let response = {
        let mut state = shared.lock().unwrap();
        let id = request["id"].as_str().unwrap_or_default().to_owned();
        let snapshot = |state: &State, id: &str| match state.objects.get(id) {
            Some(object) => {
                json!({"exists":true,"typeId":object["typeId"],"typeVersion":object["typeVersion"],"revision":format!("r{}", state.revisions[id])})
            }
            None => json!({"exists":false,"typeId":null,"typeVersion":null,"revision":null}),
        };
        let operation = request["operation"].as_str().unwrap();
        state.requests.push((operation.to_owned(), id.clone()));
        match operation {
            "types.register" => {
                json!({"ok":true,"data":{"typeId":request["typeId"],"version":request["version"]}})
            }
            "objects.list" => {
                json!({"ok":true,"data":state.objects.values().filter(|o| o["typeId"] == request["typeId"]).cloned().collect::<Vec<_>>()})
            }
            "links.list" => json!({"ok":true,"data":state.links}),
            "objects.snapshot" => json!({"ok":true,"data":snapshot(&state, &id)}),
            "objects.get" => {
                let response = json!({"ok":true,"data":state.objects.get(&id)});
                if state
                    .edit_after_get
                    .as_ref()
                    .is_some_and(|object| object["id"] == id)
                {
                    let object = state.edit_after_get.take().unwrap();
                    state.store(&id, object);
                }
                response
            }
            "objects.upsert" => {
                let object = request["object"].clone();
                let id = object["id"].as_str().unwrap().to_owned();
                if request["expectedSnapshot"] != snapshot(&state, &id) {
                    json!({"ok":false,"error":"object_conflict:stale_snapshot"})
                } else {
                    state.store(&id, object);
                    if let Some(object) = state.edit_after_write.take() {
                        state.store(&id, object);
                    }
                    json!({"ok":true,"data":true})
                }
            }
            "objects.delete" => {
                if request["expectedSnapshot"] != snapshot(&state, &id) {
                    json!({"ok":false,"error":"object_conflict:stale_snapshot"})
                } else {
                    state.objects.remove(&id);
                    state.revisions.remove(&id);
                    json!({"ok":true,"data":true})
                }
            }
            operation => panic!("unexpected RPC {operation}"),
        }
    };
    let response = response.to_string();
    write!(socket, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", response.len(), response).unwrap();
    true
}
