//! Atlas's Rust side, linked into the app `nsh package` builds: the screens in
//! `ui/` import it as `atlas`.
mod app;
mod appearance;
mod assets;
mod audio;
mod brand;
mod games;
mod host;
mod leave;
mod link_preview;
mod model;
mod note_pdf;
mod nsh_bridge;
mod palettes;
mod store;

use nsh_core::prelude::*;
use nsh_gpu::GpuRegistry;

#[native_module("atlas")]
fn native(registry: &mut Registry) {
    registry
        .module::<host::Atlas>()
        .gpu_renderer("atlas.graph", nsh_bridge::graph::NoteGraph::default);
}
