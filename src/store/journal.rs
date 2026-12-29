//! Journal entries are notes: `core.note` objects with `kind = "journal"`. A
//! note without that kind is somebody else's note and stays out of the journal.
//! The clip of a voice entry rides in `voice` (`{durationMs, peaks, data}`).
//!
//! Three older shapes are still read: an Atlas journal object
//! (`com.mundus.atlas.journal`), a note with `extensions.entry_kind = "journal"`
//! and the clip in `extensions.voice`. `migrate` rewrites them; until it does,
//! they open here exactly as before.
use super::{ops, types, Engine, EngineError, ErrorKind};
use serde_json::{json, Value};
use std::hash::{DefaultHasher, Hash, Hasher};

const NOTE_TYPE: &str = types::NOTE_TYPE;
const NOTE_VERSION: &str = types::NOTE_VERSION;
/// Journal notes written before the journal became a `core.note` kind.
pub(super) const LEGACY_NOTE_TYPE: &str = types::LEGACY_JOURNAL_TYPE;
pub(super) const NOTE_TYPES: [&str; 2] = [NOTE_TYPE, LEGACY_NOTE_TYPE];

#[derive(Clone, Debug, PartialEq)]
pub struct JournalEntry {
    pub id: String,
    pub text: String,
    pub created_at: String,
    pub updated_at: String,
    /// A voice note: `{durationMs, peaks, data}` with Opus in base64.
    pub voice: Option<Value>,
    /// Fingerprint of the stored object this entry was read from. A write goes
    /// through only while the object is still that one. Opaque to the screen,
    /// which sends back the version it opened for an edit.
    pub version: String,
}

impl JournalEntry {
    /// An entry the demo screen shows; nothing is stored.
    pub fn demo(id: &str, text: &str, created_at: &str) -> Self {
        Self {
            id: id.to_owned(),
            text: text.to_owned(),
            created_at: created_at.to_owned(),
            updated_at: created_at.to_owned(),
            voice: None,
            version: String::new(),
        }
    }
}

/// The current time as an RFC 3339 stamp in UTC, the shape Engine writes.
pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

impl Engine {
    /// Entries under either note type: `objects.list` takes one `typeId`.
    pub fn journal_list(&self) -> Result<Vec<JournalEntry>, EngineError> {
        let mut entries = Vec::new();
        for type_id in NOTE_TYPES {
            let objects = self.rpc(ops::OBJECTS_LIST, json!({"typeId":type_id}))?;
            let objects = objects
                .as_array()
                .ok_or_else(|| invalid("objects.list did not return an array"))?;
            for object in objects {
                if object["typeId"] != *type_id || !is_active_journal(object) {
                    continue;
                }
                entries.push(entry_from(object)?);
            }
        }
        entries.sort_by(|a, b| a.created_at.cmp(&b.created_at).then(a.id.cmp(&b.id)));
        Ok(entries)
    }

    pub fn journal_create(&self, text: &str) -> Result<JournalEntry, EngineError> {
        self.journal_create_with(text, None)
    }

    /// A voice note: the text may stay empty, the clip carries the entry.
    pub fn journal_create_voice(
        &self,
        text: &str,
        voice: Value,
    ) -> Result<JournalEntry, EngineError> {
        self.journal_create_with(text, Some(voice))
    }

    fn journal_create_with(
        &self,
        text: &str,
        voice: Option<Value>,
    ) -> Result<JournalEntry, EngineError> {
        if text.trim().is_empty() && voice.is_none() {
            return Err(invalid("journal entry is empty"));
        }
        let id = format!("journal:{}", uuid::Uuid::new_v4());
        let expected = self.snapshot(&id)?;
        if expected["exists"] == true {
            return Err(conflict("generated journal id already exists"));
        }
        let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
        let object = json!({
            "id": id,
            "typeId": NOTE_TYPE,
            "typeVersion": NOTE_VERSION,
            "title": "Запись",
            "createdAt": now,
            "updatedAt": now,
            "contentJson": document(text),
            "propsJson": journal_props(text, voice),
            "deletedAt": null
        });
        self.upsert_journal(object, expected)?;
        self.journal_read(&id)?
            .ok_or_else(|| EngineError::local(ErrorKind::Malformed, "created journal note missing"))
    }

