//! What the drawing of the note graph needs of the geometry: the colours,
//! where a note falls in the view, how large it is, and the name of the note
//! pointed at.

use super::graph_data::{KINDS, KIND_NAMES};
use super::graph_model::Model;

/// The most characters of a title the graph shows.
const CAPTION: usize = 60;
/// The height of the caption's line, in points.
const LINE: f32 = 16.0;
/// The font size the screen draws the caption with.
const FONT: f32 = 12.0;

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

/// The room left free around the framed graph: the page's own bar lies over the
/// top of the view (`ui/page-bar.tsx`).
const ABOVE: f32 = 64.0;
const AROUND: f32 = 40.0;

/// Where a place of the graph falls in the view.
pub(crate) fn on_screen(model: &Model, size: (f32, f32), at: [f32; 2]) -> (f32, f32) {
    let camera = model.camera;
    (
        size.0 / 2.0 + at[0] * camera.zoom + camera.pan.0,
        size.1 / 2.0 + at[1] * camera.zoom + camera.pan.1,
    )
}

/// Frames the whole graph while the person has not moved the view.
pub(crate) fn fit(model: &mut Model, size: (f32, f32)) {
    if !model.camera.follows || model.positions.is_empty() {
        return;
    }
    let (low, high) = model.extent;
    let room = |side: f32, span: f32| side.max(40.0) / span.max(1.0);
    let zoom = room(size.0 - AROUND * 2.0, high[0] - low[0])
        .min(room(size.1 - ABOVE - AROUND, high[1] - low[1]))
        .min(model.camera.closest.unwrap_or(1.5));
    model.camera.zoom = zoom;
    model.camera.pan = (
        -(low[0] + high[0]) / 2.0 * zoom,
        (ABOVE - AROUND) / 2.0 - (low[1] + high[1]) / 2.0 * zoom,
    );
}

/// The radius a node is drawn and pressed with. `floor` is the surface's
/// smallest radius (`graph.wgsl`, `dot_vs`).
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

/// Where the screen puts the caption of node `i`: its left and top corner in
/// points, under the note and whole even when the note stands at the edge.
/// The screen shapes the text itself, so its width is measured here by the
/// same mean the eye is used to: a point of error moves the caption by half.
pub(crate) fn caption_place(
    model: &Model,
    i: usize,
    text: &str,
    floor: f32,
    size: (f32, f32),
) -> (f32, f32) {
    let at = on_screen(model, size, model.positions[i]);
    let width = text_width(text);
    // Under the note, and whole even when the note stands at the edge.
    let margin = 8.0;
    let right = size.0 - width - margin;
    let left = (at.0 - width / 2.0).min(right).max(margin);
    let top = (at.1 + screen_radius(model, i, floor) + 2.0).min(size.1 - LINE - margin);
    (left, top)
}

/// Roughly how wide `text` is in points at [`FONT`], for centering and the
/// edge margin.
fn text_width(text: &str) -> f32 {
    let em: f32 = text
        .chars()
        .map(|c| match c {
            ' ' | '.' | ',' | ':' | ';' | '!' | '|' | '\'' | 'i' | 'l' | 'I' | '1' => 0.28,
            '·' => 0.4,
            '…' => 0.9,
            'm' | 'w' | 'M' | 'W' | 'Ж' | 'Ш' | 'Щ' | 'Ю' | 'Ф' | 'Ы' => 0.85,
            c if c.is_uppercase() => 0.66,
            _ => 0.54,
        })
        .sum();
    em * FONT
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

    #[test]
    fn a_caption_stays_inside_the_view() {
        let mut model = Model::default();
        model.positions = vec![[0.0, 0.0]];
        model.radius = vec![6 * 256];
        model.camera.follows = false;
        model.camera.zoom = 1.0;
        let title = "очень длинное имя заметки · Заметка";
        let (x, y) = caption_place(&model, 0, title, 0.0, (200.0, 100.0));
        assert!(x >= 8.0);
        assert!(y <= 100.0 - LINE - 8.0);
        let (x, _) = caption_place(&model, 0, title, 0.0, (20.0, 10.0));
        assert_eq!(x, 8.0);
    }
}
