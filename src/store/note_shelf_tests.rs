use super::*;
use crate::store::Note;
use serde_json::json;

fn row(id: &str, version: &str) -> Arc<NoteRow> {
    let mut note = Note::demo_doc(id, id, &json!({"type": "doc"}), "2026-12-29");
    note.version = version.into();
    note.into()
}

fn news(since: u64, now: Vec<Arc<NoteRow>>, gone: &[&str]) -> News<Arc<NoteRow>> {
    let mut news = News::new(since, false);
    news.now = now;
    news.gone = gone.iter().map(ToString::to_string).collect();
    news
}

fn whole(since: u64, now: Vec<Arc<NoteRow>>) -> News<Arc<NoteRow>> {
    let mut news = News::new(since, true);
    news.now = now;
    news
}

fn versions(shelf: &NoteShelf) -> Vec<(&str, &str)> {
    let items = shelf.items().iter();
    items.map(|row| (&*row.id, &*row.version)).collect()
}

fn loaded(clock: &Clock, ids: &[&str]) -> NoteShelf {
    let mut shelf = NoteShelf::new(clock.clone());
    shelf.take(whole(0, ids.iter().map(|id| row(id, "1")).collect()));
    shelf
}

#[test]
fn a_reading_changes_adds_and_removes() {
    let mut shelf = loaded(&Clock::default(), &["a", "b", "c"]);
    let taken = shelf.take(news(0, vec![row("d", "1"), row("a", "2")], &["b", "none"]));
    let mut changed = taken.changed;
    changed.sort();
    assert_eq!(changed, ["a", "b", "d"]);
    assert_eq!(versions(&shelf), [("a", "2"), ("c", "1"), ("d", "1")]);
    let again = shelf.take(news(0, vec![row("a", "2")], &["b"]));
    assert_eq!(again, Taken::default(), "what is known is not a change");
}

#[test]
fn a_note_saved_during_a_reading_is_not_taken_from_it() {
    let clock = Clock::default();
    let mut shelf = loaded(&clock, &["a", "b"]);
    let since = clock.now();
    shelf.put(row("a", "mine"));
    let taken = shelf.take(news(since, vec![row("a", "old"), row("b", "2")], &[]));
    assert_eq!(versions(&shelf), [("a", "mine"), ("b", "2")]);
    assert_eq!(
        (taken.changed, taken.again),
        (vec!["b".into()], vec!["a".into()])
    );

    // The next reading began after the save, and somebody wrote since.
    shelf.take(news(clock.now(), vec![row("a", "theirs")], &[]));
    assert_eq!(versions(&shelf)[0], ("a", "theirs"));
}

#[test]
fn a_note_saved_during_a_reading_is_not_gone_with_it() {
    let clock = Clock::default();
    let mut shelf = loaded(&clock, &["a"]);
    let since = clock.now();
    shelf.put(row("a", "mine"));
    let taken = shelf.take(news(since, vec![], &["a"]));
    assert_eq!(taken.again, ["a"]);
    assert_eq!(versions(&shelf), [("a", "mine")]);
}

#[test]
fn a_note_created_during_the_first_reading_stays() {
    let clock = Clock::default();
    let mut shelf = NoteShelf::new(clock.clone());
    shelf.put(row("new", "mine"));
    assert!(!shelf.is_loaded(), "one note is not the library");
    let taken = shelf.take(whole(0, vec![row("a", "1")]));
    assert!(taken.whole && shelf.is_loaded());
    assert_eq!(versions(&shelf), [("a", "1"), ("new", "mine")]);
}

#[test]
fn a_note_deleted_during_a_reading_does_not_come_back() {
    let clock = Clock::default();
    let mut shelf = loaded(&clock, &["a", "b"]);
    let since = clock.now();
    shelf.remove("a");
    let taken = shelf.take(news(since, vec![row("a", "1")], &[]));
    assert_eq!(taken.again, ["a"]);
    assert_eq!(versions(&shelf), [("b", "1")]);
    shelf.take(whole(since, vec![row("a", "1"), row("b", "1")]));
    assert_eq!(versions(&shelf), [("b", "1")]);
}

#[test]
fn a_reading_that_brings_what_was_just_saved_is_not_made_twice() {
    let clock = Clock::default();
    let mut shelf = loaded(&clock, &["a"]);
    let since = clock.now();
    shelf.put(row("a", "mine"));
    let taken = shelf.take(news(since, vec![row("a", "mine")], &[]));
    assert_eq!(taken, Taken::default());
}
