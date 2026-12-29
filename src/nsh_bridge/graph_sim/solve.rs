//! The whole way from nothing to a settled layout, one tick at a call, so the
//! thread that runs it can answer between ticks.
//!
//! A new graph is merged down level by level, the smallest level is laid out,
//! and each larger one starts where the smaller left it. A graph whose places
//! are known goes straight to the full size.

use std::sync::Arc;

use super::coarse::{coarsen, Level};
use super::lone::Lone;
use super::tree::{code, square};
use super::{Csr, Params, Sim};

/// Ticks and temperatures of one kind of level.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Heat {
    pub(crate) alpha: f32,
    pub(crate) ticks: u32,
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Schedule {
    pub(crate) smallest: Heat,
    pub(crate) middle: Heat,
    pub(crate) full: Heat,
    /// A level ends early once a node moves less than this share of a link in
    /// a tick.
    pub(crate) rest: f32,
}

impl Default for Schedule {
    fn default() -> Self {
        Self {
            smallest: Heat {
                alpha: 1.0,
                ticks: 1500,
            },
            middle: Heat {
                alpha: 1.0,
                ticks: 80,
            },
            full: Heat {
                alpha: 0.3,
                ticks: 28,
            },
            rest: 0.004,
        }
    }
}

/// The alpha below which a layout stands still.
const COLD: f32 = 0.001;
/// The alpha a drag warms the graph to.
const DRAG: f32 = 0.3;

/// The temperature of a run: `alpha` approaches `target`.
#[derive(Clone, Copy, Default)]
pub(crate) struct Cooling {
    pub(crate) alpha: f32,
    target: f32,
    decay: f32,
    ticks: u32,
    least: u32,
}

impl Cooling {
    pub(crate) fn heat(&mut self, heat: Heat) {
        self.alpha = heat.alpha;
        self.decay = decay(heat.alpha.max(COLD * 2.0), heat.ticks);
        self.ticks = 0;
        self.least = heat.ticks / 4;
    }

    /// Warms toward a drag's temperature until [`Self::let_cool`].
    pub(crate) fn warm(&mut self) {
        self.target = DRAG;
        self.decay = decay(1.0, 300);
    }

    pub(crate) fn let_cool(&mut self) {
        self.target = 0.0;
    }

    pub(crate) fn running(&self) -> bool {
        self.alpha >= COLD || self.target > 0.0
    }

    pub(crate) fn step(&mut self) {
        self.alpha += (self.target - self.alpha) * self.decay;
        self.ticks += 1;
    }

    /// True once the nodes barely move and nothing keeps them warm; `calm` is
    /// the movement below which they do.
    pub(crate) fn resting(&self, moved: f32, calm: f32) -> bool {
        self.ticks > self.least && moved < calm && self.target == 0.0
    }
}

pub(crate) struct Solver {
    params: Params,
    schedule: Schedule,
    links: Arc<[[u32; 2]]>,
    radius: Vec<f32>,
    /// Coarse levels not yet laid out, the smallest last.
    levels: Vec<Level>,
    /// For the level running: which of its nodes each note is in.
    owner: Vec<u32>,
    sim: Sim,
    /// At full size the nodes are renumbered along the curve: `number[i]` is
    /// the note that node `i` stands for. Empty while levels are coarse.
    number: Vec<u32>,
    /// The strays are not nodes here. Until full size `linked[k]`
    /// is the note that node `k` stands for and `slot` leads back; both are
    /// empty when there are no strays.
    linked: Vec<u32>,
    slot: Vec<u32>,
    lone: Option<Lone>,
    cooling: Cooling,
}

/// Which node a note is, when not every note is one.
fn at(slot: &[u32], note: u32) -> u32 {
    slot.get(note as usize).copied().unwrap_or(note)
}

/// The closest and widest the strays may stand.
fn cell(params: &Params) -> (f32, f32) {
    (12.0 + params.padding.max(0.0), params.link_distance)
}

