//! `pictures.store` and `pictures.read`: the screen's way to the pictures of
//! notes, answered on `pictureStored` and `pictureRead`. A demo has no Engine
//! and keeps them in memory. Everything here runs off the UI thread.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use crate::store::{address, describe, Engine, PictureError, MAX_PICTURE_BYTES};

const ADDRESS: &str = "mundus://image/";

type Memory = Mutex<HashMap<String, Arc<Vec<u8>>>>;

/// Where pictures are kept.
#[derive(Clone)]
pub(super) enum Pictures {
    Engine(Arc<Engine>),
    Demo(&'static Memory),
}

impl Pictures {
    pub(super) fn new(engine: &Arc<Engine>, demo: bool) -> Self {
        // One for the process: every window of a demo sees the same pictures.
        static DEMO: OnceLock<Memory> = OnceLock::new();
        if demo {
            Self::Demo(DEMO.get_or_init(Default::default))
        } else {
            Self::Engine(engine.clone())
        }
    }

    fn keep(&self, bytes: Vec<u8>, name: &str, mime: &str) -> Result<String, PictureError> {
        match self {
            Self::Engine(engine) => engine.store_picture(&bytes, name, mime),
            Self::Demo(_) if bytes.len() > MAX_PICTURE_BYTES => Err(PictureError::TooLarge),
            Self::Demo(memory) => {
                let sha256 = address(&bytes);
                let mut memory = memory.lock().unwrap_or_else(|held| held.into_inner());
                memory.insert(sha256.clone(), Arc::new(bytes));
                Ok(sha256)
            }
        }
    }

    /// The picture as a `data:` URI; `None` while there is no such file.
    fn data(&self, sha256: &str, mime: &str) -> Result<Option<String>, String> {
        if sha256.len() != 64 || !sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Ok(None);
        }
        let uri = |bytes: &[u8]| {
            let mime = describe(bytes).0.unwrap_or(mime);
            format!("data:{mime};base64,{}", STANDARD.encode(bytes))
        };
        match self {
            Self::Engine(engine) => engine
                .file(sha256)
                .map(|bytes| bytes.map(|bytes| uri(&bytes)))
                .map_err(|error| error.to_string()),
            Self::Demo(memory) => Ok(memory
                .lock()
                .unwrap_or_else(|held| held.into_inner())
                .get(sha256)
                .map(|bytes| uri(bytes))),
        }
    }

    /// The document with its pictures in it, for a file that leaves the app.
    pub(super) fn inline_doc(&self, doc: &mut Value) {
        if doc["type"] == "image" {
            let found = doc["attrs"]["src"]
                .as_str()
                .and_then(|src| src.strip_prefix(ADDRESS))
                .and_then(|sha256| self.data(sha256, "image/png").ok().flatten());
            // One that is not here is drawn as its description.
            if let Some(found) = found {
                doc["attrs"]["src"] = json!(found);
            }
        }
        if let Some(content) = doc["content"].as_array_mut() {
            content.iter_mut().for_each(|node| self.inline_doc(node));
        }
    }

    /// The same for Markdown. A picture that is not here leaves no address.
    pub(super) fn inline_markdown(&self, text: &str) -> String {
        let mut done = String::new();
        let mut rest = text;
        while let Some(at) = rest.find(ADDRESS) {
            let (before, from) = rest.split_at(at);
            let after = &from[ADDRESS.len()..];
            let end = after
                .find(|letter: char| !letter.is_ascii_hexdigit())
                .unwrap_or(after.len());
            let (sha256, after) = after.split_at(end);
            match self.data(sha256, "image/png").ok().flatten() {
                Some(found) => {
                    done.push_str(before);
                    done.push_str(&found);
                    rest = after;
                }
                None => {
                    let start = before.rfind("![").unwrap_or(before.len());
                    done.push_str(&before[..start]);
                    done.push_str("[Изображение]");
                    rest = after.find(')').map_or(after, |close| &after[close + 1..]);
                }
            }
        }
        done.push_str(rest);
        done
    }
}

pub(super) fn store(args: &Value, context: ComponentContext, pictures: Pictures) {
    let Some(request) = args.get("request").and_then(Value::as_u64) else {
        return;
    };
    let text = |key: &str| args.get(key).and_then(Value::as_str).unwrap_or_default();
    let (name, mime, data) = (
        text("name").to_owned(),
        text("mime").to_owned(),
        text("data").to_owned(),
    );
    std::thread::spawn(move || {
        context.emit(
            "pictureStored",
            stored(&pictures, request, &name, &mime, &data),
        );
    });
}

