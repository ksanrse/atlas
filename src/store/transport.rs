use super::{EngineError, ErrorKind};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{path::PathBuf, time::Duration};

/// What `engine.lock.json` carries, before validation.
#[derive(Deserialize)]
struct LockFile {
    format_version: u32,
    api_version: Version,
    http_port: u16,
    /// Absent on Engines older than the WebSocket event stream.
    #[serde(default)]
    ws_port: Option<u16>,
    auth_token: String,
}

#[derive(Deserialize)]
struct Version {
    major: u32,
}

/// A validated lock file: where the Engine listens and how to authenticate.
#[derive(Debug)]
pub(super) struct Lock {
    pub http_port: u16,
    pub ws_port: Option<u16>,
    pub auth_token: String,
}

pub struct Engine {
    pub data_dir: Option<PathBuf>,
    agent: ureq::Agent,
}

impl Default for Engine {
    fn default() -> Self {
        Self::with_timeout(Duration::from_secs(15))
    }
}

impl Engine {
    pub fn with_timeout(timeout: Duration) -> Self {
        Self {
            data_dir: None,
            agent: ureq::Agent::config_builder()
                .timeout_global(Some(timeout))
                .max_redirects(0)
                // The Engine answers a handled failure with a non-2xx
                // `{ok:false,error}`, and that body is the detail the window
                // shows; ureq would otherwise drop it and keep the code alone.
                .http_status_as_error(false)
                // ureq 3 takes a proxy from `HTTP_PROXY` unless told otherwise;
                // this client only ever dials 127.0.0.1.
                .proxy(None)
                .build()
                .new_agent(),
        }
    }

    /// The data dir this client reads discovery from.
    pub(super) fn directory(&self) -> Result<PathBuf, EngineError> {
        self.data_dir
            .clone()
            .map(Ok)
            .unwrap_or_else(data_dir)
            .map_err(|detail| EngineError::local(ErrorKind::NotRunning, detail))
    }

    /// Re-read discovery: the Engine may have restarted on new ports with a
    /// new token. The one place a lock file is parsed, for both doors (HTTP
    /// requests and the live event socket).
    pub(super) fn lock(&self) -> Result<Lock, EngineError> {
        let directory = self.directory()?;
        let bytes = std::fs::read(directory.join("engine.lock.json")).map_err(|e| {
            EngineError::local(
                ErrorKind::NotRunning,
                format!("engine.lock.json unreadable: {e}"),
            )
        })?;
        let lock: LockFile = serde_json::from_slice(&bytes).map_err(|e| {
            EngineError::local(
                ErrorKind::NotCompatible,
                format!("engine.lock.json malformed: {e}"),
            )
        })?;
        if lock.format_version != 1
            || lock.api_version.major != 1
            || lock.http_port == 0
            || lock.ws_port == Some(0)
            || lock.auth_token.len() != 64
            || !lock.auth_token.bytes().all(|v| v.is_ascii_hexdigit())
        {
            return Err(EngineError::local(
                ErrorKind::NotCompatible,
                "engine.lock.json: incompatible format",
            ));
        }
        Ok(Lock {
            http_port: lock.http_port,
            ws_port: lock.ws_port,
            auth_token: lock.auth_token,
        })
    }

