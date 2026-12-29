//! The graph's element: painting on its surface or
//! through `graph_paint_gpui`, and the pointer, wheel
//! and keys that drag a note, move the view, zoom and open a note.

use std::cell::RefCell;
use std::rc::Rc;

use gpui::prelude::*;
#[cfg(target_os = "macos")]
use gpui::rgb;
use gpui::{
    canvas, div, point, px, AnyElement, App, Bounds, CursorStyle, FocusHandle, KeyDownEvent,
    MouseButton, MouseDownEvent, MouseMoveEvent, PinchEvent, Pixels, Point, ScrollEvent, Window,
};

use super::graph_data::GraphData;
use super::graph_hit::hit;
use super::graph_model::Model;
use super::graph_paint::{caption_at, fit, Colors};
#[cfg(not(target_os = "macos"))]
use super::graph_paint_gpui::paint;
use super::graph_profile as profile;
#[cfg(target_os = "macos")]
use super::{graph_surface::Surface, graph_swap::Drawn};

enum Drag {
    Node {
        i: usize,
        from: Point<Pixels>,
        moved: bool,
    },
    View {
        from: Point<Pixels>,
        pan: (f32, f32),
    },
}

pub(crate) struct GraphState {
    pub(crate) model: Model,
    pub(crate) colors: Colors,
    pub(crate) bounds: Bounds<Pixels>,
    drag: Option<Drag>,
    hovered: Option<usize>,
    selected: Option<usize>,
    /// The id and the title the screen gave for the note last pointed at.
    pub(crate) named: Option<(String, String)>,
    /// The smallest radius nodes are drawn with on the surface; zero where
    /// GPUI paints them.
    floor: f32,
    #[cfg(target_os = "macos")]
    pub(crate) surface: Backend,
    /// A picture the surface could not give is asked for again.
    #[cfg(target_os = "macos")]
    retry: Option<gpui::Task<()>>,
}

/// Whether the graph has its own surface.
#[cfg(target_os = "macos")]
#[derive(Default)]
pub(crate) enum Backend {
    #[default]
    Untried,
    Surface(Box<Surface>),
    Unavailable,
}

impl Default for GraphState {
    fn default() -> Self {
        Self {
            model: Model::new(),
            colors: Colors::default(),
            bounds: Bounds::default(),
            drag: None,
            hovered: None,
            selected: None,
            named: None,
            floor: 0.0,
            #[cfg(target_os = "macos")]
            surface: Backend::default(),
            #[cfg(target_os = "macos")]
            retry: None,
        }
    }
}

impl GraphState {
    /// The note under the pointer, or else the selected one.
    fn focus(&self) -> Option<usize> {
        self.hovered.or(self.selected)
    }

    /// The id of the note to name, and its number in the screen's list.
    pub(crate) fn focus_note(&self) -> Option<(&str, u32)> {
        let (i, data) = (self.focus()?, &self.model.data);
        Some((data.id(i)?, data.records().get(i)?.number()))
    }

    /// Takes a new graph; the notes pointed at and selected stay the same
    /// notes, whatever their numbers in it are.
    pub(crate) fn set_data(&mut self, data: GraphData) {
        let old = &self.model.data;
        let moved = |i: Option<usize>| {
            let id = old.id(i?)?;
            (0..data.len()).find(|&new| data.id(new) == Some(id))
        };
        (self.hovered, self.selected) = (moved(self.hovered), moved(self.selected));
        self.model.set_data(data);
    }

    pub(crate) fn node_at(&self, at: Point<Pixels>) -> Option<usize> {
        hit(&self.model, self.place(at), self.floor)
    }

    /// Where a window point falls in the graph.
    pub(crate) fn place(&self, at: Point<Pixels>) -> (f32, f32) {
        let camera = self.model.camera;
        let centre = self.bounds.center();
        (
            (f32::from(at.x - centre.x) - camera.pan.0) / camera.zoom,
            (f32::from(at.y - centre.y) - camera.pan.1) / camera.zoom,
        )
    }

    /// Zooms so that what is under `at` stays under it.
    pub(crate) fn zoom_at(&mut self, factor: f32, at: Point<Pixels>) {
        let held = self.place(at);
        let centre = self.bounds.center();
        let camera = &mut self.model.camera;
        camera.zoom = (camera.zoom * factor).clamp(0.01, 6.0);
        camera.pan = (
            f32::from(at.x - centre.x) - held.0 * camera.zoom,
            f32::from(at.y - centre.y) - held.1 * camera.zoom,
        );
        camera.follows = false;
    }

    fn down(&mut self, at: Point<Pixels>) {
        self.drag = Some(match self.node_at(at) {
            Some(i) => Drag::Node {
                i,
                from: at,
                moved: false,
            },
            None => Drag::View {
                from: at,
                pan: self.model.camera.pan,
            },
        });
    }

