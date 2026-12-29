//! The thread that reads `core.note` for the notes and the journal. It wakes
//! on the Engine's events and asks for the objects they name; every half a
//! minute, and whenever events can have been missed, it checks everything.

use super::live::{self, Signal};
use super::note_sync::{NoteSync, Reading};
use super::{journal, Clock, Engine, EngineError, NoteRow};
use std::collections::BTreeSet;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// How long events are gathered into one request. A sync or an import sends
/// them by the hundred.
const GATHER: Duration = Duration::from_millis(50);

static TYPES: &[&str] = &journal::NOTE_TYPES;

pub(crate) enum Wake {
    Object(String),
    Check,
    Stop,
}

/// Dropping it ends the reading and the subscription.
pub(crate) struct NoteReader {
    pub(crate) wake: Sender<Wake>,
    _events: live::Subscription,
}

impl Drop for NoteReader {
    fn drop(&mut self) {
        let _ = self.wake.send(Wake::Stop);
    }
}

/// `check` in what `tell` gets: the reading went over everything.
pub(crate) struct Told {
    pub(crate) check: bool,
    pub(crate) reading: Result<Reading, EngineError>,
}

impl NoteReader {
    /// `first` gets the top of the library before the first reading is told;
    /// `arrived`, the sha256 of each file that has come from another device.
    pub(crate) fn start(
        engine: impl Fn() -> Engine,
        clock: Clock,
        first: impl FnMut(&[Arc<NoteRow>]) + Send + 'static,
        tell: impl FnMut(Told) + Send + 'static,
        mut arrived: impl FnMut(String) + Send + 'static,
    ) -> Self {
        let (wake, woken) = mpsc::channel();
        let events = wake.clone();
        let subscription = live::spawn_for(engine(), TYPES, move |signal| {
            let _ = match signal {
                Signal::Object(id) => events.send(Wake::Object(id)),
                Signal::Check => events.send(Wake::Check),
                // Neither list shows links the Engine keeps.
                Signal::Link => Ok(()),
                // Nothing to read again: the screen asks for the bytes itself.
                Signal::File(sha256) => {
                    arrived(sha256);
                    Ok(())
                }
            };
        });
        let engine = engine();
        std::thread::spawn(move || run(&engine, &clock, &woken, first, tell));
        Self {
            wake,
            _events: subscription,
        }
    }
}

/// What is asked for and not yet read.
#[derive(Default)]
struct Asked {
    ids: BTreeSet<String>,
    check: bool,
}

impl Asked {
    /// Waits for a wake and gathers what follows it. `false` is the end.
    fn gather(&mut self, woken: &Receiver<Wake>) -> bool {
        let Ok(first) = woken.recv() else {
            return false;
        };
        let until = Instant::now() + GATHER;
        let mut next = Ok(first);
        loop {
            match next {
                Ok(Wake::Object(id)) => {
                    self.ids.insert(id);
                }
                Ok(Wake::Check) => self.check = true,
                Ok(Wake::Stop) | Err(RecvTimeoutError::Disconnected) => return false,
                Err(RecvTimeoutError::Timeout) => return true,
            }
            next = woken.recv_timeout(until.saturating_duration_since(Instant::now()));
        }
    }
}

fn run(
    engine: &Engine,
    clock: &Clock,
    woken: &Receiver<Wake>,
    mut first: impl FnMut(&[Arc<NoteRow>]),
    mut tell: impl FnMut(Told),
) {
    let mut sync = NoteSync::default();
    let mut asked = Asked {
        check: true,
        ..Asked::default()
    };
    loop {
        if !sync.is_loaded() {
            // The first reading has everything they could name.
            asked.ids.clear();
            asked.check = true;
        }
        if !asked.ids.is_empty() {
            let ids: Vec<String> = asked.ids.iter().cloned().collect();
            let reading = sync.named(engine, clock.now(), &ids);
            if reading.is_ok() {
                asked.ids.clear();
            }
            tell(Told {
                check: false,
                reading,
            });
        }
        if std::mem::take(&mut asked.check) {
            let reading = if sync.is_loaded() {
                sync.check(engine, clock.now())
            } else {
                sync.load(engine, clock.now(), &mut first)
            };
            tell(Told {
                check: true,
                reading,
            });
        }
        if !asked.gather(woken) {
            return;
        }
    }
}

#[cfg(test)]
#[path = "note_reader_tests.rs"]
mod tests;
