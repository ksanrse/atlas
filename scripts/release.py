"""Nightly release versioning and archives (Python 3.11+, standard library only)."""

import argparse
import contextlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import tomllib
import zipfile

import nightly_plan


def run(*args):
    return subprocess.check_output(args, text=True).strip()


# The platform names `nsh update-manifest` reads off an archive's name
# (`<name>-<version>-<os>-<arch>.<ext>`, `nsh_updater::platform`).
PLATFORMS = {
    "x86_64-pc-windows-msvc": "windows-x86_64",
    "aarch64-apple-darwin": "macos-aarch64",
    "x86_64-unknown-linux-gnu": "linux-x86_64",
}

# What `nsh update-manifest` accepts: `<name>-<version>-<os>-<arch>.<ext>`.
UPDATE_ARCHIVE = re.compile(
    r"^[a-z0-9]+-(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)"
    r"(?:-nightly\.[1-9][0-9]*)?-(?:windows|macos|linux|android)-(?:x86_64|aarch64|arm64)"
    r"\.(?:zip|tar\.gz|apk)$"
)


NIGHTLY_TAG = re.compile(
    r"v((?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*))-nightly\.([1-9][0-9]*)"
)


def version_tuple(value):
    if not re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", value):
        raise ValueError(f"Expected a stable MAJOR.MINOR.PATCH version, got {value!r}")
    return tuple(map(int, value.split(".")))


def numeric_version(value):
    """The plain numbers a build tool wants: `0.1.4-nightly.2` is `0.1.4`.

    The installer's VIProductVersion takes exactly four numbers, and
    `nsh package --app-version` takes a version a phone can compare.
    """
    base = value.split("-", 1)[0]
    version_tuple(base)
    return base


def nightly_tag(base, number):
    version_tuple(base)
    if number < 1:
        raise ValueError(f"A nightly number starts at 1, got {number}")
    return f"v{base}-nightly.{number}"


def parse_nightly(tag):
    match = NIGHTLY_TAG.fullmatch(tag)
    if not match:
        return None
    return version_tuple(match[1]), int(match[2])


def next_version(current, previous, changed):
    current_parts = version_tuple(current)
    if previous is None:
        return current
    previous_parts = version_tuple(previous)
    if current_parts < previous_parts:
        raise ValueError(f"Cargo.toml version {current} is below released {previous}")
    if not changed:
        return None
    if current_parts > previous_parts:
        return current
    major, minor, patch = current_parts
    return f"{major}.{minor}.{patch + 1}"


def nightly_base(current, previous):
    """The version a nightly numbers itself beside.

    That is the next patch after the latest published stable (`0.0.4` →
    `0.0.5-nightly.N`), or the crate version when it is already ahead, or
    when nothing has been published yet. A nightly of the published version
    itself would sort below that release.
    """
    return next_version(current, previous, True)


def app_version_code(version):
    """The Android build number: it only ever grows, and 0.0.1 shipped as 3, so
    the offset keeps every later build above what a phone already has."""
    major, minor, patch = version_tuple(numeric_version(version))
    return major * 1_000_000 + minor * 1_000 + patch + 10


def version_code(version, run_number):
    """The number `nsh package --build` gets: above the one a phone installed.

    The version leads and the workflow's run number follows it, so a new build
    of the same version is above the previous one, a renamed workflow (whose run
    number starts over) still lands above what phones hold, and 999 builds of
    one version stay distinct.
    """
    number = int(run_number)
    if number < 1:
        raise ValueError(f"A run number starts at 1, got {run_number}")
    return app_version_code(version) * 1_000 + number % 1_000


# What an update manifest may name: a release, or a nightly beside it
# (`0.1.4-nightly.2`), which is newer than the one before it but older than the
# release it runs beside.
UPDATE_VERSION = re.compile(
    r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-nightly\.[1-9][0-9]*)?$"
)


