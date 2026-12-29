//! The notes behind the screen. One thread holds the library and does what the
//! person asks of it; what others change comes in from the reader the notes
//! share with the journal (`src/store/note_reader.rs`).

use std::sync::mpsc::{Receiver, Sender};
use std::sync::Arc;

use nsh_platform_gpui::ComponentContext;
use serde_json::Value;

use super::note_search::Shown;
use super::note_write::Kept;
use super::notes_feed::{send_list, Sent};
use super::{
    demo_notes, demo_store, emit_storage, graph_profile, note_body, note_json, note_write,
    stress_notes, Feed,
};
use crate::store::{Clock, Engine, EngineError, News, NoteEdits, NoteRow, NoteShelf, Wake};

pub(super) enum NotesRequest {
    Create(String, Value),
    Save(note_write::NoteSave),
    Delete(note_write::NoteDelete),
    /// One note in full, in the demo: a real one is read beside this thread.
    Body(note_body::BodyAsk),
    /// The screen asks for the list: it gets one, whatever it was sent before.
    Reload,
    /// The Engine was read.
    Read(Result<News<Arc<NoteRow>>, EngineError>),
    /// Fills the demo store with `count` small notes, for the load tests.
    Stress(usize),
    /// Empties the demo store back to its demo notes.
    Reset,
}

/// No Engine in the demo: the notes stay in memory, so the screen reacts to its
/// own writes.
pub(super) fn demo(
    context: ComponentContext,
    feed: Feed,
    shown: Shown,
    requests: Receiver<NotesRequest>,
) {
    let notes = graph_profile::stress().chain(demo_notes());
    let mut store = demo_store::DemoStore::new(notes);
    let publish = move |rows: &[Arc<NoteRow>]| {
        shown.publish(rows);
        feed.publish(rows);
    };
    publish(store.rows());
    send_list(&context, store.rows());
    std::thread::spawn(move || {
        while let Ok(request) = requests.recv() {
            // Only a change to what the library holds goes back over the
            // bridge: a save's text is already on screen, and a library of
            // a hundred thousand notes is twenty megabytes to send again.
            let mut fresh = None;
            match request {
                NotesRequest::Create(title, doc) => {
                    fresh = Some(store.create(&title, &doc));
                }
                NotesRequest::Save(note_write::NoteSave { id, title, doc, .. }) => {
                    let row = store.save(&id, &title, &doc);
                    publish(store.rows());
                    note_write::emit_saved(&context, &id, row.as_deref());
                    continue;
                }
                NotesRequest::Delete(gone) => {
                    store.delete(&gone.id);
                    publish(store.rows());
                    continue;
                }
                NotesRequest::Body(ask) => {
                    ask.emit(&context, &Ok(store.note(&ask.id)));
                    continue;
                }
                NotesRequest::Reload => {
                    send_list(&context, store.rows());
                    continue;
                }
                NotesRequest::Read(_) => continue,
                NotesRequest::Stress(count) => {
                    store.replace_all(stress_notes::stress_notes(count).chain(demo_notes()));
                }
                NotesRequest::Reset => store.replace_all(demo_notes()),
            }
            publish(store.rows());
            match fresh {
                Some(note) => context.emit("notesCreated", note_json(&note)),
                None => send_list(&context, store.rows()),
            }
        }
    });
}

pub(super) fn start(
    context: ComponentContext,
    feed: Feed,
    shown: Shown,
    requests: Receiver<NotesRequest>,
    clock: Clock,
    wake: Sender<Wake>,
) {
    let mut library = Library {
        context,
        feed,
        engine: Engine::default(),
        notes: Kept {
            shelf: NoteShelf::new(clock),
            shown,
        },
        wake,
        sent: Sent::default(),
        edits: NoteEdits::default(),
        // The first reading is always told, even one that failed.
        asked: true,
    };
    std::thread::spawn(move || {
        while let Ok(request) = requests.recv() {
            library.handle(request);
        }
    });
}

struct Library {
    context: ComponentContext,
    feed: Feed,
    engine: Engine,
    notes: Kept,
    wake: Sender<Wake>,
    sent: Sent,
    edits: NoteEdits,
    /// The screen waits for a list that has not been read yet.
    asked: bool,
}

impl Library {
    fn handle(&mut self, request: NotesRequest) {
        let context = &self.context;
        match request {
            NotesRequest::Create(title, doc) => self.create(&title, &doc),
            // A save sends back the note it saved, not the library around it:
            // the text on screen is already the text that was saved.
            NotesRequest::Save(save) => {
                note_write::save(
                    context,
                    &self.engine,
                    &mut self.edits,
                    &mut self.notes,
                    &save,
                );
                self.sent.forget(save.id);
                self.feed.publish(self.notes.shelf.items());
            }
            NotesRequest::Delete(gone) => {
                note_write::delete(context, &self.engine, &self.edits, &mut self.notes, &gone);
                self.feed.publish(self.notes.shelf.items());
                // The screen has already let it go: a note that stayed returns.
                self.sent
                    .send_these(context, &self.notes.shelf, vec![gone.id]);
            }
            NotesRequest::Reload => {
                // The page asks again after it mounts. The first list can leave
                // before that ask is heard, so a reload has to send the list too.
                if self.notes.shelf.is_loaded() {
                    self.sent.send(context, self.notes.shelf.items());
                } else {
                    self.asked = true;
                }
                let _ = self.wake.send(Wake::Check);
            }
            NotesRequest::Read(Ok(news)) => self.take(news),
            NotesRequest::Read(Err(error)) => {
                eprintln!("[atlas-notes] list failed: {error}");
                emit_storage(context, "notes", Some(&error));
                if std::mem::take(&mut self.asked) {
                    self.sent.send(context, self.notes.shelf.items());
                }
            }
            NotesRequest::Stress(_) | NotesRequest::Reset | NotesRequest::Body(_) => {
                eprintln!("[atlas-notes] this request only goes to the demo store")
            }
        }
    }

    fn create(&mut self, title: &str, doc: &Value) {
        match self.engine.notes_create(title, doc) {
            Ok(note) => {
                emit_storage(&self.context, "notes", None);
                self.sent.forget(note.id.clone());
                self.notes.put(note.clone());
                self.feed.publish(self.notes.shelf.items());
                // The created note is enough. The list behind it would open the
                // page a second time.
                self.context.emit("notesCreated", note_json(&note));
            }
            Err(error) => {
                eprintln!("[atlas-notes] create failed: {error}");
                emit_storage(&self.context, "notes", Some(&error));
                note_write::emit_refused(&self.context, "", "not-created", None);
                self.sent
                    .send_these(&self.context, &self.notes.shelf, vec![]);
            }
        }
    }

    fn take(&mut self, news: News<Arc<NoteRow>>) {
        let taken = self.notes.shelf.take(news);
        for id in taken.again {
            let _ = self.wake.send(Wake::Object(id));
        }
        emit_storage(&self.context, "notes", None);
        if taken.whole || !taken.changed.is_empty() {
            self.notes.shown.publish(self.notes.shelf.items());
            self.feed.publish(self.notes.shelf.items());
        }
        if taken.whole {
            self.asked = false;
            self.sent.send(&self.context, self.notes.shelf.items());
        } else {
            self.sent
                .send_news(&self.context, &self.notes.shelf, taken.changed);
        }
    }
}
