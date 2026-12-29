//! The graph's element: painting on its surface or
//! through `graph_paint_gpui`, and the pointer, wheel
//! and keys that drag a note, move the view, zoom and open a note.

use std::cell::RefCell;
use std::rc::Rc;
use std::time::Instant;

use gpui::prelude::*;
use gpui::{canvas, div, AnyElement, App, Bounds, FocusHandle, Pixels, Point, Window};

use super::graph_cover::{Around, Untouchable};
use super::graph_data::{GraphData, NOTE};
use super::graph_fade::Fade;
use super::graph_hit::hit;
use super::graph_model::Model;
use super::graph_paint::{caption_at, fit, Colors};
#[cfg(not(target_os = "macos"))]
use super::graph_paint_gpui::paint;
use super::graph_profile as profile;

#[path = "graph_widget_surface.rs"]
mod backend;
#[path = "graph_widget_input.rs"]
mod input;
#[cfg(target_os = "macos")]
pub(crate) use backend::Backend;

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
    /// How strongly the links are drawn.
    pub(crate) links: Fade,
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

impl Default for GraphState {
    fn default() -> Self {
        Self {
            model: Model::new(),
            colors: Colors::default(),
            links: Fade::default(),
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

    /// The id of the note to name, and its number in the screen's list. The
    /// screen is asked about notes only.
    pub(crate) fn focus_note(&self) -> Option<(&str, u32)> {
        let (i, data) = (self.focus()?, &self.model.data);
        let record = data.records().get(i)?;
        (record.kind() == NOTE).then(|| Some((data.id(i)?, record.number())))?
    }

    /// The node pointed at and its title: the screen's for a note, the
    /// host's for the rest.
    #[cfg(test)]
    pub(crate) fn point_at(&mut self, i: usize) {
        self.hovered = Some(i);
    }

    pub(crate) fn caption(&self) -> Option<(usize, &str)> {
        let i = self.focus()?;
        if let Some(title) = self.model.data.title(i) {
            return Some((i, title));
        }
        // The screen answers a moment later: until then the name it gave is
        // another note's.
        let (id, title) = self.named.as_ref()?;
        (self.focus_note()?.0 == id).then_some((i, title.as_str()))
    }

    /// Forgets the pointer: what it was over or dragging.
    pub(crate) fn let_go(&mut self) {
        if let (Some(Drag::Node { i, moved: true, .. }), Some(layout)) =
            (self.drag.take(), &self.model.layout)
        {
            layout.release(i);
        }
        self.hovered = None;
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
        let title = self.caption().map(|(_, title)| title.to_owned());
        profile::mark("fit");
        let (links, fading) = self.links.at(Instant::now());
        #[cfg(target_os = "macos")]
        let on_surface = self.draw_surface(links, bounds, window, cx, again);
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
            links,
            bounds,
            window,
            cx,
        );
        if !profile::end(self, running, window) && running || fading {
            window.request_animation_frame();
        }
    }
}

/// The graph as an element filling its box. `open` gets the index of a note
/// asked to be opened, `pressed` hears every press on the graph. `covered`:
/// something is over the whole graph, and it takes no input. `under`: the boxes
/// of what lies over parts of it, which keeps the pointer there.
pub(crate) fn element(
    state: &Rc<RefCell<GraphState>>,
    focus: &FocusHandle,
    covered: bool,
    under: &[Bounds<Pixels>],
    open: Rc<dyn Fn(usize)>,
    pressed: Rc<dyn Fn()>,
) -> AnyElement {
    let painted = state.clone();
    let surface = state.borrow().surface_element();
    // All input lands on the layer above, so the surface's view only shows.
    let surface = surface.map(|surface| {
        if covered || !under.is_empty() {
            Untouchable(surface).into_any_element()
        } else {
            surface
        }
    });
    let background = canvas(
        |_, _, _| {},
        move |bounds, _, window, cx| {
            window.with_content_mask(Some(gpui::ContentMask { bounds }), |window| {
                painted.borrow_mut().frame(&painted, bounds, window, cx);
            });
        },
    )
    .size_full();
    let input = (!covered).then(|| {
        let holes: Rc<[Bounds<Pixels>]> = under.into();
        Around {
            piece: input::layer(state, focus, holes.clone(), open, pressed),
            holes,
        }
    });

    div()
        .relative()
        .size_full()
        .children(surface)
        .child(div().absolute().size_full().child(background))
        .children(input.map(|input| div().absolute().size_full().child(input)))
        .into_any_element()
}
