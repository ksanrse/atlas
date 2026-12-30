use super::data_dir::Guard;
use super::Engine;
use std::path::PathBuf;

/// Env-var lookup over a fixed map — tests never touch the real process env.
fn fake_env(pairs: Vec<(&'static str, PathBuf)>) -> impl Fn(&str) -> Option<PathBuf> {
    move |key| {
        pairs
            .iter()
            .find(|(k, _)| *k == key)
            .map(|(_, v)| v.clone())
    }
}

/// The candidate order of an official build, the one that knows every folder.
fn resolve(get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    let dir = Guard::new(true, &[]).engine_dir(get).unwrap();
    dir.map(|dir| dir.path().to_path_buf())
}

fn tmpdir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("atlas-kos266-{tag}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn write_lock(dir: &std::path::Path) {
    std::fs::create_dir_all(dir).unwrap();
    std::fs::write(dir.join("engine.lock.json"), "{}").unwrap();
}

/// Env var(s) that feed `config_base` on this OS, bound to `root`.
#[cfg(target_os = "windows")]
fn config_env(root: &std::path::Path) -> Vec<(&'static str, PathBuf)> {
    vec![("APPDATA", root.to_path_buf())]
}
#[cfg(target_os = "macos")]
fn config_env(root: &std::path::Path) -> Vec<(&'static str, PathBuf)> {
    vec![("HOME", root.to_path_buf())]
}
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn config_env(root: &std::path::Path) -> Vec<(&'static str, PathBuf)> {
    vec![("XDG_CONFIG_HOME", root.to_path_buf())]
}

/// What `config_base` should return for `config_env(root)` on this OS.
fn expected_config_base(root: &std::path::Path) -> PathBuf {
    #[cfg(target_os = "macos")]
    {
        root.join("Library/Application Support")
    }
    #[cfg(not(target_os = "macos"))]
    {
        root.to_path_buf()
    }
}

#[test]
fn env_override_wins() {
    let dir = tmpdir("env");
    write_lock(&dir);
    let env = fake_env(vec![(crate::brand::DATA_DIR_ENV, dir.clone())]);
    assert_eq!(resolve(&env).unwrap(), dir);
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn legacy_env_used_when_primary_has_no_lock() {
    let root = tmpdir("legacy-env");
    let primary = root.join("new");
    let legacy = root.join("old");
    std::fs::create_dir_all(&primary).unwrap();
    write_lock(&legacy);
    let env = fake_env(vec![
        (crate::brand::DATA_DIR_ENV, primary),
        (crate::brand::LEGACY_DATA_DIR_ENV, legacy.clone()),
    ]);
    assert_eq!(resolve(&env).unwrap(), legacy);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn config_dir_and_legacy_fallback() {
    let root = tmpdir("config");
    let base = expected_config_base(&root);
    let legacy = base.join(crate::brand::LEGACY_DATA_DIR_NAME);
    write_lock(&legacy);
    let env = fake_env(config_env(&root));
    assert_eq!(resolve(&env).unwrap(), legacy);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn mundus_dir_beats_legacy_dir() {
    let root = tmpdir("both");
    let base = expected_config_base(&root);
    let mundus = base.join(crate::brand::DATA_DIR_NAME);
    write_lock(&mundus);
    write_lock(&base.join(crate::brand::LEGACY_DATA_DIR_NAME));
    let env = fake_env(config_env(&root));
    assert_eq!(resolve(&env).unwrap(), mundus);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn no_lock_anywhere_returns_primary_candidate() {
    let root = tmpdir("nolock");
    let primary = expected_config_base(&root).join(crate::brand::DATA_DIR_NAME);
    let env = fake_env(config_env(&root));
    assert_eq!(resolve(&env).unwrap(), primary);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn empty_env_var_is_ignored() {
    let root = tmpdir("empty");
    let base = expected_config_base(&root);
    let mundus = base.join(crate::brand::DATA_DIR_NAME);
    write_lock(&mundus);
    let mut pairs = vec![(crate::brand::DATA_DIR_ENV, PathBuf::from(""))];
    pairs.extend(config_env(&root));
    let env = fake_env(pairs);
    assert_eq!(resolve(&env).unwrap(), mundus);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn no_candidates_gives_no_folder() {
    let env = fake_env(vec![]);
    assert_eq!(resolve(&env), None);
}

/// The live event stream needs `ws_port`; an Engine too old to publish one still
/// answers requests, so a missing port is not an incompatible lock.
#[test]
fn lock_reads_the_event_port_and_tolerates_its_absence() {
    let dir = tmpdir("lock");
    let mut client = Engine::default();
    client.data_dir = Some(crate::store::data_dir::admitted(dir.clone()));
    let write = |lock: serde_json::Value| {
        std::fs::write(dir.join("engine.lock.json"), lock.to_string()).unwrap();
    };
    let base = |ws_port: serde_json::Value| {
        serde_json::json!({"format_version":1,"official_build":false,"api_version":{"major":1},"http_port":52921,
            "ws_port":ws_port,"auth_token":"a".repeat(64)})
    };

    write(base(serde_json::json!(52920)));
    let lock = client.lock().unwrap();
    assert_eq!(lock.http_port, 52921);
    assert_eq!(lock.ws_port, Some(52920));
    assert_eq!(lock.auth_token, "a".repeat(64));

    let mut old = base(serde_json::Value::Null);
    old.as_object_mut().unwrap().remove("ws_port");
    write(old);
    assert_eq!(client.lock().unwrap().ws_port, None);

    // A port of 0 is a broken lock, not a reason to dial.
    write(base(serde_json::json!(0)));
    assert_eq!(
        client.lock().unwrap_err().kind,
        crate::store::ErrorKind::NotCompatible
    );
    std::fs::remove_dir_all(dir).unwrap();
}

/// A path cannot tell a copied lock file, so an unofficial build takes only an
/// Engine that calls itself unofficial; the official one asks nothing, or it
/// would stop working with a Mundus from before the field.
#[test]
fn only_an_unofficial_engine_answers_an_unofficial_build() {
    let dir = tmpdir("kind");
    let lock = serde_json::json!({"format_version":1,"api_version":{"major":1},
        "http_port":52921,"auth_token":"a".repeat(64)});
    let read = |official: bool, kind: Option<bool>| {
        let mut lock = lock.clone();
        if let Some(kind) = kind {
            lock["official_build"] = kind.into();
        }
        std::fs::write(dir.join("engine.lock.json"), lock.to_string()).unwrap();
        let mut client = Engine::default();
        let guard = Guard::new(official, &[dir.join("config")]);
        client.data_dir = Some(guard.admit(dir.clone()).unwrap());
        client.lock().map(drop).map_err(|error| error.kind)
    };
    let refused = Err(crate::store::ErrorKind::LiveData);
    assert_eq!(read(false, Some(false)), Ok(()));
    assert_eq!(read(false, Some(true)), refused);
    assert_eq!(read(false, None), refused);
    for kind in [Some(false), Some(true), None] {
        assert_eq!(read(true, kind), Ok(()), "{kind:?}");
    }
    std::fs::remove_dir_all(dir).unwrap();
}
