// The graph's nodes as instanced dots and its edges as instanced thin quads.
// Places arrive in graph units; the camera is a uniform, so panning and
// zooming never touch the buffers. Lengths are in logical pixels.

struct View {
    background: vec4f,
    muted: vec4f,
    foreground: vec4f,
    accent: vec4f,
    // By kind; the first is the notes'.
    kinds: array<vec4f, 6>,
    size: vec2f,
    pan: vec2f,
    zoom: f32,
    // The smallest radius a node of the smallest size is drawn with.
    floor_radius: f32,
    scale: f32,
    width: f32,
    ink: f32,
    // The length at which an edge has lost half its ink.
    long: f32,
    // Edges longer than this on screen are not drawn.
    cut: f32,
    focused: u32,
    // How many edges each one gathered so far stands for.
    share: f32,
    // How far the view is too crowded to tell nodes apart, 0 to 1.
    dense: f32,
    // The edges a culling pass looks through.
    first: u32,
    last: u32,
    // Pixels of the edges' sum in a logical one.
    fine: f32,
    // The smallest radius * 256 of the biggest nodes.
    hub: u32,
    // How strongly the links are drawn, 0 to 1.
    links: f32,
}

// How a dot is drawn besides its place: a neighbour of the node pointed at,
// or that node.
const NEAR = 1u;
const FOCUS = 2u;
const HUB = 4u;

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> places: array<vec2f>;
@group(0) @binding(2) var<storage, read> edges: array<vec2u>;
// One packed word a node: kind (8 bits), unused (8), radius * 256 (16).
@group(0) @binding(3) var<storage, read> styles: array<u32>;
@group(1) @binding(0) var density: texture_2d<f32>;
// The edges the culling pass found in sight, as it writes and as they are drawn.
@group(1) @binding(1) var<storage, read> picked: array<u32>;
@group(1) @binding(2) var<storage, read_write> found: array<u32>;
// The arguments of two indirect draws; the second word of each is its count.
@group(1) @binding(3) var<storage, read_write> args: array<atomic<u32>, 8>;
// The nodes added up, and the means of both sums: the sum and the number of
// the cells that hold anything, of the nodes and then of the edges.
@group(1) @binding(4) var crowd: texture_2d<f32>;
@group(1) @binding(5) var<storage, read> means: array<u32, 4>;
@group(1) @binding(6) var<storage, read_write> adding: array<atomic<u32>, 4>;
@group(1) @binding(7) var smooth_of: sampler;

fn screen(place: vec2f) -> vec2f {
    return place * view.zoom + view.pan;
}

fn clip(at: vec2f) -> vec4f {
    return vec4f(at.x / view.size.x * 2.0, -at.y / view.size.y * 2.0, 0.0, 1.0);
}

struct Edge {
    @builtin(position) at: vec4f,
    @location(0) off: f32,
    @location(1) @interpolate(flat) weight: f32,
}

fn edge(v: u32, i: u32, width: f32, weight: f32) -> Edge {
    let e = edges[i];
    let a = screen(places[e.x]);
    let b = screen(places[e.y]);
    let along = b - a;
    let length = max(distance(a, b), 0.001);
    let side = vec2f(-along.y, along.x) / length;
    // Half the line and half a pixel of soft edge on either side.
    let reach = width * 0.5 + 0.5 / view.fine;
    let offset = select(-reach, reach, (v & 1u) == 1u);
    let end = select(a, b, v >= 2u);
    var out: Edge;
    out.at = clip(end + side * offset);
    out.off = offset;
    out.weight = weight;
    return out;
}

fn length_of(i: u32) -> f32 {
    let e = edges[i];
    return distance(screen(places[e.x]), screen(places[e.y]));
}

fn faded(v: u32, i: u32) -> Edge {
    let length = length_of(i);
    var weight = max(1.0 / (1.0 + pow(length / view.long, 2.0)), 0.06);
    weight *= 1.0 - smoothstep(0.6 * view.cut, view.cut, length);
    // In a crowd the edges of the biggest nodes carry the shape of the graph.
    let e = edges[i];
    let big = max(styles[e.x] >> 16u, styles[e.y] >> 16u) >= view.hub;
    if big {
        // Their edges stay seen however long they are.
        weight = mix(weight, max(weight, 0.5), view.dense);
    } else {
        weight *= mix(1.0, 0.25, view.dense);
    }
    var out = edge(v, i, view.width, weight);
    if length >= view.cut {
        out.at = vec4f(2.0, 2.0, 0.0, 1.0);
    }
    return out;
}

