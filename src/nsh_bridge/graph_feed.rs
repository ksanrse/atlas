//! What the graph page draws, taken straight from the notes the store thread
//! holds: the library never has to pass through the screens' script for it.
//! A note's links are read once, and again only when that note changes.
//! The result is one flat `Library` (`graph_data`).
//!
//! The rules: a link is an `atlas://note/<id>` address; a note linking to
//! itself or to a note that is not there draws nothing.

use std::collections::{HashMap, HashSet};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde_json::Value;

use super::graph_data::{Library, Names, Record, NOTE};
use crate::store::Note;

const ADDRESS: &str = "atlas://note/";

/// What is remembered of a note: hashes, so that the memory of a hundred
/// thousand of them holds no text. Two ids sharing 64 bits is not a chance
/// worth storing strings for.
struct Read {
    id: u64,
    stamp: u64,
    /// Where its links' targets start in the list of all, and how many.
    start: u32,
    count: u32,
}

/// What was read of every note, in two flat lists: sorted by id, and no
/// allocation of a note's own.
#[derive(Default)]
struct Memory {
    notes: Vec<Read>,
    targets: Vec<u64>,
}

impl Memory {
    fn find(&self, id: u64) -> Option<usize> {
        self.notes.binary_search_by_key(&id, |read| read.id).ok()
    }

    fn targets_of(&self, read: &Read) -> &[u64] {
        &self.targets[read.start as usize..(read.start + read.count) as usize]
    }
}

fn hash(text: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    text.hash(&mut hasher);
    hasher.finish()
}

#[derive(Default)]
struct Shared {
    read: Memory,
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
        let read = &mut self.lock().read;
        if let Some(at) = read.find(hash(id)) {
            read.notes[at].stamp = !read.notes[at].stamp;
        }
    }

    pub(crate) fn publish(&self, notes: &[Note]) {
        let mut shared = self.lock();
        let index: HashMap<u64, u32> = notes.iter().map(|note| hash(&note.id)).zip(0..).collect();
        let mut read = Memory {
            notes: Vec::with_capacity(notes.len()),
            targets: Vec::with_capacity(shared.read.targets.len()),
        };
        let mut links = Vec::new();
        let mut linked = vec![false; notes.len()];
        for (from, note) in notes.iter().enumerate() {
            let (id, stamp) = (hash(&note.id), hash(&note.updated_at));
            let start = read.targets.len();
            let kept = shared.read.find(id).map(|at| &shared.read.notes[at]);
            match kept.filter(|kept| kept.stamp == stamp) {
                Some(kept) => read.targets.extend_from_slice(shared.read.targets_of(kept)),
                None => read_note(note, &mut read.targets),
            }
            for target in &read.targets[start..] {
                if let Some(&to) = index.get(target) {
                    if to as usize != from {
                        links.push([from as u32, to]);
                        linked[from] = true;
                        linked[to as usize] = true;
                    }
                }
            }
            read.notes.push(Read {
                id,
                stamp,
                start: start as u32,
                count: (read.targets.len() - start) as u32,
            });
        }
        read.notes.sort_unstable_by_key(|read| read.id);
        read.targets.shrink_to_fit();
        shared.read = read;
        // The old links go before the new ones are laid down.
        shared.library = Arc::default();
        shared.library = Arc::new(library(notes, &linked, links));
        self.version.fetch_add(1, Ordering::Release);
    }

    pub(crate) fn version(&self) -> u64 {
        self.version.load(Ordering::Acquire)
    }

    pub(crate) fn library(&self) -> Arc<Library> {
        self.lock().library.clone()
    }
}

/// Numbers the nodes, the linked ones first, and renames the links to match.
fn library(notes: &[Note], linked: &[bool], mut links: Vec<[u32; 2]>) -> Library {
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

/// Appends the hashes of the ids a note links to.
fn read_note(note: &Note, out: &mut Vec<u64>) {
    let mut targets = Vec::new();
    walk(&note.doc, &mut HashSet::new(), &mut targets);
    out.extend(targets.iter().map(|target| hash(target)));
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
    use super::super::graph_data::GraphData;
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
    fn a_note_is_read_again_only_when_it_changes() {
        let feed = Feed::default();
        let b = note("b", &[], "1");
        feed.publish(&[note("a", &["b"], "1"), b.clone()]);
        // Same stamp: what was read before still stands.
        feed.publish(&[note("a", &[], "1"), b.clone()]);
        assert_eq!(feed.library().links.len(), 1);
        feed.forget("a");
        feed.publish(&[note("a", &[], "1"), b.clone()]);
        assert!(feed.library().links.is_empty());
        feed.publish(&[note("a", &["b"], "2"), b]);
        assert_eq!(feed.library().links.len(), 1);
    }
}