    /// True when the frame has to be drawn again.
    fn moved(&mut self, at: Point<Pixels>) -> bool {
        let place = self.place(at);
        match &mut self.drag {
            Some(Drag::Node { i, from, moved }) => {
                let off = f32::from(at.x - from.x).hypot(f32::from(at.y - from.y));
                if *moved || off > 4.0 {
                    *moved = true;
                    // The view holds still while a note is dragged.
                    self.model.camera.follows = false;
                    if let Some(layout) = &self.model.layout {
                        layout.pin(*i, [place.0, place.1]);
                    }
                }
                *moved
            }
            Some(Drag::View { from, pan }) => {
                self.model.camera.pan = (
                    pan.0 + f32::from(at.x - from.x),
                    pan.1 + f32::from(at.y - from.y),
                );
                self.model.camera.follows = false;
                true
            }
            None => {
                let hovered = self.node_at(at);
                std::mem::replace(&mut self.hovered, hovered) != hovered
            }
        }
    }

    fn up(&mut self, at: Point<Pixels>) {
        match self.drag.take() {
            Some(Drag::Node { i, moved: true, .. }) => {
                if let Some(layout) = &self.model.layout {
                    layout.release(i);
                }
            }
            Some(Drag::Node { i, .. }) => self.selected = Some(i),
            Some(Drag::View { from, .. }) if from == at => self.selected = None,
            _ => {}
        }
    }

    /// Opens the graph's own surface, once, where the platform has one.
    #[cfg(target_os = "macos")]
    pub(crate) fn open_surface(&mut self, window: &mut Window, cx: &mut App) {
        if matches!(self.surface, Backend::Untried) {
            self.surface = Surface::open(window, cx).map_or(Backend::Unavailable, |surface| {
                Backend::Surface(Box::new(surface))
            });
        }
    }

    /// The element showing the surface, when the graph has one.
    fn surface_element(&self) -> Option<AnyElement> {
        #[cfg(target_os = "macos")]
        {
            let cover = div().absolute().size_full();
            match &self.surface {
                Backend::Surface(surface) => {
                    return Some(cover.child(surface.element()).into_any_element());
                }
                Backend::Unavailable => {
                    return Some(
                        cover
                            .flex()
                            .items_center()
                            .justify_center()
                            .text_color(rgb(self.colors.muted))
                            .child("Не удалось нарисовать граф")
                            .into_any_element(),
                    );
                }
                Backend::Untried => {}
            }
        }
        None
    }

    /// Draws the surface; false when there is none.
    #[cfg(target_os = "macos")]
    fn draw_surface(
        &mut self,
        bounds: Bounds<Pixels>,
        window: &mut Window,
        cx: &mut App,
        again: &Rc<RefCell<GraphState>>,
    ) -> bool {
        let focus = self.focus();
        let Backend::Surface(surface) = &mut self.surface else {
            return false;
        };
        let (floor, drawn) = surface.draw(&self.model, focus, self.colors, bounds, window, cx);
        self.floor = floor;
        match drawn {
            Drawn::Done => self.retry = None,
            Drawn::More => {
                self.retry = None;
                window.request_animation_frame();
            }
            Drawn::Later => {
                let state = Rc::downgrade(again);
                self.retry = Some(window.spawn(cx, async move |cx| {
                    cx.background_executor()
                        .timer(std::time::Duration::from_millis(100))
                        .await;
                    if state.upgrade().is_some() {
                        // The state is gone with the page: nothing to repaint.
                        let _ = cx.update(|window, _| window.refresh());
                    }
                }));
            }
            Drawn::Failed(why) => {
                eprintln!("[atlas-graph] drawing stopped: {why}");
                self.surface = Backend::Unavailable;
                self.floor = 0.0;
                window.refresh();
            }
        }
        true
    }

    fn frame(
        &mut self,
        again: &Rc<RefCell<GraphState>>,
        bounds: Bounds<Pixels>,
        window: &mut Window,
        cx: &mut App,
    ) {
        self.bounds = bounds;
        profile::begin();
        let running = self.model.sync();
        profile::mark("sync");
        if self.drag.is_none() {
            fit(&mut self.model, bounds);
        }
        // The screen answers a moment later: until then the name it gave is
        // another note's.
        let title = self
            .named
            .as_ref()
            .filter(|(id, _)| self.focus_note().is_some_and(|(focus, _)| focus == id))
            .map(|(_, title)| title.as_str());
        let title = title.map(str::to_owned);
        profile::mark("fit");
        #[cfg(target_os = "macos")]
        let on_surface = self.draw_surface(bounds, window, cx, again);
        #[cfg(not(target_os = "macos"))]
        let on_surface = {
            let _ = again;
            false
        };
        if on_surface {
            profile::mark("surface");
        }
        let (model, colors) = (&self.model, self.colors);
        if on_surface {
            if let (Some(i), Some(title)) = (self.focus(), &title) {
                caption_at(model, i, title, colors, self.floor, bounds, window, cx);
            }
            profile::mark("captions");
        }
        // Without a surface of its own the graph is painted by GPUI.
        #[cfg(not(target_os = "macos"))]
        paint(
            model,
            self.focus(),
            title.as_deref(),
            colors,
            bounds,
            window,
            cx,
        );
        if !profile::end(self, running, window) && running {
            window.request_animation_frame();
        }
    }
}

