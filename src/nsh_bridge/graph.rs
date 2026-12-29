//! `atlas.graph`: the records and their links, drawn natively from what the
//! host holds (`graph_feed`) into the view's texture. The screen hands over
//! the theme's `colors`, whether `links` are drawn, the `physics` of the
//! layout, the `hidden` kinds, whether something `covered` it, the boxes of
//! what it lies `under` and the title of the note it `named`; it hears `shown`
//! (how much is drawn, and of which kinds), `open`, `pressed` (a press on the
//! graph), `pointed` (the note to name), `caption` (what to write under the
//! note pointed at) and sends its pointer and keys with `graph::input`.

use std::collections::VecDeque;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use nsh_gpu::{GpuContext, GpuFrame, GpuRenderer};
use serde_json::{json, Value};

use super::graph_data::{record_id, GraphData, KINDS, KIND_KEYS, NOTE};
use super::graph_feed::Feed;
use super::graph_gpu::Painter;
use super::graph_look::{floor_radius, Sight, View};
use super::graph_paint::{caption_place, captioned, fit};
use super::graph_sim::Params;
use super::graph_widget::input::{self, Input};
use super::graph_widget::GraphState;

/// The input not yet taken by a frame: under the mutex, with the waker of the
/// renderer that will take it.
struct Queue {
    events: VecDeque<Input>,
    waker: Option<nsh_gpu::GpuWaker>,
}

static QUEUE: Mutex<Queue> = Mutex::new(Queue {
    events: VecDeque::new(),
    waker: None,
});

fn queue() -> MutexGuard<'static, Queue> {
    QUEUE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Takes one event from `Atlas.graphInput`: points from the graph's top left
/// corner. It is kept in order; a move that follows a move replaces it, as
/// only where the pointer ended up matters.
pub(crate) fn input(event: &Value) {
    let Some(event) = input::parse(event) else {
        return;
    };
    let waker = {
        let mut queue = queue();
        if matches!(event, Input::Move { .. })
            && matches!(queue.events.back(), Some(Input::Move { .. }))
        {
            queue.events.pop_back();
        }
        queue.events.push_back(event);
        queue.waker.clone()
    };
    if let Some(waker) = waker {
        waker.wake();
    }
}

fn take_events() -> Vec<Input> {
    let mut queue = queue();
    queue.events.drain(..).collect::<Vec<_>>()
}

/// The caption last sent to the screen, its position in tenths of a point.
#[derive(PartialEq)]
struct Sent {
    text: String,
    x: i32,
    y: i32,
}

pub(crate) struct NoteGraph {
    feed: Feed,
    state: GraphState,
    painter: Option<Painter>,
    /// The kinds left out, a bit each.
    hidden: u8,
    /// The library version and the filter the graph on screen was built from.
    built: Option<(u64, u8)>,
    /// The note the screen was last asked to name, and its number.
    pointed: Option<(String, u32)>,
    caption: Option<Sent>,
    /// The view the last frame drew, as it was before it was gathered.
    view: Option<View>,
    /// The layout still moves on its own.
    running: bool,
}

impl Default for NoteGraph {
    fn default() -> Self {
        Self {
            feed: crate::nsh_bridge::feed().clone(),
            state: GraphState::default(),
            painter: None,
            hidden: 0,
            built: None,
            pointed: None,
            caption: None,
            view: None,
            running: false,
        }
    }
}

impl NoteGraph {
    fn rebuild(&mut self, frame: &mut GpuFrame<'_>) {
        let wanted = (self.feed.version(), self.hidden);
        if wanted.0 == 0 || self.built == Some(wanted) {
            return;
        }
        let library = self.feed.library();
        let counts = library.counts();
        let data = GraphData::view(library, self.hidden);
        frame.emit("shown", shown(&data, &counts));
        self.state.set_data(data);
        self.built = Some(wanted);
    }

    fn ask_name(&mut self, frame: &mut GpuFrame<'_>) {
        let now = self.state.focus_note();
        if now != self.pointed.as_ref().map(|(id, at)| (id.as_str(), *at)) {
            let note = now.map(|(id, number)| json!({ "id": id, "number": number }));
            frame.emit("pointed", json!({ "note": note }));
            self.pointed = now.map(|(id, number)| (id.to_owned(), number));
        }
    }

    /// Tells the screen what to write under the note pointed at, only when it
    /// changed.
    fn give_caption(&mut self, frame: &mut GpuFrame<'_>) {
        let want = self.state.caption().map(|(i, title)| {
            let kind = self
                .state
                .model
                .data
                .records()
                .get(i)
                .map_or(NOTE, |record| record.kind());
            let text = captioned(title, kind);
            let (x, y) = caption_place(
                &self.state.model,
                i,
                &text,
                self.state.floor,
                self.state.size,
            );
            Sent {
                text,
                x: (x * 10.0).round() as i32,
                y: (y * 10.0).round() as i32,
            }
        });
        if want == self.caption {
            return;
        }
        let event = match &want {
            Some(sent) => json!({
                "text": sent.text,
                "x": sent.x as f32 / 10.0,
                "y": sent.y as f32 / 10.0,
            }),
            None => json!({ "text": null }),
        };
        frame.emit("caption", event);
        self.caption = want;
    }
}

impl GpuRenderer for NoteGraph {
    fn prepare(&mut self, cx: &GpuContext<'_>) {
        self.painter = Some(Painter::new(cx.device(), cx.queue()));
        let waker = cx.waker();
        queue().waker = Some(waker.clone());
        self.feed.watch(move || waker.wake());
    }

