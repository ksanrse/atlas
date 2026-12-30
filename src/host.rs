//! The one seam between the Rust core and the screens: the screens call
//! `Atlas.command`, and what the core has to say goes out through [`Events`]
//! from any thread, in order, to the screens waiting in `Atlas.nextEvents`.

use std::cell::RefCell;

use nsh_core::prelude::*;
use nsh_core::JsonValue;
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};

/// Where the core's events go. Cheap to clone, and may be used on any thread.
#[derive(Clone)]
pub(crate) struct Events(UnboundedSender<(String, JsonValue)>);

impl Events {
    pub(crate) fn channel() -> (Self, UnboundedReceiver<(String, JsonValue)>) {
        let (sender, receiver) = unbounded_channel();
        (Self(sender), receiver)
    }

    /// Nobody listens once the screens are gone, and nothing is lost by it.
    pub(crate) fn emit(&self, name: &str, data: JsonValue) {
        let _ = self.0.send((name.to_owned(), data));
    }
}

thread_local! {
    /// The bridge lives on the engine thread, where every command arrives.
    static BRIDGE: RefCell<Option<crate::nsh_bridge::AtlasBridge>> = const { RefCell::new(None) };
    /// Out of its place while the screens wait on it.
    static HEARD: RefCell<Option<UnboundedReceiver<(String, JsonValue)>>> = const { RefCell::new(None) };
}

/// The most events handed over in one turn.
const BATCH: usize = 256;

/// The Atlas core: the Engine's data, voice, files and reports.
#[module]
pub struct Atlas;

#[module]
impl Atlas {
    /// Starts the core and returns the state the first frame is drawn from.
    pub fn start(cx: &mut ModuleCx) -> JsonValue {
        let _ = cx;
        eprintln!("[atlas] {}", std::hint::black_box(crate::brand::BUILD_MARK));
        let (events, heard) = Events::channel();
        let bridge = crate::nsh_bridge::AtlasBridge::new(events);
        let snapshot = bridge.snapshot();
        BRIDGE.set(Some(bridge));
        HEARD.set(Some(heard));
        snapshot
    }

    /// Waits for what the core has to say: `[name, data]` pairs, in order.
    /// Empty when there is no core to wait for. One call at a time.
    pub async fn next_events() -> Vec<JsonValue> {
        let Some(mut heard) = HEARD.take() else {
            return Vec::new();
        };
        let mut batch = Vec::new();
        heard.recv_many(&mut batch, BATCH).await;
        HEARD.with_borrow_mut(|place| {
            // A core started meanwhile has a channel of its own.
            place.get_or_insert(heard);
        });
        batch
            .into_iter()
            .map(|(name, data)| JsonValue::from(vec![JsonValue::from(name), data]))
            .collect()
    }

    /// Runs one command of the bridge.
    pub fn command(name: String, args: JsonValue, cx: &mut ModuleCx) {
        BRIDGE.with_borrow_mut(|bridge| {
            if let Some(bridge) = bridge {
                bridge.command(&name, &args, cx);
            }
        });
    }

    /// One pointer, wheel or key event over the graph.
    pub fn graph_input(event: JsonValue) {
        crate::nsh_bridge::graph::input(&event);
    }
}
