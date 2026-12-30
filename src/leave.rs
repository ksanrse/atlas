//! The way out: a quit, a restart for an update and a closed window all wait
//! here for text that is not stored yet. The screen is asked to send it, gets
//! three seconds, and then the person decides. The decisions are
//! `src/leave/rule.rs`; this file carries them out through the screens:
//! the screen hears `leaveRequested`, then `leaveAsk` or `leaveReady`.

mod rule;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::Duration;

use nsh_core::prelude::{spawn, timer};
use serde_json::{json, Value};

use crate::host::Events;
pub(crate) use rule::Way;
use rule::{End, Leave, Turn};

const PATIENCE: Duration = Duration::from_secs(3);
const AGAIN: Duration = Duration::from_millis(500);
const TITLE: &str = "Заметка не сохранена";
const DETAIL: &str = "Последние правки не попали в хранилище. Если выйти сейчас, они пропадут.";
const STAY: &str = "Остаться";
const QUIT: &str = "Выйти без сохранения";
const CLOSE: &str = "Закрыть без сохранения";

struct Host {
    rule: Leave,
    events: Option<Events>,
    way: Way,
    turn: Turn,
    /// A new bridge starts a new screen: timers of the old one must not touch it.
    epoch: u64,
}

static HOST: OnceLock<Mutex<Host>> = OnceLock::new();
static EPOCH: AtomicU64 = AtomicU64::new(0);

fn host() -> MutexGuard<'static, Host> {
    HOST.get_or_init(|| {
        Mutex::new(Host {
            rule: Leave::default(),
            events: None,
            way: Way::App,
            turn: 0,
            epoch: 0,
        })
    })
    .lock()
    .unwrap_or_else(PoisonError::into_inner)
}

/// Called once, as the bridge mounts: where the questions and the answers go.
/// A reloaded screen starts with nothing unsaved and no pending wait.
pub(crate) fn connect(events: Events) {
    let epoch = EPOCH.fetch_add(1, Ordering::AcqRel) + 1;
    *host() = Host {
        rule: Leave::default(),
        events: Some(events),
        way: Way::App,
        turn: 0,
        epoch,
    };
}

fn emit(name: &str, data: Value) {
    let events = host().events.clone();
    if let Some(events) = events {
        events.emit(name, data);
    }
}

fn way_name(way: Way) -> &'static str {
    match way {
        Way::App => "app",
        Way::Session => "session",
        Way::Window => "window",
    }
}

/// The screen holds text that is not stored, or no longer does.
pub(crate) fn set_unsaved(unsaved: bool) {
    let end = host().rule.set_unsaved(unsaved);
    finish_soon(end);
}

/// Whether `way` may happen now. When it may not, the screen is told to send
/// the text and is asked for the person's answer when the wait runs out.
pub(crate) fn ask(way: Way) {
    let (answer, begun, leaves, epoch) = {
        let mut host = host();
        host.way = way;
        let leaves = if way == Way::Window { CLOSE } else { QUIT };
        let (answer, begun) = host.rule.ask(way);
        if let Some(turn) = begun {
            host.turn = turn;
        }
        (answer, begun, leaves, host.epoch)
    };
    if answer == rule::Answer::Now {
        emit("leaveReady", json!({ "way": way_name(way) }));
        return;
    }
    if let Some(turn) = begun {
        emit("leaveRequested", json!({}));
        question_after(PATIENCE, turn, leaves, epoch);
    }
}

/// The person's answer to the screen's question.
pub(crate) fn answered(leave: bool) {
    let end = host().rule.answered(leave);
    finish_soon(end);
}

/// The screen's question went away unanswered: the same wait puts it again.
pub(crate) fn dismissed() {
    let (dismissed, turn, leaves, epoch) = {
        let mut host = host();
        let turn = host.turn;
        let dismissed = host.rule.dismissed(turn);
        let leaves = if host.way == Way::Window { CLOSE } else { QUIT };
        (dismissed, turn, leaves, host.epoch)
    };
    if dismissed {
        question_after(AGAIN, turn, leaves, epoch);
    }
}

fn question_after(pause: Duration, turn: Turn, leaves: &'static str, epoch: u64) {
    spawn(async move {
        timer(pause).await;
        let (ask, way) = {
            let mut host = host();
            if host.epoch != epoch {
                return;
            }
            (host.rule.timed_out(turn), host.way)
        };
        if ask {
            emit(
                "leaveAsk",
                json!({
                    "way": way_name(way),
                    "title": TITLE,
                    "detail": DETAIL,
                    "stay": STAY,
                    "leave": leaves,
                }),
            );
        }
    });
}

/// Carries out what the rule decided: the screen goes, stays, or gets its
/// system answer.
fn finish_soon(end: Option<End>) {
    let Some(end) = end else { return };
    let way = end.go.unwrap_or(host().way);
    match (end.go, end.reply) {
        (Some(_), _) | (None, Some(true)) => emit("leaveReady", json!({ "way": way_name(way) })),
        (None, Some(false)) => emit("leaveStayed", json!({ "way": way_name(way) })),
        (None, None) => {}
    }
}

/// The way a screen asks for, or `None` when it named no known one.
pub(crate) fn parse_way(value: Option<&str>) -> Option<Way> {
    match value {
        Some("app") | None => Some(Way::App),
        Some("window") => Some(Way::Window),
        Some("session") => Some(Way::Session),
        Some(_) => None,
    }
}
