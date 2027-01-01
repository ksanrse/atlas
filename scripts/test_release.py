"""Run with: python scripts/test_release.py"""

import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import tomllib
from unittest.mock import patch
import zipfile

import nightly_plan
import release
from release import (
    next_version, nightly_base, nightly_tag, numeric_version, parse_nightly, set_version, version_code, version_tuple,
)



def fake_nsh_package(args, **kwargs):
    """Stand-in for `nsh package` and `hdiutil`, writing the layout NSH writes."""
    command = Path(args[0]).name.lower()
    if command == "hdiutil":
        Path(args[-1]).write_bytes(b"disk image")
        return subprocess.CompletedProcess(args, 0)
    if command not in ("nsh", "nsh.exe"):
        raise AssertionError(f"unexpected command {args}")
    assert args[1:4] == ["package", str(Path("ui").resolve()), "--target"], args
    target = args[args.index("--target") + 1]
    bundle = json.loads(Path("ui/nsh.json").read_text(encoding="utf-8"))
    version = bundle["version"]
    stem = release.output_stem(bundle)
    archive_stem = release.archive_stem(bundle)
    platform = {
        "windows": "windows-x86_64",
        "macos": "macos-aarch64",
        "linux": "linux-x86_64",
    }[target]
    dist = Path("dist")
    dist.mkdir(exist_ok=True)
    app_info = '{"name":"Atlas","id":"com.mundus.atlas","sentinel":"nsh"}'
    updater = (
        '{"id":"com.mundus.atlas","version":"%s","github":"test/atlas","sentinel":"nsh"}'
        % version
    )
    if target == "windows":
        app = dist / stem
        shutil.rmtree(app, ignore_errors=True)
        (app / "nsh" / "assets").mkdir(parents=True)
        (app / f"{stem}.exe").write_bytes(b"nsh executable")
        (app / "dxcompiler.dll").write_bytes(b"nsh dxc")
        (app / "nsh" / "app.json").write_text(app_info, encoding="utf-8")
        (app / "nsh" / "assets" / "nsh-updater.json").write_text(updater, encoding="utf-8")
        with zipfile.ZipFile(dist / f"{stem}.zip", "w", zipfile.ZIP_DEFLATED) as archive:
            archive.write(app / f"{stem}.exe", f"{stem}/{stem}.exe")
        with zipfile.ZipFile(
            dist / f"{archive_stem}-{version}-{platform}.zip", "w", zipfile.ZIP_DEFLATED
        ) as archive:
            for path in sorted(app.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(dist).as_posix())
        # NSH writes an Inno Setup script and, when ISCC is present, its installer.
        (dist / f"{stem}.iss").write_text("inno", encoding="utf-8")
        (dist / f"{stem}-setup.exe").write_bytes(b"inno")
    elif target == "macos":
        assert args[args.index("--arch") + 1] == "arm64", args
        assert args[args.index("--sign") + 1] == "-", args
        app = dist / f"{stem}.app"
        contents = app / "Contents"
        shutil.rmtree(app, ignore_errors=True)
        (contents / "MacOS").mkdir(parents=True)
        (contents / "Resources" / "nsh" / "assets").mkdir(parents=True)
        (contents / "MacOS" / stem).write_bytes(b"nsh executable")
        (contents / "Info.plist").write_text("nsh plist", encoding="utf-8")
        (contents / "Resources" / "nsh" / "app.json").write_text(app_info, encoding="utf-8")
        (contents / "Resources" / "nsh" / "assets" / "nsh-updater.json").write_text(
            updater, encoding="utf-8"
        )
        with tarfile.open(
            dist / f"{archive_stem}-{version}-{platform}.tar.gz", "w:gz"
        ) as archive:
            archive.add(app, arcname=app.name)
    else:
        app = dist / stem
        shutil.rmtree(app, ignore_errors=True)
        (app / "nsh" / "assets").mkdir(parents=True)
        (app / stem).write_bytes(b"nsh executable")
        (app / "nsh" / "app.json").write_text(app_info, encoding="utf-8")
        (app / "nsh" / "assets" / "nsh-updater.json").write_text(updater, encoding="utf-8")
        with tarfile.open(dist / f"{stem}.tar.gz", "w:gz") as archive:
            archive.add(app, arcname=app.name)
        with tarfile.open(
            dist / f"{archive_stem}-{version}-{platform}.tar.gz", "w:gz"
        ) as archive:
            archive.add(app, arcname=app.name)
    return subprocess.CompletedProcess(args, 0)


