"""Nightly release versioning and archives (Python 3.11+, standard library only)."""

import argparse
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import tomllib
import zipfile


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
    r"(?:-nightly\.[1-9][0-9]*)?-(?:windows|macos|linux)-(?:x86_64|aarch64|arm64)"
    r"\.(?:zip|tar\.gz)$"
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


def plan(channel="stable"):
    """Plan one release: nightly is a trial build, stable is the release a person asks for."""
    if channel not in ("stable", "nightly"):
        raise ValueError(f"Unknown release channel {channel!r}")
    current = tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"]
    sha = run("git", "rev-parse", "HEAD")
    if channel == "nightly":
        # A nightly never writes the version on the branch. It numbers itself
        # on the next patch after the latest published stable so the trial
        # sorts above what people already have, and restarts at 1 when that
        # base moves. Existing tags are left alone.
        previous_tag = last_nightly()
        published = published_stable_tag()
        changed = changes_since(previous_tag or published)
        version = nightly_base(current, published[1:] if published else None)
        prerelease = True
        number = (
            parse_nightly(previous_tag)[1] + 1
            if previous_tag and parse_nightly(previous_tag)[0] == version_tuple(version)
            else 1
        )
        tag = nightly_tag(version, number) if changed else ""
    else:
        previous_tag = published_stable_tag()
        changed = changes_since(previous_tag)
        version = next_version(current, previous_tag[1:] if previous_tag else None, changed)
        prerelease = False
        tag = f"v{version}" if version else ""
    values = {
        "channel": channel, "sha": sha, "version": version or "", "tag": tag,
        "release": str(tag != "").lower(), "prerelease": str(prerelease).lower(),
        "previous_tag": previous_tag or "",
    }
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        for key, value in values.items():
            print(f"{key}={value}", file=output)
    print(f"Release {tag}" if tag else f"No changes since {previous_tag or 'the first release'}")


def bundle_metadata(root=Path(".")):
    """`ui/nsh.json`: the app's id, name, version and the source of its updates."""
    return json.loads((root / "ui" / "nsh.json").read_text("utf-8"))


