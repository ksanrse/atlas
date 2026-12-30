//! Every spelling of a live folder, over a made-up config dir: the real one is
//! never used here.

use super::*;

struct Home(PathBuf);

impl Drop for Home {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

impl Home {
    fn new() -> Self {
        let root = std::env::temp_dir().join(format!("atlas-guard-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(root.join("config/Mundus/sub")).unwrap();
        std::fs::create_dir_all(root.join("elsewhere")).unwrap();
        Self(real(&root, 0).unwrap())
    }

    fn at(&self, path: &str) -> PathBuf {
        self.0.join(path)
    }

    fn guard(&self, official: bool) -> Guard {
        Guard::new(official, &[self.at("config")])
    }

    fn refused(&self, path: &str) -> bool {
        self.guard(false).admit(self.at(path)).is_err()
    }

    /// The environment of a run whose config dir is the made-up one.
    fn env<'a>(&'a self, pairs: &'a [(&str, &str)]) -> impl Fn(&str) -> Option<PathBuf> + 'a {
        move |key| {
            if let Some((_, path)) = pairs.iter().find(|(name, _)| *name == key) {
                return Some(self.at(path));
            }
            match key {
                "APPDATA" if cfg!(windows) => Some(self.at("config")),
                "XDG_CONFIG_HOME" if cfg!(all(unix, not(target_os = "macos"))) => {
                    Some(self.at("config"))
                }
                "HOME" if cfg!(target_os = "macos") => Some(self.at("home")),
                _ => None,
            }
        }
    }
}

#[test]
fn live_folders_are_refused_however_they_are_written() {
    let home = Home::new();
    for path in [
        "config/Mundus",
        "config/Mundus/",
        "config/Mundus/sub",
        "config/Mundus/not/yet/there",
        // Does not exist at all on this "machine".
        "config/Kosmos",
        "config/Kosmos/deeper",
        "config/./Mundus",
        "config/Mundus Dev/../Mundus",
        "elsewhere/../config/Mundus/sub",
    ] {
        assert!(home.refused(path), "{path}");
    }
    for path in [
        "config",
        "config/Mundus Dev",
        "config/MundusX",
        "config/Atlas",
        "elsewhere",
        "config/Mundus/../elsewhere",
    ] {
        assert!(!home.refused(path), "{path}");
    }
}

#[test]
fn case_does_not_open_a_live_folder() {
    let home = Home::new();
    let ignores_case = cfg!(any(target_os = "macos", windows));
    for path in ["config/mundus", "CONFIG/MUNDUS/sub", "config/kOSMOS/x"] {
        assert_eq!(home.refused(path), ignores_case, "{path}");
    }
}

#[cfg(unix)]
#[test]
fn links_do_not_open_a_live_folder() {
    use std::os::unix::fs::symlink;

    let home = Home::new();
    let link = |target: &str, at: &str| symlink(home.at(target), home.at(at)).unwrap();
    link("config/Mundus", "elsewhere/direct");
    link("config/Mundus/sub", "elsewhere/inside");
    link("elsewhere/direct", "elsewhere/twice");
    link("config/Kosmos", "elsewhere/dangling");
    link("config", "elsewhere/base");
    symlink("../config/Mundus", home.at("elsewhere/relative")).unwrap();
    link("elsewhere/loop", "elsewhere/loop");
    for path in [
        "elsewhere/direct",
        "elsewhere/inside",
        "elsewhere/twice/new",
        "elsewhere/dangling",
        "elsewhere/base/Mundus",
        "elsewhere/relative",
        // `..` goes up from where the link leads, not from where it stands.
        "elsewhere/inside/..",
        "elsewhere/loop",
    ] {
        assert!(home.refused(path), "{path}");
    }
}

#[cfg(unix)]
#[test]
fn a_live_folder_that_is_a_link_is_refused_at_both_ends() {
    let home = Home::new();
    std::os::unix::fs::symlink(home.at("elsewhere"), home.at("config/Kosmos")).unwrap();
    assert!(home.refused("elsewhere"));
    assert!(home.refused("config/Kosmos/x"));
}

#[cfg(unix)]
#[test]
fn a_lock_file_linked_to_the_live_one_is_not_read() {
    let home = Home::new();
    std::fs::write(home.at("config/Mundus/engine.lock.json"), "{}").unwrap();
    std::os::unix::fs::symlink(
        home.at("config/Mundus/engine.lock.json"),
        home.at("elsewhere/engine.lock.json"),
    )
    .unwrap();
    let dir = home.guard(false).admit(home.at("elsewhere")).unwrap();
    assert!(dir.read_lock().is_err());
}

#[test]
fn a_named_live_folder_stops_the_search() {
    let home = Home::new();
    for key in [brand::DATA_DIR_ENV, brand::LEGACY_DATA_DIR_ENV] {
        let pairs = [(key, "config/Mundus")];
        let refused = home.guard(false).engine_dir(&home.env(&pairs)).unwrap_err();
        assert_eq!(refused, Refused(home.at("config/Mundus")));
    }
    // A good first folder does not excuse a live second one.
    let pairs = [
        (brand::DATA_DIR_ENV, "elsewhere"),
        (brand::LEGACY_DATA_DIR_ENV, "config/Kosmos"),
    ];
    assert!(home.guard(false).engine_dir(&home.env(&pairs)).is_err());
}

#[test]
fn only_an_official_build_looks_in_the_live_folders() {
    let home = Home::new();
    let env = home.env(&[]);
    let base = config_base(&env).unwrap();
    for name in ["Mundus", "Kosmos"] {
        std::fs::create_dir_all(base.join(name)).unwrap();
        std::fs::write(base.join(name).join(LOCK_FILE), "{}").unwrap();
    }
    let guard = |official| Guard::new(official, std::slice::from_ref(&base));
    let chosen = |official| guard(official).engine_dir(&env).unwrap().unwrap();
    assert_eq!(chosen(false).path(), base.join("Mundus Dev"));
    assert_eq!(chosen(true).path(), base.join("Mundus"));
}

#[test]
fn the_apps_own_files_stay_out_of_live_folders() {
    let home = Home::new();
    let pairs = [(brand::DATA_DIR_ENV, "config/Mundus")];
    assert_eq!(home.guard(false).app_folder(&home.env(&pairs)), None);
    let env = home.env(&[]);
    let folder = home.guard(false).app_folder(&env).unwrap();
    assert_eq!(folder, config_base(&env).unwrap().join("Atlas Dev"));
}

/// The system's record of the user is not moved by the environment.
#[test]
fn the_real_config_dir_is_known_without_the_environment() {
    assert!(!system::config_dirs(&|_| None).is_empty());
}

#[test]
fn not_knowing_the_live_folders_admits_nothing() {
    let home = Home::new();
    assert!(Guard::new(false, &[]).admit(home.at("elsewhere")).is_err());
    assert!(Guard::new(true, &[]).admit(home.at("elsewhere")).is_ok());
}