def test_release():
    scripts = Path(__file__).resolve().parent
    assert next_version("0.1.0", None, True) == "0.1.0"
    assert next_version("0.1.0", "0.1.0", True) == "0.1.1"
    assert next_version("0.1.9", "0.1.9", True) == "0.1.10"
    assert next_version("0.2.0", "0.1.9", True) == "0.2.0"
    assert next_version("1.0.0", "0.2.9", True) == "1.0.0"
    assert next_version("0.1.1", "0.1.0", True) == "0.1.1"  # Retry after a publication failure.
    assert next_version("0.1.1", "0.1.1", False) is None
    for invalid in ["1.2", "v1.2.3", "01.2.3", "1.2.3-rc.1", "1.2.3\n"]:
        try:
            version_tuple(invalid)
        except ValueError:
            pass
        else:
            raise AssertionError(f"Accepted invalid version {invalid!r}")
    try:
        next_version("0.1.0", "0.2.0", True)
    except ValueError:
        pass
    else:
        raise AssertionError("Accepted a version downgrade")

    # A nightly numbers itself on the next patch after the latest published
    # stable, so it sorts above that release. Anything that wants plain numbers
    # (installer, phone) strips the suffix.
    assert nightly_base("0.0.4", "0.0.4") == "0.0.5"
    assert nightly_base("0.0.5", "0.0.4") == "0.0.5"
    assert nightly_base("0.0.4", None) == "0.0.4"
    assert nightly_tag("0.0.5", 1) == "v0.0.5-nightly.1"
    assert numeric_version("0.1.4-nightly.2") == "0.1.4"
    assert numeric_version("0.1.4") == "0.1.4"
    assert nightly_tag("0.1.4", 2) == "v0.1.4-nightly.2"
    assert parse_nightly("v0.1.4-nightly.2") == ((0, 1, 4), 2)
    assert parse_nightly("v0.1.4") is None
    for invalid in ["v0.1.4-nightly.0", "v0.1.4-nightly", "0.1.4-nightly.2", "v0.1-nightly.2"]:
        assert parse_nightly(invalid) is None, invalid
    assert numeric_version("1.2.3-nightly.1") == "1.2.3"
    for invalid in ["1.2", "v1.2.3", "nightly", ""]:
        try:
            numeric_version(invalid)
        except ValueError:
            pass
        else:
            raise AssertionError(f"Accepted invalid numeric version {invalid!r}")
    for number in [0, -1]:
        try:
            nightly_tag("0.1.4", number)
        except ValueError:
            pass
        else:
            raise AssertionError(f"Accepted nightly number {number}")

    # The phone's build number: the version leads, the run number follows, so a
    # rebuilt workflow (whose counter starts over) is still above installed apps.
    assert version_code("0.1.4", 42) == 1_014_042
    assert version_code("0.1.4-nightly.2", 42) == 1_014_042
    assert version_code("0.1.4", 43) > version_code("0.1.4", 42)
    assert version_code("0.1.5", 1) > version_code("0.1.4", 999)
    assert version_code("0.0.4", 1) > 14, "the first builds shipped as 3 and 14"
    assert version_code("0.1.4", 1042) == version_code("0.1.4", 42)  # 999 builds per version
    assert version_code("0.1.4", 42) < 2**31 - 1, "Android versionCode is a signed 32-bit int"
    for run in ["0", "-3", "x"]:
        try:
            version_code("0.1.4", run)
        except ValueError:
            pass
        else:
            raise AssertionError(f"Accepted run number {run!r}")

    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        manifest = '[package]\nname = "atlas"\nversion = "0.1.0"\n\n[dependencies.example]\nversion = "0.1.0"\n'
        lock = 'version = 4\n\n[[package]]\nname = "atlas"\nversion = "0.1.0"\n\n[[package]]\nname = "example"\nversion = "0.1.0"\n'
        (root / "Cargo.toml").write_text(manifest, encoding="utf-8")
        (root / "Cargo.lock").write_text(lock, encoding="utf-8")
        (root / "ui").mkdir()
        (root / "ui" / "nsh.json").write_text(
            json.dumps({"name": "Atlas", "version": "0.1.0", "build": 5}), encoding="utf-8"
        )
        set_version("1.0.0", root)
        parsed = tomllib.loads((root / "Cargo.toml").read_text("utf-8"))
        assert parsed["package"]["version"] == "1.0.0"
        assert parsed["dependencies"]["example"]["version"] == "0.1.0"
        packages = tomllib.loads((root / "Cargo.lock").read_text("utf-8"))["package"]
        assert [p["version"] for p in packages] == ["1.0.0", "0.1.0"]
        # The phone app's own version and build number follow the release: a
        # phone refuses an APK whose build is not above the installed one.
        bundle = json.loads((root / "ui" / "nsh.json").read_text("utf-8"))
        assert bundle["version"] == "1.0.0"
        assert bundle["build"] == 1_000_010
        assert bundle["name"] == "Atlas"
        set_version("1.0.0", root)  # Idempotent across matrix jobs and reruns.
        # A nightly says so in the bundle's own version: two nightlies share the
        # crate's, and only the higher one is offered as an update.
        set_version("1.0.0", root, bundle_version="1.0.0-nightly.3")
        bundle = json.loads((root / "ui" / "nsh.json").read_text("utf-8"))
        assert bundle["version"] == "1.0.0-nightly.3"
        assert bundle["build"] == 1_000_010
        set_version("1.0.0", root, bundle_version="1.0.0")
        for wrong in ["1.0.1", "1.0.0-nightly.0", "1.0.0-rc.1", "nightly"]:
            try:
                set_version("1.0.0", root, bundle_version=wrong)
            except ValueError:
                pass
            else:
                raise AssertionError(f"Accepted bundle version {wrong!r}")
        before = (root / "Cargo.toml").read_bytes()
        (root / "Cargo.lock").write_text('version = 4\n', encoding="utf-8")
        try:
            set_version("2.0.0", root)
        except ValueError:
            pass
        else:
            raise AssertionError("Accepted a missing application lock entry")
        assert (root / "Cargo.toml").read_bytes() == before

    # Exercise actual Git trees: no changes, empty commits, new work and manual bumps.
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        repo = root / "repo"
        repo.mkdir()
        previous_cwd = Path.cwd()
        os.chdir(repo)
        try:
            def git(*args):
                return subprocess.check_output(["git", *args], text=True, stderr=subprocess.PIPE).strip()

            git("init")
            git("config", "user.name", "Release test")
            git("config", "user.email", "release-test@example.invalid")
            git("config", "core.hooksPath", str(root / "no-hooks"))
            git("config", "commit.gpgsign", "false")
            Path("Cargo.toml").write_text(manifest, encoding="utf-8")
            Path("Cargo.lock").write_text(lock, encoding="utf-8")
            # The packaged app's own metadata: the archives carry it beside the
            # executable, and the update manifest reads its version.
            Path("ui").mkdir()
            Path("ui/nsh.json").write_text(json.dumps({
                "name": "Atlas", "id": "com.mundus.atlas", "version": "1.0.0", "build": 1_000_000,
                "updater": {
                    "github": "test/atlas",
                    "channels": {"beta": "https://example.invalid/nightly/latest.json"},
                    "publicKey": "kWtdtixa7w/DEba5C5+fC5pSgUstdDOI0jRdt8zUDIc=",
                },
            }), encoding="utf-8")
            git("add", ".")
            git("commit", "-m", "initial")
            real_run = release.run

            def planned(tags, channel="stable", platforms="auto", nightly_state=None):
                output = root / "output"
                output.write_text("", encoding="utf-8")
                pages = [[{"tag_name": tag, "draft": False, "prerelease": False} for tag in tags]]
                with patch.dict(os.environ, {"GITHUB_OUTPUT": str(output), "GITHUB_REPOSITORY": "test/repo"}), patch.object(
                    release, "run", side_effect=lambda *args: json.dumps(pages) if args[0] == "gh" else real_run(*args)
                ), patch.object(nightly_plan, "fetch_nightly_state", return_value=nightly_state):
                    release.plan(channel, platforms)
                return dict(line.split("=", 1) for line in output.read_text("utf-8").splitlines())

            assert planned([])["version"] == "0.1.0"
            assert planned([], "nightly")["tag"] == "v0.1.0-nightly.1"
            assert planned([], "nightly")["prerelease"] == "true"
            try:
                planned([], "weekly")
            except ValueError:
                pass
            else:
                raise AssertionError("Accepted an unknown release channel")
            git("tag", "v0.1.0")
            assert planned(["v0.1.0"])["release"] == "false"
            git("commit", "--allow-empty", "-m", "empty")
            assert planned(["v0.1.0"])["release"] == "false"
            Path("change.txt").write_text("new work", encoding="utf-8")
            git("add", ".")
            git("commit", "-m", "change")
            result = planned(["v0.1.0"])
            assert result["version"] == "0.1.1"
            assert result["sha"] == git("rev-parse", "HEAD")
            set_version("1.0.0")
            git("add", ".")
            git("commit", "-m", "manual major bump")
            assert planned(["v0.1.0"])["version"] == "1.0.0"
            git("tag", "v1.0.0")
            # A tag without a published release must retry the same version.
            assert planned(["v0.1.0"])["version"] == "1.0.0"
            assert planned(["v0.1.0", "v1.0.0"])["release"] == "false"

            # A nightly numbers itself on the next patch after the published
            # stable, from the last nightly tag, and never moves the version
            # on the branch. Older 1.0.0-nightly tags are left alone.
            git("tag", "v1.0.0-nightly.1")
            assert planned(["v0.1.0", "v1.0.0"])["release"] == "false"
            result = planned(["v0.1.0", "v1.0.0"], "nightly")
            assert result["tag"] == "" and result["release"] == "false", "No changes, no nightly"
            Path("change.txt").write_text("nightly work", encoding="utf-8")
            git("add", ".")
            git("commit", "-m", "nightly work")
            result = planned(["v0.1.0", "v1.0.0"], "nightly")
            assert result["tag"] == "v1.0.1-nightly.1", result
            assert result["version"] == "1.0.1"
            assert result["previous_tag"] == "v1.0.0-nightly.1"
            assert result["prerelease"] == "true"
            assert tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"] == "1.0.0"
            # A crate version already ahead of that patch is kept; numbering
            # restarts because the base moved.
            set_version("1.1.0")
            git("add", ".")
            git("commit", "-m", "crate version 1.1.0")
            assert planned([], "nightly")["tag"] == "v1.1.0-nightly.1"
            assert planned([], "stable")["version"] == "1.1.0"

            # Publish against a local bare remote, including retry and concurrent work.
            Path("scripts").mkdir()
            shutil.copy2(scripts / "release.py", "scripts/release.py")
            shutil.copy2(scripts / "nightly_plan.py", "scripts/nightly_plan.py")
            # The version commit stages the changelog the stable release wrote.
            Path("CHANGELOG.md").write_text("# Changelog\n", encoding="utf-8")
            Path("CHANGELOG.ru.md").write_text("# Changelog\n", encoding="utf-8")
            Path("changelog/unreleased").mkdir(parents=True)
            git("add", ".")
            git("commit", "-m", "release script")
            remote = root / "remote.git"
            git("init", "--bare", str(remote))
            git("remote", "add", "origin", str(remote))
            git("push", "origin", "HEAD:refs/heads/main", "--tags")
            source = git("rev-parse", "HEAD")
            bash = shutil.which("bash") or "C:/Program Files/Git/bin/bash.exe"
            environment = dict(os.environ, DEFAULT_BRANCH="main", SOURCE_SHA=source, RELEASE_VERSION="1.0.1")

            def publish():
                return subprocess.run(
                    [bash, str(scripts / "publish-version.sh")], env=environment,
                    text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                )

            result = publish()
            assert result.returncode == 0, result.stdout + result.stderr
            released = git("rev-parse", "v1.0.1")
            assert git("rev-parse", "origin/main") == released
            assert git("rev-parse", "HEAD^") == source
            assert tomllib.loads(Path("Cargo.toml").read_text("utf-8"))["package"]["version"] == "1.0.1"
            git("checkout", "--detach", source)
            result = publish()  # Original SOURCE_SHA, as with GitHub's rerun-failed-jobs.
            assert result.returncode == 0, result.stdout + result.stderr
            assert git("rev-parse", "origin/main") == released
            git("restore", "--staged", "--worktree", ".")
            git("checkout", "--detach", released)
            Path("change.txt").write_text("concurrent work", encoding="utf-8")
            git("add", ".")
            git("commit", "-m", "concurrent work")
            concurrent = git("rev-parse", "HEAD")
            git("push", "origin", "HEAD:refs/heads/main")
            git("checkout", "--detach", released)
            environment.update(SOURCE_SHA=released, RELEASE_VERSION="1.0.2")
            result = publish()
            assert result.returncode != 0
            assert "Default branch changed" in result.stderr
            assert git("rev-parse", "origin/main") == concurrent
            assert not git("tag", "--list", "v1.0.2")

            # `nsh package` writes the app and its resources; release.py only
            # renames the update archive to the lower-case name an installed
            # copy expects and builds the disk image.
            commands = {
                "x86_64-pc-windows-msvc": [
                    "nsh", "package", str(Path("ui").resolve()), "--target", "windows", "-o", "dist",
                ],
                "x86_64-unknown-linux-gnu": [
                    "nsh", "package", str(Path("ui").resolve()), "--target", "linux", "-o", "dist",
                ],
                "aarch64-apple-darwin": [
                    "nsh", "package", str(Path("ui").resolve()), "--target", "macos", "--arch", "arm64",
                    "--sign", "-", "-o", "dist",
                ],
            }
            for target in commands:
                with patch.object(release.subprocess, "run", side_effect=fake_nsh_package) as invoke:
                    release.package(target)
                calls = [call.args[0] for call in invoke.call_args_list]
                assert calls[0] == commands[target], calls
                assert all(call[0] == "nsh" or call[0] == "hdiutil" for call in calls), calls
                assert not any(call[0] == "codesign" for call in calls), calls
                stem = f"dist/atlas-1.0.2-{release.PLATFORMS[target]}"
                names = {path.name for path in Path("dist").iterdir()}
                if "windows" in target:
                    assert "Atlas-1.0.2-windows-x86_64.zip" not in names, names
                    assert "Atlas.zip" not in names, names
                    assert "Atlas.iss" not in names, names
                    assert "Atlas-setup.exe" not in names, names
                    assert (Path("dist") / "Atlas" / "Atlas.exe").is_file()
                    with zipfile.ZipFile(stem + ".zip") as archive:
                        assert archive.read("Atlas/Atlas.exe") == b"nsh executable"
                        config = json.loads(archive.read("Atlas/nsh/assets/nsh-updater.json"))
                        assert json.loads(archive.read("Atlas/nsh/app.json")) == {
                            "name": "Atlas", "id": "com.mundus.atlas", "sentinel": "nsh",
                        }
                        assert config["version"] == "1.0.2"
                        assert config["github"] == "test/atlas"
                        assert config["sentinel"] == "nsh"
                else:
                    assert f"Atlas-1.0.2-{release.PLATFORMS[target]}.tar.gz" not in names, names
                    if "apple" in target:
                        assert "Atlas-image" not in names, names
                        assert any("Atlas-1.0.2.dmg" in call[-1] for call in calls), calls
                    else:
                        assert "Atlas.tar.gz" not in names, names
                    with tarfile.open(stem + ".tar.gz") as archive:
                        executable = (
                            "Atlas.app/Contents/MacOS/Atlas" if "apple" in target
                            else "Atlas/Atlas"
                        )
                        assert archive.extractfile(executable).read() == b"nsh executable"
                        if "apple" in target:
                            assert archive.extractfile("Atlas.app/Contents/Info.plist").read() == b"nsh plist"
                            config = json.loads(archive.extractfile(
                                "Atlas.app/Contents/Resources/nsh/assets/nsh-updater.json"
                            ).read())
                            assert config["version"] == "1.0.2"
                            assert config["sentinel"] == "nsh"
                assert any(release.UPDATE_ARCHIVE.fullmatch(path.name) for path in Path("dist").iterdir())

            # The manifest names every archive, including Android APK when present,
            # while ignoring the plain download name `Atlas.apk`.
            (Path("dist") / "Atlas.apk").write_bytes(b"apk")
            (Path("dist") / "atlas-1.0.2-android-aarch64.apk").write_bytes(b"apk")
            with patch.dict(os.environ, {"ATLAS_UPDATE_SECRET": "not a real key"}), \
                    patch.object(release, "run") as manifest_run:
                release.manifest("https://example.invalid/releases/download/v1.0.2")
            arguments = manifest_run.call_args.args
            assert arguments[:2] == ("nsh", "update-manifest")
            assert arguments[-4:] == ("--base-url", "https://example.invalid/releases/download/v1.0.2/", "-o", "dist")
            # One manifest serves both channels and the 0.1.0 updater: a channel
            # stamp would let only that channel's apps take it (#8402).
            assert "--channel" not in arguments, arguments
            archives = arguments[2:arguments.index("--entry")]
            assert len(archives) == 4, archives
            assert any(name.endswith("atlas-1.0.2-android-aarch64.apk") for name in archives), archives
            assert not any(Path(name).name == "Atlas.apk" for name in archives), archives
            assert all(release.UPDATE_ARCHIVE.fullmatch(Path(name).name) for name in archives)
            assert release.UPDATE_ARCHIVE.fullmatch("atlas-1.0.2-nightly.1-android-aarch64.apk")
            (Path("dist") / "Atlas.apk").unlink()
            (Path("dist") / "atlas-1.0.2-android-aarch64.apk").unlink()
            with patch.dict(os.environ, {"ATLAS_UPDATE_SECRET": ""}):
                try:
                    release.manifest("https://example.invalid/")
                except SystemExit:
                    pass
                else:
                    raise AssertionError("Signed a manifest without a key")

            # A nightly archive is named after the bundle's version, which
            # `nsh update-manifest` requires, not the crate's plain numbers.
            set_version("1.0.2", bundle_version="1.0.2-nightly.1")
            for stale in Path("dist").glob("atlas-*"):
                stale.unlink()
            for target in commands:
                with patch.object(release.subprocess, "run", side_effect=fake_nsh_package) as invoke:
                    release.package(target)
                calls = [call.args[0] for call in invoke.call_args_list]
                platform = release.PLATFORMS[target]
                extension = ".zip" if "windows" in target else ".tar.gz"
                archive = Path("dist") / f"atlas-1.0.2-nightly.1-{platform}{extension}"
                assert archive.is_file(), archive
                assert release.UPDATE_ARCHIVE.fullmatch(archive.name)
                names = {path.name for path in Path("dist").iterdir()}
                crate_named = f"atlas-1.0.2-{platform}{extension}"
                assert crate_named not in names, names
                assert f"Atlas-1.0.2-nightly.1-{platform}{extension}" not in names, names
                if "apple" in target:
                    # The version on the disk image is the bundle's, nightly
                    # suffix included, so two downloads never share a name.
                    assert any("Atlas-1.0.2-nightly.1.dmg" in call[-1] for call in calls), calls
        finally:
            os.chdir(previous_cwd)
    print("Release version checks passed")


