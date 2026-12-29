//! The pipelines of `graph.wgsl` and how its buffers are bound.

pub(crate) struct Pipelines {
    scene: wgpu::BindGroupLayout,
    summed: wgpu::BindGroupLayout,
    averaged: wgpu::BindGroupLayout,
    smooth: wgpu::Sampler,
    pub(crate) nodes_count: wgpu::RenderPipeline,
    pub(crate) hubs: wgpu::RenderPipeline,
    pub(crate) node_mean: wgpu::ComputePipeline,
    pub(crate) edge_mean: wgpu::ComputePipeline,
    pub(crate) edges_count: wgpu::RenderPipeline,
    pub(crate) lit: wgpu::RenderPipeline,
    pub(crate) resolve: wgpu::RenderPipeline,
    pub(crate) dots: wgpu::RenderPipeline,
    pub(crate) one: wgpu::RenderPipeline,
    pub(crate) ends: wgpu::RenderPipeline,
    pub(crate) picked: wgpu::RenderPipeline,
    pub(crate) cull: wgpu::ComputePipeline,
    pub(crate) cull_end: wgpu::ComputePipeline,
    pub(crate) touch: wgpu::ComputePipeline,
    pub(crate) touch_end: wgpu::ComputePipeline,
    pub(crate) listed: wgpu::BindGroupLayout,
    pub(crate) finding: wgpu::BindGroupLayout,
}

/// Where edges add up.
pub(crate) const SUM: wgpu::TextureFormat = wgpu::TextureFormat::R16Float;

