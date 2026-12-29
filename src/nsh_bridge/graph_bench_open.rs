//! What the first opening of the graph waits for, step by step, without a
//! window. One size a process, with its own data folder:
//! `MUNDUS_DATA_DIR=<empty dir> ATLAS_BENCH_NODES=100000 cargo nextest run
//! [--release] --features graph-profile --run-ignored only
//! -E 'test(first_open)' --no-capture`.

use std::sync::Arc;
use std::time::{Duration, Instant};

use gpui::{point, px, size, Bounds};

use super::graph_bench::footprint;
use super::graph_cull::Cull;
use super::graph_data::GraphData;
use super::graph_feed::Feed;
use super::graph_gpu::{Painter, BUDGET};
use super::graph_look::{Sight, View};
use super::graph_model::Model;
use super::graph_paint::{fit, Colors};
use super::graph_pipelines::Pipelines;
use super::graph_warm::{self, FORMAT};
use super::stress_notes::stress_notes;
use crate::store::NoteRow;

const BOX: (f32, f32) = (1056.0, 720.0);
const SCALE: f32 = 2.0;

fn step<T>(nodes: usize, name: &str, run: impl FnOnce() -> T) -> T {
    let began = Instant::now();
    let out = run();
    println!(
        "OPEN {nodes} {name}: {:.1} ms",
        began.elapsed().as_secs_f64() * 1000.0
    );
    out
}

fn wait(device: &wgpu::Device) {
    device
        .poll(wgpu::PollType::wait_indefinitely())
        .expect("the GPU answers");
}

/// One picture of the model as it is, until the GPU is done.
fn picture(painter: &mut Painter, model: &mut Model, target: &wgpu::Texture) {
    model.sync();
    fit(
        model,
        Bounds::new(point(px(0.0), px(0.0)), size(px(BOX.0), px(BOX.1))),
    );
    let view = View::new(&Sight {
        camera: model.camera,
        colors: Colors::default(),
        size: BOX,
        scale: SCALE,
        focus: None,
        nodes: model.positions.len(),
        edges: model.data.links().len(),
        seen: model.in_sight(BOX),
        spacing: model.spacing,
        links: 1.0,
    });
    let seen = model.in_sight(BOX);
    painter.paint(model, view, seen, &target.create_view(&Default::default()));
    wait(&painter.device);
}

#[test]
#[ignore = "a measurement, run by hand"]
fn first_open() {
    let nodes: usize = std::env::var("ATLAS_BENCH_NODES")
        .ok()
        .and_then(|text| text.parse().ok())
        .unwrap_or(130);
    let notes: Vec<Arc<NoteRow>> = stress_notes(nodes).map(Into::into).collect();

    let instance = step(nodes, "device: instance", || {
        let mut descriptor = wgpu::InstanceDescriptor::new_without_display_handle();
        descriptor.backends = wgpu::Backends::METAL;
        wgpu::Instance::new(descriptor)
    });
    let adapter = step(nodes, "device: adapter", || {
        pollster::block_on(instance.request_adapter(&Default::default())).expect("there is a GPU")
    });
    let (device, _queue) = step(nodes, "device: device", || {
        pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            required_limits: adapter.limits(),
            memory_hints: wgpu::MemoryHints::MemoryUsage,
            ..Default::default()
        }))
        .expect("the GPU opens")
    });
    let pipelines = step(nodes, "shaders and pipelines", || {
        Pipelines::new(&device, FORMAT)
    });
    step(nodes, "cull buffers", || {
        Cull::new(&device, &pipelines, BUDGET)
    });
    let mut painter = Painter::new(&adapter, FORMAT).expect("the GPU opens");

    // What is made ahead stays in memory until the graph takes it.
    footprint(nodes, "before the warming");
    graph_warm::warm();
    std::thread::sleep(Duration::from_secs(2));
    footprint(nodes, "warmed");
    let gear = step(nodes, "open after warming: take", graph_warm::take);
    drop(gear.expect("the GPU opens"));

    let feed = Feed::default();
    step(nodes, "feed: publish (at start, not at open)", || {
        feed.publish(&notes)
    });
    let data = step(nodes, "data: the view of the feed", || {
        GraphData::view(feed.library(), 0)
    });
    println!("OPEN {nodes} links: {}", data.links().len());
    let mut model = Model::default();
    step(nodes, "layout: places to start from, thread", || {
        model.set_data(data)
    });

    let target = painter.device.create_texture(&wgpu::TextureDescriptor {
        label: None,
        size: wgpu::Extent3d {
            width: (BOX.0 * SCALE) as u32,
            height: (BOX.1 * SCALE) as u32,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: FORMAT,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
        view_formats: &[],
    });
    step(nodes, "first picture", || {
        picture(&mut painter, &mut model, &target)
    });

    // Off the first frame: how long the picture goes on changing.
    let began = Instant::now();
    let version = model.places_version;
    while model.places_version == version && model.sync() {
        std::thread::sleep(Duration::from_millis(1));
    }
    println!(
        "OPEN {nodes} after: places first move: {:?}",
        began.elapsed()
    );
    while model.sync() {
        std::thread::sleep(Duration::from_millis(20));
    }
    println!("OPEN {nodes} after: layout at rest: {:?}", began.elapsed());
}
