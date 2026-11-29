// Bundle freshness gate: the interface file the binary embeds must match the
// screens in `ui/`.
//
// `src/main.rs` `include_str!`s `ui/bundle.js`, and that is the file the
// program actually renders. The screens' tests compile `ui/*.tsx` straight from
// the sources, so a stale bundle passes them, the type check and the size gate
// alike: the release would ship an old face of every screen with every check
// green.
//
// The check rebuilds the bundle with the same CLI a developer uses and compares
// the bytes. It builds a copy of `ui/` in a temp directory, so `nsh build`'s
// side outputs (`assets/`, `capabilities.json`, `.nsh/`) never touch the
// checkout.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const uiDir = join(root, "ui");
const bundlePath = join(uiDir, "bundle.js");
const isWindows = process.platform === "win32";

/// What `nsh build` writes, and what `nsh dev` rebuilds on every save: copying
/// it would only risk the build reading its own output.
const GENERATED = new Set([
  "bundle.js",
  "bundle.js.map",
  "bundle.nshc",
  "assets",
  ".nsh",
  "node_modules",
]);

/// The fix command, printed with every failure so the message needs no doc.
const FIX = "cd ui && nsh build -o . .";

/// The nsh CLI must match the `nsh-base` the host links: another version
/// bundles other components, and the diff would blame the sources for it. Same
/// order as `scripts/demo-dev.mjs` and `scripts/test-all.sh`.
function nshBin() {
  const candidates = [
    process.env.NSH_BIN,
    join(homedir(), ".nsh", "bin", isWindows ? "nsh.exe" : "nsh"),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return "nsh";
}

/// The version `Cargo.lock` pins, or `null` when python is not around to read
/// it. The version check is a courtesy: the byte comparison is the gate.
function pinnedVersion() {
  const run = spawnSync("python3", [join(root, "scripts", "nsh_version.py")], {
    encoding: "utf8",
  });
  if (run.error || run.status !== 0) return null;
  return run.stdout.trim() || null;
}

function installedVersion(nsh) {
  const run = spawnSync(nsh, ["--version"], {
    encoding: "utf8",
    shell: isWindows,
  });
  if (run.status !== 0) return null;
  const match = /(\d+\.\d+\.\d+)/.exec(run.stdout ?? "");
  return match ? match[1] : null;
}

/// First byte where the two files part, so a one-character source change does
/// not print two 340 KB strings.
function firstDifference(expected, actual) {
  const limit = Math.min(expected.length, actual.length);
  let offset = 0;
  while (offset < limit && expected[offset] === actual[offset]) offset += 1;
  return offset;
}

if (!existsSync(bundlePath)) {
  console.error(
    "Bundle check: ui/bundle.js is missing. The binary embeds it, so build and " +
      `commit it: ${FIX}`,
  );
  process.exit(1);
}

const nsh = nshBin();
const pinned = pinnedVersion();
const installed = installedVersion(nsh);
if (installed === null) {
  const wanted = pinned
    ? `v${pinned}`
    : "the version Cargo.lock pins (scripts/nsh_version.py)";
  console.error(
    `Bundle check: no nsh CLI. Install ${wanted} into ~/.nsh/bin or point ` +
      "NSH_BIN at it: the bundle has to come from the CLI the app links.",
  );
  process.exit(1);
}
if (pinned && installed !== pinned) {
  console.error(
    `Bundle check: nsh ${installed}, but Cargo.lock pins nsh-base ${pinned}. ` +
      "Another CLI bundles other components, so the bytes would differ for no " +
      "source reason. Install the pinned one (scripts/nsh_version.py).",
  );
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "atlas-bundle-"));
try {
  const sources = join(work, "ui");
  cpSync(uiDir, sources, {
    recursive: true,
    filter: (path) =>
      !GENERATED.has(path.slice(uiDir.length + 1).split(/[\\/]/)[0]),
  });
  const out = join(work, "out");
  const build = spawnSync(nsh, ["build", "-o", out, "."], {
    cwd: sources,
    encoding: "utf8",
    shell: isWindows,
  });
  if (build.status !== 0) {
    console.error("Bundle check: nsh build failed.");
    console.error((build.stdout ?? "") + (build.stderr ?? ""));
    process.exit(1);
  }
  const built = join(out, "bundle.js");
  if (!existsSync(built)) {
    console.error(`Bundle check: nsh build wrote no bundle at ${built}.`);
    process.exit(1);
  }

  const expected = readFileSync(bundlePath);
  const actual = readFileSync(built);
  if (expected.equals(actual)) {
    console.log(
      `ui/bundle.js is built from the current ui/ sources (${expected.length} bytes).`,
    );
  } else {
    const offset = firstDifference(expected, actual);
    console.error(
      "ui/bundle.js does not match the ui/ sources: the binary embeds the first " +
        "one, so a release would ship the old screens.",
    );
    console.error(`  committed: ${expected.length} bytes`);
    console.error(`  rebuilt:   ${actual.length} bytes`);
    console.error(`  first difference at byte ${offset}`);
    console.error(`Rebuild it and commit it with the change: ${FIX}`);
    process.exit(1);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