@vertex fn edge_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Edge {
    return faded(v, i);
}

@vertex fn picked_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Edge {
    return faded(v, picked[i]);
}

@compute @workgroup_size(128) fn cull(@builtin(global_invocation_id) id: vec3u) {
    let i = view.first + id.x;
    if i >= view.last {
        return;
    }
    let e = edges[i];
    let a = screen(places[e.x]);
    let b = screen(places[e.y]);
    let half = view.size * 0.5;
    if any(max(a, b) < -half) || any(min(a, b) > half) || distance(a, b) >= view.cut {
        return;
    }
    let at = atomicAdd(&args[1], 1u);
    if at < arrayLength(&found) {
        found[at] = i;
    }
}

// Lists the edges of the node pointed at.
@compute @workgroup_size(128) fn touch(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if i >= arrayLength(&edges) {
        return;
    }
    if any(edges[i] == vec2u(view.focused - 1u)) {
        let at = atomicAdd(&args[1], 1u);
        if at < arrayLength(&found) {
            found[at] = i;
        }
    }
}

// Keeps the count within the list.
@compute @workgroup_size(1) fn cull_end() {
    atomicStore(&args[1], min(atomicLoad(&args[1]), arrayLength(&found)));
}

// The same for the ends of those edges, two dots each.
@compute @workgroup_size(1) fn touch_end() {
    let count = min(atomicLoad(&args[1]), arrayLength(&found));
    atomicStore(&args[1], count);
    atomicStore(&args[5], count * 2u);
}

// The edges of the node pointed at: whole, however long.
@vertex fn lit_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Edge {
    return edge(v, picked[i], 1.5, 0.9);
}

fn coverage(e: Edge, width: f32, fine: f32) -> f32 {
    return clamp((width * 0.5 - abs(e.off)) * fine + 0.5, 0.0, 1.0) * e.weight;
}

@fragment fn edge_count(e: Edge) -> @location(0) vec4f {
    return vec4f(coverage(e, view.width, view.fine), 0.0, 0.0, 1.0);
}

@fragment fn lit_ink(e: Edge) -> @location(0) vec4f {
    let alpha = coverage(e, 1.5, view.scale) * view.links;
    return vec4f(view.accent.rgb * alpha, alpha);
}

// One point a node, added up.
@vertex fn node_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
    return clip(screen(places[i]));
}

@fragment fn node_count() -> @location(0) vec4f {
    return vec4f(1.0, 0.0, 0.0, 1.0);
}

fn add(at: u32, count: f32, fixed: f32) {
    if count > 0.0 {
        atomicAdd(&adding[at], u32(count * fixed + 0.5));
        atomicAdd(&adding[at + 1u], 1u);
    }
}

@compute @workgroup_size(8, 8) fn node_mean(@builtin(global_invocation_id) id: vec3u) {
    if all(id.xy < textureDimensions(crowd)) {
        add(0u, textureLoad(crowd, id.xy, 0).r, 4.0);
    }
}

@compute @workgroup_size(8, 8) fn edge_mean(@builtin(global_invocation_id) id: vec3u) {
    let at = id.xy * 4u + 1u;
    if all(at < textureDimensions(density)) {
        add(2u, min(textureLoad(density, at, 0).r, 4000.0), 16.0);
    }
}

