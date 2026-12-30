#!/usr/bin/env python3
"""Scenarios of the release's CI gate, on a made-up clock."""
import contextlib
import io
import json
import os
import subprocess
import tempfile
from pathlib import Path

import ci_gate

SUCCESS = ("completed", "success")
FAILURE = ("completed", "failure")
CANCELLED = ("completed", "cancelled")
RUNNING = ("in_progress", None)
QUEUED = ("queued", None)


def gate(*answers):
    """Run the gate over `answers`, the last one repeating. Returns the refusal
    (None when CI passed) and the seconds it waited."""
    clock = [0]
    left = list(answers)

    def fetch():
        answer = left.pop(0) if len(left) > 1 else left[0]
        if isinstance(answer, Exception):
            raise answer
        return answer

    try:
        with contextlib.redirect_stdout(io.StringIO()):
            ci_gate.wait(fetch, "sha", now=lambda: clock[0],
                         sleep=lambda seconds: clock.__setitem__(0, clock[0] + seconds))
    except SystemExit as refusal:
        return str(refusal), clock[0]
    return None, clock[0]


def test_outcomes():
    assert gate(SUCCESS) == (None, 0)
    for red in (FAILURE, CANCELLED, ("completed", "skipped"), ("completed", "timed_out")):
        refusal, waited = gate(red)
        assert red[1] in refusal and waited == ci_gate.SETTLE, (red, refusal, waited)
    refusal, waited = gate(None)
    assert "no CI push run" in refusal and waited == ci_gate.APPEAR, (refusal, waited)
    # The run shows up late, is still going, then passes.
    assert gate(None, QUEUED, RUNNING, RUNNING, SUCCESS) == (None, 4 * ci_gate.POLL)
    refusal, waited = gate(RUNNING)
    assert "did not succeed in time" in refusal and waited == ci_gate.DEADLINE, refusal
    # A stranded job is re-run: red for a moment, then green.
    assert gate(FAILURE, QUEUED, SUCCESS)[0] is None
    error = subprocess.CalledProcessError(1, "gh")
    assert gate(error, SUCCESS)[0] is None
    assert "did not succeed in time" in gate(error)[0]


def test_latest_run():
    real = subprocess.check_output
    runs = [
        {"run_number": 1, "status": "completed", "conclusion": "success"},
        {"run_number": 2, "status": "completed", "conclusion": "cancelled"},
    ]
    try:
        for answer, expected in [(runs, CANCELLED), ([], None)]:
            ci_gate.subprocess.check_output = lambda *_, **__: json.dumps({"workflow_runs": answer})
            assert ci_gate.latest_run("o/r", "main", "sha") == expected
    finally:
        ci_gate.subprocess.check_output = real


def test_tested_sha():
    previous = Path.cwd()
    # A git hook's GIT_DIR would point these commits at the real repository.
    for name in [name for name in os.environ if name.startswith("GIT_")]:
        del os.environ[name]
    with tempfile.TemporaryDirectory() as directory:
        os.chdir(directory)
        try:
            def commit(subject, files, author=ci_gate.BOT):
                for name, text in files.items():
                    Path(name).write_text(text, encoding="utf-8")
                ci_gate.git("add", "-A")
                ci_gate.git("-c", "core.hooksPath=/dev/null", "-c", "user.name=a",
                            "-c", f"user.email={author}", "commit", "-qm", subject)
                return ci_gate.git("rev-parse", "HEAD")

            ci_gate.git("init", "-q")
            manifest = 'name = "atlas"\nversion = "{}"\n'
            code = commit("work", {"Cargo.toml": manifest.format("1.0.0")}, "a@b.c")
            bump = commit("chore: release v1.0.1", {"Cargo.toml": manifest.format("1.0.1")})
            assert ci_gate.tested_sha(code) == code
            assert ci_gate.tested_sha(bump) == code
            # Anything that only looks like the version commit is asked about itself.
            for subject, files, author in [
                ("chore: release v1.0.2", {"Cargo.toml": manifest.format("1.0.2"), "x.rs": "x"}, ci_gate.BOT),
                ("chore: release v1.0.3", {"Cargo.toml": manifest.format("1.0.3") + "[x]\n"}, ci_gate.BOT),
                ("chore: release v1.0.4", {"Cargo.toml": manifest.format("1.0.4")}, "a@b.c"),
                ("bump", {"Cargo.toml": manifest.format("1.0.5")}, ci_gate.BOT),
            ]:
                sha = commit(subject, files, author)
                assert ci_gate.tested_sha(sha) == sha, subject
        finally:
            os.chdir(previous)


if __name__ == "__main__":
    test_outcomes()
    test_latest_run()
    test_tested_sha()
    print("CI gate checks passed")
