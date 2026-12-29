//! The answers of earlier visits: a page's name under its address, an icon
//! under its site. A file per answer, named by a digest: the address itself,
//! which may carry a key, is never written.
//!
//! Best effort throughout: a cache that cannot be read or written only costs a
//! request.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const DAY: u64 = 24 * 60 * 60;
const PAGE_LIFE: u64 = 7 * DAY;
const ICON_LIFE: u64 = 30 * DAY;
/// A failure is asked about again soon: the network comes back.
const FAILURE_LIFE: u64 = 10 * 60;

const MAX_BYTES: u64 = 16 * 1024 * 1024;
const MAX_FILES: usize = 4000;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(super) struct Entry {
    /// The site of the answer: where a page's icon is looked for.
    pub site: String,
    pub value: Option<String>,
    /// Seconds since 1970 after which the site is asked again.
    until: u64,
}

impl Entry {
    pub(super) fn fresh(&self) -> bool {
        let now = now();
        // A clock set back must not keep an answer for years.
        now < self.until && self.until <= now + ICON_LIFE
    }
}

pub(super) struct Cache {
    store: Store,
}

enum Store {
    Disk(PathBuf),
    /// A run without a folder of its own remembers until it ends.
    Memory(Mutex<HashMap<String, Entry>>),
}

impl Cache {
    pub(super) fn new(folder: Option<PathBuf>) -> Self {
        Self {
            store: folder.map_or_else(|| Store::Memory(Mutex::default()), Store::Disk),
        }
    }

    pub(super) fn page(&self, address: &str) -> Option<Entry> {
        self.read(&name("page", address))
    }

    pub(super) fn icon(&self, site: &str) -> Option<Entry> {
        self.read(&name("icon", site))
    }

    pub(super) fn keep_page(&self, address: &str, site: &str, title: Option<String>) {
        self.write(&name("page", address), site, title, PAGE_LIFE);
    }

    pub(super) fn keep_icon(&self, site: &str, icon: &str) {
        let icon = Some(icon.to_owned());
        self.write(&name("icon", site), site, icon, ICON_LIFE);
    }

    /// Remembers a failure for a short while. What an earlier visit found
    /// outlives it, and is returned: an old name is better than none.
    pub(super) fn fail_page(&self, address: &str, site: &str) -> Option<String> {
        self.fail(&name("page", address), site)
    }

    pub(super) fn fail_icon(&self, site: &str) -> Option<String> {
        self.fail(&name("icon", site), site)
    }

    fn fail(&self, name: &str, site: &str) -> Option<String> {
        let value = self.read(name).and_then(|entry| entry.value);
        self.write(name, site, value.clone(), FAILURE_LIFE);
        value
    }

    fn read(&self, name: &str) -> Option<Entry> {
        match &self.store {
            Store::Disk(folder) => serde_json::from_slice(&fs::read(folder.join(name)).ok()?).ok(),
            Store::Memory(entries) => super::lock(entries).get(name).cloned(),
        }
    }

    fn write(&self, name: &str, site: &str, value: Option<String>, life: u64) {
        let entry = Entry {
            site: site.to_owned(),
            value,
            until: now() + life,
        };
        match &self.store {
            Store::Disk(folder) => {
                let _ = save(folder, name, &entry);
                prune(folder, MAX_BYTES, MAX_FILES);
            }
            Store::Memory(entries) => {
                let mut entries = super::lock(entries);
                if entries.len() >= MAX_FILES / 8 {
                    entries.clear();
                }
                entries.insert(name.to_owned(), entry);
            }
        }
    }
}

/// Written beside and moved into place: a reader never meets half a file.
fn save(folder: &Path, name: &str, entry: &Entry) -> std::io::Result<()> {
    fs::create_dir_all(folder)?;
    let draft = folder.join(format!("{}.tmp", uuid::Uuid::new_v4()));
    fs::write(&draft, serde_json::to_vec(entry)?)?;
    fs::rename(&draft, folder.join(name)).inspect_err(|_| {
        let _ = fs::remove_file(&draft);
    })
}

