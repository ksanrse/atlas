//! A save or a delete of a note between the screen and the bridge: the note's
//! `version` goes out with the library and comes back with what the person did
//! to it. The answer is `noteSaved`, or `noteRefused` with the reason.

use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use super::{emit_storage, note_json};
use crate::store::{Engine, Note, NoteEdits, NoteRefusal};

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

pub(super) fn emit_saved(context: &ComponentContext, id: &str, version: &str) {
    context.emit("noteSaved", json!({ "id": id, "version": version }));
}

/// Stores the note and keeps the bridge's own copy of the library in step.
pub(super) fn save(
    context: &ComponentContext,
    engine: &Engine,
    edits: &mut NoteEdits,
    notes: &mut Vec<Note>,
    save: &NoteSave,
) {
    match edits.save(engine, &save.id, &save.version, &save.title, &save.doc) {
        Ok(saved) => {
            emit_storage(context, "notes", None);
            // The editor clears its "unsaved" mark on this: a failed save keeps
            // the text marked as unsaved.
            emit_saved(context, &save.id, &saved.version);
            replace(notes, saved);
        }
        Err(NoteRefusal::Changed(theirs)) => {
            emit_refused(context, &save.id, "changed", Some(&theirs));
            replace(notes, *theirs);
        }
        Err(NoteRefusal::Deleted) => {
            emit_refused(context, &save.id, "deleted", None);
            notes.retain(|note| note.id != save.id);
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
    notes: &mut Vec<Note>,
    gone: &NoteDelete,
) {
    match edits.delete(engine, &gone.id, &gone.version) {
        Ok(()) | Err(NoteRefusal::Deleted) => {
            notes.retain(|note| note.id != gone.id);
            emit_storage(context, "notes", None);
        }
        Err(NoteRefusal::Changed(theirs)) => {
            emit_refused(context, &gone.id, "kept", Some(&theirs));
            replace(notes, *theirs);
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
    theirs: Option<&Note>,
) {
    context.emit(
        "noteRefused",
        json!({ "id": id, "reason": reason, "note": theirs.map(note_json) }),
    );
}

fn replace(notes: &mut Vec<Note>, fresh: Note) {
    match notes.iter_mut().find(|note| note.id == fresh.id) {
        Some(note) => *note = fresh,
        None => notes.push(fresh),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_version_goes_to_the_screen_and_comes_back() {
        let mut note = Note::demo_doc("n1", "Имя", &json!({"type": "doc"}), "");
        note.version = "00ab".into();
        let args = note_json(&note);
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