impl Pipelines {
    pub(crate) fn new(device: &wgpu::Device, format: wgpu::TextureFormat) -> Self {
        let module = device.create_shader_module(wgpu::include_wgsl!("graph.wgsl"));
        let entry = |binding, visibility, ty| wgpu::BindGroupLayoutEntry {
            binding,
            visibility,
            ty,
            count: None,
        };
        let buffer = |ty| wgpu::BindingType::Buffer {
            ty,
            has_dynamic_offset: false,
            min_binding_size: None,
        };
        use wgpu::ShaderStages as S;
        let read = wgpu::BufferBindingType::Storage { read_only: true };
        let layout = |entries: &[wgpu::BindGroupLayoutEntry]| {
            device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
                label: None,
                entries,
            })
        };
        let scene = layout(&[
            entry(
                0,
                S::VERTEX_FRAGMENT | S::COMPUTE,
                buffer(wgpu::BufferBindingType::Uniform),
            ),
            entry(1, S::VERTEX | S::COMPUTE, buffer(read)),
            entry(2, S::VERTEX | S::COMPUTE, buffer(read)),
            entry(3, S::VERTEX, buffer(read)),
        ]);
        let texture = wgpu::BindingType::Texture {
            sample_type: wgpu::TextureSampleType::Float { filterable: true },
            view_dimension: wgpu::TextureViewDimension::D2,
            multisampled: false,
        };
        let summed = layout(&[
            entry(0, S::FRAGMENT, texture),
            entry(4, S::FRAGMENT, texture),
            entry(5, S::FRAGMENT, buffer(read)),
            entry(
                7,
                S::FRAGMENT,
                wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
            ),
        ]);
        let averaged = layout(&[
            entry(0, S::COMPUTE, texture),
            entry(4, S::COMPUTE, texture),
            entry(
                6,
                S::COMPUTE,
                buffer(wgpu::BufferBindingType::Storage { read_only: false }),
            ),
        ]);
        let smooth = device.create_sampler(&wgpu::SamplerDescriptor {
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let write = wgpu::BufferBindingType::Storage { read_only: false };
        let listed = layout(&[entry(1, S::VERTEX, buffer(read))]);
        let finding = layout(&[
            entry(2, S::COMPUTE, buffer(write)),
            entry(3, S::COMPUTE, buffer(write)),
        ]);
        let compute = |name, group| {
            let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
                label: None,
                bind_group_layouts: &[Some(&scene), Some(group)],
                immediate_size: 0,
            });
            device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: None,
                layout: Some(&layout),
                module: &module,
                entry_point: Some(name),
                compilation_options: Default::default(),
                cache: None,
            })
        };
        let pipeline =
            |vs, fs, format, blend, groups: &[Option<&wgpu::BindGroupLayout>], topology| {
                let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
                    label: None,
                    bind_group_layouts: groups,
                    immediate_size: 0,
                });
                device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                    label: None,
                    layout: Some(&layout),
                    vertex: wgpu::VertexState {
                        module: &module,
                        entry_point: Some(vs),
                        compilation_options: Default::default(),
                        buffers: &[],
                    },
                    primitive: wgpu::PrimitiveState {
                        topology,
                        ..Default::default()
                    },
                    depth_stencil: None,
                    multisample: Default::default(),
                    fragment: Some(wgpu::FragmentState {
                        module: &module,
                        entry_point: Some(fs),
                        compilation_options: Default::default(),
                        targets: &[Some(wgpu::ColorTargetState {
                            format,
                            blend: Some(blend),
                            write_mask: wgpu::ColorWrites::ALL,
                        })],
                    }),
                    multiview_mask: None,
                    cache: None,
                })
            };
        let add = wgpu::BlendComponent {
            src_factor: wgpu::BlendFactor::One,
            dst_factor: wgpu::BlendFactor::One,
            operation: wgpu::BlendOperation::Add,
        };
        let add = wgpu::BlendState {
            color: add,
            alpha: add,
        };
        let over = wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING;
        let one = [Some(&scene)];
        let two = [Some(&scene), Some(&summed)];
        let picking = [Some(&scene), Some(&listed)];
        let quads = wgpu::PrimitiveTopology::TriangleStrip;
        Self {
            edges_count: pipeline("edge_vs", "edge_count", SUM, add, &one, quads),
            lit: pipeline("lit_vs", "lit_ink", format, over, &picking, quads),
            resolve: pipeline("full_vs", "resolve_fs", format, over, &two, quads),
            dots: pipeline("dot_vs", "dot_fs", format, over, &one, quads),
            one: pipeline("one_vs", "dot_fs", format, over, &one, quads),
            ends: pipeline("end_vs", "dot_fs", format, over, &picking, quads),
            picked: pipeline("picked_vs", "edge_count", SUM, add, &picking, quads),
            nodes_count: pipeline(
                "node_vs",
                "node_count",
                SUM,
                add,
                &one,
                wgpu::PrimitiveTopology::PointList,
            ),
            hubs: pipeline("hub_vs", "dot_fs", format, over, &picking, quads),
            node_mean: compute("node_mean", &averaged),
            edge_mean: compute("edge_mean", &averaged),
            cull: compute("cull", &finding),
            cull_end: compute("cull_end", &finding),
            touch: compute("touch", &finding),
            touch_end: compute("touch_end", &finding),
            listed,
            finding,
            scene,
            summed,
            averaged,
            smooth,
        }
    }

    pub(crate) fn scene(
        &self,
        device: &wgpu::Device,
        uniform: &wgpu::Buffer,
        // Places, edges, styles.
        [places, edges, styles]: [&wgpu::Buffer; 3],
    ) -> wgpu::BindGroup {
        fn entry(binding: u32, buffer: &wgpu::Buffer) -> wgpu::BindGroupEntry<'_> {
            wgpu::BindGroupEntry {
                binding,
                resource: buffer.as_entire_binding(),
            }
        }
        device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &self.scene,
            entries: &[
                entry(0, uniform),
                entry(1, places),
                entry(2, edges),
                entry(3, styles),
            ],
        })
    }

    /// The groups that average the sums of edges and nodes into `means` and
    /// that shade the picture from them.
    pub(crate) fn sums(
        &self,
        device: &wgpu::Device,
        [edges, nodes]: [&wgpu::TextureView; 2],
        means: &wgpu::Buffer,
    ) -> (wgpu::BindGroup, wgpu::BindGroup) {
        let entry = |binding, resource| wgpu::BindGroupEntry { binding, resource };
        let edges = wgpu::BindingResource::TextureView(edges);
        let nodes = wgpu::BindingResource::TextureView(nodes);
        let group = |layout, entries: &[wgpu::BindGroupEntry]| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout,
                entries,
            })
        };
        let measuring = group(
            &self.averaged,
            &[
                entry(0, edges.clone()),
                entry(4, nodes.clone()),
                entry(6, means.as_entire_binding()),
            ],
        );
        let shading = group(
            &self.summed,
            &[
                entry(0, edges),
                entry(4, nodes),
                entry(5, means.as_entire_binding()),
                entry(7, wgpu::BindingResource::Sampler(&self.smooth)),
            ],
        );
        (measuring, shading)
    }
}
