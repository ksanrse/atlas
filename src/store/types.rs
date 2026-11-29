//! The Mundus types Atlas writes.
//!
//! Atlas used to declare types of its own with `types.register`
//! (`com.mundus.atlas.task|project|journal`). It no longer does: a task, a
//! project and a note are the kernel's own `core.*` types, so another
//! application reads them without Atlas, and Atlas reads theirs. A journal
//! entry is a note with `kind = "journal"`; its voice clip rides in `voice`.
//!
//! The old ids stay here for two reasons: objects written before the move are
//! still read under them, and `migrate` rewrites them in place — a project and
//! a journal entry once, a task never (see `mapping::version_for`: the Engine
//! answers two different snapshots for it, so the move is refused as stale).
//! The kernel's schemas are closed (`additionalProperties: false`), so a write
//! must carry exactly the props the version declares — which is why the
//! versions below are pinned by a test rather than discovered at run time.

/// Version of `core.note` that knows `kind` and `voice`.
pub const NOTE_VERSION: &str = "0.2.0";
pub const TASK_TYPE: &str = "core.task";
pub const TASK_VERSION: &str = "0.2.0";
pub const PROJECT_TYPE: &str = "core.project";
pub const PROJECT_VERSION: &str = "0.1.0";
pub const NOTE_TYPE: &str = "core.note";

/// What Atlas wrote before the move: read, then rewritten by `migrate` — all
/// but the task, which the Engine refuses to move in place (see `mapping`).
pub const LEGACY_TASK_TYPE: &str = "com.mundus.atlas.task";
/// The version a legacy task keeps until the Engine can move it.
pub const LEGACY_TASK_VERSION: &str = "0.1.0";
pub const LEGACY_PROJECT_TYPE: &str = "com.mundus.atlas.project";
pub const LEGACY_JOURNAL_TYPE: &str = "com.mundus.atlas.journal";

#[cfg(test)]
mod tests {
    use super::*;

    /// The kernel owns these ids and their schemas; a mismatch fails every
    /// write with `unknown_type_or_version`, far from the line that caused it.
    #[test]
    fn writes_the_canonical_ids_and_versions() {
        assert_eq!(
            [TASK_TYPE, PROJECT_TYPE, NOTE_TYPE],
            ["core.task", "core.project", "core.note"]
        );
        assert_eq!(
            [TASK_VERSION, PROJECT_VERSION, NOTE_VERSION],
            ["0.2.0", "0.1.0", "0.2.0"]
        );
    }

    /// Nothing Atlas writes is its own namespace any more; the three ids below
    /// are read-only leftovers of the older releases.
    #[test]
    fn the_legacy_ids_are_alone() {
        for id in [LEGACY_TASK_TYPE, LEGACY_PROJECT_TYPE, LEGACY_JOURNAL_TYPE] {
            assert!(id.starts_with("com.mundus.atlas."), "{id}");
        }
        for id in [TASK_TYPE, PROJECT_TYPE, NOTE_TYPE] {
            assert!(!id.starts_with("com.mundus.atlas."), "{id}");
        }
    }
}
