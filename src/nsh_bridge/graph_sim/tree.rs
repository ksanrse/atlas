//! A quadtree over the nodes sorted along the Morton curve, kept in one `Vec`
//! in depth-first order: a cell's children follow it, and `skip` is where its
//! subtree ends. Walking it needs neither pointers nor a stack.

use rayon::prelude::*;

/// Cells with this many nodes or fewer are not split.
const LEAF: usize = 8;
/// Bits of the curve per axis.
const BITS: u32 = 16;

#[derive(Clone, Copy)]
pub(super) struct Cell {
    /// Centre of mass.
    pub(super) x: f32,
    pub(super) y: f32,
    pub(super) mass: f32,
    /// The side of the cell's square.
    pub(super) size: f32,
    /// The cell's nodes: `order[start..end]`.
    pub(super) start: u32,
    pub(super) end: u32,
    /// The first cell after this one's subtree.
    pub(super) skip: u32,
}

#[derive(Default)]
pub(super) struct Tree {
    pub(super) cells: Vec<Cell>,
    /// `morton << 32 | node`, ascending.
    pub(super) order: Vec<u64>,
}

/// The low 16 bits of `v`, each followed by a zero.
fn spread(v: u32) -> u32 {
    let mut v = v & 0xffff;
    v = (v | (v << 8)) & 0x00ff_00ff;
    v = (v | (v << 4)) & 0x0f0f_0f0f;
    v = (v | (v << 2)) & 0x3333_3333;
    (v | (v << 1)) & 0x5555_5555
}

/// The smallest square holding every place: corner and side.
pub(super) fn square(pos: &[[f32; 2]]) -> ([f32; 2], f32) {
    let empty = ([f32::MAX; 2], [f32::MIN; 2]);
    let join = |a: ([f32; 2], [f32; 2]), b: ([f32; 2], [f32; 2])| {
        (
            [a.0[0].min(b.0[0]), a.0[1].min(b.0[1])],
            [a.1[0].max(b.1[0]), a.1[1].max(b.1[1])],
        )
    };
    let (low, high) = pos
        .par_iter()
        .with_min_len(super::GRAIN * 4)
        .fold(|| empty, |a, &p| join(a, (p, p)))
        .reduce(|| empty, join);
    (low, (high[0] - low[0]).max(high[1] - low[1]).max(1.0))
}

pub(super) fn code(p: [f32; 2], low: [f32; 2], scale: f32) -> u32 {
    let cell = |v: f32| (v * scale) as u32;
    spread(cell(p[0] - low[0])) | (spread(cell(p[1] - low[1])) << 1)
}

impl Tree {
    pub(super) fn build(&mut self, pos: &[[f32; 2]], mass: &[f32]) {
        let (low, side) = square(pos);
        let scale = 65_535.0 / side;
        self.order.resize(pos.len(), 0);
        // Last tick's order is nearly this tick's: keeping it makes the sort
        // cheap.
        if self.cells.is_empty() {
            for (i, key) in self.order.iter_mut().enumerate() {
                *key = i as u64;
            }
        }
        self.order
            .par_iter_mut()
            .with_min_len(super::GRAIN * 4)
            .for_each(|key| {
                let i = *key as u32;
                *key = (u64::from(code(pos[i as usize], low, scale)) << 32) | u64::from(i);
            });
        self.order.par_sort_unstable();
        self.cells.clear();
        self.grow(0, pos.len(), 0, side, pos, mass);
    }

    /// Adds the cell of `order[start..end]`, which share their first `depth`
    /// pairs of bits, and everything under it. Returns its mass and centre.
    fn grow(
        &mut self,
        start: usize,
        end: usize,
        mut depth: u32,
        side: f32,
        pos: &[[f32; 2]],
        mass: &[f32],
    ) -> (f32, f32, f32) {
        let at = self.cells.len();
        // Levels where every node falls in one quarter add nothing.
        let differ = (self.order[start] ^ self.order[end - 1]) >> 32;
        depth = depth.max(if differ == 0 {
            BITS
        } else {
            ((differ as u32).leading_zeros()) / 2
        });
        self.cells.push(Cell {
            x: 0.0,
            y: 0.0,
            mass: 0.0,
            size: side / (1u64 << depth) as f32,
            start: start as u32,
            end: end as u32,
            skip: 0,
        });
        let (mut m, mut x, mut y) = (0.0f32, 0.0f32, 0.0f32);
        if end - start <= LEAF || depth >= BITS {
            for &key in &self.order[start..end] {
                let i = key as u32 as usize;
                let w = mass.get(i).copied().unwrap_or(1.0);
                m += w;
                x += pos[i][0] * w;
                y += pos[i][1] * w;
            }
        } else {
            let shift = 32 + 2 * (BITS - 1 - depth);
            let mut from = start;
            for quarter in 0..4u64 {
                let to =
                    from + self.order[from..end].partition_point(|&k| (k >> shift) & 3 <= quarter);
                if to > from {
                    let (w, cx, cy) = self.grow(from, to, depth + 1, side, pos, mass);
                    m += w;
                    x += cx * w;
                    y += cy * w;
                }
                from = to;
            }
        }
        let (x, y) = (x / m, y / m);
        let skip = self.cells.len() as u32;
        let cell = &mut self.cells[at];
        (cell.x, cell.y, cell.mass, cell.skip) = (x, y, m, skip);
        (m, x, y)
    }
}
