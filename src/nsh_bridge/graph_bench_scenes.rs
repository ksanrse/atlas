//! The graphs the bench draws, laid out by the app's own forces once and kept
//! in files (`ATLAS_BENCH_LAYOUTS=<dir>`): `notes`, linked like the load-test
//! notes, and `random`, two links a node to anywhere.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::graph_data::{GraphData, Library, Names, Record, NOTE};
use super::graph_feed::shuffle;
use super::graph_layout::Layout;
use super::graph_places::places;
use super::graph_sim::Params;
use super::stress_notes::links_of;

pub(super) struct Scene {
    pub(super) data: GraphData,
    pub(super) places: Vec<[f32; 2]>,
}

fn links(name: &str, count: usize) -> Vec<[u32; 2]> {
    if name == "notes" {
        return (1..=count)
            .flat_map(|i| {
                links_of(i)
                    .into_iter()
                    .map(move |to| [i as u32 - 1, to as u32 - 1])
            })
            .collect();
    }
    let mut state = 0x9e37_79b9_7f4a_7c15_u64;
    let mut any = move || {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        (state % count as u64) as u32
    };
    (0..count * 2)
        .map(|_| [any(), any()])
        .filter(|[a, b]| a != b)
        .collect()
}

fn data(count: usize, links: Vec<[u32; 2]>) -> GraphData {
    let mut ids = Names::default();
    (0..count).for_each(|i| ids.push(&format!("bench:{i}")));
    let library = Library {
        ids,
        records: (0..count as u32).map(|i| Record::new(i, NOTE)).collect(),
        links: links.into(),
        titles: Default::default(),
    };
    GraphData::new(Arc::new(library))
}

fn lay_out(data: &GraphData) -> Vec<[f32; 2]> {
    let mut degree = vec![0u32; data.len()];
    for &end in data.links().iter().flatten() {
        degree[end as usize] += 1;
    }
    let most = degree.iter().copied().max().unwrap_or(0).max(1) as f32;
    let radius: Vec<f32> = degree
        .iter()
        .map(|&links| 6.0 + 14.0 * (links as f32 / most).sqrt())
        .collect();
    let (start, alpha) = places(data, &degree, &GraphData::default(), &[]);
    let layout = Layout::start(
        Params::default(),
        &start,
        &radius,
        data.links().clone(),
        &[],
        alpha as f32,
    );
    let began = Instant::now();
    let mut out = start;
    loop {
        std::thread::sleep(Duration::from_millis(200));
        let (running, _) = layout.read(0, |places| out.copy_from_slice(places));
        if !running {
            println!("BENCH laid out in {:?}", began.elapsed());
            return out;
        }
    }
}

/// The scene from its file, laid out and written there the first time.
pub(super) fn scene(name: &str, count: usize) -> Scene {
    let mut links = links(name, count);
    shuffle(&mut links);
    let data = data(count, links);
    let dir = std::env::var("ATLAS_BENCH_LAYOUTS").map_or_else(
        |_| std::env::temp_dir().join("atlas-graph-layouts"),
        PathBuf::from,
    );
    let path = dir.join(format!("{name}-{count}.bin"));
    let kept = std::fs::read(&path)
        .ok()
        .filter(|bytes| bytes.len() == count * 8);
    let places = match kept {
        Some(bytes) => bytemuck::pod_collect_to_vec(&bytes),
        None => {
            let places = lay_out(&data);
            std::fs::create_dir_all(&dir).expect("the directory is made");
            std::fs::write(&path, bytemuck::cast_slice(&places)).expect("the places are kept");
            places
        }
    };
    Scene { data, places }
}
