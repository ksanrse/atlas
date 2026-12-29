//! One note in full, for the page that opens it. The read has a thread of its
//! own: the notes thread may be busy with the whole library for seconds. The
//! screen numbers its questions and drops the answer it no longer waits for.

use std::sync::Arc;
use std::thread;

use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use super::note_json;
use crate::store::{Engine, EngineError, Note};

pub(super) struct BodyAsk {
    pub(super) id: String,
    request: u64,
}

impl BodyAsk {
    pub(super) fn parse(args: &Value) -> Option<Self> {
        Some(Self {
            id: args["id"].as_str()?.to_owned(),
            // The script's numbers can arrive as floats.
            request: args["request"].as_f64()? as u64,
        })
    }

    /// No note and no failure means that there is no such note.
    fn answer(&self, read: &Result<Option<Note>, EngineError>) -> Value {
        json!({
            "id": self.id,
            "request": self.request,
            "note": read.as_ref().ok().and_then(Option::as_ref).map(note_json),
            "failed": read.is_err(),
        })
    }

    pub(super) fn emit(
        &self,
        context: &ComponentContext,
        read: &Result<Option<Note>, EngineError>,
    ) {
        context.emit("noteBody", self.answer(read));
    }
}

pub(super) fn read(context: ComponentContext, engine: Arc<Engine>, ask: BodyAsk) {
    thread::spawn(move || {
        let read = engine.note_get(&ask.id);
        if let Err(error) = &read {
            eprintln!("[atlas-notes] read failed: {error}");
        }
        ask.emit(&context, &read);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::ErrorKind;

    #[test]
    fn a_missing_note_and_a_failed_read_are_two_answers() {
        let ask = BodyAsk::parse(&json!({"id": "n1", "request": 7.0})).unwrap();
        let note = Note::demo_doc("n1", "Имя", &json!({"type": "doc", "content": []}), "");
        let found = ask.answer(&Ok(Some(note)));
        assert_eq!(found["request"], 7);
        assert_eq!(found["note"]["doc"]["type"], "doc");
        assert_eq!(found["failed"], false);
        let gone = ask.answer(&Ok(None));
        assert_eq!(
            (&gone["note"], &gone["failed"]),
            (&json!(null), &json!(false))
        );
        let failed = ask.answer(&Err(EngineError::local(ErrorKind::Transport, "нет связи")));
        assert_eq!(
            (&failed["note"], &failed["failed"]),
            (&json!(null), &json!(true))
        );
    }
}
