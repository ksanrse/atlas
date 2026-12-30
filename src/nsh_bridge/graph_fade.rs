//! How strongly the links are drawn: all the way or not at all, and on the way
//! between while the switch moves them.

use std::time::{Duration, Instant};

const FADE: Duration = Duration::from_millis(200);

#[derive(Clone, Copy)]
pub(crate) struct Fade {
    from: f32,
    to: f32,
    /// When the move started; `None` when there is nothing to move.
    began: Option<Instant>,
}

impl Default for Fade {
    fn default() -> Self {
        Self {
            from: 1.0,
            to: 1.0,
            began: None,
        }
    }
}

impl Fade {
    /// Heads for on or off from where it is now; at once unless `gradual`.
    pub(crate) fn turn(&mut self, on: bool, gradual: bool, now: Instant) {
        let to = if on { 1.0 } else { 0.0 };
        if to == self.to {
            return;
        }
        self.from = self.at(now).0;
        self.to = to;
        self.began = gradual.then_some(now);
    }

    /// The strength at `now`, and whether it is still changing.
    pub(crate) fn at(&self, now: Instant) -> (f32, bool) {
        let done = self.began.map_or(1.0, |began| {
            now.saturating_duration_since(began).as_secs_f32() / FADE.as_secs_f32()
        });
        if done >= 1.0 {
            return (self.to, false);
        }
        // Quick at first, settling at the end.
        let eased = done * (2.0 - done);
        (self.from + (self.to - self.from) * eased, true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_second_press_turns_back_from_where_it_is() {
        let start = Instant::now();
        let mut fade = Fade::default();
        fade.turn(false, true, start);
        let half = start + FADE / 2;
        assert_eq!(fade.at(half), (0.25, true));
        fade.turn(true, true, half);
        assert_eq!(fade.at(half), (0.25, true));
        assert_eq!(fade.at(half + FADE), (1.0, false));
    }

    #[test]
    fn at_once_when_not_gradual() {
        let now = Instant::now();
        let mut fade = Fade::default();
        fade.turn(false, false, now);
        assert_eq!(fade.at(now), (0.0, false));
    }
}
