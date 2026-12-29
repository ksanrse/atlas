//! The graph profiler's side of the app, built only with `graph-profile`: a
//! scripted tour of the graph page, a stopwatch around each stage of a frame
//! and the sizes of what the graph keeps. `scripts/graph-profile.py` runs it
//! and turns the `PROF` lines on stderr into tables.

use std::cell::RefCell;
use std::hint::black_box;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use gpui::{point, px, Window};
#[cfg(not(target_os = "macos"))]
use gpui::{Bounds, Pixels, Point};

use super::graph_widget::GraphState;
use super::stress_notes::stress_notes;
use crate::store::Note;

/// Frames in each phase of the tour, and at rest before it.
const PHASE: u32 = 120;
const REST: u32 = 40;

#[derive(Default)]
struct Watch {
    last: Option<Instant>,
    laps: Vec<(&'static str, f64)>,
    step: u32,
    ballast: Vec<u8>,
}

thread_local! {
    static WATCH: RefCell<Watch> = RefCell::default();
}

fn number(name: &str) -> Option<usize> {
    std::env::var(name).ok()?.parse().ok()
}

fn millis(since: Instant) -> f64 {
    since.elapsed().as_secs_f64() * 1000.0
}

fn epoch() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0.0, |d| d.as_secs_f64())
}

/// Puts `ATLAS_STRESS` load notes in front of the demo ones.
pub(crate) fn stress(notes: &mut Vec<Note>) {
    if let Some(count) = number("ATLAS_STRESS") {
        notes.splice(0..0, stress_notes(count));
    }
}

/// Ends the stage that has just run.
pub(crate) fn mark(stage: &'static str) {
    // A delay of a known length, to check that it shows up where it was put.
    // It spins: a sleep in a background app overshoots by half.
    if stage == "edges" {
        if let Some(ms) = number("ATLAS_PROFILE_DELAY_MS") {
            let began = Instant::now();
            while millis(began) < ms as f64 {
                std::hint::spin_loop();
            }
        }
    }
    WATCH.with_borrow_mut(|watch| {
        if let Some(last) = watch.last.replace(Instant::now()) {
            watch.laps.push((stage, millis(last)));
        }
    });
}

#[cfg(not(target_os = "macos"))]
/// Culling happens inside the drawing loops, so its cost is taken by a pass of
/// its own that draws nothing. It is not part of the frame's sum.
pub(crate) fn cull_probe(bounds: Bounds<Pixels>, at: &[Point<Pixels>], links: &[[u32; 2]]) {
    let began = Instant::now();
    let nodes = at.iter().filter(|p| bounds.contains(p)).count();
    let edges = links
        .iter()
        .filter(|&&[a, b]| {
            let (a, b) = (at[a as usize], at[b as usize]);
            bounds.intersects(&Bounds::from_corners(a.min(&b), a.max(&b)).dilate(px(1.0)))
        })
        .count();
    black_box((nodes, edges));
    let spent = millis(began);
    WATCH.with_borrow_mut(|watch| {
        watch.laps.push(("cull_probe", spent));
        watch.last = Some(Instant::now());
    });
}

pub(crate) fn begin() {
    WATCH.with_borrow_mut(|watch| {
        watch.laps.clear();
        watch.last = Some(Instant::now());
        if watch.ballast.is_empty() {
            if let Some(mb) = number("ATLAS_PROFILE_BALLAST_MB") {
                watch.ballast = ballast(mb << 20);
            }
        }
    });
}

/// Memory of a known size, written to so that it is really held.
#[inline(never)]
fn ballast(bytes: usize) -> Vec<u8> {
    black_box(vec![1u8; bytes])
}

/// Prints the frame's stages and moves the tour on; true while the tour wants
/// another frame.
pub(crate) fn end(state: &mut GraphState, running: bool, window: &mut Window) -> bool {
    let count = state.model.positions.len();
    // A check by hand: the tour must not move the view from under the pointer.
    if count <= 100 || std::env::var_os("ATLAS_PROFILE_MANUAL").is_some() {
        return false;
    }
    let step = WATCH.with_borrow_mut(|watch| {
        if watch.step > 0 || !running {
            watch.step += 1;
        }
        watch.step
    });
    let centre = state.bounds.center();
    let phase = match step {
        0 => "layout",
        s if s <= REST => "rest",
        s if s <= REST + PHASE => {
            let way = if (s - REST) % 60 < 30 { 4.0 } else { -4.0 };
            state.model.camera.pan.0 += way;
            state.model.camera.follows = false;
            "pan"
        }
        s if s <= REST + 2 * PHASE => {
            let near = (s - REST - PHASE) <= PHASE / 2;
            state.zoom_at(if near { 1.03 } else { 1.0 / 1.03 }, centre);
            "zoom"
        }
        s if s <= REST + 3 * PHASE => {
            let turn = s as f32 / 15.0;
            let at = centre + point(px(turn.cos() * 150.0), px(turn.sin() * 150.0));
            let place = state.place(at);
            state.model.camera.follows = false;
            if let Some(layout) = &state.model.layout {
                layout.pin(0, [place.0, place.1]);
            }
            "drag"
        }
        s => {
            if s == REST + 3 * PHASE + 1 {
                if let Some(layout) = &state.model.layout {
                    layout.release(0);
                }
                model_sizes(state);
            }
            "after"
        }
    };
    let probe = centre + point(px((step % 90) as f32 - 45.0), px((step % 70) as f32 - 35.0));
    let began = Instant::now();
    black_box(state.node_at(probe));
    let hit = millis(began);
    WATCH.with_borrow_mut(|watch| watch.laps.push(("hit", hit)));
    WATCH.with_borrow(|watch| {
        let laps: Vec<String> = watch
            .laps
            .iter()
            .map(|(stage, ms)| format!("{stage}={ms:.3}"))
            .collect();
        eprintln!("PROF frame {phase} {:.6} {}", epoch(), laps.join(" "));
    });
    let touring = step > 0 && step <= REST + 3 * PHASE + 1;
    if touring {
        window.request_animation_frame();
    }
    touring
}

pub(super) fn size(owner: &str, bytes: usize) {
    eprintln!("PROF bytes {bytes} {owner}");
}

fn model_sizes(state: &GraphState) {
    let model = &state.model;
    size("модель: id", model.data.library().ids.bytes());
    size(
        "модель: records",
        model.data.library().records.capacity() * 4,
    );
    size("модель: links", model.data.links().len() * 8);
    size(
        "модель: radius, positions",
        model.radius.capacity() * 2 + model.positions.capacity() * 8,
    );
}

/// How long the layout's ticks took, once it comes to rest.
#[derive(Default)]
pub(crate) struct Ticks {
    all: Vec<f64>,
}

impl Ticks {
    pub(crate) fn add(&mut self, lap: Instant) {
        self.all.push(millis(lap));
    }

    pub(crate) fn rest(&mut self) {
        if self.all.is_empty() {
            return;
        }
        self.all.sort_by(f64::total_cmp);
        let at = |share: usize| self.all[(self.all.len() - 1) * share / 100];
        eprintln!(
            "PROF layout ticks={} p50={:.2} p95={:.2} worst={:.2}",
            self.all.len(),
            at(50),
            at(95),
            at(100)
        );
        self.all.clear();
    }
}