/// Sets the strays apart: the notes that are nodes, where each of them is
/// among the nodes, and the rest.
fn split(
    params: &Params,
    start: &[[f32; 2]],
    links: &[[u32; 2]],
    alpha: f32,
) -> (Vec<u32>, Vec<u32>, Option<Lone>) {
    let Some(lone) = Lone::find(start, links, alpha < 1.0, cell(params)) else {
        return (Vec::new(), Vec::new(), None);
    };
    let mut strays = lone.ids().iter().peekable();
    let linked: Vec<u32> = (0..start.len() as u32)
        .filter(|&i| strays.next_if(|&&s| s == i).is_none())
        .collect();
    let mut slot = vec![u32::MAX; start.len()];
    for (k, &i) in linked.iter().enumerate() {
        slot[i as usize] = k as u32;
    }
    (linked, slot, Some(lone))
}

fn decay(from: f32, ticks: u32) -> f32 {
    1.0 - (COLD / from).powf(1.0 / ticks.max(1) as f32)
}

/// A small step off a shared spot, different for every `i`.
pub(super) fn aside(i: usize, far: f32) -> [f32; 2] {
    let angle = (i % 10_007) as f32 * 2.399_963;
    [far * angle.cos(), far * angle.sin()]
}

impl Solver {
    /// `start` places the notes of a graph seen before; with `alpha` 1 it is
    /// ignored and the graph is laid out from nothing. A place that is not a
    /// number marks a new note: then only the new ones and their neighbours
    /// move.
    pub(crate) fn new(
        params: Params,
        schedule: Schedule,
        start: &[[f32; 2]],
        radius: &[f32],
        links: Arc<[[u32; 2]]>,
        alpha: f32,
    ) -> Self {
        let notes = start.len();
        let (linked, slot, lone) = split(&params, start, &links, alpha);
        let radius: Vec<f32> = match lone {
            Some(_) => linked.iter().map(|&i| radius[i as usize]).collect(),
            None => radius.to_vec(),
        };
        let n = lone.as_ref().map_or(notes, |lone| notes - lone.ids().len());
        let mut levels: Vec<Level> = Vec::new();
        if alpha >= 1.0 && n > super::coarse::SMALLEST {
            let base = Csr::new(n, notes, &links, |i| at(&slot, i));
            while let Some(mut level) = match levels.last() {
                None => coarsen(&base, &[]),
                Some(below) => coarsen(&below.graph, &below.mass),
            } {
                // Two steps to a level: the levels in between would each hold
                // links and ticks for little gain.
                if let Some(next) = coarsen(&level.graph, &level.mass) {
                    let parent = level
                        .parent
                        .iter()
                        .map(|&p| next.parent[p as usize])
                        .collect();
                    level = Level { parent, ..next };
                }
                levels.push(level);
            }
        }
        let mut solver = Self {
            params,
            schedule,
            links,
            radius,
            levels,
            owner: Vec::new(),
            sim: Sim::new(
                params,
                Csr {
                    at: vec![0],
                    to: Vec::new(),
                },
                Vec::new(),
                Vec::new(),
                Vec::new(),
            ),
            number: Vec::new(),
            linked,
            slot,
            lone,
            cooling: Cooling::default(),
        };
        match solver.levels.pop() {
            Some(top) => {
                // The smallest level starts as a spiral.
                let spread = params.link_distance
                    * (top.mass.iter().sum::<f32>() / top.graph.len() as f32).sqrt()
                    / 3.0;
                let pos = (0..top.graph.len())
                    .map(|i| aside(i, spread * (i as f32 + 0.5).sqrt()))
                    .collect();
                // A graph of many separate pieces stays large here.
                let ticks = (4_000_000 / top.graph.len()) as u32;
                let smallest = Heat {
                    ticks: ticks.clamp(300, schedule.smallest.ticks.max(300)),
                    ..schedule.smallest
                };
                solver.enter(top.graph, top.mass, top.parent, pos, smallest);
            }
            None => {
                // With no coarser graph the person watches these ticks.
                let heat = if alpha >= 1.0 {
                    Heat {
                        alpha: 1.0,
                        ticks: 300,
                    }
                } else {
                    Heat {
                        alpha,
                        ticks: schedule.full.ticks,
                    }
                };
                let start = match solver.lone {
                    Some(_) => solver.linked.iter().map(|&i| start[i as usize]).collect(),
                    None => start.to_vec(),
                };
                solver.full(start, heat);
            }
        }
        solver
    }

