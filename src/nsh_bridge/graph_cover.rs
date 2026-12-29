//! While something nsh draws is over the graph, the graph and its legend take
//! no pointer. nsh hears the mouse through one hitbox under its whole surface,
//! so nothing of a native component may block it then, the graph's own view
//! included, though it stays on screen.

use gpui::{
    AnyElement, App, Bounds, ContentMask, Element, ElementId, FocusHandle, GlobalElementId,
    InspectorElementId, LayoutId, Pixels, Window,
};

/// Its child, seen but never hit: it is prepainted, which is when hitboxes are
/// placed, with everything clipped away, and painted as usual.
pub(crate) struct Untouchable(pub(crate) AnyElement);

impl Element for Untouchable {
    type RequestLayoutState = ();
    type PrepaintState = ();

    fn id(&self) -> Option<ElementId> {
        None
    }

    fn source_location(&self) -> Option<&'static core::panic::Location<'static>> {
        None
    }

    fn request_layout(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        window: &mut Window,
        cx: &mut App,
    ) -> (LayoutId, ()) {
        (self.0.request_layout(window, cx), ())
    }

    fn prepaint(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        _: Bounds<Pixels>,
        _: &mut (),
        window: &mut Window,
        cx: &mut App,
    ) {
        let nowhere = ContentMask {
            bounds: Bounds::default(),
        };
        window.with_content_mask(Some(nowhere), |window| self.0.prepaint(window, cx));
    }

    fn paint(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        _: Bounds<Pixels>,
        _: &mut (),
        _: &mut (),
        window: &mut Window,
        cx: &mut App,
    ) {
        self.0.paint(window, cx);
    }
}

/// Gives the keyboard back to a component that had it when it was covered.
#[derive(Default)]
pub(crate) struct Cover {
    pub(crate) covered: bool,
    was: bool,
    had_focus: bool,
}

impl Cover {
    /// Called on every render of the component.
    pub(crate) fn rendered(&mut self, focus: &FocusHandle, window: &mut Window, cx: &mut App) {
        if self.covered {
            self.was = true;
        } else if std::mem::take(&mut self.was) && self.had_focus {
            // After nsh has settled its own focus for this frame.
            let focus = focus.clone();
            window.defer(cx, move |window, cx| focus.focus(window, cx));
        } else {
            self.had_focus = focus.is_focused(window);
        }
    }
}

#[cfg(all(test, feature = "e2e"))]
#[path = "graph_cover_tests.rs"]
mod tests;
