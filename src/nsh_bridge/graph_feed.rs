//! What the graph page draws, taken straight from the notes the store thread
//! holds: the library never has to pass through the screens' script for it.
//! A note's links are read once, and again only when that note changes.
//!
//! The rules: a link is an `atlas://note/<id>` address; a note linking to
//! itself or to a note that is not there draws nothing.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde_json::Value;

use super::graph_model::GraphData;
use crate::store::Note;

const ADDRESS: &str = "atlas://note/";

/// Every note, and every link between two of them.
#[derive(Default)]
pub(crate) struct Library {
    all: GraphData,
    linked: Vec<bool>,
}

impl Library {
    /// The graph to draw: linked notes alone, or every note.
    pub(crate) fn graph(&self, with_unlinked: bool) -> GraphData {
        if with_unlinked {
            return self.all.clone();
        }
        let mut data = GraphData::default();
        let mut renumbered = vec![0u32; self.all.ids.len()];
        for (i, _) in self
            .linked
            .iter()
            .enumerate()
            .filter(|(_, linked)| **linked)
        {
            renumbered[i] = data.ids.len() as u32;
            data.ids.push(self.all.ids[i].clone());
            data.numbers.push(self.all.numbers[i]);
        }
        data.links = self
            .all
            .links
            .iter()
            .map(|&(a, b)| (renumbered[a as usize], renumbered[b as usize]))
            .collect();
        data
    }
}

struct Read {
    stamp: String,
    targets: Vec<String>,
}

#[derive(Default)]
struct Shared {
    read: HashMap<String, Read>,
    library: Arc<Library>,
}

/// One per window: the store thread writes it, the graph reads it.
#[derive(Clone, Default)]
pub(crate) struct Feed {
    shared: Arc<Mutex<Shared>>,
    /// Zero until the notes have been read once.
    version: Arc<AtomicU64>,
}

impl Feed {
    fn lock(&self) -> MutexGuard<'_, Shared> {
        self.shared.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Drops what was read from a note whose stamp does not tell of a change.
    pub(crate) fn forget(&self, id: &str) {
        self.lock().read.remove(id);
    }

    pub(crate) fn publish(&self, notes: &[Note]) {
        let mut shared = self.lock();
        let index: HashMap<&str, u32> = notes
            .iter()
            .enumerate()
            .map(|(i, note)| (note.id.as_str(), i as u32))
            .collect();
        let mut library = Library {
            linked: vec![false; notes.len()],
            ..Library::default()
        };
        for (from, note) in notes.iter().enumerate() {
            library.all.ids.push(note.id.clone());
            library.all.numbers.push(from as u32);
            let read = shared
                .read
                .entry(note.id.clone())
                .and_modify(|read| {
                    if read.stamp != note.updated_at {
                        *read = read_note(note);
                    }
                })
                .or_insert_with(|| read_note(note));
            for target in &read.targets {
                if let Some(&to) = index.get(target.as_str()) {
                    if to as usize != from {
                        library.all.links.push((from as u32, to));
                        library.linked[from] = true;
                        library.linked[to as usize] = true;
                    }
                }
            }
        }
        shared.read.retain(|id, _| index.contains_key(id.as_str()));
        shared.library = Arc::new(library);
        self.version.fetch_add(1, Ordering::Release);
    }

    pub(crate) fn version(&self) -> u64 {
        self.version.load(Ordering::Acquire)
    }

    pub(crate) fn library(&self) -> Arc<Library> {
        self.lock().library.clone()
    }
}

fn read_note(note: &Note) -> Read {
    let mut targets = Vec::new();
    walk(&note.doc, &mut HashSet::new(), &mut targets);
    Read {
        stamp: note.updated_at.clone(),
        targets,
    }
}

/// The ids `node` and what is under it link to, each once.
fn walk(node: &Value, seen: &mut HashSet<String>, targets: &mut Vec<String>) {
    for mark in node["marks"].as_array().into_iter().flatten() {
        let href = mark["attrs"]["href"].as_str();
        if let Some(id) = href.and_then(|href| href.strip_prefix(ADDRESS)) {
            let id = decoded(id);
            if mark["type"] == "link" && seen.insert(id.clone()) {
                targets.push(id);
            }
        }
    }
    for child in node["content"].as_array().into_iter().flatten() {
        walk(child, seen, targets);
    }
}

/// Undoes `encodeURIComponent`; what is not an escape stays as written.
fn decoded(text: &str) -> String {
    let mut out = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let [first, tail @ ..] = rest {
        let escape = (*first == b'%')
            .then(|| tail.get(..2))
            .flatten()
            .and_then(|hex| std::str::from_utf8(hex).ok())
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        match escape {
            Some(byte) => {
                out.push(byte);
                rest = &tail[2..];
            }
            None => {
                out.push(*first);
                rest = tail;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn note(id: &str, to: &[&str], stamp: &str) -> Note {
        let links: Vec<Value> = to
            .iter()
            .map(|to| {
                json!({"type": "text", "text": "см.", "marks": [
                    {"type": "link", "attrs": {"href": format!("atlas://note/{to}")}}
                ]})
            })
            .collect();
        let doc = json!({"type": "doc", "content": [{"type": "paragraph", "content": links}]});
        Note::demo_doc(id, id, &doc, stamp)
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
        let linked = feed.library().graph(false);
        assert_eq!(linked.ids, ["a:1", "b"]);
        assert_eq!(linked.links, [(0, 1)]);
        // Their numbers are those of the whole list, unlinked notes included.
        assert_eq!(linked.numbers, [1, 2]);
        assert_eq!(feed.library().graph(true).ids.len(), 3);
    }

    #[test]
    fn a_note_is_read_again_only_when_it_changes() {
        let feed = Feed::default();
        let b = note("b", &[], "1");
        feed.publish(&[note("a", &["b"], "1"), b.clone()]);
        // Same stamp: what was read before still stands.
        feed.publish(&[note("a", &[], "1"), b.clone()]);
        assert_eq!(feed.library().graph(false).links.len(), 1);
        feed.forget("a");
        feed.publish(&[note("a", &[], "1"), b.clone()]);
        assert!(feed.library().graph(false).links.is_empty());
        feed.publish(&[note("a", &["b"], "2"), b]);
        assert_eq!(feed.library().graph(false).links.len(), 1);
    }
}
