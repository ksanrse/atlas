//! What the screen is told of the library: all of it when it asks, and after
//! that only the notes that changed.

use std::collections::BTreeSet;
use std::sync::Arc;

use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use super::row_json;
use crate::store::{NoteRow, NoteShelf};

/// Where the screen's list may differ from ours.
#[derive(Default)]
pub(super) struct Sent {
    /// Changed on the screen by something else than a list: a save, a refusal,
    /// a created note. They go with the next news, and a failed save waits for
    /// that news to be sent again.
    stale: BTreeSet<String>,
}

impl Sent {
    pub(super) fn forget(&mut self, id: String) {
        self.stale.insert(id);
    }

    pub(super) fn send(&mut self, context: &ComponentContext, notes: &[Arc<NoteRow>]) {
        self.stale.clear();
        send_list(context, notes);
    }

    /// What a reading changed; nothing goes when the screen has it all.
    pub(super) fn send_news(
        &mut self,
        context: &ComponentContext,
        shelf: &NoteShelf,
        changed: Vec<String>,
    ) {
        if !changed.is_empty() || !self.stale.is_empty() {
            self.send_these(context, shelf, changed);
        }
    }

    /// `changed` as they are now, however little that is.
    pub(super) fn send_these(
        &mut self,
        context: &ComponentContext,
        shelf: &NoteShelf,
        changed: Vec<String>,
    ) {
        context.emit("notesChanged", self.change(shelf, changed));
    }

    fn change(&mut self, shelf: &NoteShelf, changed: Vec<String>) -> Value {
        let mut ids = std::mem::take(&mut self.stale);
        ids.extend(changed);
        let upsert: Vec<Value> = (shelf.items().iter())
            .filter(|note| ids.remove(&note.id))
            .map(|note| row_json(note))
            .collect();
        json!({ "upsert": upsert, "remove": ids })
    }
}

pub(super) fn send_list(context: &ComponentContext, notes: &[Arc<NoteRow>]) {
    context.emit("notes", list_json(notes));
}

/// What there is when the library could not be read, under a name of its own:
/// the screen must not take what is missing here for deleted.
pub(super) fn send_unread(context: &ComponentContext, notes: &[Arc<NoteRow>]) {
    context.emit("notesUnread", list_json(notes));
}

/// The top of a library still being read, under a name of its own: the screen
/// must not take it for the library.
pub(super) fn send_first(context: &ComponentContext, notes: &[Arc<NoteRow>]) {
    if !notes.is_empty() {
        context.emit("notesFirst", list_json(notes));
    }
}

fn list_json(notes: &[Arc<NoteRow>]) -> Value {
    notes.iter().map(|note| row_json(note)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Note;

    fn shelf(ids: &[&str]) -> NoteShelf {
        let mut shelf = NoteShelf::default();
        for id in ids {
            shelf.put(Note::demo_doc(id, id, &json!({"type": "doc"}), "2026-12-29").into());
        }
        shelf
    }

    #[test]
    fn a_change_carries_the_changed_notes_and_no_others() {
        let mut sent = Sent::default();
        let shelf = shelf(&["a", "b", "c"]);
        let change = sent.change(&shelf, vec!["b".into(), "gone".into()]);
        assert_eq!(change["upsert"].as_array().map(Vec::len), Some(1));
        assert_eq!(change["upsert"][0]["id"], "b");
        assert_eq!(change["remove"], json!(["gone"]));
    }

    #[test]
    fn a_saved_note_goes_once_with_the_next_news() {
        let mut sent = Sent::default();
        let shelf = shelf(&["a", "b"]);
        sent.forget("a".into());
        let change = sent.change(&shelf, vec!["b".into()]);
        assert_eq!(change["upsert"].as_array().map(Vec::len), Some(2));
        assert_eq!(
            sent.change(&shelf, vec![]),
            json!({"upsert": [], "remove": []})
        );
    }

    #[test]
    fn the_list_carries_the_first_line_and_no_documents() {
        let doc = json!({"type": "doc", "content": [
            {"type": "paragraph", "content": [{"type": "text", "text": "первая строка"}]}
        ]});
        let list = list_json(&[Note::demo_doc("a", "А", &doc, "").into()]);
        assert_eq!(list[0]["preview"], "первая строка");
        assert_eq!(list[0].get("doc"), None);
        assert_eq!(list[0].get("links"), None);
    }
}
