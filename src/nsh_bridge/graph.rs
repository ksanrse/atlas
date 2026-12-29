//! `atlas.graph`: the records and their links, drawn natively from what the
//! host holds (`graph_feed`). The screen hands over the theme's `colors`,
//! whether `links` are drawn, the `physics` of the layout, the `hidden` kinds, whether something `covered` it and the
//! boxes of what it lies `under` (the legend, a card); it hears `shown` (how
//! much is drawn, and of which kinds), `open`, `pressed` (a press on the graph)
//! and `pointed` (the note to name), and answers
//! the last with `named`: the notes' titles stay where the screen already has
//! them.

use std::cell::RefCell;
use std::rc::Rc;
use std::time::{Duration, Instant};

use gpui::{point, px, size, AnyElement, App, Bounds, FocusHandle, Pixels, Task, Window};
use nsh_platform_gpui::{ComponentContext, NativeComponent};
use serde_json::{json, Value};

use super::graph_cover::Cover;
use super::graph_data::{record_id, GraphData, KINDS, KIND_KEYS};
use super::graph_feed::Feed;
use super::graph_sim::Params;
use super::graph_widget::{element, GraphState};

/// How often an open graph looks for notes changed elsewhere.
const LOOK: Duration = Duration::from_millis(100);

pub(crate) struct NoteGraph {
    context: ComponentContext,
    feed: Feed,
    state: Rc<RefCell<GraphState>>,
    focus: Option<FocusHandle>,
    cover: Cover,
    /// What floats over the graph, from the graph's corner.
    under: Vec<Bounds<Pixels>>,
    /// The kinds left out, a bit each.
    hidden: u8,
    /// The library version and the filter the graph on screen was built from.
    built: Option<(u64, u8)>,
    /// The note the screen was last asked to name, and its number.
    pointed: Option<(String, u32)>,
    /// Dropped with the component, and the watching stops.
    watch: Option<Task<()>>,
}

impl NoteGraph {
    pub(crate) fn new(context: ComponentContext, feed: Feed) -> Self {
        Self {
            context,
            feed,
            state: Rc::default(),
            focus: None,
            cover: Cover::default(),
            under: Vec::new(),
            hidden: 0,
            built: None,
            pointed: None,
            watch: None,
        }
    }

    fn rebuild(&mut self) {
        let wanted = (self.feed.version(), self.hidden);
        if wanted.0 == 0 || self.built == Some(wanted) {
            return;
        }
        #[cfg(feature = "graph-profile")]
        if let Some(synth) = super::graph_synth::synth() {
            let mut state = self.state.borrow_mut();
            if state.model.data.len() == 0 {
                state.model.put(synth.data.clone(), synth.places.clone());
            }
            self.built = Some(wanted);
            return;
        }
        let library = self.feed.library();
        let counts = library.counts();
        let data = GraphData::view(library, self.hidden);
        self.context.emit("shown", shown(&data, &counts));
        self.state.borrow_mut().set_data(data);
        self.built = Some(wanted);
    }

    fn ask_name(&mut self) {
        let state = self.state.borrow();
        let now = state.focus_note();
        if now != self.pointed.as_ref().map(|(id, at)| (id.as_str(), *at)) {
            let note = now.map(|(id, number)| json!({ "id": id, "number": number }));
            self.context.emit("pointed", json!({ "note": note }));
            self.pointed = now.map(|(id, number)| (id.to_owned(), number));
        }
    }

    fn watch(&self, window: &mut Window, cx: &mut App) -> Task<()> {
        let feed = self.feed.clone();
        let mut seen = feed.version();
        window.spawn(cx, async move |cx| loop {
            cx.background_executor().timer(LOOK).await;
            let version = feed.version();
            if version != seen {
                seen = version;
                if cx.update(|window, _| window.refresh()).is_err() {
                    break;
                }
            }
        })
    }
}

/// One box of the `under` prop, from the graph's corner.
fn floating_box(value: &Value) -> Option<Bounds<Pixels>> {
    let number = |name| Some(px(value.get(name)?.as_f64()? as f32));
    Some(Bounds::new(
        point(number("x")?, number("y")?),
        size(number("width")?, number("height")?),
    ))
}

impl NativeComponent for NoteGraph {
    fn render(&mut self, window: &mut Window, cx: &mut App) -> Option<AnyElement> {
        if self.watch.is_none() {
            self.watch = Some(self.watch(window, cx));
        }
        self.rebuild();
        self.ask_name();
        #[cfg(target_os = "macos")]
        self.state.borrow_mut().open_surface(window, cx);
        let focus = self.focus.get_or_insert_with(|| cx.focus_handle()).clone();
        self.cover.rendered(&focus, window, cx);
        let context = self.context.clone();
        let heard = context.clone();
        let state = self.state.clone();
        let open = Rc::new(move |i: usize| {
            if let Some(record) = opened(&state.borrow().model.data, i) {
                context.emit("open", record);
            }
        });
        let pressed = Rc::new(move || heard.emit("pressed", json!({})));
        Some(element(
            &self.state,
            &focus,
            self.cover.covered,
            &self.under,
            open,
            pressed,
        ))
    }

    fn set_prop(&mut self, name: &str, value: Option<&Value>, window: &mut Window, _cx: &mut App) {
        // Gone with what floated: an absent value counts.
        if name == "under" {
            let boxes = value.and_then(Value::as_array).into_iter().flatten();
            self.under = boxes.filter_map(floating_box).collect();
            window.refresh();
            return;
        }
        let Some(value) = value else {
            return;
        };
        match name {
            "links" => {
                let flag = |key: &str| value[key].as_bool();
                let mut state = self.state.borrow_mut();
                // Nothing to move from before the first picture.
                let gradual = flag("fade") == Some(true) && state.bounds != Bounds::default();
                let on = flag("on").unwrap_or(true);
                state.links.turn(on, gradual, Instant::now());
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
                self.state.borrow_mut().model.tune(params, warm);
            }
            "hidden" => self.hidden = hidden_bits(value),
            "covered" => {
                self.cover.covered = value.as_bool().unwrap_or(false);
                if self.cover.covered {
                    self.state.borrow_mut().let_go();
                }
            }
            "named" => {
                let part = |key: &str| value[key].as_str().map(str::to_owned);
                self.state.borrow_mut().named = part("id").zip(part("title"));
            }
            "colors" => {
                let mut state = self.state.borrow_mut();
                let color = |key: &str, old: u32| {
                    value
                        .get(key)
                        .and_then(Value::as_str)
                        .and_then(|text| u32::from_str_radix(text.trim_start_matches('#'), 16).ok())
                        .unwrap_or(old)
                };
                let old = state.colors;
                state.colors.background = color("background", old.background);
                state.colors.foreground = color("foreground", old.foreground);
                state.colors.muted = color("muted", old.muted);
                state.colors.accent = color("accent", old.accent);
                state.colors.kinds = kind_colors(value, state.colors.muted);
            }
            _ => return,
        }
        window.refresh();
    }

    fn takes_pointer(&self) -> bool {
        !self.cover.covered && self.under.is_empty()
    }

    fn focus_handle(&self) -> Option<FocusHandle> {
        self.focus.clone()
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
