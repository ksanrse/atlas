//! Frames of the instanced graph drawn into a texture, without a window: each
//! one is timed from the call to the GPU being done, and the pictures are kept
//! as PNG files. Run with
//! `cargo nextest run --features graph-profile --run-ignored only
//! -E 'test(frames_without_a_window)' --no-capture`;
//! `ATLAS_BENCH_NODES=1000,100000` and `ATLAS_BENCH_OUT=<dir>` choose.

use std::time::Instant;

use gpui::{point, px, size, Bounds};

use super::graph_bench_scenes::scene;
use super::graph_gpu::{pixels, Painter};
use super::graph_hit::hit;
use super::graph_look::{floor_radius, Sight, View};
use super::graph_model::Model;
use super::graph_paint::{fit, Colors};

const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Bgra8Unorm;
/// The graph's box in the 1280x770 window, and the screen's scale.
const BOX: (f32, f32) = (1056.0, 720.0);
const SCALE: f32 = 2.0;
const FRAMES: usize = 90;

struct Stand {
    painter: Painter,
    target: wgpu::Texture,
    model: Model,
    focus: Option<usize>,
    colors: Colors,
    pointer: Option<usize>,
}

impl Stand {
    fn view(&self) -> View {
        View::new(&Sight {
            camera: self.model.camera,
            colors: self.colors,
            size: BOX,
            scale: SCALE,
            focus: self.focus,
            nodes: self.model.positions.len(),
            edges: self.model.data.links().len(),
            seen: self.model.in_sight(BOX),
            spacing: self.model.spacing,
            links: 1.0,
        })
    }

    /// Milliseconds on the processor and until the GPU is done, and whether
    /// edges are left.
    fn frame(&mut self) -> (f64, f64, bool) {
        let target = self.target.create_view(&Default::default());
        let began = Instant::now();
        // The pointer on a node: the window looks for it, then draws.
        if let Some(i) = self.pointer {
            let [x, y] = self.model.positions[i];
            let floor = floor_radius(BOX, self.model.positions.len());
            self.focus = hit(&self.model, (x, y), floor);
        }
        let view = self.view();
        let seen = self.model.in_sight(BOX);
        let more = self.painter.paint(&self.model, view, seen, &target);
        let cpu = began.elapsed().as_secs_f64() * 1000.0;
        self.wait();
        (cpu, began.elapsed().as_secs_f64() * 1000.0, more)
    }

    /// The share of the dots and of the edges that the last picture drew, or
    /// had gathered.
    fn shares(&self) -> (f64, f64) {
        let (dots, edges) = self.painter.drawn_of(&self.view());
        let all = self.model.data.links().len().max(1);
        (
            f64::from(dots) / self.model.positions.len().max(1) as f64,
            f64::from(edges) / all as f64,
        )
    }

    /// The share of the edges in the box that are short enough to be drawn.
    fn drawable(&self) -> f64 {
        let camera = self.model.camera;
        let screen = |i: u32| {
            let [x, y] = self.model.positions[i as usize];
            [
                x * camera.zoom + camera.pan.0,
                y * camera.zoom + camera.pan.1,
            ]
        };
        let (mut seen, mut drawn) = (0_u64, 0_u64);
        for &[a, b] in self.model.data.links().iter() {
            let (a, b) = (screen(a), screen(b));
            let inside = a[0].max(b[0]) >= -BOX.0 / 2.0
                && a[0].min(b[0]) <= BOX.0 / 2.0
                && a[1].max(b[1]) >= -BOX.1 / 2.0
                && a[1].min(b[1]) <= BOX.1 / 2.0;
            if inside {
                seen += 1;
                drawn += u64::from((a[0] - b[0]).hypot(a[1] - b[1]) < 700.0);
            }
        }
        drawn as f64 / seen.max(1) as f64
    }

    fn wait(&self) {
        self.painter
            .device
            .poll(wgpu::PollType::wait_indefinitely())
            .expect("the GPU answers");
    }

    fn phase(&mut self, nodes: usize, name: &str, mut step: impl FnMut(&mut Self, usize)) {
        let (mut cpu, mut all) = (Vec::new(), Vec::new());
        let mut drawn = (0.0, 0.0);
        for i in 0..FRAMES {
            step(self, i);
            let (one, two, _) = self.frame();
            let (dots, edges) = self.shares();
            drawn = (
                drawn.0 + dots / FRAMES as f64,
                drawn.1 + edges / FRAMES as f64,
            );
            cpu.push(one);
            all.push(two);
        }
        cpu.sort_by(f64::total_cmp);
        all.sort_by(f64::total_cmp);
        let at = |of: &[f64], share: usize| of[(of.len() - 1) * share / 100];
        println!(
            "BENCH {nodes} {name} cpu_p50={:.2} cpu_p95={:.2} frame_p50={:.2} frame_p95={:.2} dots={:.3} edges={:.3}",
            at(&cpu, 50),
            at(&cpu, 95),
            at(&all, 50),
            at(&all, 95),
            drawn.0,
            drawn.1
        );
    }

