use super::{list_stream::read, Engine, EngineError, ErrorKind};
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    sync::atomic::{AtomicUsize, Ordering},
    thread::JoinHandle,
    time::Duration,
};

fn collect(body: &str) -> Result<Vec<Value>, EngineError> {
    let mut seen = Vec::new();
    read(body.as_bytes(), |object| {
        seen.push(object);
        Ok(())
    })?;
    Ok(seen)
}

/// The reading this module replaced: the whole answer as one tree.
fn whole(body: &str) -> Result<Vec<Value>, EngineError> {
    let value: Value = serde_json::from_str(body)
        .map_err(|e| EngineError::local(ErrorKind::Transport, e.to_string()))?;
    if value["ok"] != true {
        return Err(EngineError::engine(
            value["error"].as_str().unwrap_or("unknown"),
        ));
    }
    value
        .get("data")
        .ok_or_else(|| EngineError::local(ErrorKind::Transport, "no data"))?
        .as_array()
        .cloned()
        .ok_or_else(|| EngineError::local(ErrorKind::InvalidRequest, "not an array"))
}

fn note(id: usize) -> Value {
    json!({
        "id": format!("note:{id}"), "typeId": "core.note", "typeVersion": "0.2.0",
        "title": format!("Заметка «{id}» \u{1F9ED}"),
        "createdAt": "2026-10-22T09:00:00.000Z", "updatedAt": "2026-10-22T09:00:00.000Z",
        "contentJson": {"type": "doc", "content": [{"type": "paragraph",
            "content": [{"type": "text", "text": "строка\nи \"кавычки\" \\ ]}"}]}]},
        "propsJson": {"kind": "note", "size": 1.5, "big": u64::MAX, "low": -3, "none": null},
        "deletedAt": null
    })
}

