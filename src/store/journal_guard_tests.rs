//! The journal reads its entries from the list and guards every write: an entry
//! somebody else changed since the list was read is never overwritten.

use super::journal_tests::FakeEngine;
use super::{types, Engine, EngineError, ErrorKind, JournalEdits, JournalEntry};
use serde_json::{json, Value};

const NOW: &str = "2026-10-24T09:00:00.000Z";

fn entry(id: &str, text: &str, voice: Value) -> Value {
    json!({"id":id,"typeId":types::NOTE_TYPE,"typeVersion":types::NOTE_VERSION,
        "title":"Запись","createdAt":NOW,"updatedAt":NOW,
        "contentJson":{"type":"doc","content":[{"type":"paragraph",
            "content":[{"type":"text","text":text}]}]},
        "propsJson":{"description":text,"kind":"journal","voice":voice},"deletedAt":null})
}

/// One stored entry and the same entry as the journal read it.
fn opened() -> (FakeEngine, Engine, JournalEntry) {
    let fake = FakeEngine::start(vec![entry("j1", "Моя", Value::Null)]);
    let engine = fake.client();
    let read = engine.journal_list().unwrap().remove(0);
    (fake, engine, read)
}

fn assert_conflict<T: std::fmt::Debug>(result: Result<T, EngineError>) {
    assert_eq!(result.unwrap_err().kind, ErrorKind::Conflict);
}

fn assert_nothing_written(fake: &FakeEngine) {
    assert!(fake.requested("objects.upsert").is_empty());
    assert!(fake.requested("objects.delete").is_empty());
}

#[test]
fn the_list_alone_gives_every_entry() {
    let clip = json!({"durationMs":1200,"peaks":[0.1,0.5],"data":"AAAA"});
    let mut objects: Vec<Value> = (0..20)
        .map(|n| entry(&format!("j{n:02}"), &format!("Запись {n}"), Value::Null))
        .collect();
    objects[7]["propsJson"]["voice"] = clip.clone();
    objects[3]["createdAt"] = json!("2026-10-25T09:00:00.000Z");
    let fake = FakeEngine::start(objects);
    let entries = fake.client().journal_list().unwrap();
    assert!(fake.requested("objects.snapshot").is_empty());
    assert!(fake.requested("objects.get").is_empty());
    assert_eq!(entries.len(), 20);
    assert_eq!(entries[0].text, "Запись 0");
    assert_eq!(entries[19].id, "j03", "the newest entry is the last one");
    let voiced = entries.iter().find(|entry| entry.id == "j07").unwrap();
    assert_eq!(voiced.voice, Some(clip));
    fake.stop();
}

#[test]
fn an_untouched_entry_is_edited_twice_and_deleted() {
    let (fake, engine, read) = opened();
    let first = engine
        .journal_update("j1", &read.version, "Первая правка")
        .unwrap();
    let second = engine
        .journal_update("j1", &first.version, "Вторая правка")
        .unwrap();
    assert_eq!(second.text, "Вторая правка");
    assert_eq!(
        fake.object("j1")["propsJson"]["description"],
        "Вторая правка"
    );
    engine.journal_delete("j1", &second.version).unwrap();
    assert!(engine.journal_list().unwrap().is_empty());
    fake.stop();
}

#[test]
fn an_entry_changed_after_the_list_is_a_conflict() {
    let (fake, engine, read) = opened();
    let mut theirs = entry("j1", "Чужая", Value::Null);
    theirs["updatedAt"] = json!("2026-10-24T10:00:00.000Z");
    fake.insert(theirs.clone());
    assert_conflict(engine.journal_update("j1", &read.version, "Моя правка"));
    assert_conflict(engine.journal_delete("j1", &read.version));
    assert_nothing_written(&fake);
    assert_eq!(fake.object("j1"), theirs);
    fake.stop();
}

/// The list is read again while the entry is open for an edit. The edit is
/// still about the text that was opened, so it does not go over the new one.
#[test]
fn an_edit_opened_before_a_reload_stays_a_conflict() {
    let (fake, engine, opened) = opened();
    let mut edits = JournalEdits::default();
    let theirs = entry("j1", "Чужая", Value::Null);
    fake.insert(theirs.clone());
    let reloaded = engine.journal_list().unwrap().remove(0);
    for _ in 0..2 {
        assert_conflict(edits.save(&engine, "j1", &opened.version, "Моя правка"));
    }
    assert_conflict(edits.save(&engine, "j1", "", "Без отпечатка"));
    assert_nothing_written(&fake);
    assert_eq!(fake.object("j1"), theirs);
    let saved = edits.save(&engine, "j1", &reloaded.version, "После чтения");
    assert_eq!(saved.unwrap().text, "После чтения");
    fake.stop();
}