def test_official_identity_is_temporary_and_verified():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        (root / "ui").mkdir()
        path = root / "ui" / "nsh.json"
        path.write_text('{"name": "Atlas Dev", "id": "com.mundus.atlas.dev"}', encoding="utf-8")
        before = path.read_bytes()
        with release.official_identity(root):
            bundle = json.loads(path.read_text("utf-8"))
            assert bundle["id"] == "com.mundus.atlas" and bundle["updater"]["publicKey"], bundle
        assert path.read_bytes() == before

        def app(mark, app_id):
            dist = root / "dist"
            shutil.rmtree(dist, ignore_errors=True)
            contents = dist / "Atlas.app" / "Contents"
            (contents / "MacOS").mkdir(parents=True)
            (contents / "Resources" / "nsh").mkdir(parents=True)
            (contents / "MacOS" / "atlas").write_bytes(b"code " + mark + b" code")
            (contents / "Resources" / "nsh" / "app.json").write_text(json.dumps({"id": app_id}))
            return dist

        official = app(release.OFFICIAL_MARK, "com.mundus.atlas")
        release.verify("official", official)
        for kind, mark, app_id in [
            ("unofficial", release.OFFICIAL_MARK, "com.mundus.atlas"),
            ("official", release.UNOFFICIAL_MARK, "com.mundus.atlas"),
            ("official", release.OFFICIAL_MARK, "com.mundus.atlas.dev"),
            ("official", b"", "com.mundus.atlas"),
        ]:
            try:
                release.verify(kind, app(mark, app_id))
            except SystemExit:
                continue
            raise AssertionError(f"{kind} accepted {mark} {app_id}")


