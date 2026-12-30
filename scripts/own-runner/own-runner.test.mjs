// The routing half of the own runner. The machine, its gate and their tests live
// in the mundus repository (scripts/own-runner there).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const unix = {
  skip: process.platform === "win32" && "the own runner is a macOS account",
};

function scratch(t) {
  const root = mkdtempSync(join(tmpdir(), "own-runner-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function withGh(t, body) {
  const bin = scratch(t);
  writeFileSync(join(bin, "gh"), `#!/bin/sh\n${body}\n`);
  chmodSync(join(bin, "gh"), 0o755);
  return bin;
}

function pick(t, env, change = () => {}) {
  const event = {
    repository: { full_name: "o/r" },
    sender: { login: "o" },
    pull_request: {
      number: 7,
      user: { login: "o" },
      base: { ref: "main" },
      head: { repo: { full_name: "o/r" } },
    },
  };
  change(event);
  const path = join(scratch(t), "event.json");
  writeFileSync(path, JSON.stringify(event));
  return execFileSync("bash", [join(here, "pick.sh")], {
    env: {
      PATH: process.env.PATH,
      REPO: "o/r",
      LABEL: "own-mac",
      OWN_MAC: "on",
      GITHUB_EVENT_PATH: path,
      ...env,
    },
    encoding: "utf8",
  }).trim();
}

const home = "label=own-mac";
const github = "label=";
const pushed = { GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" };
const pulled = {
  GITHUB_EVENT_NAME: "pull_request",
  GITHUB_REF: "refs/pull/7/merge",
};

test("pick sends a push of main home only while OWN_MAC is on", unix, (t) => {
  assert.equal(pick(t, pushed), home);
  for (const value of ["", "off", "true"])
    assert.equal(pick(t, { ...pushed, OWN_MAC: value }), github, value);
  assert.equal(pick(t, { ...pushed, GITHUB_REF: "refs/heads/x" }), github);
});

test("pick sends home only the owner's own pull request", unix, (t) => {
  assert.equal(pick(t, pulled), home);
  const refusedBy = {
    "a fork": (e) => (e.pull_request.head.repo.full_name = "fork/r"),
    "a deleted head": (e) => (e.pull_request.head.repo = null),
    "another author": (e) => (e.pull_request.user.login = "dependabot[bot]"),
    "another sender": (e) => (e.sender.login = "stranger"),
    "another base": (e) => (e.pull_request.base.ref = "other"),
    "another number": (e) => (e.pull_request.number = 8),
    "another repository": (e) => (e.repository.full_name = "x/r"),
    "no pull request": (e) => delete e.pull_request,
  };
  for (const [name, change] of Object.entries(refusedBy))
    assert.equal(pick(t, pulled, change), github, name);
  for (const env of [
    { OWN_MAC: "off" },
    { GITHUB_REF: "refs/pull/7/head" },
    { GITHUB_EVENT_PATH: "/nonexistent" },
    { GITHUB_EVENT_NAME: "pull_request_target" },
    { GITHUB_EVENT_NAME: "issue_comment" },
  ])
    assert.equal(pick(t, { ...pulled, ...env }), github, JSON.stringify(env));
});

test("pick sends a manual run home only as a trial of main", unix, (t) => {
  const manual = {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REF: "refs/heads/main",
  };
  assert.equal(pick(t, { ...manual, TRIAL: "true", OWN_MAC: "" }), home);
  assert.equal(pick(t, manual), github);
  assert.equal(
    pick(t, { ...manual, TRIAL: "true", GITHUB_REF: "refs/heads/x" }),
    github,
  );
});

test(
  "the guard cancels only a stuck job with nothing else left to lose",
  unix,
  (t) => {
    const guard = (rows, extra = {}) => {
      const log = join(scratch(t), "cancelled");
      const bin = withGh(
        t,
        `if [ "$1" = run ]; then echo "$3" >'${log}'; exit 0; fi\nprintf '${rows}'`,
      );
      const env = {
        PATH: `${bin}:/usr/bin:/bin`,
        REPO: "o/r",
        RUN_ID: "5",
        JOB: "mac",
        LIMIT: "0",
        POLL: "0.05",
        ...extra,
      };
      spawnSync("bash", [join(here, "guard.sh")], {
        env: { ...env, POLL: "1" },
        timeout: 4000,
      });
      return existsSync(log);
    };
    assert.equal(guard("mac\\tqueued\\n"), true);
    assert.equal(guard("mac\\tin_progress\\n"), false);
    assert.equal(guard("mac\\tqueued\\nrelease\\tin_progress\\n"), false);
  },
);
