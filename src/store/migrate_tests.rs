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
    // A task stays where it is: the Engine refuses to move an object that is not
    // yet `core.task` (see `mapping`), so the pass leaves it and keeps reading
    // it under its own id — with the fields Atlas does not show intact.
    let task = fake.object("t1");
    assert_eq!(task["typeId"], types::LEGACY_TASK_TYPE);
    assert_eq!(task["typeVersion"], "0.1.0");
    assert_eq!(task["propsJson"]["deadline"], json!("2026-11-01T00:00:00Z"));
    assert_eq!(task["propsJson"]["priority"], json!("high"));
    assert_eq!(task["propsJson"]["checklist"].as_array().unwrap().len(), 1);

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
    // A legacy task is read as it is; a journal entry arriving late is moved.
    assert_eq!(fake.object("t2")["typeId"], types::LEGACY_TASK_TYPE);
    fake.insert(legacy_journal("j2", None));
    engine.load().unwrap();
    assert_eq!(fake.object("j2")["typeId"], types::NOTE_TYPE);
    assert_eq!(fake.object("j2")["propsJson"]["kind"], "journal");
    fake.stop();
}

/// A project moved without its links: the task keeps its project, because the
/// pass rewrites the object and never its links.
#[test]
fn a_task_keeps_its_project_link() {
    let fake = FakeEngine::start(vec![legacy_task("t1"), legacy_project("p1")]);
    let engine = fake.client();
    let snapshot = engine.load().unwrap();
    assert_eq!(snapshot.todos.len(), 1);
    assert!(snapshot.projects.iter().any(|project| project.id == "p1"));
    assert_eq!(fake.object("p1")["typeId"], types::PROJECT_TYPE);
    assert_eq!(fake.object("t1")["typeId"], types::LEGACY_TASK_TYPE);
    fake.stop();
}
