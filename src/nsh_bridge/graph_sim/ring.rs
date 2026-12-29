//! Where the strays stand: in rows that follow a smooth curve round the linked
//! part, inside a circle. A few make one even, closed row.

use std::f32::consts::TAU;

/// Points a row is traced by; the edge is never measured in more directions.
const TRACE: usize = 256;
/// The most waves of the curve round the middle: enough for an oval or a pear,
/// too few for teeth.
const WAVES: usize = 4;
/// Two dots nearer than this may touch: the widest radius and a stray's.
const CLEAR: f32 = 26.0;
/// The room two strays need.
const DOTS: f32 = 12.0;

/// Which way `(x, y)` points, as one of `sides` numbers in order round the
/// circle, without the cost of an arctangent.
fn side(x: f32, y: f32, sides: usize) -> usize {
    let across = x / (x.abs() + y.abs()).max(f32::MIN_POSITIVE);
    let turn = if y < 0.0 { 3.0 + across } else { 1.0 - across };
    (turn / 4.0 * sides as f32) as usize % sides
}

/// The unit vector `turn` quarters round, as [`side`] counts them.
fn direction(turn: f32) -> [f32; 2] {
    let across = if turn < 2.0 { 1.0 - turn } else { turn - 3.0 };
    let up = if turn < 2.0 { 1.0 } else { -1.0 } * (1.0 - across.abs());
    let length = across.hypot(up);
    [across / length, up / length]
}

/// The distance from the middle at which the linked part ends, smoothly, in
/// each of the [`TRACE`] directions.
fn curve(linked: impl Iterator<Item = [f32; 2]>, count: usize) -> [f32; TRACE] {
    // Fewer and wider sides for a few notes, so that each holds some.
    let sides = (count / 16).clamp(8, TRACE);
    let mut edge = vec![0.0f32; sides];
    for [x, y] in linked {
        let to = &mut edge[side(x, y, sides)];
        *to = to.max(x * x + y * y);
    }
    edge.iter_mut().for_each(|r| *r = r.sqrt());
    let seen = edge.iter().filter(|&&r| r > 0.0).count().max(1);
    let mean = edge.iter().sum::<f32>() / seen as f32;
    edge.iter_mut()
        .filter(|r| **r <= 0.0)
        .for_each(|r| *r = mean);
    // The first waves of the edge; a few notes get a plain circle.
    let waves: Vec<[f32; 2]> = (1..=(sides / 16).min(WAVES))
        .map(|k| {
            let sum = edge.iter().enumerate().fold([0.0, 0.0], |sum, (i, &r)| {
                let (sin, cos) = (TAU * k as f32 * (i as f32 + 0.5) / sides as f32).sin_cos();
                [sum[0] + r * cos, sum[1] + r * sin]
            });
            sum.map(|s| s * 2.0 / sides as f32)
        })
        .collect();
    let smooth = |share: f32| {
        waves.iter().enumerate().fold(mean, |r, (k, wave)| {
            let (sin, cos) = (TAU * (k + 1) as f32 * share).sin_cos();
            r + wave[0] * cos + wave[1] * sin
        })
    };
    // Moved out past most of the sides; past all of them when there are few.
    let mut over: Vec<f32> = edge
        .iter()
        .enumerate()
        .map(|(i, &r)| r - smooth((i as f32 + 0.5) / sides as f32))
        .collect();
    over.sort_by(f32::total_cmp);
    let share = if sides < 32 {
        sides - 1
    } else {
        sides * 7 / 10
    };
    let out = over[share].max(0.0);
    std::array::from_fn(|i| smooth((i as f32 + 0.5) / TRACE as f32) + out)
}

/// The linked notes that reach into the rows, found by the square they are in.
struct Reaching(Vec<((i32, i32), [f32; 2])>);

impl Reaching {
    fn square([x, y]: [f32; 2]) -> (i32, i32) {
        ((x / CLEAR).floor() as i32, (y / CLEAR).floor() as i32)
    }

    fn new(places: impl Iterator<Item = [f32; 2]>) -> Self {
        let mut held: Vec<_> = places.map(|p| (Self::square(p), p)).collect();
        held.sort_unstable_by_key(|h| h.0);
        Self(held)
    }

    fn touches(&self, at: [f32; 2]) -> bool {
        let (x, y) = Self::square(at);
        (x - 1..=x + 1).any(|x| {
            let from = self.0.partition_point(|h| h.0 < (x, y - 1));
            self.0[from..]
                .iter()
                .take_while(|h| h.0 <= (x, y + 1))
                .any(|&(_, p)| (p[0] - at[0]).hypot(p[1] - at[1]) < CLEAR)
        })
    }
}

/// A number in `-1..1` that is the same for the same `n` on every run.
fn chance(n: u64) -> f32 {
    let mut mixed = n.wrapping_mul(0x9e37_79b9_7f4a_7c15);
    mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    (mixed >> 40) as f32 / (1u64 << 23) as f32 - 1.0
}

