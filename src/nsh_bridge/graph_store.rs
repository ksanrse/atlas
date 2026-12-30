//! The places of the graph's nodes kept between runs, in the app's own folder
//! and never in the Engine's database: they can be worked out again, so a lost
//! or damaged file only costs a new layout.
//!
//! One record is sixteen bytes: a hash of the record's id and its place. The
//! records are sorted by hash.

use std::ffi::OsString;
use std::io;
use std::path::{Path, PathBuf};

const FILE: &str = "graph-places.bin";
/// The format and its version.
const HEAD: &[u8; 8] = b"ATGPLC01";
const RECORD: usize = 16;

/// FNV-1a: the same on every run and every machine.
fn hash(id: &str) -> u64 {
    id.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    })
}

/// Where the file is. A demo keeps none; a run on its own data folder keeps
/// its places there, so it never writes beside the installed app's.
pub(crate) fn file(get: &dyn Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
    if cfg!(test) || get("ATLAS_DEMO").is_some_and(|v| v == "1") {
        return None;
    }
    let own = |key: &str| get(key).filter(|v| !v.is_empty()).map(PathBuf::from);
    let guard = crate::store::data_dir::Guard::this_build();
    // A run on its own data folder keeps the file at that folder's top.
    let folder = match own(crate::brand::DATA_DIR_ENV) {
        Some(given) => guard.admit(given).ok()?.path().to_path_buf(),
        None => guard.app_folder(&own)?,
    };
    Some(folder.join(FILE))
}

pub(crate) fn here() -> Option<PathBuf> {
    file(&|key| std::env::var_os(key))
}

#[derive(Default)]
pub(crate) struct Saved {
    records: Vec<(u64, [f32; 2])>,
}

impl Saved {
    pub(crate) fn new<'a>(places: impl Iterator<Item = (&'a str, [f32; 2])>) -> Self {
        let mut records: Vec<_> = places
            .filter(|(_, p)| p[0].is_finite() && p[1].is_finite())
            .map(|(id, p)| (hash(id), p))
            .collect();
        records.sort_unstable_by_key(|r| r.0);
        Self { records }
    }

    pub(crate) fn get(&self, id: &str) -> Option<[f32; 2]> {
        let at = self.records.binary_search_by_key(&hash(id), |r| r.0).ok()?;
        Some(self.records[at].1)
    }

    /// Written beside the old file and moved over it, so a stop half way
    /// leaves the old one.
    pub(crate) fn write(&self, path: &Path) -> io::Result<()> {
        let mut bytes = Vec::with_capacity(HEAD.len() + self.records.len() * RECORD);
        bytes.extend_from_slice(HEAD);
        for &(id, [x, y]) in &self.records {
            bytes.extend_from_slice(&id.to_le_bytes());
            bytes.extend_from_slice(&x.to_le_bytes());
            bytes.extend_from_slice(&y.to_le_bytes());
        }
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder)?;
        }
        let part = path.with_extension("part");
        std::fs::write(&part, bytes)?;
        std::fs::rename(part, path)
    }

    /// Empty for a file that is not there or is not this format.
    pub(crate) fn read(path: &Path) -> Self {
        let bytes = std::fs::read(path).unwrap_or_default();
        let Some(body) = bytes.strip_prefix(HEAD).filter(|b| b.len() % RECORD == 0) else {
            return Self::default();
        };
        let number = |part: &[u8]| f32::from_le_bytes([part[0], part[1], part[2], part[3]]);
        let records = body
            .as_chunks::<RECORD>()
            .0
            .iter()
            .map(|r| {
                let mut id = [0; 8];
                id.copy_from_slice(&r[..8]);
                (
                    u64::from_le_bytes(id),
                    [number(&r[8..12]), number(&r[12..])],
                )
            })
            .filter(|(_, p)| p[0].is_finite() && p[1].is_finite())
            .collect::<Vec<_>>();
        // A file out of order was not written here.
        if records.is_sorted_by_key(|r| r.0) {
            Self { records }
        } else {
            Self::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn places_come_back_and_a_damaged_file_gives_none() {
        let folder = std::env::temp_dir().join(format!("atlas-places-{}", std::process::id()));
        let path = folder.join(FILE);
        let saved = Saved::new([("b", [3.0, 4.0]), ("a", [1.0, 2.0])].into_iter());
        saved.write(&path).unwrap();
        let back = Saved::read(&path);
        assert_eq!(back.get("a"), Some([1.0, 2.0]));
        assert_eq!(back.get("b"), Some([3.0, 4.0]));
        assert_eq!(back.get("c"), None);
        std::fs::write(&path, b"ATGPLC01 half a record").unwrap();
        assert_eq!(Saved::read(&path).get("a"), None);
        std::fs::remove_dir_all(folder).unwrap();
    }
}
