use super::super::note_fake::{entry, note, put, FakeEngine, Trick};
use super::*;

/// The lists a screen would hold, and what has read them.
struct Reader {
    fake: FakeEngine,
    engine: Engine,
    sync: NoteSync,
    notes: NoteShelf,
    entries: JournalShelf,
}

impl Reader {
    fn new(objects: Vec<Value>) -> Self {
        let fake = FakeEngine::start(objects);
        let mut reader = Self {
            engine: fake.client(),
            fake,
            sync: NoteSync::default(),
            notes: NoteShelf::default(),
            entries: JournalShelf::default(),
        };
        reader.check().unwrap();
        reader
    }

    fn check(&mut self) -> Result<(), EngineError> {
        let reading = self.sync.check(&self.engine, 0)?;
        self.take(reading);
        Ok(())
    }

    fn named(&mut self, ids: &[&str]) -> Result<(), EngineError> {
        let ids: Vec<String> = ids.iter().map(ToString::to_string).collect();
        let reading = self.sync.named(&self.engine, 0, &ids)?;
        self.take(reading);
        Ok(())
    }

    fn take(&mut self, reading: Reading) {
        self.notes.take(reading.notes);
        self.entries.take(reading.entries);
    }

    /// The notes and the entries, each as `id: text`.
    fn held(&self) -> (Vec<String>, Vec<String>) {
        let notes = self.notes.items().iter();
        let entries = self.entries.items().iter();
        (
            notes
                .map(|n| format!("{}: {}", n.id, n.words.text()))
                .collect(),
            entries.map(|e| format!("{}: {}", e.id, e.text)).collect(),
        )
    }

    fn holds(&self, notes: &[&str], entries: &[&str]) {
        let (own_notes, own_entries) = self.held();
        assert_eq!((own_notes, own_entries), (owned(notes), owned(entries)));
    }
}

fn owned(items: &[&str]) -> Vec<String> {
    items.iter().map(ToString::to_string).collect()
}

fn ids(request: &Value) -> usize {
    request["ids"].as_array().map_or(0, Vec::len)
}

#[test]
fn one_reading_fills_both_lists() {
    let mut old = entry("old", "старая");
    old["typeId"] = json!("com.mundus.atlas.journal");
    let reader = Reader::new(vec![note("a", "1"), entry("j", "день"), old]);
    reader.holds(&["a: 1"], &["j: день", "old: старая"]);
    let asked = reader.fake.asked();
    assert_eq!(asked.len(), 2, "one request for each type");
    assert!(asked
        .iter()
        .all(|request| request.get("summaries").is_none()));
}

#[test]
fn only_the_named_objects_are_read_two_hundred_at_a_time() {
    let names: Vec<String> = (0..450).map(|n| format!("n{n:03}")).collect();
    let mut reader = Reader::new(names.iter().map(|id| note(id, "1")).collect());
    reader.fake.asked();
    for id in &names[..440] {
        reader.fake.put(note(id, "2"));
    }
    for id in &names[440..] {
        reader.fake.remove(id);
    }
    reader
        .named(&names.iter().map(|id| &**id).collect::<Vec<_>>())
        .unwrap();
    let asked = reader.fake.asked();
    assert_eq!(asked.iter().map(ids).collect::<Vec<_>>(), [200, 200, 50]);
    assert_eq!(reader.notes.items().len(), 440);
    assert!(reader
        .notes
        .items()
        .iter()
        .all(|note| note.words.text() == "2"));
}

#[test]
fn a_check_reads_in_full_only_what_differs() {
    let mut reader = Reader::new(vec![
        note("a", "1"),
        note("b", "1"),
        note("c", "1"),
        entry("j", "день"),
    ]);
    reader.fake.asked();
    reader.check().unwrap();
    let asked = reader.fake.asked();
    assert_eq!(asked.len(), 2, "nothing moved: the summaries are enough");
    assert!(asked.iter().all(|request| request["summaries"] == true));

    // No event came for any of these. The edit of `b` kept its date.
    reader.fake.put(note("b", "2"));
    reader.fake.put(entry("j", "вечер"));
    reader.fake.put(note("d", "1"));
    reader.fake.remove("a");
    reader.check().unwrap();
    let asked = reader.fake.asked();
    assert_eq!(asked.iter().map(ids).collect::<Vec<_>>(), [0, 0, 4]);
    reader.holds(&["b: 2", "c: 1", "d: 1"], &["j: вечер"]);
    reader.check().unwrap();
    assert_eq!(reader.fake.asked().len(), 2, "and it is known from then on");
}

#[test]
fn a_note_that_stops_being_one_leaves_and_returns() {
    let mut reader = Reader::new(vec![note("a", "1"), note("b", "1")]);
    let mut task = note("a", "1");
    task["typeId"] = json!("core.task");
    let mut deleted = note("a", "1");
    deleted["deletedAt"] = json!("2026-12-29T10:00:00.000Z");
    for other in [task, deleted] {
        for by_name in [true, false] {
            let read = |reader: &mut Reader| match by_name {
                true => reader.named(&["a"]).unwrap(),
                false => reader.check().unwrap(),
            };
            reader.fake.put(other.clone());
            read(&mut reader);
            reader.holds(&["b: 1"], &[]);
            reader.fake.put(entry("a", "день"));
            read(&mut reader);
            reader.holds(&["b: 1"], &["a: день"]);
            reader.fake.put(note("a", "1"));
            read(&mut reader);
            reader.holds(&["a: 1", "b: 1"], &[]);
        }
    }
}

