//! What both drawings of the note graph share: the colours, where a note
//! falls in the window, how large it is, and the name of the note pointed at
//! in the system's text.

use gpui::{
    point, px, rgb, App, Bounds, Hsla, Pixels, Point, SharedString, TextAlign, TextRun, Window,
};

use super::graph_data::{KINDS, KIND_NAMES, NOTE};
use super::graph_model::Model;

/// The most characters of a title the graph shows.
const CAPTION: usize = 60;
const LINE: Pixels = px(16.0);

#[derive(Clone, Copy, PartialEq)]
pub(crate) struct Colors {
    pub(crate) background: u32,
    pub(crate) foreground: u32,
    pub(crate) muted: u32,
    pub(crate) accent: u32,
    /// A node's own colour, by its kind.
    pub(crate) kinds: [u32; KINDS],
}

impl Default for Colors {
    fn default() -> Self {
        Self {
            background: 0x1e1e1e,
            foreground: 0xeeeeee,
            muted: 0x888888,
            accent: 0x7c8cf8,
            kinds: [0x888888; KINDS],
        }
    }
}

pub(super) fn tint(hex: u32, alpha: f32) -> Hsla {
    let mut color: Hsla = rgb(hex).into();
    color.a = alpha;
    color
}

/// Where a place of the graph falls in the window.
pub(crate) fn on_screen(model: &Model, bounds: Bounds<Pixels>, at: [f32; 2]) -> Point<Pixels> {
    let camera = model.camera;
    bounds.center()
        + point(
            px(at[0] * camera.zoom + camera.pan.0),
            px(at[1] * camera.zoom + camera.pan.1),
        )
}

/// Frames the whole graph while the person has not moved the view.
pub(crate) fn fit(model: &mut Model, bounds: Bounds<Pixels>) {
    if !model.camera.follows || model.positions.is_empty() {
        return;
    }
    let (low, high) = model.extent;
    let room = |side: Pixels, span: f32| (f32::from(side) - 80.0).max(40.0) / span.max(1.0);
    let zoom = room(bounds.size.width, high[0] - low[0])
        .min(room(bounds.size.height, high[1] - low[1]))
        .min(1.5);
    model.camera.zoom = zoom;
    model.camera.pan = (
        -(low[0] + high[0]) / 2.0 * zoom,
        -(low[1] + high[1]) / 2.0 * zoom,
    );
}

/// The radius a node is drawn and pressed with. `floor` is the surface's
/// smallest radius (`graph.wgsl`, `dot_vs`), zero while GPUI paints.
pub(crate) fn screen_radius(model: &Model, i: usize, floor: f32) -> f32 {
    dot_radius(model.radius(i), model.camera.zoom, floor)
}

/// The radius on screen of the largest node there can be: one with the most
/// links.
pub(crate) fn largest_radius(zoom: f32, floor: f32) -> f32 {
    dot_radius(20.0, zoom, floor)
}

fn dot_radius(radius: f32, zoom: f32, floor: f32) -> f32 {
    let least = if floor > 0.0 {
        floor * (radius / 6.0).sqrt()
    } else {
        1.5
    };
    (radius * zoom).max(least)
}

/// The name and kind of the one node pointed at, on a ground of its own: it lies over
/// the edges and the notes around.
#[allow(clippy::too_many_arguments, reason = "one frame's worth of context")]
pub(crate) fn caption_at(
    model: &Model,
    i: usize,
    title: &str,
    colors: Colors,
    floor: f32,
    bounds: Bounds<Pixels>,
    window: &mut Window,
    cx: &mut App,
) {
    let at = on_screen(model, bounds, model.positions[i]);
    let kind = model.data.records().get(i).map_or(NOTE, |r| r.kind());
    let text: SharedString = captioned(title, kind).into();
    let run = TextRun {
        len: text.len(),
        font: window.text_style().font(),
        color: tint(colors.foreground, 1.0),
        background_color: Some(tint(colors.background, 0.85)),
        underline: None,
        strikethrough: None,
    };
    let line = window
        .text_system()
        .shape_line(text, px(12.0), &[run], None);
    // Under the note, and whole even when the note stands at the edge.
    let margin = px(8.0);
    let right = bounds.right() - line.width - margin;
    let left = (at.x - line.width / 2.0)
        .min(right)
        .max(bounds.left() + margin);
    let top =
        (at.y + px(screen_radius(model, i, floor) + 2.0)).min(bounds.bottom() - LINE - margin);
    let origin = point(left, top);
    let _ = line.paint_background(origin, LINE, TextAlign::Left, None, window, cx);
    let _ = line.paint(origin, LINE, TextAlign::Left, None, window, cx);
}

/// What is written under the node pointed at.
pub(crate) fn captioned(title: &str, kind: u8) -> String {
    let name = KIND_NAMES[usize::from(kind) % KINDS];
    match one_line(title) {
        title if title.is_empty() => name.to_owned(),
        title => format!("{title} · {name}"),
    }
}

/// A title as the graph can show it: on one line, and cut when very long.
fn one_line(title: &str) -> String {
    let mut short: String = title
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .take(CAPTION + 1)
        .collect();
    if short.chars().count() > CAPTION {
        short.pop();
        short.pop();
        short.push('…');
    }
    short
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_title_is_shown_on_one_line_and_cut_when_long() {
        assert_eq!(one_line("а\nб"), "а б");
        assert_eq!(one_line(&"я".repeat(200)).chars().count(), CAPTION);
    }
}
