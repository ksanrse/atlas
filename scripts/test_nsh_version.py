"""Run with: python scripts/test_nsh_version.py"""

from pathlib import Path
import tempfile

import nsh_version

LOCK = """\
[[package]]
name = "atlas"
version = "0.0.4"

[[package]]
name = "nsh-platform-gpui"
version = "0.7.2"
source = "registry+https://github.com/rust-lang/crates.io-index"
checksum = "543f90cd30750045c73f2b8c24f335719410e52ed616809ba8edb09b5de73407"
"""

GIT_LOCK = LOCK.replace(
    'source = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "543f90cd30750045c73f2b8c24f335719410e52ed616809ba8edb09b5de73407"',
    'source = "git+https://github.com/longanrise/nsh?rev=2f51d861#2f51d861"',
)


def lock_file(text: str) -> Path:
    root = Path(tempfile.mkdtemp())
    (root / "Cargo.lock").write_text(text, encoding="utf-8")
    return root


assert nsh_version.version(lock_file(LOCK)) == "0.7.2"

# A registry pin is a version, so the tag is `v` plus it.
assert nsh_version.version(nsh_version.ROOT) == nsh_version.version()

# A git pin has a revision, not a version: say so instead of naming a tag that
# would not match the built crates.
try:
    nsh_version.version(lock_file(GIT_LOCK))
except SystemExit as error:
    assert "git+https://github.com/longanrise/nsh" in str(error), error
else:
    raise AssertionError("a git source must not pass for a version")

print("nsh version checks passed")