    pub fn journal_update(
        &self,
        id: &str,
        version: &str,
        text: &str,
    ) -> Result<JournalEntry, EngineError> {
        if text.trim().is_empty() {
            return Err(invalid("journal entry is empty"));
        }
        let (mut object, expected) = self.journal_guard(id, version)?;
        object["contentJson"] = document(text);
        object["typeId"] = json!(NOTE_TYPE);
        object["typeVersion"] = json!(NOTE_VERSION);
        object["updatedAt"] =
            json!(chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true));
        // The clip is not part of this edit: keep the one the entry has, under
        // either the current or the older shape.
        object["propsJson"] = journal_props(text, voice_of(&object));
        self.upsert_journal(object, expected)?;
        self.journal_read(id)?
            .ok_or_else(|| EngineError::local(ErrorKind::Malformed, "updated journal note missing"))
    }

    pub fn journal_delete(&self, id: &str, version: &str) -> Result<(), EngineError> {
        let (_, expected) = self.journal_guard(id, version)?;
        let result = self.rpc(
            ops::OBJECTS_DELETE,
            json!({"id": id, "expectedSnapshot": expected}),
        )?;
        if result == true {
            Ok(())
        } else {
            Err(EngineError::local(
                ErrorKind::Transport,
                "objects.delete returned non-true data",
            ))
        }
    }

    pub(super) fn snapshot(&self, id: &str) -> Result<Value, EngineError> {
        self.rpc(ops::OBJECTS_SNAPSHOT, json!({"id": id}))
    }

    fn journal_read(&self, id: &str) -> Result<Option<JournalEntry>, EngineError> {
        let object = self.rpc(ops::OBJECTS_GET, json!({"id": id}))?;
        if object.is_null() || !is_active_journal(&object) {
            return Ok(None);
        }
        entry_from(&object).map(Some)
    }

    /// The stored object under `id` and the snapshot a write has to expect,
    /// or a conflict when it is no longer the one `version` was read from. The
    /// snapshot is taken before the read: a write that lands in between changes
    /// the fingerprint, a later one fails the Engine's own check.
    fn journal_guard(&self, id: &str, version: &str) -> Result<(Value, Value), EngineError> {
        let expected = self.snapshot(id)?;
        let object = self.rpc(ops::OBJECTS_GET, json!({"id": id}))?;
        if object.is_null() || !is_active_journal(&object) {
            return Err(conflict(
                "journal note is missing or no longer a journal entry",
            ));
        }
        if fingerprint(&object) != version {
            return Err(conflict("journal note changed since it was read"));
        }
        Ok((object, expected))
    }

    fn upsert_journal(&self, object: Value, expected: Value) -> Result<(), EngineError> {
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

fn entry_from(object: &Value) -> Result<JournalEntry, EngineError> {
    Ok(JournalEntry {
        id: object["id"]
            .as_str()
            .ok_or_else(|| invalid("note has no id"))?
            .to_owned(),
        text: content_text(&object["contentJson"]),
        created_at: object["createdAt"].as_str().unwrap_or_default().to_owned(),
        updated_at: object["updatedAt"].as_str().unwrap_or_default().to_owned(),
        voice: voice_of(object),
        version: fingerprint(object),
    })
}

/// The whole object, not `updatedAt` alone: a writer may leave the stamp as is.
fn fingerprint(object: &Value) -> String {
    let mut hasher = DefaultHasher::new();
    object.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

/// The type says journal, the note carries `kind = "journal"`, or a legacy note
/// carries the old marker.
fn is_journal(object: &Value) -> bool {
    object["typeId"] == LEGACY_NOTE_TYPE
        || object["propsJson"]["kind"] == "journal"
        || object["propsJson"]["extensions"]["entry_kind"] == "journal"
}

/// The props of a journal note: what `core.note` 0.2.0 declares and nothing
/// else — the schema is closed.
fn journal_props(text: &str, voice: Option<Value>) -> Value {
    json!({
        "description": text,
        "kind": "journal",
        "voice": voice.unwrap_or(Value::Null)
    })
}

/// The clip an entry carries, under the current shape (`voice`) or the old one
/// (`extensions.voice`).
fn voice_of(object: &Value) -> Option<Value> {
    [
        &object["propsJson"]["voice"],
        &object["propsJson"]["extensions"]["voice"],
    ]
    .into_iter()
    .find(|voice| !voice.is_null())
    .cloned()
}

fn is_active_journal(object: &Value) -> bool {
    is_journal(object) && object.get("deletedAt").is_none_or(Value::is_null)
}

fn document(text: &str) -> Value {
    json!({"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":text}]}]})
}

fn content_text(content: &Value) -> String {
    fn collect(value: &Value, output: &mut String) {
        match value {
            Value::Object(object) => {
                if let Some(text) = object.get("text").and_then(Value::as_str) {
                    output.push_str(text);
                } else if let Some(children) = object.get("content").and_then(Value::as_array) {
                    for child in children {
                        collect(child, output);
                    }
                }
            }
            Value::Array(children) => {
                for child in children {
                    collect(child, output);
                }
            }
            _ => {}
        }
    }
    let mut output = String::new();
    collect(content, &mut output);
    output
}

fn invalid(detail: &str) -> EngineError {
    EngineError::local(ErrorKind::InvalidRequest, detail)
}

fn conflict(detail: &str) -> EngineError {
    EngineError::local(ErrorKind::Conflict, detail)
}