/// Gives `at[k]`, for every `k` of `turn` in order, a place round the notes of
/// `linked`. `cell` is the closest and the widest the strays may stand.
pub(crate) fn surround<I: Iterator<Item = [f32; 2]>>(
    linked: impl Fn() -> I,
    turn: &[u32],
    at: &mut [[f32; 2]],
    cell: (f32, f32),
) {
    let (sum, count) = linked().fold(([0.0f64; 2], 0usize), |(s, n), p| {
        ([s[0] + f64::from(p[0]), s[1] + f64::from(p[1])], n + 1)
    });
    let middle = sum.map(|s| (s / count.max(1) as f64) as f32);
    let from_middle = || linked().map(|p| [p[0] - middle[0], p[1] - middle[1]]);
    let edge = curve(from_middle(), count);
    // As far apart as the linked notes stand.
    let area: f32 = edge.iter().map(|r| r * r * TAU / 2.0 / TRACE as f32).sum();
    let cell = (area / count.max(1) as f32).sqrt().clamp(cell.0, cell.1);
    let ways: [[f32; 2]; TRACE] =
        std::array::from_fn(|i| direction((i as f32 + 0.5) * 4.0 / TRACE as f32));
    // The first row stands half a step off the curve.
    let gap = (cell * 0.5).max(CLEAR);
    let off = |j: usize| gap + cell * (j - 1) as f32;
    // A row's points and the length of the way round it.
    let row = |j: usize| {
        let points: [[f32; 2]; TRACE] = std::array::from_fn(|i| {
            let r = edge[i].max(0.0) + off(j);
            [ways[i][0] * r, ways[i][1] * r]
        });
        let length: f32 = (0..TRACE)
            .map(|i| {
                let next = points[(i + 1) % TRACE];
                (next[0] - points[i][0]).hypot(next[1] - points[i][1])
            })
            .sum();
        (points, length)
    };
    let (inner, outer) = edge
        .iter()
        .fold((f32::MAX, 0.0f32), |(a, b), &r| (a.min(r), b.max(r)));
    // Few enough for one row, drawn closer if need be, make that row alone.
    let alone = turn.len() as f32 <= row(1).1 / (cell * 0.5).max(DOTS * 2.0);
    // Strays in a thick ring are shaken a little, or their rows show as
    // stripes; a single thin one stays exact.
    let shake = if alone {
        0.0
    } else {
        (cell - DOTS).max(0.0) * 0.3 * std::f32::consts::FRAC_1_SQRT_2
    };
    let reach = gap - shake * 2.0 - CLEAR;
    let reaching = Reaching::new(from_middle().filter(|&[x, y]| {
        let out = edge[side(x, y, TRACE)] + reach;
        x * x + y * y > out.max(0.0).powi(2)
    }));
    let mut spots: Vec<[f32; 2]> = Vec::with_capacity(turn.len() + turn.len() / 8);
    // The circle the rows are cut off by; widened until all have a spot.
    let mut limit = outer + gap;
    loop {
        spots.clear();
        let mut j = 1;
        while inner.max(0.0) + off(j) <= limit {
            let (points, length) = row(j);
            let many = if alone && j == 1 {
                turn.len()
            } else {
                ((length / cell) as usize).max(1)
            };
            let step = length / many as f32;
            let (mut part, mut walked) = (0, 0.0);
            for n in 0..many {
                // Each row starts a little further on than the one before.
                let along = (n as f32 + (j as f32 * 0.618_034).fract()) * step;
                let (from, to, size) = loop {
                    let (from, to) = (points[part], points[(part + 1) % TRACE]);
                    let size = (to[0] - from[0]).hypot(to[1] - from[1]);
                    if walked + size >= along || part == TRACE - 1 {
                        break (from, to, size);
                    }
                    walked += size;
                    part += 1;
                };
                let share = ((along - walked) / size.max(f32::MIN_POSITIVE)).clamp(0.0, 1.0);
                let on = [0, 1].map(|axis| from[axis] + (to[axis] - from[axis]) * share);
                let seed = (j as u64) << 40 | (n as u64) << 1;
                let mut place = [0, 1].map(|axis| on[axis] + shake * chance(seed | axis as u64));
                if alone {
                    // A linked note reaches this far: the dot steps out, and
                    // the row keeps its spacing.
                    let far = place[0].hypot(place[1]).max(f32::MIN_POSITIVE);
                    let step = place.map(|p| p / far * CLEAR);
                    while reaching.touches(place) {
                        place = [place[0] + step[0], place[1] + step[1]];
                    }
                    spots.push(place);
                } else if on[0].hypot(on[1]) <= limit + 1.0 && !reaching.touches(place) {
                    spots.push(place);
                }
            }
            if alone {
                break;
            }
            j += 1;
        }
        let short = turn.len().saturating_sub(spots.len());
        if short == 0 {
            break;
        }
        limit = (limit * limit + short as f32 * cell * cell / 3.0).sqrt() + cell * 0.1;
    }
    for (n, &k) in turn.iter().enumerate() {
        // The spots left over are spread evenly among the taken ones.
        let spot = spots[(n as u64 * spots.len() as u64 / turn.len() as u64) as usize];
        at[k as usize] = [middle[0] + spot[0], middle[1] + spot[1]];
    }
}
