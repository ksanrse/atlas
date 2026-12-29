//! Repulsion and collision in one walk of the tree. A group of neighbouring
//! nodes walks it once, gathers what pushes them into flat lists, and each of
//! them runs down those lists eight at a time: loops the compiler turns into
//! NEON, SSE or AVX2.

use super::tree::{Cell, Tree};
use super::Params;

/// Nodes that share one walk.
const GROUP: usize = 32;
const LANES: usize = 8;

/// Velocities written from several threads, each node from exactly one.
#[derive(Clone, Copy)]
struct Out(*mut [f32; 2]);
// SAFETY: `order` holds every node once, and the cells handed to different
// threads cover disjoint parts of it, so no velocity has two writers.
unsafe impl Send for Out {}
// SAFETY: as above, shared copies write through disjoint indices only.
unsafe impl Sync for Out {}

impl Out {
    /// # Safety
    /// `i` is a node of the tree, and no other thread writes it.
    unsafe fn add(self, i: usize, x: f32, y: f32) {
        // SAFETY: the velocities are as long as the tree's order.
        unsafe {
            let v = self.0.add(i);
            (*v)[0] += x;
            (*v)[1] += y;
        }
    }
}

#[derive(Default)]
struct Lists {
    /// What pushes the group: single nodes first, then whole cells.
    x: Vec<f32>,
    y: Vec<f32>,
    m: Vec<f32>,
    /// The single nodes' radii.
    r: Vec<f32>,
    /// Cells taken whole, waiting to go after the single nodes.
    far: Vec<[f32; 3]>,
}

impl Lists {
    fn push(&mut self, x: f32, y: f32, m: f32) {
        self.x.push(x);
        self.y.push(y);
        self.m.push(m);
    }
}

struct Walk<'a> {
    tree: &'a Tree,
    pos: &'a [[f32; 2]],
    mass: &'a [f32],
    /// Radii, when dots must not overlap.
    dots: Option<&'a [f32]>,
    /// No cell this near is taken whole, so that collisions see it.
    reach: f32,
    theta2: f32,
    charge: f32,
    padding: f32,
    avx2: bool,
}

thread_local! {
    static LISTS: std::cell::RefCell<Lists> = std::cell::RefCell::default();
}

/// What pushes the nodes of one tick: the tree and the constants.
pub(super) struct Field<'a> {
    walk: Walk<'a>,
}

impl<'a> Field<'a> {
    pub(super) fn new(
        tree: &'a Tree,
        pos: &'a [[f32; 2]],
        mass: &'a [f32],
        dots: Option<&'a [f32]>,
        params: &Params,
        alpha: f32,
    ) -> Self {
        let reach = dots.map_or(0.0, |r| {
            2.0 * r.iter().copied().fold(0.0, f32::max) + params.padding
        });
        #[cfg(target_arch = "x86_64")]
        let avx2 = std::arch::is_x86_feature_detected!("avx2");
        #[cfg(not(target_arch = "x86_64"))]
        let avx2 = false;
        let walk = Walk {
            tree,
            pos,
            mass,
            dots,
            reach,
            theta2: params.theta * params.theta,
            charge: params.charge * alpha,
            padding: params.padding,
            avx2,
        };
        Self { walk }
    }

    /// The push on node `i` alone.
    pub(super) fn on(&self, i: usize) -> [f32; 2] {
        let mut sum = [0.0; 2];
        LISTS.with_borrow_mut(|lists| {
            self.walk
                .group(&[i as u64], lists, |_, [x, y]| sum = [x, y]);
        });
        sum
    }

    /// Adds the push on every node of the tree to its velocity.
    pub(super) fn repel(&self, vel: &mut [[f32; 2]]) {
        assert_eq!(vel.len(), self.walk.tree.order.len());
        self.walk.share(0, Out(vel.as_mut_ptr()));
    }
}

