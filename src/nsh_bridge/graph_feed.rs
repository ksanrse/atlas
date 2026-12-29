//! What the graph page draws, taken straight from what the host already holds:
//! the notes of the store thread, and the journal, tasks, projects, games and
//! trainings as their own bridges read them (`graph_sources`). Nothing is read
//! from the Engine for the graph's sake. The result is one flat `Library`
//! (`graph_data`): a record linking to itself or to one that is not there
//! draws nothing.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use super::graph_data::{key, Library, Names, Record, KINDS, NOTE};
use crate::store::NoteRow;

/// A record that is not a note.
#[derive(Clone, PartialEq, Debug)]
pub(crate) struct Item {
    pub(crate) id: String,
    pub(crate) title: String,
    /// The records it names: their kind and id.
    pub(crate) to: Vec<(u8, String)>,
}

/// What each source last said.
#[derive(Default)]
struct Parts {
    notes: Vec<Arc<NoteRow>>,
    /// By kind; the place of notes stays empty.
    items: [Vec<Item>; KINDS],
}

/// One per window: the bridges write it, the graph reads it.
#[derive(Clone, Default)]
pub(crate) struct Feed {
    parts: Arc<Mutex<Parts>>,
    library: Arc<Mutex<Arc<Library>>>,
    /// Zero until something has been read once.
    version: Arc<AtomicU64>,
    /// Called after a change: the renderer wakes instead of polling.
    wake: Arc<Mutex<Option<WakeFn>>>,
}

type WakeFn = Arc<dyn Fn() + Send + Sync>;

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Feed {
    pub(crate) fn publish(&self, notes: &[Arc<NoteRow>]) {
        let library = {
            let mut parts = locked(&self.parts);
            parts.notes = notes.to_vec();
            library(&parts)
        };
        self.commit(library);
    }

    /// Takes all the records of one kind; the same ones again change nothing.
    pub(crate) fn set(&self, kind: u8, items: Vec<Item>) {
        let library = {
            let mut parts = locked(&self.parts);
            let held = &mut parts.items[usize::from(kind)];
            if *held == items {
                return;
            }
            *held = items;
            library(&parts)
        };
        self.commit(library);
    }

    /// The latest subscriber hears of every change; the lock of `parts` is not
    /// held here, so the wake may read the feed.
    fn commit(&self, library: Library) {
        // The old lists go before the new ones are laid down.
        *locked(&self.library) = Arc::default();
        *locked(&self.library) = Arc::new(library);
        self.version.fetch_add(1, Ordering::Release);
        let wake = locked(&self.wake).clone();
        if let Some(wake) = wake {
            wake();
        }
    }

    /// Calls `wake` after every change of the feed.
    pub(crate) fn watch(&self, wake: impl Fn() + Send + Sync + 'static) {
        *locked(&self.wake) = Some(Arc::new(wake));
    }

    pub(crate) fn version(&self) -> u64 {
        self.version.load(Ordering::Acquire)
    }

    pub(crate) fn library(&self) -> Arc<Library> {
        locked(&self.library).clone()
    }
}

fn library(parts: &Parts) -> Library {
    let others = || {
        (0u8..)
            .zip(&parts.items)
            .flat_map(|(kind, items)| items.iter().map(move |item| (kind, item)))
    };
    let mut records: Vec<Record> = (0..parts.notes.len())
        .map(|number| Record::new(number as u32, NOTE))
        .collect();
    let mut titles = Names::default();
    let mut keys = Vec::new();
    for (number, (kind, item)) in others().enumerate() {
        records.push(Record::new(number as u32, kind));
        titles.push(&item.title);
        keys.push(key(kind, &item.id));
    }
    titles.shrink();

    let notes = parts.notes.iter().map(|note| (NOTE, &*note.id));
    let index: HashMap<(u8, &str), u32> = notes
        .chain(others().map(|(kind, item)| (kind, item.id.as_str())))
        .zip(0..)
        .collect();
    let mut links = Vec::new();
    let mut join = |from: u32, kind: u8, id: &str| {
        if let Some(&to) = index.get(&(kind, id)) {
            if to != from {
                links.push([from, to]);
            }
        }
    };
    for (from, note) in (0..).zip(&parts.notes) {
        for link in &note.links {
            join(from, NOTE, &link.id);
        }
    }
    for (from, (_, item)) in (parts.notes.len() as u32..).zip(others()) {
        for (kind, id) in &item.to {
            join(from, *kind, id);
        }
    }
    drop(index);
    shuffle(&mut links);
    let notes = parts.notes.len();
    let name = |i: usize| match parts.notes.get(i) {
        Some(note) => &note.id,
        None => keys[i - notes].as_str(),
    };
    Library::keyed(records, name, links, Arc::new(titles))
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
#[path = "graph_feed_tests.rs"]
mod tests;
