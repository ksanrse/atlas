//! What a picture is gathered in: the edges added up, the nodes added up for
//! views too crowded to tell them apart, the means of both, which the shades
//! are measured against, and the biggest nodes, drawn as dots over it all.

use wgpu::util::{BufferInitDescriptor, DeviceExt};

use super::graph_look::View;
use super::graph_pipelines::Pipelines;

/// Nodes drawn as dots of their own in a crowded view.
const HUBS: usize = 500;

/// The radius * 256 of a node with no links.
const BARE: u16 = 6 * 256;

/// The biggest nodes of a graph: their numbers, and the smallest radius
/// among them.
pub(crate) struct Hubs {
    pub(crate) group: wgpu::BindGroup,
    pub(crate) count: u32,
    pub(crate) radius: u32,
}

impl Hubs {
    /// Picks them by the radius of every node, `radius * 256`. Nodes of one
    /// size are taken all or none, so no order of theirs shows.
    /// `styles` are the nodes' packed words: those of records other than
    /// notes are drawn among the biggest, so their colours show in a crowd.
    pub(crate) fn new(
        device: &wgpu::Device,
        pipelines: &Pipelines,
        radius: &[u16],
        styles: &[u32],
    ) -> Self {
        let mut of_size = vec![0u32; 1 << 16];
        let mut over = 0u64;
        for &size in radius {
            of_size[usize::from(size)] += 1;
            over += u64::from(size.saturating_sub(BARE));
        }
        // A centre stands out: twice as far over a bare node as most are.
        let stands_out = usize::from(BARE) + 2 * (over / radius.len().max(1) as u64) as usize;
        let mut least = of_size.len();
        let mut picked = 0;
        while least > stands_out && picked + of_size[least - 1] as usize <= HUBS {
            least -= 1;
            picked += of_size[least] as usize;
        }
        let big = |i: usize| usize::from(radius[i]) >= least;
        let mut list: Vec<u32> = (0..radius.len() as u32)
            .filter(|&i| big(i as usize))
            .collect();
        list.extend(coloured(styles, big));
        let count = list.len() as u32;
        // A binding cannot be empty.
        list.resize(list.len().max(4), 0);
        let buffer = device.create_buffer_init(&BufferInitDescriptor {
            label: None,
            contents: bytemuck::cast_slice(&list),
            usage: wgpu::BufferUsages::STORAGE,
        });
        Self {
            group: device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout: &pipelines.listed,
                entries: &[wgpu::BindGroupEntry {
                    binding: 1,
                    resource: buffer.as_entire_binding(),
                }],
            }),
            count,
            radius: least as u32,
        }
    }
}

/// The nodes of another colour than the notes', an even part of them when
/// there are more than the list of the biggest may hold.
fn coloured<'a>(
    styles: &'a [u32],
    big: impl Fn(usize) -> bool + Copy + 'a,
) -> impl Iterator<Item = u32> + 'a {
    let wanted = move |i: &u32| styles[*i as usize] & 255 != 0 && !big(*i as usize);
    let all = move || (0..styles.len() as u32).filter(wanted);
    let step = all().count().div_ceil(HUBS).max(1);
    all().step_by(step)
}

/// The sums gathered so far, and for which view of which graph.
pub(crate) struct Sum {
    pub(crate) edge_target: wgpu::TextureView,
    pub(crate) node_target: wgpu::TextureView,
    means: wgpu::Buffer,
    measuring: wgpu::BindGroup,
    pub(crate) shading: wgpu::BindGroup,
    pub(crate) size: (u32, u32),
    pub(crate) of: Option<(View, u64, u64)>,
    pub(crate) edges: u32,
    cells: (u32, u32),
}

impl Sum {
    /// `size` is that of the edges' sum, `cells` that of the nodes'.
    pub(crate) fn new(
        device: &wgpu::Device,
        pipelines: &Pipelines,
        size: (u32, u32),
        cells: (u32, u32),
    ) -> Self {
        let texture = |(width, height): (u32, u32)| {
            device
                .create_texture(&wgpu::TextureDescriptor {
                    label: None,
                    size: wgpu::Extent3d {
                        width: width.max(1),
                        height: height.max(1),
                        depth_or_array_layers: 1,
                    },
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format: super::graph_pipelines::SUM,
                    usage: wgpu::TextureUsages::RENDER_ATTACHMENT
                        | wgpu::TextureUsages::TEXTURE_BINDING,
                    view_formats: &[],
                })
                .create_view(&Default::default())
        };
        let edge_target = texture(size);
        let node_target = texture(cells);
        let means = device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: 16,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let (measuring, shading) = pipelines.sums(device, [&edge_target, &node_target], &means);
        Self {
            edge_target,
            node_target,
            means,
            measuring,
            shading,
            size,
            of: None,
            edges: 0,
            cells,
        }
    }

    /// Takes the means of what has been gathered.
    pub(crate) fn measure(
        &self,
        pipelines: &Pipelines,
        encoder: &mut wgpu::CommandEncoder,
        scene: &wgpu::BindGroup,
    ) {
        encoder.clear_buffer(&self.means, 0, None);
        let mut pass = encoder.begin_compute_pass(&Default::default());
        pass.set_bind_group(0, scene, &[]);
        pass.set_bind_group(1, &self.measuring, &[]);
        pass.set_pipeline(&pipelines.node_mean);
        pass.dispatch_workgroups(self.cells.0.div_ceil(8), self.cells.1.div_ceil(8), 1);
        // Every fourth pixel of the edges tells their mean well enough.
        pass.set_pipeline(&pipelines.edge_mean);
        pass.dispatch_workgroups(self.size.0.div_ceil(32), self.size.1.div_ceil(32), 1);
    }
}
