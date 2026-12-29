//! The demo's notes. There is no Engine behind it, so the documents stay here,
//! each beside its row, as text: in pieces it takes far more memory, and only an
//! opened note wants it.

use std::sync::Arc;

use serde_json::Value;

use crate::store::{Note, NoteRow};

#[derive(Default)]
pub(super) struct DemoStore {
    rows: Vec<Arc<NoteRow>>,
    /// The document of the row with the same number, in JSON.
    docs: Vec<Box<str>>,
    created: usize,
}

impl DemoStore {
    /// Takes the notes one by one: whole, all of them never stand together.
    pub(super) fn new(notes: impl IntoIterator<Item = Note>) -> Self {
        let (docs, rows) = notes.into_iter().map(split).unzip();
        Self {
            rows,
            docs,
            created: 0,
        }
    }

    pub(super) fn rows(&self) -> &[Arc<NoteRow>] {
        &self.rows
    }

    pub(super) fn replace_all(&mut self, notes: impl IntoIterator<Item = Note>) {
        let created = std::mem::take(self).created;
        *self = Self {
            created,
            ..Self::new(notes)
        };
    }

    pub(super) fn create(&mut self, title: &str, doc: &Value) -> Note {
        self.created += 1;
        let id = format!("demo:note-{}", self.created);
        let note = Note::demo_doc(&id, title, doc, "");
        let (doc, row) = split(note.clone());
        self.rows.insert(0, row);
        self.docs.insert(0, doc);
        note
    }

    /// The row as it is after the save; `None` when there is no such note.
    pub(super) fn save(&mut self, id: &str, title: &str, doc: &Value) -> Option<Arc<NoteRow>> {
        let at = self.find(id)?;
        let note = Note::demo_doc(id, title, doc, &self.rows[at].updated_at);
        (self.docs[at], self.rows[at]) = split(note);
        Some(self.rows[at].clone())
    }

    pub(super) fn delete(&mut self, id: &str) {
        if let Some(at) = self.find(id) {
            self.rows.remove(at);
            self.docs.remove(at);
        }
    }

    pub(super) fn note(&self, id: &str) -> Option<Note> {
        let at = self.find(id)?;
        let row = &self.rows[at];
        let doc = serde_json::from_str(&self.docs[at]).unwrap_or_default();
        Some(Note::demo_doc(id, &row.title, &doc, &row.updated_at))
    }

    fn find(&self, id: &str) -> Option<usize> {
        self.rows.iter().position(|row| row.id == id)
    }
}

fn split(note: Note) -> (Box<str>, Arc<NoteRow>) {
    (note.doc.to_string().into(), note.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn doc(text: &str) -> Value {
        json!({"type": "doc", "content": [
            {"type": "paragraph", "content": [{"type": "text", "text": text}]}
        ]})
    }

    #[test]
    fn a_row_and_its_document_stay_together() {
        let mut store = DemoStore::new(vec![
            Note::demo_doc("a", "А", &doc("первая"), "1"),
            Note::demo_doc("b", "Б", &doc("вторая"), "2"),
        ]);
        let made = store.create("Новая", &doc("новое"));
        let made_id = made.id.clone();
        assert_eq!(store.note(&made.id), Some(made));
        store.delete("a");
        let saved = store.save("b", "Б", &doc("правка")).unwrap();
        assert_eq!((&*saved.preview, &*saved.updated_at), ("правка", "2"));
        assert_eq!(store.note("b").unwrap().doc, doc("правка"));
        assert!(store.save("a", "А", &doc("поздно")).is_none());
        assert_eq!(store.rows().len(), 2);
        // A filled store starts over, and never gives one id to two notes.
        store.replace_all([Note::demo_doc("c", "В", &doc("третья"), "3")]);
        assert_eq!(store.rows().len(), 1);
        assert_eq!(store.note("c").unwrap().doc, doc("третья"));
        assert_ne!(store.create("Ещё", &doc("")).id, made_id);
    }
}
