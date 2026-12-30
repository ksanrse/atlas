//! The one door to a folder of data. A build that is not official has no way to
//! the person's live data: the folders of the installed Mundus and everything
//! inside them are refused, however they are spelled. The Engine's lock file,
//! and so its requests, events and files, is read only through [`DataDir`].

mod identity;
mod system;

use std::ffi::OsString;
use std::path::{Component, Path, PathBuf};

use crate::brand;

const LOCK_FILE: &str = "engine.lock.json";
/// Links followed before a path is taken for a loop.
const LINK_DEPTH: u8 = 40;

/// Which folders this build may use.
#[derive(Clone, Debug)]
pub(crate) struct Guard {
    /// The live data folders; empty in an official build.
    live: Vec<PathBuf>,
    official: bool,
}

/// A folder the [`Guard`] admitted.
#[derive(Clone, Debug)]
pub(crate) struct DataDir {
    path: PathBuf,
    guard: Guard,
}

/// A folder this build must not touch.
#[derive(Debug, PartialEq, Eq)]
pub(crate) struct Refused(pub(crate) PathBuf);

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "live data is closed to this build: {}", self.0.display())
    }
}

impl Guard {
    /// The guard of this very build on this very machine.
    pub(crate) fn this_build() -> Self {
        Self::new(brand::OFFICIAL, &system::config_dirs(&env))
    }

    /// `config_dirs` are every place the person's config dir may be.
    pub(crate) fn new(official: bool, config_dirs: &[PathBuf]) -> Self {
        let live = if official {
            Vec::new()
        } else {
            config_dirs
                .iter()
                .flat_map(|base| {
                    [brand::DATA_DIR_NAME, brand::LEGACY_DATA_DIR_NAME].map(|name| base.join(name))
                })
                .collect()
        };
        Self { live, official }
    }

    pub(crate) fn admit(&self, path: PathBuf) -> Result<DataDir, Refused> {
        if self.is_live(&path) {
            return Err(Refused(path));
        }
        Ok(DataDir {
            path,
            guard: self.clone(),
        })
    }

    /// Whether `path` is a live folder or inside one. A path that cannot be
    /// followed to its end counts as live.
    fn is_live(&self, path: &Path) -> bool {
        if self.official {
            return false;
        }
        // Not knowing where the live folders are is no permission.
        if self.live.is_empty() {
            return true;
        }
        let Some(path) = real(path, 0) else {
            return true;
        };
        self.live.iter().any(|live| {
            real(live, 0).is_none_or(|live| {
                identity::starts_with(&path, &live) || identity::is_inside(&path, &live)
            })
        })
    }

    /// The data dir the Engine is looked for in. A folder named by the
    /// environment that this build must not touch is an error, not a reason to
    /// try the next one. Otherwise the first candidate holding a lock file, and
    /// the first candidate when none does, so the caller reports a stable path.
    // MIGRATION(KOS-267): drop the two legacy candidates after 2026-11-01.
    pub(crate) fn engine_dir(
        &self,
        get: &dyn Fn(&str) -> Option<PathBuf>,
    ) -> Result<Option<DataDir>, Refused> {
        let mut dirs = Vec::new();
        for key in [brand::DATA_DIR_ENV, brand::LEGACY_DATA_DIR_ENV] {
            if let Some(path) = get(key).filter(|v| !v.as_os_str().is_empty()) {
                dirs.push(self.admit(path)?);
            }
        }
        if let Some(base) = config_base(get) {
            let names: &[&str] = if self.official {
                &[brand::DATA_DIR_NAME, brand::LEGACY_DATA_DIR_NAME]
            } else {
                &[brand::DEV_DATA_DIR_NAME]
            };
            for name in names {
                dirs.push(self.admit(base.join(name))?);
            }
        }
        let found = dirs
            .iter()
            .position(|dir| dir.path.join(LOCK_FILE).is_file());
        Ok(dirs.into_iter().nth(found.unwrap_or(0)))
    }

    /// The app's own folder under the data dir the run was given, otherwise
    /// under the config dir. `None` where this build must not write.
    pub(crate) fn app_folder(&self, get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
        let given = get(brand::DATA_DIR_ENV).filter(|path| !path.as_os_str().is_empty());
        let base = match given {
            Some(path) => self.admit(path).ok()?.path,
            None => config_base(get)?,
        };
        Some(self.admit(base.join(brand::FOLDER)).ok()?.path)
    }
}

impl DataDir {
    pub(crate) fn path(&self) -> &Path {
        &self.path
    }

    /// The lock file's bytes. Checked again here: the file may be a link, and
    /// a folder may have been swapped since it was admitted.
    pub(crate) fn read_lock(&self) -> Result<std::io::Result<Vec<u8>>, Refused> {
        let file = self.path.join(LOCK_FILE);
        if self.guard.is_live(&file) {
            return Err(Refused(file));
        }
        Ok(std::fs::read(file))
    }

    /// Whether this build may talk to the Engine whose lock file says
    /// `official_build`. A path cannot tell a copied or hard-linked lock file,
    /// so the Engine has to call itself unofficial: one that says nothing is
    /// an installed one from before the field.
    pub(crate) fn accept_engine(&self, official_build: Option<bool>) -> Result<(), Refused> {
        if self.guard.official || official_build == Some(false) {
            Ok(())
        } else {
            Err(Refused(self.path.join(LOCK_FILE)))
        }
    }
}

fn env(key: &str) -> Option<OsString> {
    std::env::var_os(key)
}

/// Per-OS config dir: `%APPDATA%` (Windows), `~/Library/Application Support`
/// (macOS), `$XDG_CONFIG_HOME` / `~/.config` (Linux).
pub(crate) fn config_base(get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    if cfg!(target_os = "windows") {
        get("APPDATA")
    } else if cfg!(target_os = "macos") {
        get("HOME").map(|v| v.join("Library/Application Support"))
    } else {
        get("XDG_CONFIG_HOME").or_else(|| get("HOME").map(|v| v.join(".config")))
    }
}

/// `path` with every link and `..` followed, the way the system would open it.
/// The part that does not exist yet is kept as written.
fn real(path: &Path, depth: u8) -> Option<PathBuf> {
    if depth > LINK_DEPTH {
        return None;
    }
    let mut out = PathBuf::new();
    for part in std::path::absolute(path).ok()?.components() {
        match part {
            Component::Prefix(_) | Component::RootDir => out.push(part),
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            Component::Normal(name) => {
                let next = out.join(name);
                match std::fs::symlink_metadata(&next) {
                    Ok(meta) if meta.file_type().is_symlink() => {
                        let target = std::fs::read_link(&next).ok()?;
                        out = real(&out.join(target), depth + 1)?;
                    }
                    Ok(_) => out = next,
                    Err(error) if error.kind() == std::io::ErrorKind::NotFound => out = next,
                    Err(_) => return None,
                }
            }
        }
    }
    Some(out)
}

/// A test's own folder, through the same door as any other.
#[cfg(test)]
pub(crate) fn admitted(path: impl Into<PathBuf>) -> DataDir {
    Guard::this_build().admit(path.into()).unwrap()
}

#[cfg(test)]
#[path = "data_dir_tests.rs"]
mod tests;
