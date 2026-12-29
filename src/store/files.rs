//! Pictures of notes as files in the Engine: the bytes go to `/v1/files`, and
//! what is known about them is a `core.image` object. A note holds only the
//! address, so its weight does not grow with its pictures.

use std::io::{Cursor, Read};

use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use super::{now_iso, ops, transport, Engine, EngineError, ErrorKind};

/// The most one file in the Engine may weigh.
pub(crate) const MAX_PICTURE_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug)]
pub(crate) enum PictureError {
    /// This Engine has no `/v1/files`.
    OldEngine,
    TooLarge,
    Engine(EngineError),
}

impl From<EngineError> for PictureError {
    fn from(error: EngineError) -> Self {
        Self::Engine(error)
    }
}

/// The address of these bytes: their SHA-256 in hex.
pub(crate) fn address(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// The media type and the size in pixels, as far as the bytes tell them.
pub(crate) fn describe(bytes: &[u8]) -> (Option<&'static str>, Option<(u32, u32)>) {
    let mime = image::guess_format(bytes)
        .ok()
        .map(|format| format.to_mime_type());
    let size = image::ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()
        .and_then(|reader| reader.into_dimensions().ok());
    (mime, size)
}

impl Engine {
    /// Stores the file and its `core.image`, and answers its address. The
    /// address is given only once both are in the Engine.
    pub(crate) fn store_picture(
        &self,
        bytes: &[u8],
        name: &str,
        mime: &str,
    ) -> Result<String, PictureError> {
        if bytes.len() > MAX_PICTURE_BYTES {
            return Err(PictureError::TooLarge);
        }
        let sha256 = self.put_file(bytes)?;
        self.ensure_image(&sha256, bytes, name, mime)?;
        Ok(sha256)
    }

    fn put_file(&self, bytes: &[u8]) -> Result<String, PictureError> {
        let answer = match self.put_bytes(bytes) {
            Ok(answer) => answer,
            Err(ureq::Error::Status(404 | 405, _)) => return Err(PictureError::OldEngine),
            Err(ureq::Error::Status(413, _)) => return Err(PictureError::TooLarge),
            Err(ureq::Error::Status(status, _)) => {
                return Err(transport_failure(format!("PUT /v1/files: {status}")).into())
            }
            // An Engine without the address may hang up while a large body is
            // still on its way; an empty one gets its answer through.
            Err(error) => {
                return Err(match self.put_bytes(&[]) {
                    Err(ureq::Error::Status(404 | 405, _)) => PictureError::OldEngine,
                    _ => transport_failure(error.to_string()).into(),
                })
            }
        };
        let answer: Value = answer
            .into_json()
            .map_err(|error| transport_failure(format!("PUT /v1/files: {error}")))?;
        match answer["data"]["sha256"].as_str() {
            Some(sha256) if answer["ok"] == true && sha256 == address(bytes) => Ok(sha256.into()),
            _ => Err(transport_failure("PUT /v1/files: unexpected answer".into()).into()),
        }
    }

    #[expect(
        clippy::result_large_err,
        reason = "ureq's own error, looked into where it is made"
    )]
    fn put_bytes(&self, bytes: &[u8]) -> Result<ureq::Response, ureq::Error> {
        let lock = self
            .lock()
            .map_err(|error| ureq::Error::from(std::io::Error::other(error.detail)))?;
        let request = self
            .lists
            .put(&format!("http://127.0.0.1:{}/v1/files", lock.http_port));
        transport::authorized(request, &lock)
            .set("Content-Type", "application/octet-stream")
            .send_bytes(bytes)
    }

    /// The file's bytes; `None` while the Engine does not have them, which is
    /// so for a picture still on its way from another device.
    pub(crate) fn file(&self, sha256: &str) -> Result<Option<Vec<u8>>, EngineError> {
        let lock = self.lock()?;
        let request = self.lists.get(&format!(
            "http://127.0.0.1:{}/v1/files/{sha256}",
            lock.http_port
        ));
        let response = match transport::authorized(request, &lock).call() {
            Ok(response) => response,
            Err(ureq::Error::Status(404, _)) => return Ok(None),
            Err(error) => return Err(transport_failure(error.to_string())),
        };
        let mut bytes = Vec::new();
        response
            .into_reader()
            .take(MAX_PICTURE_BYTES as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|error| transport_failure(error.to_string()))?;
        if bytes.len() > MAX_PICTURE_BYTES || address(&bytes) != sha256 {
            return Err(transport_failure("GET /v1/files: wrong bytes".into()));
        }
        Ok(Some(bytes))
    }

    /// Writes the `core.image` of a file once: the same picture pasted again
    /// keeps what was said about it.
    fn ensure_image(
        &self,
        sha256: &str,
        bytes: &[u8],
        name: &str,
        mime: &str,
    ) -> Result<(), EngineError> {
        let id = format!("image:{sha256}");
        let snapshot = self.rpc(ops::OBJECTS_SNAPSHOT, json!({ "id": id }))?;
        if !self.rpc(ops::OBJECTS_GET, json!({ "id": id }))?.is_null() {
            return Ok(());
        }
        let (read_mime, size) = describe(bytes);
        let now = now_iso();
        let object = json!({
            "id": id,
            "typeId": "core.image",
            "typeVersion": "0.1.0",
            "title": name,
            "createdAt": now,
            "updatedAt": now,
            "deletedAt": null,
            "contentJson": {},
            "propsJson": {
                "fileName": name,
                "mimeType": read_mime.unwrap_or(mime),
                "sizeBytes": bytes.len(),
                "width": size.map(|size| size.0),
                "height": size.map(|size| size.1),
                "resolution": null,
                "altText": "",
                "extensions": { "sha256": sha256 },
            },
        });
        match self.upsert_with_snapshot(object, Some(snapshot)) {
            // Written by someone else in between: it is there, which is all.
            Err(error) if error.kind == ErrorKind::Conflict => Ok(()),
            written => written,
        }
    }
}

fn transport_failure(detail: String) -> EngineError {
    EngineError::local(ErrorKind::Transport, detail)
}
