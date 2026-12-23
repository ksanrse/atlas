//! The trainings screen's read: one listing of `core.workout` objects on its
//! own thread, so a slow Engine never holds the window up. Answers
//! `trainings.load` on the `trainings` event. Read-only — the Hevy connector
//! writes these objects, Atlas never does.

use nsh_platform_gpui::ComponentContext;
use serde_json::json;
use std::thread;

use crate::store::Engine;

/// Answers `trainings.load` on the `trainings` event. A demo run has no
/// workouts: the Hevy connector writes them into a real Engine, and the demo
/// store holds none.
pub(super) fn load(context: ComponentContext, demo: bool) {
    thread::spawn(move || {
        let workouts = if demo {
            Vec::new()
        } else {
            match Engine::default().workouts_list() {
                Ok(list) => {
                    super::emit_storage(&context, "trainings", None);
                    list
                }
                Err(error) => {
                    eprintln!("[atlas-trainings] list failed: {error}");
                    super::emit_storage(&context, "trainings", Some(&error));
                    Vec::new()
                }
            }
        };
        context.emit("trainings", json!(workouts));
    });
}
