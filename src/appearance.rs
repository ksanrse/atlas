//! Consumer of Engine's per-app appearance settings. All state lives in the
//! Engine data dir — the app holds no local appearance file; `get`/`set` are
//! scoped to the legacy `atlas-gpui` app id for Engine settings compatibility.
use serde::{Deserialize, Serialize};
use serde_json::json;
use serde_json::Value;
use std::time::Duration;

use crate::store::Engine;

pub const APP_ID: &str = "atlas-gpui";

/// The palette Atlas paints with. The app ships one, and it is not in Engine's
/// theme table: the theme ids travel through the contract, while a scoped read
/// falls back to the global settings' ids, which would repaint the app in
/// colours it does not have.
pub const PALETTE: &str = "cobalt-foundry";

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Mode {
    System,
    Light,
    Dark,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AccentSource {
    Theme,
    Custom,
    Wallpaper,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Material {
    Default,
    Frosted,
    Opaque,
    Acrylic,
    Mica,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Settings {
    pub schema_version: u32,
    pub mode: Mode,
    pub light_theme: String,
    pub dark_theme: String,
    pub accent_source: AccentSource,
    #[serde(default)]
    pub accent_color: Option<String>,
    /// Only meaningful on the global (Manager) settings shape; scoped replies
    /// omit it and the field stays `false`.
    #[serde(default)]
    pub follow_apps: bool,
    pub material: Material,
    pub font_family: String,
    #[serde(default = "default_font_size")]
    pub font_size: f32,
    pub revision: u64,
}

/// Engine's write policy for this app. `following` mirrors the global
/// `follow_apps` toggle: while it is on, `editable` is false and every scoped
/// write is rejected (the app's saved style is left untouched until follow
/// turns back off).
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Policy {
    #[serde(default)]
    pub following: bool,
    #[serde(default = "default_editable")]
    pub editable: bool,
    #[serde(default)]
    pub can_set_follow_apps: bool,
}

fn default_editable() -> bool {
    true
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Response {
    pub settings: Settings,
    #[serde(default)]
    pub policy: Policy,
    pub capabilities: Capabilities,
    #[serde(default)]
    pub wallpaper_accent: Option<String>,
    #[serde(default)]
    pub wallpaper_error: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Capabilities {
    pub materials: Vec<Material>,
    pub wallpaper_accent: bool,
}

fn default_font_size() -> f32 {
    13.0
}

fn hex_color(value: &str) -> Option<u32> {
    let bytes = value.as_bytes();
    (bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(u8::is_ascii_hexdigit))
        .then(|| u32::from_str_radix(&value[1..], 16).ok())
        .flatten()
}

impl Settings {
    /// What Engine is asked to store: the fields the settings screen changes.
    /// The theme ids stay out — Atlas's palette is not in Engine's table, and a
    /// patch naming it is refused whole.
    pub fn patch(&self) -> Value {
        json!({
            "mode": self.mode,
            "accent_source": self.accent_source,
            "accent_color": self.accent_color,
            "material": self.material,
            "font_family": self.font_family,
            "font_size": self.font_size,
        })
    }
}

impl Response {
    pub fn parse(value: &serde_json::Value) -> Result<Self, String> {
        let response: Self = serde_json::from_value(value.clone()).map_err(|e| e.to_string())?;
        let s = &response.settings;
        if s.schema_version != 1
            || !s.font_size.is_finite()
            || !(11.0..=18.0).contains(&s.font_size)
            || s.font_family.trim().is_empty()
        {
            return Err("unsupported appearance settings".into());
        }
        for id in [&s.light_theme, &s.dark_theme] {
            if !crate::palettes::THEMES.iter().any(|def| def.key == id) {
                return Err(format!("unknown appearance theme: {id}"));
            }
        }
        if s.accent_color
            .as_deref()
            .is_some_and(|v| hex_color(v).is_none())
            || response
                .wallpaper_accent
                .as_deref()
                .is_some_and(|v| hex_color(v).is_none())
        {
            return Err("invalid appearance accent".into());
        }
        Ok(response)
    }

    pub fn theme_index(&self, dark: bool) -> usize {
        let id = if dark {
            &self.settings.dark_theme
        } else {
            &self.settings.light_theme
        };
        crate::palettes::THEMES
            .iter()
            .position(|def| def.key == id)
            .unwrap_or(0)
    }

    pub fn accent(&self) -> Option<u32> {
        match self.settings.accent_source {
            AccentSource::Theme => None,
            AccentSource::Custom => self.settings.accent_color.as_deref().and_then(hex_color),
            AccentSource::Wallpaper if self.capabilities.wallpaper_accent => {
                self.wallpaper_accent.as_deref().and_then(hex_color)
            }
            AccentSource::Wallpaper => None,
        }
    }

    /// The app's own palette, whatever theme ids Engine answered with.
    fn in_local_palette(mut self) -> Self {
        self.settings.light_theme = PALETTE.to_owned();
        self.settings.dark_theme = PALETTE.to_owned();
        self
    }
}

/// The appearance Engine holds for Atlas: `None` when it cannot answer, and the
/// caller keeps the defaults.
pub fn load() -> Option<Response> {
    Engine::with_timeout(Duration::from_millis(700))
        .rpc("appearance.get", json!({"app_id": APP_ID}))
        .ok()
        .and_then(|value| Response::parse(&value).ok())
        .map(Response::in_local_palette)
}

/// Writes the app's appearance to Engine, which keeps it for the next start. A
/// refused write leaves the screen as it is; the log carries the reason.
pub fn save(settings: &Settings) -> Result<(), String> {
    Engine::with_timeout(Duration::from_millis(700))
        .rpc(
            "appearance.set",
            json!({"app_id": APP_ID, "patch": settings.patch()}),
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

/// One-time import for installations that used Engine appearance.
pub fn import_legacy() -> Option<Value> {
    load().and_then(|response| serde_json::to_value(response).ok())
}

#[cfg(test)]
mod tests;
