//! The settings switch `atlas.toggle` draws: the 44.8 x 28.8 pill with a
//! travelling thumb, a dash mark when on, a ring mark when off, and a native
//! tick on every activation.
//!
//! The shape and the tints come from the house switch: `nsh-base`'s `Switch`
//! (through `gpui::base`) owns the press, focus, disabled state and the
//! accessibility name, and this module paints the parts. Colours arrive from
//! the app's palette, so the switch follows the theme the person picked.

use std::rc::Rc;
use std::time::Instant;

use gpui::base::Switch;
use gpui::prelude::*;
use gpui::{
    black, div, linear_color_stop, linear_gradient, px, rgb, white, App, ElementId, Hsla,
    IntoElement, RenderOnce, SharedString, Window,
};

const WIDTH: f32 = 44.8;
const HEIGHT: f32 = 28.8;
const TRACK: f32 = 20.8;
const INSET: f32 = 1.6;
const THUMB: f32 = 24.0;

/// The three colours the switch reads: the accent the track takes when it is
/// on, the ink it takes when it is off, and the surface it sits on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct ToggleColors {
    pub(crate) accent: u32,
    pub(crate) foreground: u32,
    pub(crate) surface: u32,
}

impl Default for ToggleColors {
    /// The palette's light appearance, for a switch the app hands no colours
    /// to: the same three the settings pass, so a default never wears a tint
    /// the theme dropped.
    fn default() -> Self {
        let light = crate::palettes::THEMES[0].light;
        Self {
            accent: light.accent,
            foreground: light.fg,
            surface: light.card,
        }
    }
}

/// `#rrggbb` mixed over `#rrggbb`: `top` at `a`, `bottom` at `1 - a`.
fn mix(top: u32, a: f32, bottom: u32) -> Hsla {
    let a = if a.is_finite() {
        a.clamp(0.0, 1.0)
    } else {
        0.0
    };
    let channel = |shift: u32, color: u32| ((color >> shift) & 0xff) as f32;
    let mut out = 0u32;
    for shift in [16u32, 8, 0] {
        let t = channel(shift, top);
        let b = channel(shift, bottom);
        let value = (t * a + b * (1.0 - a)).round() as u32;
        out |= value << shift;
    }
    rgb(out).into()
}

/// `#rrggbb` with its own alpha.
fn rgba(hex: u32, a: f32) -> Hsla {
    let mut color: Hsla = rgb(hex).into();
    color.a = a;
    color
}

/// Whether the surface the switch sits on is dark, the same weighting the
/// screens use for their hover wash.
pub(crate) fn is_dark(surface: u32) -> bool {
    let channel = |shift: u32| (surface >> shift) & 0xff;
    (channel(16) * 299 + channel(8) * 587 + channel(0) * 114) / 1000 < 128
}

/// The thumb's travel between its two ends, eased out over 180 ms.
struct Travel {
    from: f32,
    target: f32,
    started: Instant,
}

impl Travel {
    fn value(&self, now: Instant) -> f32 {
        let t = (now.duration_since(self.started).as_secs_f32() / 0.18).min(1.0);
        self.from + (self.target - self.from) * (1.0 - (1.0 - t).powi(3))
    }
}

type ChangeHandler = Rc<dyn Fn(bool, &mut Window, &mut App)>;

/// A controlled switch: the caller owns the checked value and renders it back.
#[derive(IntoElement)]
pub(crate) struct Toggle {
    id: &'static str,
    checked: bool,
    disabled: bool,
    label: Option<SharedString>,
    colors: ToggleColors,
    on_change: ChangeHandler,
}

impl Toggle {
    pub(crate) fn new(id: &'static str, checked: bool) -> Self {
        Self {
            id,
            checked,
            disabled: false,
            label: None,
            colors: ToggleColors::default(),
            on_change: Rc::new(|_, _, _| {}),
        }
    }

    pub(crate) fn colors(mut self, colors: ToggleColors) -> Self {
        self.colors = colors;
        self
    }

    pub(crate) fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub(crate) fn accessibility_label(mut self, label: impl Into<SharedString>) -> Self {
        self.label = Some(label.into());
        self
    }

    /// Called once per enabled activation, after the native tick.
    pub(crate) fn on_change(
        mut self,
        on_change: impl Fn(bool, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_change = Rc::new(on_change);
        self
    }
}

/// The macOS tick the switch gives on every activation, the same one the
/// system's own switches give.
fn selection_step() {
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::{
            NSHapticFeedbackManager, NSHapticFeedbackPattern, NSHapticFeedbackPerformanceTime,
            NSHapticFeedbackPerformer,
        };
        if objc2::MainThreadMarker::new().is_some() {
            NSHapticFeedbackManager::defaultPerformer().performFeedbackPattern_performanceTime(
                NSHapticFeedbackPattern::LevelChange,
                NSHapticFeedbackPerformanceTime::Now,
            );
        }
    }
}

