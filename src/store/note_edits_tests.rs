//! A note somebody else changed, deleted or stored in a shape unknown here is
//! never written over.

use super::journal_tests::FakeEngine;
use super::{types, Engine, ErrorKind, Note, NoteEdits, NoteRefusal, NoteRow};
use serde_json::{json, Value};
use std::sync::Arc;

const NOW: &str = "2026-10-24T09:00:00.000Z";

fn doc(text: &str) -> Value {
    json!({"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":text}]}]})
}

fn note(text: &str) -> Value {
    json!({"id":"n1","typeId":types::NOTE_TYPE,"typeVersion":types::NOTE_VERSION,
        "title":"Заметка","createdAt":NOW,"updatedAt":NOW,"contentJson":doc(text),
        "propsJson":{"description":text,"kind":"note"},"deletedAt":null})
}

fn opened(object: Value) -> (FakeEngine, Engine, Arc<NoteRow>) {
    let fake = FakeEngine::start(vec![object]);
    let engine = fake.client();
    let read = engine.notes_list().unwrap().remove(0);
    (fake, engine, read)
}

fn save(
    edits: &mut NoteEdits,
    engine: &Engine,
    version: &str,
    text: &str,
) -> Result<Note, NoteRefusal> {
    edits.save(engine, "n1", version, "Заметка", &doc(text))
}

fn assert_changed<T: std::fmt::Debug>(result: Result<T, NoteRefusal>, text: &str) {
    match result.unwrap_err() {
        NoteRefusal::Changed(theirs) => assert_eq!(theirs.text, text),
        other => panic!("{other:?}"),
    }
}

fn assert_nothing_written(fake: &FakeEngine) {
    assert!(fake.requested("objects.upsert").is_empty());
    assert!(fake.requested("objects.delete").is_empty());
}

#[test]
fn an_untouched_note_is_saved_twice_and_deleted() {
    let (fake, engine, read) = opened(note("Моя"));
    let mut edits = NoteEdits::default();
    let first = save(&mut edits, &engine, &read.version, "Раз").unwrap();
    let second = save(&mut edits, &engine, &first.version, "Раз два").unwrap();
    assert_eq!(second.text, "Раз два");
    assert_eq!(engine.notes_list().unwrap()[0].version, second.version);
    edits.delete(&engine, "n1", &second.version).unwrap();
    assert!(engine.notes_list().unwrap().is_empty());
    fake.stop();
}

/// The stamp is left as it was: it is the writer's to set and proves nothing.
#[test]
fn a_note_changed_elsewhere_is_neither_saved_nor_deleted() {
    let (fake, engine, read) = opened(note("Моя"));
    let mut edits = NoteEdits::default();
    fake.insert(note("Чужая"));
    for version in [&*read.version, ""] {
        assert_changed(save(&mut edits, &engine, version, "Правка"), "Чужая");
        assert_changed(edits.delete(&engine, "n1", version), "Чужая");
    }
    assert_nothing_written(&fake);
    assert_eq!(fake.object("n1"), note("Чужая"));
    fake.stop();
}

/// The change lands after the note was read for the write: the Engine refuses
/// it by the snapshot taken before that read.
#[test]
fn a_note_changed_right_before_the_write_stays_as_it_is() {
    let (fake, engine, read) = opened(note("Моя"));
    fake.edit_after_get(note("Чужая"));
    let refused = save(&mut NoteEdits::default(), &engine, &read.version, "Правка");
    assert_changed(refused, "Чужая");
    assert_eq!(fake.requested("objects.upsert").len(), 1);
    fake.stop();

    let (fake, engine, read) = opened(note("Моя"));
    fake.edit_after_get(note("Чужая"));
    let refused = NoteEdits::default().delete(&engine, "n1", &read.version);
    assert_changed(refused, "Чужая");
    assert_eq!(fake.object("n1"), note("Чужая"));
    fake.stop();
}

#[test]
fn a_note_deleted_elsewhere_does_not_come_back() {
    let (fake, engine, read) = opened(note("Моя"));
    let mut deleted = note("Моя");
    deleted["deletedAt"] = json!(NOW);
    fake.insert(deleted.clone());
    let mut edits = NoteEdits::default();
    let refused = save(&mut edits, &engine, &read.version, "Правка").unwrap_err();
    assert!(matches!(refused, NoteRefusal::Deleted), "{refused:?}");
    edits.delete(&engine, "n1", &read.version).unwrap();
    assert_nothing_written(&fake);
    assert_eq!(fake.object("n1"), deleted);
    fake.stop();
}

