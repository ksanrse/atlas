<div align="center">

# Atlas

A native journal, notes, and tasks app for [Mundus](https://github.com/ksanrse/mundus).

![release](https://shieldcn.dev/github/ksanrse/atlas/release.svg?variant=secondary&size=sm)
![ci](https://shieldcn.dev/github/ksanrse/atlas/ci.svg?variant=secondary&size=sm)
![rust](https://shieldcn.dev/badge/rust-stable-black.svg?variant=secondary&size=sm&logo=rust)
![gpui](https://shieldcn.dev/badge/ui-GPUI%20%2B%20NSH-black.svg?variant=secondary&size=sm&logo=false)

</div>

---

## Overview

Atlas is a client app. It keeps no database of its own. It reads and writes all data through the local Mundus Engine API, and the Engine owns storage, the OS, and sync.

- **Journal.** A stream of entries.
- **Notes and tasks.** Over the same Mundus data.
- **Native UI.** Rust and GPUI, with screens written in TSX through NSH.

## Download

Every build is on [GitHub Releases](https://github.com/ksanrse/atlas/releases):

- **Windows x86_64:** `Atlas-Setup-<version>.exe` (an installer) and the same
  program as a ZIP holding `atlas.exe`.
- **macOS Apple Silicon:** `Atlas-<version>.dmg` with `Atlas.app` to drag into
  Applications, and the same bundle in a `.tar.gz`.
- **Android:** an APK.

There are two channels. **Nightly builds** (`vX.Y.Z-nightly.N`) are trial builds:
they come out on their own every night, they are marked as a prerelease, and they
never take the "Latest" badge. A **release** (`vX.Y.Z`) is the build to install
on purpose, and a person publishes it by hand. A nightly arrives as an update only
when the trial channel is chosen in Settings. That channel carries releases too:
whichever build is the newest arrives.

Atlas needs a running Mundus Engine. Without one it opens with an empty journal
and saves nothing, because there is nowhere to write. Start the Engine first (see
[Development](#development)), then open Atlas.

## Installing

Atlas has no paid signing certificate, and it is not notarized by Apple. Windows
and macOS therefore warn about a program they cannot vouch for. The warning is
about the missing certificate, not about the download being wrong: the steps
below are the whole of it, and the app is the same one CI built from the tag on
the release page.

If you would rather check the file first, the release carries `SHA256SUMS.txt`:
compare it with `shasum -a 256 <file>` on macOS or
`certutil -hashfile <file> SHA256` on Windows.

### Windows

1. Download `Atlas-Setup-<version>.exe` and run it.
2. Windows shows a blue **Windows protected your PC** box. Click **More info**,
   then **Run anyway**.
3. The installer needs no administrator rights: it writes to
   `%LOCALAPPDATA%\Atlas`, a folder of your own. Atlas appears in the Start menu
   and on the desktop.

The ZIP works the same way: unzip it, run `atlas.exe`, and answer the same
**More info → Run anyway** on the first launch.

Atlas updates itself: **Настройки → Обновления** checks for a newer build,
downloads it, verifies its signature and replaces the app when it restarts. An
install under `Program Files` cannot be replaced that way, and the app then
offers the download page instead.

### macOS (Apple Silicon)

The bundle is ad-hoc signed — signed by the build itself rather than by an Apple
Developer identity — and not notarized, so Gatekeeper stops the first launch.

1. Download `Atlas-<version>.dmg`, open it, and drag **Atlas** onto the
   **Applications** folder in the window that opens.
2. Open **Applications**, right-click **Atlas**, choose **Open**, then **Open**
   again in the dialog. macOS remembers the answer.
3. If the dialog has no **Open** button, go to **System Settings → Privacy &
   Security**, scroll to the bottom, and click **Open Anyway** next to the note
   about Atlas. Then open the app again.

If macOS says Atlas "is damaged and can't be opened, you should move it to the
Trash", the file is not damaged: that is the quarantine flag on a downloaded
app the system cannot verify. Remove the flag and open it again:

```sh
xattr -dr com.apple.quarantine /Applications/Atlas.app
```

Prefer the `.dmg` over the `.tar.gz`: the disk image hands you `Atlas.app` as one
thing to drag, while some archive tools turn a bundle inside a `.tar.gz` into a
plain folder with the same name.

### Android

Download the APK on the phone and open it. Android asks once for permission to
install apps from that app (browser or file manager): allow it, then tap
**Install**. Updates install over the previous version as long as the signing
key stays the same.

## Development

A build you make yourself cannot reach your real Mundus data: only the releases
built by CI can. It looks for an Engine in the `Mundus Dev` folder or in the one
named by `MUNDUS_DATA_DIR`, and refuses the installed `Mundus` folder.

Run the Engine from the `mundus` repo, then point Atlas at the same data folder:

```sh
# in mundus
pnpm run dev -- --engine-only --data-dir /tmp/mundus-dev

# in atlas
MUNDUS_DATA_DIR=/tmp/mundus-dev just run
```

To run without an Engine, with demo data and UI hot reload:

```sh
just demo                  # demo data, hot reload, no Engine
just demo-engine           # a real (unofficial) Engine on a seeded test folder, .dev/engine
just package               # the finished app in target/package
just shot /tmp/a.png       # snapshot of that window
```

The app is a plain NSH app: `ui/nsh.json` names this crate as a dependency, and
`nsh` builds both. `scripts/demo-dev.mjs` runs `nsh dev`, which reloads the
screens in place and rebuilds the crate when Rust changes. `nsh package` makes
the finished app, which carries no hot-reload client.

[`just`](https://github.com/casey/just) is needed once: `brew install just`,
`cargo install just` or `scoop install just`. The recipes only call the scripts
under `scripts/`, which use Node's own modules, so nothing else has to be
installed. Without `just`, the same commands are `node scripts/demo-dev.mjs` and
`node scripts/shot.mjs`.

Contributor and agent rules are in [`AGENTS.md`](AGENTS.md). CI
(`.github/workflows/ci.yml`) checks every pull request with the same gate `hk`
runs before a push, builds Windows and macOS, and runs the screens' own tests
(`UI tests (nsh)`). Work goes into a branch named after the task; `main` is
merged by a person.
