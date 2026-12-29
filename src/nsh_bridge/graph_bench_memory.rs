//! Who holds the graph's memory: the process is counted by `footprint` and by
//! the live allocations of `heap` after each step, from an empty process up to
//! a drawn graph. One size a process: `ATLAS_BENCH_NODES=100000 cargo nextest
//! run --features graph-profile --run-ignored only -E 'test(memory_by_owner)'
//! --no-capture`.

use super::graph_bench::footprint;
use super::graph_bench_scenes::scene;
use super::graph_gpu::{pixels, Painter};
use super::graph_look::{Sight, View};
use super::graph_model::Model;
use super::graph_paint::Colors;

const BOX: (f32, f32) = (1056.0, 720.0);
const SCALE: f32 = 2.0;

extern "C" {
    fn malloc_zone_pressure_relief(zone: *mut std::ffi::c_void, goal: usize) -> usize;
}

fn count(nodes: usize, when: &str) {
    footprint(nodes, when);
    let pid = std::process::id().to_string();
    if let Ok(said) = std::process::Command::new("heap").arg(&pid).output() {
        let said = String::from_utf8_lossy(&said.stdout);
        if let Some(line) = said.lines().find(|line| line.contains("nodes malloced")) {
            println!("BENCH {nodes} live {when}: {}", line.trim());
        }
    }
}

fn view(model: &Model, focus: Option<usize>) -> View {
    View::new(&Sight {
        camera: model.camera,
        colors: Colors {
            background: 0x22_2118,
            foreground: 0xf0_eee6,
            muted: 0x8f_8a80,
            accent: 0xc9_962f,
            kinds: [0x8f_8a80; 6],
        },
        size: BOX,
        scale: SCALE,
        focus,
        nodes: model.positions.len(),
        edges: model.data.links().len(),
        seen: model.in_sight(BOX),
        spacing: model.spacing,
        links: 1.0,
    })
}

/// Draws until every edge is in the picture, a frame at a time as a window
/// does: the next one waits for the GPU.
fn draw(painter: &mut Painter, model: &Model, target: &wgpu::TextureView) {
    let mut more = true;
    while more {
        more = painter.paint(model, view(model, None), model.in_sight(BOX), target);
        painter
            .device
            .poll(wgpu::PollType::wait_indefinitely())
            .expect("the GPU answers");
    }
}

/// Panning, zooming, a moving layout and pointing, a hundred frames of each
/// three, every one waited for.
fn frames(painter: &mut Painter, model: &mut Model, target: &wgpu::TextureView) {
    let whole = model.camera;
    for i in 0..300 {
        model.camera = whole;
        let mut focus = None;
        match i / 100 {
            0 => model.camera.pan.0 += (i % 30) as f32 * 4.0,
            1 => model.camera.zoom *= 1.04_f32.powi(i % 100),
            _ => {
                model.places_version += 1;
                focus = Some(i as usize * 997 % model.positions.len());
            }
        }
        painter.paint(model, view(model, focus), model.in_sight(BOX), target);
        painter
            .device
            .poll(wgpu::PollType::wait_indefinitely())
            .expect("the GPU answers");
    }
    model.camera = whole;
}

fn model(nodes: usize) -> Model {
    let scene = scene("notes", nodes);
    let mut model = Model::default();
    model.put(scene.data, scene.places);
    model.layout = None;
    model.camera.zoom = 600.0 / (model.extent.1[0] - model.extent.0[0]).max(1.0);
    model
}

#[test]
#[ignore = "a measurement, run by hand"]
fn memory_by_owner() {
    let nodes = std::env::var("ATLAS_BENCH_NODES")
        .ok()
        .and_then(|text| text.parse().ok())
        .unwrap_or(100_000);
    count(nodes, "1 start");
    let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
    let adapter =
        pollster::block_on(instance.request_adapter(&Default::default())).expect("there is a GPU");
    count(nodes, "2 adapter");
    let mut painter = Painter::new(&adapter, wgpu::TextureFormat::Bgra8Unorm).expect("GPU opens");
    count(nodes, "3 device+pipelines+lists");
    let small = model(10);
    let size = pixels(&view(&small, None));
    let target = painter.device.create_texture(&wgpu::TextureDescriptor {
        label: None,
        size: wgpu::Extent3d {
            width: size.0,
            height: size.1,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::Bgra8Unorm,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
        view_formats: &[],
    });
    let target_view = target.create_view(&Default::default());
    draw(&mut painter, &small, &target_view);
    count(nodes, "4 floor: 10 nodes drawn");
    drop(small);
    let mut model = model(nodes);
    // Another graph than the small one, so its buffers are made anew.
    model.data_version += 1;
    count(nodes, "5 model");
    // SAFETY: a null zone means all zones; it only returns freed pages.
    unsafe { malloc_zone_pressure_relief(std::ptr::null_mut(), 0) };
    count(nodes, "6 model, freed pages returned");
    painter.forget();
    draw(&mut painter, &model, &target_view);
    count(nodes, "7 drawn");
    let mut model = model;
    for round in ["7a after 300 frames", "7b after 600 frames"] {
        frames(&mut painter, &mut model, &target_view);
        count(nodes, round);
    }
    draw(&mut painter, &model, &target_view);
    count(nodes, "7c at rest again");
    // SAFETY: as above.
    unsafe { malloc_zone_pressure_relief(std::ptr::null_mut(), 0) };
    count(nodes, "8 drawn, freed pages returned");
    std::thread::sleep(std::time::Duration::from_secs(15));
    count(nodes, "8b after 15 s of rest");
    drop(painter);
    count(nodes, "9 painter dropped");
    drop(model);
}
