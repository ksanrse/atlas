//! The forces of the note graph: link springs, Barnes–Hut repulsion, gravity
//! toward the origin and no two dots on top of each other, in `f32`, on every
//! core given to it. A tick allocates nothing once its buffers have grown.
//!
//! Needs only std and rayon, so it can be measured outside the app.
//!
//! The force model and its default constants follow `nsh_graph::sim` of
//! nsh-graph 0.8.0 (<https://github.com/JetSquirrel/nsh-graph>), Apache-2.0;
//! its license is in `LICENSE-nsh-graph` beside this file. Changed: the code
//! here is rewritten for flat `f32` arrays, a flat Morton-ordered tree, SIMD,
//! several threads and a multilevel start.

pub(crate) mod coarse;
mod cooling;
mod forces;
pub(crate) mod local;
mod lone;
mod ring;
pub(crate) mod settle;
pub(crate) mod solve;
mod tree;

use rayon::prelude::*;

/// How many pieces of work a thread takes at once.
const GRAIN: usize = 2048;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Params {
    pub(crate) link_distance: f32,
    pub(crate) charge: f32,
    pub(crate) theta: f32,
    pub(crate) gravity: f32,
    /// Air between two dots; negative lets them overlap.
    pub(crate) padding: f32,
    pub(crate) velocity_keep: f32,
}

impl Default for Params {
    fn default() -> Self {
        Self {
            link_distance: 90.0,
            charge: 320.0,
            theta: 1.5,
            gravity: 0.04,
            padding: 22.0,
            velocity_keep: 0.6,
        }
    }
}

impl Params {
    /// The person's four forces, each held to what still gives a picture; one
    /// not given, or not a number, is the usual.
    pub(crate) fn tuned(
        link: Option<f32>,
        charge: Option<f32>,
        gravity: Option<f32>,
        padding: Option<f32>,
    ) -> Self {
        let usual = Self::default();
        let held = |given: Option<f32>, usual: f32, low: f32, high: f32| {
            given
                .filter(|n| n.is_finite())
                .map_or(usual, |n| n.clamp(low, high))
        };
        Self {
            link_distance: held(link, usual.link_distance, 30.0, 300.0),
            charge: held(charge, usual.charge, 50.0, 1500.0),
            gravity: held(gravity, usual.gravity, 0.005, 0.2),
            padding: held(padding, usual.padding, 0.0, 60.0),
            ..usual
        }
    }
}

/// Who links to whom, both ways round: the neighbours of `i` are
/// `to[at[i]..at[i + 1]]`.
pub(crate) struct Csr {
    pub(crate) at: Vec<u32>,
    pub(crate) to: Vec<u32>,
}

impl Csr {
    pub(crate) fn len(&self) -> usize {
        self.at.len() - 1
    }

    pub(crate) fn of(&self, i: usize) -> &[u32] {
        &self.to[self.at[i] as usize..self.at[i + 1] as usize]
    }

    /// Links to a note past `notes`, links of a note to itself and links of a
    /// note that is no node are left out. `number` says which of the `n` nodes
    /// each end is, or a number past them.
    pub(crate) fn new(
        n: usize,
        notes: usize,
        links: &[[u32; 2]],
        number: impl Fn(u32) -> u32,
    ) -> Self {
        let node = |note: u32| (note as usize) < notes && (number(note) as usize) < n;
        let real = |l: &&[u32; 2]| l[0] != l[1] && node(l[0]) && node(l[1]);
        let mut at = vec![0u32; n + 1];
        for &[a, b] in links.iter().filter(real) {
            at[number(a) as usize] += 1;
            at[number(b) as usize] += 1;
        }
        // Each entry becomes the end of its node's run; filling counts it down
        // to the start.
        let mut sum = 0;
        for end in &mut at {
            sum += *end;
            *end = sum;
        }
        let mut to = vec![0u32; sum as usize];
        for &[a, b] in links.iter().filter(real) {
            let (a, b) = (number(a), number(b));
            at[a as usize] -= 1;
            to[at[a as usize] as usize] = b;
            at[b as usize] -= 1;
            to[at[b as usize] as usize] = a;
        }
        Self { at, to }
    }
}

/// One graph under the forces.
pub(crate) struct Sim {
    pub(crate) params: Params,
    pub(crate) graph: Csr,
    pub(crate) pos: Vec<[f32; 2]>,
    vel: Vec<[f32; 2]>,
    radius: Vec<f32>,
    /// How many notes each node stands for; empty when each is one.
    mass: Vec<f32>,
    /// A held node stays where it was put.
    held: Vec<(u32, [f32; 2])>,
    tree: tree::Tree,
}

