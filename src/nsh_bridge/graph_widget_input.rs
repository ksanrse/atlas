//! The graph's input: what the screen sent is read here, and the pointer, the
//! wheel, the pinch and the keys change the state as they did over the
//! element.

use serde_json::Value;

use super::GraphState;

/// One event from the screen, in points from the graph's top left corner.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Input {
    Down { x: f32, y: f32, clicks: u32 },
    Move { x: f32, y: f32 },
    Up { x: f32, y: f32 },
    Leave,
    Wheel { x: f32, y: f32, dy: f32 },
    Pinch { x: f32, y: f32, scale: f32 },
    Key { key: String, meta: bool },
}

/// What the screen has to hear after an event.
#[derive(Default, Debug, PartialEq)]
pub(crate) struct Heard {
    /// A primary press landed on the graph.
    pub(crate) pressed: bool,
    /// The node to open.
    pub(crate) open: Option<usize>,
}

/// The key names of `KeyEvent.key` (and of the old element) as the graph
/// reads them.
fn named(key: &str) -> String {
    match key {
        "Enter" | "enter" => "enter".into(),
        "Escape" | "escape" => "escape".into(),
        "ArrowLeft" | "left" => "left".into(),
        "ArrowRight" | "right" => "right".into(),
        "ArrowUp" | "up" => "up".into(),
        "ArrowDown" | "down" => "down".into(),
        other => other.to_owned(),
    }
}

fn flag(value: &Value, name: &str) -> bool {
    value.get(name).and_then(Value::as_bool).unwrap_or(false)
}

/// Reads one event of `Atlas.graphInput`.
pub(crate) fn parse(value: &Value) -> Option<Input> {
    let kind = value.get("type")?.as_str()?;
    let at = || {
        Some((
            value.get("x")?.as_f64()? as f32,
            value.get("y")?.as_f64()? as f32,
        ))
    };
    let primary = || {
        value
            .get("button")
            .and_then(Value::as_str)
            .is_none_or(|button| button == "left")
    };
    Some(match kind {
        "down" if primary() => {
            let (x, y) = at()?;
            let clicks = value.get("clicks").and_then(Value::as_u64).unwrap_or(1) as u32;
            Input::Down { x, y, clicks }
        }
        "move" => {
            let (x, y) = at()?;
            Input::Move { x, y }
        }
        "up" if primary() => {
            let (x, y) = at()?;
            Input::Up { x, y }
        }
        "leave" => Input::Leave,
        "wheel" => {
            let (x, y) = at()?;
            let dy = value.get("dy").and_then(Value::as_f64).unwrap_or(0.0) as f32;
            Input::Wheel { x, y, dy }
        }
        "pinch" => {
            let (x, y) = at()?;
            let scale = value.get("scale").and_then(Value::as_f64).unwrap_or(0.0) as f32;
            Input::Pinch { x, y, scale }
        }
        "key" => {
            let key = value.get("key")?.as_str()?;
            let meta = flag(value, "meta") || flag(value, "control") || flag(value, "platform");
            Input::Key {
                key: named(key),
                meta,
            }
        }
        _ => return None,
    })
}

impl GraphState {
    pub(crate) fn hear(&mut self, input: Input) -> Heard {
        let mut heard = Heard::default();
        match input {
            Input::Down { x, y, clicks } => {
                heard.pressed = true;
                self.down((x, y));
                if clicks == 2 {
                    if let Some(i) = self.node_at((x, y)) {
                        self.drag = None;
                        heard.open = Some(i);
                    }
                }
            }
            Input::Move { x, y } => {
                self.moved((x, y));
            }
            Input::Up { x, y } => self.up((x, y)),
            Input::Leave => self.leave(),
            Input::Wheel { x, y, dy } => self.zoom_at((dy * 0.006).exp(), (x, y)),
            Input::Pinch { x, y, scale } => {
                self.zoom_at((1.0 + scale).max(0.1), (x, y));
            }
            Input::Key { key, meta } => {
                if meta {
                    return heard;
                }
                if key == "enter" {
                    if let Some(i) = self.selected {
                        heard.open = Some(i);
                    }
                    return heard;
                }
                let centre = (self.size.0 / 2.0, self.size.1 / 2.0);
                let pan = 40.0;
                match key.as_str() {
                    "=" | "+" => self.zoom_at(1.3, centre),
                    "-" | "_" => self.zoom_at(1.0 / 1.3, centre),
                    "0" => {
                        self.model.camera.follows = true;
                        self.model.camera.closest = None;
                    }
                    "escape" => self.selected = None,
                    "left" | "right" | "up" | "down" => {
                        let camera = &mut self.model.camera;
                        camera.pan.0 +=
                            pan * f32::from(i8::from(key == "left") - i8::from(key == "right"));
                        camera.pan.1 +=
                            pan * f32::from(i8::from(key == "up") - i8::from(key == "down"));
                        camera.follows = false;
                    }
                    _ => {}
                }
            }
        }
        heard
    }
}
