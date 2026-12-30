use super::super::note_fake::{entry, note, put, FakeEngine, Trick};
use super::super::{JournalShelf, NoteRow, NoteShelf, Words};
use super::*;
use std::sync::mpsc::channel;

/// The reader with both its lists behind it, as the bridge has them.
struct Rig {
    fake: FakeEngine,
    reader: NoteReader,
    told: Receiver<Told>,
    notes: NoteShelf,
    entries: JournalShelf,
    failed: bool,
}

const LONG: Duration = Duration::from_secs(10);

impl Rig {
    /// Loaded, subscribed, and with the check that follows a greeting done.
    fn new(count: usize) -> Self {
        let mut objects: Vec<_> = (0..count).map(|n| note(&format!("n{n}"), "1")).collect();
        objects.push(entry("j", "день"));
        let fake = FakeEngine::start(objects);
        let clock = Clock::default();
        let (sender, told) = channel();
        let reader = NoteReader::start(
            || fake.client(),
            clock.clone(),
            |_| (),
            move |one| {
                let _ = sender.send(one);
            },
            |_| (),
        );
        let mut rig = Self {
            fake,
            reader,
            told,
            notes: NoteShelf::new(clock.clone()),
            entries: JournalShelf::new(clock),
            failed: false,
        };
        rig.until(|rig| rig.notes.is_loaded() && rig.fake.listeners() == 1);
        assert!(rig.next().check, "the check after the greeting");
        rig.fake.asked();
        rig
    }

    fn next(&mut self) -> Seen {
        let told = self.told.recv_timeout(LONG).expect("nothing was told");
        self.take(told)
    }

    fn take(&mut self, told: Told) -> Seen {
        self.failed = told.reading.is_err();
        if let Ok(reading) = told.reading {
            let again = self.notes.take(reading.notes).again;
            for id in again {
                self.reader.wake.send(Wake::Object(id)).unwrap();
            }
            self.entries.take(reading.entries);
        }
        Seen { check: told.check }
    }

    fn until(&mut self, done: impl Fn(&Self) -> bool) {
        let end = Instant::now() + LONG;
        while !done(self) {
            assert!(Instant::now() < end, "it never came");
            if let Ok(told) = self.told.recv_timeout(Duration::from_millis(20)) {
                self.take(told);
            }
        }
    }

    fn text(&self, id: &str) -> &str {
        self.notes.get(id).map_or("", |note| note.words.text())
    }
}

struct Seen {
    check: bool,
}

#[test]
fn an_event_reads_the_one_object_it_names() {
    let mut rig = Rig::new(20);
    rig.fake.put(note("n3", "2"));
    rig.fake.tell("n3");
    assert!(!rig.next().check);
    assert_eq!(rig.text("n3"), "2");
    let asked = rig.fake.asked();
    assert_eq!(asked.len(), 1);
    assert_eq!(asked[0]["ids"], serde_json::json!(["n3"]));

    rig.fake.remove("n3");
    rig.fake.tell("n3");
    rig.next();
    assert!(rig.notes.get("n3").is_none());
}

#[test]
fn a_burst_of_events_is_read_in_a_few_requests() {
    let mut rig = Rig::new(150);
    for n in 0..150 {
        rig.fake.put(note(&format!("n{n}"), "2"));
        rig.fake.tell(&format!("n{n}"));
        rig.fake.tell(&format!("n{n}"));
        std::thread::sleep(Duration::from_millis(1));
    }
    rig.until(|rig| {
        rig.notes
            .items()
            .iter()
            .all(|note| note.words.text() == "2")
    });
    let named = rig.fake.asked();
    let named = named.iter().filter(|request| request.get("ids").is_some());
    assert!(named.count() <= 40, "150 notes changed at once");
}

#[test]
fn a_lost_event_is_made_up_for_by_the_timer() {
    let mut rig = Rig::new(5);
    rig.fake.put(note("n1", "2"));
    rig.fake.remove("n2");
    rig.fake.put(entry("j", "вечер"));
    rig.until(|rig| rig.text("n1") == "2");
    assert!(rig.notes.get("n2").is_none());
    assert_eq!(rig.entries.items()[0].text, "вечер");
}