@vertex fn full_vs(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f {
    return vec4f(f32((v << 1u) & 2u) * 2.0 - 1.0, f32(v & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

// The sums over a pixel, pressed into ranges that never fill up. A view with
// room shades the edges by their count; a crowded one shades both nodes and
// edges against their means, so dense places stand out at any size of graph.
@fragment fn resolve_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
    let at = p.xy / (view.size * view.scale);
    let count = textureSampleLevel(density, smooth_of, at, 0.0).r;
    let mean = f32(means[2]) / 16.0 / max(f32(means[3]), 1.0);
    var lines = 0.75 * (1.0 - exp(-view.ink * view.share * count));
    // Where edges would ink the whole view alike they are shaded against
    // their mean, and so they are in a crowd of nodes.
    let veil = max(view.dense, smoothstep(0.8, 2.5, view.ink * view.share * mean));
    var ink = view.muted.rgb;
    if veil > 0.0 {
        let line = count / max(mean, 0.001);
        let strong = line * line / (line * line + 3.0);
        lines = mix(lines, mix(0.5, 0.75, view.dense) * strong, veil);
        ink = mix(view.muted.rgb, view.foreground.rgb, 0.5 * view.dense * smoothstep(0.4, 0.9, strong));
    }
    lines *= view.links;
    var haze = 0.0;
    var shade = view.muted.rgb;
    if view.dense > 0.0 {
        let nodes = textureSampleLevel(crowd, smooth_of, at, 0.0).r;
        let part = nodes * 4.0 * f32(means[1]) / max(f32(means[0]), 1.0);
        haze = view.dense * 0.55 * (1.0 - exp(-0.7 * pow(part, 1.5)));
        shade = mix(view.muted.rgb, view.foreground.rgb, 0.45 * smoothstep(1.2, 3.0, part));
    }
    let dim = select(1.0, mix(1.0, 0.4, view.links), view.focused != 0u);
    let alpha = lines + haze * (1.0 - lines);
    return vec4f(ink * lines + shade * haze * (1.0 - lines), alpha) * dim;
}

struct Dot {
    @builtin(position) at: vec4f,
    @location(0) off: vec2f,
    @location(1) @interpolate(flat) radius: f32,
    @location(2) @interpolate(flat) flags: u32,
    @location(3) @interpolate(flat) seen: f32,
    @location(4) @interpolate(flat) kind: u32,
}

fn dot_of(v: u32, i: u32, flags: u32) -> Dot {
    let style = styles[i];
    let model = f32(style >> 16u) / 256.0;
    var radius = max(model * view.zoom, view.floor_radius * sqrt(model / 6.0));
    var seen = 1.0;
    let kind = style & 255u;
    if flags == HUB {
        // Apart by size, in a crowd that leaves room for no other dots.
        // Records other than notes keep a size their colour can be seen at.
        let least = select(1.0, 2.0, kind != 0u);
        radius = mix(radius, least + 3.0 * clamp((model - 6.0) / 14.0, 0.0, 1.0), view.dense);
    } else if flags == 0u {
        seen = 1.0 - view.dense;
    }
    let corner = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0;
    let off = corner * (radius + 2.0);
    var out: Dot;
    out.at = clip(screen(places[i]) + off);
    out.off = off;
    out.radius = radius;
    out.flags = flags;
    out.seen = seen;
    out.kind = kind;
    return out;
}

@vertex fn dot_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dot {
    return dot_of(v, i, 0u);
}

// The biggest nodes, over the rest.
@vertex fn hub_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dot {
    return dot_of(v, picked[i], HUB);
}

// The node pointed at, over the others.
@vertex fn one_vs(@builtin(vertex_index) v: u32) -> Dot {
    return dot_of(v, view.focused - 1u, NEAR | FOCUS);
}

// Both ends of each of its edges: the neighbours, however the rest are thinned.
@vertex fn end_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dot {
    return dot_of(v, edges[picked[i / 2u]][i % 2u], NEAR);
}

// A dot inside a ring, both edges smoothed over a pixel. The ring is dark;
// around the node pointed at and its neighbours it takes the accent.
@fragment fn dot_fs(d: Dot) -> @location(0) vec4f {
    let near = (d.flags & NEAR) != 0u;
    let dist = length(d.off);
    var ring = clamp(d.radius * 0.3, 0.5, 2.0);
    var rim = view.background.rgb;
    if near {
        ring = min(1.5, d.radius * 0.4);
        rim = view.accent.rgb;
    }
    var body = view.kinds[d.kind].rgb;
    if (d.flags & HUB) != 0u && d.kind == 0u {
        body = mix(body, view.foreground.rgb, 0.25 * view.dense);
    }
    if (d.flags & FOCUS) != 0u {
        body = view.accent.rgb;
    }
    var alpha = clamp((d.radius - dist) * view.scale + 0.5, 0.0, 1.0) * d.seen;
    let inner = clamp((d.radius - ring - dist) * view.scale + 0.5, 0.0, 1.0);
    let colour = mix(rim, body, inner);
    if view.focused != 0u && !near {
        alpha *= mix(1.0, 0.3, view.links);
    }
    // The neighbours stand out only as far as their links are drawn.
    if near && (d.flags & FOCUS) == 0u {
        alpha *= view.links;
    }
    return vec4f(colour * alpha, alpha);
}
