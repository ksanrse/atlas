//! The search over the notes, for the library and for the palette. It has a
//! thread of its own and looks through the list as it was last published, so a
//! search waits for no save and holds none up. Each of the two askers is owed
//! an answer to its last question only.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::host::Events;
use serde_json::{json, Value};

use crate::store::{Found, NoteRow, Search};

type Rows = Arc<[Arc<NoteRow>]>;

/// The notes as the search sees them: the notes thread writes, the search reads.
#[derive(Clone)]
pub(super) struct Shown(Arc<Mutex<Rows>>);

impl Shown {
    fn lock(&self) -> MutexGuard<'_, Rows> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Goes before the screen is told of the change: the screen searches again
    /// as soon as it hears of one, and has to be answered out of the new list.
    pub(super) fn publish(&self, notes: &[Arc<NoteRow>]) {
        *self.lock() = notes.into();
    }

    fn rows(&self) -> Rows {
        self.lock().clone()
    }
}

/// The number of the last question of each asker.
#[derive(Clone, Default)]
struct Latest(Arc<[AtomicU64; 2]>);

impl Latest {
    fn of(&self, search: Search) -> &AtomicU64 {
        &self.0[usize::from(search != Search::Library)]
    }

    fn is_past(&self, ask: &Ask) -> bool {
        self.of(ask.search).load(Ordering::Acquire) != ask.request
    }
}

struct Ask {
    request: u64,
    needle: String,
    search: Search,
}

impl Ask {
    fn parse(args: &Value) -> Option<Self> {
        Some(Self {
            // The script's numbers can arrive as floats.
            request: args["request"].as_f64()? as u64,
            needle: args["needle"].as_str()?.to_owned(),
            search: match args["limit"].as_f64() {
                Some(limit) => Search::Palette(limit as usize),
                None => Search::Library,
            },
        })
    }
}

pub(super) struct Searcher {
    pub(super) shown: Shown,
    latest: Latest,
    asks: Sender<Ask>,
}

impl Drop for Searcher {
    /// Hot reload drops the searcher while its thread may still walk a large
    /// library: mark every ask past so it stops at the next stretch and exits
    /// when the channel closes.
    fn drop(&mut self) {
        for latest in self.latest.0.iter() {
            latest.store(u64::MAX, Ordering::Release);
        }
    }
}

impl Searcher {
    pub(super) fn start(context: Events) -> Self {
        Self::answering(move |found| context.emit("notesFound", found))
    }

    fn answering(tell: impl Fn(Value) + Send + 'static) -> Self {
        let shown = Shown(Arc::new(Mutex::new(Arc::new([]))));
        let latest = Latest::default();
        let (asks, asked) = channel::<Ask>();
        let (notes, last) = (shown.clone(), latest.clone());
        std::thread::spawn(move || {
            while let Ok(ask) = asked.recv() {
                let rows = notes.rows();
                let found = ask.search.run(&rows, &ask.needle, || last.is_past(&ask));
                if let Some(found) = found {
                    tell(answer(ask.request, &found));
                }
            }
        });
        Self {
            shown,
            latest,
            asks,
        }
    }

    pub(super) fn ask(&self, args: &Value) {
        if let Some(ask) = Ask::parse(args) {
            self.latest
                .of(ask.search)
                .store(ask.request, Ordering::Release);
            let _ = self.asks.send(ask);
        }
    }
}

fn answer(request: u64, found: &Found) -> Value {
    json!({ "request": request, "ids": found.ids, "except": found.except })
}

#[cfg(test)]
#[path = "note_search_tests.rs"]
mod tests;