def set_version(version, root=Path("."), bundle_version=None):
    """Writes the crate's version, and the app bundle's own.

    The bundle's is what the app reports to its updater, and a nightly says so
    there: two nightlies share the crate's version, and an update is offered only
    when the bundle's version is the higher one.
    """
    version_tuple(version)
    bundle_version = bundle_version or version
    if not UPDATE_VERSION.fullmatch(bundle_version) or numeric_version(bundle_version) != version:
        raise ValueError(f"Expected a bundle version of {version}, got {bundle_version!r}")
    manifest_path, lock_path = root / "Cargo.toml", root / "Cargo.lock"
    manifest, lock = manifest_path.read_text("utf-8"), lock_path.read_text("utf-8")
    package = tomllib.loads(manifest)["package"]["name"]
    manifest, count = re.subn(
        r'(?ms)(^\[package\]\s*.*?^version\s*=\s*")[^"]+("[^\n]*)',
        lambda match: match[1] + version + match[2], manifest, count=1,
    )
    if count != 1:
        raise ValueError("Cannot find package version in Cargo.toml")
    lock, count = re.subn(
        rf'(?m)(^name = "{re.escape(package)}"\nversion = ")[^"]+("[^\n]*)',
        lambda match: match[1] + version + match[2], lock,
    )
    if count != 1:
        raise ValueError("Expected exactly one application package in Cargo.lock")
    assert tomllib.loads(manifest)["package"]["version"] == version
    assert next(p for p in tomllib.loads(lock)["package"] if p["name"] == package)["version"] == version
    manifest_path.write_text(manifest, encoding="utf-8", newline="\n")
    lock_path.write_text(lock, encoding="utf-8", newline="\n")
    # The phone app carries its own version and build number: a phone refuses an
    # APK whose number is not above the one it installed, so these move with the
    # release like the crate's.
    nsh_path = root / "ui" / "nsh.json"
    if nsh_path.exists():
        bundle = json.loads(nsh_path.read_text("utf-8"))
        bundle["version"] = bundle_version
        bundle["build"] = app_version_code(version)
        nsh_path.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def changes_since(previous_tag):
    """Whether HEAD carries anything the last release or nightly does not."""
    if not previous_tag:
        return True
    # Missing tags, rewritten history and Git errors must fail, never look like no changes.
    subprocess.run(["git", "merge-base", "--is-ancestor", previous_tag, "HEAD"], check=True)
    diff = subprocess.run(["git", "diff", "--quiet", previous_tag, "HEAD", "--"])
    if diff.returncode not in (0, 1):
        diff.check_returncode()
    return diff.returncode == 1


