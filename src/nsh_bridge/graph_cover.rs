//! While something nsh draws is over the graph, the graph takes no pointer
//! there. nsh hears the mouse through one hitbox under its whole surface, so
//! nothing of a native component may block it then, the graph's own view
//! included, though it stays on screen. Under a window the graph lets go
//! altogether; under its legend or a floating card it blocks the mouse around
//! their boxes only.

use std::rc::Rc;

use gpui::{
    point, relative, size, AnyElement, App, AvailableSpace, Bounds, ContentMask, Element,
    ElementId, FocusHandle, GlobalElementId, InspectorElementId, LayoutId, Pixels, Size, Style,
    Window,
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

/// What of `whole` lies outside `hole`: the band above it, the sides beside it
/// and the band below. Empty parts are left out.
pub(crate) fn around(whole: Bounds<Pixels>, hole: Bounds<Pixels>) -> Vec<Bounds<Pixels>> {
    let hole = whole.intersect(&hole);
    if hole.size.width <= Pixels::ZERO || hole.size.height <= Pixels::ZERO {
        return vec![whole];
    }
    let (top, left) = (whole.origin.y, whole.origin.x);
    let (bottom, right) = (whole.bottom_right().y, whole.bottom_right().x);
    let (under, beside) = (hole.bottom_right().y, hole.bottom_right().x);
    let part = |x0, y0, x1, y1| Bounds::from_corners(point(x0, y0), point(x1, y1));
    [
        part(left, top, right, hole.origin.y),
        part(left, hole.origin.y, hole.origin.x, under),
        part(beside, hole.origin.y, right, under),
        part(left, under, right, bottom),
    ]
    .into_iter()
    .filter(|part| part.size.width > Pixels::ZERO && part.size.height > Pixels::ZERO)
    .collect()
}

/// What of `whole` lies outside every one of `holes`.
pub(crate) fn outside(whole: Bounds<Pixels>, holes: &[Bounds<Pixels>]) -> Vec<Bounds<Pixels>> {
    holes.iter().fold(vec![whole], |parts, &hole| {
        parts
            .into_iter()
            .flat_map(|part| around(part, hole))
            .collect()
    })
}

/// A piece of [`Around`], by its number and size.
pub(crate) type Piece = Rc<dyn Fn(usize, Size<Pixels>) -> AnyElement>;

/// Fills its box with pieces that leave `holes`, counted from the box's corner,
/// to whatever lies under.
pub(crate) struct Around {
    pub(crate) holes: Rc<[Bounds<Pixels>]>,
    pub(crate) piece: Piece,
}

impl Element for Around {
    type RequestLayoutState = ();
    type PrepaintState = Vec<AnyElement>;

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
        let style = Style {
            size: size(relative(1.0).into(), relative(1.0).into()),
            ..Style::default()
        };
        (window.request_layout(style, [], cx), ())
    }

    fn prepaint(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        bounds: Bounds<Pixels>,
        _: &mut (),
        window: &mut Window,
        cx: &mut App,
    ) -> Vec<AnyElement> {
        let holes: Vec<_> = self
            .holes
            .iter()
            .map(|&hole| hole + bounds.origin)
            .collect();
        outside(bounds, &holes)
            .into_iter()
            .enumerate()
            .map(|(i, part)| {
                let mut piece = (self.piece)(i, part.size);
                let room = part.size.map(AvailableSpace::Definite);
                piece.prepaint_as_root(part.origin, room, window, cx);
                piece
            })
            .collect()
    }

    fn paint(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        _: Bounds<Pixels>,
        _: &mut (),
        pieces: &mut Vec<AnyElement>,
        window: &mut Window,
        cx: &mut App,
    ) {
        for piece in pieces {
            piece.paint(window, cx);
        }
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
