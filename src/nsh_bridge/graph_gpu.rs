//! The instanced graph drawn with wgpu into a given texture: 8 bytes of place and 4 of style a
//! node, 8 bytes an edge, one uniform for the camera. Buffers are written only
//! when what they hold changes. Edges add up in a texture of their own, at most
//! `BUDGET` of them a picture: a moving view shows an even sample of them at
//! their full weight, a still one gathers the rest and then draws nothing.

use wgpu::util::{BufferInitDescriptor, DeviceExt};

use super::graph_cull::Cull;
use super::graph_density::{Hubs, Sum};
use super::graph_look::View;
use super::graph_model::Model;
use super::graph_pipelines::Pipelines;

/// Edges added to the picture at once.
pub(crate) const BUDGET: u32 = 120_000;

/// What the buffers hold.
struct Held {
    data: u64,
    places: u64,
    place: wgpu::Buffer,
    all: wgpu::BindGroup,
    count: (u32, u32),
    hubs: Hubs,
}

pub(crate) struct Painter {
    pub(crate) device: wgpu::Device,
    pub(crate) queue: wgpu::Queue,
    pipelines: Pipelines,
    uniform: wgpu::Buffer,
    sum: Option<Sum>,
    held: Option<Held>,
    cull: Cull,
    drawn: Option<(View, u64, u64)>,
}

/// The pixels a view takes.
pub(crate) fn pixels(view: &View) -> (u32, u32) {
    let side = |length: f32| (length * view.scale).round() as u32;
    (side(view.size[0]), side(view.size[1]))
}

