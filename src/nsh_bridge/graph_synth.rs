//! A graph without notes, for measuring the graph alone at sizes whose note
//! texts would not fit in memory (`ATLAS_GRAPH_SYNTH=<nodes>`, only with
//! `graph-profile`). Places are given, the way a settled layout leaves them:
//! most links short, some to a centre nearby, a few across.

use std::sync::{Arc, OnceLock};

use super::graph_data::{GraphData, Library, Names, Record, NOTE};
use super::graph_feed::shuffle;

pub(crate) struct Synth {
    pub(crate) data: GraphData,
    pub(crate) places: Vec<[f32; 2]>,
}

/// The same numbers on every run.
struct Dice(u64);

impl Dice {
    fn below(&mut self, limit: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % limit.max(1) as u64) as usize
    }
}

/// Every other bit of `i`: neighbours in number are neighbours on the plane.
fn half(i: usize) -> u32 {
    (0..16).fold(0, |half, bit| {
        half | ((((i >> (2 * bit)) & 1) as u32) << bit)
    })
}

pub(crate) fn build(count: usize) -> Synth {
    let mut dice = Dice(0x2545_f491_4f6c_dd1d);
    let mut ids = Names::default();
    let mut places = Vec::with_capacity(count);
    let mut links = Vec::with_capacity(count * 2);
    for i in 0..count {
        ids.push(&format!("synth:{i}"));
        let jitter = |dice: &mut Dice| dice.below(36) as f32 - 18.0;
        places.push([
            half(i) as f32 * 45.0 + jitter(&mut dice),
            half(i >> 1) as f32 * 45.0 + jitter(&mut dice),
        ]);
        for _ in 0..1 + dice.below(4) {
            let to = match dice.below(20) {
                0..=3 => i / 256 * 256,
                4 => dice.below(i),
                _ => i.saturating_sub(1 + dice.below(12)),
            };
            if to < i {
                links.push([i as u32, to as u32]);
            }
        }
    }
    shuffle(&mut links);
    let library = Library {
        ids,
        records: (0..count as u32).map(|i| Record::new(i, NOTE)).collect(),
        links: links.into(),
        standing: count,
        titles: Default::default(),
    };
    Synth {
        data: GraphData::new(Arc::new(library), true),
        places,
    }
}

/// The synthetic graph asked for, built once.
pub(crate) fn synth() -> Option<&'static Synth> {
    static SYNTH: OnceLock<Option<Synth>> = OnceLock::new();
    SYNTH
        .get_or_init(|| {
            let count = std::env::var("ATLAS_GRAPH_SYNTH").ok()?.parse().ok()?;
            Some(build(count))
        })
        .as_ref()
}
