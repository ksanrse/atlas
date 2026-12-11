//! The home screen's activity heatmap: one read of the notes and tasks the
//! account holds, on its own thread so a slow Engine never holds the window up.
use nsh_platform_gpui::ComponentContext;
use serde_json::json;
use std::thread;

use crate::store::{activity_days, ActivityDay, Engine};

/// Answers `home.load` on the `home` event. A demo run counts the seed instead:
/// nothing is stored and no Engine is asked.
pub(super) fn load(context: ComponentContext, demo: bool) {
    thread::spawn(move || {
        let activity = if demo {
            seed_activity()
        } else {
            match Engine::default().activity_days() {
                Ok(days) => {
                    super::emit_storage(&context, "home", None);
                    days
                }
                Err(error) => {
                    eprintln!("[atlas-home] activity failed: {error}");
                    super::emit_storage(&context, "home", Some(&error));
                    Vec::new()
                }
            }
        };
        context.emit("home", json!(activity));
    });
}

/// The demo's own heatmap: the journal entries and the tasks the seed holds. A
/// task seed keeps only the day it was created, which is all a task contributes.
fn seed_activity() -> Vec<ActivityDay> {
    let journal = crate::model::seed_journal();
    let todos = crate::model::seed_todos();
    activity_days(
        journal
            .iter()
            .map(|entry| (entry.created_at.clone(), entry.updated_at.clone()))
            .chain(
                todos
                    .iter()
                    .map(|todo| (todo.created_at.clone(), String::new())),
            ),
    )
}
