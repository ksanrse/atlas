//! One frame of the note graph painted by GPUI, where the graph has no surface
//! of its own: every edge a turned and stretched sprite, every node a rounded
//! quad.
//!
//! Edges are not GPUI paths: gpui-fast bins a path into tiles on the CPU and
//! works out the coverage of its curves per pixel, which dense graphs cannot
//! afford (p95 52 ms at 10 000 edges on an M1).

use std::collections::HashSet;

use gpui::{
    fill, point, px, quad, radians, rgb, size, App, Bounds, Pixels, Point, TransformationMatrix,
    Window,
};

use super::graph_model::Model;
use super::graph_paint::{caption_at, on_screen, screen_radius, tint, Colors};
use super::graph_profile as profile;

/// One pixel of ink between two clear ones, so filtering softens a turned edge.
const EDGE: &[u8] = br##"<svg xmlns="http://www.w3.org/2000/svg" width="32" height="3"><rect y="1" width="32" height="1" fill="#000"/></svg>"##;
const EDGE_KEY: &str = "atlas-graph-edge";
#[allow(clippy::too_many_arguments, reason = "one frame's worth of context")]
pub(crate) fn paint(
    model: &Model,
    focus: Option<usize>,
    title: Option<&str>,
    colors: Colors,
    links: f32,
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
    profile::mark("transform");
    profile::cull_probe(bounds, &at, model.data.links());
    let near: HashSet<usize> = focus.map_or_else(HashSet::new, |focus| {
        // Without links there are no neighbours to light.
        let all = model.data.links().iter();
        all.filter(|_| links > 0.0)
            .filter(|link| link.contains(&(focus as u32)))
            .flatten()
            .map(|&n| n as usize)
            .chain([focus])
            .collect()
    });
    if links > 0.0 {
        edges(model, focus, colors, links, bounds, &at, window, cx);
    }
    profile::mark("edges");

    window.paint_layer(bounds, |window| {
        for (i, &p) in at.iter().enumerate() {
            let r = px(screen_radius(model, i, 0.0));
            let square = Bounds::new(p - point(r, r), size(r * 2.0, r * 2.0));
            if !bounds.intersects(&square) {
                continue;
            }
            let dimmed = focus.is_some() && !near.contains(&i);
            let body = if focus == Some(i) {
                tint(colors.accent, 1.0)
            } else {
                let kind = usize::from(model.data.records()[i].kind());
                tint(
                    colors.kinds[kind],
                    if dimmed { 1.0 - 0.7 * links } else { 1.0 },
                )
            };
            let border = if near.contains(&i) {
                let strength = if focus == Some(i) { 1.0 } else { links };
                (px(1.5), tint(colors.accent, strength))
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
    profile::mark("nodes");
    if let (Some(i), Some(title)) = (focus, title) {
        caption_at(model, i, title, colors, 0.0, bounds, window, cx);
    }
    profile::mark("captions");
}

#[allow(clippy::too_many_arguments, reason = "one frame's worth of context")]
fn edges(
    model: &Model,
    focus: Option<usize>,
    colors: Colors,
    shown: f32,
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
    let (width, strength) = if model.data.links().len() <= 2000 {
        (1.5, 0.65)
    } else {
        (1.0, 0.35)
    };
    let dim = if focus.is_some() {
        1.0 - 0.6 * shown
    } else {
        1.0
    };
    let plain = tint(colors.muted, strength * dim * shown);
    let lit = tint(colors.accent, 0.9 * shown);
    // Lit edges go last so they lie on top.
    for lit_pass in [false, true] {
        if lit_pass && focus.is_none() {
            break;
        }
        window.paint_layer(bounds, |window| {
            for &[a, b] in model.data.links().iter() {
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
