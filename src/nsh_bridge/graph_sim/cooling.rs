//! How warm a layout is: it cools on a schedule, stays warm under a drag, or
//! keeps warm until it has followed new forces.

/// Ticks and temperatures of one kind of level.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Heat {
    pub(crate) alpha: f32,
    pub(crate) ticks: u32,
}

/// The alpha below which a layout stands still.
const COLD: f32 = 0.001;
/// The alpha a drag warms the graph to.
const DRAG: f32 = 0.3;
/// The alpha new forces are followed at, and the share of the way to it made
/// in a tick: the graph sets off softly.
const SEEK: f32 = 0.6;
const RISE: f32 = 0.06;
/// Ticks between two looks at the graph's size, and the share it may still
/// change by between them once it has followed the forces. The nodes
/// themselves never stand still while warm.
const LOOK: u32 = 40;
const SETTLED: f32 = 0.004;

/// The temperature of a run: `alpha` approaches `target`.
#[derive(Clone, Copy, Default)]
pub(crate) struct Cooling {
    pub(crate) alpha: f32,
    target: f32,
    decay: f32,
    ticks: u32,
    least: u32,
    /// Ticks new forces may still take to be followed; 0 when none are.
    seek: u32,
    /// The size summed since the last look, and the mean before it.
    size: f32,
    before: f32,
}

impl Cooling {
    pub(crate) fn heat(&mut self, heat: Heat) {
        self.alpha = heat.alpha;
        self.decay = decay(heat.alpha.max(COLD * 2.0), heat.ticks);
        self.ticks = 0;
        self.least = heat.ticks / 4;
        self.seek = 0;
    }

    /// Keeps warm until the nodes stand where the forces hold them, for
    /// `most` ticks at the longest. Cooling on a schedule would stop them on
    /// the way, at a place that depends on how often the forces changed.
    pub(crate) fn seek(&mut self, most: u32) {
        self.target = SEEK;
        self.decay = RISE;
        self.ticks = 0;
        self.seek = most;
        (self.size, self.before) = (0.0, 0.0);
    }

    /// Lets the graph cool once its size, told after every tick, is steady.
    pub(crate) fn sized(&mut self, size: f32) {
        if self.seek == 0 {
            return;
        }
        self.size += size / LOOK as f32;
        if self.ticks.is_multiple_of(LOOK) {
            let steady = (self.size - self.before).abs() <= self.size * SETTLED;
            if steady || self.ticks >= self.seek {
                self.heat(Heat {
                    alpha: self.alpha,
                    ticks: 120,
                });
                self.target = 0.0;
            }
            (self.before, self.size) = (self.size, 0.0);
        }
    }

    /// Warms toward a drag's temperature until [`Self::let_cool`].
    pub(crate) fn warm(&mut self) {
        self.target = DRAG;
        self.decay = decay(1.0, 300);
    }

    pub(crate) fn let_cool(&mut self) {
        self.target = if self.seek > 0 { SEEK } else { 0.0 };
    }

    pub(crate) fn running(&self) -> bool {
        self.alpha >= COLD || self.target > 0.0
    }

    pub(crate) fn step(&mut self) {
        self.alpha += (self.target - self.alpha) * self.decay;
        self.ticks += 1;
    }

    /// True once the nodes barely move and nothing keeps them warm; `calm` is
    /// the movement below which they do.
    pub(crate) fn resting(&self, moved: f32, calm: f32) -> bool {
        self.ticks > self.least && moved < calm && self.target == 0.0
    }
}

fn decay(from: f32, ticks: u32) -> f32 {
    1.0 - (COLD / from).powf(1.0 / ticks.max(1) as f32)
}
