//! One pass over the objects Atlas wrote before it moved to the kernel's types.
//!
//! `com.mundus.atlas.task|project|journal` are read-only leftovers now, and a
//! `core.note` may still carry the old props bag with `entry_kind` and `voice`
//! in it. A pass rewrites them onto `core.task` 0.2.0, `core.project` 0.1.0 and
//! `core.note` 0.2.0 with `kind` and `voice`.
//!
//! The move is an ordinary `objects.upsert` of the same id, guarded by the
//! snapshot the Engine returned for the read: no delete, no new id, so links,
//! journal ids and anything else that names the object keep working. The Engine
//! carries an object's own links over when it starts a task history for the
//! switched type (`task_merge/local_commit.rs`).
//!
//! Every object keeps its snapshot guard, so concurrent edits survive: an object
//! that changed while the pass read it is skipped and retried on the next load.
//!
//! It runs from `Engine::load` — at start, and again after a reload that brought
//! something in. An object synced from a device whose Atlas is still old
//! therefore turns up in the shared lists on the next read, not at the next
//! restart. A second pass finds nothing to do.

use super::{journal, mapping, notes, ops, projects, types, Engine, EngineError, ErrorKind};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;

/// Every leftover shape, rewritten in place. Failing to convert one object must
/// not hide the task list, and one family failing must not hold up the others:
/// each pass reports its error and the next one starts.
pub(super) fn legacy(engine: &Engine) {
    report("tasks", move_tasks(engine));
    report("projects", move_projects(engine));
    report("journal", move_journals(engine));
    // Notes in the older props bag (`kind` and the clip in it) are the many
    // ones: their type id is still current, so the read path understands them,
    // and this rewrite happens once per client at start (the flag lives on the
    // Engine, so two clients in one process do not share it).
    if !engine.notes_seen.swap(true, Ordering::Relaxed) {
        report("notes", move_notes(engine));
    }
}

fn report(family: &str, pass: Result<(), EngineError>) {
    if let Err(error) = pass {
        eprintln!("[storage] legacy {family} were not migrated: {error}");
    }
}

/// A task written as `com.mundus.atlas.task`: the props are the ones
/// `core.task` declares, so the object moves onto the kernel's type with its id,
/// its content and its props untouched. The Engine starts a task history for the
/// switched object and carries its links over, so a project stays attached.
///
/// Every pass, not once per start: a task can arrive from a device whose Atlas
/// is still old, and the list Atlas reads already asks for the old id.
fn move_tasks(engine: &Engine) -> Result<(), EngineError> {
    for id in ids(engine, mapping::LEGACY_TASK_TYPE)? {
        rewrite(
            engine,
            &id,
            types::TASK_TYPE,
            types::TASK_VERSION,
            |object| Some(object["propsJson"].clone()),
        )?;
    }
    Ok(())
}

/// A project is an ordinary object: the props match on both sides of the move,
/// so the id and the version are the whole difference.
fn move_projects(engine: &Engine) -> Result<(), EngineError> {
    for id in ids(engine, projects::LEGACY_PROJECT_TYPE)? {
        rewrite(
            engine,
            &id,
            types::PROJECT_TYPE,
            types::PROJECT_VERSION,
            |object| Some(object["propsJson"].clone()),
        )?;
    }
    Ok(())
}

/// Journal entries written as an Atlas type are few and their type id is gone
/// from the Engine's registry: convert them on every pass, so one that arrives
/// from an older device does not wait for a restart.
fn move_journals(engine: &Engine) -> Result<(), EngineError> {
    for id in ids(engine, journal::LEGACY_NOTE_TYPE)? {
        rewrite(
            engine,
            &id,
            types::NOTE_TYPE,
            types::NOTE_VERSION,
            note_props,
        )?;
    }
    Ok(())
}

/// Notes still carrying the `core.note` 0.1.0 props bag. Their id is current,
/// so only the props move. The list says which notes those are: reading every
/// current note one by one held the task list back for minutes on a big library.
fn move_notes(engine: &Engine) -> Result<(), EngineError> {
    let old = |object: &Value| {
        object["typeId"] != types::NOTE_TYPE || object["typeVersion"] != types::NOTE_VERSION
    };
    for id in ids_where(engine, notes::NOTE_TYPE, old)? {
        rewrite(
            engine,
            &id,
            types::NOTE_TYPE,
            types::NOTE_VERSION,
            note_props,
        )?;
    }
    Ok(())
}

/// The ids under `type_id`, deleted objects included: a deleted object is still
/// somebody's history, and leaving it on an id nothing reads loses it.
fn ids(engine: &Engine, type_id: &str) -> Result<Vec<String>, EngineError> {
    ids_where(engine, type_id, |_| true)
}

