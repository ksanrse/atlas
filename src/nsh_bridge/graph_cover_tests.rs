//! The graph under something nsh draws: a palette row stands for it, on the
//! one hitbox nsh has under its whole surface.

use std::cell::{Cell, RefCell};
use std::rc::Rc;

use gpui::prelude::*;
use gpui::{
    canvas, div, point, px, Context, HitboxBehavior, Modifiers, MouseButton, MouseDownEvent,
    MouseMoveEvent, Render, ScrollDelta, ScrollEvent, TestAppContext, VisualTestContext,
};

use super::*;
use crate::nsh_bridge::graph_widget::{element, GraphState};

/// What the palette row and the graph's own view heard.
#[derive(Default)]
struct Heard {
    pressed: Cell<u32>,
    wheeled: Cell<u32>,
    /// Moves over the view that found it under the pointer.
    view: Cell<u32>,
}

struct Page {
    state: Rc<RefCell<GraphState>>,
    focus: FocusHandle,
    cover: Cover,
    heard: Rc<Heard>,
}

impl Render for Page {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.cover.rendered(&self.focus, window, cx);
        let (heard, seen) = (self.heard.clone(), self.heard.clone());
        let surface = canvas(
            |bounds, window, _| {
                window.insert_hitbox(bounds, HitboxBehavior::BlockMouseExceptScroll)
            },
            move |_, row, window, _| {
                let (pressed, hit) = (heard.clone(), row.clone());
                window.on_mouse_event(move |_: &MouseDownEvent, phase, window, _| {
                    if phase.bubble() && hit.is_hovered(window) {
                        pressed.pressed.set(pressed.pressed.get() + 1);
                    }
                });
                window.on_mouse_event(move |_: &ScrollEvent, phase, window, _| {
                    if phase.bubble() && row.should_handle_scroll(window) {
                        heard.wheeled.set(heard.wheeled.get() + 1);
                    }
                });
            },
        );
        // Where the platform's view is, a hitbox of its own.
        let view = canvas(
            |bounds, window, _| window.insert_hitbox(bounds, HitboxBehavior::Normal),
            move |_, view, window, _| {
                window.on_mouse_event(move |_: &MouseMoveEvent, phase, window, _| {
                    if phase.bubble() && view.is_hovered(window) {
                        seen.view.set(seen.view.get() + 1);
                    }
                });
            },
        )
        .absolute()
        .size_full();
        let view = view.into_any_element();
        let view = if self.cover.covered {
            Untouchable(view).into_any_element()
        } else {
            view
        };
        div()
            .relative()
            .size_full()
            .child(surface.absolute().size_full())
            .child(div().absolute().size_full().child(view))
            .child(div().absolute().size_full().child(element(
                &self.state,
                &self.focus,
                self.cover.covered,
                Rc::new(|_| {}),
            )))
    }
}

/// A press, a drag and a turn of the wheel in the middle of the graph.
fn use_the_mouse(cx: &mut VisualTestContext) {
    let at = point(px(300.0), px(200.0));
    let to = point(px(340.0), px(230.0));
    cx.simulate_mouse_move(at, None, Modifiers::default());
    cx.simulate_mouse_down(at, MouseButton::Left, Modifiers::default());
    cx.simulate_mouse_move(to, MouseButton::Left, Modifiers::default());
    cx.simulate_mouse_up(to, MouseButton::Left, Modifiers::default());
    cx.simulate_event(ScrollEvent {
        position: at,
        delta: ScrollDelta::Pixels(point(px(0.0), px(40.0))),
        ..Default::default()
    });
    cx.run_until_parked();
}

#[gpui::test]
fn a_covered_graph_takes_nothing_and_what_covers_it_does(cx: &mut TestAppContext) {
    let heard = Rc::<Heard>::default();
    let kept = heard.clone();
    let (page, cx) = cx.add_window_view(move |_, cx| Page {
        state: Rc::default(),
        focus: cx.focus_handle(),
        cover: Cover::default(),
        heard: kept,
    });
    let state = page.read_with(cx, |page, _| page.state.clone());
    let focus = page.read_with(cx, |page, _| page.focus.clone());
    let camera = || {
        let camera = state.borrow().model.camera;
        (camera.pan, camera.zoom)
    };
    let cover = |covered, cx: &mut VisualTestContext| {
        page.update(cx, |page, cx| {
            page.cover.covered = covered;
            cx.notify();
        });
        cx.run_until_parked();
    };

    cx.update(|window, cx| focus.focus(window, cx));
    page.update(cx, |_, cx| cx.notify());
    cx.run_until_parked();

    // Uncovered, the graph takes the mouse: nsh under it hears none of it.
    let before = camera();
    use_the_mouse(cx);
    assert_ne!(camera(), before);
    assert_eq!((heard.pressed.get(), heard.wheeled.get()), (0, 0));

    cover(true, cx);
    cx.update(|window, cx| window.blur(cx));
    let (before, seen) = (camera(), heard.view.get());
    use_the_mouse(cx);
    assert_eq!(camera(), before);
    assert_eq!((heard.pressed.get(), heard.wheeled.get()), (1, 1));
    assert_eq!(heard.view.get(), seen);

    cover(false, cx);
    assert!(cx.update(|window, _| focus.is_focused(window)));
    use_the_mouse(cx);
    assert_eq!((heard.pressed.get(), heard.wheeled.get()), (1, 1));
}
