//! The list a screen's thread holds, and how a reading gets into it. A reading
//! takes a while, and meanwhile the person saves and deletes: what they did
//! after it began is newer than what it brings, whatever the dates say.

use super::{JournalEntry, NoteRow};
use std::cmp::Ordering as Order;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

/// Counts the writes made from here, to tell what came before a reading.
#[derive(Clone, Default)]
pub struct Clock(Arc<AtomicU64>);

impl Clock {
    pub fn now(&self) -> u64 {
        self.0.load(Ordering::SeqCst)
    }

    fn tick(&self) -> u64 {
        self.0.fetch_add(1, Ordering::SeqCst) + 1
    }
}

/// What a reading found for one list.
#[derive(Debug)]
pub struct News<T> {
    /// The time before the reading began.
    since: u64,
    /// `now` is the whole list, not a change to it.
    whole: bool,
    pub now: Vec<T>,
    pub gone: Vec<String>,
}

impl<T> News<T> {
    pub fn new(since: u64, whole: bool) -> Self {
        Self {
            since,
            whole,
            now: Vec::new(),
            gone: Vec::new(),
        }
    }
}

/// What a reading did to the list.
#[derive(Debug, Default, PartialEq)]
pub struct Taken {
    /// The list was replaced.
    pub whole: bool,
    /// The ids whose item is new, another or gone.
    pub changed: Vec<String>,
    /// Written here after the reading began, so not taken from it. They have to
    /// be read again: the reader takes them for told.
    pub again: Vec<String>,
}

pub trait Shelved: PartialEq {
    fn id(&self) -> &str;
    fn order(&self, other: &Self) -> Order;
}

impl Shelved for Arc<NoteRow> {
    fn id(&self) -> &str {
        &self.id
    }

    fn order(&self, other: &Self) -> Order {
        (other.updated_at.cmp(&self.updated_at)).then(self.id.cmp(&other.id))
    }
}

impl Shelved for JournalEntry {
    fn id(&self) -> &str {
        &self.id
    }

    fn order(&self, other: &Self) -> Order {
        (self.created_at.cmp(&other.created_at)).then(self.id.cmp(&other.id))
    }
}

/// The rows are shared with the search, which looks through the list as it was
/// when it began.
pub type NoteShelf = Shelf<Arc<NoteRow>>;
pub type JournalShelf = Shelf<JournalEntry>;

pub struct Shelf<T> {
    clock: Clock,
    items: Vec<T>,
    /// When each item was last written from here.
    written: HashMap<String, u64>,
    loaded: bool,
}

impl<T: Shelved> Default for Shelf<T> {
    fn default() -> Self {
        Self::new(Clock::default())
    }
}

impl<T: Shelved> Shelf<T> {
    pub fn new(clock: Clock) -> Self {
        Self {
            clock,
            items: Vec::new(),
            written: HashMap::new(),
            loaded: false,
        }
    }

    pub fn items(&self) -> &[T] {
        &self.items
    }

    /// Whether the list has been read yet: until then it is not an empty one.
    pub fn is_loaded(&self) -> bool {
        self.loaded
    }

    pub fn get(&self, id: &str) -> Option<&T> {
        self.items.iter().find(|item| item.id() == id)
    }

    /// The item as the Engine answered a request from this thread.
    pub fn put(&mut self, item: T) {
        self.wrote(item.id().to_owned());
        match self.items.iter_mut().find(|old| old.id() == item.id()) {
            Some(old) => *old = item,
            None => self.items.push(item),
        }
        self.items.sort_by(T::order);
    }

    /// The Engine answered this thread that there is no such item.
    pub fn remove(&mut self, id: &str) {
        self.wrote(id.to_owned());
        self.items.retain(|item| item.id() != id);
    }

    fn wrote(&mut self, id: String) {
        self.written.insert(id, self.clock.tick());
    }

    pub fn take(&mut self, news: News<T>) -> Taken {
        let since = news.since;
        // Readings come in the order they were made, so older marks are done.
        self.written.retain(|_, at| *at > since);
        let mut taken = Taken {
            whole: news.whole,
            ..Taken::default()
        };
        self.loaded |= news.whole;
        let mut now: HashMap<String, T> = HashMap::with_capacity(news.now.len());
        for item in news.now {
            if !self.written.contains_key(item.id()) {
                now.insert(item.id().to_owned(), item);
            } else if self.get(item.id()) != Some(&item) {
                taken.again.push(item.id().to_owned());
            }
        }
        let mut gone = HashSet::new();
        for id in news.gone {
            if !self.written.contains_key(&id) {
                gone.insert(id);
            } else if self.get(&id).is_some() {
                taken.again.push(id);
            }
        }
        let written = &self.written;
        self.items.retain_mut(|item| {
            let id = item.id();
            if let Some(fresh) = now.remove(id) {
                if *item != fresh {
                    taken.changed.push(fresh.id().to_owned());
                    *item = fresh;
                }
                return true;
            }
            let keep = written.contains_key(id) || !(news.whole || gone.contains(id));
            if !keep {
                taken.changed.push(id.to_owned());
            }
            keep
        });
        taken.changed.extend(now.keys().cloned());
        self.items.extend(now.into_values());
        self.items.sort_by(T::order);
        taken
    }
}

#[cfg(test)]
#[path = "note_shelf_tests.rs"]
mod tests;
