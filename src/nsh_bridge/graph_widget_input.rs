//! The graph's input: the pointer, the wheel and the keys. It lands on one
//! layer, in several pieces when something floats over the graph, and the layer
//! blocks the mouse for what lies under it, the surface's view included.

use std::cell::RefCell;
use std::rc::Rc;

use gpui::prelude::*;
use gpui::{
    div, point, px, Bounds, CursorStyle, FocusHandle, KeyDownEvent, MouseButton, MouseDownEvent,
    MouseMoveEvent, PinchEvent, Pixels, ScrollEvent,
};

use super::GraphState;
use crate::nsh_bridge::graph_cover::Piece;

/// Builds the pieces. The first of them holds the keyboard.
pub(super) fn layer(
    state: &Rc<RefCell<GraphState>>,
    focus: &FocusHandle,
    under: Rc<[Bounds<Pixels>]>,
    open: Rc<dyn Fn(usize)>,
    pressed: Rc<dyn Fn()>,
) -> Piece {
    let (state, focus) = (state.clone(), focus.clone());
    let hovering = state.borrow().hovered.is_some();
    Rc::new(move |i, size| {
        let down = (state.clone(), focus.clone(), open.clone());
        let told = pressed.clone();
        let holes = under.clone();
        let moving = state.clone();
        let left = state.clone();
        let up = state.clone();
        let out = state.clone();
        let wheel = state.clone();
        let pinch = state.clone();
        let keys = (state.clone(), open.clone());
        let mut input = div()
            .id(("atlas.graph", i))
            .w(size.width)
            .h(size.height)
            .occlude()
            .cursor(if hovering {
                CursorStyle::PointingHand
            } else {
                CursorStyle::Arrow
            })
            .on_mouse_down(
                MouseButton::Left,
                move |event: &MouseDownEvent, window, cx| {
                    let (state, focus, open) = &down;
                    focus.focus(window, cx);
                    told();
                    let pressed = {
                        let mut state = state.borrow_mut();
                        state.down(event.position);
                        state.node_at(event.position)
                    };
                    if let Some(i) = pressed.filter(|_| event.click_count == 2) {
                        state.borrow_mut().drag = None;
                        open(i);
                    }
                    window.refresh();
                },
            )
            .on_mouse_move(move |event: &MouseMoveEvent, window, _| {
                if moving.borrow_mut().moved(event.position) {
                    window.refresh();
                }
            })
            .on_hover(move |inside, window, _| {
                let mut state = left.borrow_mut();
                // From one piece to the next is not leaving the graph.
                let (at, corner) = (window.mouse_position(), state.bounds.origin);
                let still = !holes.is_empty()
                    && state.bounds.contains(&at)
                    && !holes.iter().any(|&hole| (hole + corner).contains(&at));
                if !inside && !still && state.drag.is_none() && state.hovered.take().is_some() {
                    window.refresh();
                }
            })
            .on_mouse_up(MouseButton::Left, move |event, window, _| {
                up.borrow_mut().up(event.position);
                window.refresh();
            })
            .on_mouse_up_out(MouseButton::Left, move |event, window, _| {
                out.borrow_mut().up(event.position);
                window.refresh();
            })
            .on_scroll(move |event: &ScrollEvent, window, cx| {
                let dy = f32::from(event.delta.pixel_delta(px(20.0)).y);
                wheel
                    .borrow_mut()
                    .zoom_at((dy * 0.006).exp(), event.position);
                cx.stop_propagation();
                window.refresh();
            })
            .on_pinch(move |event: &PinchEvent, window, _| {
                pinch
                    .borrow_mut()
                    .zoom_at((1.0 + event.delta).max(0.1), event.position);
                window.refresh();
            });
        if i == 0 {
            input =
                input
                    .track_focus(&focus)
                    .on_key_down(move |event: &KeyDownEvent, window, cx| {
                        let (state, open) = &keys;
                        let key = event.keystroke.key.as_str();
                        if event.keystroke.modifiers.platform || event.keystroke.modifiers.control {
                            return;
                        }
                        let selected = state.borrow().selected;
                        if key == "enter" {
                            if let Some(i) = selected {
                                cx.stop_propagation();
                                open(i);
                            }
                            return;
                        }
                        let mut state = state.borrow_mut();
                        let centre = state.bounds.center();
                        let pan = point(px(40.0), px(40.0));
                        match key {
                            "=" | "+" => state.zoom_at(1.3, centre),
                            "-" | "_" => state.zoom_at(1.0 / 1.3, centre),
                            "0" => state.model.camera.follows = true,
                            "escape" => state.selected = None,
                            "left" | "right" | "up" | "down" => {
                                let camera = &mut state.model.camera;
                                camera.pan.0 += f32::from(pan.x)
                                    * f32::from(i8::from(key == "left") - i8::from(key == "right"));
                                camera.pan.1 += f32::from(pan.y)
                                    * f32::from(i8::from(key == "up") - i8::from(key == "down"));
                                camera.follows = false;
                            }
                            _ => return,
                        }
                        cx.stop_propagation();
                        window.refresh();
                    });
        }
        input.into_any_element()
    })
}
