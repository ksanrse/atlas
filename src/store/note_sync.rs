//! One reader of `core.note` for the notes page and the journal, which share
//! that type. An event names the object that moved, and only that one is read.
//! The Engine drops events without a word when a listener falls behind, so a
//! check goes over the summaries of everything now and then: what differs, and
//! what is no longer listed, is read by id like any other change.
//!
//! What a reading brings is handed over whole or not at all: a broken one
//! leaves both lists, and what is known of them here, as they were.

use super::journal::{self, entry_from, is_active_journal, JournalEntry};
use super::note_shelf::News;
use super::notes::is_note;
use super::{Engine, EngineError, ErrorKind, NoteRow};
#[cfg(test)]
use super::{JournalShelf, NoteShelf};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::Arc;

/// How many ids one request names.
const BATCH: usize = 200;

/// How many notes are shown before the rest: more than a tall window holds. The
/// Engine lists the last changed first, as the page does.
pub(super) const FIRST: usize = 60;

/// The fields a summary has. The document is not among them.
const SUMMARY: [&str; 8] = [
    "id",
    "typeId",
    "typeVersion",
    "title",
    "propsJson",
    "createdAt",
    "updatedAt",
    "deletedAt",
];

/// What one reading says to each of its two readers.
pub struct Reading {
    pub notes: News<Arc<NoteRow>>,
    pub entries: News<JournalEntry>,
}

impl Reading {
    fn new(since: u64, whole: bool) -> Self {
        Self {
            notes: News::new(since, whole),
            entries: News::new(since, whole),
        }
    }

    /// An object goes to the one list it belongs to and leaves the other.
    fn put(&mut self, id: String, object: Option<Kept>) {
        match object {
            Some(Kept::Note(note)) => {
                self.notes.now.push(note);
                self.entries.gone.push(id);
            }
            Some(Kept::Entry(entry)) => {
                self.entries.now.push(entry);
                self.notes.gone.push(id);
            }
            Some(Kept::Neither) | None => {
                self.notes.gone.push(id.clone());
                self.entries.gone.push(id);
            }
        }
    }
}

enum Kept {
    Note(Arc<NoteRow>),
    Entry(JournalEntry),
    Neither,
}

/// An object read by its id.
struct Found {
    stamp: u64,
    kept: Kept,
    /// It is of a type a check lists.
    listed: bool,
}

/// `since` in what follows is the time before the request leaves: what the
/// person writes after it is not in the answer.
#[derive(Default)]
pub struct NoteSync {
    /// The summary of every object as it was last read, as a hash; `None`
    /// until the library has been read once.
    seen: Option<HashMap<String, u64>>,
}

impl NoteSync {
    pub fn is_loaded(&self) -> bool {
        self.seen.is_some()
    }

    /// Reads the objects under `ids`. One that is not there any more is gone.
    pub fn named(
        &mut self,
        engine: &Engine,
        since: u64,
        ids: &[String],
    ) -> Result<Reading, EngineError> {
        let read = engine.read_named(ids)?;
        let mut reading = Reading::new(since, false);
        for (id, found) in read {
            if let Some(seen) = &mut self.seen {
                match &found {
                    Some(found) if found.listed => seen.insert(id.clone(), found.stamp),
                    _ => seen.remove(&id),
                };
            }
            reading.put(id, found.map(|found| found.kept));
        }
        Ok(reading)
    }

    /// Goes over everything: in full the first time, by summaries after that.
    pub fn check(&mut self, engine: &Engine, since: u64) -> Result<Reading, EngineError> {
        let Some(seen) = &self.seen else {
            return self.load(engine, since, |_| ());
        };
        let mut listed = HashMap::with_capacity(seen.len());
        let mut moved = Vec::new();
        for type_id in journal::NOTE_TYPES {
            let params = json!({"typeId": type_id, "summaries": true});
            engine.list_where(params, |object| {
                let (id, stamp) = (id_of(&object)?, stamp(&object));
                if seen.get(&id) != Some(&stamp) {
                    moved.push(id.clone());
                }
                listed.insert(id, stamp);
                Ok(())
            })?;
        }
        // Not listed is not yet gone: an object can move from one type to the
        // other between the two lists.
        moved.extend(seen.keys().filter(|id| !listed.contains_key(*id)).cloned());
        let mut reading = Reading::new(since, false);
        for (id, found) in engine.read_named(&moved)? {
            // The stamp is that of what was read, not of what was listed: an
            // edit can land between the two.
            match &found {
                Some(found) if found.listed => listed.insert(id.clone(), found.stamp),
                _ => listed.remove(&id),
            };
            reading.put(id, found.map(|found| found.kept));
        }
        self.seen = Some(listed);
        Ok(reading)
    }

