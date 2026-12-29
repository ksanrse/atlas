//! One frame of the note graph on the GPU: every edge a turned and stretched
//! sprite, every node a rounded quad, the name of
//! the note pointed at in the system's text.
//!
//! Edges are not GPUI paths: gpui-fast bins a path into tiles on the CPU and
//! works out the coverage of its curves per pixel, which dense graphs cannot
//! afford (p95 52 ms at 10 000 edges on an M1).

use std::collections::HashSet;

use gpui::{
    fill, point, px, quad, radians, rgb, size, App, Bounds, Hsla, Pixels, Point, SharedString,
    TextAlign, TextRun, TransformationMatrix, Window,
};

use super::graph_model::Model;

/// One pixel of ink between two clear ones, so filtering softens a turned edge.
const EDGE: &[u8] = br##"<svg xmlns="http://www.w3.org/2000/svg" width="32" height="3"><rect y="1" width="32" height="1" fill="#000"/></svg>"##;
const EDGE_KEY: &str = "atlas-graph-edge";
/// The most characters of a title the graph shows.
const CAPTION: usize = 60;
const LINE: Pixels = px(16.0);

#[derive(Clone, Copy, PartialEq)]
pub(crate) struct Colors {
    pub(crate) background: u32,
    pub(crate) foreground: u32,
    pub(crate) muted: u32,
    pub(crate) accent: u32,
}

impl Default for Colors {
    fn default() -> Self {
        Self {
            background: 0x1e1e1e,
            foreground: 0xeeeeee,
            muted: 0x888888,
            accent: 0x7c8cf8,
        }
    }
}

fn tint(hex: u32, alpha: f32) -> Hsla {
    let mut color: Hsla = rgb(hex).into();
    color.a = alpha;
    color
}

/// Where a place of the graph falls in the window.
pub(crate) fn on_screen(model: &Model, bounds: Bounds<Pixels>, at: (f32, f32)) -> Point<Pixels> {
    let camera = model.camera;
    bounds.center()
        + point(
            px(at.0 * camera.zoom + camera.pan.0),
            px(at.1 * camera.zoom + camera.pan.1),
        )
}

/// Frames the whole graph while the person has not moved the view.
pub(crate) fn fit(model: &mut Model, bounds: Bounds<Pixels>) {
    if !model.camera.follows || model.positions.is_empty() {
        return;
    }
    let (mut low, mut high) = ((f32::MAX, f32::MAX), (f32::MIN, f32::MIN));
    for &(x, y) in &model.positions {
        low = (low.0.min(x), low.1.min(y));
        high = (high.0.max(x), high.1.max(y));
    }
    let room = |side: Pixels, span: f32| (f32::from(side) - 80.0).max(40.0) / span.max(1.0);
    let zoom = room(bounds.size.width, high.0 - low.0)
        .min(room(bounds.size.height, high.1 - low.1))
        .min(1.5);
    model.camera.zoom = zoom;
    model.camera.pan = (
        -(low.0 + high.0) / 2.0 * zoom,
        -(low.1 + high.1) / 2.0 * zoom,
    );
}

/// The radius a node is drawn and pressed with.
pub(crate) fn screen_radius(model: &Model, i: usize) -> f32 {
    (model.radius[i] * model.camera.zoom).max(1.5)
}

