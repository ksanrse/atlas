"""Run with python scripts/test_release_notes.py; no network or credentials needed."""

from unittest.mock import patch

import release_notes as notes


repo = "example/agenda"
log = "\n".join([
    "1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\x1fATL-2: уйти с imago\x1fДжек",
    "2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\x1fFix [evil](url) @everyone <script>\x1fgithub-actions[bot]",
    "3333333ccccccccccccccccccccccccccccccccc\x1fDocs\x1f  Carla  ",
])

with patch.object(notes, "run", return_value=log) as run:
    commits = notes.shipped_commits("v0.1.0", "head")
    run.assert_called_once_with("git", "log", "--reverse", "--format=%H%x1f%s%x1f%an", "v0.1.0..head")

assert commits == [
    {"sha": "1111111", "title": "ATL-2: уйти с imago", "author": "Джек"},
    {"sha": "2222222", "title": "Fix [evil](url) @everyone <script>", "author": "github-actions[bot]"},
    {"sha": "3333333", "title": "Docs", "author": "Carla"},
], commits

with patch.object(notes, "run", return_value=log):
    text = notes.render(notes.shipped_commits("v0.1.0", "head"), "v0.1.0", "head", repo)

# One line per commit, in the order the commits landed.
assert text.count("\n- ") == 3
assert text.splitlines()[2] == "- ATL-2: уйти с imago — Джек — 1111111"
# Markdown in a commit title cannot link out of the notes.
assert r"\[evil\](url) &#64;everyone \<script\>" in text
assert "compare/v0.1.0...head" in text
assert text.rstrip().endswith(f"[Все изменения](https://github.com/{repo}/compare/v0.1.0...head)")
assert "Linear" not in text and "Задачи в релизе" not in text

with patch.object(notes, "run", return_value=log):
    first = notes.render(notes.shipped_commits("", "head"), "", "head", repo)
assert first.rstrip().endswith(f"[Все изменения](https://github.com/{repo}/commits/head)")

empty = notes.render([], "v0.1.0", "head", repo)
assert empty.splitlines()[2] == "Новых коммитов нет." and "v0.1.0...head" in empty

with patch.object(notes, "run", return_value="") as run:
    assert notes.shipped_commits("", "head") == []
    run.assert_called_once_with("git", "log", "--reverse", "--format=%H%x1f%s%x1f%an", "head")

assert notes.markdown("  a\n b  ") == "a b"
assert notes.markdown("[evil](url)\n@everyone <script>") == r"\[evil\](url) &#64;everyone \<script\>"

print("Release notes checks passed")
