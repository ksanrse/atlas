"""Release notes: the commits that shipped, from the previous tag to this one.

One line per commit — its short hash, its title and the author's GitHub
@login — so a person can read what changed without trusting a grouping
nobody maintains.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

from release import run

GITHUB_API = "https://api.github.com"
LOGIN_RE = re.compile(r"^[A-Za-z0-9-]+(?:\[bot\])?$")


def shipped_commits(previous, head):
    revision = f"{previous}..{head}" if previous else head
    log = run("git", "log", "--reverse", "--format=%H%x1f%s%x1f%an", revision)
    commits = []
    for line in log.splitlines():
        if not line.strip():
            continue
        sha, title, author = (line.split("\x1f") + ["", ""])[:3]
        commits.append(
            {
                "sha": sha[:7],
                "full_sha": sha,
                "title": title.strip(),
                "author": author.strip(),
            }
        )
    return commits


def markdown(value):
    value = " ".join(value.split())
    return re.sub(r"([\\`*_<>{}\[\]])", r"\\\1", value).replace("@", "&#64;")


def mention(commit):
    login = commit.get("login")
    if login and LOGIN_RE.fullmatch(login):
        return f"@{login}"
    return markdown(commit["author"])


def _next_page(headers):
    link = headers.get("Link") or headers.get("link") or ""
    for part in link.split(","):
        if 'rel="next"' in part:
            start = part.find("<")
            end = part.find(">", start)
            if start != -1 and end != -1:
                return part[start + 1 : end]
    return None


def github_get(url, token):
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "atlas-release-notes",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response), response.headers


def fetch_logins(repository, shas, head, request=None):
    wanted = set(shas)
    if not wanted:
        return {}
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if request is None and not token:
        return {}
    get = request or (lambda url: github_get(url, token))
    found = {}
    url = f"{GITHUB_API}/repos/{repository}/commits?sha={head}&per_page=100"
    try:
        while url and len(found) < len(wanted):
            data, headers = get(url)
            if not data:
                break
            for item in data:
                sha = item.get("sha")
                if sha in wanted:
                    found[sha] = (item.get("author") or {}).get("login")
            if set(found) >= wanted:
                break
            url = _next_page(headers)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as error:
        print(f"warning: could not resolve GitHub logins: {error}", file=sys.stderr)
    return found


def attach_logins(commits, repository, head, request=None):
    logins = fetch_logins(repository, [commit["full_sha"] for commit in commits], head, request=request)
    for commit in commits:
        commit["login"] = logins.get(commit["full_sha"])
    return commits


def render(commits, previous, head, repository):
    lines = ["## Изменения", ""]
    if not commits:
        lines.append("Новых коммитов нет.")
    for commit in commits:
        sha_link = f"[{commit['sha']}](https://github.com/{repository}/commit/{commit['full_sha']})"
        lines.append(f"- {sha_link} — {markdown(commit['title'])} — {mention(commit)}")
    path = f"compare/{previous}...{head}" if previous else f"commits/{head}"
    lines += ["", f"[Все изменения](https://github.com/{repository}/{path})", ""]
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", default="")
    parser.add_argument("--head", required=True)
    parser.add_argument("--output", default="release-notes.md")
    args = parser.parse_args()
    repository = os.environ["GITHUB_REPOSITORY"]
    commits = attach_logins(shipped_commits(args.previous, args.head), repository, args.head)
    notes = render(commits, args.previous, args.head, repository)
    Path(args.output).write_text(notes, encoding="utf-8", newline="\n")
