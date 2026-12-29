//! An edit or a delete of a journal entry between the screen and the bridge: the
//! entry's `version` goes out with the list and comes back with the editor or
//! the menu that was opened on it. A stored edit sends the new one out.

use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use crate::store::JournalEntry;

pub(super) struct JournalUpdate {
    pub(super) id: String,
    pub(super) version: String,
    pub(super) text: String,
}

impl JournalUpdate {
    /// Without a version the write is a conflict, never a guess.
    pub(super) fn parse(args: &Value) -> Option<Self> {
        Some(Self {
            id: field(args, "id")?,
            version: field(args, "version").unwrap_or_default(),
            text: field(args, "text")?,
        })
    }
}

pub(super) struct JournalDelete {
    pub(super) id: String,
    pub(super) version: String,
}

impl JournalDelete {
    /// A take that was never stored has no version and needs none.
    pub(super) fn parse(args: &Value) -> Option<Self> {
        Some(Self {
            id: field(args, "id")?,
            version: field(args, "version").unwrap_or_default(),
        })
    }
}

fn field(args: &Value, name: &str) -> Option<String> {
    args.get(name).and_then(Value::as_str).map(str::to_owned)
}

pub(super) fn emit_updated(context: &ComponentContext, entry: &JournalEntry, text: &str) {
    context.emit(
        "journalUpdated",
        json!({ "id": entry.id, "version": entry.version, "text": text }),
    );
}

/// The entry is not what the editor opened: nothing was written. The screen
/// keeps the message for as long as that editor is open; when the entry is gone
/// the text has moved to the composer, and there is no editor to keep it for.
pub(super) fn emit_edit_conflict(context: &ComponentContext, edit: &JournalUpdate, kept: bool) {
    if kept {
        let message = "Запись изменили в другом месте, ваша правка не сохранена. Скопируйте её текст и нажмите «Отмена», чтобы увидеть новую версию.";
        context.emit(
            "journalConflict",
            json!({ "id": edit.id, "version": edit.version, "message": message }),
        );
    } else {
        emit_message(
            context,
            "Запись удалили в другом месте. Ваш текст перенесён в поле новой записи.",
        );
    }
}

/// The entry is not what its menu was opened on: nothing was deleted.
pub(super) fn emit_delete_conflict(context: &ComponentContext) {
    emit_message(
        context,
        "Запись изменили в другом месте, она не удалена. Прочитайте новую версию и, если она не нужна, удалите ещё раз.",
    );
}

fn emit_message(context: &ComponentContext, message: &str) {
    context.emit("storage", json!({ "scope": "journal", "message": message }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_version_goes_to_the_screen_and_comes_back() {
        let mut entry = JournalEntry::demo("j1", "Моя", "2026-10-24T09:00:00.000Z");
        entry.version = "00ab".into();
        let mut args = crate::nsh_bridge::journal_entry_json(&entry);
        args["text"] = json!("Моя правка");
        let update = JournalUpdate::parse(&args).unwrap();
        assert_eq!(
            (&*update.id, &*update.version, &*update.text),
            ("j1", "00ab", "Моя правка")
        );
        let delete = JournalDelete::parse(&args).unwrap();
        assert_eq!((&*delete.id, &*delete.version), ("j1", "00ab"));
    }

    #[test]
    fn a_write_without_a_version_names_none() {
        let update = JournalUpdate::parse(&json!({"id": "j1", "text": "Правка"})).unwrap();
        assert_eq!(update.version, "");
        let delete = JournalDelete::parse(&json!({"id": "j1"})).unwrap();
        assert_eq!(delete.version, "");
    }
}
