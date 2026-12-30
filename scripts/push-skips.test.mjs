import assert from "node:assert/strict";
import test from "node:test";

import { skips } from "./push-skips.mjs";

const run = (files) =>
  ["rust", "ui-test"].filter((group) => !skips(group, files));

test("only what the changed files reach is run", () => {
  assert.deepEqual(run(["AGENTS.md", "docs/games.md"]), []);
  assert.deepEqual(run(["scripts/release.py", "scripts/shot.mjs"]), []);
  assert.deepEqual(run(["ui/games.tsx", "ui/games.test.tsx"]), ["ui-test"]);
  assert.deepEqual(run(["scripts/test-all.sh"]), ["ui-test"]);
  assert.deepEqual(run(["docs/screens/android-tasks.png"]), ["ui-test"]);
  for (const file of [
    "src/app.rs",
    "Cargo.lock",
    "ui/themes.ts",
    "ui/theme.json",
  ]) {
    assert.deepEqual(run([file]), ["rust", "ui-test"], file);
  }
});

test("in doubt everything runs", () => {
  const all = ["rust", "ui-test"];
  assert.deepEqual(run([]), all);
  for (const file of [
    "hk.pkl",
    "scripts/push-skips.mjs",
    ".github/workflows/ci.yml",
    "fixtures/engine/todo.json",
    "assets/app-icon/light.png",
    "new/thing",
    "src/notes.md",
  ]) {
    assert.deepEqual(run(["README.md", file]), all, file);
  }
  assert.equal(skips("unknown", ["README.md"]), false);
});