/// The list is read again while the entry's menu is open: what "delete" was
/// chosen for is the text the menu was opened on, not the newer one.
#[test]
fn a_delete_opened_before_a_reload_stays_a_conflict() {
    let (fake, engine, opened) = opened();
    let theirs = entry("j1", "Чужая", Value::Null);
    fake.insert(theirs.clone());
    let reloaded = engine.journal_list().unwrap().remove(0);
    assert_conflict(engine.journal_delete("j1", &opened.version));
    assert_conflict(engine.journal_delete("j1", ""));
    assert_nothing_written(&fake);
    assert_eq!(fake.object("j1"), theirs);
    engine.journal_delete("j1", &reloaded.version).unwrap();
    assert!(engine.journal_list().unwrap().is_empty());
    fake.stop();
}

/// The second press leaves before the answer to the first. It is not a conflict
/// with oneself, and it is one as soon as somebody else has written in between.
#[test]
fn a_second_save_from_the_same_version_goes_over_our_own_edit_only() {
    let (fake, engine, opened) = opened();
    let mut edits = JournalEdits::default();
    for text in ["Раз", "Раз два", "Раз два три"] {
        let saved = edits.save(&engine, "j1", &opened.version, text);
        assert_eq!(saved.unwrap().text, text);
    }
    let theirs = entry("j1", "Чужая", Value::Null);
    fake.insert(theirs.clone());
    assert_conflict(edits.save(&engine, "j1", &opened.version, "Раз два три четыре"));
    assert_eq!(fake.object("j1"), theirs);
    fake.stop();
}

/// The stamp is the writer's to set, so an equal one proves nothing.
#[test]
fn a_change_that_keeps_the_stamp_is_a_conflict() {
    let (fake, engine, read) = opened();
    let theirs = entry("j1", "Чужая", Value::Null);
    assert_eq!(theirs["updatedAt"], read.updated_at);
    fake.insert(theirs.clone());
    assert_conflict(engine.journal_update("j1", &read.version, "Моя правка"));
    assert_conflict(engine.journal_delete("j1", &read.version));
    assert_nothing_written(&fake);
    assert_eq!(fake.object("j1"), theirs);
    fake.stop();
}

/// The change lands after the guard has read the entry: the Engine refuses the
/// write by the snapshot taken before that read.
#[test]
fn an_entry_changed_right_before_the_write_is_a_conflict() {
    let theirs = entry("j1", "Чужая", Value::Null);
    let (fake, engine, read) = opened();
    fake.edit_after_get(theirs.clone());
    assert_conflict(engine.journal_update("j1", &read.version, "Моя правка"));
    assert_eq!(fake.requested("objects.upsert").len(), 1);
    assert_eq!(fake.object("j1"), theirs);
    fake.stop();

    let (fake, engine, read) = opened();
    fake.edit_after_get(theirs.clone());
    assert_conflict(engine.journal_delete("j1", &read.version));
    assert_eq!(fake.requested("objects.delete").len(), 1);
    assert_eq!(fake.object("j1"), theirs);
    fake.stop();
}

#[test]
fn a_deleted_entry_does_not_come_back() {
    let (fake, engine, read) = opened();
    let mut deleted = entry("j1", "Моя", Value::Null);
    deleted["deletedAt"] = json!(NOW);
    fake.insert(deleted.clone());
    assert_conflict(engine.journal_update("j1", &read.version, "Моя правка"));
    assert_conflict(engine.journal_delete("j1", &read.version));
    assert_nothing_written(&fake);
    assert_eq!(fake.object("j1"), deleted);
    fake.stop();
}

/// Somebody writes between our write and the read that follows it. The screen
/// gets our own words back, so what it is told is not the version of theirs:
/// the next save and a delete meet the change.
#[test]
fn an_entry_changed_right_after_our_write_is_the_next_conflict() {
    // The next save names the version the answer brought, or the opened one
    // when it left before that answer.
    for early in [false, true] {
        let (fake, engine, opened) = opened();
        let mut edits = JournalEdits::default();
        let theirs = entry("j1", "Чужая", Value::Null);
        fake.edit_after_write(theirs.clone());
        let saved = edits.save(&engine, "j1", &opened.version, "Моя").unwrap();
        assert_eq!(fake.object("j1"), theirs);
        let version = if early { &opened } else { &saved }.version.clone();
        assert_conflict(edits.save(&engine, "j1", &version, "Моя правка"));
        assert_conflict(engine.journal_delete("j1", &saved.version));
        assert_eq!(fake.object("j1"), theirs);
        assert_eq!(saved.text, "Моя");
        fake.stop();
    }
}