impl Sim {
    pub(crate) fn new(
        params: Params,
        graph: Csr,
        pos: Vec<[f32; 2]>,
        radius: Vec<f32>,
        mass: Vec<f32>,
    ) -> Self {
        let n = graph.len();
        assert!(pos.len() == n && radius.len() == n && (mass.is_empty() || mass.len() == n));
        Self {
            params,
            graph,
            pos,
            vel: vec![[0.0; 2]; n],
            radius,
            mass,
            held: Vec::new(),
            tree: tree::Tree::default(),
        }
    }

    pub(crate) fn hold(&mut self, i: usize, at: [f32; 2]) {
        if i < self.pos.len() && at[0].is_finite() && at[1].is_finite() {
            self.let_go(i);
            self.held.push((i as u32, at));
        }
    }

    pub(crate) fn let_go(&mut self, i: usize) {
        self.held.retain(|h| h.0 as usize != i);
    }

    /// One step at temperature `alpha`. Returns how far a node moved, on
    /// average.
    pub(crate) fn tick(&mut self, alpha: f32) -> f32 {
        if self.pos.is_empty() {
            return 0.0;
        }
        self.pull(alpha);
        self.tree.build(&self.pos, &self.mass);
        let dots = (self.params.padding >= 0.0).then_some(&self.radius[..]);
        forces::Field::new(&self.tree, &self.pos, &self.mass, dots, &self.params, alpha)
            .repel(&mut self.vel);
        self.advance()
    }

    /// How far the nodes are from the origin, on average.
    pub(crate) fn size(&self) -> f32 {
        let far = |p: &[f32; 2]| f64::from(p[0].hypot(p[1]));
        let sum: f64 = self.pos.par_iter().with_min_len(GRAIN).map(far).sum();
        (sum / self.pos.len().max(1) as f64) as f32
    }

    /// Link springs and gravity. Each node gathers its own pull, so no two
    /// threads write one velocity. A spring is shared so that the end with
    /// more links moves less.
    fn pull(&mut self, alpha: f32) {
        let (graph, pos, radius) = (&self.graph, &self.pos, &self.radius);
        let p = self.params;
        let gravity = p.gravity * alpha;
        self.vel
            .par_iter_mut()
            .with_min_len(GRAIN)
            .enumerate()
            .for_each(|(i, v)| {
                let at = pos[i];
                let own = graph.of(i);
                let degree = own.len() as f32;
                let (mut x, mut y) = (-at[0] * gravity, -at[1] * gravity);
                for &j in own {
                    let j = j as usize;
                    let others = (graph.at[j + 1] - graph.at[j]) as f32;
                    let rest = p.link_distance + (radius[i] + radius[j]) * 0.5;
                    let [dx, dy] = spring(at, pos[j], rest, degree, others, alpha);
                    x += dx;
                    y += dy;
                }
                v[0] += x;
                v[1] += y;
            });
    }

    fn advance(&mut self) -> f32 {
        let params = self.params;
        let moved: f64 = self
            .pos
            .par_iter_mut()
            .zip(self.vel.par_iter_mut())
            .with_min_len(GRAIN)
            .map(|(p, v)| f64::from(step(p, v, &params)))
            .sum();
        for &(i, at) in &self.held {
            self.pos[i as usize] = at;
            self.vel[i as usize] = [0.0; 2];
        }
        (moved / self.pos.len() as f64) as f32
    }
}

/// The pull of one link on the end at `at`. A link is shared so that the end
/// with more links moves less.
#[inline]
fn spring(at: [f32; 2], to: [f32; 2], rest: f32, degree: f32, others: f32, alpha: f32) -> [f32; 2] {
    let (dx, dy) = (to[0] - at[0], to[1] - at[1]);
    let l = (dx * dx + dy * dy).sqrt().max(1e-3);
    let pull = (l - rest) / l * alpha / degree.min(others) * others / (degree + others);
    [dx * pull, dy * pull]
}

/// Moves a node by its velocity, damped; returns how far it went.
#[inline]
fn step(place: &mut [f32; 2], v: &mut [f32; 2], params: &Params) -> f32 {
    // Nothing crosses more than a few links' length in one step.
    let most = params.link_distance * 4.0;
    let (mut x, mut y) = (v[0] * params.velocity_keep, v[1] * params.velocity_keep);
    let speed = (x * x + y * y).sqrt();
    if speed > most {
        x *= most / speed;
        y *= most / speed;
    }
    if !speed.is_finite() {
        (x, y) = (0.0, 0.0);
    }
    *v = [x, y];
    place[0] += x;
    place[1] += y;
    (x * x + y * y).sqrt()
}
