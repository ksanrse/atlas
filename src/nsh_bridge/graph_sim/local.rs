//! A few nodes move and the rest stand: a note being dragged, or notes and
//! links just added. A tick costs what the moving ones cost, whatever the size
//! of the graph. The others still push them away, through a tree built over
//! everything.

use std::sync::Arc;

use rayon::prelude::*;

use super::cooling::{Cooling, Heat};
use super::forces::Field;
use super::solve::Schedule;
use super::tree::Tree;
use super::{spring, step, Params};

/// Ticks between two builds of the tree, which the moving nodes drift from.
const REBUILD: u32 = 64;
/// How many nodes a drag sets moving beyond the dragged one's own neighbours.
const NEAR: usize = 2000;

/// The nodes a change at `seeds` can move: they, everything linked to them,
/// and, while there is room, what is linked to those.
pub(crate) fn neighbourhood(n: usize, links: &[[u32; 2]], seeds: &[u32]) -> Vec<u32> {
    let mut marked = vec![false; n];
    let mut found = Vec::new();
    let mut take = |i: u32, marked: &mut [bool]| {
        if marked.get(i as usize) == Some(&false) {
            marked[i as usize] = true;
            found.push(i);
        }
    };
    seeds.iter().for_each(|&s| take(s, &mut marked));
    for hop in 0..2 {
        let from = marked.clone();
        let mut room = if hop == 0 { n } else { NEAR };
        for &[a, b] in links {
            for (near, far) in [(a, b), (b, a)] {
                let new = marked.get(far as usize) == Some(&false);
                if room > 0 && new && from.get(near as usize) == Some(&true) {
                    take(far, &mut marked);
                    room -= 1;
                }
            }
        }
    }
    found
}

pub(crate) struct Local {
    params: Params,
    /// Every node's place; only the free ones change.
    pub(crate) pos: Vec<[f32; 2]>,
    free: Vec<u32>,
    vel: Vec<[f32; 2]>,
    /// The links of `free[k]` are `to[at[k]..at[k + 1]]`: the other end and
    /// how many links that one has.
    at: Vec<u32>,
    to: Vec<[u32; 2]>,
    tree: Tree,
    since_built: u32,
    radius: Arc<[f32]>,
    /// The dragged node and where it is held.
    held: Option<(usize, [f32; 2])>,
    cooling: Cooling,
}

impl Local {
    /// `free` names each moving node once; `pos` places every node. They move
    /// from `alpha` until they rest; with 0, not before one is held.
    pub(crate) fn new(
        params: Params,
        pos: Vec<[f32; 2]>,
        radius: Arc<[f32]>,
        links: &[[u32; 2]],
        free: Vec<u32>,
        alpha: f32,
    ) -> Self {
        let n = pos.len();
        let real = |l: &&[u32; 2]| l[0] != l[1] && (l[0] as usize) < n && (l[1] as usize) < n;
        let mut degree = vec![0u32; n];
        for &end in links.iter().filter(real).flatten() {
            degree[end as usize] += 1;
        }
        let mut slot = vec![u32::MAX; n];
        let mut at = Vec::with_capacity(free.len() + 1);
        let mut sum = 0;
        for (k, &i) in free.iter().enumerate() {
            slot[i as usize] = k as u32;
            at.push(sum);
            sum += degree[i as usize];
        }
        at.push(sum);
        let mut fill = at.clone();
        let mut to = vec![[0; 2]; sum as usize];
        for &[a, b] in links.iter().filter(real) {
            for (own, other) in [(a, b), (b, a)] {
                let k = slot[own as usize] as usize;
                if let Some(next) = fill.get_mut(k) {
                    to[*next as usize] = [other, degree[other as usize]];
                    *next += 1;
                }
            }
        }
        let vel = vec![[0.0; 2]; free.len()];
        Self {
            params,
            pos,
            free,
            vel,
            at,
            to,
            tree: Tree::default(),
            since_built: 0,
            radius,
            held: None,
            cooling: {
                let mut cooling = Cooling::default();
                cooling.heat(Heat {
                    alpha,
                    ticks: Schedule::default().full.ticks,
                });
                cooling
            },
        }
    }

    pub(crate) fn free(&self) -> &[u32] {
        &self.free
    }

    pub(crate) fn running(&self) -> bool {
        self.cooling.running()
    }

    /// Holds a node at a place; false when it is not one of the free ones.
    pub(crate) fn pin(&mut self, i: usize, at: [f32; 2]) -> bool {
        let free = self.free.iter().any(|&f| f as usize == i);
        if free {
            self.held = Some((i, at));
            self.cooling.warm();
        }
        free
    }

    pub(crate) fn release(&mut self, i: usize) {
        if self.held.is_some_and(|h| h.0 == i) {
            self.held = None;
        }
        self.cooling.let_cool();
    }

    pub(crate) fn tick(&mut self) {
        if !self.running() || self.free.is_empty() {
            self.cooling.alpha = 0.0;
            return;
        }
        self.cooling.step();
        let (alpha, held) = (self.cooling.alpha, self.held);
        if let Some((i, at)) = held {
            self.pos[i] = at;
        }
        if self.since_built == 0 {
            self.tree.build(&self.pos, &[]);
        }
        self.since_built = (self.since_built + 1) % REBUILD;
        let (p, pos, at, to) = (self.params, &self.pos, &self.at, &self.to);
        let radius = &self.radius[..];
        let field = Field::new(&self.tree, pos, &[], Some(radius), &p, alpha);
        self.vel
            .par_iter_mut()
            .zip(self.free.par_iter())
            .enumerate()
            .with_min_len(16)
            .for_each(|(k, (v, &i))| {
                let i = i as usize;
                let here = pos[i];
                let own = &to[at[k] as usize..at[k + 1] as usize];
                let pull = own.iter().fold(
                    [-here[0] * p.gravity * alpha, -here[1] * p.gravity * alpha],
                    |sum, &[j, others]| {
                        let j = j as usize;
                        let rest = p.link_distance + (radius[i] + radius[j]) * 0.5;
                        let [x, y] =
                            spring(here, pos[j], rest, own.len() as f32, others as f32, alpha);
                        [sum[0] + x, sum[1] + y]
                    },
                );
                let push = field.on(i);
                v[0] += pull[0] + push[0];
                v[1] += pull[1] + push[1];
            });
        let mut moved = 0.0;
        for (v, &i) in self.vel.iter_mut().zip(&self.free) {
            if held.is_some_and(|h| h.0 == i as usize) {
                *v = [0.0; 2];
            } else {
                moved += step(&mut self.pos[i as usize], v, &p);
            }
        }
        let calm = p.link_distance * Schedule::default().rest;
        if self.cooling.resting(moved / self.free.len() as f32, calm) {
            self.cooling.alpha = 0.0;
        }
    }
}