/// The Engine stored the text and the answer was lost: the screen still names
/// the version it opened. That is no conflict with oneself, and it is one as
/// soon as somebody else has written.
#[test]
fn a_save_whose_answer_was_lost_is_not_a_conflict() {
    let (fake, engine, read) = opened(note("Моя"));
    let mut edits = NoteEdits::default();
    save(&mut edits, &engine, &read.version, "Раз").unwrap();
    save(&mut edits, &engine, &read.version, "Раз два").unwrap();
    // After a restart nothing is remembered, and the same words are enough.
    let again = save(&mut NoteEdits::default(), &engine, &read.version, "Раз два");
    assert_eq!(again.unwrap().text, "Раз два");
    fake.insert(note("Чужая"));
    assert_changed(
        save(&mut edits, &engine, &read.version, "Раз два три"),
        "Чужая",
    );
    fake.stop();
}

/// The version handed out is not the one of a text the person has not seen.
#[test]
fn a_note_changed_right_after_the_write_is_met_by_the_next_save() {
    let (fake, engine, read) = opened(note("Моя"));
    let mut edits = NoteEdits::default();
    fake.edit_after_write(note("Чужая"));
    let saved = save(&mut edits, &engine, &read.version, "Раз").unwrap();
    assert_eq!(saved.text, "Раз");
    assert_changed(
        save(&mut edits, &engine, &saved.version, "Раз два"),
        "Чужая",
    );
    assert_eq!(fake.object("n1"), note("Чужая"));
    fake.stop();
}

/// Words sent to one note make no claim on another that says the same.
#[test]
fn what_was_sent_to_one_note_is_not_taken_for_another() {
    let (fake, engine, read) = opened(note("Моя"));
    let mut other = note("Другая");
    other["id"] = json!("n2");
    fake.insert(other.clone());
    let notes = engine.notes_list().unwrap();
    let version = &notes.iter().find(|note| note.id == "n2").unwrap().version;
    let mut edits = NoteEdits::default();
    save(&mut edits, &engine, &read.version, "Раз").unwrap();
    other["contentJson"] = doc("Раз");
    other["propsJson"]["description"] = json!("Раз");
    fake.insert(other);
    let refused = edits.save(&engine, "n2", version, "Заметка", &doc("Правка"));
    assert_changed(refused, "Раз");
    fake.stop();
}

#[test]
fn a_text_without_its_document_is_not_replaced() {
    for body in [
        Value::Null,
        json!({"type": "unknown"}),
        json!({"type": "doc", "content": []}),
        json!("строка"),
    ] {
        let mut object = note("Важный текст");
        object["contentJson"] = body;
        let (fake, engine, read) = opened(object.clone());
        assert!(read.unreadable, "{object}");
        assert_eq!(read.words.text(), "важный текст");
        let refused = NoteEdits::default()
            .save(&engine, "n1", &read.version, "Имя", &doc(""))
            .unwrap_err();
        match refused {
            NoteRefusal::Failed(error) => assert_eq!(error.kind, ErrorKind::InvalidRequest),
            other => panic!("{other:?}"),
        }
        assert_eq!(fake.object("n1"), object);
        fake.stop();
    }
}

#[test]
fn an_empty_note_is_written_as_before() {
    for body in [
        Value::Null,
        json!({}),
        json!({"type": "doc", "content": []}),
    ] {
        let mut object = note("");
        object["contentJson"] = body;
        let (fake, engine, read) = opened(object);
        assert!(!read.unreadable);
        let saved = save(&mut NoteEdits::default(), &engine, &read.version, "Первое");
        assert_eq!(saved.unwrap().text, "Первое");
        fake.stop();
    }
}

/// The page opens on this read and saves by its version, so it has to be the
/// one the list and the save count by.
#[test]
fn one_note_reads_as_the_list_has_it() {
    let (fake, engine, listed) = opened(note("Моя"));
    let whole = engine.note_get("n1").unwrap().unwrap();
    assert_eq!(whole.doc, doc("Моя"));
    assert_eq!(Arc::from(whole), listed);
    assert_eq!(engine.note_get("n2").unwrap(), None);
    fake.insert(note("Чужая"));
    let read = engine.note_get("n1").unwrap().unwrap();
    assert_eq!(read.text, "Чужая");
    save(&mut NoteEdits::default(), &engine, &read.version, "Правка").unwrap();
    let mut gone = note("Удалённая");
    gone["deletedAt"] = json!(NOW);
    fake.insert(gone);
    assert_eq!(engine.note_get("n1").unwrap(), None);
    fake.stop();
    assert!(engine.note_get("n1").is_err());
}
