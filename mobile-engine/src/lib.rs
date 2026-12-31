//! Android-only in-process Mundus Core NSH module (`atlas-mobile`).
//!
//! Deliberately exposes only four generic primitives — `open`, `call`,
//! `next_events`, `shutdown` — forwarding straight to `kernel::MundusCoreService`.
//! That way every change in `mundus/core/crates/kernel` (new RPC ops, CRDT/iroh
//! fixes, schema updates, migrations) flows to Android with zero bridge edits.
//! Desktop Atlas never compiles or links this crate.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};

use kernel::service::{MundusCoreService, MundusCoreServiceError};
use nsh_core::prelude::*;
use nsh_core::JsonValue;
use serde_json::{json, Value};
use tokio::runtime::Runtime;
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};
use tokio::sync::watch;

const EVENT_BATCH: usize = 128;

fn runtime() -> &'static Runtime {
    static RT: OnceLock<Runtime> = OnceLock::new();
    RT.get_or_init(|| {
        tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .thread_name("atlas-mobile-rt")
            .build()
            .expect("atlas-mobile tokio runtime")
    })
}

fn resolve_device_id(data_dir: &Path) -> Result<String, String> {
    let id_path = data_dir.join("mundus-device-id.txt");
    if let Ok(raw) = std::fs::read_to_string(&id_path) {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            return Ok(trimmed.to_owned());
        }
    }
    let generated = uuid::Uuid::new_v4().simple().to_string()[..16].to_owned();
    std::fs::create_dir_all(data_dir).map_err(|e| e.to_string())?;
    std::fs::write(&id_path, &generated).map_err(|e| e.to_string())?;
    Ok(generated)
}

/// Pure-Rust handle around one in-process `MundusCoreService` instance.
pub struct MobileCore {
    device_id: String,
    service: Mutex<Option<Arc<MundusCoreService>>>,
    stop_events: Mutex<Option<watch::Sender<bool>>>,
    events_rx: Mutex<Option<UnboundedReceiver<Value>>>,
}

impl MobileCore {
    pub fn open(data_dir: impl Into<PathBuf>) -> Result<Self, String> {
        let data_dir = data_dir.into();
        std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
        let device_id = resolve_device_id(&data_dir)?;
        let db_path = data_dir.join("ark.db").to_string_lossy().into_owned();
        let service = runtime()
            .block_on(MundusCoreService::open(db_path))
            .map_err(|e| e.to_string())?;
        let service = Arc::new(service);

        let (tx, rx) = unbounded_channel::<Value>();
        let (stop_tx, stop_rx) = watch::channel(false);
        spawn_event_pump(service.subscribe(), tx, stop_rx);

        Ok(Self {
            device_id,
            service: Mutex::new(Some(service)),
            stop_events: Mutex::new(Some(stop_tx)),
            events_rx: Mutex::new(Some(rx)),
        })
    }

    pub fn device_id(&self) -> &str {
        &self.device_id
    }

    pub async fn call_async(&self, op: String, params: Value) -> Value {
        let service = self
            .service
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .as_ref()
            .cloned();
        let Some(service) = service else {
            return json!({"ok": false, "data": Value::Null, "error": "engine is closed"});
        };
        let (tx, rx) = tokio::sync::oneshot::channel();
        runtime().spawn(async move {
            let reply = match service.call(&op, params).await {
                Ok(data) => json!({"ok": true, "data": data, "error": Value::Null}),
                Err(MundusCoreServiceError::Request(err)) => {
                    json!({"ok": false, "data": Value::Null, "error": err})
                }
                Err(MundusCoreServiceError::Busy(err)) => {
                    json!({"ok": false, "data": Value::Null, "error": format!("busy: {err}")})
                }
                Err(err) => json!({"ok": false, "data": Value::Null, "error": err.to_string()}),
            };
            let _ = tx.send(reply);
        });
        rx.await.unwrap_or_else(
            |_| json!({"ok": false, "data": Value::Null, "error": "engine task cancelled"}),
        )
    }

    pub fn call(&self, op: &str, params: Value) -> Value {
        runtime().block_on(self.call_async(op.to_owned(), params))
    }

    pub async fn next_events(&self) -> Vec<Value> {
        let rx = self
            .events_rx
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
        let Some(mut rx) = rx else {
            return Vec::new();
        };
        let mut batch = Vec::new();
        rx.recv_many(&mut batch, EVENT_BATCH).await;
        let mut slot = self.events_rx.lock().unwrap_or_else(|e| e.into_inner());
        if slot.is_none() {
            *slot = Some(rx);
        }
        batch
    }

    pub fn shutdown(&self) {
        if let Some(stop) = self
            .stop_events
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
        {
            let _ = stop.send(true);
        }
        let _ = self
            .service
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
    }
}

impl Drop for MobileCore {
    fn drop(&mut self) {
        self.shutdown();
    }
}

fn spawn_event_pump(
    mut rx: tokio::sync::broadcast::Receiver<Value>,
    tx: UnboundedSender<Value>,
    mut stop: watch::Receiver<bool>,
) {
    runtime().spawn(async move {
        loop {
            tokio::select! {
                _ = stop.changed() => break,
                msg = rx.recv() => match msg {
                    Ok(event) => {
                        if tx.send(event).is_err() {
                            break;
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            }
        }
    });
}

fn global_core() -> &'static Mutex<Option<Arc<MobileCore>>> {
    static CORE: OnceLock<Mutex<Option<Arc<MobileCore>>>> = OnceLock::new();
    CORE.get_or_init(|| Mutex::new(None))
}

fn current_core() -> Option<Arc<MobileCore>> {
    global_core()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .cloned()
}

/// Generic NSH native module `atlas-mobile`, called from `ui/mobile-sync.ts`.
#[module]
pub struct AtlasMobile;

#[module]
impl AtlasMobile {
    pub async fn open(data_dir: String) -> JsonValue {
        let (tx, rx) = tokio::sync::oneshot::channel();
        runtime().spawn_blocking(move || {
            let reply = match MobileCore::open(data_dir) {
                Ok(core) => {
                    let device_id = core.device_id().to_owned();
                    let mut slot = global_core().lock().unwrap_or_else(|e| e.into_inner());
                    if let Some(prev) = slot.take() {
                        prev.shutdown();
                    }
                    *slot = Some(Arc::new(core));
                    json!({"ok": true, "data": {"deviceId": device_id}, "error": Value::Null})
                }
                Err(err) => json!({"ok": false, "data": Value::Null, "error": err}),
            };
            let _ = tx.send(reply);
        });
        rx.await.unwrap_or_else(
            |_| json!({"ok": false, "data": Value::Null, "error": "open task cancelled"}),
        )
    }

    pub async fn call(op: String, params: JsonValue) -> JsonValue {
        match current_core() {
            Some(core) => core.call_async(op, params).await,
            None => json!({"ok": false, "data": Value::Null, "error": "engine not opened"}),
        }
    }

    pub async fn next_events() -> Vec<JsonValue> {
        let Some(core) = current_core() else {
            return Vec::new();
        };
        core.next_events().await
    }

    pub fn shutdown() -> JsonValue {
        if let Some(prev) = global_core()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
        {
            prev.shutdown();
        }
        json!({"ok": true, "data": true, "error": Value::Null})
    }
}

#[native_module("atlas-mobile")]
fn native(registry: &mut Registry) {
    registry.module::<AtlasMobile>();
}
