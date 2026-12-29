#!/usr/bin/env python3
"""Profile the note graph page (macOS): where its memory and frame time go.

    scripts/graph-profile.py 100000 [more sizes] [--no-build | --binary PATH] [--out DIR]

Builds with the `graph-profile` feature and symbols, then runs the app twice per
size, offscreen and on its own data: once for frame times, once under
MallocStackLogging for memory. Writes DIR/<size>/report.md and prints it.
"""

import argparse
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts" / "graph-profile"))
import frames  # noqa: E402
import heap  # noqa: E402


# The caller's switches that reach the app.
FORWARDED = ("ATLAS_PROFILE_", "ATLAS_GRAPH_SYNTH")


class App:
    def __init__(self, binary, out, notes, env):
        data = out / "home" / "data"
        data.mkdir(parents=True, exist_ok=True)
        clean = {k: v for k, v in os.environ.items() if not k.startswith(("ATLAS_", "MUNDUS_"))}
        clean.update(
            HOME=str(out / "home"), CFFIXED_USER_HOME=str(out / "home"), MUNDUS_DATA_DIR=str(data),
            ATLAS_DEMO="1", ATLAS_DEV_PAGES="1", ATLAS_ROUTE="graph", ATLAS_OFFSCREEN="1", ATLAS_FPS="1",
            ATLAS_ALLOW_MULTIPLE="1", ATLAS_WINDOW="-20000,-20000,1200,800",
            **{"ATLAS_STRESS": str(notes), **env},
        )
        self.lines = []
        self.process = subprocess.Popen(
            [binary], env=clean, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, errors="replace"
        )
        threading.Thread(target=lambda: self.lines.extend(self.process.stderr), daemon=True).start()

    def wait(self, mark, limit=900):
        seen, until = 0, time.time() + limit
        while time.time() < until:
            fresh = self.lines[seen:]
            seen += len(fresh)
            if any(mark in line for line in fresh):
                return
            if self.process.poll() is not None:
                sys.exit(f"приложение вышло, не дойдя до «{mark}»:\n" + "".join(self.lines[-20:]))
            time.sleep(0.2)
        sys.exit(f"за {limit} с не дождались «{mark}»")


def build(out):
    env = dict(os.environ, CARGO_PROFILE_RELEASE_STRIP="false", CARGO_PROFILE_RELEASE_DEBUG="line-tables-only")
    command = ["cargo", "build", "--release", "--bin", "atlas", "--features", "graph-profile"]
    subprocess.run(command, cwd=ROOT, env=env, check=True)


def profile(binary, hook, out, notes, graph_only):
    out.mkdir(parents=True, exist_ok=True)
    env = {"DYLD_INSERT_LIBRARIES": str(hook)}
    env.update({k: v for k, v in os.environ.items() if k.startswith(FORWARDED)})
    if graph_only:
        env.update(ATLAS_GRAPH_SYNTH=str(notes), ATLAS_STRESS="0")
    app = App(binary, out, notes, env)
    try:
        app.wait("PROF frame pan")
        sample = out / "sample.txt"
        subprocess.run(["sample", str(app.process.pid), "6", "-file", str(sample)], capture_output=True)
        app.wait("PROF frame after")
        time.sleep(6)
    finally:
        app.process.kill()
    log = "".join(app.lines)
    (out / "frames.log").write_text(log)

    env = {k: v for k, v in env.items() if k.startswith(FORWARDED + ("ATLAS_STRESS",))}
    app = App(binary, out, notes, dict(env, MallocStackLogging="lite"))
    try:
        app.wait("PROF frame after")
        time.sleep(3)
        pid = app.process.pid
        footprint, dirty = heap.regions(pid)
        history = subprocess.run(
            ["malloc_history", str(pid), "-allBySize"], capture_output=True, text=True, errors="replace"
        ).stdout
        summary = subprocess.run(["vmmap", "-summary", str(pid)], capture_output=True, text=True).stdout
    finally:
        app.process.kill()
    (out / "heap.txt").write_text(history)
    (out / "vmmap.txt").write_text(summary)
    memory = "".join(app.lines)
    (out / "memory.log").write_text(memory)
    counted = [(name, int(size)) for size, name in re.findall(r"PROF bytes (\d+) (.+)", memory)]
    peak = re.search(r"Physical footprint \(peak\): +(\S+)", summary)

    report = "\n\n".join(
        [
            f"# Граф, {notes} заметок",
            f"## Память после раскладки (пик {peak[1] if peak else '?'})",
            heap.table(history, footprint, dirty, counted, notes),
            "## Кадр",
            frames.table(log, (out / "sample.txt").read_text(errors="replace")),
            f"Нагрузка машины: {os.getloadavg()[0]:.1f}.",
        ]
    )
    (out / "report.md").write_text(report + "\n")
    print(report)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("notes", type=int, nargs="+")
    parser.add_argument("--no-build", action="store_true")
    parser.add_argument("--binary", type=Path, help="run this build instead of target/release/atlas")
    parser.add_argument("--graph-only", action="store_true", help="a graph without notes: the graph's own cost")
    parser.add_argument("--out", type=Path, default=Path("/tmp/atlas-graph-profile"))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if not args.no_build and not args.binary:
        build(args.out)
    hook = args.out / "hook.dylib"
    source = ROOT / "scripts" / "graph-profile" / "hook.m"
    subprocess.run(
        ["clang", "-dynamiclib", "-fobjc-arc", "-framework", "Metal", "-framework", "QuartzCore",
         "-framework", "Foundation", str(source), "-o", str(hook)],
        check=True,
    )
    for notes in args.notes:
        profile(args.binary or ROOT / "target" / "release" / "atlas", hook, args.out / str(notes), notes, args.graph_only)


if __name__ == "__main__":
    main()
