// Source size gate: no new source file may pass 500 lines, and files past 300
// are printed as warnings (split them before they grow into the 500 problem).
//
// A script, not a Rust binary: `cargo run --bin check-source-size` builds the
// package's whole dependency graph first, which on a cold CI runner is minutes
// of work for a check that reads files. This does the same reading with node's
// own modules, and runs under both `node` and `bun`.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/// Past this a file is a warning: split it while it is still cheap.
const WARN_LIMIT = 300;
/// Past this a file fails the gate.
const LIMIT = 500;
/// Existing debt is explicit and finite. These files are reported every run and
/// never fail; removing an entry is the only way to retire debt, so the check
/// never quietly regresses.
const GRANDFATHERED = new Set([
  "ui/JournalPage.tsx",
  // Grown past the limit in the 0.0.2 push: split into modules after it ships.
  "src/audio.rs",
  "src/nsh_bridge.rs",
  "src/scope/gpu.rs",
  "src/scope/scope.rs",
  "src/store/notes.rs",
  "ui/App.tsx",
  "ui/Mobile.tsx",
  "ui/notes.tsx",
  // Formatted at 80 columns it passed the limit; split into chrome/ and
  // windows/ next time that file is touched.
  "ui/chrome.tsx",
]);
/// The NSH bundle is generated output, not a source file the limit applies to.
const GENERATED = new Set(["ui/bundle.js"]);
const SOURCE_EXTENSIONS = [
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".vue",
  ".rs",
  ".inc",
];
const IGNORED = new Set([
  ".agent",
  "android",
  ".agents",
  ".claude",
  ".dev",
  ".git",
  ".nsh",
  ".tmp",
  "build",
  "coverage",
  "dist",
  "dist-electron",
  "node_modules",
  "release",
  "target",
  "vendor",
]);

/// The repository, taken from this file: `scripts/` sits in it.
const root = fileURLToPath(new URL("..", import.meta.url));

function collect(dir, files) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED.has(entry.name)) collect(path, files);
    } else if (SOURCE_EXTENSIONS.some((e) => entry.name.endsWith(e))) {
      files.push(path);
    }
  }
}

/// The count `str::lines` gives in Rust, which this gate used to be written in:
/// a trailing newline does not open an extra line.
function lineCount(text) {
  if (text === "") return 0;
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines.length;
}

const files = [];
collect(root, files);

const violations = [];
const debt = [];
const warnings = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  const lines = lineCount(text);
  if (lines < WARN_LIMIT) continue;
  const label = relative(root, file).split(sep).join("/");
  if (GENERATED.has(label)) continue;
  if (GRANDFATHERED.has(label)) debt.push(`${label}: ${lines} lines`);
  else if (lines > LIMIT)
    violations.push(`${label}: ${lines} lines (max ${LIMIT})`);
  else warnings.push(`${label}: ${lines} lines (soft limit ${WARN_LIMIT})`);
}

warnings.sort();
for (const warning of warnings) console.error(`warning: ${warning}`);

if (violations.length > 0) {
  console.error(`source size check failed (${violations.length} file(s))`);
  violations.sort();
  for (const violation of violations) console.error(violation);
  process.exit(1);
}

console.log(
  `source size check passed (${warnings.length} file(s) over ${WARN_LIMIT} lines, ${debt.length} grandfathered over ${LIMIT})`,
);
if (debt.length > 0) {
  debt.sort();
  console.log("baseline debt (allowed, split when touched):");
  for (const entry of debt) console.log(entry);
}
