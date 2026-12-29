use super::*;
use gpui::{AppContext as _, FocusHandle, TestAppContext};

/// The shell, and beside it what a page may hold: a widget with the focus,
/// the graph for one.
struct Page {
    shell: gpui::Entity<AtlasShell>,
    widget: Option<FocusHandle>,
}

impl Render for Page {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .child(self.shell.clone())
            .children(self.widget.as_ref().map(|focus| div().track_focus(focus)))
    }
}

/// GPUI gives keys to the focus' own path. With no focus, or with that of a
/// widget that is gone, no screen would hear ⌘P.
#[gpui::test]
fn the_screens_have_the_keys_when_nothing_else_does(cx: &mut TestAppContext) {
    let (page, cx) = cx.add_window_view(|window, cx| {
        let agenda = cx.new(Atlas::new);
        let nsh = cx.new(|cx| AppView::new(Default::default(), window, cx));
        let shell = cx.new(|cx| AtlasShell::new(Recorder::default(), agenda, nsh, window, cx));
        Page {
            shell,
            widget: None,
        }
    });
    let screens = page.read_with(cx, |page, cx| {
        page.shell.read(cx).nsh.read(cx).focus_handle(cx)
    });
    cx.run_until_parked();
    assert!(cx.update(|window, _| screens.is_focused(window)));

    let widget = cx.update(|_, cx| cx.focus_handle());
    page.update_in(cx, |page, window, cx| {
        page.widget = Some(widget.clone());
        window.focus(&widget, cx);
        cx.notify();
    });
    cx.run_until_parked();
    assert!(cx.update(|window, _| widget.is_focused(window)));

    page.update(cx, |page, cx| {
        page.widget = None;
        cx.notify();
    });
    cx.run_until_parked();
    assert!(cx.update(|window, _| screens.is_focused(window)));
}
