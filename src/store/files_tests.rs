use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

use serde_json::{json, Value};

use super::{address, Engine, PictureError, MAX_PICTURE_BYTES};

/// An Engine as far as pictures need one. `old` has no `/v1/files`.
struct Fake {
    engine: Engine,
    /// The requests, as `METHOD path` or the operation of an RPC.
    asked: Arc<Mutex<Vec<String>>>,
    objects: Arc<Mutex<Vec<Value>>>,
    _dir: tempdir::Dir,
}

mod tempdir {
    pub struct Dir(pub std::path::PathBuf);
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
}

fn fake(old: bool) -> Fake {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let dir =
        tempdir::Dir(std::env::temp_dir().join(format!("atlas-files-{}", uuid::Uuid::new_v4())));
    std::fs::create_dir_all(&dir.0).unwrap();
    let lock = json!({
        "format_version": 1,
        "official_build":false, "api_version": {"major": 1},
        "http_port": port,
        "auth_token": "a".repeat(64),
    });
    std::fs::write(dir.0.join("engine.lock.json"), lock.to_string()).unwrap();
    let asked: Arc<Mutex<Vec<String>>> = Arc::default();
    let objects: Arc<Mutex<Vec<Value>>> = Arc::default();
    let (log, held) = (asked.clone(), objects.clone());
    std::thread::spawn(move || {
        let mut files: Vec<Vec<u8>> = Vec::new();
        for stream in listener.incoming() {
            let mut stream = stream.unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut first = String::new();
            reader.read_line(&mut first).unwrap();
            let mut length = 0;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                    length = value.trim().parse().unwrap();
                }
                if line.trim().is_empty() {
                    break;
                }
            }
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            let mut parts = first.split(' ');
            let (method, path) = (parts.next().unwrap(), parts.next().unwrap());
            let (status, answer) = if path == "/v1/rpc" {
                let params: Value = serde_json::from_slice(&body).unwrap();
                let operation = params["operation"].as_str().unwrap().to_owned();
                log.lock().unwrap().push(operation.clone());
                let mut objects = held.lock().unwrap();
                let data = match operation.as_str() {
                    "objects.get" => objects
                        .iter()
                        .find(|object| object["id"] == params["id"])
                        .cloned()
                        .unwrap_or(Value::Null),
                    "objects.upsert" => {
                        objects.push(params["object"].clone());
                        json!(true)
                    }
                    _ => json!("absent"),
                };
                (
                    200,
                    json!({"ok": true, "data": data}).to_string().into_bytes(),
                )
            } else {
                log.lock().unwrap().push(format!("{method} {path}"));
                match (old, method) {
                    (true, _) => (404, Vec::new()),
                    (false, "PUT") => {
                        let sha256 = address(&body);
                        files.push(body);
                        (
                            200,
                            json!({"ok": true, "data": {"sha256": sha256}})
                                .to_string()
                                .into_bytes(),
                        )
                    }
                    (false, _) => match files.iter().find(|file| path.ends_with(&address(file))) {
                        Some(file) => (200, file.clone()),
                        None => (404, Vec::new()),
                    },
                }
            };
            let head = format!(
                "HTTP/1.1 {status} X\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
                answer.len()
            );
            stream.write_all(head.as_bytes()).unwrap();
            stream.write_all(&answer).unwrap();
        }
    });
    let mut engine = Engine::default();
    engine.data_dir = Some(crate::store::data_dir::admitted(dir.0.clone()));
    Fake {
        engine,
        asked,
        objects,
        _dir: dir,
    }
}

#[test]
fn a_stored_picture_reads_back_and_is_described_once() {
    let fake = fake(false);
    let bytes = b"not really a picture".to_vec();
    let sha256 = fake
        .engine
        .store_picture(&bytes, "a.png", "image/png")
        .unwrap();
    fake.engine
        .store_picture(&bytes, "b.png", "image/png")
        .unwrap();
    assert_eq!(fake.engine.file(&sha256).unwrap(), Some(bytes.clone()));
    let objects = fake.objects.lock().unwrap();
    assert_eq!(objects.len(), 1);
    assert_eq!(objects[0]["id"], format!("image:{sha256}"));
    assert_eq!(objects[0]["typeId"], "core.image");
    assert_eq!(objects[0]["propsJson"]["fileName"], "a.png");
    assert_eq!(objects[0]["propsJson"]["sizeBytes"], bytes.len());
    assert_eq!(objects[0]["propsJson"]["extensions"]["sha256"], sha256);
}

#[test]
fn a_file_that_has_not_come_is_not_an_error() {
    assert_eq!(fake(false).engine.file(&"0".repeat(64)).unwrap(), None);
}

#[test]
fn an_engine_without_files_is_told_apart_and_gets_no_object() {
    let fake = fake(true);
    let stored = fake.engine.store_picture(b"x", "a.png", "image/png");
    assert!(matches!(stored, Err(PictureError::OldEngine)), "{stored:?}");
    assert!(fake.objects.lock().unwrap().is_empty());
}

#[test]
fn a_picture_over_the_limit_is_not_sent() {
    let fake = fake(false);
    let stored = fake
        .engine
        .store_picture(&vec![0; MAX_PICTURE_BYTES + 1], "a.png", "image/png");
    assert!(matches!(stored, Err(PictureError::TooLarge)));
    assert!(fake.asked.lock().unwrap().is_empty());
}

/// Against a real Engine (see `engine_e2e_tests.rs`):
/// `ATLAS_E2E_DATA_DIR=<dir> cargo nextest run a_real_engine_keeps_a_picture --run-ignored=only`
#[test]
#[ignore = "needs a running Engine"]
fn a_real_engine_keeps_a_picture() {
    let mut engine = Engine::default();
    engine.data_dir = Some(crate::store::data_dir::admitted(
        std::env::var_os("ATLAS_E2E_DATA_DIR").expect("ATLAS_E2E_DATA_DIR"),
    ));
    let mut bytes = Vec::new();
    image::RgbImage::new(3, 2)
        .write_to(
            &mut std::io::Cursor::new(&mut bytes),
            image::ImageFormat::Png,
        )
        .unwrap();
    bytes.resize(5 * 1024 * 1024, 0);
    let sha256 = engine
        .store_picture(&bytes, "shot.png", "image/png")
        .unwrap();
    engine
        .store_picture(&bytes, "again.png", "image/png")
        .unwrap();
    assert_eq!(engine.file(&sha256).unwrap(), Some(bytes));
    assert_eq!(engine.file(&"0".repeat(64)).unwrap(), None);
    let object = engine
        .rpc("objects.get", json!({"id": format!("image:{sha256}")}))
        .unwrap();
    assert_eq!(object["title"], "shot.png", "{object}");
    assert_eq!(object["propsJson"]["width"], 3, "{object}");
}