#[test]
fn a_reading_that_breaks_changes_nothing_and_is_made_up_for() {
    let start = vec![note("a", "1"), note("b", "1"), entry("j", "день")];
    // The first list, the second one, and the reading of what differs.
    for request in 0..3 {
        for cut in [true, false] {
            let mut reader = Reader::new(start.clone());
            reader.fake.put(note("a", "2"));
            reader.fake.put(entry("j", "вечер"));
            reader.fake.remove("b");
            let trick = if cut { Trick::Cut } else { Trick::Refuse };
            reader.fake.trick(request, trick);
            reader.check().unwrap_err();
            reader.holds(&["a: 1", "b: 1"], &["j: день"]);
            reader.check().unwrap();
            reader.holds(&["a: 2"], &["j: вечер"]);
        }
    }
}

#[test]
fn a_named_reading_that_breaks_removes_nothing() {
    let mut reader = Reader::new(vec![note("a", "1"), note("b", "1")]);
    reader.fake.put(note("a", "2"));
    for trick in [Trick::Cut, Trick::Refuse] {
        reader.fake.trick(0, trick);
        reader.named(&["a", "b"]).unwrap_err();
        reader.holds(&["a: 1", "b: 1"], &[]);
    }
    reader.check().unwrap();
    reader.holds(&["a: 2", "b: 1"], &[]);
}

#[test]
fn an_object_that_changes_type_between_the_two_lists_is_not_gone() {
    let mut old = entry("j", "день");
    old["typeId"] = json!("com.mundus.atlas.journal");
    let mut reader = Reader::new(vec![old]);
    // `core.note` has been listed without it, the old type is listed after.
    let moved = |objects: &mut Vec<Value>| put(objects, entry("j", "день"));
    reader.fake.trick(1, Trick::Before(Box::new(moved)));
    reader.check().unwrap();
    reader.holds(&[], &["j: день"]);
}

#[test]
fn an_edit_that_lands_during_a_check_is_seen_by_the_next() {
    let mut reader = Reader::new(vec![note("a", "1")]);
    reader.fake.put(note("a", "2"));
    let edited = |objects: &mut Vec<Value>| put(objects, note("a", "3"));
    reader.fake.trick(2, Trick::Before(Box::new(edited)));
    reader.check().unwrap();
    reader.holds(&["a: 3"], &[]);
    // Taken back to what the check had listed: the summary is that one again.
    reader.fake.put(note("a", "2"));
    reader.fake.asked();
    reader.check().unwrap();
    reader.holds(&["a: 2"], &[]);
}

#[test]
fn a_note_turned_into_an_entry_changes_lists() {
    let mut reader = Reader::new(vec![note("a", "1"), note("b", "1")]);
    for by_name in [true, false] {
        let read = |reader: &mut Reader| match by_name {
            true => reader.named(&["a"]).unwrap(),
            false => reader.check().unwrap(),
        };
        reader.fake.put(entry("a", "1"));
        read(&mut reader);
        reader.holds(&["b: 1"], &["a: 1"]);
        reader.fake.put(note("a", "1"));
        read(&mut reader);
        reader.holds(&["a: 1", "b: 1"], &[]);
    }
}

/// The library's top as it was told, and what the whole reading came to.
fn first_of(fake: &FakeEngine) -> (Vec<Vec<String>>, Result<Reading, EngineError>, NoteSync) {
    let mut told = Vec::new();
    let mut sync = NoteSync::default();
    let reading = sync.load(&fake.client(), 0, |rows| {
        told.push(rows.iter().map(|row| row.id.clone()).collect());
    });
    (told, reading, sync)
}

fn many(count: usize) -> Vec<Value> {
    (0..count).map(|n| note(&format!("n{n}"), "1")).collect()
}

#[test]
fn the_top_of_a_long_library_is_told_first_and_once() {
    let fake = FakeEngine::start(many(FIRST * 3));
    let (told, reading, _) = first_of(&fake);
    let top: Vec<String> = (0..FIRST).map(|n| format!("n{n}")).collect();
    assert_eq!(told, [top]);
    assert_eq!(reading.unwrap().notes.now.len(), FIRST * 3);
}

#[test]
fn a_short_library_comes_only_whole() {
    let (told, reading, _) = first_of(&FakeEngine::start(many(FIRST - 1)));
    assert!(told.is_empty());
    assert_eq!(reading.unwrap().notes.now.len(), FIRST - 1);
}

#[test]
fn the_top_of_a_broken_answer_is_no_library() {
    let fake = FakeEngine::start(many(FIRST * 3));
    fake.trick(0, Trick::Cut);
    let (told, reading, sync) = first_of(&fake);
    assert_eq!(told.len(), 1);
    assert!(reading.is_err());
    assert!(!sync.is_loaded());
}
