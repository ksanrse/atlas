//! Which node is under the pointer. One pass over the places with nothing kept
//! aside: it takes under a millisecond for a million, and the places move with
//! every step of the layout.

use super::graph_model::Model;
use super::graph_paint::{largest_radius, screen_radius};

/// How far outside its dot a node is still taken, in logical pixels.
const SLACK: f32 = 3.0;

/// The node nearest to `at`, a point in graph units, among those whose dots
/// reach it.
pub(crate) fn hit(model: &Model, at: (f32, f32), floor: f32) -> Option<usize> {
    let zoom = model.camera.zoom;
    // No dot reaches farther than the largest one: most nodes are passed by
    // at the cost of a comparison.
    let reach = (largest_radius(zoom, floor) + SLACK) / zoom;
    let mut best = None;
    let mut nearest = f32::INFINITY;
    for (i, &[x, y]) in model.positions.iter().enumerate() {
        let across = x - at.0;
        if across.abs() > reach {
            continue;
        }
        let down = y - at.1;
        let square = across * across + down * down;
        if square < nearest && square.sqrt() * zoom <= screen_radius(model, i, floor) + SLACK {
            (best, nearest) = (Some(i), square);
        }
    }
    best
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What the pass has to find: every node measured, none passed by early,
    /// and of equally near ones the first.
    fn full(model: &Model, at: (f32, f32), floor: f32) -> Option<usize> {
        let zoom = model.camera.zoom;
        model
            .positions
            .iter()
            .map(|&[x, y]| (x - at.0) * (x - at.0) + (y - at.1) * (y - at.1))
            .enumerate()
            .filter(|&(i, square)| square.sqrt() * zoom <= screen_radius(model, i, floor) + SLACK)
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(i, _)| i)
    }

    #[test]
    fn the_nearest_dot_that_reaches_the_point() {
        let mut model = Model::default();
        model.positions = vec![[0.0, 0.0], [14.0, 0.0], [100.0, 0.0], [f32::NAN, 0.0]];
        model.radius = vec![6 * 256, 6 * 256, 20 * 256, 6 * 256];
        assert_eq!(hit(&model, (1.0, 0.0), 0.0), Some(0));
        assert_eq!(hit(&model, (8.0, 0.0), 0.0), Some(1));
        assert_eq!(hit(&model, (122.0, 0.0), 0.0), Some(2));
        assert_eq!(hit(&model, (40.0, 0.0), 0.0), None);
    }

    /// Among overlapping and coinciding dots, close by and far away.
    #[test]
    fn the_pass_takes_what_measuring_every_node_takes() {
        let mut state = 0x2545_f491_4f6c_dd1d_u64;
        let mut random = move |below: u64| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state % below
        };
        let mut model = Model::default();
        // Whole coordinates, a few hundred of them taken twice over.
        model.positions = (0..4000)
            .map(|_| [random(1600) as f32, random(1600) as f32])
            .collect();
        model.positions.extend_from_within(..300);
        model.radius = (0..model.positions.len())
            .map(|_| (6 + random(15)) as u16 * 256)
            .collect();
        let mut found = 0;
        for zoom in [0.02, 0.3, 1.0, 6.0] {
            model.camera.zoom = zoom;
            for floor in [0.0, 1.2] {
                for round in 0..2000 {
                    let at = if round % 2 == 0 {
                        (random(1800) as f32 - 100.0, random(1800) as f32 - 100.0)
                    } else {
                        model.positions[random(4300) as usize].into()
                    };
                    let all = full(&model, at, floor);
                    assert_eq!(hit(&model, at, floor), all, "{at:?} {zoom}");
                    found += u32::from(all.is_some());
                }
            }
        }
        assert!(found > 8000, "{found}");
    }
}
