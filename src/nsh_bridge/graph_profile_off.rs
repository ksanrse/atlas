//! What the graph's profiler (`graph_profile.rs`) is in an ordinary build:
//! calls that do nothing and compile away.

use gpui::Window;
#[cfg(not(target_os = "macos"))]
use gpui::{Bounds, Pixels, Point};

use super::graph_widget::GraphState;
use crate::store::Note;

#[inline(always)]
pub(crate) fn stress() -> impl Iterator<Item = Note> {
    std::iter::empty()
}

#[inline(always)]
pub(crate) fn begin() {}

#[inline(always)]
pub(crate) fn mark(_: &'static str) {}

#[cfg(not(target_os = "macos"))]
#[inline(always)]
pub(crate) fn cull_probe(_: Bounds<Pixels>, _: &[Point<Pixels>], _: &[[u32; 2]]) {}

#[inline(always)]
pub(crate) fn end(_: &mut GraphState, _: bool, _: &mut Window) -> bool {
    false
}

#[derive(Default)]
pub(crate) struct Ticks {}

impl Ticks {
    #[inline(always)]
    pub(crate) fn add(&mut self, _: std::time::Instant) {}

    #[inline(always)]
    pub(crate) fn rest(&mut self) {}
}
