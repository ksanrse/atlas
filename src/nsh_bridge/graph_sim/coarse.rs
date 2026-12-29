//! Smaller and smaller copies of a graph: neighbours are merged in pairs, and
//! what is left over joins a neighbouring pair. The smallest copy is laid out
//! first and each larger one starts from it, so little is left to move.

use super::Csr;

/// Below this many nodes there is nothing to gain.
pub(crate) const SMALLEST: usize = 400;

pub(crate) struct Level {
    pub(crate) graph: Csr,
    pub(crate) mass: Vec<f32>,
    /// Which node here each node of the level below became.
    pub(crate) parent: Vec<u32>,
}

/// The next level up, or nothing when the graph hardly shrinks.
pub(crate) fn coarsen(graph: &Csr, mass: &[f32]) -> Option<Level> {
    const NONE: u32 = u32::MAX;
    let n = graph.len();
    if n <= SMALLEST {
        return None;
    }
    let own = |i: usize| mass.get(i).copied().unwrap_or(1.0);
    let mut parent = vec![NONE; n];
    let mut heavy: Vec<f32> = Vec::with_capacity(n / 2);
    // A node takes its lightest free neighbour.
    for i in 0..n {
        if parent[i] != NONE {
            continue;
        }
        let pick = graph
            .of(i)
            .iter()
            .map(|&j| j as usize)
            .filter(|&j| parent[j] == NONE && j != i)
            .min_by(|&a, &b| own(a).total_cmp(&own(b)));
        if let Some(j) = pick {
            parent[i] = heavy.len() as u32;
            parent[j] = heavy.len() as u32;
            heavy.push(own(i) + own(j));
        }
    }
    // Whoever is left has only taken neighbours: it joins the lightest.
    for i in 0..n {
        if parent[i] != NONE {
            continue;
        }
        let pick = graph
            .of(i)
            .iter()
            .map(|&j| parent[j as usize])
            .filter(|&p| p != NONE)
            .min_by(|&a, &b| heavy[a as usize].total_cmp(&heavy[b as usize]));
        match pick {
            Some(p) => {
                parent[i] = p;
                heavy[p as usize] += own(i);
            }
            // No links at all: it stays itself.
            None => {
                parent[i] = heavy.len() as u32;
                heavy.push(own(i));
            }
        }
    }
    let count = heavy.len();
    if count * 10 > n * 8 {
        return None;
    }
    Some(Level {
        graph: merged(graph, &parent, count),
        mass: heavy,
        parent,
    })
}

/// The links between the `count` merged nodes, each once, built without a list
/// of all the fine links beside the graph.
fn merged(fine: &Csr, parent: &[u32], count: usize) -> Csr {
    // The fine nodes of each merged one: `members[first[c]..first[c + 1]]`.
    let mut first = vec![0u32; count + 1];
    for &p in parent {
        first[p as usize] += 1;
    }
    let mut sum = 0;
    for end in &mut first {
        sum += *end;
        *end = sum;
    }
    let mut members = vec![0u32; parent.len()];
    for (i, &p) in parent.iter().enumerate() {
        first[p as usize] -= 1;
        members[first[p as usize] as usize] = i as u32;
    }
    // `seen[b] == c`: the link from `c` to `b` is taken already.
    let mut seen = vec![u32::MAX; count];
    let each = |c: usize, seen: &mut [u32], link: &mut dyn FnMut(u32)| {
        for &i in &members[first[c] as usize..first[c + 1] as usize] {
            for &j in fine.of(i as usize) {
                let b = parent[j as usize];
                if b as usize != c && seen[b as usize] != c as u32 {
                    seen[b as usize] = c as u32;
                    link(b);
                }
            }
        }
    };
    // Counted first, so the list is never larger than the links.
    let mut at = vec![0u32; count + 1];
    for c in 0..count {
        let mut links = 0;
        each(c, &mut seen, &mut |_| links += 1);
        at[c + 1] = at[c] + links;
    }
    seen.fill(u32::MAX);
    let mut to = Vec::with_capacity(at[count] as usize);
    for c in 0..count {
        each(c, &mut seen, &mut |b| to.push(b));
        // In order, so ties in the next merge do not hang on the walk.
        to[at[c] as usize..].sort_unstable();
    }
    Csr { at, to }
}
