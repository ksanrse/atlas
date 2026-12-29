//! The strays: notes without a link, and the little pieces cut off from a
//! graph that is mostly one. The forces would only drive them far out, and
//! merging cannot make the single ones fewer, so they are left out and stood
//! close around the rest (`ring`).

use std::f32::consts::{PI, TAU};

use super::ring;

/// The largest piece that counts as a stray.
const PIECE: u32 = 8;
/// Calls between two placings while the linked part still moves.
const EVERY: u32 = 8;
/// The share of the way to its new place a stray makes in a call.
const EASE: f32 = 0.06;
/// The most of its distance from the middle a stray covers in a call.
const STRIDE: f32 = 0.02;
/// Nearer than this, all the strays have arrived.
const ARRIVED: f32 = 0.5;

pub(crate) struct Lone {
    /// The notes, in ascending order.
    ids: Vec<u32>,
    at: Vec<[f32; 2]>,
    /// The order they are stood in, those of one piece in a row.
    turn: Vec<u32>,
    /// Those a person put somewhere: they stay there.
    put: Vec<(usize, [f32; 2])>,
    /// Their places were given, so none is chosen here.
    given: bool,
    calls: u32,
    /// The closest and widest the dots may stand.
    cell: (f32, f32),
    /// Where they are on their way to after new forces; empty when they stand.
    to: Vec<[f32; 2]>,
}

/// The first note of each piece, found by following the links.
fn root(parent: &mut [u32], mut i: u32) -> u32 {
    while parent[i as usize] != i {
        parent[i as usize] = parent[parent[i as usize] as usize];
        i = parent[i as usize];
    }
    i
}

impl Lone {
    /// The strays among the notes of `start`, or nothing when there are none
    /// or nothing else. `keep` leaves them where `start` has them.
    pub(crate) fn find(
        start: &[[f32; 2]],
        links: &[[u32; 2]],
        keep: bool,
        cell: (f32, f32),
    ) -> Option<Self> {
        let notes = start.len();
        let mut parent: Vec<u32> = (0..notes as u32).collect();
        for &[a, b] in links {
            if (a as usize) < notes && (b as usize) < notes {
                let (a, b) = (root(&mut parent, a), root(&mut parent, b));
                parent[a.max(b) as usize] = a.min(b);
            }
        }
        let mut size = vec![0u32; notes];
        for i in 0..notes as u32 {
            size[root(&mut parent, i) as usize] += 1;
        }
        // Small pieces are strays only beside one that holds most of the rest.
        let linked: u32 = size.iter().filter(|&&s| s > 1).sum();
        let most = size.iter().copied().max().unwrap_or(0);
        let small = if most > linked / 2 { PIECE } else { 1 };
        let ids: Vec<u32> = (0..notes as u32)
            .filter(|&i| {
                size[root(&mut parent, i) as usize] <= small.min(most.saturating_sub(1)).max(1)
            })
            .collect();
        if ids.is_empty() || ids.len() == notes {
            return None;
        }
        let mut turn: Vec<u32> = (0..ids.len() as u32).collect();
        turn.sort_by_key(|&k| root(&mut parent, ids[k as usize]));
        let at = match keep {
            true => ids.iter().map(|&i| start[i as usize]).collect(),
            false => vec![[0.0; 2]; ids.len()],
        };
        Some(Self {
            given: keep,
            ids,
            at,
            turn,
            put: Vec::new(),
            calls: 0,
            cell,
            to: Vec::new(),
        })
    }

    /// The strays, in ascending order.
    pub(crate) fn ids(&self) -> &[u32] {
        &self.ids
    }

    /// The forces changed: the strays walk to new places around the rest, but
    /// for those a person put somewhere.
    pub(crate) fn again(&mut self, cell: (f32, f32)) {
        self.given = false;
        self.cell = cell;
        self.calls = 0;
        self.to.clone_from(&self.at);
    }

    /// Whether they are still on their way.
    pub(crate) fn moving(&self) -> bool {
        !self.to.is_empty()
    }

    pub(crate) fn put(&mut self, note: usize, at: [f32; 2]) {
        if let Ok(k) = self.ids.binary_search(&(note as u32)) {
            self.put.retain(|p| p.0 != k);
            self.put.push((k, at));
        }
    }

    /// Writes the lone notes into `into`, which already holds the linked ones.
    /// `last`: the linked ones stand still, so the places must match them.
    pub(crate) fn write(&mut self, into: &mut [[f32; 2]], last: bool) {
        if !self.given && (last || self.calls.is_multiple_of(EVERY)) {
            let mut around = std::mem::take(&mut self.to);
            if around.is_empty() {
                around = std::mem::take(&mut self.at);
                self.surround(into, &mut around);
                self.at = around;
            } else {
                self.surround(into, &mut around);
                self.to = nearest(&self.at, around);
            }
        }
        self.calls += 1;
        if self.moving() {
            self.walk(last);
        }
        for &(k, at) in &self.put {
            self.at[k] = at;
        }
        for (&i, &at) in self.ids.iter().zip(&self.at) {
            into[i as usize] = at;
        }
    }