impl Painter {
    pub(crate) fn new(
        adapter: &wgpu::Adapter,
        format: wgpu::TextureFormat,
    ) -> Result<Self, String> {
        let (device, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            required_limits: adapter.limits(),
            memory_hints: wgpu::MemoryHints::MemoryUsage,
            ..Default::default()
        }))
        .map_err(|error| error.to_string())?;
        let pipelines = Pipelines::new(&device, format);
        let uniform = device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: size_of::<View>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let cull = Cull::new(&device, &pipelines, BUDGET);
        Ok(Self {
            device,
            queue,
            pipelines,
            uniform,
            sum: None,
            held: None,
            cull,
            drawn: None,
        })
    }

    /// True when the last picture is not what this one would be: something
    /// seen has changed, or there are edges still to gather.
    pub(crate) fn pending(&self, model: &Model, view: &View) -> bool {
        let (width, height) = pixels(view);
        let key = (*view, model.data_version, model.places_version);
        let gathered = self.sum.as_ref().map_or(0, |sum| sum.edges);
        width > 0
            && height > 0
            && (self.drawn != Some(key)
                || view.links > 0.0 && (gathered as usize) < model.data.links().len())
    }

    /// The nodes drawn as dots and the edges gathered into the last picture.
    #[cfg(all(test, target_os = "macos", feature = "graph-profile"))]
    pub(crate) fn drawn_of(&self, view: &View) -> (u32, u32) {
        let dots = self.held.as_ref().map_or(0, |held| {
            if view.dense < 1.0 {
                held.count.0
            } else {
                held.hubs.count
            }
        });
        (dots, self.sum.as_ref().map_or(0, |sum| sum.edges))
    }

    /// Forgets the last picture: the next one is drawn whatever it holds.
    pub(crate) fn forget(&mut self) {
        self.drawn = None;
    }

    fn style(model: &Model, i: usize) -> u32 {
        u32::from(model.data.records()[i].kind()) | (u32::from(model.radius[i]) << 16)
    }

    fn storage(&self, contents: &[u8]) -> wgpu::Buffer {
        // A binding cannot be empty.
        let none = [0u8; 16];
        self.device.create_buffer_init(&BufferInitDescriptor {
            label: None,
            contents: if contents.is_empty() { &none } else { contents },
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
        })
    }

    /// Brings the buffers up to what the model holds.
    fn hold(&mut self, model: &Model) {
        let same = self
            .held
            .as_ref()
            .is_some_and(|held| held.data == model.data_version);
        if !same {
            // The old buffers go before the new ones are made.
            self.held = None;
            let place = self.storage(bytemuck::cast_slice(&model.positions));
            let styles: Vec<u32> = (0..model.positions.len())
                .map(|i| Self::style(model, i))
                .collect();
            let style = self.storage(bytemuck::cast_slice(&styles));
            let edges = self.storage(bytemuck::cast_slice(model.data.links()));
            let all = self
                .pipelines
                .scene(&self.device, &self.uniform, [&place, &edges, &style]);
            self.held = Some(Held {
                data: model.data_version,
                places: model.places_version,
                place,
                all,
                hubs: Hubs::new(&self.device, &self.pipelines, &model.radius, &styles),
                count: (
                    model.positions.len() as u32,
                    model.data.links().len() as u32,
                ),
            });
        }
        let Some(held) = &mut self.held else {
            return;
        };
        if held.places != model.places_version {
            self.queue
                .write_buffer(&held.place, 0, bytemuck::cast_slice(&model.positions));
            held.places = model.places_version;
        }
    }

    /// Draws the model into `target`, which is as large as the view. Returns
    /// whether edges are left to add to the picture.
    pub(crate) fn paint(
        &mut self,
        model: &Model,
        mut view: View,
        view_seen: f32,
        target: &wgpu::TextureView,
    ) -> bool {
        let key = (view, model.data_version, model.places_version);
        let (width, height) = pixels(&view);
        self.hold(model);
        let fine = view.fine / view.scale;
        let size = ((width as f32 * fine) as u32, (height as f32 * fine) as u32);
        if self.sum.as_ref().map(|sum| sum.size) != Some(size) {
            // The old textures go before the new ones are made.
            self.sum = None;
            let cells = (view.size[0] as u32 / 2, view.size[1] as u32 / 2);
            self.sum = Some(Sum::new(&self.device, &self.pipelines, size, cells));
        }
        let (Some(held), Some(sum)) = (&self.held, &mut self.sum) else {
            return false;
        };
        view.hub = held.hubs.radius;
        let of = (view.unfocused(), model.data_version, model.places_version);
        let fresh = sum.of != Some(of);
        if fresh {
            (sum.of, sum.edges) = (Some(of), 0);
        }
        let from = sum.edges;
        // Close by, few of the edges are in sight: a culling pass looks through
        // as many as hold a budget's worth of them. In a crowd the haze holds
        // the picture, and a frame takes no more than it may draw: it stays
        // quick however far the zoom.
        let step = if view.dense > 0.0 {
            BUDGET
        } else {
            ((BUDGET as f32 / view_seen.max(1e-6)) as u32).max(BUDGET)
        };
        let culled = step > BUDGET;
        // Links that are not drawn are not gathered either.
        let linked = view.links > 0.0;
        if linked {
            sum.edges = held.count.1.min(from.saturating_add(step));
        }
        (view.first, view.last) = (from, sum.edges);
        view.share = held.count.1.max(1) as f32 / sum.edges.max(1) as f32;
        self.queue
            .write_buffer(&self.uniform, 0, bytemuck::bytes_of(&view));
        let mut encoder = self.device.create_command_encoder(&Default::default());
        if fresh || sum.edges > from {
            if linked {
                if culled {
                    self.cull
                        .find(&self.queue, &mut encoder, &held.all, sum.edges - from);
                }
                let load = if from == 0 {
                    wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT)
                } else {
                    wgpu::LoadOp::Load
                };
                let mut pass = begin(&mut encoder, &sum.edge_target, load);
                pass.set_bind_group(0, &held.all, &[]);
                if culled {
                    self.cull.draw(&mut pass);
                } else {
                    pass.set_pipeline(&self.pipelines.edges_count);
                    pass.draw(0..4, from..sum.edges);
                }
            }
            if view.dense > 0.0 && fresh {
                let clear = wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT);
                let mut pass = begin(&mut encoder, &sum.node_target, clear);
                pass.set_bind_group(0, &held.all, &[]);
                pass.set_pipeline(&self.pipelines.nodes_count);
                pass.draw(0..held.count.0, 0..1);
            }
            sum.measure(&self.pipelines, &mut encoder, &held.all);
        }
        let pointed = view.focused != 0;
        let lit = pointed && linked;
        if lit {
            self.cull
                .light(&self.queue, &mut encoder, &held.all, held.count.1);
        }
        {
            let [r, g, b] = [0, 1, 2].map(|i| f64::from(view.background()[i]));
            let background = wgpu::LoadOp::Clear(wgpu::Color { r, g, b, a: 1.0 });
            let mut pass = begin(&mut encoder, target, background);
            pass.set_pipeline(&self.pipelines.resolve);
            pass.set_bind_group(0, &held.all, &[]);
            pass.set_bind_group(1, &sum.shading, &[]);
            pass.draw(0..3, 0..1);
            if lit {
                self.cull.draw_lit(&mut pass);
            }
            if view.dense < 1.0 {
                pass.set_pipeline(&self.pipelines.dots);
                pass.draw(0..4, 0..held.count.0);
            }
            if view.dense > 0.0 {
                pass.set_pipeline(&self.pipelines.hubs);
                pass.set_bind_group(1, &held.hubs.group, &[]);
                pass.draw(0..4, 0..held.hubs.count);
            }
            if lit {
                self.cull.draw_ends(&mut pass);
            }
            if pointed {
                pass.set_pipeline(&self.pipelines.one);
                pass.draw(0..4, 0..1);
            }
        }
        let more = linked && sum.edges < held.count.1;
        self.queue.submit([encoder.finish()]);
        self.drawn = Some(key);
        more
    }
}

fn begin<'a>(
    encoder: &'a mut wgpu::CommandEncoder,
    view: &wgpu::TextureView,
    load: wgpu::LoadOp<wgpu::Color>,
) -> wgpu::RenderPass<'a> {
    encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
        color_attachments: &[Some(wgpu::RenderPassColorAttachment {
            view,
            depth_slice: None,
            resolve_target: None,
            ops: wgpu::Operations {
                load,
                store: wgpu::StoreOp::Store,
            },
        })],
        ..Default::default()
    })
}
