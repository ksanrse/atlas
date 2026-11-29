"""Nightly release versioning and archives (Python 3.11+, standard library only)."""

import argparse
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import tarfile
import tomllib
import zipfile


def run(*args):
    return subprocess.check_output(args, text=True).strip()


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


def set_version(version, root=Path(".")):
    version_tuple(version)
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
        bundle["version"] = version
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
        # A nightly never touches the version on the branch: it numbers itself
        # beside the crate's version and restarts at 1 when that version moves.
        previous_tag = last_nightly()
        changed = changes_since(previous_tag)
        version, prerelease = current, True
        number = parse_nightly(previous_tag)[1] + 1 if previous_tag and parse_nightly(previous_tag)[0] == version_tuple(current) else 1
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


def package(target):
    version = tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"]
    version_tuple(version)
    dist = Path("dist")
    dist.mkdir(exist_ok=True)
    name = f"atlas-{version}-{target}"
    binary = Path("target") / target / "release" / ("atlas.exe" if "windows" in target else "atlas")
    if "windows" in target:
        with zipfile.ZipFile(dist / f"{name}.zip", "w", zipfile.ZIP_DEFLATED) as archive:
            archive.write(binary, binary.name)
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
                "NSHighResolutionCapable": True,
            }, plist)
        subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(app)], check=True)
        with tarfile.open(dist / f"{name}.tar.gz", "w:gz") as archive:
            archive.add(app, arcname=app.name)
        # The disk image is what a person downloads and drags to Applications:
        # a tarball of a bundle hides that the bundle is the app. The image
        # holds the app beside a shortcut to /Applications, so the drag has an
        # obvious place to go and the install is one gesture.
        image = dist / "Atlas-image"
        shutil.rmtree(image, ignore_errors=True)
        shutil.copytree(app, image / app.name, symlinks=True)
        (image / "Applications").symlink_to("/Applications")
        subprocess.run(
            ["hdiutil", "create", "-volname", "Atlas", "-srcfolder", str(image),
             "-ov", "-format", "UDZO", str(dist / f"{name}.dmg")],
            check=True, capture_output=True,
        )
        shutil.rmtree(image)
    else:
        with tarfile.open(dist / f"{name}.tar.gz", "w:gz") as archive:
            archive.add(binary, arcname=binary.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("plan").add_argument(
        "--channel", choices=["stable", "nightly"], default=os.environ.get("RELEASE_CHANNEL", "stable"),
    )
    commands.add_parser("set").add_argument("version")
    version_code_command = commands.add_parser("version-code")
    version_code_command.add_argument("version")
    version_code_command.add_argument("run_number")
    commands.add_parser("package").add_argument("target", choices=[
        "x86_64-pc-windows-msvc", "x86_64-unknown-linux-gnu", "aarch64-apple-darwin",
    ])
    args = parser.parse_args()
    if args.command == "plan":
        plan(args.channel)
    elif args.command == "set":
        set_version(args.version)
    elif args.command == "version-code":
        print(version_code(args.version, args.run_number))
    else:
        package(args.target)