def write_resources(resources, bundle):
    """The two files a packaged Atlas keeps beside its executable.

    `nsh/app.json` names the app, and `nsh/assets/nsh-updater.json` says where
    its updates come from: `nsh/updater` reads the second one at run time, and
    the installer compares it byte for byte with the one it was given before it
    replaces anything, so an update meant for another build is refused.
    """
    nsh = resources / "nsh"
    (nsh / "assets").mkdir(parents=True, exist_ok=True)
    (nsh / "app.json").write_text(
        json.dumps({"id": bundle["id"]}), encoding="utf-8", newline="\n",
    )
    updater = bundle.get("updater")
    if not updater:
        return
    config = {
        "id": bundle["id"], "name": bundle["name"],
        "version": bundle["version"], "build": bundle.get("build", 1),
        **updater,
    }
    (nsh / "assets" / "nsh-updater.json").write_text(
        json.dumps(config, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8", newline="\n",
    )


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


def package(target):
    version = tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"]
    version_tuple(version)
    dist = Path("dist")
    dist.mkdir(exist_ok=True)
    bundle = bundle_metadata()
    archive_version = bundle["version"]
    if not UPDATE_VERSION.fullmatch(archive_version) or numeric_version(archive_version) != version:
        raise ValueError(f"Expected a bundle version of {version}, got {archive_version!r}")
    # The archive's name is what `nsh update-manifest` reads: the version the
    # app carries, including a nightly suffix.
    name = f"atlas-{archive_version}-{PLATFORMS[target]}"
    binary = Path("target") / target / "release" / ("atlas.exe" if "windows" in target else "atlas")
    if "windows" in target:
        # One directory on top, as an update archive wants it: the executable
        # with the resources beside it, exactly as they sit once installed.
        app = dist / "Atlas"
        shutil.rmtree(app, ignore_errors=True)
        app.mkdir(parents=True)
        shutil.copy2(binary, app / "atlas.exe")
        write_resources(app, bundle)
        with zipfile.ZipFile(dist / f"{name}.zip", "w", zipfile.ZIP_DEFLATED) as archive:
            for path in sorted(app.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(dist).as_posix())
        # `dist/Atlas` stays: the Windows installer packs the same tree, so the
        # executable and the resources arrive in one piece.
    elif "apple" in target:
        app = dist / "Atlas.app"
        contents = app / "Contents"
        (contents / "MacOS").mkdir(parents=True, exist_ok=True)
        executable = contents / "MacOS" / "atlas"
        shutil.copy2(binary, executable)
        executable.chmod(0o755)
        # CFBundleIconFile + Contents/Resources/atlas.icns — without them the
        # app shows the generic blank icon. windows/app-icon.png is already
        # squircle-masked full-canvas art, so sips + iconutil suffice.
        iconset = dist / "atlas.iconset"
        iconset.mkdir(exist_ok=True)
        for size in (16, 32, 128, 256, 512):
            for scale, pixels in ((1, size), (2, size * 2)):
                icon_name = f"icon_{size}x{size}{'@2x' if scale == 2 else ''}.png"
                subprocess.run(
                    ["sips", "-z", str(pixels), str(pixels), "windows/app-icon.png",
                     "--out", str(iconset / icon_name)],
                    check=True, capture_output=True,
                )
        resources = contents / "Resources"
        resources.mkdir(exist_ok=True)
        # Before the signature: a resource added afterwards leaves the bundle
        # signed over files it no longer holds.
        write_resources(resources, bundle)
        subprocess.run(
            ["iconutil", "-c", "icns", str(iconset), "-o", str(resources / "atlas.icns")],
            check=True,
        )
        shutil.rmtree(iconset)
        with (contents / "Info.plist").open("wb") as plist:
            plistlib.dump({
                "CFBundleName": "Atlas", "CFBundleDisplayName": "Atlas",
                "CFBundleIdentifier": "com.mundus.atlas",
                "CFBundleExecutable": "atlas", "CFBundlePackageType": "APPL",
                "CFBundleIconFile": "atlas",
                "CFBundleShortVersionString": version, "CFBundleVersion": version,
                "NSHumanReadableCopyright": "Сделано ksanrse",
                "NSHighResolutionCapable": True,
                # macOS asks for the microphone only when the bundle says why
                # it wants it: without the key the journal's recorder is
                # refused and no voice note can be made.
                "NSMicrophoneUsageDescription": "Atlas записывает голосовые заметки в дневник.",
            }, plist)
        subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(app)], check=True)
        with tarfile.open(dist / f"{name}.tar.gz", "w:gz") as archive:
            archive.add(app, arcname=app.name)
        # The disk image is what a person downloads and drags to Applications:
        # a tarball of a bundle hides that the bundle is the app. The image
        # holds the app beside a shortcut to /Applications, so the drag has an
        # obvious place to go and the install is one gesture. Its name says
        # what it is and which version it carries, while the `.tar.gz` beside
        # it keeps the `<name>-<version>-<os>-<arch>` form that
        # `nsh update-manifest` reads.
        image = dist / "Atlas-image"
        shutil.rmtree(image, ignore_errors=True)
        shutil.copytree(app, image / app.name, symlinks=True)
        (image / "Applications").symlink_to("/Applications")
        create_disk_image(image, dist / f"Atlas-{archive_version}.dmg")
        shutil.rmtree(image)
    else:
        # As on Windows: one directory, the executable and the resources in it.
        app = dist / "Atlas"
        shutil.rmtree(app, ignore_errors=True)
        app.mkdir(parents=True)
        shutil.copy2(binary, app / "atlas")
        write_resources(app, bundle)
        with tarfile.open(dist / f"{name}.tar.gz", "w:gz") as archive:
            archive.add(app, arcname=app.name)
        shutil.rmtree(app)


def update_archives(dist=Path("dist")):
    """The archives a person's updater downloads: the ones the manifest lists."""
    return sorted(
        path for path in dist.glob("atlas-*")
        if path.is_file() and UPDATE_ARCHIVE.fullmatch(path.name)
    )


def manifest(base_url, notes=None, dist=Path("dist"), root=Path(".")):
    """Write and sign `latest.json` for the archives in `dist`.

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
    with tempfile.TemporaryDirectory() as scratch:
        key_path = Path(scratch) / "update.secret"
        key_path.write_text(key + "\n", encoding="utf-8")
        key_path.chmod(0o600)
        run(
            "nsh", "update-manifest", *map(str, archives),
            "--entry", str(root / "ui"),
            "--key", str(key_path),
            *(["--notes", str(notes)] if notes else []),
            "--base-url", base_url if base_url.endswith("/") else base_url + "/",
            "-o", str(dist),
        )
    print(f"Signed {dist / 'latest.json'} for {', '.join(path.name for path in archives)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("plan").add_argument(
        "--channel", choices=["stable", "nightly"], default=os.environ.get("RELEASE_CHANNEL", "stable"),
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
    args = parser.parse_args()
    if args.command == "plan":
        plan(args.channel)
    elif args.command == "set":
        set_version(args.version, bundle_version=args.bundle)
    elif args.command == "version-code":
        print(version_code(args.version, args.run_number))
    elif args.command == "manifest":
        manifest(args.base_url, args.notes)
    else:
        package(args.target)
