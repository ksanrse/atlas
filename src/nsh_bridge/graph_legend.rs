//! `atlas.graph.legend`: the «Легенда» button in the graph's corner and the
//! list of kinds it opens upwards. It is a native component of its own, drawn
//! over the graph's: nsh's own popovers get no mouse input above a native
//! component. The screen hands over `rows`, `open`, `covered` and the theme's
//! `colors`, and hears `toggle` (a kind pressed) and `open`.

use std::cell::Cell;
use std::rc::Rc;

use gpui::prelude::*;
use gpui::{
    accesskit, div, px, rgb, AnyElement, App, FocusHandle, KeyDownEvent, MouseButton, Role, Window,
};
use nsh_platform_gpui::{ComponentContext, NativeComponent};
use serde_json::{json, Value};

use super::graph_cover::Cover;

/// One kind in the list.
#[derive(Clone, Debug)]
pub(crate) struct Row {
    kind: String,
    label: String,
    count: u64,
    shown: bool,
    color: u32,
}

impl Row {
    fn parse(value: &Value) -> Option<Self> {
        Some(Self {
            kind: value["kind"].as_str()?.to_owned(),
            label: value["label"].as_str()?.to_owned(),
            count: value["count"].as_u64()?,
            shown: value["shown"].as_bool()?,
            color: color(&value["color"])?,
        })
    }

    fn name(&self) -> String {
        let state = if self.shown {
            "показаны"
        } else {
            "скрыты"
        };
        format!("{}: {}, {state}", self.label, self.count)
    }
}

#[derive(Clone, Copy, Default)]
pub(crate) struct Colors {
    background: u32,
    foreground: u32,
    muted: u32,
    border: u32,
    card: u32,
    accent: u32,
}

fn color(value: &Value) -> Option<u32> {
    u32::from_str_radix(value.as_str()?.strip_prefix('#')?, 16).ok()
}

/// What a press or a key asks of the screen.
#[derive(Debug, PartialEq)]
pub(crate) enum Asked {
    Toggle(String),
    Open(bool),
}

pub(crate) struct Legend {
    pub(crate) rows: Rc<[Row]>,
    pub(crate) open: bool,
    /// Something is over the page: the button is only drawn.
    pub(crate) covered: bool,
    pub(crate) colors: Colors,
    /// The row the arrows are on.
    pub(crate) active: Rc<Cell<Option<usize>>>,
}