def test_disk_image_retries():
    busy = subprocess.CalledProcessError(1, "hdiutil", stderr="hdiutil: create failed - Resource busy")
    pauses = list(release.DISK_IMAGE_PAUSES)
    with tempfile.TemporaryDirectory() as directory:
        target = Path(directory) / "Atlas.dmg"
        # A busy image is tried again, and the half-written file goes first.
        target.write_bytes(b"half")
        with patch.object(release.subprocess, "run", side_effect=[busy, busy, None]) as run, \
                patch.object(release.time, "sleep") as sleep, \
                patch.object(release.sys, "stderr", io.StringIO()) as log:
            release.create_disk_image(Path("image"), target)
        assert run.call_count == 3
        assert [call.args[0] for call in sleep.call_args_list] == pauses[:2]
        assert log.getvalue().count("Resource busy") == 2
        assert not target.exists()
        # A failure that never clears still fails the build.
        with patch.object(release.subprocess, "run", side_effect=busy) as run, \
                patch.object(release.time, "sleep"), \
                patch.object(release.sys, "stderr", io.StringIO()):
            try:
                release.create_disk_image(Path("image"), target)
            except subprocess.CalledProcessError:
                pass
            else:
                raise AssertionError("Swallowed a disk image that was never made")
        assert run.call_count == len(pauses) + 1
    print("Disk image retry checks passed")


