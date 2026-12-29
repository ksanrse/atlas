//! The version of a stored object: what a write names to say which text it was
//! made over. The journal and the notes share this one rule.

use super::{ops, Engine, EngineError};
use serde_json::{json, Value};
use std::hash::{DefaultHasher, Hash, Hasher};

/// The whole object, not `updatedAt` alone: a writer may leave the stamp as is.
pub(super) fn fingerprint(object: &Value) -> String {
    let mut hasher = DefaultHasher::new();
    object.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

impl Engine {
    /// The stored object under `id` and the snapshot a write has to expect. The
    /// snapshot is taken before the read: a write that lands in between changes
    /// the fingerprint, a later one fails the Engine's own check.
    pub(super) fn read_for_write(&self, id: &str) -> Result<(Value, Value), EngineError> {
        let expected = self.snapshot(id)?;
        let object = self.rpc(ops::OBJECTS_GET, json!({"id": id}))?;
        Ok((object, expected))
    }
}
