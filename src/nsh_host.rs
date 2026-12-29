use gpui::{
    div, Context, Focusable as _, InteractiveElement, IntoElement, ParentElement, Render, Styled,
    Subscription, Window,
};
use nsh_platform_gpui::AppView;
use nsh_platform_gpui::{ComponentContext, NativeComponent};
use std::{
    cell::RefCell,
    rc::{Rc, Weak},
};

use crate::app::Atlas;
use crate::leave;

pub(crate) struct AtlasShell {
    recorder: Recorder,
    agenda: gpui::Entity<Atlas>,
    nsh: gpui::Entity<AppView>,
    close_handler_installed: bool,
    _focus_lost: Subscription,
}

impl AtlasShell {
    /// GPUI gives a key to the path of the focus alone, and the screens' keymap
    /// sits on the screens' own path: they have the focus from the start, and
    /// again when the widget that had it leaves (the graph, once a note is
    /// opened from it). Otherwise ⌘P stays dead until the next click.
    pub(crate) fn new(
        recorder: Recorder,
        agenda: gpui::Entity<Atlas>,
        nsh: gpui::Entity<AppView>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        window.focus(&nsh.focus_handle(cx), cx);
        Self {
            recorder,
            agenda,
            nsh,
            close_handler_installed: false,
            _focus_lost: cx.on_focus_lost(window, |shell, window, cx| {
                window.focus(&shell.nsh.focus_handle(cx), cx);
                // GPUI draws nothing for a focus moved by this listener.
                window.defer(cx, |window, _| window.refresh());
            }),
        }
    }
}

impl Render for AtlasShell {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if !self.close_handler_installed {
            crate::win_chrome::trace("first shell render");
            self.close_handler_installed = true;
            let agenda = self.agenda.clone();
            window.on_window_should_close(cx, move |_, cx| {
                let allow = agenda.update(cx, |state, _| {
                    let allow = !state.storage_save_busy;
                    crate::win_chrome::trace(&format!(
                        "should_close save_busy={} allow={allow}",
                        state.storage_save_busy
                    ));
                    allow
                });
                // The window goes by itself once the text on it is stored.
                allow && leave::ask(leave::Way::Window) == leave::Answer::Now
            });
        }
        let recorder = self.recorder.clone();
        let keys = self.recorder.clone();
        div()
            .size_full()
            .capture_key_down(move |event, window, cx| {
                let Some(context) = keys.borrow().upgrade() else {
                    return;
                };
                cx.stop_propagation();
                window.prevent_default();
                if !event.is_held {
                    context.emit(
                        "stroke",
                        serde_json::json!({
                            "key": event.keystroke.key,
                            "modifiers": modifiers(&event.keystroke.modifiers)
                        }),
                    );
                }
            })
            .on_modifiers_changed(move |event, _, _| {
                let Some(context) = recorder.borrow().upgrade() else {
                    return;
                };
                context.emit("held", modifiers(&event.modifiers));
            })
            .child(self.nsh.clone())
    }
}

fn modifiers(m: &gpui::Modifiers) -> serde_json::Value {
    serde_json::json!({"control":m.control,"alt":m.alt,"shift":m.shift,"platform":m.platform})
}

// GPUI sends modifier transitions separately from NSH key events.
// Only the mounted recording popup owns the event destination.
pub(crate) type Recorder = Rc<RefCell<Weak<ComponentContext>>>;
pub(crate) struct ShortcutListener {
    _context: Rc<ComponentContext>,
}
impl ShortcutListener {
    pub(crate) fn mount(recorder: &Recorder, context: ComponentContext) -> Self {
        let context = Rc::new(context);
        recorder.replace(Rc::downgrade(&context));
        Self { _context: context }
    }
}
impl NativeComponent for ShortcutListener {
    fn set_prop(
        &mut self,
        _: &str,
        _: Option<&serde_json::Value>,
        _: &mut Window,
        _: &mut gpui::App,
    ) {
    }
    fn takes_pointer(&self) -> bool {
        false
    }
}

#[cfg(all(test, feature = "e2e"))]
#[path = "nsh_host_tests.rs"]
mod tests;
