//! Where notes added to a laid-out graph go, and which part of it moves.

use super::solve::aside;
use super::Csr;

/// Gives every note without a place one beside its placed neighbours, and
/// lists the notes that should move: those and whoever links to them. Empty when
/// there is nothing new, or too much for the rest to stand still.
pub(crate) fn settle_in(start: &mut [[f32; 2]], links: &[[u32; 2]], link: f32) -> Vec<u32> {
    let known = |p: [f32; 2]| p[0].is_finite() && p[1].is_finite();
    let new: Vec<bool> = start.iter().map(|&p| !known(p)).collect();
    let count = new.iter().filter(|&&n| n).count();
    if count == 0 {
        return Vec::new();
    }
    let graph = Csr::new(start.len(), start.len(), links, |i| i);
    // Outward from the placed ones, so a chain of new notes finds its way.
    for _ in 0..4 {
        for i in 0..start.len() {
            if known(start[i]) {
                continue;
            }
            let (mut x, mut y, mut around) = (0.0, 0.0, 0.0f32);
            for &j in graph.of(i) {
                let p = start[j as usize];
                if known(p) {
                    (x, y, around) = (x + p[0], y + p[1], around + 1.0);
                }
            }
            if around > 0.0 {
                let off = aside(i, link * 0.6);
                start[i] = [x / around + off[0], y / around + off[1]];
            }
        }
    }
    // What links to nothing placed goes outside the rest.
    let edge = start
        .iter()
        .filter(|&&p| known(p))
        .fold(0.0f32, |m, p| m.max(p[0].hypot(p[1])));
    for (outside, p) in start.iter_mut().filter(|p| !known(**p)).enumerate() {
        *p = aside(outside, edge + link + link * (outside as f32).sqrt() / 3.0);
    }
    // Too much is new for the rest to stand still.
    if count * 4 > start.len() {
        return Vec::new();
    }
    let mut free = new.clone();
    for (i, _) in new.iter().enumerate().filter(|n| *n.1) {
        graph.of(i).iter().for_each(|&j| free[j as usize] = true);
    }
    (0..free.len() as u32)
        .filter(|&i| free[i as usize])
        .collect()
}
