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
    data_dir: PathBuf,
    device_id: String,
    service: Mutex<Option<Arc<MundusCoreService>>>,
    stop_events: Mutex<Option<watch::Sender<bool>>>,
    events_rx: Mutex<Option<UnboundedReceiver<Value>>>,
}

fn is_addr_in_use(err: &str) -> bool {
    let lower = err.to_ascii_lowercase();
    lower.contains("address already in use")
        || lower.contains("os error 98")
        || lower.contains("os error 48")
        || lower.contains("os error 10048")
}

fn pick_ephemeral_port(bind: Option<&str>) -> Option<u16> {
    let host = match bind {
        Some("loopback") => "127.0.0.1:0",
        _ => "0.0.0.0:0",
    };
    let listener = std::net::TcpListener::bind(host).ok()?;
    let port = listener.local_addr().ok()?.port();
    drop(listener);
    (port != 0).then_some(port)
}

fn format_service_reply(result: Result<Value, MundusCoreServiceError>) -> Value {
    match result {
        Ok(data) => json!({"ok": true, "data": data, "error": Value::Null}),
        Err(MundusCoreServiceError::Request(err)) => {
            json!({"ok": false, "data": Value::Null, "error": err})
        }
        Err(MundusCoreServiceError::Busy(err)) => {
            json!({"ok": false, "data": Value::Null, "error": format!("busy: {err}")})
        }
        Err(err) => json!({"ok": false, "data": Value::Null, "error": err.to_string()}),
    }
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
            data_dir,
            device_id,
            service: Mutex::new(Some(service)),
            stop_events: Mutex::new(Some(stop_tx)),
            events_rx: Mutex::new(Some(rx)),
        })
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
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
            let can_fallback_port = op == "sync.start"
                && params
                    .as_object()
                    .and_then(|obj| obj.get("port"))
                    .is_none_or(Value::is_null);
            let first = service.call(&op, params.clone()).await;
            let final_result = match first {
                Err(MundusCoreServiceError::Request(ref err))
                    if can_fallback_port && is_addr_in_use(err) =>
                {
                    let bind = params
                        .as_object()
                        .and_then(|obj| obj.get("bind"))
                        .and_then(Value::as_str);
                    if let Some(fallback_port) = pick_ephemeral_port(bind) {
                        let mut retry_params = params;
                        if let Some(obj) = retry_params.as_object_mut() {
                            obj.insert("port".into(), json!(fallback_port));
                        }
                        service.call(&op, retry_params).await
                    } else {
                        first
                    }
                }
                other => other,
            };
            let _ = tx.send(format_service_reply(final_result));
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

fn open_lock() -> &'static Mutex<()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(()))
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
            let _guard = open_lock().lock().unwrap_or_else(|e| e.into_inner());
            let target = PathBuf::from(&data_dir);
            let existing = {
                let mut slot = global_core().lock().unwrap_or_else(|e| e.into_inner());
                if let Some(core) = slot.as_ref() {
                    if core.data_dir() == target {
                        let id = core.device_id().to_owned();
                        let _ = tx.send(
                            json!({"ok": true, "data": {"deviceId": id}, "error": Value::Null}),
                        );
                        return;
                    }
                }
                slot.take()
            };
            if let Some(prev) = existing {
                let _ = prev.call("sync.stop", json!({}));
                prev.shutdown();
            }
            let reply = match MobileCore::open(target) {
                Ok(core) => {
                    let device_id = core.device_id().to_owned();
                    let mut slot = global_core().lock().unwrap_or_else(|e| e.into_inner());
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
        let _guard = open_lock().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(prev) = global_core()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
        {
            let _ = prev.call("sync.stop", json!({}));
            prev.shutdown();
        }
        json!({"ok": true, "data": true, "error": Value::Null})
    }
}

#[native_module("atlas-mobile")]
fn native(registry: &mut Registry) {
    registry.module::<AtlasMobile>();
}
