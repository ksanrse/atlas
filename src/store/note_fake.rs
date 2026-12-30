//! An Engine for the tests of the notes' reading: `objects.list` by type, by
//! summaries and by ids, and the event socket.

use super::Engine;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use tungstenite::Message;

/// A change somebody else makes to what is stored.
pub(super) type Change = Box<dyn FnOnce(&mut Vec<Value>) + Send>;

/// What is to happen to one of the requests to come.
pub(super) enum Trick {
    /// The Engine's objects change before this answer.
    Before(Change),
    /// The connection breaks in the middle of the answer.
    Cut,
    /// `{ok: false}`.
    Refuse,
}

#[derive(Default)]
pub(super) struct State {
    pub(super) objects: Vec<Value>,
    /// The params of every `objects.list` so far.
    pub(super) asked: Vec<Value>,
    /// By how many requests from now.
    pub(super) tricks: Vec<(usize, Trick)>,
    listeners: Vec<Sender<Option<Message>>>,
}

pub(super) struct FakeEngine {
    state: Arc<Mutex<State>>,
    dir: PathBuf,
}

impl Drop for FakeEngine {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

impl FakeEngine {
    pub(super) fn start(objects: Vec<Value>) -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let name = format!(
            "atlas-notes-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let dir = std::env::temp_dir().join(name);
        std::fs::create_dir_all(&dir).unwrap();
        let http = TcpListener::bind("127.0.0.1:0").unwrap();
        let events = TcpListener::bind("127.0.0.1:0").unwrap();
        let lock = json!({
            "format_version": 1, "official_build":false, "api_version": {"major": 1}, "auth_token": "a".repeat(64),
            "http_port": http.local_addr().unwrap().port(),
            "ws_port": events.local_addr().unwrap().port(),
        });
        std::fs::write(dir.join("engine.lock.json"), lock.to_string()).unwrap();
        let state = Arc::new(Mutex::new(State {
            objects,
            ..State::default()
        }));
        let own = state.clone();
        std::thread::spawn(move || {
            for stream in http.incoming() {
                answer(&own, stream.unwrap());
            }
        });
        let own = state.clone();
        std::thread::spawn(move || {
            for stream in events.incoming() {
                listen(&own, stream.unwrap());
            }
        });
        Self { state, dir }
    }

    pub(super) fn client(&self) -> Engine {
        let mut engine = Engine::default();
        engine.data_dir = Some(crate::store::data_dir::admitted(self.dir.clone()));
        engine
    }

    pub(super) fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap()
    }

    /// The requests made since the last call.
    pub(super) fn asked(&self) -> Vec<Value> {
        std::mem::take(&mut self.state().asked)
    }

    pub(super) fn trick(&self, after: usize, trick: Trick) {
        self.state().tricks.push((after, trick));
    }

    /// Stores the object without a word to the listeners.
    pub(super) fn put(&self, object: Value) {
        put(&mut self.state().objects, object);
    }

    pub(super) fn remove(&self, id: &str) {
        self.state().objects.retain(|object| object["id"] != id);
    }

    pub(super) fn tell(&self, id: &str) {
        self.send(&json!({"event": "objects.changed", "id": id, "typeId": "core.note"}));
    }

    pub(super) fn send(&self, event: &Value) {
        let message = Message::Text(event.to_string().into());
        for listener in &self.state().listeners {
            let _ = listener.send(Some(message.clone()));
        }
    }

    pub(super) fn hang_up(&self) {
        for listener in self.state().listeners.drain(..) {
            let _ = listener.send(None);
        }
    }

    pub(super) fn listeners(&self) -> usize {
        self.state().listeners.len()
    }
}

pub(super) fn put(objects: &mut Vec<Value>, object: Value) {
    objects.retain(|old| old["id"] != object["id"]);
    objects.push(object);
}

fn listen(state: &Mutex<State>, stream: TcpStream) {
    let mut socket = tungstenite::accept(stream).unwrap();
    socket.read().unwrap();
    let hello = json!({"kind": "hello_ok"}).to_string();
    let (sender, messages) = channel();
    state.lock().unwrap().listeners.push(sender);
    socket.send(Message::Text(hello.into())).unwrap();
    std::thread::spawn(move || {
        while let Ok(Some(message)) = messages.recv() {
            if socket.send(message).is_err() {
                return;
            }
        }
        let _ = socket.close(None);
        let _ = socket.flush();
    });
}

fn answer(state: &Mutex<State>, mut stream: TcpStream) {
    let mut request = BufReader::new(stream.try_clone().unwrap());
    let mut length = 0;
    loop {
        let mut line = String::new();
        request.read_line(&mut line).unwrap();
        if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
            length = value.trim().parse().unwrap();
        }
        if line.trim().is_empty() {
            break;
        }
    }
    let mut body = vec![0; length];
    request.read_exact(&mut body).unwrap();
    let params: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(params["operation"], "objects.list");

    let mut state = state.lock().unwrap();
    let mut trick = None;
    let mut waiting = Vec::new();
    for (after, one) in std::mem::take(&mut state.tricks) {
        match after {
            0 => trick = Some(one),
            _ => waiting.push((after - 1, one)),
        }
    }
    state.tricks = waiting;
    let mut end = None;
    match trick {
        Some(Trick::Before(change)) => change(&mut state.objects),
        Some(Trick::Cut) => end = Some(2),
        Some(Trick::Refuse) => end = Some(0),
        None => {}
    }
    let data: Vec<Value> = (state.objects.iter())
        .filter(|object| match params["ids"].as_array() {
            Some(ids) => ids.contains(&object["id"]),
            None => object["typeId"] == params["typeId"],
        })
        .cloned()
        .map(|mut object| {
            if params["summaries"] == true {
                object.as_object_mut().unwrap().remove("contentJson");
            }
            object
        })
        .collect();
    state.asked.push(params);
    drop(state);
    let body = match end {
        Some(0) => json!({"ok": false, "error": "busy"}),
        _ => json!({"ok": true, "data": data}),
    }
    .to_string();
    let sent = body.len() / end.unwrap_or(1).max(1);
    let head = format!(
        "HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(&body.as_bytes()[..sent]);
}

pub(super) fn note(id: &str, text: &str) -> Value {
    json!({
        "id": id, "typeId": "core.note", "typeVersion": "0.2.0", "title": id,
        "createdAt": "2026-12-29T09:00:00.000Z", "updatedAt": "2026-12-29T09:00:00.000Z",
        "contentJson": {"type": "doc", "content": [
            {"type": "paragraph", "content": [{"type": "text", "text": text}]}]},
        "propsJson": {"description": text, "kind": "note"},
        "deletedAt": null
    })
}

pub(super) fn entry(id: &str, text: &str) -> Value {
    let mut entry = note(id, text);
    entry["propsJson"]["kind"] = json!("journal");
    entry
}
