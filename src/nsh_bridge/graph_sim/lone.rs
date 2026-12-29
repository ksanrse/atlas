//! The strays: notes without a link, and the little pieces cut off from a
//! graph that is mostly one. The forces would only drive them far out, and
//! merging cannot make the single ones fewer, so they are left out and stood
//! close around the rest (`ring`).

use super::ring;

/// The largest piece that counts as a stray.
const PIECE: u32 = 8;
/// Calls between two placings while the linked part still moves.
const EVERY: u32 = 8;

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
        })
    }

    /// The strays, in ascending order.
    pub(crate) fn ids(&self) -> &[u32] {
        &self.ids
    }

    /// The forces changed: the strays are stood anew around the rest, but for
    /// those a person put somewhere.
    pub(crate) fn again(&mut self, cell: (f32, f32)) {
        self.given = false;
        self.cell = cell;
    }

    pub(crate) fn put(&mut self, note: usize, at: [f32; 2]) {
        if let Ok(k) = self.ids.binary_search(&(note as u32)) {
            self.put.retain(|p| p.0 != k);
            self.put.push((k, at));
        }
    }

    /// Writes the lone notes into `into`, which already holds the linked ones.
    /// `last` asks for places that match these exactly.
    pub(crate) fn write(&mut self, into: &mut [[f32; 2]], last: bool) {
        if !self.given && (last || self.calls.is_multiple_of(EVERY)) {
            self.surround(into);
        }
        self.calls += 1;
        for &(k, at) in &self.put {
            self.at[k] = at;
        }
        for (&i, &at) in self.ids.iter().zip(&self.at) {
            into[i as usize] = at;
        }
    }

    fn surround(&mut self, places: &[[f32; 2]]) {
        let linked = || {
            let mut lone = self.ids.iter().peekable();
            places
                .iter()
                .enumerate()
                .filter(move |&(i, _)| lone.next_if(|&&l| l as usize == i).is_none())
                .map(|(_, &p)| p)
        };
        ring::surround(linked, &self.turn, &mut self.at, self.cell);
    }
}
