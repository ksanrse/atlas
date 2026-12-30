//! What a frame of the instanced graph looks like: the uniform the shader
//! reads, worked out from the camera, the theme and the size of the graph.

use super::graph_data::KINDS;
use super::graph_model::Camera;
use super::graph_paint::Colors;

/// Mirrors `View` in `graph.wgsl`.
#[repr(C)]
#[derive(Clone, Copy, PartialEq, bytemuck::Pod, bytemuck::Zeroable)]
pub(crate) struct View {
    background: [f32; 4],
    muted: [f32; 4],
    foreground: [f32; 4],
    accent: [f32; 4],
    /// A node's own colour, by its kind.
    kinds: [[f32; 4]; KINDS],
    pub(crate) size: [f32; 2],
    pan: [f32; 2],
    zoom: f32,
    floor_radius: f32,
    pub(crate) scale: f32,
    width: f32,
    ink: f32,
    long: f32,
    cut: f32,
    /// The node pointed at, plus one; zero when there is none.
    pub(crate) focused: u32,
    /// How many edges each one gathered so far stands for.
    pub(crate) share: f32,
    /// How far the view is too crowded to tell nodes apart, 0 to 1.
    pub(crate) dense: f32,
    /// The edges a culling pass looks through.
    pub(crate) first: u32,
    pub(crate) last: u32,
    /// Pixels of the edges' sum in a logical one.
    pub(crate) fine: f32,
    /// The smallest radius * 256 of the biggest nodes.
    pub(crate) hub: u32,
    /// How strongly the links are drawn, 0 to 1.
    pub(crate) links: f32,
    unused: u32,
}

/// The smallest radius on screen of a node with no links: smaller the more
/// nodes there are to fit in the box.
pub(crate) fn floor_radius(size: (f32, f32), nodes: usize) -> f32 {
    (0.55 * (size.0 * size.1 * 0.6 / nodes.max(1) as f32).sqrt()).clamp(1.5, 3.5)
}

fn colour(hex: u32) -> [f32; 4] {
    let part = |shift: u32| f32::from((hex >> shift) as u8) / 255.0;
    [part(16), part(8), part(0), 1.0]
}

pub(crate) struct Sight {
    pub(crate) camera: Camera,
    pub(crate) colors: Colors,
    pub(crate) size: (f32, f32),
    pub(crate) scale: f32,
    pub(crate) focus: Option<usize>,
    pub(crate) nodes: usize,
    pub(crate) edges: usize,
    /// The share of the graph in sight.
    pub(crate) seen: f32,
    /// The usual distance between neighbouring nodes, in graph units.
    pub(crate) spacing: f32,
    /// How strongly the links are drawn, 0 to 1.
    pub(crate) links: f32,
}

impl View {
    pub(crate) fn background(&self) -> [f32; 4] {
        self.background
    }

    /// The view as the gathered edges see it: neither pointing nor the links'
    /// fading moves them.
    pub(crate) fn unfocused(self) -> Self {
        Self {
            focused: 0,
            links: 1.0,
            ..self
        }
    }

    pub(crate) fn new(sight: &Sight) -> Self {
        let Sight { camera, colors, .. } = *sight;
        // A few edges are drawn strong; the more there are, the lighter each.
        // What counts is how many are in sight.
        let crowd = ((sight.edges as f32 * sight.seen).max(1.0) / 2000.0)
            .max(1.0)
            .sqrt();
        let reach = (10.0 / crowd).clamp(1.0, 10.0);
        // Edges add up in a texture of their own; the sum is pressed into a
        // shade, so no number of them turns into a slab.
        let ink = (2.4 / crowd).clamp(0.3, 2.4);
        let floor = floor_radius(sight.size, sight.nodes);
        // Dots closer than a few points to each other make a plate.
        let apart = ((sight.spacing * camera.zoom - 4.0) / 5.0).clamp(0.0, 1.0);
        let dense = 1.0 - apart * apart * (3.0 - 2.0 * apart);
        // A crowd of edges is a haze: half the pixels show it as well.
        let fine = if dense > 0.5 {
            sight.scale / 2.0
        } else {
            sight.scale
        };
        Self {
            background: colour(colors.background),
            muted: colour(colors.muted),
            foreground: colour(colors.foreground),
            accent: colour(colors.accent),
            kinds: colors.kinds.map(colour),
            size: [sight.size.0, sight.size.1],
            pan: [camera.pan.0, camera.pan.1],
            zoom: camera.zoom,
            floor_radius: floor,
            scale: sight.scale,
            width: 1.0,
            ink,
            long: 90.0 * reach,
            cut: 700.0,
            focused: sight.focus.map_or(0, |i| i as u32 + 1),
            share: 1.0,
            dense,
            first: 0,
            last: 0,
            fine,
            hub: 0,
            links: sight.links,
            unused: 0,
        }
    }
}