def test_disk_image_size_is_stated():
    with tempfile.TemporaryDirectory() as directory:
        elsewhere = Path(directory) / "elsewhere"
        elsewhere.mkdir()
        (elsewhere / "big").write_bytes(b"x" * 4_000_000)
        source = Path(directory) / "image"
        (source / "Atlas.app").mkdir(parents=True)
        (source / "Atlas.app" / "atlas").write_bytes(b"x" * 1_024_000)
        (source / "Applications").symlink_to(elsewhere)
        # A quarter on top and the spare room; what a shortcut points at is not packed.
        expected = 1250 + release.DISK_IMAGE_SPARE_KB
        assert release.disk_image_kilobytes(source) == expected
        with patch.object(release.subprocess, "run") as run:
            release.create_disk_image(source, Path(directory) / "Atlas.dmg")
        command = run.call_args.args[0]
        assert command[command.index("-size") + 1] == f"{expected}k"
    print("Disk image size checks passed")


def test_smart_nightly_routing_and_state():
    # File classifier isolates Android, Windows, macOS, desktop-shared, docs/tests, and fail-open shared files.
    assert nightly_plan.classify_file("ui/Mobile.tsx") == {"android"}
    assert nightly_plan.classify_file("ui/mobile-store.ts") == {"android"}
    assert nightly_plan.classify_file("mobile-engine/src/lib.rs") == {"android"}
    assert nightly_plan.classify_file("assets/app-icon/android-foreground.svg") == {"android"}
    assert nightly_plan.classify_file("windows/atlas.rc") == {"windows"}
    assert nightly_plan.classify_file("scripts/atlas.nsi") == {"windows"}
    assert nightly_plan.classify_file("src/native_menu/macos.rs") == {"macos"}
    assert nightly_plan.classify_file("assets/app-icon/Atlas.icon/icon.json") == {"macos"}
    assert nightly_plan.classify_file("src/app.rs") == {"windows", "macos"}
    assert nightly_plan.classify_file("ui/shell.tsx") == {"windows", "macos"}
    assert nightly_plan.classify_file("ui/notes.tsx") == {"windows", "macos", "android"}
    assert nightly_plan.classify_file("README.md") == set()
    assert nightly_plan.classify_file("ui/mobile-notes.test.tsx") == set()
    assert nightly_plan.classify_file("scripts/test_release.py") == set()

    # Auto selection inspects each platform against its own last-built SHA.
    state = {
        "base": "0.1.1",
        "number": 7,
        "platforms": {
            "windows-x86_64": {"sha": "sha-win", "version": "0.1.1-nightly.7", "assets": ["atlas-0.1.1-nightly.7-windows-x86_64.zip"]},
            "macos-aarch64": {"sha": "sha-mac", "version": "0.1.1-nightly.7", "assets": ["atlas-0.1.1-nightly.7-macos-aarch64.tar.gz"]},
            "android-aarch64": {"sha": "sha-and", "version": "0.1.1-nightly.7", "assets": ["atlas-0.1.1-nightly.7-android-aarch64.apk"]},
        },
    }
    diffs = {
        "sha-win": ["ui/mobile-store.ts"],
        "sha-mac": ["ui/mobile-store.ts"],
        "sha-and": ["ui/mobile-store.ts"],
    }
    assert nightly_plan.select_platforms("auto", state, None, diff_fn=diffs.get) == ["android"]
    assert nightly_plan.select_platforms("windows", state, None, diff_fn=lambda _: []) == ["windows"]
    assert nightly_plan.select_platforms("all", state, None, diff_fn=lambda _: []) == ["windows", "macos", "android"]
    assert nightly_plan.desktop_matrix_for(["android"]) == []
    assert [row["target"] for row in nightly_plan.desktop_matrix_for(["windows"])] == ["x86_64-pc-windows-msvc"]

    # State merge preserves untouched platforms and flags only superseded assets of rebuilt platforms.
    with tempfile.TemporaryDirectory() as directory:
        dist = Path(directory)
        (dist / "atlas-0.1.1-nightly.8-android-aarch64.apk").write_bytes(b"apk")
        new_state, stale = nightly_plan.merge_nightly_state(
            state, "0.1.1", 8, "sha-head", "0.1.1-nightly.8", dist
        )
        assert new_state["number"] == 8
        assert new_state["platforms"]["windows-x86_64"]["version"] == "0.1.1-nightly.7"
        assert new_state["platforms"]["android-aarch64"]["version"] == "0.1.1-nightly.8"
        assert stale == ["atlas-0.1.1-nightly.7-android-aarch64.apk"], stale

        # Per-platform official identity points beta at `latest-<platform>.json`.
        patch_and = release.official_bundle_patch("android-aarch64")
        assert patch_and["updater"]["channels"]["beta"].endswith("/nightly/latest-android-aarch64.json")

        # Per-platform manifest signs both `latest.json` and `latest-<platform>.json`.
        root = Path(directory) / "root"
        (root / "ui").mkdir(parents=True)
        (root / "ui" / "nsh.json").write_text('{"name": "Atlas", "id": "com.mundus.atlas.dev"}', encoding="utf-8")

        def fake_manifest_run(*args):
            out = Path(args[args.index("-o") + 1])
            (out / "latest.json").write_text("{}", encoding="utf-8")
            (out / "latest.json.sig").write_text("sig", encoding="utf-8")
            return ""

        with patch.dict(os.environ, {"ATLAS_UPDATE_SECRET": "not a real key"}), \
                patch.object(release, "run", side_effect=fake_manifest_run):
            release.manifest("https://example.invalid/releases/download/nightly", dist=dist, root=root, per_platform=True)
        assert (dist / "latest.json").is_file()
        assert (dist / "latest-android-aarch64.json").is_file()
        assert (dist / "latest-android-aarch64.json.sig").is_file()
    print("Smart nightly routing checks passed")


if __name__ == "__main__":
    test_release()
    test_disk_image_retries()
    test_disk_image_size_is_stated()
    test_official_identity_is_temporary_and_verified()
    test_smart_nightly_routing_and_state()
