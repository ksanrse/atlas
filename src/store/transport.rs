use super::data_dir::{DataDir, Guard, Refused};
use super::{EngineError, ErrorKind};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{path::PathBuf, sync::atomic::AtomicBool, time::Duration};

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
    /// Which kind of build the Engine is; absent before Mundus wrote it.
    #[serde(default)]
    official_build: Option<bool>,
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
    pub(crate) data_dir: Option<DataDir>,
    agent: ureq::Agent,
    /// For answers that grow with the library: the limit is on the silence
    /// between two pieces, not on the whole answer. A big list that is still
    /// arriving is not a dead Engine.
    pub(super) lists: ureq::Agent,
    /// Whether this client has looked at the older `core.note` props bag yet.
    /// Per client, not per process: two clients in one process (tests) must not
    /// share the flag, or the second client's migration pass skips notes
    /// silently and its test sees the old shape.
    pub(super) notes_seen: AtomicBool,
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
            notes_seen: AtomicBool::new(false),
            agent: ureq::AgentBuilder::new()
                .timeout(timeout)
                .redirects(0)
                .build(),
            lists: ureq::AgentBuilder::new()
                .timeout_connect(timeout)
                .timeout_read(timeout)
                .timeout_write(timeout)
                .redirects(0)
                .build(),
        }
    }

    /// The data dir this client reads discovery from.
    fn directory(&self) -> Result<DataDir, EngineError> {
        self.data_dir.clone().map_or_else(data_dir, Ok)
    }

    /// Re-read discovery: the Engine may have restarted on new ports with a
    /// new token. The one place a lock file is parsed, for both doors (HTTP
    /// requests and the live event socket).
    pub(super) fn lock(&self) -> Result<Lock, EngineError> {
        let directory = self.directory()?;
        let bytes = directory.read_lock().map_err(refused)?.map_err(|e| {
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
        directory
            .accept_engine(lock.official_build)
            .map_err(refused)?;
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

    /// Sends one operation and returns the answer unread.
    pub(super) fn post(
        &self,
        agent: &ureq::Agent,
        operation: &str,
        mut params: Value,
    ) -> Result<ureq::Response, EngineError> {
        let lock = self.lock()?;
        if !params.is_object() {
            return Err(EngineError::local(
                ErrorKind::InvalidRequest,
                "local: params not an object",
            ));
        }
        params["operation"] = json!(operation);
        params["_req_id"] = json!(uuid::Uuid::new_v4().to_string());
        let request = agent.post(&format!("http://127.0.0.1:{}/v1/rpc", lock.http_port));
        match authorized(request, &lock).send_json(params) {
            Ok(response) => Ok(response),
            // Engine reports handled failures as non-2xx `{ok:false,error}` —
            // ureq surfaces that body as Err(Status); keep its real code.
            Err(ureq::Error::Status(_, response)) => {
                let detail = response
                    .into_json::<Value>()
                    .ok()
                    .and_then(|v| v["error"].as_str().map(str::to_owned))
                    .unwrap_or_else(|| "http-status".into());
                Err(EngineError::engine(&detail))
            }
            Err(error) => {
                // A refused connection means Engine died after the lock read.
                let kind = match &error {
                    ureq::Error::Transport(t) if t.kind() == ureq::ErrorKind::ConnectionFailed => {
                        ErrorKind::NotRunning
                    }
                    _ => ErrorKind::Transport,
                };
                Err(EngineError::local(kind, error.to_string()))
            }
        }
    }

    pub fn rpc(&self, operation: &str, params: Value) -> Result<Value, EngineError> {
        let response = self.post(&self.agent, operation, params)?;
        let mut value: Value = response.into_json().map_err(|e| {
            EngineError::local(ErrorKind::Transport, format!("response not json: {e}"))
        })?;
        if value["ok"] != true {
            let detail = value["error"].as_str().unwrap_or("unknown").to_owned();
            return Err(EngineError::engine(&detail));
        }
        value
            .get_mut("data")
            .map(Value::take)
            .ok_or_else(|| EngineError::local(ErrorKind::Transport, "response missing `data`"))
    }
}

/// The headers every request to the Engine carries, whichever door it takes.
pub(super) fn authorized(request: ureq::Request, lock: &Lock) -> ureq::Request {
    request
        .set("Authorization", &format!("Bearer {}", lock.auth_token))
        .set("X-Kosmos-Api-Version", "1.0.0")
        .set("X-Kosmos-Client-Class", "atlas-gpui")
        .set("X-Kosmos-Client-Version", env!("CARGO_PKG_VERSION"))
        .set("X-Kosmos-Client-Pid", &std::process::id().to_string())
}

/// The data dir this run discovers its Engine in.
fn data_dir() -> Result<DataDir, EngineError> {
    Guard::this_build()
        .engine_dir(&|key| std::env::var_os(key).map(PathBuf::from))
        .map_err(refused)?
        .ok_or_else(|| {
            EngineError::local(
                ErrorKind::NotRunning,
                format!("Не найдена папка данных {}", crate::brand::NAME),
            )
        })
}

fn refused(refused: Refused) -> EngineError {
    EngineError::local(ErrorKind::LiveData, refused.to_string())
}
