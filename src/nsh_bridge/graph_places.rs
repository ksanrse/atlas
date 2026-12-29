//! Where each node starts when the notes are taken: where it was, by a
//! neighbour that was, or in a spiral.

use std::collections::HashMap;

use super::graph_data::GraphData;
use super::graph_store::Saved;

fn spiral(i: usize) -> [f32; 2] {
    let r = 30.0 * (i as f32 + 0.5).sqrt();
    let angle = i as f32 * 2.399_963;
    [r * angle.cos(), r * angle.sin()]
}

/// Each node's rank by its number of links, the hubs first.
fn ranks(degree: &[u32]) -> Vec<u32> {
    let mut order: Vec<u32> = (0..degree.len() as u32).collect();
    order.sort_by_key(|&i| std::cmp::Reverse(degree[i as usize]));
    let mut rank = vec![0; degree.len()];
    for (at, &i) in order.iter().enumerate() {
        rank[i as usize] = at as u32;
    }
    rank
}

/// The starting places, and how warm the layout begins: notes seen before keep
/// their places, a new one stands by a neighbour, and a graph nobody has seen
/// opens as a spiral with the hubs in the middle.
pub(crate) fn places(
    data: &GraphData,
    degree: &[u32],
    before: &GraphData,
    at: &[[f32; 2]],
) -> (Vec<[f32; 2]>, f64) {
    // The same library shown again: every node is where it was.
    if std::sync::Arc::ptr_eq(data.library(), before.library()) && data.len() <= at.len() {
        return (at[..data.len()].to_vec(), 0.0);
    }
    let known: HashMap<&str, [f32; 2]> = at
        .iter()
        .enumerate()
        .filter_map(|(i, &place)| Some((before.id(i)?, place)))
        .collect();
    let found: Vec<Option<[f32; 2]>> = (0..data.len())
        .map(|i| data.id(i).and_then(|id| known.get(id).copied()))
        .collect();
    arrange(data, degree, found, !known.is_empty())
}

/// The notes that gained or lost a link since `before`, among those that kept
/// their position in the list.
pub(crate) fn relinked(data: &GraphData, degree: &[u32], before: &GraphData) -> Vec<u32> {
    let mut old = vec![0u32; before.len()];
    for &end in before.links().iter().flatten() {
        if let Some(links) = old.get_mut(end as usize) {
            *links += 1;
        }
    }
    (0..data.len().min(before.len()))
        .filter(|&i| old[i] != degree[i] && data.id(i) == before.id(i))
        .map(|i| i as u32)
        .collect()
}

/// The places kept from an earlier run, when there are any.
pub(crate) fn saved_places(
    data: &GraphData,
    degree: &[u32],
    saved: &Saved,
) -> (Vec<[f32; 2]>, f64) {
    let found: Vec<Option<[f32; 2]>> = (0..data.len())
        .map(|i| data.id(i).and_then(|id| saved.get(id)))
        .collect();
    let any = found.iter().any(Option::is_some);
    arrange(data, degree, found, any)
}

fn arrange(
    data: &GraphData,
    degree: &[u32],
    found: Vec<Option<[f32; 2]>>,
    any_known: bool,
) -> (Vec<[f32; 2]>, f64) {
    let missing = found.iter().filter(|place| place.is_none()).count();
    if missing == 0 {
        return (found.into_iter().flatten().collect(), 0.0);
    }
    let rank = ranks(degree);
    let mut beside: Vec<Option<[f32; 2]>> = vec![None; data.len()];
    let alpha = if missing * 2 > data.len() { 1.0 } else { 0.3 };
    // Few new notes: the layout puts them beside their neighbours and moves
    // only that part of the graph.
    if missing * 4 <= data.len() {
        let places = found
            .into_iter()
            .map(|p| p.unwrap_or([f32::NAN; 2]))
            .collect();
        return (places, alpha);
    }
    if any_known {
        for &[a, b] in data.links().iter() {
            for (new, old) in [(a, b), (b, a)] {
                let (new, old) = (new as usize, old as usize);
                if new < data.len() && old < data.len() && found[new].is_none() {
                    beside[new] = beside[new].or(found[old]);
                }
            }
        }
    }
    let places = (0..data.len())
        .map(|i| {
            found[i].unwrap_or_else(|| {
                let rank = rank[i] as usize;
                beside[i].map_or_else(
                    || spiral(rank),
                    |[x, y]| {
                        let [dx, dy] = spiral(rank % 8);
                        [x + dx, y + dy]
                    },
                )
            })
        })
        .collect();
    (places, alpha)
}