/// The list and its button, filling the component's box from the bottom.
pub(crate) fn element(legend: &Legend, focus: &FocusHandle, ask: Rc<dyn Fn(Asked)>) -> AnyElement {
    let (open, colors) = (legend.open && !legend.covered, legend.colors);
    let live = !legend.covered;
    let active = legend.active.get();
    let list = open.then(|| {
        div()
            .id("atlas.graph.legend.list")
            .role(Role::Menu)
            .aria_label("Типы на графе")
            .flex()
            .flex_col()
            .p(px(4.0))
            .rounded(px(10.0))
            .border_1()
            .border_color(rgb(colors.border))
            .bg(rgb(colors.card))
            // A press between the rows is not one beside the list.
            .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
            .children(legend.rows.iter().enumerate().map(|(i, row)| {
                let (ask, focus, kind) = (ask.clone(), focus.clone(), row.kind.clone());
                let picked = legend.active.clone();
                let ink = if row.shown {
                    colors.foreground
                } else {
                    colors.muted
                };
                div()
                    .id(("atlas.graph.legend.row", i))
                    .debug_selector(|| format!("legend-{}", row.kind))
                    .role(Role::MenuItemCheckBox)
                    .aria_label(row.name())
                    .aria_toggled(if row.shown {
                        accesskit::Toggled::True
                    } else {
                        accesskit::Toggled::False
                    })
                    .flex()
                    .items_center()
                    .gap(px(8.0))
                    .h(px(28.0))
                    .px(px(8.0))
                    .rounded(px(6.0))
                    .cursor_pointer()
                    .when(active == Some(i), |row| row.bg(rgb(colors.background)))
                    .hover(|row| row.bg(rgb(colors.background)))
                    .child(
                        div()
                            .size(px(9.0))
                            .rounded_full()
                            .border_1()
                            .border_color(rgb(row.color))
                            .when(row.shown, |dot| dot.bg(rgb(row.color))),
                    )
                    .child(div().flex_1().text_color(rgb(ink)).child(row.label.clone()))
                    .child(
                        div()
                            .text_color(rgb(colors.muted))
                            .child(row.count.to_string()),
                    )
                    .child(
                        div()
                            .w(px(12.0))
                            .text_color(rgb(colors.foreground))
                            .when(row.shown, |mark| mark.child("✓")),
                    )
                    .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                        cx.stop_propagation();
                        window.prevent_default();
                        focus.focus(window, cx);
                        picked.set(None);
                        ask(Asked::Toggle(kind.clone()));
                    })
            }))
    });

    let pressed = (ask.clone(), focus.clone(), legend.active.clone());
    let keys = (ask.clone(), legend.rows.clone(), legend.active.clone());
    let button = div()
        .id("atlas.graph.legend.button")
        .debug_selector(|| "legend-button".into())
        .role(Role::Button)
        .aria_label("Легенда")
        .aria_expanded(open)
        .flex()
        .flex_none()
        .self_start()
        .items_center()
        .justify_center()
        .h(px(32.0))
        .w(px(96.0))
        .rounded(px(8.0))
        .border_1()
        .border_color(rgb(colors.border))
        .bg(rgb(colors.card))
        .text_color(rgb(colors.foreground))
        .focus_visible(|button| button.border_color(rgb(colors.accent)))
        .child("Легенда")
        .when(live, |button| {
            button
                .cursor_pointer()
                .track_focus(focus)
                .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                    let (ask, focus, active) = &pressed;
                    cx.stop_propagation();
                    window.prevent_default();
                    focus.focus(window, cx);
                    active.set(None);
                    ask(Asked::Open(!open));
                })
                .on_key_down(move |event: &KeyDownEvent, window, cx| {
                    let (ask, rows, active) = &keys;
                    let modifiers = event.keystroke.modifiers;
                    if modifiers.platform || modifiers.control || modifiers.alt {
                        return;
                    }
                    let last = rows.len().saturating_sub(1);
                    match event.keystroke.key.as_str() {
                        "escape" if open => ask(Asked::Open(false)),
                        "enter" | "space" => match active.get().and_then(|i| rows.get(i)) {
                            Some(row) if open => ask(Asked::Toggle(row.kind.clone())),
                            _ => ask(Asked::Open(!open)),
                        },
                        "up" if !open => {
                            active.set(Some(last));
                            ask(Asked::Open(true));
                        }
                        "up" => {
                            active.set(Some(active.get().map_or(last, |i| i.saturating_sub(1))))
                        }
                        "down" if open => {
                            active.set(Some(active.get().map_or(0, |i| (i + 1).min(last))))
                        }
                        _ => return,
                    }
                    cx.stop_propagation();
                    window.refresh();
                })
        });

    let beside = ask.clone();
    div()
        .id("atlas.graph.legend")
        .size_full()
        .flex()
        .flex_col()
        .justify_end()
        .gap(px(4.0))
        .text_size(px(13.0))
        .when(live, |legend| {
            legend
                // The box is wider than the button while the list is open: a
                // press in the room beside it closes the list, like one outside.
                .on_mouse_down(MouseButton::Left, {
                    let ask = beside;
                    move |_, _, _| {
                        if open {
                            ask(Asked::Open(false));
                        }
                    }
                })
                .on_mouse_down_out(move |_, _, _| {
                    if open {
                        ask(Asked::Open(false));
                    }
                })
        })
        .children(list)
        .child(button)
        .into_any_element()
}

pub(crate) struct GraphLegend {
    context: ComponentContext,
    legend: Legend,
    focus: Option<FocusHandle>,
    cover: Cover,
}

impl GraphLegend {
    pub(crate) fn new(context: ComponentContext) -> Self {
        Self {
            context,
            legend: Legend {
                rows: Rc::default(),
                open: false,
                covered: false,
                colors: Colors::default(),
                active: Rc::default(),
            },
            focus: None,
            cover: Cover::default(),
        }
    }
}

impl NativeComponent for GraphLegend {
    fn render(&mut self, window: &mut Window, cx: &mut App) -> Option<AnyElement> {
        let focus = self.focus.get_or_insert_with(|| cx.focus_handle()).clone();
        self.cover.rendered(&focus, window, cx);
        self.legend.covered = self.cover.covered;
        let context = self.context.clone();
        let ask = Rc::new(move |asked| match asked {
            Asked::Toggle(kind) => context.emit("toggle", json!({ "kind": kind })),
            Asked::Open(open) => context.emit("open", json!({ "open": open })),
        });
        Some(element(&self.legend, &focus, ask))
    }

    fn set_prop(&mut self, name: &str, value: Option<&Value>, window: &mut Window, _cx: &mut App) {
        let Some(value) = value else {
            return;
        };
        match name {
            "rows" => {
                let rows = value.as_array().into_iter().flatten();
                self.legend.rows = rows.filter_map(Row::parse).collect();
            }
            "open" => {
                self.legend.open = value.as_bool().unwrap_or(false);
                if !self.legend.open {
                    self.legend.active.set(None);
                }
            }
            "covered" => self.cover.covered = value.as_bool().unwrap_or(false),
            "colors" => {
                let part = |key: &str| color(&value[key]).unwrap_or_default();
                self.legend.colors = Colors {
                    background: part("background"),
                    foreground: part("foreground"),
                    muted: part("muted"),
                    border: part("border"),
                    card: part("card"),
                    accent: part("accent"),
                };
            }
            _ => return,
        }
        window.refresh();
    }

    fn takes_pointer(&self) -> bool {
        !self.cover.covered
    }

    fn focus_handle(&self) -> Option<FocusHandle> {
        self.focus.clone()
    }
}

#[cfg(all(test, feature = "e2e"))]
#[path = "graph_legend_tests.rs"]
mod tests;