    /// Starts a coarse level whose nodes are numbered as `graph` numbers them.
    fn enter(
        &mut self,
        graph: Csr,
        mass: Vec<f32>,
        parent: Vec<u32>,
        pos: Vec<[f32; 2]>,
        heat: Heat,
    ) {
        let n = graph.len();
        // The owner of a note here is the owner below, taken one level up.
        let notes = self.radius.len();
        if self.owner.is_empty() {
            self.owner = (0..notes as u32).collect();
            for level in &self.levels {
                self.owner
                    .iter_mut()
                    .for_each(|o| *o = level.parent[*o as usize]);
            }
            self.owner.iter_mut().for_each(|o| *o = parent[*o as usize]);
        }
        let weight = mass.iter().sum::<f32>() / n as f32;
        let params = Params {
            link_distance: self.params.link_distance * weight.sqrt(),
            padding: -1.0,
            ..self.params
        };
        // `parent` is kept for the way down.
        self.levels.push(Level {
            graph: Csr {
                at: vec![0],
                to: Vec::new(),
            },
            mass: Vec::new(),
            parent,
        });
        self.sim = Sim::new(params, graph, pos, vec![0.0; n], mass);
        self.cooling.heat(heat);
    }

    /// Goes one level down: each node starts beside the one it was part of.
    fn descend(&mut self) {
        let Some(here) = self.levels.pop() else {
            return;
        };
        let up = std::mem::take(&mut self.sim.pos);
        let far = self.params.link_distance * 0.3;
        match self.levels.pop() {
            Some(below) => {
                // `here.parent` numbers the nodes of `below`.
                let pos = here
                    .parent
                    .iter()
                    .enumerate()
                    .map(|(i, &p)| {
                        let off = aside(i, far);
                        [up[p as usize][0] + off[0], up[p as usize][1] + off[1]]
                    })
                    .collect();
                self.owner.clear();
                self.enter(
                    below.graph,
                    below.mass,
                    below.parent,
                    pos,
                    self.schedule.middle,
                );
            }
            None => {
                let pos = here
                    .parent
                    .iter()
                    .enumerate()
                    .map(|(i, &p)| {
                        let off = aside(i, far);
                        [up[p as usize][0] + off[0], up[p as usize][1] + off[1]]
                    })
                    .collect();
                self.owner = Vec::new();
                drop((here, up));
                self.full(pos, self.schedule.full);
            }
        }
    }

