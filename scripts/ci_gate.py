#!/usr/bin/env python3
"""Publish nothing whose CI did not pass.

`release.yml` calls this before publishing, with `SOURCE_SHA`, `DEFAULT_BRANCH`,
`GITHUB_REPOSITORY` and a token that may read Actions. Only a successful `push`
run of `ci.yml` on that commit lets it through: a failed or cancelled run, no
run at all and an answer that never comes all refuse.
"""
import json
import os
import re
import subprocess
import sys
import time

POLL = 20
# A push takes a moment to register its run.
APPEAR = 5 * 60
# requeue-stranded-jobs.yml re-runs a job GitHub gave no runner: for a moment
# that run reads as finished and red.
SETTLE = 5 * 60
DEADLINE = 3 * 60 * 60

BOT = "41898282+github-actions[bot]@users.noreply.github.com"


def git(*args):
    return subprocess.check_output(["git", *args], text=True, encoding="utf-8").strip()


def tested_sha(sha):
    """The commit whose CI speaks for `sha`.

    The stable release's version commit is pushed with GITHUB_TOKEN, which
    starts no CI: its parent was the tested code, as long as the commit changes
    nothing but version lines.
    """
    author, parents, subject = git("log", "-1", "--format=%ae%n%P%n%s", sha).split("\n")
    parents = parents.split()
    if author != BOT or not subject.startswith("chore: release v") or len(parents) != 1:
        return sha
    files = git("diff", "--name-only", parents[0], sha).splitlines()
    if not files or not set(files) <= {"Cargo.toml", "Cargo.lock"}:
        return sha
    changed = [
        line for line in git("diff", "--unified=0", parents[0], sha).splitlines()
        if line.startswith(("+", "-")) and not line.startswith(("+++", "---"))
    ]
    if not all(re.fullmatch(r'[+-]version = "[^"]*"', line) for line in changed):
        return sha
    return parents[0]


def latest_run(repository, branch, sha):
    """`(status, conclusion)` of the newest CI push run on `sha`, or None."""
    answer = subprocess.check_output([
        "gh", "api",
        f"repos/{repository}/actions/workflows/ci.yml/runs"
        f"?head_sha={sha}&event=push&branch={branch}&per_page=100",
    ], text=True, encoding="utf-8")
    runs = json.loads(answer)["workflow_runs"]
    if not runs:
        return None
    run = max(runs, key=lambda run: run["run_number"])
    return run["status"], run["conclusion"]


def wait(fetch, sha, now=time.monotonic, sleep=time.sleep):
    """Return once CI on `sha` succeeded; exit with the reason otherwise."""
    start = now()
    red_since = None
    while True:
        state = "unknown"
        try:
            run = fetch()
        except (subprocess.CalledProcessError, ValueError, KeyError) as error:
            print(f"cannot ask about CI: {error}", flush=True)
        else:
            if run is None:
                state = "no run"
                if now() - start >= APPEAR:
                    raise SystemExit(f"no CI push run for {sha}: refusing to release")
            else:
                status, conclusion = run
                state = conclusion or status
                if status != "completed":
                    red_since = None
                elif conclusion == "success":
                    print(f"CI on {sha}: success")
                    return
                else:
                    red_since = now() if red_since is None else red_since
                    if now() - red_since >= SETTLE:
                        raise SystemExit(f"CI on {sha} concluded {conclusion!r}: refusing to release")
        if now() - start >= DEADLINE:
            raise SystemExit(f"CI on {sha} did not succeed in time ({state}): refusing to release")
        print(f"waiting for CI on {sha} ({state})", flush=True)
        sleep(POLL)


def main():
    repository = os.environ["GITHUB_REPOSITORY"]
    branch = os.environ["DEFAULT_BRANCH"]
    sha = tested_sha(os.environ["SOURCE_SHA"])
    wait(lambda: latest_run(repository, branch, sha), sha)


if __name__ == "__main__":
    sys.exit(main())
