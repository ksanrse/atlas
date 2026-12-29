//! Notes are `core.note` objects: the kernel's own note type, not one Atlas
//! declares. That is what makes a note readable by another application, and it
//! keeps the body under the kernel's rich-text contract.
//!
//! The body is a document of the contract's shape
//! (`application/vnd.kosmos.richtext+json`) and rides in `contentJson`;
//! `propsJson.description` keeps the same content as plain text, which is what
//! the note list shows. A note says `kind = "note"` — that is how the journal
//! tells itself apart — and carries no props bag: the schema is closed.

use super::object_version::fingerprint;
use super::{ops, types, Engine, EngineError, ErrorKind};
use serde_json::{json, Value};

pub(super) const NOTE_TYPE: &str = types::NOTE_TYPE;
pub(super) const NOTE_VERSION: &str = types::NOTE_VERSION;
/// Journal entries used to be notes carrying this marker. The notes screen
/// still leaves them to the Journal screen.
const JOURNAL_MARKER: &str = "entry_kind";

#[derive(Clone, Debug, PartialEq)]
pub struct Note {
    pub id: String,
    pub title: String,
    /// The rich text document (`contentJson`), the shape the editor speaks.
    pub doc: Value,
    /// The same content as plain text, for the list and for search.
    pub text: String,
    pub created_at: String,
    pub updated_at: String,
    /// What the note was read from; a save or a delete names it.
    pub version: String,
    /// The text is there, and the document it should be drawn from is not:
    /// writing the note back would replace that text with nothing.
    pub unreadable: bool,
}

impl Note {
    /// A demo note over a document the demo thread received from the screen.
    pub fn demo_doc(id: &str, title: &str, doc: &Value, updated_at: &str) -> Self {
        let doc = body_doc(doc);
        Self {
            id: id.to_owned(),
            title: title.to_owned(),
            text: plain_text(&doc),
            doc,
            created_at: updated_at.to_owned(),
            updated_at: updated_at.to_owned(),
            version: String::new(),
            unreadable: false,
        }
    }
}

impl Engine {
    pub fn notes_list(&self) -> Result<Vec<Note>, EngineError> {
        let objects = self.rpc(ops::OBJECTS_LIST, json!({"typeId": NOTE_TYPE}))?;
        let objects = objects
            .as_array()
            .ok_or_else(|| invalid("objects.list did not return an array"))?;
        let mut notes = Vec::new();
        for object in objects {
            if !is_note(object) {
                continue;
            }
            let note = self.note_from(object)?;
            notes.push(note);
        }
        notes.sort_by(|left, right| {
            right
                .updated_at
                .cmp(&left.updated_at)
                .then(left.id.cmp(&right.id))
        });
        Ok(notes)
    }

    pub fn notes_create(&self, title: &str, doc: &Value) -> Result<Note, EngineError> {
        let title = clean_title(title);
        let id = format!("note:{}", uuid::Uuid::new_v4());
        let expected = self.snapshot(&id)?;
        if expected["exists"] == true {
            return Err(conflict("generated note id already exists"));
        }
        let now = now();
        let object = json!({
            "id": id,
            "typeId": NOTE_TYPE,
            "typeVersion": NOTE_VERSION,
            "title": title,
            "createdAt": now,
            "updatedAt": now,
            "contentJson": body_doc(doc),
            "propsJson": note_props(&plain_text(doc), None),
            "deletedAt": null
        });
        self.upsert_note(object, expected)?;
        let created = self.rpc(ops::OBJECTS_GET, json!({"id": id}))?;
        if created.is_null() {
            return Err(invalid("created note missing"));
        }
        self.note_from(&created)
    }

    pub(super) fn note_from(&self, object: &Value) -> Result<Note, EngineError> {
        let id = object["id"]
            .as_str()
            .ok_or_else(|| invalid("note has no id"))?;
        Ok(Note {
            id: id.to_owned(),
            title: object["title"].as_str().unwrap_or_default().to_owned(),
            doc: body_doc(&object["contentJson"]),
            text: note_text(object),
            created_at: object["createdAt"].as_str().unwrap_or_default().to_owned(),
            updated_at: object["updatedAt"].as_str().unwrap_or_default().to_owned(),
            version: fingerprint(object),
            unreadable: is_unreadable(object),
        })
    }