    /// The full graph, renumbered so that neighbours on the screen are
    /// neighbours in memory.
    fn full(&mut self, mut start: Vec<[f32; 2]>, heat: Heat) {
        let n = start.len();
        for (i, p) in start.iter_mut().enumerate() {
            if !(p[0].is_finite() && p[1].is_finite()) {
                *p = aside(i, self.params.link_distance * (i as f32 + 0.5).sqrt() / 3.0);
            }
        }
        let (low, side) = square(&start);
        let mut order: Vec<u64> = start
            .iter()
            .enumerate()
            .map(|(i, &p)| (u64::from(code(p, low, 65_535.0 / side)) << 32) | i as u64)
            .collect();
        order.sort_unstable();
        self.number = order.iter().map(|&k| k as u32).collect();
        drop(order);
        let mut to = vec![0u32; n];
        for (new, &old) in self.number.iter().enumerate() {
            to[old as usize] = new as u32;
        }
        let notes = n + self.lone.as_ref().map_or(0, |lone| lone.ids().len());
        let slot = std::mem::take(&mut self.slot);
        let graph = Csr::new(n, notes, &self.links, |i| {
            to.get(at(&slot, i) as usize).copied().unwrap_or(u32::MAX)
        });
        drop((to, slot));
        let pos = self.number.iter().map(|&i| start[i as usize]).collect();
        // The last use of the radii in the notes' own order.
        let given = std::mem::take(&mut self.radius);
        let radius = self.number.iter().map(|&i| given[i as usize]).collect();
        drop((given, start));
        let linked = std::mem::take(&mut self.linked);
        if !linked.is_empty() {
            self.number
                .iter_mut()
                .for_each(|i| *i = linked[*i as usize]);
        }
        self.sim = Sim::new(self.params, graph, pos, radius, Vec::new());
        self.cooling.heat(heat);
    }

    pub(crate) fn running(&self) -> bool {
        !self.number.is_empty() && self.cooling.running()
            || self.number.is_empty() && !self.radius.is_empty()
    }

    pub(crate) fn tick(&mut self) {
        if !self.running() {
            return;
        }
        self.cooling.step();
        let moved = self.sim.tick(self.cooling.alpha);
        let calm = self.sim.params.link_distance * self.schedule.rest;
        let resting = self.cooling.resting(moved, calm);
        if self.number.is_empty() {
            if !self.cooling.running() || resting {
                self.descend();
            }
        } else if resting {
            self.cooling.alpha = 0.0;
        }
    }

    /// Writes where each note stands, in the notes' own numbering.
    pub(crate) fn places(&mut self, into: &mut [[f32; 2]]) {
        if self.number.is_empty() {
            for (i, &o) in self.owner.iter().enumerate() {
                let off = aside(i, self.params.link_distance * 0.4);
                let here = self.sim.pos[o as usize];
                let note = self.linked.get(i).map_or(i, |&note| note as usize);
                into[note] = [here[0] + off[0], here[1] + off[1]];
            }
        } else {
            for (&at, &i) in self.sim.pos.iter().zip(&self.number) {
                into[i as usize] = at;
            }
        }
        let last = !self.running();
        if let Some(lone) = &mut self.lone {
            lone.write(into, last);
        }
    }

    /// Whether the ticks now move the notes themselves.
    pub(crate) fn full_size(&self) -> bool {
        !self.number.is_empty()
    }

    /// Takes new forces; nothing moves until something warms the graph. A
    /// coarse level keeps its constants, the ones below take these.
    pub(crate) fn adopt(&mut self, params: Params) {
        self.params = params;
        if self.full_size() {
            self.sim.params = params;
        }
    }

    /// Takes new forces and warms the graph where it stands. A graph still
    /// merged down is warm already.
    pub(crate) fn reheat(&mut self, params: Params, heat: Heat) {
        self.adopt(params);
        if self.full_size() {
            self.cooling.heat(heat);
            if let Some(lone) = &mut self.lone {
                lone.again(cell(&params));
            }
        }
    }

    fn inner(&self, note: usize) -> Option<usize> {
        self.number.iter().position(|&n| n as usize == note)
    }

    /// Holds a note at a place and warms the rest so it follows.
    pub(crate) fn pin(&mut self, note: usize, at: [f32; 2]) {
        // A held note ends the coarse stage at once.
        while !self.full_size() && !self.levels.is_empty() {
            self.descend();
        }
        if let Some(i) = self.inner(note) {
            self.sim.hold(i, at);
            self.cooling.warm();
        } else if let Some(lone) = &mut self.lone {
            lone.put(note, at);
        }
    }

    pub(crate) fn release(&mut self, note: usize) {
        if let Some(i) = self.inner(note) {
            self.sim.let_go(i);
        }
        self.cooling.let_cool();
    }
}
