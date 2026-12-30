"""Run with: python scripts/test_nsh_version.py"""

from pathlib import Path
import tempfile

import nsh_version

LOCK = """\
[[package]]
name = "atlas"
version = "0.0.4"

[[package]]
name = "nsh-core"
version = "0.11.1"
source = "registry+https://github.com/rust-lang/crates.io-index"
checksum = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
"""

GIT_LOCK = LOCK.replace(
    'source = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"',
    'source = "git+https://github.com/longanrise/nsh?rev=2f51d861#2f51d861"',
)


def lock_file(text: str) -> Path:
    root = Path(tempfile.mkdtemp())
    (root / "Cargo.lock").write_text(text, encoding="utf-8")
    return root


assert nsh_version.version(lock_file(LOCK)) == "0.11.1"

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
