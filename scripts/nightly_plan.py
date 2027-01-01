"""Smart static-nightly platform selection and state management."""

import json
from pathlib import Path
import re
import subprocess

ALL_PLATFORMS = ("windows", "macos", "android")

PLATFORM_KEYS = {
    "windows": "windows-x86_64",
    "macos": "macos-aarch64",
    "android": "android-aarch64",
}

KEY_TO_PLATFORM = {value: key for key, value in PLATFORM_KEYS.items()}

DESKTOP_MATRIX = {
    "windows": {"os": "windows-2022", "target": "x86_64-pc-windows-msvc"},
    "macos": {"os": "macos-26", "target": "aarch64-apple-darwin"},
}

ARCHIVE_PLATFORM = re.compile(
    r"-(?P<platform>(?:windows|macos|linux|android)-(?:x86_64|aarch64|arm64))\.(?:zip|tar\.gz|apk)$"
)

DESKTOP_ONLY_UI = {
    "ui/App.tsx",
    "ui/shell.tsx",
    "ui/shell-theme.ts",
    "ui/chrome.tsx",
    "ui/games.tsx",
    "ui/games-add.tsx",
    "ui/game-confirm.tsx",
    "ui/game-details.tsx",
    "ui/game-library.ts",
    "ui/graph.tsx",
    "ui/graph-page.tsx",
    "ui/trainings.tsx",
    "ui/native-menu.ts",
    "ui/settings.tsx",
    "ui/settings-hub.tsx",
    "ui/developer-page.tsx",
    "ui/dev-settings.tsx",
    "ui/quick-search.tsx",
    "ui/shortcut-recorder.tsx",
    "ui/layout-picker.tsx",
    "ui/engine-banner.tsx",
}

NON_SHIPPED_FILES = {
    ".github/workflows/ci.yml",
    ".gitignore",
    "hk.pkl",
}


def classify_file(path):
    """Return the set of platforms affected by one repository-relative path."""
    norm = path.replace("\\", "/").lstrip("./")
    name = norm.rsplit("/", 1)[-1]
    if (
        norm.endswith(".md")
        or norm in NON_SHIPPED_FILES
        or norm.startswith(("docs/", "changelog/", ".github/ISSUE_TEMPLATE/", "mobile-engine/tests/"))
        or ".test." in name
        or (norm.startswith("scripts/") and name.startswith("test_") and name.endswith(".py"))
        or (norm.startswith("src/") and name.endswith("_tests.rs"))
    ):
        return set()
    if (
        norm.startswith(("mobile-engine/", "assets/app-icon/android-", "ui/mobile-", "ui/note-mobile-"))
        or norm == "ui/Mobile.tsx"
    ):
        return {"android"}
    if (
        norm.startswith("windows/")
        or norm in {"scripts/atlas.nsi", "build.rs"}
        or (norm.startswith("src/") and ("/windows" in norm or name == "windows.rs"))
    ):
        return {"windows"}
    if (
        (norm.startswith("assets/app-icon/") and ".icon/" in norm)
        or (norm.startswith("src/") and ("/macos" in norm or name == "macos.rs"))
    ):
        return {"macos"}
    if (
        norm.startswith(("src/", "fixtures/"))
        or norm in {"Cargo.toml", "Cargo.lock"}
        or norm in DESKTOP_ONLY_UI
    ):
        return {"windows", "macos"}
    return set(ALL_PLATFORMS)