/// Drops the oldest files once the folder is over a limit, down to four fifths
/// of it, so the next write does not start over.
fn prune(folder: &Path, max_bytes: u64, max_files: usize) {
    let Ok(listing) = fs::read_dir(folder) else {
        return;
    };
    let mut files: Vec<(SystemTime, u64, PathBuf)> = listing
        .flatten()
        .filter_map(|file| {
            let about = file.metadata().ok().filter(fs::Metadata::is_file)?;
            Some((about.modified().ok()?, about.len(), file.path()))
        })
        .collect();
    let mut bytes: u64 = files.iter().map(|(_, size, _)| size).sum();
    let mut count = files.len();
    if bytes <= max_bytes && count <= max_files {
        return;
    }
    files.sort();
    for (_, size, path) in files {
        if bytes <= max_bytes / 5 * 4 && count <= max_files / 5 * 4 {
            return;
        }
        let _ = fs::remove_file(path);
        bytes -= size;
        count -= 1;
    }
}

fn name(kind: &str, key: &str) -> String {
    let digest: String = digest(key)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("{kind}-{digest}.json")
}

pub(super) fn digest(text: &str) -> [u8; 32] {
    Sha256::digest(text.as_bytes()).into()
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or(Duration::ZERO)
        .as_secs()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::link_preview::tests::Folder;

    fn age(cache: &Cache, name: &str) {
        let mut entry = cache.read(name).unwrap();
        entry.until = now() - 1;
        let Store::Disk(folder) = &cache.store else {
            panic!("a disk cache");
        };
        save(folder, name, &entry).unwrap();
    }

    #[test]
    fn an_answer_lasts_and_a_failure_does_not() {
        let folder = Folder::new();
        let cache = Cache::new(Some(folder.path()));
        cache.keep_page("https://a.example/", "https://a.example", None);
        cache.fail_page("https://b.example/", "https://b.example");
        // Another run reads the same files.
        let cache = Cache::new(Some(folder.path()));
        let known = cache.page("https://a.example/").unwrap();
        let failed = cache.page("https://b.example/").unwrap();
        assert!(known.fresh() && failed.fresh());
        assert!(known.until > now() + 6 * DAY);
        assert!(failed.until <= now() + FAILURE_LIFE);
        assert_eq!(cache.page("https://c.example/"), None);
        let far = Entry {
            until: now() + 400 * DAY,
            ..known
        };
        assert!(!far.fresh(), "written under a wrong clock");
    }

    #[test]
    fn a_failure_keeps_the_answer_it_follows() {
        let folder = Folder::new();
        let cache = Cache::new(Some(folder.path()));
        cache.keep_icon("https://a.example", "data:old");
        let name = name("icon", "https://a.example");
        age(&cache, &name);
        assert!(!cache.icon("https://a.example").unwrap().fresh());
        assert_eq!(
            cache.fail_icon("https://a.example").as_deref(),
            Some("data:old")
        );
        let kept = cache.icon("https://a.example").unwrap();
        assert!(kept.fresh() && kept.until <= now() + FAILURE_LIFE);
    }

    #[test]
    fn the_address_is_not_on_disk() {
        let folder = Folder::new();
        let cache = Cache::new(Some(folder.path()));
        cache.keep_page("https://a.example/?key=SECRET", "https://a.example", None);
        for file in fs::read_dir(folder.path()).unwrap() {
            let path = file.unwrap().path();
            assert!(!path.to_string_lossy().contains("SECRET"));
            assert!(!fs::read_to_string(path).unwrap().contains("SECRET"));
        }
    }

    #[test]
    fn the_oldest_files_go_when_the_folder_is_full() {
        let folder = Folder::new();
        fs::create_dir_all(folder.path()).unwrap();
        for index in 0..10u64 {
            let path = folder.path().join(format!("{index}"));
            fs::write(&path, [0; 100]).unwrap();
            let file = fs::File::options().write(true).open(&path).unwrap();
            file.set_modified(UNIX_EPOCH + Duration::from_secs(index + 1))
                .unwrap();
        }
        prune(&folder.path(), 1000, 10);
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 10);
        prune(&folder.path(), 500, 10);
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 4);
        assert!(folder.path().join("9").exists());
        prune(&folder.path(), 1000, 3);
        assert!(fs::read_dir(folder.path()).unwrap().count() <= 3);
    }
}
