//! A save or a delete of a note between the screen and the bridge: the note's
//! `version` goes out with the library and comes back with what the person did
//! to it. The answer is `noteSaved`, or `noteRefused` with the reason.

use std::sync::Arc;

use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use super::note_search::Shown;
use super::{emit_storage, row_json};
use crate::store::{Engine, Note, NoteEdits, NoteRefusal, NoteRow, NoteShelf};

pub(super) struct NoteSave {
    pub(super) id: String,
    pub(super) version: String,
    pub(super) title: String,
    pub(super) doc: Value,
}

impl NoteSave {
    /// Without a version the write is a conflict, never a guess.
    pub(super) fn parse(args: &Value) -> Option<Self> {
        Some(Self {
            id: args["id"].as_str()?.to_owned(),
            version: args["version"].as_str().unwrap_or_default().to_owned(),
            title: args["title"].as_str().unwrap_or_default().to_owned(),
            doc: args["doc"].clone(),
        })
    }
}

pub(super) struct NoteDelete {
    pub(super) id: String,
    pub(super) version: String,
}

impl NoteDelete {
    pub(super) fn parse(args: &Value) -> Option<Self> {
        Some(Self {
            id: args["id"].as_str()?.to_owned(),
            version: args["version"].as_str().unwrap_or_default().to_owned(),
        })
    }
}

/// The bridge's own copy of the library, and what the search reads of it. The
/// screen hears of a write only after both are in step with it.
pub(super) struct Kept {
    pub(super) shelf: NoteShelf,
    pub(super) shown: Shown,
}

impl Kept {
    pub(super) fn put(&mut self, note: Note) -> Arc<NoteRow> {
        let row = Arc::<NoteRow>::from(note);
        self.shelf.put(row.clone());
        self.shown.publish(self.shelf.items());
        row
    }

    pub(super) fn remove(&mut self, id: &str) {
        self.shelf.remove(id);
        self.shown.publish(self.shelf.items());
    }
}

/// `row` is the note as the library has it now; the screen has all of it but
/// what is made here.
pub(super) fn emit_saved(context: &ComponentContext, id: &str, row: Option<&NoteRow>) {
    context.emit(
        "noteSaved",
        json!({
            "id": id,
            "version": row.map_or("", |row| &row.version),
            "shown": row.map(|row| {
                json!({ "preview": row.preview, "wordless": row.wordless(), "links": row.links })
            }),
        }),
    );
}

/// Stores the note and keeps the bridge's own copy of the library in step.
pub(super) fn save(
    context: &ComponentContext,
    engine: &Engine,
    edits: &mut NoteEdits,
    notes: &mut Kept,
    save: &NoteSave,
) {
    match edits.save(engine, &save.id, &save.version, &save.title, &save.doc) {
        Ok(saved) => {
            emit_storage(context, "notes", None);
            // The editor clears its "unsaved" mark on this: a failed save keeps
            // the text marked as unsaved.
            let saved = notes.put(saved);
            emit_saved(context, &save.id, Some(&saved));
        }
        Err(NoteRefusal::Changed(theirs)) => {
            let theirs = notes.put(*theirs);
            emit_refused(context, &save.id, "changed", Some(&theirs));
        }
        Err(NoteRefusal::Deleted) => {
            notes.remove(&save.id);
            emit_refused(context, &save.id, "deleted", None);
        }
        Err(NoteRefusal::Failed(error)) => {
            eprintln!("[atlas-notes] save failed: {error}");
            emit_storage(context, "notes", Some(&error));
            emit_refused(context, &save.id, "failed", None);
        }
    }
}

pub(super) fn delete(
    context: &ComponentContext,
    engine: &Engine,
    edits: &NoteEdits,
    notes: &mut Kept,
    gone: &NoteDelete,
) {
    match edits.delete(engine, &gone.id, &gone.version) {
        Ok(()) | Err(NoteRefusal::Deleted) => {
            notes.remove(&gone.id);
            emit_storage(context, "notes", None);
        }
        Err(NoteRefusal::Changed(theirs)) => {
            let theirs = notes.put(*theirs);
            emit_refused(context, &gone.id, "kept", Some(&theirs));
        }
        Err(NoteRefusal::Failed(error)) => {
            eprintln!("[atlas-notes] delete failed: {error}");
            emit_storage(context, "notes", Some(&error));
        }
    }
}

pub(super) fn emit_refused(
    context: &ComponentContext,
    id: &str,
    reason: &str,
    theirs: Option<&NoteRow>,
) {
    context.emit(
        "noteRefused",
        json!({ "id": id, "reason": reason, "note": theirs.map(row_json) }),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Note;

    #[test]
    fn the_version_goes_to_the_screen_and_comes_back() {
        let mut note = Note::demo_doc("n1", "Имя", &json!({"type": "doc"}), "");
        note.version = "00ab".into();
        let args = row_json(&note.into());
        let save = NoteSave::parse(&args).unwrap();
        assert_eq!((&*save.id, &*save.version), ("n1", "00ab"));
        let gone = NoteDelete::parse(&args).unwrap();
        assert_eq!((&*gone.id, &*gone.version), ("n1", "00ab"));
        assert_eq!(
            NoteSave::parse(&json!({"id": "n1"})).unwrap().version,
            "",
            "a write without a version names none"
        );
    }
}
