//! Whether two spellings name one place.

use std::path::Path;

/// By name. macOS and Windows ignore case; Windows also drops trailing dots and
/// spaces and has a long form of a disk's name.
pub(super) fn starts_with(path: &Path, root: &Path) -> bool {
    let (path, root) = (names(path), names(root));
    path.starts_with(&root)
}

fn names(path: &Path) -> Vec<String> {
    path.components()
        .map(|part| {
            let name = part.as_os_str().to_string_lossy();
            if cfg!(target_os = "windows") {
                let name = name.strip_prefix(r"\\?\").unwrap_or(&name);
                let trimmed = name.trim_end_matches(['.', ' ']);
                trimmed.to_lowercase()
            } else if cfg!(target_os = "macos") {
                name.to_lowercase()
            } else {
                name.into_owned()
            }
        })
        .collect()
}

/// By the file system's own identity, for what names cannot tell: macOS
/// firmlinks, Windows short names and shares of the local disk.
pub(super) fn is_inside(path: &Path, root: &Path) -> bool {
    path.ancestors().any(|ancestor| same(ancestor, root))
}

#[cfg(unix)]
fn same(a: &Path, b: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    match (std::fs::metadata(a), std::fs::metadata(b)) {
        (Ok(a), Ok(b)) => (a.dev(), a.ino()) == (b.dev(), b.ino()),
        _ => false,
    }
}

#[cfg(windows)]
fn same(a: &Path, b: &Path) -> bool {
    same_file::is_same_file(a, b).unwrap_or(false)
}
