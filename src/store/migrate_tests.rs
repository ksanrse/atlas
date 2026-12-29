//! The pass over what Atlas wrote before it moved to the kernel's types.
//!
//! The stand-in Engine answers `objects.*` and `links.list` with the snapshots a
//! write has to expect, so these tests see the same guarded writes the real one
//! enforces.

use super::journal_tests::FakeEngine;
use super::{mapping, projects, types};
use crate::model::{new_todo, Project};
use serde_json::{json, Value};

const NOW: &str = "2026-10-24T09:00:00.000Z";

/// A task as the older Atlas stored it: the props are the ones `core.task`
/// declares, with a deadline and a priority Atlas would not show, and only the
/// id and the version differ.
fn legacy_task(id: &str) -> Value {
    let mut todo = new_todo(id, "Старая задача");
    todo.created_at = NOW.into();
    let mut object = mapping::write_at(Value::Null, None, &todo, NOW).unwrap();
    object["typeId"] = json!(types::LEGACY_TASK_TYPE);
    object["typeVersion"] = json!("0.1.0");
    object["propsJson"]["deadline"] = json!("2026-11-01T00:00:00Z");
    object["propsJson"]["priority"] = json!("high");
    object["propsJson"]["checklist"] = json!([{"id":"c1","title":"шаг","done":false}]);
    object
}

fn legacy_project(id: &str) -> Value {
    let project = Project {
        id: id.into(),
        title: "Старый проект".into(),
        status: 1,
        sort_order: 3,
    };
    projects::project_object(Value::Null, &project, NOW)
}

fn legacy_journal(id: &str, voice: Option<Value>) -> Value {
    let mut extensions = serde_json::Map::new();
    extensions.insert("entry_kind".into(), json!("journal"));
    if let Some(voice) = voice {
        extensions.insert("voice".into(), voice);
    }
    json!({"id":id,"typeId":types::LEGACY_JOURNAL_TYPE,"typeVersion":"0.1.0",
        "title":"Запись","createdAt":NOW,"updatedAt":NOW,
        "contentJson":{"type":"doc","content":[{"type":"paragraph",
            "content":[{"type":"text","text":"Запись"}]}]},
        "propsJson":{"description":"Запись","extensions":Value::Object(extensions)},
        "deletedAt":null})
}

/// A note in the shape `core.note` 0.1.0 had: the props bag, no `kind`.
fn old_note(id: &str) -> Value {
    json!({"id":id,"typeId":types::NOTE_TYPE,"typeVersion":"0.1.0","title":"Мысль",
        "createdAt":NOW,"updatedAt":NOW,
        "contentJson":{"type":"doc","content":[{"type":"paragraph",
            "content":[{"type":"text","text":"Мысль"}]}]},
        "propsJson":{"description":"Мысль","extensions":{}},"deletedAt":null})
}