    fn set_prop(&mut self, name: &str, value: Option<&Value>) {
        // What floats over the graph is the screen's business: it takes the
        // pointer there and tells the graph it is `covered`.
        if name == "under" {
            return;
        }
        let Some(value) = value else {
            return;
        };
        match name {
            "links" => {
                let flag = |key: &str| value[key].as_bool();
                // Nothing to move from before the first picture.
                let gradual = flag("fade") == Some(true) && self.state.size != (0.0, 0.0);
                let on = flag("on").unwrap_or(true);
                self.state.links.turn(on, gradual, Instant::now());
            }
            "physics" => {
                let number = |key: &str| value[key].as_f64().map(|n| n as f32);
                let params = Params::tuned(
                    number("length"),
                    number("repel"),
                    number("pull"),
                    number("gap"),
                );
                let warm = value["warm"].as_bool() == Some(true);
                self.state.model.tune(params, warm);
            }
            "hidden" => self.hidden = hidden_bits(value),
            "covered" => {
                self.state.covered = value.as_bool().unwrap_or(false);
                if self.state.covered {
                    self.state.let_go();
                }
            }
            "named" => {
                let part = |key: &str| value[key].as_str().map(str::to_owned);
                self.state.named = part("id").zip(part("title"));
            }
            "colors" => {
                let color = |key: &str, old: u32| {
                    value
                        .get(key)
                        .and_then(Value::as_str)
                        .and_then(|text| u32::from_str_radix(text.trim_start_matches('#'), 16).ok())
                        .unwrap_or(old)
                };
                let colors = &mut self.state.colors;
                let old = *colors;
                colors.background = color("background", old.background);
                colors.foreground = color("foreground", old.foreground);
                colors.muted = color("muted", old.muted);
                colors.accent = color("accent", old.accent);
                colors.kinds = kind_colors(value, colors.muted);
            }
            _ => {}
        }
    }

    fn animating(&self) -> bool {
        self.running
            || self.state.links.at(Instant::now()).1
            || matches!(
                (&self.painter, &self.view),
                (Some(painter), Some(view)) if painter.pending(&self.state.model, view)
            )
    }

    fn render(&mut self, frame: &mut GpuFrame<'_>) {
        let scale = frame.scale().max(f32::MIN_POSITIVE);
        let size = (frame.width() as f32 / scale, frame.height() as f32 / scale);
        self.state.size = size;
        self.rebuild(frame);
        for event in take_events() {
            if self.state.covered {
                continue;
            }
            let heard = self.state.hear(event);
            if heard.pressed {
                frame.emit("pressed", json!({}));
            }
            if let Some(i) = heard.open {
                if let Some(record) = opened(&self.state.model.data, i) {
                    frame.emit("open", record);
                }
            }
        }
        let running = self.state.model.sync();
        if !self.state.dragging() {
            fit(&mut self.state.model, size);
        }
        self.state.floor = floor_radius(size, self.state.model.positions.len());
        self.running = running;
        let now = Instant::now();
        let (links, _) = self.state.links.at(now);
        self.ask_name(frame);
        self.give_caption(frame);
        let seen = self.state.model.in_sight(size);
        let view = (size.0 > 0.0 && size.1 > 0.0).then(|| {
            View::new(&Sight {
                camera: self.state.model.camera,
                colors: self.state.colors,
                size,
                scale,
                focus: self.state.focus(),
                nodes: self.state.model.positions.len(),
                edges: self.state.model.data.links().len(),
                seen,
                spacing: self.state.model.spacing,
                links,
            })
        });
        self.view = view;
        if let (Some(painter), Some(view)) = (&mut self.painter, view) {
            let target = frame.target().clone();
            let format = frame.format();
            painter.paint(
                &self.state.model,
                view,
                seen,
                &target,
                format,
                frame.encoder(),
            );
        }
    }
}

/// How much is drawn, and of each kind there is: the legend's numbers.
fn shown(data: &GraphData, counts: &[u32; KINDS]) -> Value {
    let kinds: serde_json::Map<String, Value> = KIND_KEYS
        .iter()
        .zip(counts)
        .filter(|(_, count)| **count > 0)
        .map(|(key, count)| ((*key).to_owned(), json!(count)))
        .collect();
    json!({ "nodes": data.len(), "edges": data.links().len(), "kinds": kinds })
}

/// What the screen is told to open for node `i`.
fn opened(data: &GraphData, i: usize) -> Option<Value> {
    let kind = data.records().get(i)?.kind();
    let id = record_id(kind, data.id(i)?);
    Some(json!({ "kind": KIND_KEYS.get(usize::from(kind))?, "id": id }))
}

fn hidden_bits(value: &Value) -> u8 {
    let named = value.as_array().into_iter().flatten();
    named
        .filter_map(|key| KIND_KEYS.iter().position(|k| Some(*k) == key.as_str()))
        .fold(0, |bits, kind| bits | 1 << kind)
}

/// The theme's `types`; a kind it does not name takes the notes' colour.
fn kind_colors(colors: &Value, muted: u32) -> [u32; KINDS] {
    std::array::from_fn(|i| {
        colors["types"][KIND_KEYS[i]]
            .as_str()
            .and_then(|text| u32::from_str_radix(text.trim_start_matches('#'), 16).ok())
            .unwrap_or(muted)
    })
}

#[cfg(test)]
#[path = "graph_tests.rs"]
mod tests;
