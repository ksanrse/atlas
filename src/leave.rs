//! The way out: a quit, a restart for an update and a closed window all wait
//! here for text that is not stored yet. The screen is asked to send it, gets
//! three seconds, and then the person decides. The decisions are
//! `src/leave/rule.rs`; this file carries them out.

#[cfg(target_os = "macos")]
pub(crate) mod alert;
#[cfg(target_os = "macos")]
pub(crate) mod macos;
mod rule;

use std::cell::RefCell;
use std::time::Duration;

use gpui::{AnyWindowHandle, App, AsyncApp, Window};
use nsh_platform_gpui::ComponentContext;
use serde_json::json;

pub(crate) use rule::{Answer, Way};
use rule::{End, Leave, Turn};

const PATIENCE: Duration = Duration::from_secs(3);
#[cfg(target_os = "macos")]
const AGAIN: Duration = Duration::from_millis(500);
const TITLE: &str = "Заметка не сохранена";
const DETAIL: &str = "Последние правки не попали в хранилище. Если выйти сейчас, они пропадут.";
const STAY: &str = "Остаться";
const QUIT: &str = "Выйти без сохранения";
const CLOSE: &str = "Закрыть без сохранения";

#[derive(Default)]
struct Host {
    rule: Leave,
    app: Option<AsyncApp>,
    screen: Option<(AnyWindowHandle, ComponentContext)>,
    /// What the open question's leaving button says.
    leaves: &'static str,
    #[cfg(target_os = "macos")]
    alert: Option<alert::Alert>,
}

thread_local! {
    /// AppKit asks about a quit with the app's own state possibly borrowed, so
    /// what the answer needs lives beside it, on the same thread.
    static HOST: RefCell<Host> = RefCell::default();
}

fn host<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with(|host| f(&mut host.borrow_mut()))
}

/// Called once, as the app starts.
pub(crate) fn install(cx: &mut App) {
    let app = cx.to_async();
    host(|host| host.app = Some(app));
}

/// The screen holds text that is not stored, or no longer does.
pub(crate) fn set_unsaved(unsaved: bool, window: &Window, context: &ComponentContext) {
    let screen = (window.window_handle(), context.clone());
    let end = host(|host| {
        host.screen = Some(screen);
        host.rule.set_unsaved(unsaved)
    });
    finish_soon(end);
}

/// Whether `way` may happen now. When not, it happens from here by itself.
pub(crate) fn ask(way: Way) -> Answer {
    let (answer, begun) = host(|host| {
        if host.rule.idle() {
            host.leaves = if way == Way::Window { CLOSE } else { QUIT };
        } else if way != Way::Window {
            host.leaves = QUIT;
        }
        host.rule.ask(way)
    });
    if let Some(turn) = begun {
        if let Some((_, context)) = host(|host| host.screen.clone()) {
            context.emit("leaveRequested", json!({}));
        }
        question_after(PATIENCE, turn);
    }
    answer
}

/// Quits the app when nothing holds it. On macOS every quit meets
/// `applicationShouldTerminate:`, this one too; one that joins a wait does not
/// go there, since AppKit would take the open question down first.
pub(crate) fn quit(cx: &mut App) {
    let asked_there = cfg!(target_os = "macos") && host(|host| host.rule.idle());
    if asked_there || ask(Way::App) == Answer::Now {
        cx.quit();
    }
}

/// AppKit took the question away with no answer to it: it is put again once the
/// quit that did so has had its own.
#[cfg(target_os = "macos")]
fn dismissed(turn: Turn) {
    if host(|host| host.rule.dismissed(turn)) {
        question_after(AGAIN, turn);
    }
}

fn question_after(pause: Duration, turn: Turn) {
    later(move |app| async move {
        app.background_executor().timer(pause).await;
        if host(|host| host.rule.timed_out(turn)) {
            question(&app, turn);
        }
    });
}

/// The person's answer to the question.
fn answered(leave: bool) {
    let end = host(|host| host.rule.answered(leave));
    if end.is_some() && !leave {
        // The restart an update asked for went with the quit it was part of.
        crate::update::cancel_relaunch();
    }
    finish_soon(end);
}

/// Outside the borrow of whoever brought the end: a quit and a closed window
/// both come back into the app.
fn finish_soon(end: Option<End>) {
    let Some(end) = end else { return };
    later(move |app| async move { finish(&app, end) });
}

fn finish(app: &AsyncApp, end: End) {
    #[cfg(target_os = "macos")]
    {
        if let Some(alert) = host(|host| host.alert.take()) {
            alert.close();
        }
        if let Some(reply) = end.reply {
            macos::reply(reply);
        }
    }
    match end.go {
        Some(Way::Window) => {
            if let Some((window, _)) = host(|host| host.screen.take()) {
                let _ = app.update(|cx| window.update(cx, |_, window, _| window.remove_window()));
            }
        }
        Some(_) => app.update(|cx| cx.quit()),
        None => {}
    }
}

fn later<F: std::future::Future<Output = ()> + 'static>(work: impl FnOnce(AsyncApp) -> F) {
    if let Some(app) = host(|host| host.app.clone()) {
        app.foreground_executor().spawn(work(app.clone())).detach();
    }
}

/// Puts the question on the window with the text. With no window left there is
/// nobody to ask and no page to stay on.
fn question(app: &AsyncApp, turn: Turn) {
    let shown = host(|host| host.screen.clone()).is_some_and(|(window, _)| show(app, window, turn));
    if !shown {
        eprintln!("[atlas-notes] unsaved text left without a window, wait {turn}");
        answered(true);
    }
}

#[cfg(target_os = "macos")]
fn show(app: &AsyncApp, window: AnyWindowHandle, turn: Turn) -> bool {
    let page = app.update(|cx| {
        let page = window
            .update(cx, |_, window, _| {
                if !crate::background::requested() {
                    window.activate_window();
                }
                macos::ns_window(window)
            })
            .ok()
            .flatten();
        if !crate::background::requested() {
            cx.activate(true);
        }
        page
    });
    // Shown with nothing borrowed: a sheet takes the keyboard from the window,
    // and the window tells the app at once.
    let leaves = host(|host| host.leaves);
    let alert = page.and_then(|page| alert::Alert::show(&page, leaves, turn));
    let shown = alert.is_some();
    host(|host| host.alert = alert);
    shown
}

#[cfg(not(target_os = "macos"))]
fn show(app: &AsyncApp, window: AnyWindowHandle, _: Turn) -> bool {
    use gpui::{PromptButton, PromptLevel};
    let leaves = host(|host| host.leaves);
    let answers = [PromptButton::cancel(STAY), PromptButton::new(leaves)];
    let asked = app.update(|cx| {
        window.update(cx, |_, window, cx| {
            window.activate_window();
            window.prompt(PromptLevel::Warning, TITLE, Some(DETAIL), &answers, cx)
        })
    });
    let Ok(answer) = asked else { return false };
    later(move |_| async move { answered(answer.await == Ok(1)) });
    true
}