#[test]
fn legacy_objects_move_onto_the_core_types_once() {
    let clip = json!({"durationMs":1200,"peaks":[0.2],"data":"AAAA"});
    let fake = FakeEngine::start(vec![
        legacy_task("t1"),
        legacy_project("p1"),
        legacy_journal("j1", Some(clip.clone())),
        old_note("n1"),
    ]);
    let engine = fake.client();

    // Loading is what runs the pass, so this one load both migrates and reads.
    let snapshot = engine.load().unwrap();
    assert!(
        snapshot.todos.iter().any(|todo| todo.id == "t1"),
        "the old task is still in the list"
    );
    // A task moves onto the kernel's type under its own id: the fields Atlas does
    // not show and the props bag come with it, unchanged.
    let task = fake.object("t1");
    assert_eq!(task["typeId"], types::TASK_TYPE);
    assert_eq!(task["typeVersion"], types::TASK_VERSION);
    assert_eq!(task["createdAt"], NOW);
    assert_eq!(task["propsJson"]["deadline"], json!("2026-11-01T00:00:00Z"));
    assert_eq!(task["propsJson"]["priority"], json!("high"));
    assert_eq!(task["propsJson"]["checklist"].as_array().unwrap().len(), 1);
    assert!(task["propsJson"]["extensions"].is_object(), "{task}");
    // Nothing is left under the old id: a second read lists nothing to move.
    let leftover = engine
        .rpc(
            super::ops::OBJECTS_LIST,
            json!({"typeId": types::LEGACY_TASK_TYPE}),
        )
        .unwrap();
    assert_eq!(leftover, json!([]));

    assert!(snapshot.projects.iter().any(|project| project.id == "p1"));
    assert_eq!(fake.object("p1")["typeId"], types::PROJECT_TYPE);
    assert_eq!(fake.object("p1")["propsJson"]["extensions"]["sortOrder"], 3);

    let entry = engine
        .journal_list()
        .unwrap()
        .into_iter()
        .find(|entry| entry.id == "j1")
        .expect("the old journal entry opens");
    assert_eq!(entry.voice, Some(clip.clone()));
    let journal = fake.object("j1");
    assert_eq!(journal["typeId"], types::NOTE_TYPE);
    assert_eq!(journal["typeVersion"], types::NOTE_VERSION);
    assert_eq!(journal["propsJson"]["kind"], "journal");
    assert_eq!(journal["propsJson"]["voice"], clip);
    assert!(
        journal["propsJson"].get("extensions").is_none(),
        "the bag goes: {journal}"
    );

    // A plain note says `note`, so the two screens split on `kind` alone.
    assert_eq!(fake.object("n1")["propsJson"]["kind"], "note");
    assert!(engine
        .notes_list()
        .unwrap()
        .iter()
        .any(|note| note.id == "n1"));
    assert!(!engine
        .journal_list()
        .unwrap()
        .iter()
        .any(|entry| entry.id == "n1"));

    // Nothing left to rewrite: a second load writes nothing at all.
    let before = fake.object("t1");
    engine.load().unwrap();
    assert_eq!(fake.object("t1"), before, "the pass repeats a write");
    fake.stop();
}

/// An object that arrives from a device whose Atlas is still old is converted on
/// the next read, not at the next restart.
#[test]
fn an_object_that_arrives_later_moves_on_the_next_load() {
    let fake = FakeEngine::start(vec![]);
    let engine = fake.client();
    engine.load().unwrap();
    fake.insert(legacy_task("t2"));
    let snapshot = engine.load().unwrap();
    assert!(snapshot.todos.iter().any(|todo| todo.id == "t2"));
    // A task from a device whose Atlas is still old moves on the next read, like
    // the journal entry below it.
    assert_eq!(fake.object("t2")["typeId"], types::TASK_TYPE);
    assert_eq!(fake.object("t2")["propsJson"]["priority"], json!("high"));
    fake.insert(legacy_journal("j2", None));
    engine.load().unwrap();
    assert_eq!(fake.object("j2")["typeId"], types::NOTE_TYPE);
    assert_eq!(fake.object("j2")["propsJson"]["kind"], "journal");
    fake.stop();
}

/// The pass rewrites the object, never its links: a task keeps the project it is
/// filed under after the switch.
#[test]
fn a_task_keeps_its_project_link() {
    let fake = FakeEngine::start(vec![legacy_task("t1"), legacy_project("p1")]);
    fake.add_link(json!({"id":"l1","linkType":"project",
        "sourceObjectId":"t1","targetObjectId":"p1"}));
    let engine = fake.client();
    let snapshot = engine.load().unwrap();
    assert_eq!(snapshot.todos.len(), 1);
    assert!(snapshot.projects.iter().any(|project| project.id == "p1"));
    assert_eq!(fake.object("p1")["typeId"], types::PROJECT_TYPE);
    assert_eq!(fake.object("t1")["typeId"], types::TASK_TYPE);
    assert_eq!(snapshot.todos[0].project_id.as_deref(), Some("p1"));
    fake.stop();
}