pub(crate) fn paint(
    model: &Model,
    focus: Option<usize>,
    title: Option<&str>,
    colors: Colors,
    bounds: Bounds<Pixels>,
    window: &mut Window,
    cx: &mut App,
) {
    window.paint_quad(fill(bounds, rgb(colors.background)));
    let at: Vec<Point<Pixels>> = model
        .positions
        .iter()
        .map(|&place| on_screen(model, bounds, place))
        .collect();
    let near: HashSet<usize> = focus
        .into_iter()
        .flat_map(|f| model.neighbours[f].iter().map(|&n| n as usize).chain([f]))
        .collect();
    edges(model, focus, colors, bounds, &at, window, cx);

    window.paint_layer(bounds, |window| {
        for (i, &p) in at.iter().enumerate() {
            let r = px(screen_radius(model, i));
            let square = Bounds::new(p - point(r, r), size(r * 2.0, r * 2.0));
            if !bounds.intersects(&square) {
                continue;
            }
            let dimmed = focus.is_some() && !near.contains(&i);
            let body = if focus == Some(i) {
                tint(colors.accent, 1.0)
            } else {
                tint(colors.muted, if dimmed { 0.3 } else { 1.0 })
            };
            let border = if near.contains(&i) {
                (px(1.5), tint(colors.accent, 1.0))
            } else {
                (px(0.5), tint(colors.background, 1.0))
            };
            window.paint_quad(quad(
                square,
                r,
                body,
                border.0,
                border.1,
                Default::default(),
            ));
        }
    });
    if let (Some(i), Some(title)) = (focus, title) {
        caption(model, i, title, colors, bounds, at[i], window, cx);
    }
}

fn edges(
    model: &Model,
    focus: Option<usize>,
    colors: Colors,
    bounds: Bounds<Pixels>,
    at: &[Point<Pixels>],
    window: &mut Window,
    cx: &mut App,
) {
    let scale = window.scale_factor();
    // Every sprite starts from this box and is moved onto its edge; it has to
    // lie inside the clip, or the scene drops the sprite before moving it.
    let base = Bounds::new(bounds.origin, size(px(32.0), px(3.0)));
    let rest = bounds.origin;
    // A few edges are drawn strong; thousands of them would turn into a slab.
    let (width, strength) = if model.data.links.len() <= 2000 {
        (1.5, 0.65)
    } else {
        (1.0, 0.35)
    };
    let plain = tint(
        colors.muted,
        if focus.is_some() {
            strength * 0.4
        } else {
            strength
        },
    );
    let lit = tint(colors.accent, 0.9);
    // Lit edges go last so they lie on top.
    for lit_pass in [false, true] {
        if lit_pass && focus.is_none() {
            break;
        }
        window.paint_layer(bounds, |window| {
            for &(a, b) in &model.data.links {
                let touches = focus == Some(a as usize) || focus == Some(b as usize);
                if touches != lit_pass {
                    continue;
                }
                let (a, b) = (at[a as usize], at[b as usize]);
                let span = Bounds::from_corners(a.min(&b), a.max(&b));
                if !bounds.intersects(&span.dilate(px(1.0))) {
                    continue;
                }
                let (dx, dy) = (f32::from(b.x - a.x), f32::from(b.y - a.y));
                let turned = TransformationMatrix::unit()
                    .translate(a.scale(scale))
                    .rotate(radians(dy.atan2(dx)))
                    .scale(size(dx.hypot(dy) / 32.0, width))
                    .translate(point(px(0.0) - rest.x, px(-1.5) - rest.y).scale(scale));
                let color = if lit_pass { lit } else { plain };
                // A sprite that fails to rasterize leaves only itself out.
                let _ = window.paint_svg(base, EDGE_KEY.into(), Some(EDGE), turned, color, cx);
            }
        });
    }
}

/// The name of the one note pointed at, on a ground of its own: it lies over
/// the edges and the notes around.
#[allow(clippy::too_many_arguments, reason = "one frame's worth of context")]
fn caption(
    model: &Model,
    i: usize,
    title: &str,
    colors: Colors,
    bounds: Bounds<Pixels>,
    at: Point<Pixels>,
    window: &mut Window,
    cx: &mut App,
) {
    let text: SharedString = one_line(title).into();
    if text.is_empty() {
        return;
    }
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
    let top = (at.y + px(screen_radius(model, i) + 2.0)).min(bounds.bottom() - LINE - margin);
    let origin = point(left, top);
    let _ = line.paint_background(origin, LINE, TextAlign::Left, None, window, cx);
    let _ = line.paint(origin, LINE, TextAlign::Left, None, window, cx);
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
