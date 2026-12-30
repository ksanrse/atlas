import assert from "node:assert/strict";
import {
  chmodSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { refusal, unofficialLock } from "./engine-binary.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "atlas-engine-binary-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = (name, text) => {
    const path = join(dir, name);
    writeFileSync(path, text);
    chmodSync(path, 0o755);
    return path;
  };
  return { dir, file };
}

/// Запуск, которого не должно быть.
const never = () => assert.fail("бинарник запущен");

test("a build without the unofficial mark is never run", (t) => {
  const { file } = fixture(t);
  for (const text of [
    "старый движок без --build-info",
    "mundus-build: official",
  ])
    assert.match(
      refusal(file("engine", text), { roots: [], run: never }),
      /официальной/,
    );
});

test("an installed program is never read or run", (t) => {
  const { dir, file } = fixture(t);
  const path = file("engine", "mundus-build: unofficial");
  assert.match(refusal(path, { roots: [dir], run: never }), /установленная/);
});

test(
  "a link into an installed program is refused too",
  { skip: process.platform === "win32" },
  (t) => {
    const installed = fixture(t);
    const elsewhere = fixture(t);
    const link = join(elsewhere.dir, "engine");
    symlinkSync(installed.file("engine", "mundus-build: unofficial"), link);
    const real = installed.dir.replace(/^\/var\//, "/private/var/");
    assert.match(refusal(link, { roots: [real], run: never }), /установленная/);
  },
);

test("only the exact unofficial answer lets a build start", (t) => {
  const { file } = fixture(t);
  const path = file("engine", "mundus-build: unofficial");
  const answering = (status, stdout) => () => ({ status, stdout });
  const ask = (run) => refusal(path, { roots: [], run });
  assert.equal(ask(answering(0, "mundus-build: unofficial\n")), null);
  assert.match(ask(answering(0, "mundus-build: official\n")), /--build-info/);
  assert.match(ask(answering(1, "mundus-build: unofficial\n")), /--build-info/);
  assert.match(ask(answering(null, "")), /--build-info/);
});

test("only a lock file that says unofficial is used", () => {
  assert.equal(unofficialLock({ official_build: false }), true);
  assert.equal(unofficialLock({ official_build: true }), false);
  assert.equal(unofficialLock({}), false);
});