def changed_files_since(base_ref):
    """Repository-relative files modified between `base_ref` and HEAD, or None if unknown."""
    if not base_ref:
        return None
    check = subprocess.run(
        ["git", "merge-base", "--is-ancestor", base_ref, "HEAD"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if check.returncode != 0:
        return None
    output = subprocess.check_output(
        ["git", "diff", "--name-only", base_ref, "HEAD", "--"],
        text=True,
        encoding="utf-8",
    )
    return [line.strip() for line in output.splitlines() if line.strip()]


def parse_requested_platforms(requested):
    """Validate and normalize a platform selection input (`auto`, `all`, or names)."""
    value = (requested or "auto").strip().lower()
    if value in ("auto", "all"):
        return value
    parts = [part.strip() for part in value.split(",") if part.strip()]
    if not parts or any(part not in ALL_PLATFORMS for part in parts):
        raise ValueError(f"Unknown platforms selection {requested!r}")
    return [platform for platform in ALL_PLATFORMS if platform in parts]


def select_platforms(requested, state, fallback_ref, diff_fn=changed_files_since):
    """Choose which platforms to build for a nightly run."""
    parsed = parse_requested_platforms(requested)
    if parsed == "all":
        return list(ALL_PLATFORMS)
    if isinstance(parsed, list):
        return parsed
    state_platforms = (state or {}).get("platforms", {})
    selected = []
    for platform in ALL_PLATFORMS:
        key = PLATFORM_KEYS[platform]
        base_ref = (state_platforms.get(key) or {}).get("sha") or fallback_ref
        files = diff_fn(base_ref)
        if files is None:
            selected.append(platform)
            continue
        if any(platform in classify_file(path) for path in files):
            selected.append(platform)
    return selected


def desktop_matrix_for(platforms):
    return [DESKTOP_MATRIX[p] for p in ("windows", "macos") if p in platforms]


def fetch_nightly_state(repo, tag="nightly"):
    """Read `nightly-state.json` from the static `nightly` release, or None."""
    result = subprocess.run(
        [
            "gh", "release", "download", tag,
            "--repo", repo,
            "--pattern", "nightly-state.json",
            "--output", "-",
        ],
        text=True,
        encoding="utf-8",
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode != 0 or not result.stdout.strip():
        return None
    try:
        data = json.loads(result.stdout)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def next_nightly_number(base, state, fallback_tag, parse_nightly_fn, version_tuple_fn):
    """Compute the next monotonically increasing nightly number for `base`."""
    candidates = []
    if isinstance(state, dict) and state.get("base") == base:
        number = state.get("number")
        if isinstance(number, int) and number >= 1:
            candidates.append(number)
    if fallback_tag:
        parsed = parse_nightly_fn(fallback_tag)
        if parsed and parsed[0] == version_tuple_fn(base):
            candidates.append(parsed[1])
    return max(candidates, default=0) + 1


def platform_for_asset(name):
    """Map a built dist filename to its `PLATFORM_KEYS` value, or None."""
    match = ARCHIVE_PLATFORM.search(name)
    if match:
        return match.group("platform")
    if name.startswith("Atlas-Setup-") and name.endswith(".exe"):
        return "windows-x86_64"
    if name.startswith("Atlas-") and name.endswith(".dmg"):
        return "macos-aarch64"
    return None


def group_dist_assets(dist_path):
    """Group distributable files in `dist_path` by platform key."""
    grouped = {}
    for path in sorted(Path(dist_path).iterdir()):
        if not path.is_file():
            continue
        key = platform_for_asset(path.name)
        if key:
            grouped.setdefault(key, []).append(path.name)
    return grouped


def merge_nightly_state(prev_state, base, number, sha, version, dist_path):
    """Build updated `nightly-state.json` and list superseded assets to delete."""
    grouped = group_dist_assets(dist_path)
    prev_platforms = dict((prev_state or {}).get("platforms", {}))
    stale = []
    for key, new_assets in grouped.items():
        old_assets = (prev_platforms.get(key) or {}).get("assets", [])
        stale.extend(name for name in old_assets if name not in new_assets)
        prev_platforms[key] = {
            "sha": sha,
            "version": version,
            "assets": new_assets,
        }
    new_state = {
        "base": base,
        "number": int(number),
        "platforms": prev_platforms,
    }
    return new_state, sorted(set(stale))