impl Walk<'_> {
    /// Splits the work down the tree until a cell is small enough to be a
    /// group.
    fn share(&self, at: usize, out: Out) {
        let cell = self.tree.cells[at];
        let count = (cell.end - cell.start) as usize;
        if count <= GROUP || cell.skip as usize == at + 1 {
            LISTS.with_borrow_mut(|lists| {
                for start in (cell.start as usize..cell.end as usize).step_by(GROUP) {
                    let own = &self.tree.order[start..(start + GROUP).min(cell.end as usize)];
                    // SAFETY: `i` comes from this cell's own part of `order`.
                    self.group(own, lists, |i, [x, y]| unsafe { out.add(i, x, y) });
                }
            });
            return;
        }
        let mut kids = [0usize; 4];
        let mut len = 0;
        let mut kid = at + 1;
        while kid < cell.skip as usize {
            kids[len] = kid;
            len += 1;
            kid = self.tree.cells[kid].skip as usize;
        }
        let kids = &kids[..len];
        if count <= super::GRAIN / 4 {
            kids.iter().for_each(|&k| self.share(k, out));
        } else {
            self.fork(kids, out);
        }
    }

    fn fork(&self, kids: &[usize], out: Out) {
        match kids {
            [one] => self.share(*one, out),
            _ => {
                let (a, b) = kids.split_at(kids.len() / 2);
                rayon::join(|| self.fork(a, out), || self.fork(b, out));
            }
        }
    }

    /// The push on each node of `own`, which are near each other.
    fn group(&self, own: &[u64], lists: &mut Lists, mut add: impl FnMut(usize, [f32; 2])) {
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for &key in own {
            let p = self.pos[key as u32 as usize];
            x0 = x0.min(p[0]);
            y0 = y0.min(p[1]);
            x1 = x1.max(p[0]);
            y1 = y1.max(p[1]);
        }
        lists.x.clear();
        lists.y.clear();
        lists.m.clear();
        lists.r.clear();
        lists.far.clear();
        let cells = &self.tree.cells[..];
        let mut at = 0;
        while at < cells.len() {
            let c: Cell = cells[at];
            let dx = (x0 - c.x).max(c.x - x1).max(0.0);
            let dy = (y0 - c.y).max(c.y - y1).max(0.0);
            let d2 = dx * dx + dy * dy;
            let out_of_reach = self.reach == 0.0 || {
                let clear = self.reach + c.size * 1.5;
                d2 > clear * clear
            };
            if c.size * c.size < d2 * self.theta2 && out_of_reach {
                lists.far.push([c.x, c.y, c.mass]);
                at = c.skip as usize;
            } else if c.skip as usize == at + 1 {
                for &key in &self.tree.order[c.start as usize..c.end as usize] {
                    let i = key as u32 as usize;
                    let p = self.pos[i];
                    lists.push(p[0], p[1], self.mass.get(i).copied().unwrap_or(1.0));
                    if let Some(radius) = self.dots {
                        lists.r.push(radius[i]);
                    }
                }
                at += 1;
            } else {
                at += 1;
            }
        }
        if self.dots.is_some() {
            lists
                .r
                .resize(lists.r.len().next_multiple_of(LANES), NO_DOT);
        }
        for k in 0..lists.far.len() {
            let [x, y, m] = lists.far[k];
            lists.push(x, y, m);
        }
        while !lists.x.len().is_multiple_of(LANES) {
            lists.push(0.0, 0.0, 0.0);
        }
        for &key in own {
            let i = key as u32 as usize;
            let at = self.pos[i];
            let [mut vx, mut vy] = self.push(at, lists);
            vx *= self.charge;
            vy *= self.charge;
            if let Some(radius) = self.dots {
                let [x, y] = collide(at, radius[i], self.padding, lists);
                vx += x;
                vy += y;
            }
            add(i, [vx, vy]);
        }
    }

    fn push(&self, at: [f32; 2], lists: &Lists) -> [f32; 2] {
        #[cfg(target_arch = "x86_64")]
        if self.avx2 {
            // SAFETY: the processor was asked.
            return unsafe { push_avx2(at, &lists.x, &lists.y, &lists.m) };
        }
        let _ = self.avx2;
        push_lanes(at, &lists.x, &lists.y, &lists.m)
    }
}

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn push_avx2(at: [f32; 2], x: &[f32], y: &[f32], m: &[f32]) -> [f32; 2] {
    push_lanes(at, x, y, m)
}

/// A list eight at a time; every list is padded to a whole number of lanes.
#[inline(always)]
fn lanes(list: &[f32]) -> std::slice::Iter<'_, [f32; LANES]> {
    list.as_chunks().0.iter()
}

/// The sum of `m * d / |d|²` from every body to `at`, pointing away from it.
/// A body on the spot itself adds nothing.
#[inline(always)]
fn push_lanes(at: [f32; 2], x: &[f32], y: &[f32], m: &[f32]) -> [f32; 2] {
    let mut sx = [0.0f32; LANES];
    let mut sy = [0.0f32; LANES];
    for ((x, y), m) in lanes(x).zip(lanes(y)).zip(lanes(m)) {
        for k in 0..LANES {
            let dx = at[0] - x[k];
            let dy = at[1] - y[k];
            let l = dx * dx + dy * dy;
            let l = if l > 1.0 { l } else { 1.0 };
            let s = m[k] / l;
            sx[k] += dx * s;
            sy[k] += dy * s;
        }
    }
    [sx.iter().sum(), sy.iter().sum()]
}

/// Pushes `at` out of every near dot it overlaps; the bigger one gives way less.
/// `r` is as long as a whole number of lanes; its padding has no size.
fn collide(at: [f32; 2], radius: f32, padding: f32, lists: &Lists) -> [f32; 2] {
    let mut sx = [0.0f32; LANES];
    let mut sy = [0.0f32; LANES];
    for ((x, y), r) in lanes(&lists.x).zip(lanes(&lists.y)).zip(lanes(&lists.r)) {
        for k in 0..LANES {
            let dx = at[0] - x[k];
            let dy = at[1] - y[k];
            let l = dx * dx + dy * dy;
            let want = radius + r[k] + padding;
            let hit = (want > 0.0) & (l < want * want) & (l > 1e-6);
            let d = l.max(1e-6).sqrt();
            let s = if hit {
                (want - d) / d * 0.7 * r[k] * r[k] / (radius * radius + r[k] * r[k])
            } else {
                0.0
            };
            sx[k] += dx * s;
            sy[k] += dy * s;
        }
    }
    [sx.iter().sum(), sy.iter().sum()]
}

/// The radius of a lane's padding: too small to touch anything.
const NO_DOT: f32 = -1.0e9;
