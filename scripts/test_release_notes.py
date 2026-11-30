"""Run with python scripts/test_release_notes.py; no network or credentials needed."""

from unittest.mock import patch

import release_notes as notes


repo = "example/agenda"
full = {
    "jack": "1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "bot": "2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "carla": "3333333ccccccccccccccccccccccccccccccccc",
}
log = "\n".join([
    f"{full['jack']}\x1fATL-2: уйти с imago\x1fДжек",
    f"{full['bot']}\x1fFix [evil](url) @everyone <script>\x1fgithub-actions[bot]",
    f"{full['carla']}\x1fDocs\x1f  Carla  ",
])

with patch.object(notes, "run", return_value=log) as run:
    commits = notes.shipped_commits("v0.1.0", "head")
    run.assert_called_once_with("git", "log", "--reverse", "--format=%H%x1f%s%x1f%an", "v0.1.0..head")

assert commits == [
    {"sha": "1111111", "full_sha": full["jack"], "title": "ATL-2: уйти с imago", "author": "Джек"},
    {"sha": "2222222", "full_sha": full["bot"], "title": "Fix [evil](url) @everyone <script>", "author": "github-actions[bot]"},
    {"sha": "3333333", "full_sha": full["carla"], "title": "Docs", "author": "Carla"},
], commits


def line(sha_key, title, author):
    sha = full[sha_key]
    return f"- [{sha[:7]}](https://github.com/{repo}/commit/{sha}) — {title} — {author}"


with patch.object(notes, "run", return_value=log):
    text = notes.render(notes.shipped_commits("v0.1.0", "head"), "v0.1.0", "head", repo)

# One line per commit, in the order the commits landed. No login: fall back to the git name.
assert text.count("\n- ") == 3
assert text.splitlines()[2] == line("jack", "ATL-2: уйти с imago", "Джек")
# Markdown in a commit title cannot link out of the notes, and cannot @-mention.
assert r"\[evil\](url) &#64;everyone \<script\>" in text
assert text.splitlines()[3] == line(
    "bot",
    r"Fix \[evil\](url) &#64;everyone \<script\>",
    r"github-actions\[bot\]",
)
assert "compare/v0.1.0...head" in text
assert text.rstrip().endswith(f"[Все изменения](https://github.com/{repo}/compare/v0.1.0...head)")
assert "Linear" not in text and "Задачи в релизе" not in text

# When GitHub knows the author, the notes use an @login mention (the @ is not escaped).
with patch.object(notes, "run", return_value=log):
    with_logins = notes.shipped_commits("v0.1.0", "head")
with_logins[0]["login"] = "ksanrse"
with_logins[1]["login"] = "github-actions[bot]"
with_logins[2]["login"] = "carla"
tagged = notes.render(with_logins, "v0.1.0", "head", repo)
assert tagged.splitlines()[2] == line("jack", "ATL-2: уйти с imago", "@ksanrse")
assert "@ksanrse" in tagged
assert "&#64;ksanrse" not in tagged
assert tagged.splitlines()[3].endswith(" — @github-actions[bot]")
assert tagged.splitlines()[4] == line("carla", "Docs", "@carla")

# Login lookup pages the GitHub commits API and leaves a missing author as None.
def pages(url):
    if "page=2" in url or "rel=next" in url:
        raise AssertionError(f"unexpected extra page: {url}")
    return (
        [
            {"sha": full["jack"], "author": {"login": "ksanrse"}},
            {"sha": full["bot"], "author": {"login": "github-actions[bot]"}},
            {"sha": full["carla"], "author": None},
            {"sha": "deadbeef" + "0" * 32, "author": {"login": "other"}},
        ],
        {},
    )

with patch.object(notes, "run", return_value=log):
    resolved = notes.attach_logins(notes.shipped_commits("v0.1.0", "head"), repo, "head", request=pages)
assert [commit["login"] for commit in resolved] == ["ksanrse", "github-actions[bot]", None]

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
assert notes.fetch_logins(repo, [], "head", request=lambda url: (_ for _ in ()).throw(AssertionError(url))) == {}

print("Release notes checks passed")
