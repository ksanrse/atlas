//! The GPU made ready for the graph before anyone opens it: the device and the
//! pipelines need no window, so they are made on a thread of their own once
//! the app's window is open. macOS only, as the surface is.

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread::JoinHandle;

use super::graph_gpu::Painter;

/// The theme's colours are written as they are, the way GPUI writes them.
pub(crate) const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Bgra8Unorm;

/// All of the surface that needs no view.
pub(crate) struct Gear {
    pub(crate) instance: wgpu::Instance,
    pub(crate) adapter: wgpu::Adapter,
    pub(crate) painter: Painter,
}

enum Warm {
    Cold,
    Warming(JoinHandle<Result<Gear, String>>),
    /// The graph has opened: from here on it makes its own.
    Taken,
}

static WARM: Mutex<Warm> = Mutex::new(Warm::Cold);

fn state() -> MutexGuard<'static, Warm> {
    WARM.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Starts making the gear, unless the graph has asked for it already.
pub(crate) fn warm() {
    let mut warm = state();
    if !matches!(*warm, Warm::Cold) {
        return;
    }
    match std::thread::Builder::new()
        .name("graph-warm".into())
        .spawn(make)
    {
        Ok(thread) => *warm = Warm::Warming(thread),
        Err(error) => eprintln!("[atlas-graph] not made ready ahead: {error}"),
    }
}

/// The gear made ahead, waiting for what is left of it, or a new one.
pub(crate) fn take() -> Result<Gear, String> {
    let was = std::mem::replace(&mut *state(), Warm::Taken);
    let ahead = match was {
        Warm::Warming(thread) => thread.join().ok().and_then(Result::ok),
        Warm::Cold | Warm::Taken => None,
    };
    ahead.map_or_else(make, Ok)
}

fn make() -> Result<Gear, String> {
    let mut descriptor = wgpu::InstanceDescriptor::new_without_display_handle();
    descriptor.backends = wgpu::Backends::METAL;
    let instance = wgpu::Instance::new(descriptor);
    let adapter = pollster::block_on(instance.request_adapter(&Default::default()))
        .map_err(|error| error.to_string())?;
    Ok(Gear {
        painter: Painter::new(&adapter, FORMAT)?,
        instance,
        adapter,
    })
}