/// A note as `core.note` 0.2.0 stores it: nothing for the pass to do.
fn current_note(id: &str) -> Value {
    let mut note = old_note(id);
    note["typeVersion"] = json!(types::NOTE_VERSION);
    note["propsJson"] = json!({"description":"Мысль","kind":"note","voice":null});
    note
}

/// The list already says which version a note has: a library of current notes
/// costs the start no request per note.
#[test]
fn current_notes_are_not_read_one_by_one() {
    let fake = FakeEngine::start((0..20).map(|n| current_note(&format!("n{n}"))).collect());
    fake.client().load().unwrap();
    assert!(fake.requested("objects.snapshot").is_empty());
    assert!(fake.requested("objects.get").is_empty());
    assert!(fake.requested("objects.upsert").is_empty());
    fake.stop();
}

/// The pass looks at versions, so it asks for no documents: they are most of
/// what a library weighs.
#[test]
fn the_pass_asks_for_no_documents() {
    let fake = super::note_fake::FakeEngine::start(vec![current_note("n1")]);
    super::migrate::legacy(&fake.client());
    let asked = fake.asked();
    assert!(asked.iter().any(|one| one["typeId"] == types::NOTE_TYPE));
    assert!(
        asked.iter().all(|one| one["summaries"] == true),
        "{asked:?}"
    );
}

/// Among current notes only the old ones are read and rewritten, a deleted one
/// included, and their text stays.
#[test]
fn only_old_notes_of_a_mixed_library_move() {
    let mut deleted = old_note("deleted");
    deleted["deletedAt"] = json!(NOW);
    let fake = FakeEngine::start(vec![
        current_note("n1"),
        old_note("old"),
        current_note("n2"),
        deleted,
    ]);
    fake.client().load().unwrap();
    for operation in ["objects.snapshot", "objects.get"] {
        let mut read = fake.requested(operation);
        read.sort();
        assert_eq!(read, ["deleted", "old"], "{operation}");
    }
    for id in ["old", "deleted"] {
        let note = fake.object(id);
        assert_eq!(note["typeVersion"], types::NOTE_VERSION);
        assert_eq!(note["propsJson"]["kind"], "note");
        assert_eq!(note["propsJson"]["description"], "Мысль");
        assert_eq!(note["contentJson"], old_note(id)["contentJson"]);
    }
    assert_eq!(fake.object("deleted")["deletedAt"], NOW);
    assert_eq!(fake.object("n1"), current_note("n1"));
    fake.stop();
}

/// A listed note that does not say its version is looked at, not passed over.
#[test]
fn a_note_without_a_version_is_still_moved() {
    let mut note = old_note("n1");
    note.as_object_mut().unwrap().remove("typeVersion");
    let fake = FakeEngine::start(vec![note]);
    fake.client().load().unwrap();
    let moved = fake.object("n1");
    assert_eq!(moved["typeVersion"], types::NOTE_VERSION);
    assert_eq!(moved["propsJson"]["description"], "Мысль");
    assert_eq!(moved["contentJson"], old_note("n1")["contentJson"]);
    fake.stop();
}

/// Someone edits the note between the pass's read and its write: the edit stays,
/// and the next start moves the note with it.
#[test]
fn a_note_edited_during_the_pass_is_not_overwritten() {
    let mut edited = old_note("n1");
    edited["title"] = json!("Правка");
    edited["propsJson"]["description"] = json!("Правка");
    let fake = FakeEngine::start(vec![old_note("n1")]);
    fake.edit_after_get(edited.clone());
    fake.client().load().unwrap();
    assert_eq!(fake.requested("objects.upsert").len(), 1);
    assert_eq!(fake.object("n1"), edited);

    fake.client().load().unwrap();
    let moved = fake.object("n1");
    assert_eq!(moved["typeVersion"], types::NOTE_VERSION);
    assert_eq!(moved["propsJson"]["description"], "Правка");
    fake.stop();
}