    /// Gathers every edge, then keeps the picture.
    fn snapshot(&mut self, nodes: usize, name: &str) {
        self.painter.forget();
        let began = Instant::now();
        let mut pictures = 1;
        while self.frame().2 {
            pictures += 1;
        }
        println!(
            "BENCH {nodes} {name} full_after_frames={pictures} ms={:.1}",
            began.elapsed().as_secs_f64() * 1000.0
        );
        let Ok(out) = std::env::var("ATLAS_BENCH_OUT") else {
            return;
        };
        let (width, height) = pixels(&self.view());
        let row = (width * 4).next_multiple_of(256);
        let device = &self.painter.device;
        let buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: u64::from(row * height),
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let mut encoder = device.create_command_encoder(&Default::default());
        encoder.copy_texture_to_buffer(
            self.target.as_image_copy(),
            wgpu::TexelCopyBufferInfo {
                buffer: &buffer,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(row),
                    rows_per_image: None,
                },
            },
            self.target.size(),
        );
        self.painter.queue.submit([encoder.finish()]);
        buffer.map_async(wgpu::MapMode::Read, .., |mapped| {
            mapped.expect("the picture is readable");
        });
        self.wait();
        let data = buffer.get_mapped_range(..).expect("the picture is mapped");
        let rgba: Vec<u8> = data
            .chunks_exact(row as usize)
            .flat_map(|line| &line[..width as usize * 4])
            .copied()
            .collect::<Vec<u8>>()
            .as_chunks::<4>()
            .0
            .iter()
            .flat_map(|p| [p[2], p[1], p[0], 255])
            .collect();
        image::save_buffer(
            format!("{out}/{nodes}-{name}.png"),
            &rgba,
            width,
            height,
            image::ExtendedColorType::Rgba8,
        )
        .expect("the picture is saved");
    }
}

/// What the process holds, as `footprint` counts it.
pub(super) fn footprint(nodes: usize, when: &str) {
    let pid = std::process::id().to_string();
    let Ok(said) = std::process::Command::new("footprint").arg(&pid).output() else {
        return;
    };
    let said = String::from_utf8_lossy(&said.stdout);
    let whole = std::env::var("ATLAS_BENCH_REGIONS").is_ok();
    for line in said.lines() {
        // The total, and on request the table of what makes it up.
        if line.contains("Footprint:") || (whole && line.contains("B ")) {
            println!("BENCH {nodes} footprint {when}: {}", line.trim());
        }
    }
}

fn run(name: &str, nodes: usize) {
    let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
    let adapter =
        pollster::block_on(instance.request_adapter(&Default::default())).expect("there is a GPU");
    footprint(nodes, "empty");
    let scene = scene(name, nodes);
    println!(
        "BENCH {nodes} scene={name} links={}",
        scene.data.links().len()
    );
    let mut model = Model::default();
    model.put(scene.data, scene.places);
    model.layout = None;
    footprint(nodes, "model");
    let painter = Painter::new(&adapter, FORMAT).expect("the GPU opens");
    footprint(nodes, "device");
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
    fit(
        &mut model,
        Bounds::new(point(px(0.0), px(0.0)), size(px(BOX.0), px(BOX.1))),
    );
    let mut stand = Stand {
        painter,
        target,
        model,
        focus: None,
        pointer: None,
        colors: Colors {
            background: 0x22_2118,
            foreground: 0xf0_eee6,
            muted: 0x8f_8a80,
            accent: 0xc9_962f,
            kinds: [0x8f_8a80; 6],
        },
    };
    let whole = stand.model.camera;
    stand.snapshot(nodes, "whole");
    println!(
        "BENCH {nodes} whole at rest: dots={:.3} edges_in_sight_short_enough={:.3}",
        stand.shares().0,
        stand.drawable()
    );
    footprint(nodes, "drawn");
    let pan = |stand: &mut Stand, i: usize| {
        stand.model.camera.pan.0 += if i % 60 < 30 { 4.0 } else { -4.0 };
    };
    stand.phase(nodes, "pan", pan);
    // Between: a third of the way in, where haze gives way to dots.
    stand.model.camera.zoom = whole.zoom.sqrt();
    stand.snapshot(nodes, "mid");
    stand.model.camera = whole;
    stand.phase(nodes, "zoom", |stand, i| {
        stand.model.camera.zoom *= if i < FRAMES / 2 { 1.04 } else { 1.0 / 1.04 };
    });
    stand.phase(nodes, "layout", |stand, _| stand.model.places_version += 1);
    stand.phase(nodes, "hover", |stand, i| {
        stand.pointer = Some(i * 997 % nodes);
    });
    stand.snapshot(nodes, "hover");
    (stand.pointer, stand.focus) = (None, None);
    // Close by: notes a few steps apart, a small part of the graph in sight.
    stand.model.camera = whole;
    stand.model.camera.zoom = 1.0;
    stand.phase(nodes, "near-pan", pan);
    stand.painter.forget();
    stand.frame();
    stand.snapshot(nodes, "near");
    println!(
        "BENCH {nodes} near at rest: dots={:.3} edges_in_sight_short_enough={:.3}",
        stand.shares().0,
        stand.drawable()
    );
    footprint(nodes, "end");
}

#[test]
#[ignore = "a measurement, run by hand"]
fn frames_without_a_window() {
    let sizes = std::env::var("ATLAS_BENCH_NODES").unwrap_or_else(|_| "100000".into());
    let scenes = std::env::var("ATLAS_BENCH_SCENE").unwrap_or_else(|_| "notes,random".into());
    for name in scenes.split(',') {
        for nodes in sizes.split(',').filter_map(|n| n.parse().ok()) {
            run(name, nodes);
        }
    }
}