    /// One step toward the new places, round the middle and not across it.
    fn walk(&mut self, last: bool) {
        let middle = mean(&self.to);
        let mut far = 0.0f32;
        for (at, to) in self.at.iter_mut().zip(&self.to) {
            let off = (to[0] - at[0]).hypot(to[1] - at[1]);
            far = far.max(off);
            let (from, turn) = polar(*at, middle);
            let (reach, end) = polar(*to, middle);
            let round = (end - turn + PI).rem_euclid(TAU) - PI;
            let share = EASE.min(reach.max(1.0) * STRIDE / off.max(f32::MIN_POSITIVE));
            let (r, a) = (from + (reach - from) * share, turn + round * share);
            *at = [middle[0] + r * a.cos(), middle[1] + r * a.sin()];
        }
        if last && far < ARRIVED {
            self.at = std::mem::take(&mut self.to);
        }
    }

    fn surround(&self, places: &[[f32; 2]], into: &mut [[f32; 2]]) {
        let linked = || {
            let mut lone = self.ids.iter().peekable();
            places
                .iter()
                .enumerate()
                .filter(move |&(i, _)| lone.next_if(|&&l| l as usize == i).is_none())
                .map(|(_, &p)| p)
        };
        ring::surround(linked, &self.turn, into, self.cell);
    }
}

fn mean(places: &[[f32; 2]]) -> [f32; 2] {
    let sum = places.iter().fold([0.0f64; 2], |s, p| {
        [s[0] + f64::from(p[0]), s[1] + f64::from(p[1])]
    });
    sum.map(|s| (s / places.len().max(1) as f64) as f32)
}

/// How far from the middle a place is, and which way.
fn polar(at: [f32; 2], middle: [f32; 2]) -> (f32, f32) {
    let (x, y) = (at[0] - middle[0], at[1] - middle[1]);
    (x.hypot(y), y.atan2(x))
}

/// Shares the places of `spots` out so that each stray goes to one close to
/// where it stands: both are taken in turn round the middle, in each short arc
/// from the inside out, and two that would do better the other way round trade
/// places. The rows alone would send them all round the ring as soon as one
/// row holds a dot more.
fn nearest(at: &[[f32; 2]], spots: Vec<[f32; 2]>) -> Vec<[f32; 2]> {
    let middle = mean(&spots);
    let round = |places: &[[f32; 2]]| {
        let mut round: Vec<(f32, f32, u32)> = (0..places.len())
            .map(|i| {
                let (far, turn) = polar(places[i], middle);
                (turn, far, i as u32)
            })
            .collect();
        round.sort_by(|a, b| a.0.total_cmp(&b.0));
        round
    };
    let (mut strays, mut free) = (round(at), round(&spots));
    let off = |stray: u32, spot: u32| {
        let (a, b) = (at[stray as usize], spots[spot as usize]);
        (a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)
    };
    // The turn is cut open somewhere: a dot may have crossed the cut.
    let count = free.len();
    let sum = |shift: usize| -> f32 {
        let pairs = strays.iter().zip(free.iter().cycle().skip(shift));
        pairs.map(|(a, b)| off(a.2, b.2)).sum()
    };
    let shift = (0..count.min(4))
        .flat_map(|k| [k, (count - k) % count])
        .min_by(|&a, &b| sum(a).total_cmp(&sum(b)));
    free.rotate_left(shift.unwrap_or(0));
    let arc = ((count as f32).sqrt() / 2.0).ceil().clamp(4.0, 16.0) as usize;
    let mut to = spots.clone();
    for (strays, free) in strays.chunks_mut(arc).zip(free.chunks_mut(arc)) {
        strays.sort_by(|a, b| a.1.total_cmp(&b.1));
        free.sort_by(|a, b| a.1.total_cmp(&b.1));
        for _ in 0..2 {
            for i in 1..strays.len() {
                for j in 0..i {
                    let (a, b) = (strays[i].2, strays[j].2);
                    if off(a, free[j].2) + off(b, free[i].2) < off(a, free[i].2) + off(b, free[j].2)
                    {
                        free.swap(i, j);
                    }
                }
            }
        }
        for (stray, spot) in strays.iter().zip(free.iter()) {
            to[stray.2 as usize] = spots[spot.2 as usize];
        }
    }
    to
}