/// The ids of the listed objects `wanted` picks by their summaries: the documents
/// of a whole library are not read to look at its versions.
fn ids_where(
    engine: &Engine,
    type_id: &str,
    wanted: impl Fn(&Value) -> bool,
) -> Result<Vec<String>, EngineError> {
    let mut ids = Vec::new();
    let params = json!({"typeId": type_id, "summaries": true});
    engine.list_where(params, |object| {
        if let Some(id) = object["id"].as_str().filter(|_| wanted(&object)) {
            ids.push(id.to_owned());
        }
        Ok(())
    })?;
    Ok(ids)
}

/// Writes one object under `type_id`/`version`, with the props `props` derives
/// from the object as it is now. Nothing happens when the object is already
/// there or was deleted while the pass ran.
fn rewrite(
    engine: &Engine,
    id: &str,
    type_id: &str,
    version: &str,
    props: impl Fn(&Value) -> Option<Value>,
) -> Result<(), EngineError> {
    let expected = engine.rpc(ops::OBJECTS_SNAPSHOT, json!({"id": id}))?;
    let mut object = engine.rpc(ops::OBJECTS_GET, json!({"id": id}))?;
    if object.is_null() || (object["typeId"] == type_id && object["typeVersion"] == version) {
        return Ok(());
    }
    let Some(props) = props(&object) else {
        return Ok(());
    };
    object["typeId"] = json!(type_id);
    object["typeVersion"] = json!(version);
    object["propsJson"] = props;
    let result = engine.rpc(
        ops::OBJECTS_UPSERT,
        json!({"object": object, "expectedSnapshot": expected}),
    )?;
    if result == true {
        Ok(())
    } else {
        Err(EngineError::local(
            ErrorKind::Transport,
            "objects.upsert returned non-true data",
        ))
    }
}

/// The `core.note` 0.2.0 props for a note in the older shape, or `None` when the
/// note already has them.
fn note_props(object: &Value) -> Option<Value> {
    let props = object["propsJson"].as_object()?;
    let extensions = props.get("extensions")?;
    let kind = match props.get("kind").and_then(Value::as_str) {
        Some(kind) => kind.to_owned(),
        None => match extensions.get("entry_kind").and_then(Value::as_str) {
            Some("journal") => "journal".to_owned(),
            _ => "note".to_owned(),
        },
    };
    let voice = props
        .get("voice")
        .filter(|voice| !voice.is_null())
        .or_else(|| extensions.get("voice").filter(|voice| !voice.is_null()));
    let description = props.get("description").cloned().unwrap_or(Value::Null);
    Some(json!({
        "description": description,
        "kind": kind,
        "voice": voice.cloned().unwrap_or(Value::Null)
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn object(type_id: &str, props: Value) -> Value {
        json!({"id":"x","typeId":type_id,"typeVersion":"0.1.0","title":"t",
            "createdAt":"2026-10-24T09:00:00.000Z","updatedAt":"2026-10-24T09:00:00.000Z",
            "deletedAt":null,"contentJson":{"type":"doc","content":[]},"propsJson":props})
    }

    #[test]
    fn a_journal_note_takes_its_kind_and_its_clip() {
        let clip = json!({"durationMs":1200,"peaks":[0.1],"data":"AAAA"});
        let old = object(
            types::LEGACY_JOURNAL_TYPE,
            json!({"description":"Запись","extensions":{"entry_kind":"journal","voice":clip}}),
        );
        let props = note_props(&old).unwrap();
        assert_eq!(props["kind"], "journal");
        assert_eq!(props["voice"], clip);
        assert_eq!(props["description"], "Запись");
        assert!(props.get("extensions").is_none(), "{props}");
        assert_eq!(props.as_object().unwrap().len(), 3);
    }

    #[test]
    fn a_plain_note_becomes_a_note_and_leaves_no_bag() {
        let old = object("core.note", json!({"description":"Мысль","extensions":{}}));
        let props = note_props(&old).unwrap();
        assert_eq!(props["kind"], "note");
        assert_eq!(props["voice"], Value::Null);
        assert!(props.get("extensions").is_none());
    }

    #[test]
    fn a_migrated_note_is_left_alone() {
        let current = object("core.note", json!({"description":"Мысль","kind":"note"}));
        assert!(note_props(&current).is_none(), "nothing to rewrite");
    }

    /// A note that already says `journal` keeps its clip: the bag goes, the clip
    /// is not the migration's to drop.
    #[test]
    fn a_note_that_already_says_journal_keeps_its_clip() {
        let clip = json!({"durationMs":900,"peaks":[],"data":"BBBB"});
        let old = object(
            "core.note",
            json!({"description":"Запись","kind":"journal","voice":clip,"extensions":{}}),
        );
        let props = note_props(&old).unwrap();
        assert_eq!(props["kind"], "journal");
        assert_eq!(props["voice"], clip);
    }
}