#[test]
fn a_new_connection_is_followed_by_a_check() {
    let mut rig = Rig::new(5);
    rig.fake.hang_up();
    rig.until(|rig| rig.fake.listeners() == 0);
    assert!(rig.next().check, "the connection is lost");
    rig.fake.put(note("n1", "2"));
    let gone = Instant::now();
    rig.until(|rig| rig.text("n1") == "2");
    assert_eq!(rig.fake.listeners(), 1);
    assert!(
        gone.elapsed() < Duration::from_millis(2500),
        "not the timer"
    );
}

#[test]
fn a_note_saved_while_a_check_is_on_is_kept_and_then_read_again() {
    let mut rig = Rig::new(3);
    // Somebody wrote `n1`, the check has read that, and then it is saved here.
    rig.fake.put(note("n1", "theirs"));
    rig.reader.wake.send(Wake::Check).unwrap();
    let told = rig.told.recv_timeout(LONG).unwrap();
    let mut mine = NoteRow::clone(rig.notes.get("n1").unwrap());
    mine.words = Words::new("", "mine");
    rig.notes.put(mine.into());
    rig.fake.put(note("n1", "mine"));
    rig.fake.asked();
    rig.take(told);
    assert_eq!(rig.text("n1"), "mine");
    assert!(!rig.next().check);
    assert_eq!(rig.text("n1"), "mine");
    assert_eq!(rig.fake.asked()[0]["ids"], serde_json::json!(["n1"]));
}

#[test]
fn a_note_deleted_while_a_check_is_on_does_not_come_back() {
    let mut rig = Rig::new(3);
    let theirs = |objects: &mut Vec<_>| put(objects, note("n1", "theirs"));
    rig.fake.trick(0, Trick::Before(Box::new(theirs)));
    rig.reader.wake.send(Wake::Check).unwrap();
    let told = rig.told.recv_timeout(LONG).unwrap();
    rig.notes.remove("n1");
    rig.fake.remove("n1");
    rig.take(told);
    assert!(rig.notes.get("n1").is_none());
    rig.next();
    assert!(rig.notes.get("n1").is_none());
}

#[test]
fn a_named_object_that_was_not_read_is_asked_for_again() {
    let mut rig = Rig::new(3);
    // Only the document changed: no summary will ever tell of it.
    let mut edited = note("n1", "1");
    edited["contentJson"] = note("n1", "2")["contentJson"].clone();
    let version = rig.notes.get("n1").unwrap().version.clone();
    rig.fake.put(edited);
    rig.fake.trick(0, Trick::Cut);
    rig.fake.tell("n1");
    rig.next();
    assert!(rig.failed);
    assert_eq!(rig.notes.items().len(), 3);
    rig.until(|rig| rig.notes.get("n1").unwrap().version != version);
}

#[test]
fn a_library_that_did_not_come_is_read_whole_later() {
    let fake = FakeEngine::start(vec![note("a", "1")]);
    fake.trick(0, Trick::Refuse);
    let (sender, told) = channel();
    let _reader = NoteReader::start(
        || fake.client(),
        Clock::default(),
        |_| (),
        move |one| {
            let _ = sender.send(one);
        },
        |_| (),
    );
    assert!(told.recv_timeout(LONG).unwrap().reading.is_err());
    let mut shelf = NoteShelf::default();
    shelf.take(told.recv_timeout(LONG).unwrap().reading.unwrap().notes);
    assert!(shelf.is_loaded());
    assert_eq!(shelf.items().len(), 1);
}

#[test]
fn a_file_that_arrived_is_named_and_nothing_is_read() {
    let fake = FakeEngine::start(vec![note("a", "1")]);
    let (sender, told) = channel();
    let (files, arrived) = channel();
    let _reader = NoteReader::start(
        || fake.client(),
        Clock::default(),
        |_| (),
        move |one| {
            let _ = sender.send(one);
        },
        move |sha256| {
            let _ = files.send(sha256);
        },
    );
    // The library, then the check that follows the greeting.
    for _ in 0..2 {
        told.recv_timeout(LONG).unwrap();
    }
    fake.asked();
    let sha256 = "0a".repeat(32);
    fake.send(&serde_json::json!({"event": "content_file_available", "sha256": sha256}));
    assert_eq!(arrived.recv_timeout(LONG).unwrap(), sha256);
    assert!(told.recv_timeout(Duration::from_millis(300)).is_err());
    assert!(fake.asked().is_empty());
}
