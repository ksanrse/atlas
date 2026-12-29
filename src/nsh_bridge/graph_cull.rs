//! Lists of edges made by the GPU and drawn indirectly: those in sight, when
//! the view is close by and most are not, and those of the node pointed at. The
//! processor never walks the edges, and the vertex stage never sees the rest.

use wgpu::util::{BufferInitDescriptor, DeviceExt};

use super::graph_pipelines::Pipelines;

/// A list of edges and the arguments that draw it.
struct List {
    args: wgpu::Buffer,
    finding: wgpu::BindGroup,
    listed: wgpu::BindGroup,
}

impl List {
    fn new(device: &wgpu::Device, pipelines: &Pipelines, edges: u32) -> Self {
        let list = device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: u64::from(edges.max(4)) * 4,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let args = device.create_buffer_init(&BufferInitDescriptor {
            label: None,
            contents: bytemuck::cast_slice(&START),
            usage: wgpu::BufferUsages::STORAGE
                | wgpu::BufferUsages::INDIRECT
                | wgpu::BufferUsages::COPY_DST,
        });
        let group = |layout, entries: &[(u32, &wgpu::Buffer)]| {
            let entries: Vec<wgpu::BindGroupEntry> = entries
                .iter()
                .map(|&(binding, buffer)| wgpu::BindGroupEntry {
                    binding,
                    resource: buffer.as_entire_binding(),
                })
                .collect();
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout,
                entries: &entries,
            })
        };
        Self {
            finding: group(&pipelines.finding, &[(2, &list), (3, &args)]),
            listed: group(&pipelines.listed, &[(1, &list)]),
            args,
        }
    }

    fn make(
        &self,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        scene: &wgpu::BindGroup,
        [each, end]: [&wgpu::ComputePipeline; 2],
        edges: u32,
    ) {
        queue.write_buffer(&self.args, 0, bytemuck::cast_slice(&START));
        let mut pass = encoder.begin_compute_pass(&Default::default());
        pass.set_bind_group(0, scene, &[]);
        pass.set_bind_group(1, &self.finding, &[]);
        pass.set_pipeline(each);
        pass.dispatch_workgroups(edges.div_ceil(128), 1, 1);
        pass.set_pipeline(end);
        pass.dispatch_workgroups(1, 1, 1);
    }
}

/// Four vertices a quad, and nothing to draw yet: one draw for the edges and
/// one for their ends.
const START: [u32; 8] = [4, 0, 0, 0, 4, 0, 0, 0];

/// The most edges of one node that are lit.
const LIT: u32 = 65_536;

pub(crate) struct Cull {
    cull: [wgpu::ComputePipeline; 2],
    touch: [wgpu::ComputePipeline; 2],
    picked: wgpu::RenderPipeline,
    lit: wgpu::RenderPipeline,
    ends: wgpu::RenderPipeline,
    seen: List,
    near: List,
}

impl Cull {
    /// The list in sight holds several budgets: the graph is denser in places
    /// than the share of its box in sight tells.
    pub(crate) fn new(device: &wgpu::Device, pipelines: &Pipelines, budget: u32) -> Self {
        Self {
            cull: [pipelines.cull.clone(), pipelines.cull_end.clone()],
            touch: [pipelines.touch.clone(), pipelines.touch_end.clone()],
            picked: pipelines.picked.clone(),
            lit: pipelines.lit.clone(),
            ends: pipelines.ends.clone(),
            seen: List::new(device, pipelines, budget.saturating_mul(4)),
            near: List::new(device, pipelines, LIT),
        }
    }

    /// Lists those of `edges` edges that are in sight.
    pub(crate) fn find(
        &self,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        scene: &wgpu::BindGroup,
        edges: u32,
    ) {
        let [each, end] = &self.cull;
        self.seen.make(queue, encoder, scene, [each, end], edges);
    }

    /// Lists those of all `edges` edges that the node pointed at has.
    pub(crate) fn light(
        &self,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        scene: &wgpu::BindGroup,
        edges: u32,
    ) {
        let [each, end] = &self.touch;
        self.near.make(queue, encoder, scene, [each, end], edges);
    }

    /// Draws those in sight into the pass edges add up in; the scene is bound.
    pub(crate) fn draw(&self, pass: &mut wgpu::RenderPass<'_>) {
        pass.set_pipeline(&self.picked);
        pass.set_bind_group(1, &self.seen.listed, &[]);
        pass.draw_indirect(&self.seen.args, 0);
    }

    /// Draws the lit edges; the scene is bound.
    pub(crate) fn draw_lit(&self, pass: &mut wgpu::RenderPass<'_>) {
        pass.set_pipeline(&self.lit);
        pass.set_bind_group(1, &self.near.listed, &[]);
        pass.draw_indirect(&self.near.args, 0);
    }

    /// Draws the nodes at their ends; the scene is bound.
    pub(crate) fn draw_ends(&self, pass: &mut wgpu::RenderPass<'_>) {
        pass.set_pipeline(&self.ends);
        pass.set_bind_group(1, &self.near.listed, &[]);
        pass.draw_indirect(&self.near.args, 16);
    }
}
