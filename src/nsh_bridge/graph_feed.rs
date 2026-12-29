//! What the graph page draws, taken straight from the notes the store thread
//! holds: the library never has to pass through the screens' script for it.
//! Which notes a note names is read once, with the note (`store::NoteRow`).
//! The result is one flat `Library` (`graph_data`): a note linking to itself or
//! to a note that is not there draws nothing.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use super::graph_data::{Library, Names, Record, NOTE};
use crate::store::NoteRow;

/// One per window: the store thread writes it, the graph reads it.
#[derive(Clone, Default)]
pub(crate) struct Feed {
    library: Arc<Mutex<Arc<Library>>>,
    /// Zero until the notes have been read once.
    version: Arc<AtomicU64>,
}

impl Feed {
    fn lock(&self) -> MutexGuard<'_, Arc<Library>> {
        self.library.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn publish(&self, notes: &[Arc<NoteRow>]) {
        let index: HashMap<&str, u32> = notes.iter().map(|note| &*note.id).zip(0..).collect();
        let mut links = Vec::new();
        let mut linked = vec![false; notes.len()];
        for (from, note) in notes.iter().enumerate() {
            for link in &note.links {
                if let Some(&to) = index.get(&*link.id) {
                    if to as usize != from {
                        links.push([from as u32, to]);
                        linked[from] = true;
                        linked[to as usize] = true;
                    }
                }
            }
        }
        drop(index);
        // The old links go before the new ones are laid down.
        *self.lock() = Arc::default();
        *self.lock() = Arc::new(library(notes, &linked, links));
        self.version.fetch_add(1, Ordering::Release);
    }

    pub(crate) fn version(&self) -> u64 {
        self.version.load(Ordering::Acquire)
    }

    pub(crate) fn library(&self) -> Arc<Library> {
        self.lock().clone()
    }
}

/// Numbers the nodes, the linked ones first, and renames the links to match.
fn library(notes: &[Arc<NoteRow>], linked: &[bool], mut links: Vec<[u32; 2]>) -> Library {
    let mut node = vec![0u32; notes.len()];
    let mut ids = Names::default();
    let mut records = Vec::with_capacity(notes.len());
    for wanted in [true, false] {
        for (number, note) in notes.iter().enumerate() {
            if linked[number] == wanted {
                node[number] = records.len() as u32;
                records.push(Record::new(number as u32, NOTE));
                ids.push(&note.id);
            }
        }
    }
    ids.shrink();
    for link in &mut links {
        *link = link.map(|end| node[end as usize]);
    }
    shuffle(&mut links);
    Library {
        ids,
        records,
        links: links.into(),
        linked: linked.iter().filter(|linked| **linked).count(),
    }
}

/// The same shuffle every time, so a picture does not change on its own.
pub(super) fn shuffle<T>(list: &mut [T]) {
    let mut state = 0x9e37_79b9_7f4a_7c15u64;
    for i in (1..list.len()).rev() {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        list.swap(i, (state % (i as u64 + 1)) as usize);
    }
}

#[cfg(test)]
mod tests {
    use super::super::graph_data::GraphData;
    use super::*;
    use crate::store::Note;
    use serde_json::{json, Value};

    fn note(id: &str, to: &[&str], stamp: &str) -> Arc<NoteRow> {
        let links: Vec<Value> = to
            .iter()
            .map(|to| {
                json!({"type": "text", "text": "см.", "marks": [
                    {"type": "link", "attrs": {"href": format!("atlas://note/{to}")}}
                ]})
            })
            .collect();
        let doc = json!({"type": "doc", "content": [{"type": "paragraph", "content": links}]});
        Note::demo_doc(id, id, &doc, stamp).into()
    }

    #[test]
    fn one_edge_per_linked_pair_and_none_to_a_missing_note_or_itself() {
        let feed = Feed::default();
        assert_eq!(feed.version(), 0);
        feed.publish(&[
            note("c", &[], "1"),
            note("a:1", &["b", "b", "gone", "a%3A1"], "1"),
            note("b", &[], "1"),
        ]);
        let linked = GraphData::new(feed.library(), false);
        let ids: Vec<_> = (0..linked.len()).filter_map(|i| linked.id(i)).collect();
        assert_eq!(ids, ["a:1", "b"]);
        assert_eq!(**linked.links(), [[0, 1]]);
        // Their numbers are those of the whole list, unlinked notes included.
        assert_eq!(
            linked.records(),
            [Record::new(1, NOTE), Record::new(2, NOTE)]
        );
        assert_eq!(GraphData::new(feed.library(), true).len(), 3);
    }

    #[test]
    fn the_links_are_those_the_notes_have_now() {
        let feed = Feed::default();
        feed.publish(&[note("a", &["b"], "1"), note("b", &[], "1")]);
        assert_eq!(feed.library().links.len(), 1);
        // The date does not have to tell of a change.
        feed.publish(&[note("a", &[], "1"), note("b", &[], "1")]);
        assert!(feed.library().links.is_empty());
        assert_eq!(feed.version(), 2);
    }
}