def published_stable_tag():
    # Published releases, not tags, are the baseline: a failed publication can retry.
    pages = json.loads(run(
        "gh", "api", "--paginate", "--slurp",
        f"repos/{os.environ['GITHUB_REPOSITORY']}/releases?per_page=100",
    ))
    tags = [
        release["tag_name"] for page in pages for release in page
        if not release["draft"] and not release["prerelease"]
        and re.fullmatch(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", release["tag_name"])
    ]
    return max(tags, key=lambda tag: version_tuple(tag[1:]), default=None)


def last_nightly():
    """The newest `vX.Y.Z-nightly.N` tag: the build the next nightly is measured from."""
    tags = [tag for tag in run("git", "tag", "--list", "v*-nightly.*").split() if parse_nightly(tag)]
    return max(tags, key=parse_nightly, default=None)


def plan(channel="stable", platforms="auto"):
    """Plan one release: nightly is a smart static trial build, stable is the release a person asks for."""
    if channel not in ("stable", "nightly"):
        raise ValueError(f"Unknown release channel {channel!r}")
    current = tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"]
    sha = run("git", "rev-parse", "HEAD")
    nightly_number = ""
    if channel == "nightly":
        # A nightly never writes the version on the branch and publishes into
        # one static `nightly` release, rebuilding only the affected platforms.
        previous_tag = last_nightly()
        published = published_stable_tag()
        repo = os.environ.get("GITHUB_REPOSITORY", "")
        state = nightly_plan.fetch_nightly_state(repo) if repo else None
        fallback_ref = previous_tag or published
        selected = nightly_plan.select_platforms(platforms, state, fallback_ref)
        version = nightly_base(current, published[1:] if published else None)
        prerelease = True
        number = nightly_plan.next_nightly_number(
            version, state, previous_tag, parse_nightly, version_tuple
        )
        nightly_number = str(number)
        tag = nightly_tag(version, number) if selected else ""
    else:
        previous_tag = published_stable_tag()
        changed = changes_since(previous_tag)
        version = next_version(current, previous_tag[1:] if previous_tag else None, changed)
        prerelease = False
        tag = f"v{version}" if version else ""
        selected = list(nightly_plan.ALL_PLATFORMS) if tag else []
    desktop_matrix = nightly_plan.desktop_matrix_for(selected)
    values = {
        "channel": channel,
        "sha": sha,
        "version": version or "",
        "tag": tag,
        "nightly_number": nightly_number,
        "release": str(tag != "").lower(),
        "prerelease": str(prerelease).lower(),
        "previous_tag": previous_tag or "",
        "platforms": ",".join(selected),
        "desktop_matrix": json.dumps(desktop_matrix, separators=(",", ":")),
        "build_desktop": str(bool(desktop_matrix)).lower(),
        "build_android": str("android" in selected).lower(),
    }
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        for key, value in values.items():
            print(f"{key}={value}", file=output)
    if tag:
        print(f"Release {tag} ({', '.join(selected)})")
    else:
        print(f"No changes since {previous_tag or 'the first release'}")


def bundle_metadata(root=Path(".")):
    """`ui/nsh.json`: the app's id, name, version and the source of its updates."""
    return json.loads((root / "ui" / "nsh.json").read_text("utf-8"))


# What only an official build may be: the installed app's name, id and update
# source. `ui/nsh.json` holds the development ones.
OFFICIAL_APP = Path(__file__).with_name("official-app.json")
OFFICIAL_MARK = b"atlas-build-kind=official;"
UNOFFICIAL_MARK = b"atlas-build-kind=unofficial;"


def official_build():
    """Set by `release.yml` alone; the same variable marks the compiled code."""
    return os.environ.get("ATLAS_OFFICIAL_BUILD") == "1"


def official_bundle_patch(platform=None):
    """Official identity overrides, optionally pointing beta at a per-platform feed."""
    patch = json.loads(OFFICIAL_APP.read_text("utf-8"))
    if platform:
        channels = patch.get("updater", {}).get("channels")
        if isinstance(channels, dict) and "beta" in channels:
            base = channels["beta"].rsplit("/", 1)[0]
            channels["beta"] = f"{base}/latest-{platform}.json"
    return patch


@contextlib.contextmanager
def official_identity(root=Path("."), platform=None):
    """`ui/nsh.json` as the installed app, put back on the way out."""
    path = root / "ui" / "nsh.json"
    before = path.read_bytes()
    bundle = json.loads(before)
    bundle.update(official_bundle_patch(platform))
    path.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", "utf-8", newline="\n")
    try:
        yield
    finally:
        path.write_bytes(before)


def bundle_files(path):
    """`(name, bytes)` of every file of a built app: a folder or an archive."""
    if path.is_dir():
        for file in path.rglob("*"):
            if file.is_file() and not file.is_symlink():
                yield file.relative_to(path.parent).as_posix(), file.read_bytes()
    elif path.name.endswith(".tar.gz"):
        with tarfile.open(path) as archive:
            for member in archive.getmembers():
                if member.isfile():
                    yield member.name, archive.extractfile(member).read()
    else:
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                yield name, archive.read(name)


def check_app(path, official):
    """Fail unless every executable of the app at `path` is of the expected kind."""
    files = {name: data for name, data in bundle_files(path)}
    want, other = (OFFICIAL_MARK, UNOFFICIAL_MARK) if official else (UNOFFICIAL_MARK, OFFICIAL_MARK)
    if path.name.endswith(".apk"):
        # The phone's app holds no Rust: its id is all that names the data.
        manifest = files.get("AndroidManifest.xml", b"")
        ids = ["com.mundus.atlas", "com.mundus.atlas.dev"]
        release_id, dev_id = (
            any(i.encode(code) in manifest for code in ("utf-8", "utf-16-le")) for i in ids
        )
        if not release_id or dev_id == official:
            raise SystemExit(f"{path}: the APK's id is not that of this kind of build")
        return 1
    infos = [name for name in files if name.endswith("nsh/app.json")]
    for info in infos:
        folder = info.removesuffix("nsh/app.json")
        if folder.endswith("Contents/Resources/"):
            binaries = folder.removesuffix("Resources/") + "MacOS/"
            executables = [n for n in files if n.startswith(binaries)]
        else:
            executables = [
                n for n in files
                if n.startswith(folder) and n.endswith(".exe") and "/" not in n[len(folder):]
            ]
        if not executables:
            raise SystemExit(f"{path}: no executable in it")
        for name in executables:
            if want not in files[name] or other in files[name]:
                raise SystemExit(f"{path}: {name} is not {'an official' if official else 'a development'} build")
        app_id = json.loads(files[info])["id"]
        if (app_id == "com.mundus.atlas") != official:
            raise SystemExit(f"{path}: unexpected app id {app_id}")
        print(f"{path}: {', '.join(executables)}, id {app_id}")
    return len(infos)


def verify(kind, dist):
    """Check every app `dist` holds, without running any of them."""
    checked = 0
    for path in sorted(dist.iterdir()):
        if not (path.is_dir() or path.name.endswith((".tar.gz", ".zip", ".apk"))):
            continue
        found = check_app(path, kind == "official")
        # An update archive without an app would pass unread.
        if not found and UPDATE_ARCHIVE.fullmatch(path.name):
            raise SystemExit(f"{path}: no app in it")
        checked += found
    if not checked:
        raise SystemExit(f"nothing to verify in {dist}")


# How long to wait before each new try at a disk image, in seconds.
DISK_IMAGE_PAUSES = (5, 10, 20, 40)
DISK_IMAGE_SPARE_KB = 64 * 1024


def disk_image_kilobytes(source):
    """Room for every file by its full length, with a quarter and 64 MB to spare."""
    files = [path for path in source.rglob("*") if path.is_file() and not path.is_symlink()]
    content = sum(path.stat().st_size for path in files)
    return content * 5 // 4 // 1024 + DISK_IMAGE_SPARE_KB


def create_disk_image(source, target):
    """Pack `source` into a disk image whose size is stated, not guessed.

    Left to itself, `hdiutil create -srcfolder` estimates the size, and on the
    hosted runner it came out too small for files written a moment earlier:
    "No space left on device" with 91 GB free (v0.0.6, 2026-12-28). The spare
    room is empty and compresses away. Any other failure is tried again, and
    `hdiutil`'s own message is printed each time.
    """
    command = [
        "hdiutil", "create", "-volname", "Atlas", "-srcfolder", str(source),
        "-size", f"{disk_image_kilobytes(source)}k",
        "-ov", "-format", "UDZO", str(target),
    ]
    for pause in (*DISK_IMAGE_PAUSES, None):
        try:
            subprocess.run(command, check=True, capture_output=True, text=True)
            return
        except subprocess.CalledProcessError as error:
            reason = (error.stderr or error.stdout or "").strip()
            print(f"hdiutil create failed ({error.returncode}): {reason}", file=sys.stderr, flush=True)
            if pause is None:
                raise
        target.unlink(missing_ok=True)
        time.sleep(pause)


def output_stem(bundle):
    """The name `nsh package` gives its desktop outputs (`Atlas`)."""
    name = "".join(
        character for character in bundle["name"]
        if not (ord(character) < 0x20 or 0x7F <= ord(character) <= 0x9F)
        and character not in '<>:"/\\|?*'
    ).lstrip().rstrip(". ")
    return name or "App"


def archive_stem(bundle):
    """The app name as `nsh package` spells it in an update archive's name."""
    return "".join(
        character if character.isascii() and character.isalnum() else "-"
        for character in bundle["name"]
    )


def package(target):
    platform = PLATFORMS[target]
    with official_identity(platform=platform) if official_build() else contextlib.nullcontext():
        build_package(target)


def build_package(target):
    """Build the release outputs with `nsh package`, then name them for the updater.

    `nsh package` builds the Rust app, lays out the app and its resources
    (`nsh/app.json`, `nsh/assets/nsh-updater.json`), ad-hoc signs macOS and
    writes the update archive. Its archive carries the app name in title case
    (`Atlas-...`); an installed Atlas looks for the lower-case
    `atlas-<version>-<os>-<arch>` name, so rename that copy. The disk image
    and the Windows installer (NSIS) are ours: `nsh package` has neither.
    """
    version = tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"]
    version_tuple(version)
    dist = Path("dist")
    dist.mkdir(exist_ok=True)
    bundle = bundle_metadata()
    archive_version = bundle["version"]
    if not UPDATE_VERSION.fullmatch(archive_version) or numeric_version(archive_version) != version:
        raise ValueError(f"Expected a bundle version of {version}, got {archive_version!r}")
    platform = PLATFORMS[target]
    # Absolute: `actool` hands the `.icon` to a daemon with a folder of its own.
    ui = str(Path("ui").resolve())
    if "windows" in target:
        command = ["nsh", "package", ui, "--target", "windows", "-o", str(dist)]
        extension = ".zip"
    elif "apple" in target:
        command = [
            "nsh", "package", ui, "--target", "macos", "--arch", "arm64",
            "--sign", "-", "-o", str(dist),
        ]
        extension = ".tar.gz"
    else:
        command = ["nsh", "package", ui, "--target", "linux", "-o", str(dist)]
        extension = ".tar.gz"
    subprocess.run(command, check=True)
    stem = output_stem(bundle)
    name = f"atlas-{archive_version}-{platform}"
    archive = dist / f"{name}{extension}"
    # The archive's name is what `nsh update-manifest` reads: the version the
    # app carries, including a nightly suffix.
    produced = dist / f"{archive_stem(bundle)}-{archive_version}-{platform}{extension}"
    if not produced.is_file():
        # An unofficial app has no update source, so `nsh package` writes the
        # app alone: there is nothing to rename or hand out.
        if "updater" not in bundle:
            print(f"Unofficial build: the app is in {dist}, with no update archive")
            return
        raise SystemExit(f"nsh package produced no {produced.name} in {dist}")
    # Rename through a distinct temporary name: on case-insensitive filesystems
    # (macOS, Windows) `Atlas-...` and `atlas-...` are the same file, so
    # unlinking the destination first would delete the archive just built.
    staging = dist / f".{archive.name}.rename"
    staging.unlink(missing_ok=True)
    produced.replace(staging)
    archive.unlink(missing_ok=True)
    staging.replace(archive)
    if "windows" in target:
        # NSH writes a convenience `<app>.zip` and an Inno Setup installer
        # beside the update archive. Atlas publishes its NSIS `Atlas-Setup-*`
        # installer instead, so neither transient file may reach the release.
        for leftover in (f"{stem}.zip", f"{stem}.iss", f"{stem}-setup.exe"):
            (dist / leftover).unlink(missing_ok=True)
    elif "apple" in target:
        # The disk image is what a person downloads and drags to Applications:
        # a tarball of a bundle hides that the bundle is the app. The image
        # holds the app beside a shortcut to /Applications, so the drag has an
        # obvious place to go and the install is one gesture. Its name says
        # what it is and which version it carries, while the `.tar.gz` beside
        # it keeps the `<name>-<version>-<os>-<arch>` form that
        # `nsh update-manifest` reads.
        app = dist / f"{stem}.app"
        if not app.is_dir():
            raise SystemExit(f"nsh package produced no {app.name} in {dist}")
        image = dist / "Atlas-image"
        shutil.rmtree(image, ignore_errors=True)
        shutil.copytree(app, image / app.name, symlinks=True)
        (image / "Applications").symlink_to("/Applications")
        create_disk_image(image, dist / f"Atlas-{archive_version}.dmg")
        shutil.rmtree(image)
    else:
        (dist / f"{stem}.tar.gz").unlink(missing_ok=True)


def update_archives(dist=Path("dist")):
    """The archives a person's updater downloads: the ones the manifest lists."""
    return sorted(
        path for path in dist.glob("atlas-*")
        if path.is_file() and UPDATE_ARCHIVE.fullmatch(path.name)
    )


def manifest(base_url, notes=None, dist=Path("dist"), root=Path("."), per_platform=False):
    with official_identity(root):
        sign_manifest(base_url, notes, dist, root, per_platform=per_platform)


def sign_manifest(base_url, notes, dist, root, per_platform=False):
    """Write and sign `latest.json` (and optional `latest-<platform>.json`) for `dist`.

    Signature and hashes are `nsh`'s own (`nsh update-manifest`), so the file the
    app checks at run time and the file the release publishes are made by the
    same rules. The key arrives in `ATLAS_UPDATE_SECRET`, a GitHub secret: it is
    never written into the repository, and it goes to a file only because the
    tool takes a path.
    """
    archives = update_archives(dist)
    if not archives:
        raise SystemExit("no update archives in dist: package a target first")
    key = os.environ.get("ATLAS_UPDATE_SECRET", "").strip()
    if not key:
        raise SystemExit("ATLAS_UPDATE_SECRET is not set: the manifest cannot be signed")
    normalized_url = base_url if base_url.endswith("/") else base_url + "/"
    with tempfile.TemporaryDirectory() as scratch:
        key_path = Path(scratch) / "update.secret"
        key_path.write_text(key + "\n", encoding="utf-8")
        key_path.chmod(0o600)
        run(
            "nsh", "update-manifest", *map(str, archives),
            "--entry", str(root / "ui"),
            "--key", str(key_path),
            *(["--notes", str(notes)] if notes else []),
            "--base-url", normalized_url,
            "-o", str(dist),
        )
        print(f"Signed {dist / 'latest.json'} for {', '.join(path.name for path in archives)}")
        if per_platform:
            for archive in archives:
                platform = nightly_plan.platform_for_asset(archive.name)
                if not platform:
                    continue
                stage = Path(scratch) / platform
                stage.mkdir(exist_ok=True)
                run(
                    "nsh", "update-manifest", str(archive),
                    "--entry", str(root / "ui"),
                    "--key", str(key_path),
                    *(["--notes", str(notes)] if notes else []),
                    "--base-url", normalized_url,
                    "-o", str(stage),
                )
                for suffix in ("", ".sig"):
                    src = stage / f"latest.json{suffix}"
                    dst = dist / f"latest-{platform}.json{suffix}"
                    if src.is_file():
                        shutil.copy2(src, dst)
                print(f"Signed {dist / f'latest-{platform}.json'} for {archive.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    plan_command = commands.add_parser("plan")
    plan_command.add_argument(
        "--channel", choices=["stable", "nightly"], default=os.environ.get("RELEASE_CHANNEL", "stable"),
    )
    plan_command.add_argument(
        "--platforms", default=os.environ.get("RELEASE_PLATFORMS", "auto"),
    )
    set_command = commands.add_parser("set")
    set_command.add_argument("version")
    set_command.add_argument(
        "--bundle",
        help="the version the app carries (`0.1.4-nightly.2`); the crate's unless given",
    )
    version_code_command = commands.add_parser("version-code")
    version_code_command.add_argument("version")
    version_code_command.add_argument("run_number")
    commands.add_parser("package").add_argument("target", choices=[
        "x86_64-pc-windows-msvc", "x86_64-unknown-linux-gnu", "aarch64-apple-darwin",
    ])
    manifest_command = commands.add_parser("manifest")
    manifest_command.add_argument("--base-url", required=True)
    manifest_command.add_argument("--notes")
    manifest_command.add_argument("--per-platform", action="store_true")
    verify_command = commands.add_parser("verify")
    verify_command.add_argument("kind", choices=["official", "unofficial"])
    verify_command.add_argument("dist", type=Path)
    # For a step that runs `nsh package` itself (the phone's).
    identity_command = commands.add_parser("identity")
    identity_command.add_argument("--platform")
    state_command = commands.add_parser("nightly-state")
    state_command.add_argument("--base", required=True)
    state_command.add_argument("--number", type=int, required=True)
    state_command.add_argument("--sha", required=True)
    state_command.add_argument("--version", required=True)
    state_command.add_argument("--dist", type=Path, default=Path("dist"))
    state_command.add_argument("--stale-out", type=Path)
    args = parser.parse_args()
    if args.command == "plan":
        plan(args.channel, args.platforms)
    elif args.command == "set":
        set_version(args.version, bundle_version=args.bundle)
    elif args.command == "version-code":
        print(version_code(args.version, args.run_number))
    elif args.command == "verify":
        verify(args.kind, args.dist)
    elif args.command == "identity":
        if not official_build():
            raise SystemExit("the official identity is for official builds only")
        # Left written: the next command of the step packages it.
        path = Path("ui") / "nsh.json"
        bundle = json.loads(path.read_text("utf-8"))
        bundle.update(official_bundle_patch(args.platform))
        path.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", "utf-8", newline="\n")
    elif args.command == "manifest":
        manifest(args.base_url, args.notes, per_platform=args.per_platform)
    elif args.command == "nightly-state":
        repo = os.environ["GITHUB_REPOSITORY"]
        prev = nightly_plan.fetch_nightly_state(repo)
        new_state, stale = nightly_plan.merge_nightly_state(
            prev, args.base, args.number, args.sha, args.version, args.dist
        )
        (args.dist / "nightly-state.json").write_text(
            json.dumps(new_state, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
            newline="\n",
        )
        if args.stale_out:
            args.stale_out.write_text(
                "\n".join(stale) + ("\n" if stale else ""),
                encoding="utf-8",
                newline="\n",
            )
    else:
        package(args.target)
