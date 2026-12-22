//! The app's rolling log file: nsh's logger, writing `app.log` — and the
//! `app.1.log` … `app.3.log` it rolls into past 5 MiB — in the app's own folder.
//!
//! nsh hands this logger to the desktop release runners; a host that embeds the
//! engine itself, as Atlas does, has to install it, or nothing writes a file and
//! `process.logFile` stays null. The screens read that path: a report attaches
//! the log window it names (`nsh_bridge/report_logs.rs`), and a crash at start is
//! read from the end of the file (`nsh_bridge/report_crash.rs`).
//!
//! The folder is the app's own (`<config>/Atlas`), beside `report.json` and
//! `crash.json`, and not the Engine's data dir: a crash report matters most when
//! the Engine is the thing that broke.

use std::path::PathBuf;

use nsh_engine::logging::{self, LogOptions};

/// The folder of the log files, inside the app's own.
const FOLDER: &str = "logs";

/// Makes nsh's logger the process's logger, writing the rolling file in the
/// app's own folder. Called once, before the window opens, so the first lines of
/// a run are in the file.
pub(crate) fn install() {
    install_in(directory(&|key| std::env::var_os(key).map(PathBuf::from)));
}

/// [`install`] with the folder named: `None` — a machine that names no config dir
/// — keeps no file, and `process.logFile` stays null, as it was before.
///
/// The options are set field by field: [`LogOptions`] is `non_exhaustive`, so a
/// host cannot build one in a literal of its own.
fn install_in(directory: Option<PathBuf>) -> bool {
    let mut options = LogOptions::default();
    options.directory = directory;
    logging::install(options)
}

/// The folder of the log files: `logs` in the app's own folder, `None` without a
/// config dir to keep it under.
pub(crate) fn directory(get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    let base = crate::store::config_base(get)?;
    Some(base.join(crate::brand::FOLDER).join(FOLDER))
}

#[cfg(test)]
#[path = "logging_tests.rs"]
mod tests;