impl RenderOnce for Toggle {
    fn render(self, window: &mut Window, _: &mut App) -> impl IntoElement {
        let now = Instant::now();
        let target = if self.checked { 1.0 } else { 0.0 };
        let position =
            window.with_global_id((ElementId::from(self.id), "travel").into(), |id, window| {
                window.with_element_state(id, |previous: Option<Travel>, _| {
                    let mut travel = previous.unwrap_or(Travel {
                        from: target,
                        target,
                        started: now,
                    });
                    if travel.target != target {
                        travel = Travel {
                            from: travel.value(now),
                            target,
                            started: now,
                        };
                    }
                    (travel.value(now), travel)
                })
            });
        if (position - target).abs() > 0.001 {
            window.request_animation_frame();
        }
        let colors = self.colors;
        let dark = is_dark(colors.surface);
        let surface = colors.surface;
        let track = if self.checked {
            if dark {
                mix(0, 0.14, colors.accent)
            } else {
                mix(0xffffff, 0.10, colors.accent)
            }
        } else {
            let opacity = if dark { 0.18 } else { 0.10 };
            mix(colors.foreground, opacity, surface)
        };
        let thumb = mix(0xffffff, if dark { 0.96 } else { 1.0 }, surface);
        let mark_padding = (WIDTH - THUMB - INSET - 7.2) / 2.0;
        let visual = div()
            .relative()
            .w(px(WIDTH))
            .h(px(HEIGHT))
            .child(
                div()
                    .absolute()
                    .top(px((HEIGHT - TRACK) / 2.0))
                    .left_0()
                    .w(px(WIDTH))
                    .h(px(TRACK))
                    .rounded_full()
                    .bg(linear_gradient(
                        180.,
                        linear_color_stop(track, 0.),
                        linear_color_stop(track, 1.),
                    ))
                    .border_1()
                    .border_color(if self.checked {
                        track.blend(white().opacity(0.12))
                    } else {
                        track.blend(rgba(colors.foreground, 0.08))
                    })
                    .child(
                        div()
                            .absolute()
                            .inset_0()
                            .px(px(mark_padding))
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .size(px(7.2))
                                    .flex()
                                    .items_center()
                                    .justify_center()
                                    .opacity(position)
                                    .child(
                                        div()
                                            .w(px(1.2))
                                            .h(px(7.2))
                                            .rounded_full()
                                            .bg(white().opacity(0.96)),
                                    ),
                            )
                            .child(
                                div()
                                    .size(px(7.2))
                                    .flex()
                                    .items_center()
                                    .justify_center()
                                    .opacity(1.0 - position)
                                    .child(
                                        div()
                                            .size(px(6.4))
                                            .rounded_full()
                                            .border_1()
                                            .border_color(white().opacity(0.92)),
                                    ),
                            ),
                    ),
            )
            .child(
                div()
                    .absolute()
                    .top(px((HEIGHT - (TRACK - 2.0 * INSET)) / 2.0))
                    .left(px(INSET + (WIDTH - THUMB - 2.0 * INSET) * position))
                    .w(px(THUMB))
                    .h(px(TRACK - 2.0 * INSET))
                    .rounded_full()
                    .bg(linear_gradient(
                        180.,
                        linear_color_stop(thumb, 0.),
                        linear_color_stop(thumb, 1.),
                    ))
                    .border_1()
                    .border_color(thumb.blend(black().opacity(if dark { 0.10 } else { 0.08 }))),
            );
        let on_change = self.on_change;
        Switch::new(self.id)
            .checked(self.checked)
            .disabled(self.disabled)
            .cursor_pointer()
            .flex_none()
            .when_some(self.label, |el, label| el.accessibility_label(label))
            .on_change(move |next, _, window, cx| {
                selection_step();
                on_change(next, window, cx);
            })
            .child(visual)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The switch reads the surface it sits on, not a global mode: the card of
    /// Atlas's light palette counts as light, the card of its dark palette as
    /// dark.
    #[test]
    fn the_surface_decides_which_look_the_switch_wears() {
        assert!(!is_dark(0xffffff));
        assert!(!is_dark(0xf7f8fa));
        assert!(is_dark(0x101318));
        assert!(is_dark(0x000000));
    }

    /// A mix at the ends returns the colours themselves, and the middle is
    /// between them — the track's tint depends on this being exact.
    #[test]
    fn a_mix_takes_the_ends_as_they_are() {
        let none = |color: Hsla| {
            let rgba: gpui::Rgba = color.into();
            (rgba.r, rgba.g, rgba.b)
        };
        let (r, _g, _b) = none(mix(0xffffff, 1.0, 0x000000));
        assert!((r - 1.0).abs() < 0.01, "a full mix is the top colour");
        let (r, _g, _b) = none(mix(0xffffff, 0.0, 0x000000));
        assert!(r.abs() < 0.01, "a zero mix is the bottom colour");
        let half = mix(0xffffff, 0.5, 0x000000);
        let rgba: gpui::Rgba = half.into();
        assert!((rgba.r - 0.5).abs() < 0.02, "halfway is halfway");
    }
}
