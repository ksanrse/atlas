//! The graph's own surface under the element, where there is one: opening it,
//! showing it and drawing on it.

#[cfg(target_os = "macos")]
use std::cell::RefCell;
#[cfg(target_os = "macos")]
use std::rc::Rc;

#[cfg(target_os = "macos")]
use gpui::prelude::*;
use gpui::AnyElement;
#[cfg(target_os = "macos")]
use gpui::{div, rgb, App, Bounds, Pixels, Window};

use super::GraphState;
#[cfg(target_os = "macos")]
use crate::nsh_bridge::{graph_surface::Surface, graph_swap::Drawn};

/// Whether the graph has its own surface.
#[cfg(target_os = "macos")]
#[derive(Default)]
pub(crate) enum Backend {
    #[default]
    Untried,
    Surface(Box<Surface>),
    Unavailable,
}

impl GraphState {
    #[cfg(target_os = "macos")]
    pub(crate) fn open_surface(&mut self, window: &mut Window, cx: &mut App) {
        if matches!(self.surface, Backend::Untried) {
            self.surface = Surface::open(window, cx).map_or(Backend::Unavailable, |surface| {
                Backend::Surface(Box::new(surface))
            });
        }
    }

    /// The element showing the surface, when the graph has one.
    pub(super) fn surface_element(&self) -> Option<AnyElement> {
        #[cfg(target_os = "macos")]
        {
            let cover = div().absolute().size_full();
            match &self.surface {
                Backend::Surface(surface) => {
                    return Some(cover.child(surface.element()).into_any_element());
                }
                Backend::Unavailable => {
                    return Some(
                        cover
                            .flex()
                            .items_center()
                            .justify_center()
                            .text_color(rgb(self.colors.muted))
                            .child("Не удалось нарисовать граф")
                            .into_any_element(),
                    );
                }
                Backend::Untried => {}
            }
        }
        None
    }

    /// Draws the surface; false when there is none.
    #[cfg(target_os = "macos")]
    pub(super) fn draw_surface(
        &mut self,
        links: f32,
        bounds: Bounds<Pixels>,
        window: &mut Window,
        cx: &mut App,
        again: &Rc<RefCell<GraphState>>,
    ) -> bool {
        let focus = self.focus();
        let Backend::Surface(surface) = &mut self.surface else {
            return false;
        };
        let (floor, drawn) =
            surface.draw(&self.model, focus, self.colors, links, bounds, window, cx);
        self.floor = floor;
        match drawn {
            Drawn::Done => self.retry = None,
            Drawn::More => {
                self.retry = None;
                window.request_animation_frame();
            }
            Drawn::Later => {
                let state = Rc::downgrade(again);
                self.retry = Some(window.spawn(cx, async move |cx| {
                    cx.background_executor()
                        .timer(std::time::Duration::from_millis(100))
                        .await;
                    if state.upgrade().is_some() {
                        // The state is gone with the page: nothing to repaint.
                        let _ = cx.update(|window, _| window.refresh());
                    }
                }));
            }
            Drawn::Failed(why) => {
                eprintln!("[atlas-graph] drawing stopped: {why}");
                self.surface = Backend::Unavailable;
                self.floor = 0.0;
                window.refresh();
            }
        }
        true
    }
}
