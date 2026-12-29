//! Saves and deletes of notes as the screen sends them: each names the version
//! its editor opened, and nothing is written over a text the person has not
//! seen.

use super::notes::{body_doc, clean_title, invalid, is_note, is_unreadable, note_props, now};
use super::object_version::fingerprint;
use super::{notes, ops, types, Engine, EngineError, ErrorKind, Note};
use serde_json::{json, Value};

/// Why a note was not written.
#[derive(Debug)]
pub enum NoteRefusal {
    /// Somebody else changed it: this is what it says now.
    Changed(Box<Note>),
    /// Somebody else deleted it.
    Deleted,
    Failed(EngineError),
}

impl From<EngineError> for NoteRefusal {
    fn from(error: EngineError) -> Self {
        Self::Failed(error)
    }
}

/// Remembers what was sent from here over the version the screen still names.
/// The answer to a save can be lost on its way after the Engine stored it, and
/// then the next one would take the person's own text for somebody else's.
#[derive(Default)]
pub struct NoteEdits {
    id: String,
    opened: String,
    sent: Vec<(String, Value)>,
}

impl NoteEdits {
    pub fn save(
        &mut self,
        engine: &Engine,
        id: &str,
        version: &str,
        title: &str,
        doc: &Value,
    ) -> Result<Note, NoteRefusal> {
        let (mut object, expected) = engine.read_for_write(id)?;
        if !is_note(&object) {
            return Err(NoteRefusal::Deleted);
        }
        let (title, doc) = (clean_title(title), body_doc(doc));
        if !self.is_ours(id, version, &object) {
            // The same words are already there: an answer lost before a restart.
            return if says(&object, &title, &doc) {
                Ok(engine.note_from(&object)?)
            } else {
                Err(NoteRefusal::Changed(Box::new(engine.note_from(&object)?)))
            };
        }
        if is_unreadable(&object) {
            return Err(invalid("the note's text cannot be read, so it is not replaced").into());
        }
        object["title"] = json!(title);
        object["contentJson"] = doc.clone();
        object["typeId"] = json!(types::NOTE_TYPE);
        object["typeVersion"] = json!(types::NOTE_VERSION);
        object["updatedAt"] = json!(now());
        // The bag is closed: only what the schema declares. A clip on a note is
        // not ours to edit, so it is kept as it is.
        let voice = object["propsJson"]["voice"].clone();
        object["propsJson"] = note_props(&notes::plain_text(&doc), Some(voice));
        self.remember(id, version, &title, &doc);
        if let Err(error) = engine.upsert_note(object.clone(), expected) {
            return Err(engine.refusal(id, error));
        }
        let stored = engine.rpc(ops::OBJECTS_GET, json!({"id": id}))?;
        // Changed again between the write and this read: the version handed out
        // is the one of our own text, and the next save meets the change.
        let seen = if says(&stored, &title, &doc) {
            &stored
        } else {
            &object
        };
        Ok(engine.note_from(seen)?)
    }

    pub fn delete(&self, engine: &Engine, id: &str, version: &str) -> Result<(), NoteRefusal> {
        let (object, expected) = engine.read_for_write(id)?;
        if !is_note(&object) {
            return Ok(());
        }
        if !self.is_ours(id, version, &object) {
            return Err(NoteRefusal::Changed(Box::new(engine.note_from(&object)?)));
        }
        let result = engine
            .rpc(
                ops::OBJECTS_DELETE,
                json!({"id": id, "expectedSnapshot": expected}),
            )
            .map_err(|error| engine.refusal(id, error))?;
        if result == true {
            Ok(())
        } else {
            let detail = "objects.delete returned non-true data";
            Err(EngineError::local(ErrorKind::Transport, detail).into())
        }
    }

    fn is_ours(&self, id: &str, version: &str, object: &Value) -> bool {
        fingerprint(object) == version
            || (self.id == id
                && self.opened == version
                && self
                    .sent
                    .iter()
                    .any(|(title, doc)| says(object, title, doc)))
    }

    fn remember(&mut self, id: &str, version: &str, title: &str, doc: &Value) {
        if self.id != id || self.opened != version {
            self.id = id.to_owned();
            self.opened = version.to_owned();
            self.sent.clear();
        }
        self.sent.push((title.to_owned(), doc.clone()));
    }
}

impl Engine {
    /// The Engine refused a write by its snapshot: says what is there instead.
    fn refusal(&self, id: &str, error: EngineError) -> NoteRefusal {
        if error.kind != ErrorKind::Conflict {
            return NoteRefusal::Failed(error);
        }
        match self.rpc(ops::OBJECTS_GET, json!({"id": id})) {
            Ok(object) if is_note(&object) => match self.note_from(&object) {
                Ok(note) => NoteRefusal::Changed(Box::new(note)),
                Err(error) => NoteRefusal::Failed(error),
            },
            Ok(_) => NoteRefusal::Deleted,
            Err(error) => NoteRefusal::Failed(error),
        }
    }
}

fn says(object: &Value, title: &str, doc: &Value) -> bool {
    object["title"] == title && object["contentJson"] == *doc
}
