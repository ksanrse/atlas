"""Release notes: the commits that shipped, from the previous tag to this one.

One line per commit — its title, its author and a short hash — so a person can
read what changed without trusting a grouping nobody maintains.
"""

import argparse
from pathlib import Path
import os
import re

from release import run


def shipped_commits(previous, head):
    revision = f"{previous}..{head}" if previous else head
    log = run("git", "log", "--reverse", "--format=%H%x1f%s%x1f%an", revision)
    commits = []
    for line in log.splitlines():
        if not line.strip():
            continue
        sha, title, author = (line.split("\x1f") + ["", ""])[:3]
        commits.append({"sha": sha[:7], "title": title.strip(), "author": author.strip()})
    return commits


def markdown(value):
    value = " ".join(value.split())
    return re.sub(r"([\\`*_<>{}\[\]])", r"\\\1", value).replace("@", "&#64;")


def render(commits, previous, head, repository):
    lines = ["## Изменения", ""]
    if not commits:
        lines.append("Новых коммитов нет.")
    for commit in commits:
        lines.append(f"- {markdown(commit['title'])} — {markdown(commit['author'])} — {commit['sha']}")
    path = f"compare/{previous}...{head}" if previous else f"commits/{head}"
    lines += ["", f"[Все изменения](https://github.com/{repository}/{path})", ""]
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", default="")
    parser.add_argument("--head", required=True)
    parser.add_argument("--output", default="release-notes.md")
    args = parser.parse_args()
    commits = shipped_commits(args.previous, args.head)
    notes = render(commits, args.previous, args.head, os.environ["GITHUB_REPOSITORY"])
    Path(args.output).write_text(notes, encoding="utf-8", newline="\n")
