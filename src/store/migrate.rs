//! One pass over the objects Atlas wrote before it moved to the kernel's types.
//!
//! `com.mundus.atlas.project|journal` are read-only leftovers now, and a
//! `core.note` may still carry the old props bag with `entry_kind` and `voice`
//! in it. A pass rewrites them onto `core.project` 0.1.0 and `core.note` 0.2.0
//! with `kind` and `voice`.
//!
//! A legacy task is left where it is. The Engine compares the snapshot of an
//! object that is not yet `core.task` with its own task-merge state, and the two
//! never agree — so a write that asks for the new type is refused as
//! `object_conflict:stale_snapshot`, whatever the client sends (see `mapping`).
//! A new task is `core.task`; the old ones are read and written back under their
//! own id, and the pass that moves them waits for the Engine
//! (`local_commit.rs` against `object_write.rs`).
//!
//! Every object keeps its id and its snapshot guard, so links, journal ids and
//! concurrent edits survive: an object that changed while the pass read it is
//! skipped and retried on the next load.
//!
//! It runs from `Engine::load` — at start, and again after a reload that brought
//! something in. An object synced from a device whose Atlas is still old
//! therefore turns up in the shared lists on the next read, not at the next
//! restart. A second pass finds nothing to do.

use super::{journal, notes, ops, projects, types, Engine, EngineError, ErrorKind};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};

/// Whether the older `core.note` shape has been looked at. Notes are many, and
/// listing them all on every reload of the task list costs more than it buys:
/// the shape is rewritten once at start, read correctly in the meantime, and
/// rewritten on the first save of each note.
static NOTES_SEEN: AtomicBool = AtomicBool::new(false);

/// Every leftover shape, rewritten in place. Failing to convert one object must
/// not hide the task list, so the error is reported and the pass goes on.
pub(super) fn legacy(engine: &Engine) {
    let pass = (|| -> Result<(), EngineError> {
        // A project is an ordinary object: the props match on both sides of the
        // move, so the id and the version are the whole difference.
        for id in ids(engine, projects::LEGACY_PROJECT_TYPE)? {
            rewrite(
                engine,
                &id,
                types::PROJECT_TYPE,
                types::PROJECT_VERSION,
                |object| Some(object["propsJson"].clone()),
            )?;
        }
        // Journal entries written as an Atlas type are few and their type id is
        // gone from the Engine's registry: convert them on every pass, so one
        // that arrives from an older device does not wait for a restart.
        for id in ids(engine, journal::LEGACY_NOTE_TYPE)? {
            rewrite(
                engine,
                &id,
                types::NOTE_TYPE,
                types::NOTE_VERSION,
                note_props,
            )?;
        }
        // Notes in the older props bag (`kind` and the clip in it) are the many
        // ones: their type id is still current, so the read path understands
        // them, and this rewrite happens once per start.
        if !NOTES_SEEN.swap(true, Ordering::Relaxed) {
            for id in ids(engine, notes::NOTE_TYPE)? {
                rewrite(
                    engine,
                    &id,
                    types::NOTE_TYPE,
                    types::NOTE_VERSION,
                    note_props,
                )?;
            }
        }
        Ok(())
    })();
    if let Err(error) = pass {
        eprintln!("[storage] legacy types were not migrated: {error}");
    }
}

/// The ids under `type_id`, deleted objects included: a deleted object is still
/// somebody's history, and leaving it on an id nothing reads loses it.
fn ids(engine: &Engine, type_id: &str) -> Result<Vec<String>, EngineError> {
    let objects = engine.rpc(ops::OBJECTS_LIST, json!({"typeId": type_id}))?;
    let objects = objects
        .as_array()
        .ok_or_else(|| EngineError::local(ErrorKind::Malformed, "list not an array"))?;
    Ok(objects
        .iter()
        .filter_map(|object| Some(object["id"].as_str()?.to_owned()))
        .collect())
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