    /// Reads the library in full. `first` is told its top while the rest is on
    /// its way: something to look at, and no list to judge anything by.
    pub fn load(
        &mut self,
        engine: &Engine,
        since: u64,
        first: impl FnOnce(&[Arc<NoteRow>]),
    ) -> Result<Reading, EngineError> {
        let mut first = Some(first);
        let mut seen = HashMap::new();
        let mut reading = Reading::new(since, true);
        for type_id in journal::NOTE_TYPES {
            engine.list(type_id, |object| {
                let id = id_of(&object)?;
                if seen.insert(id, stamp(&object)).is_some() {
                    return Ok(());
                }
                match engine.kept(&object)? {
                    Kept::Note(note) => {
                        reading.notes.now.push(note);
                        if reading.notes.now.len() == FIRST {
                            if let Some(first) = first.take() {
                                first(&reading.notes.now);
                            }
                        }
                    }
                    Kept::Entry(entry) => reading.entries.now.push(entry),
                    Kept::Neither => {}
                }
                Ok(())
            })?;
        }
        self.seen = Some(seen);
        Ok(reading)
    }
}

impl Engine {
    /// Every one of `ids` with what is stored under it.
    fn read_named(&self, ids: &[String]) -> Result<Vec<(String, Option<Found>)>, EngineError> {
        let mut read = Vec::with_capacity(ids.len());
        for batch in ids.chunks(BATCH) {
            let mut found = HashMap::with_capacity(batch.len());
            self.list_where(json!({"ids": batch}), |object| {
                let one = Found {
                    stamp: stamp(&object),
                    kept: self.kept(&object)?,
                    listed: is_listed(&object),
                };
                found.insert(id_of(&object)?, one);
                Ok(())
            })?;
            read.extend(batch.iter().map(|id| (id.clone(), found.remove(id))));
        }
        Ok(read)
    }

    fn kept(&self, object: &Value) -> Result<Kept, EngineError> {
        Ok(if is_note(object) {
            Kept::Note(self.note_from(object)?.into())
        } else if is_listed(object) && is_active_journal(object) {
            Kept::Entry(entry_from(object)?)
        } else {
            Kept::Neither
        })
    }
}

fn is_listed(object: &Value) -> bool {
    journal::NOTE_TYPES
        .iter()
        .any(|type_id| object["typeId"] == **type_id)
}

fn id_of(object: &Value) -> Result<String, EngineError> {
    let id = object["id"].as_str();
    id.map(str::to_owned)
        .ok_or_else(|| EngineError::local(ErrorKind::InvalidRequest, "note has no id"))
}

/// A summary and the whole object it stands for have one stamp.
fn stamp(object: &Value) -> u64 {
    let mut hasher = DefaultHasher::new();
    for field in SUMMARY {
        object[field].hash(&mut hasher);
    }
    hasher.finish()
}

/// The first reading, for the tests that look at what is stored.
#[cfg(test)]
impl Engine {
    pub fn notes_list(&self) -> Result<Vec<Arc<NoteRow>>, EngineError> {
        let mut shelf = NoteShelf::default();
        let mut news = News::new(0, true);
        self.list(super::notes::NOTE_TYPE, |object| {
            if let Kept::Note(note) = self.kept(&object)? {
                news.now.push(note);
            }
            Ok(())
        })?;
        shelf.take(news);
        Ok(shelf.items().to_vec())
    }

    pub fn journal_list(&self) -> Result<Vec<JournalEntry>, EngineError> {
        let mut shelf = JournalShelf::default();
        shelf.take(NoteSync::default().check(self, 0)?.entries);
        Ok(shelf.items().to_vec())
    }
}

#[cfg(test)]
#[path = "note_sync_tests.rs"]
mod tests;