#[test]
fn the_answer_reads_the_same_as_it_did_in_one_piece() {
    let notes = json!((0..40).map(note).collect::<Vec<_>>());
    let bodies = [
        format!(r#"{{"ok":true,"data":{notes}}}"#),
        format!(r#"{{"data":{notes},"ok":true}}"#),
        format!(r#"{{"v":{{"data":[1]}},"data":{notes},"more":[1,{{}}],"ok":true,"error":null}}"#),
        format!(" {{ \"ok\" : true , \"data\" : {notes} }} \n"),
        r#"{"ok":true,"data":[]}"#.into(),
        r#"{"ok":true,"data":[null,1,"a",[2],{"a":1,"a":2}]}"#.into(),
        format!(r#"{{"ok":false,"error":"busy","data":{notes}}}"#),
        format!(r#"{{"data":{notes},"error":"busy","ok":false}}"#),
        format!(r#"{{"data":{notes}}}"#),
        r#"{"ok":false,"error":"busy","data":null}"#.into(),
        r#"{"ok":false}"#.into(),
        r#"{"ok":1,"data":[]}"#.into(),
        r#"{"ok":true}"#.into(),
        r#"{"ok":true,"data":null}"#.into(),
        r#"{"ok":true,"data":{"id":"note:1","in":[1]}}"#.into(),
        r#"{"ok":true,"data":"[]"}"#.into(),
        r#"{"ok":true,"data":"\n"}"#.into(),
        r#"{"ok":true,"data":7}"#.into(),
        r#"{"ok":true,"data":-7}"#.into(),
        r#"{"ok":true,"data":7.5}"#.into(),
        r#"{"ok":true,"data":false}"#.into(),
        r#"{"ok":true,"data":[]} tail"#.into(),
        "".into(),
        "<html>".into(),
    ];
    for body in bodies {
        let short: String = body.chars().take(60).collect();
        match (whole(&body), collect(&body)) {
            (Ok(before), Ok(now)) => assert_eq!(before, now, "{short}"),
            (Err(before), Err(now)) => {
                assert_eq!(before.kind, now.kind, "{short}");
                if before.kind != ErrorKind::Transport && before.kind != ErrorKind::InvalidRequest {
                    assert_eq!(before.detail, now.detail, "{short}");
                }
            }
            (before, now) => panic!("{short}: was {before:?}, now {now:?}"),
        }
    }
}

#[test]
fn an_answer_cut_at_any_byte_is_an_error_not_a_shorter_list() {
    for body in [
        format!(r#"{{"ok":true,"data":[{},{}]}}"#, note(1), note(2)),
        format!(r#"{{"data":[{},{}],"ok":true}}"#, note(1), note(2)),
    ] {
        assert_eq!(collect(&body).unwrap().len(), 2);
        for end in 0..body.len() {
            let mut seen = 0;
            let cut = read(&body.as_bytes()[..end], |_| {
                seen += 1;
                Ok(())
            });
            assert_eq!(cut.unwrap_err().kind, ErrorKind::Transport, "cut at {end}");
        }
    }
}

#[test]
fn two_lists_in_one_answer_are_an_error() {
    let error = collect(r#"{"ok":true,"data":[1],"data":[]}"#).unwrap_err();
    assert_eq!(error.kind, ErrorKind::Transport);
}

/// Answers one request with `answer`, on a port the client finds as usual.
fn serve(
    timeout: Duration,
    answer: impl FnOnce(TcpStream) + Send + 'static,
) -> (Engine, std::path::PathBuf, JoinHandle<()>) {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let dir = std::env::temp_dir().join(format!(
        "atlas-list-{}-{}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    std::fs::create_dir_all(&dir).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let lock = json!({"format_version": 1, "official_build":false, "api_version": {"major": 1},
        "http_port": listener.local_addr().unwrap().port(), "auth_token": "a".repeat(64)});
    std::fs::write(dir.join("engine.lock.json"), lock.to_string()).unwrap();
    let server = std::thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut request = BufReader::new(stream.try_clone().unwrap());
        let mut length = 0;
        loop {
            let mut line = String::new();
            request.read_line(&mut line).unwrap();
            let line = line.to_ascii_lowercase();
            if let Some(value) = line.strip_prefix("content-length:") {
                length = value.trim().parse().unwrap();
            }
            if line.trim().is_empty() {
                break;
            }
        }
        request.read_exact(&mut vec![0; length]).unwrap();
        answer(stream);
    });
    let mut engine = Engine::with_timeout(timeout);
    engine.data_dir = Some(crate::store::data_dir::admitted(dir.clone()));
    (engine, dir, server)
}

fn body_of(count: usize) -> String {
    json!({"ok": true, "data": (0..count).map(note).collect::<Vec<_>>()}).to_string()
}

#[test]
fn a_connection_lost_on_the_way_is_an_error() {
    let body = body_of(200);
    let half = body.len() / 2;
    let length = format!("Content-Length: {}\r\n\r\n", body.len());
    let chunked = "Transfer-Encoding: chunked\r\n\r\n";
    let bytes = body.as_bytes();
    let chunk = |part: &[u8]| {
        let mut out = format!("{:x}\r\n", part.len()).into_bytes();
        out.extend_from_slice(part);
        out.extend_from_slice(b"\r\n");
        out
    };
    let cases = [
        ("length", [length.as_bytes(), &bytes[..half]].concat()),
        (
            "chunks",
            [chunked.as_bytes(), &chunk(&bytes[..half])].concat(),
        ),
        // The JSON is complete, the answer is not.
        ("last chunk", [chunked.as_bytes(), &chunk(bytes)].concat()),
        (
            "close",
            [b"Connection: close\r\n\r\n", &bytes[..half]].concat(),
        ),
    ];
    for (name, rest) in cases {
        let (engine, dir, server) = serve(Duration::from_secs(5), move |mut stream| {
            stream.write_all(b"HTTP/1.1 200 OK\r\n").unwrap();
            stream.write_all(&rest).unwrap();
        });
        let error = engine.notes_list().unwrap_err();
        assert_eq!(error.kind, ErrorKind::Transport, "{name}: {error:?}");
        server.join().unwrap();
        std::fs::remove_dir_all(dir).unwrap();
    }
}

#[test]
fn a_refusal_keeps_the_engines_own_code() {
    let (engine, dir, server) = serve(Duration::from_secs(5), |mut stream| {
        let body = r#"{"ok":false,"error":"rate_limited"}"#;
        write!(
            stream,
            "HTTP/1.1 429 Too Many\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        )
        .unwrap();
    });
    let error = engine.notes_list().unwrap_err();
    let expected = EngineError::engine("rate_limited");
    assert_eq!((error.kind, error.detail), (expected.kind, expected.detail));
    server.join().unwrap();
    std::fs::remove_dir_all(dir).unwrap();
}

fn drip(mut stream: TcpStream, body: &str, pieces: usize, pause: Duration) {
    write!(
        stream,
        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n",
        body.len()
    )
    .unwrap();
    for piece in body.as_bytes().chunks(body.len() / pieces + 1) {
        std::thread::sleep(pause);
        if stream.write_all(piece).is_err() {
            return;
        }
    }
}

#[test]
fn a_slow_answer_that_keeps_coming_is_read_to_the_end() {
    let (engine, dir, server) = serve(Duration::from_millis(600), |stream| {
        drip(stream, &body_of(100), 10, Duration::from_millis(120));
    });
    assert_eq!(engine.notes_list().unwrap().len(), 100);
    server.join().unwrap();
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn an_answer_that_went_quiet_is_an_error() {
    let (engine, dir, server) = serve(Duration::from_millis(200), |stream| {
        drip(stream, &body_of(100), 2, Duration::from_millis(900));
    });
    assert_eq!(engine.notes_list().unwrap_err().kind, ErrorKind::Transport);
    server.join().unwrap();
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn stopping_closes_the_connection_and_returns_the_reason() {
    let (engine, dir, server) = serve(Duration::from_secs(5), |mut stream| {
        write!(stream, "HTTP/1.1 200 OK\r\n\r\n{{\"ok\":true,\"data\":[").unwrap();
        let object = format!("{},", note(1));
        stream
            .set_write_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        // Endless list: only the client can end it.
        let error = loop {
            if let Err(error) = stream.write_all(object.as_bytes()) {
                break error;
            }
        };
        assert!(
            matches!(
                error.kind(),
                std::io::ErrorKind::BrokenPipe
                    | std::io::ErrorKind::ConnectionReset
                    | std::io::ErrorKind::ConnectionAborted
            ),
            "{error:?}"
        );
    });
    let mut seen = 0;
    let error = engine
        .list("core.note", |_| {
            seen += 1;
            if seen == 3 {
                return Err(EngineError::local(ErrorKind::Conflict, "enough"));
            }
            Ok(())
        })
        .unwrap_err();
    assert_eq!((seen, error.kind), (3, ErrorKind::Conflict));
    server.join().unwrap();
    std::fs::remove_dir_all(dir).unwrap();
}
