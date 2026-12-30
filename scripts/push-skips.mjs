#!/usr/bin/env node
// What a push may leave to CI. `node scripts/push-skips.mjs rust|ui-test`
// exits 0 only when nothing being pushed can reach those steps; anything else,
// a crash included, makes hk.pkl run them. CI always runs the whole list.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Per group, the files known not to reach it. A file no rule names runs it.
const HARMLESS = {
  rust: [
    /^[^/]+\.md$/,
    /^docs\//,
    /^scripts\/(?!push-skips\.)/,
    // Rust reads themes.ts, theme.json, the fonts and the bundle: not these.
    /^ui\/(?!themes\.ts$)[^/]+\.tsx?$/,
  ],
  // The screens' tests build the Rust crate and read docs/screens.
  "ui-test": [
    /^[^/]+\.md$/,
    /^docs\/.*\.md$/,
    /^scripts\/(?!push-skips\.|test)/,
  ],
};

export function skips(group, files) {
  const harmless = HARMLESS[group];
  return (
    Boolean(harmless) &&
    files.length > 0 &&
    files.every((file) => harmless.some((rule) => rule.test(file)))
  );
}

// Everything that differs from main: the commits being pushed, and whatever is
// in the working tree, which is what the steps would actually check.
export function changed(cwd = process.cwd()) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  const base = git("merge-base", "origin/main", "HEAD").trim();
  return [
    git("diff", "--name-only", "--no-renames", "-z", base),
    git("ls-files", "--others", "--exclude-standard", "-z"),
  ]
    .join("")
    .split("\0")
    .filter(Boolean);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(skips(process.argv[2], changed()) ? 0 : 1);
}
