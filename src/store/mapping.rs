use super::types;
use crate::model::{Status, Todo};
use serde_json::{json, Value};

/// `core.task` (see `types`): the kernel's task, which every Mundus
/// application reads. Atlas-only fields live in extensions; the project is an
/// Engine `project` link (see `projects`), never a prop. Fields Atlas does not
/// show (deadline, reminders, priority, checklist, recurrence, evening period)
/// stay on the object untouched.
pub const TASK_TYPE: &str = types::TASK_TYPE;
pub const TASK_VERSION: &str = types::TASK_VERSION;
/// Tasks written by an Atlas that still declared its own type. They keep that
/// id, and `write` keeps it too: the Engine compares the snapshot of an object
/// that is not yet `core.task` with its own task-merge state
/// (`local_commit.rs` against `object_write.rs`), and the two never agree, so a
/// write that asks for the new type is refused as `stale_snapshot` whatever the
/// client sends. Reading both ids works and a new task is `core.task`; moving
/// the old ones waits for the Engine.
pub const LEGACY_TASK_TYPE: &str = types::LEGACY_TASK_TYPE;
/// Both ids `read` accepts; `load` lists each of them.
pub const TASK_TYPES: [&str; 2] = [TASK_TYPE, LEGACY_TASK_TYPE];

pub fn is_task(object: &Value) -> bool {
    TASK_TYPES.iter().any(|id| object["typeId"] == *id)
}

/// The `typeVersion` a write stores: the one belonging to the object's own
/// `typeId`, so a legacy task never borrows a `core.task` version.
fn version_for(object: &Value) -> &'static str {
    if object["typeId"] == LEGACY_TASK_TYPE {
        types::LEGACY_TASK_VERSION
    } else {
        TASK_VERSION
    }
}
/// Fields the write path never copies into `extensions`: they live in
/// canonical props, links, or the object row itself.
const NOT_EXTENSION: [&str; 12] = [
    "id",
    "project_id",
    "title",
    "notes",
    "created_at",
    "status",
    "is_today",
    "is_someday",
    "is_trashed",
    "is_completed",
    "completed_at",
    "scheduled_date",
];

mod write;
pub use write::write;
// Only the fixture and mapping tests pin a clock; app code always uses `write`.
#[cfg(test)]
pub use write::write_at;

pub fn read(object: &Value) -> Result<Todo, String> {
    if !is_task(object) || !object["id"].is_string() {
        return Err("Engine вернул некорректную задачу".into());
    }
    let props = &object["propsJson"];
    let mut fields = props["extensions"].as_object().cloned().unwrap_or_default();
    fields.insert("id".into(), object["id"].clone());
    fields.insert(
        "title".into(),
        json!(object["title"].as_str().unwrap_or_default()),
    );
    let notes = fields
        .get("description")
        .filter(|v| v.is_string())
        .cloned()
        .unwrap_or_else(|| json!(plain_text(&object["contentJson"])));
    fields.insert("notes".into(), notes);
    fields.insert("created_at".into(), object["createdAt"].clone());
    fields.insert("is_trashed".into(), json!(object["deletedAt"].is_string()));

    let state = props["state"]["kind"].as_str().unwrap_or("open");
    let planning = props["planning"]["kind"].as_str().unwrap_or("inbox");
    let legacy_deferred = fields.get("status") == Some(&json!("deferred"));
    // Atlas has two states. Legacy states other clients wrote still open:
    // `canceled` reads as done (closed, but no completion stamp, so it stays
    // out of statistics), `inProgress` as not done. `write` keeps them stored
    // until the user toggles the task.
    let closed = matches!(state, "done" | "canceled");
    let status = match state {
        _ if closed => Status::Done,
        _ if planning == "inbox" => Status::Inbox,
        _ => Status::Todo,
    };
    fields.insert("status".into(), json!(status));
    fields.insert("is_completed".into(), json!(closed));
    fields.insert("is_today".into(), json!(planning == "today"));
    fields.insert(
        "is_someday".into(),
        json!(planning == "someday" || legacy_deferred),
    );
    fields.insert(
        "completed_at".into(),
        if state == "done" {
            props["state"]["at"].clone()
        } else {
            Value::Null
        },
    );
    let scheduled = if planning == "date" {
        props["planning"]["date"].clone()
    } else {
        fields.get("scheduled_date").cloned().unwrap_or(Value::Null)
    };
    fields.insert("scheduled_date".into(), scheduled);
    // The project comes from the task's `project` link, not from props.
    fields.insert("project_id".into(), Value::Null);
    serde_json::from_value(Value::Object(fields)).map_err(|e| e.to_string())
}

fn plain_text(value: &Value) -> Option<String> {
    fn visit(value: &Value, text: &mut String) {
        if let Some(s) = value["text"].as_str() {
            text.push_str(s);
        }
        if let Some(children) = value["content"].as_array() {
            for child in children {
                visit(child, text);
            }
            if matches!(
                value["type"].as_str(),
                Some("paragraph" | "heading" | "blockquote" | "listItem")
            ) {
                text.push('\n');
            }
        }
    }
    let mut text = String::new();
    visit(value, &mut text);
    (!text.trim().is_empty()).then(|| text.trim().to_owned())
}