    pub fn rpc(&self, operation: &str, mut params: Value) -> Result<Value, EngineError> {
        let lock = self.lock()?;
        if !params.is_object() {
            return Err(EngineError::local(
                ErrorKind::InvalidRequest,
                "local: params not an object",
            ));
        }
        params["operation"] = json!(operation);
        params["_req_id"] = json!(uuid::Uuid::new_v4().to_string());
        // `header_raw` keeps the name's casing on the wire: `header` writes it
        // lowercased, and the Engine has only ever been spoken to with these
        // five names as written here.
        let auth = format!("Bearer {}", lock.auth_token);
        let pid = std::process::id().to_string();
        let mut response = match self
            .agent
            .post(&format!("http://127.0.0.1:{}/v1/rpc", lock.http_port))
            .header_raw("Authorization", auth.as_bytes())
            .header_raw("X-Kosmos-Api-Version", b"1.0.0")
            .header_raw("X-Kosmos-Client-Class", b"atlas-gpui")
            .header_raw(
                "X-Kosmos-Client-Version",
                env!("CARGO_PKG_VERSION").as_bytes(),
            )
            .header_raw("X-Kosmos-Client-Pid", pid.as_bytes())
            .send_json(params)
        {
            Ok(response) => response,
            Err(error) => {
                // A refused connection means Engine died after the lock read.
                let kind = match &error {
                    ureq::Error::Io(io) if io.kind() == std::io::ErrorKind::ConnectionRefused => {
                        ErrorKind::NotRunning
                    }
                    _ => ErrorKind::Transport,
                };
                return Err(EngineError::local(kind, error.to_string()));
            }
        };
        let status = response.status();
        let parsed: Result<Value, ureq::Error> = response.body_mut().read_json();
        // Engine reports handled failures as non-2xx `{ok:false,error}` — keep
        // its real code and the detail it sent with it.
        if !status.is_success() {
            let detail = parsed
                .ok()
                .and_then(|v| v["error"].as_str().map(str::to_owned))
                .unwrap_or_else(|| "http-status".into());
            return Err(EngineError::engine(&detail));
        }
        let value: Value = parsed.map_err(|e| {
            EngineError::local(ErrorKind::Transport, format!("response not json: {e}"))
        })?;
        if value["ok"] != true {
            let detail = value["error"].as_str().unwrap_or("unknown").to_owned();
            return Err(EngineError::engine(&detail));
        }
        value
            .get("data")
            .cloned()
            .ok_or_else(|| EngineError::local(ErrorKind::Transport, "response missing `data`"))
    }
}

/// Per-OS config dir: `%APPDATA%` (Windows), `~/Library/Application Support`
/// (macOS), `$XDG_CONFIG_HOME` / `~/.config` (Linux).
#[cfg(target_os = "windows")]
pub(crate) fn config_base(get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    get("APPDATA")
}
#[cfg(target_os = "macos")]
pub(crate) fn config_base(get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    get("HOME").map(|v| v.join("Library/Application Support"))
}
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub(crate) fn config_base(get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    get("XDG_CONFIG_HOME").or_else(|| get("HOME").map(|v| v.join(".config")))
}

/// Engine data-dir candidates in priority order: `MUNDUS_DATA_DIR` →
/// `KOSMOS_DATA_DIR` (legacy) → `<config>/Mundus` → `<config>/Kosmos` (legacy).
// MIGRATION(KOS-267): drop the two legacy candidates after 2026-11-01.
fn candidates(get: &dyn Fn(&str) -> Option<PathBuf>) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    for key in [
        crate::brand::DATA_DIR_ENV,
        crate::brand::LEGACY_DATA_DIR_ENV,
    ] {
        if let Some(path) = get(key).filter(|v| !v.as_os_str().is_empty()) {
            dirs.push(path);
        }
    }
    if let Some(base) = config_base(get) {
        dirs.push(base.join(crate::brand::DATA_DIR_NAME));
        dirs.push(base.join(crate::brand::LEGACY_DATA_DIR_NAME));
    }
    dirs
}

/// First candidate holding `engine.lock.json` wins — a new app may still run
/// against a pre-rename Engine that only wrote the legacy dir. With no lock
/// anywhere the primary candidate is returned so the caller reports a stable
/// path (and the missing-lock error stays the same).
pub(super) fn resolve(get: &dyn Fn(&str) -> Option<PathBuf>) -> Result<PathBuf, String> {
    let dirs = candidates(get);
    dirs.iter()
        .find(|dir| dir.join("engine.lock.json").is_file())
        .cloned()
        .or_else(|| dirs.into_iter().next())
        .ok_or_else(|| format!("Не найдена папка данных {}", crate::brand::NAME))
}

fn data_dir() -> Result<PathBuf, String> {
    resolve(&|key| std::env::var_os(key).map(PathBuf::from))
}
