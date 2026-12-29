//! The painter's pictures shown on a surface: its size, and what to do when
//! it gives no texture.

use super::graph_gpu::{pixels, Painter};
use super::graph_look::View;
use super::graph_model::Model;

pub(crate) enum Drawn {
    Done,
    /// A picture was drawn and there are edges left to add to it.
    More,
    /// The surface gave no picture now; ask again.
    Later,
    /// The surface is of no further use.
    Failed(&'static str),
}

pub(crate) struct Swap {
    painter: Painter,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    configured: bool,
}

impl Swap {
    pub(crate) fn new(
        instance: &wgpu::Instance,
        surface: wgpu::Surface<'static>,
    ) -> Result<Self, String> {
        let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            compatible_surface: Some(&surface),
            ..Default::default()
        }))
        .map_err(|error| error.to_string())?;
        let mut config = surface
            .get_default_config(&adapter, 1, 1)
            .ok_or("the adapter cannot draw on the surface")?;
        // The theme's colours are written as they are, the way GPUI writes them.
        config.format = wgpu::TextureFormat::Bgra8Unorm;
        config.desired_maximum_frame_latency = 1;
        Ok(Self {
            painter: Painter::new(&adapter, config.format)?,
            surface,
            config,
            configured: false,
        })
    }

    pub(crate) fn draw(&mut self, model: &Model, view: View, seen: f32) -> Drawn {
        if !self.painter.pending(model, &view) {
            return Drawn::Done;
        }
        let (width, height) = pixels(&view);
        if !self.configured || (width, height) != (self.config.width, self.config.height) {
            (self.config.width, self.config.height) = (width, height);
            self.surface.configure(&self.painter.device, &self.config);
            self.configured = true;
            self.painter.forget();
        }
        use wgpu::CurrentSurfaceTexture as Current;
        let frame = match self.surface.get_current_texture() {
            Current::Success(frame) | Current::Suboptimal(frame) => frame,
            Current::Timeout | Current::Occluded => return Drawn::Later,
            Current::Outdated => {
                self.configured = false;
                return Drawn::Later;
            }
            Current::Lost => return Drawn::Failed("the surface was lost"),
            Current::Validation => return Drawn::Failed("the surface was refused"),
        };
        let target = frame.texture.create_view(&Default::default());
        let more = self.painter.paint(model, view, seen, &target);
        self.painter.queue.present(frame);
        if more {
            Drawn::More
        } else {
            Drawn::Done
        }
    }
}
