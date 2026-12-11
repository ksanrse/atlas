use std::thread;

use gpui::Context;
use serde_json::{json, Value};

use super::Atlas;
use crate::appearance::{self, Mode, Response};

impl Atlas {
    /// The appearance the window opens with: what Engine stored, so the mode and
    /// the size chosen last time are the ones it starts on. The demo holds
    /// nothing, and an Engine that cannot answer leaves the defaults.
    pub(crate) fn start_appearance(demo: bool) -> Response {
        if demo {
            return Self::default_appearance();
        }
        appearance::load().unwrap_or_else(Self::default_appearance)
    }

    pub(crate) fn receive_appearance(&mut self, response: Response) {
        self.theme_sel = match response.settings.mode {
            Mode::Light => 0,
            Mode::Dark => 1,
            Mode::System => 2,
        };
        self.appearance = Some(response);
    }

    pub(crate) fn appearance_editable(&self) -> bool {
        self.appearance
            .as_ref()
            .is_some_and(|response| response.policy.editable)
    }

    pub(crate) fn apply_local_appearance(&mut self, patch: Value, cx: &mut Context<Self>) {
        if !self.appearance_editable() {
            return;
        }
        let before = self.appearance.clone();
        if let Some(mut value) = self
            .appearance
            .as_ref()
            .and_then(|r| serde_json::to_value(r).ok())
        {
            if let (Some(settings), Some(patch)) = (
                value.get_mut("settings").and_then(Value::as_object_mut),
                patch.as_object(),
            ) {
                for (key, item) in patch {
                    settings.insert(key.clone(), item.clone());
                }
            }
            if let Ok(response) = Response::parse(&value) {
                self.receive_appearance(response);
            }
        }
        // The screens send the whole settings object, so a patch that changes
        // nothing is not a write: Engine counts every accepted one in `revision`.
        if self.appearance != before {
            self.persist_appearance();
        }
        cx.notify();
    }

    /// Hands the change to Engine on a thread of its own: the reply is only the
    /// log's, since the screen already draws what was asked for.
    fn persist_appearance(&self) {
        if self.demo {
            return;
        }
        let Some(settings) = self
            .appearance
            .as_ref()
            .map(|response| response.settings.clone())
        else {
            return;
        };
        thread::spawn(move || {
            if let Err(error) = appearance::save(&settings) {
                eprintln!("[appearance] engine kept the old appearance: {error}");
            }
        });
    }

    pub(crate) fn default_appearance() -> Response {
        Response::parse(&json!({
            "settings": {
                "schema_version": 1,
                "mode": "dark",
                "light_theme": appearance::PALETTE,
                "dark_theme": appearance::PALETTE,
                "accent_source": "theme",
                "accent_color": null,
                "material": "default",
                "font_family": "Inter",
                "font_size": 13,
                "revision": 0
            },
            "policy": { "following": false, "editable": true },
            "capabilities": { "materials": ["default", "frosted", "mica"], "wallpaper_accent": false },
            "wallpaper_accent": null
        }))
        .expect("demo appearance matches the Engine schema")
    }
}
