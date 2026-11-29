"""The nsh version this checkout builds against, read from Cargo.lock.

Two CI jobs need nsh, and they must want the same nsh: `UI tests (nsh)`
installs the CLI of this version, and `Build (android)` checks out the nsh tag
of it and builds the phone runtime from that tree. Both ask here, so the
version lives in the one place Cargo already resolves the app against — the
lock file — instead of in a constant each job carries and nobody bumps.
"""
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = "nsh-platform-gpui"


def version(root: Path = ROOT) -> str:
    """`X.Y.Z` from the lock file; the nsh tag of that version is `vX.Y.Z`."""
    lock = tomllib.loads((root / "Cargo.lock").read_text(encoding="utf-8"))
    packages = {package["name"]: package for package in lock["package"]}
    package = packages[PACKAGE]
    source = package.get("source", "")
    # A registry pin is a version, and its tag is `v<version>`. A git pin would
    # need the revision instead: fail loudly rather than ask for a tag that
    # does not match what Cargo actually built.
    if source and not source.startswith("registry+"):
        raise SystemExit(f"{PACKAGE} comes from {source}: pin its revision, not a version")
    return package["version"]


if __name__ == "__main__":
    print(version())