/// The graph as an element filling its box. `open` gets the index of a note
/// asked to be opened.
pub(crate) fn element(
    state: &Rc<RefCell<GraphState>>,
    focus: &FocusHandle,
    open: Rc<dyn Fn(usize)>,
) -> AnyElement {
    let painted = state.clone();
    let hovering = state.borrow().hovered.is_some();
    let surface = state.borrow().surface_element();
    let background = canvas(
        |_, _, _| {},
        move |bounds, _, window, cx| {
            window.with_content_mask(Some(gpui::ContentMask { bounds }), |window| {
                painted.borrow_mut().frame(&painted, bounds, window, cx);
            });
        },
    )
    .size_full();

    let down = (state.clone(), focus.clone(), open.clone());
    let moving = state.clone();
    let left = state.clone();
    let up = state.clone();
    let out = state.clone();
    let wheel = state.clone();
    let pinch = state.clone();
    let keys = (state.clone(), open);
    // All input lands on this layer. It blocks the mouse for what lies under
    // it, so the surface's view does not take moves and the wheel for itself.
    let input = div()
        .id("atlas.graph")
        .absolute()
        .size_full()
        .occlude()
        .track_focus(focus)
        .cursor(if hovering {
            CursorStyle::PointingHand
        } else {
            CursorStyle::Arrow
        })
        .on_mouse_down(
            MouseButton::Left,
            move |event: &MouseDownEvent, window, cx| {
                let (state, focus, open) = &down;
                focus.focus(window, cx);
                let pressed = {
                    let mut state = state.borrow_mut();
                    state.down(event.position);
                    state.node_at(event.position)
                };
                if let Some(i) = pressed.filter(|_| event.click_count == 2) {
                    state.borrow_mut().drag = None;
                    open(i);
                }
                window.refresh();
            },
        )
        .on_mouse_move(move |event: &MouseMoveEvent, window, _| {
            if moving.borrow_mut().moved(event.position) {
                window.refresh();
            }
        })
        .on_hover(move |inside, window, _| {
            let mut state = left.borrow_mut();
            if !inside && state.drag.is_none() && state.hovered.take().is_some() {
                window.refresh();
            }
        })
        .on_mouse_up(MouseButton::Left, move |event, window, _| {
            up.borrow_mut().up(event.position);
            window.refresh();
        })
        .on_mouse_up_out(MouseButton::Left, move |event, window, _| {
            out.borrow_mut().up(event.position);
            window.refresh();
        })
        .on_scroll(move |event: &ScrollEvent, window, cx| {
            let dy = f32::from(event.delta.pixel_delta(px(20.0)).y);
            wheel
                .borrow_mut()
                .zoom_at((dy * 0.006).exp(), event.position);
            cx.stop_propagation();
            window.refresh();
        })
        .on_pinch(move |event: &PinchEvent, window, _| {
            pinch
                .borrow_mut()
                .zoom_at((1.0 + event.delta).max(0.1), event.position);
            window.refresh();
        })
        .on_key_down(move |event: &KeyDownEvent, window, cx| {
            let (state, open) = &keys;
            let key = event.keystroke.key.as_str();
            if event.keystroke.modifiers.platform || event.keystroke.modifiers.control {
                return;
            }
            let selected = state.borrow().selected;
            if key == "enter" {
                if let Some(i) = selected {
                    cx.stop_propagation();
                    open(i);
                }
                return;
            }
            let mut state = state.borrow_mut();
            let centre = state.bounds.center();
            let pan = point(px(40.0), px(40.0));
            match key {
                "=" | "+" => state.zoom_at(1.3, centre),
                "-" | "_" => state.zoom_at(1.0 / 1.3, centre),
                "0" => state.model.camera.follows = true,
                "escape" => state.selected = None,
                "left" | "right" | "up" | "down" => {
                    let camera = &mut state.model.camera;
                    camera.pan.0 += f32::from(pan.x)
                        * f32::from(i8::from(key == "left") - i8::from(key == "right"));
                    camera.pan.1 += f32::from(pan.y)
                        * f32::from(i8::from(key == "up") - i8::from(key == "down"));
                    camera.follows = false;
                }
                _ => return,
            }
            cx.stop_propagation();
            window.refresh();
        })
        .child(background);
    div()
        .relative()
        .size_full()
        .children(surface)
        .child(input)
        .into_any_element()
}
