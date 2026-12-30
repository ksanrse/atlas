//! The graph's state: the camera, the note under the pointer or selected, the
//! drag in hand and the links' fade. The renderer draws it with `graph_gpu`,
//! and `graph_widget_input` changes it from the screen's events.

use super::graph_data::{GraphData, NOTE};
use super::graph_fade::Fade;
use super::graph_hit::hit;
use super::graph_model::Model;
use super::graph_paint::Colors;

#[path = "graph_widget_input.rs"]
pub(crate) mod input;

pub(crate) enum Drag {
    Node {
        i: usize,
        from: (f32, f32),
        moved: bool,
    },
    View {
        from: (f32, f32),
        pan: (f32, f32),
    },
}

pub(crate) struct GraphState {
    pub(crate) model: Model,
    pub(crate) colors: Colors,
    /// How strongly the links are drawn.
    pub(crate) links: Fade,
    /// The view's size in points.
    pub(crate) size: (f32, f32),
    pub(crate) drag: Option<Drag>,
    pub(crate) hovered: Option<usize>,
    pub(crate) selected: Option<usize>,
    /// The id and the title the screen gave for the note last pointed at.
    pub(crate) named: Option<(String, String)>,
    /// The smallest radius nodes are drawn with on the surface.
    pub(crate) floor: f32,
    /// Something lies over the whole graph: it takes no input.
    pub(crate) covered: bool,
}

impl Default for GraphState {
    fn default() -> Self {
        Self {
            model: Model::new(),
            colors: Colors::default(),
            links: Fade::default(),
            size: (0.0, 0.0),
            drag: None,
            hovered: None,
            selected: None,
            named: None,
            floor: 0.0,
            covered: false,
        }
    }
}

impl GraphState {
    /// The note under the pointer, or else the selected one.
    pub(crate) fn focus(&self) -> Option<usize> {
        self.hovered.or(self.selected)
    }

    /// The id of the note to name, and its number in the screen's list. The
    /// screen is asked about notes only.
    pub(crate) fn focus_note(&self) -> Option<(&str, u32)> {
        let i = self.focus()?;
        let data = &self.model.data;
        let record = data.records().get(i)?;
        if record.kind() != NOTE {
            return None;
        }
        Some((data.id(i)?, record.number()))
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
        (self.focus_note()?.0 == id.as_str()).then_some((i, title.as_str()))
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

    /// True while the pointer drags a note or the view.
    pub(crate) fn dragging(&self) -> bool {
        self.drag.is_some()
    }

    pub(crate) fn node_at(&self, at: (f32, f32)) -> Option<usize> {
        hit(&self.model, self.place(at), self.floor)
    }

    /// Where a view point falls in the graph.
    pub(crate) fn place(&self, at: (f32, f32)) -> (f32, f32) {
        let camera = self.model.camera;
        let centre = (self.size.0 / 2.0, self.size.1 / 2.0);
        (
            (at.0 - centre.0 - camera.pan.0) / camera.zoom,
            (at.1 - centre.1 - camera.pan.1) / camera.zoom,
        )
    }

    /// Zooms so that what is under `at` stays under it.
    pub(crate) fn zoom_at(&mut self, factor: f32, at: (f32, f32)) {
        let held = self.place(at);
        let centre = (self.size.0 / 2.0, self.size.1 / 2.0);
        let camera = &mut self.model.camera;
        camera.zoom = (camera.zoom * factor).clamp(0.01, 6.0);
        camera.pan = (
            at.0 - centre.0 - held.0 * camera.zoom,
            at.1 - centre.1 - held.1 * camera.zoom,
        );
        camera.follows = false;
    }

    fn down(&mut self, at: (f32, f32)) {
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
    fn moved(&mut self, at: (f32, f32)) -> bool {
        let place = self.place(at);
        match &mut self.drag {
            Some(Drag::Node { i, from, moved }) => {
                let off = (at.0 - from.0).hypot(at.1 - from.1);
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
                self.model.camera.pan = (pan.0 + at.0 - from.0, pan.1 + at.1 - from.1);
                self.model.camera.follows = false;
                true
            }
            None => {
                let hovered = self.node_at(at);
                std::mem::replace(&mut self.hovered, hovered) != hovered
            }
        }
    }

    fn up(&mut self, at: (f32, f32)) {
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

    fn leave(&mut self) {
        if self.drag.is_none() {
            self.hovered = None;
        }
    }
}