fn stored(pictures: &Pictures, request: u64, name: &str, mime: &str, data: &str) -> Value {
    let kept = STANDARD
        .decode(data)
        .map_err(|error| error.to_string())
        .map(|bytes| pictures.keep(bytes, name, mime));
    let error = match kept {
        Ok(Ok(sha256)) => return json!({ "request": request, "sha256": sha256 }),
        Ok(Err(PictureError::OldEngine)) => "old-engine",
        Ok(Err(PictureError::TooLarge)) => "too-large",
        Ok(Err(PictureError::Engine(error))) => {
            eprintln!("atlas: picture was not stored: {error}");
            "failed"
        }
        Err(error) => {
            eprintln!("atlas: picture was not stored: {error}");
            "failed"
        }
    };
    json!({ "request": request, "error": error })
}

pub(super) fn read(args: &Value, context: ComponentContext, pictures: Pictures) {
    let Some(sha256) = args.get("sha256").and_then(Value::as_str) else {
        return;
    };
    let sha256 = sha256.to_owned();
    std::thread::spawn(move || {
        let found = pictures.data(&sha256, "image/png");
        context.emit("pictureRead", answer(sha256, found));
    });
}

/// Tells the screen of a file that has come from another device.
pub(super) fn arrived(context: ComponentContext) -> impl FnMut(String) + Send + 'static {
    move |sha256| {
        context.emit("pictureArrived", json!({ "sha256": sha256 }));
    }
}

/// A file that is not here and a read that did not happen are told apart.
fn answer(sha256: String, found: Result<Option<String>, String>) -> Value {
    match found {
        Ok(data) => json!({ "sha256": sha256, "data": data }),
        Err(error) => {
            eprintln!("atlas: picture was not read: {error}");
            json!({ "sha256": sha256, "data": null, "failed": true })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn demo() -> Pictures {
        Pictures::new(&Arc::new(Engine::default()), true)
    }

    /// The answer's address for `bytes` stored in a demo.
    fn kept(bytes: &[u8]) -> String {
        let answer = stored(&demo(), 7, "a.png", "image/png", &STANDARD.encode(bytes));
        assert_eq!(answer["request"], 7);
        format!("{ADDRESS}{}", answer["sha256"].as_str().unwrap())
    }

    #[test]
    fn a_read_that_failed_is_not_a_missing_file() {
        let missing = answer("a".into(), Ok(None));
        assert_eq!(missing["data"], Value::Null);
        assert_eq!(missing["failed"], Value::Null);
        let failed = answer("a".into(), Err("no engine".into()));
        assert_eq!(failed["data"], Value::Null);
        assert_eq!(failed["failed"], true);
    }

    #[test]
    fn a_demo_keeps_pictures_in_memory_and_exports_them() {
        let src = kept(b"in memory");
        let found = format!("data:image/png;base64,{}", STANDARD.encode(b"in memory"));
        let mut doc = json!({"type": "doc", "content": [
            {"type": "paragraph", "content": [{"type": "image", "attrs": {"src": src}}]},
        ]});
        demo().inline_doc(&mut doc);
        assert_eq!(
            doc["content"][0]["content"][0]["attrs"]["src"],
            found.as_str()
        );
        assert_eq!(
            demo().inline_markdown(&format!("до ![кот|320]({src}) после")),
            format!("до ![кот|320]({found}) после")
        );
    }

    #[test]
    fn a_stored_picture_is_a_picture_in_the_pdf() {
        let mut png = std::io::Cursor::new(Vec::new());
        image::RgbaImage::from_pixel(8, 4, image::Rgba([200, 40, 40, 255]))
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let mut doc = json!({"type": "doc", "content": [{"type": "paragraph", "content": [
            {"type": "image", "attrs": {"src": kept(&png.into_inner())}},
        ]}]});
        let has_image = |doc: &Value| {
            let pdf = crate::note_pdf::render("Снимок", doc).unwrap();
            let drawn = b"/Subtype/Image";
            pdf.windows(drawn.len()).any(|at| at == drawn)
        };
        assert!(!has_image(&doc));
        demo().inline_doc(&mut doc);
        assert!(has_image(&doc));
    }

    #[test]
    fn a_picture_that_is_not_here_leaves_no_address_in_markdown() {
        let gone = format!("{ADDRESS}{}", "0".repeat(64));
        assert_eq!(
            demo().inline_markdown(&format!("а ![кот]({gone} \"кот\") б ![]({gone})")),
            "а [Изображение] б [Изображение]"
        );
    }

    #[test]
    fn a_data_that_is_not_base64_is_refused() {
        let answer = stored(&demo(), 1, "a.png", "image/png", "***");
        assert_eq!(answer, json!({"request": 1, "error": "failed"}));
    }
}
