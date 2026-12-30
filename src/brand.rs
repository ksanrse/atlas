//! Product brand constants — the single source for the Mundus name and the
//! legacy Kosmos identifiers kept for the 0.10.0 migration window.

/// User-visible product name (UI text, error messages).
pub const NAME: &str = "Mundus";
/// Env var overriding the Engine data dir.
pub const DATA_DIR_ENV: &str = "MUNDUS_DATA_DIR";
/// The installed Mundus's data dir name under the per-OS config dir.
pub const DATA_DIR_NAME: &str = "Mundus";
/// The data dir of a build that is not official (`src/store/data_dir.rs`).
pub const DEV_DATA_DIR_NAME: &str = "Mundus Dev";
/// The app's own folder under the per-OS config dir: the reports' state and
/// marker (`src/nsh_bridge/report_crash.rs`) and the rolling log
/// (`src/logging.rs`) live in it, not in the Engine's data dir.
pub const FOLDER: &str = if OFFICIAL { "Atlas" } else { "Atlas Dev" };

/// Only `.github/workflows/release.yml` sets `ATLAS_OFFICIAL_BUILD=1`, at
/// compile time. Every other build is closed to the person's live data.
pub const OFFICIAL: bool = match option_env!("ATLAS_OFFICIAL_BUILD") {
    Some(value) => matches!(value.as_bytes(), b"1"),
    None => false,
};
/// Stays in the binary, so a release is checked without running it
/// (`scripts/release.py verify`).
#[used]
pub static BUILD_MARK: &str = if OFFICIAL {
    "atlas-build-kind=official;"
} else {
    "atlas-build-kind=unofficial;"
};

// MIGRATION(KOS-267): remove the legacy pair after 2026-11-01.
/// Pre-rename env var still honoured while old Engines are in the field.
pub const LEGACY_DATA_DIR_ENV: &str = "KOSMOS_DATA_DIR";
/// Pre-rename data dir name under the per-OS config dir.
pub const LEGACY_DATA_DIR_NAME: &str = "Kosmos";