    pub(super) fn upsert_note(&self, object: Value, expected: Value) -> Result<(), EngineError> {
        let result = self.rpc(
            ops::OBJECTS_UPSERT,
            json!({"object": object, "expectedSnapshot": expected}),
        )?;
        if result == true {
            Ok(())
        } else {
            Err(EngineError::local(
                ErrorKind::Transport,
                "objects.upsert returned non-true data",
            ))
        }
    }
}

pub(super) fn is_note(object: &Value) -> bool {
    object["typeId"] == NOTE_TYPE
        && object.get("deletedAt").is_none_or(Value::is_null)
        && object["propsJson"]["kind"] != "journal"
        && object["propsJson"]["extensions"]
            .get(JOURNAL_MARKER)
            .is_none_or(Value::is_null)
}

/// The props of a note: `description`, `kind`, and a clip when one is there to
/// keep. `core.note` 0.2.0 declares nothing else, and no extra key is allowed.
pub(super) fn note_props(text: &str, voice: Option<Value>) -> Value {
    let mut props = json!({"description": text, "kind": "note"});
    if let Some(voice) = voice.filter(|voice| !voice.is_null()) {
        props["voice"] = voice;
    }
    props
}

/// The plain text of a note: the field the contract requires, else the text
/// the document holds.
pub(super) fn note_text(object: &Value) -> String {
    object["propsJson"]["description"]
        .as_str()
        .map(str::to_owned)
        .unwrap_or_else(|| plain_text(&object["contentJson"]))
}

/// A document the contract accepts: the editor's own, or an empty one when the
/// app sent nothing.
pub(super) fn body_doc(doc: &Value) -> Value {
    if is_document(doc) {
        doc.clone()
    } else {
        document("")
    }
}

/// Whether the note says it has a text its document does not carry: the body is
/// missing, is not a document, or is an empty one.
pub(super) fn is_unreadable(object: &Value) -> bool {
    let body = &object["contentJson"];
    let described = object["propsJson"]["description"]
        .as_str()
        .is_some_and(|text| !text.trim().is_empty());
    if is_document(body) {
        let blank = body["content"].as_array().is_none_or(Vec::is_empty);
        return described && blank;
    }
    // A body of a shape nobody here knows is not ours to replace, whatever the
    // description says.
    described || !(body.is_null() || *body == json!({}))
}

fn is_document(doc: &Value) -> bool {
    doc.get("type").and_then(Value::as_str) == Some("doc")
}

/// Lines to a `doc`: one paragraph per line, blank lines dropped. Used for an
/// empty body and for the demo notes.
pub(super) fn document(body: &str) -> Value {
    let mut content = Vec::new();
    for line in body.lines() {
        if line.trim().is_empty() {
            continue;
        }
        content.push(json!({
            "type": "paragraph",
            "content": [{"type": "text", "text": line}]
        }));
    }
    json!({"type": "doc", "content": content})
}

pub(super) fn plain_text(content: &Value) -> String {
    fn collect(value: &Value, output: &mut String) {
        match value {
            Value::Object(object) => {
                if let Some(text) = object.get("text").and_then(Value::as_str) {
                    output.push_str(text);
                } else if let Some(children) = object.get("content").and_then(Value::as_array) {
                    for child in children {
                        collect(child, output);
                    }
                    // Blocks end their line: a paragraph, a heading, a row, a
                    // list item and the list around it all end somewhere.
                    if object.get("type").and_then(Value::as_str) != Some("text") {
                        output.push('\n');
                    }
                }
            }
            Value::Array(values) => {
                for value in values {
                    collect(value, output);
                }
            }
            _ => {}
        }
    }
    let mut text = String::new();
    collect(content, &mut text);
    text.trim_end().to_owned()
}

pub(super) fn clean_title(title: &str) -> String {
    let title = title.trim();
    if title.is_empty() {
        "Без названия".to_owned()
    } else {
        title.to_owned()
    }
}

pub(super) fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub(super) fn invalid(detail: &str) -> EngineError {
    EngineError::local(ErrorKind::InvalidRequest, detail)
}

fn conflict(detail: &str) -> EngineError {
    EngineError::local(ErrorKind::Conflict, detail)
}
