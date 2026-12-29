//! The graph's own surface under the window's content: an `NSView` that GPUI
//! places like an element, drawn into with wgpu. macOS only: elsewhere the
//! graph is painted by GPUI (`graph_paint_gpui`).

use std::ptr::NonNull;

use gpui::{App, Bounds, NativeView, Pixels, Window};
use objc2::rc::Retained;
use objc2::MainThreadMarker;
use objc2_app_kit::NSView;
use wgpu::rwh::{AppKitDisplayHandle, AppKitWindowHandle, RawDisplayHandle, RawWindowHandle};

use super::graph_look::{floor_radius, Sight, View};
use super::graph_model::Model;
use super::graph_paint::Colors;
use super::graph_swap::{Drawn, Swap};
use super::graph_warm;

pub(crate) struct Surface {
    // Dropped in this order: what draws into the view goes before the view.
    swap: Swap,
    native: NativeView,
    _view: Retained<NSView>,
}

impl Surface {
    pub(crate) fn open(window: &mut Window, cx: &mut App) -> Option<Self> {
        Self::try_open(window, cx)
            .map_err(|error| eprintln!("[atlas-graph] no surface: {error}"))
            .ok()
    }

    fn try_open(window: &mut Window, cx: &mut App) -> Result<Self, String> {
        let main = MainThreadMarker::new().ok_or("not on the main thread")?;
        let view = NSView::new(main);
        view.setWantsLayer(true);
        let raw = NonNull::from(&*view).cast();
        let gear = graph_warm::take()?;
        // SAFETY: `view` is a live `NSView` that the returned value keeps, and
        // drops after the surface.
        let surface = unsafe {
            gear.instance
                .create_surface_unsafe(wgpu::SurfaceTargetUnsafe::RawHandle {
                    raw_display_handle: Some(RawDisplayHandle::AppKit(AppKitDisplayHandle::new())),
                    raw_window_handle: RawWindowHandle::AppKit(AppKitWindowHandle::new(raw)),
                })
        }
        .map_err(|error| error.to_string())?;
        let swap = Swap::new(gear, surface)?;
        // SAFETY: `view` is a live `NSView` in no other hierarchy, and nothing
        // here moves or resizes it.
        let native = unsafe { NativeView::new(raw, window, cx) }.map_err(|e| e.to_string())?;
        Ok(Self {
            swap,
            native,
            _view: view,
        })
    }

    /// The element that shows the surface.
    pub(crate) fn element(&self) -> NativeView {
        self.native.clone()
    }

    #[allow(clippy::too_many_arguments, reason = "one frame's worth of context")]
    /// Draws into `bounds`. Returns the smallest radius nodes have there.
    pub(crate) fn draw(
        &mut self,
        model: &Model,
        focus: Option<usize>,
        colors: Colors,
        links: f32,
        bounds: Bounds<Pixels>,
        window: &Window,
        cx: &mut App,
    ) -> (f32, Drawn) {
        let size = (f32::from(bounds.size.width), f32::from(bounds.size.height));
        self.native.set_background(gpui::rgb(colors.background), cx);
        let view = View::new(&Sight {
            camera: model.camera,
            colors,
            size,
            scale: window.scale_factor(),
            focus,
            nodes: model.positions.len(),
            edges: model.data.links().len(),
            seen: model.in_sight(size),
            spacing: model.spacing,
            links,
        });
        let floor = floor_radius(size, model.positions.len());
        (floor, self.swap.draw(model, view, model.in_sight(size)))
    }
}
