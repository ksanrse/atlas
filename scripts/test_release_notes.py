"""Run with python scripts/test_release_notes.py; no network or credentials needed."""

import contextlib
from datetime import date
import io
import json
import os
from pathlib import Path
import tempfile
from unittest.mock import patch

import release_notes as notes


day = date(2026, 12, 31)


@contextlib.contextmanager
def rejects(because):
    try:
        yield
    except notes.ChangelogError:
        pass
    else:
        raise AssertionError(f"accepted {because}")


def frontmatter(kind="feature", order=None, en="Atlas remembers", ru="Atlas помнит", extra=""):
    lines = ["---", f"kind: {kind}"]
    if order is not None:
        lines.append(f"order: {order}")
    lines += [f"en: {json.dumps(en, ensure_ascii=False)}", f"ru: {json.dumps(ru, ensure_ascii=False)}"]
    if extra:
        lines.append(extra)
    lines += ["---", ""]
    return "\n".join(lines)


def write_fragment(root, name, kind="feature", order=None, en="Atlas remembers", ru="Atlas помнит"):
    directory = Path(root) / "changelog" / "unreleased"
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / name
    path.write_text(frontmatter(kind, order, en, ru), encoding="utf-8")
    return path


# What a stable release leaves behind once its version commit is pushed: both
# changelogs carry the section, the fragments are gone.
RELEASED_EN = (
    "# Changelog\n\n## Atlas 1.2.3 · 31 December 2026\n\n"
    "- Search finds notes\n- Fix: Crash on start\n\n"
    "## Atlas 1.2.2 · 30 December 2026\n\n- Old thing\n"
)
RELEASED_RU = (
    "# Changelog\n\n## Atlas 1.2.3 · 31 декабря 2026\n\n"
    "- Поиск находит заметки\n- Исправлено: Падение при старте\n\n"
    "## Atlas 1.2.2 · 30 декабря 2026\n\n- Старое\n"
)


def released_changelog(root):
    (Path(root) / "CHANGELOG.md").write_text(RELEASED_EN, encoding="utf-8")
    (Path(root) / "CHANGELOG.ru.md").write_text(RELEASED_RU, encoding="utf-8")


def bullets(section):
    return [line for line in section.splitlines() if line.startswith("- ")]


def run_cli(argv):
    try:
        return notes.main(argv), None
    except SystemExit as stop:
        return None, stop.code


# A fragment is parsed on its own: order defaults, kind is kept, text is the text.
fragment = notes.parse_fragment(frontmatter("fix", en="Crash on start", ru="Падение при старте"), "a.md")
assert (fragment.kind, fragment.order) == ("fix", 0), fragment
assert (fragment.en, fragment.ru) == ("Crash on start", "Падение при старте"), fragment
assert fragment.path.name == "a.md"

# A quoted value may wrap onto the next line; the renderer joins it back.
wrapped = notes.parse_fragment(
    '---\nkind: feature\nen: "First line\n  second line"\nru: "Первая\n  вторая"\n---\n', "wrap.md"
)
assert wrapped.en == "First line second line", wrapped.en
assert wrapped.ru == "Первая вторая", wrapped.ru

# Single quotes are YAML's, doubled ones escape.
assert notes.parse_fragment(
    "---\nkind: feature\nen: 'It''s here'\nru: 'Это здесь'\n---\n", "single.md"
).en == "It's here"

# Whitespace collapses, one list marker goes, and neither a commit type nor a
# hash survives as the start of a bullet.
wide = notes.parse_fragment(frontmatter(en="-  Wide   text\n next ", ru="-  Широкий   текст\n дальше "), "wide.md")
assert wide.en == "Wide text next" and wide.ru == "Широкий текст дальше", wide
for prose in ("Fix the crash on start", "Adds a toggle", "abcdef is fixed"):
    assert notes.parse_fragment(frontmatter(en=prose), "ok.md").en.startswith(prose.split()[0]), prose
for commit in ("feat(ui): add a button", "fix: crash", "chore: bump", "ci: tune", "Fix: crash", "feat(ui) add"):
    with rejects(f"commit prefix {commit!r}"):
        notes.parse_fragment(frontmatter(en=commit), "bad.md")
for hashed in ("deadbeef is fixed", "0123456789abcdef0123456789abcdef01234567 dropped"):
    with rejects(f"commit hash {hashed!r}"):
        notes.parse_fragment(frontmatter(ru=hashed), "bad.md")

# Frontmatter itself is strict: required keys, known keys, once each, whole values.
with rejects("missing en"):
    notes.parse_fragment("---\nkind: feature\nru: Текст\n---\n", "bad.md")
with rejects("missing ru"):
    notes.parse_fragment("---\nkind: feature\nen: Text\n---\n", "bad.md")
with rejects("empty en"):
    notes.parse_fragment(frontmatter(en="   "), "bad.md")
with rejects("missing kind"):
    notes.parse_fragment("---\nen: Text\nru: Текст\n---\n", "bad.md")
with rejects("unknown kind"):
    notes.parse_fragment(frontmatter("improvement"), "bad.md")
with rejects("unknown key"):
    notes.parse_fragment("---\nkind: feature\nen: Text\nru: Текст\ntitle: x\n---\n", "bad.md")
with rejects("duplicate key"):
    notes.parse_fragment("---\nkind: feature\nen: Text\nen: Again\nru: Текст\n---\n", "bad.md")
with rejects("non-integer order"):
    notes.parse_fragment("---\nkind: feature\norder: first\nen: Text\nru: Текст\n---\n", "bad.md")
with rejects("no frontmatter"):
    notes.parse_fragment("A paragraph.\n", "bad.md")
with rejects("unclosed frontmatter"):
    notes.parse_fragment("---\nkind: feature\nen: Text\nru: Текст\n", "bad.md")
with rejects("body after frontmatter"):
    notes.parse_fragment(frontmatter() + "A paragraph.\n", "bad.md")

# Dates are the renderer's words, not the caller's.
assert notes.english_date(day) == "31 December 2026"
assert notes.russian_date(day) == "31 декабря 2026"
assert notes.parse_date("2026-12-31") == day
for bad in ("31.12.2026", "2026-13-01", "2026-12-32", ""):
    with rejects(f"date {bad!r}"):
        notes.parse_date(bad)

# Order: features first, then fixes; inside a kind by `order`, then file name.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch)
    write_fragment(root, "z-feature.md", order=5, en="Z", ru="Зет")
    write_fragment(root, "a-feature.md", order=5, en="A", ru="А")
    write_fragment(root, "m-fix.md", kind="fix", order=0, en="M", ru="Эм")
    write_fragment(root, "b-feature.md", order=1, en="B", ru="Бэ")
    fragments = notes.load_fragments(root)
    assert sorted(fragment.path.name for fragment in fragments) == [
        "a-feature.md", "b-feature.md", "m-fix.md", "z-feature.md",
    ], fragments
    section = notes.render_section(fragments, "1.2.3", day, "en")
    assert bullets(section) == ["- B", "- A", "- Z", "- Fix: M"], bullets(section)
    russian = notes.render_section(fragments, "1.2.3", day, "ru")
    assert bullets(russian) == ["- Бэ", "- А", "- Зет", "- Исправлено: Эм"], bullets(russian)
    assert section.splitlines()[0] == "## Atlas 1.2.3 · 31 December 2026"
    assert russian.splitlines()[0] == "## Atlas 1.2.3 · 31 декабря 2026"

    body = notes.render_release(fragments, "1.2.3", day, "v1.2.2", "abc123", "example/atlas")
    lines = body.splitlines()
    assert lines[0] == "## Atlas 1.2.3 · 31 декабря 2026", lines[0]
    assert lines.index("<details>") < lines.index("</details>"), lines
    fold = lines.index("<summary>English</summary>")
    assert lines[fold + 2] == "## Atlas 1.2.3 · 31 December 2026", lines[fold : fold + 3]
    assert body.endswith(
        "[Полный список изменений](https://github.com/example/atlas/compare/v1.2.2...abc123)\n"
    ), body[-120:]
    assert "abc123" in body.rsplit("\n", 2)[-2]
    assert "commit/" not in body and " — @" not in body and "github-actions" not in body

    # The first release has nothing to compare against.
    first = notes.render_release(fragments, "1.2.3", day, "", "abc123", "example/atlas")
    assert first.endswith("[Полный список изменений](https://github.com/example/atlas/commits/abc123)\n"), first[-120:]

# The strict lint refuses an empty set; a release does not.
assert notes.load_fragments(Path(".") / "__no_changelog__") == []
with rejects("empty fragment set"):
    notes.require_fragments([])
assert notes.require_fragments(fragments) == 4

COMPARE = "[Полный список изменений](https://github.com/example/atlas/compare/v1.2.2...abc123)\n"

# Zero fragments: the body is the compare link alone, and the stable flags
# write nothing and consume nothing.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch)
    (root / "changelog" / "unreleased").mkdir(parents=True)
    for name in ("CHANGELOG.md", "CHANGELOG.ru.md"):
        (root / name).write_text("# Changelog\n", encoding="utf-8")
    body = notes.release(
        "1.2.3", "v1.2.2", "abc123", day, "example/atlas",
        root=root, notes_file=root / "notes.md", write_changelog=True, consume=True,
    )
    assert body == COMPARE, body
    assert "## Atlas" not in body and "<details>" not in body, body
    assert (root / "notes.md").read_text(encoding="utf-8") == body
    for name in ("CHANGELOG.md", "CHANGELOG.ru.md"):
        assert (root / name).read_text(encoding="utf-8") == "# Changelog\n", name

# Zero fragments through the CLI: exit 0, a notes file, no changelog touched.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    (root / "changelog" / "unreleased").mkdir(parents=True)
    cwd = os.getcwd()
    os.chdir(root)
    try:
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": "example/atlas"}):
            code, failure = run_cli([
                "--release", "--version", "1.2.3-nightly.1", "--previous", "v1.2.2",
                "--head", "abc123", "--date", "2026-12-31", "--notes-file", "release-notes.md",
                "--write-changelog", "--consume",
            ])
        assert (code, failure) == (0, None), failure
    finally:
        os.chdir(cwd)
    assert (root / "release-notes.md").read_text(encoding="utf-8") == COMPARE
    assert not (root / "CHANGELOG.md").exists() and not (root / "CHANGELOG.ru.md").exists()

# A malformed fragment is skipped with a warning; the valid one still renders,
# and only the fragment that rendered is consumed.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    broken = root / "changelog" / "unreleased" / "broken.md"
    broken.parent.mkdir(parents=True)
    broken.write_text('---\nkind: feature\nen: "fix: crash"\nru: Падение\n---\n', encoding="utf-8")
    rendered = write_fragment(root, "good.md", en="Search finds notes", ru="Поиск находит заметки")
    for name in ("CHANGELOG.md", "CHANGELOG.ru.md"):
        (root / name).write_text("# Changelog\n", encoding="utf-8")
    with rejects("strict lint on the broken fragment"):
        notes.check(root)
    complaint = io.StringIO()
    with contextlib.redirect_stderr(complaint):
        body = notes.release(
            "1.2.3", "v1.2.2", "abc123", day, "example/atlas",
            root=root, notes_file=root / "notes.md", write_changelog=True, consume=True,
        )
    assert "broken.md" in complaint.getvalue() and "skipped" in complaint.getvalue(), complaint.getvalue()
    assert body.startswith("## Atlas 1.2.3 · 31 декабря 2026\n\n- Поиск находит заметки\n"), body
    assert "- Search finds notes\n" in body, body
    assert not rendered.exists() and broken.exists(), "only the rendered fragment is consumed"
    assert "## Atlas 1.2.3 · 31 December 2026" in (root / "CHANGELOG.md").read_text(encoding="utf-8")

# The whole stable path: notes written, both changelogs prepended, fragments deleted.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    write_fragment(root, "f.md", kind="feature", en="Search finds notes", ru="Поиск находит заметки")
    write_fragment(root, "x.md", kind="fix", order=1, en="Crash on start", ru="Падение при старте")
    (root / "CHANGELOG.md").write_text(
        "# Changelog\n\n## Atlas 1.2.2 · 30 December 2026\n\n- Old thing\n", encoding="utf-8"
    )
    (root / "CHANGELOG.ru.md").write_text(
        "# Changelog\n\n## Atlas 1.2.2 · 30 декабря 2026\n\n- Старое\n", encoding="utf-8"
    )
    cwd = os.getcwd()
    os.chdir(root)
    try:
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": "example/atlas"}):
            code, failure = run_cli([
                "--release", "--version", "1.2.3", "--previous", "v1.2.2", "--head", "abc123",
                "--date", "2026-12-31", "--notes-file", "release-notes.md",
                "--write-changelog", "--consume",
            ])
        assert (code, failure) == (0, None), failure
    finally:
        os.chdir(cwd)
    body = (root / "release-notes.md").read_text(encoding="utf-8")
    assert body.startswith("## Atlas 1.2.3 · 31 декабря 2026\n\n- Поиск находит заметки\n- Исправлено: Падение при старте\n"), body
    assert "\n- Search finds notes\n- Fix: Crash on start\n" in body, body
    for path in (root / "changelog" / "unreleased").glob("*.md"):
        raise AssertionError(f"fragment left behind: {path}")
    english = (root / "CHANGELOG.md").read_text(encoding="utf-8").splitlines()
    russian = (root / "CHANGELOG.ru.md").read_text(encoding="utf-8").splitlines()
    assert english[0] == "# Changelog" and english[2] == "## Atlas 1.2.3 · 31 December 2026", english[:4]
    assert english.index("## Atlas 1.2.3 · 31 December 2026") < english.index("## Atlas 1.2.2 · 30 December 2026")
    assert "## Atlas 1.2.3 · 31 декабря 2026" in russian, russian[:4]
    assert "- Old thing" in english and "- Старое" in russian
    assert english[-1] == "- Old thing" and russian[-1] == "- Старое", (english[-1], russian[-1])

    # Writing the same version twice warns, still writes the notes, and keeps
    # the fragment: the release never fails over the changelog.
    before = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    write_fragment(root, "again.md", en="Again", ru="Снова")
    body = notes.release(
        "1.2.3", "v1.2.2", "abc123", day, "example/atlas",
        root=root, notes_file=root / "notes.md", write_changelog=True, consume=True,
    )
    assert "## Atlas 1.2.3" in body
    assert (root / "changelog" / "unreleased" / "again.md").exists()
    assert (root / "CHANGELOG.md").read_text(encoding="utf-8") == before
    assert (root / "notes.md").exists()

# A nightly renders notes only: no changelog files, no deletions.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch)
    fragment = write_fragment(root, "n.md", en="Nightly builds", ru="Ночные сборки")
    body = notes.release(
        "1.2.3-nightly.1", "v1.2.2", "abc123", day, "example/atlas", root=root, notes_file=root / "notes.md"
    )
    assert "## Atlas 1.2.3-nightly.1 · 31 декабря 2026" in body
    assert fragment.exists()
    assert not (root / "CHANGELOG.md").exists() and not (root / "CHANGELOG.ru.md").exists()
    assert (root / "notes.md").read_text(encoding="utf-8") == body

# --check is the strict lint: it passes with fragments, validates all of them,
# and refuses an empty set.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    write_fragment(root, "good.md")
    cwd = os.getcwd()
    os.chdir(root)
    try:
        assert run_cli(["--check"]) == (0, None)
        write_fragment(root, "bad.md", en="fix: crash", ru="Падение")
        code, failure = run_cli(["--check"])
        assert code is None and "commit type" in str(failure), failure
        (root / "changelog" / "unreleased" / "bad.md").unlink()
        (root / "changelog" / "unreleased" / "good.md").unlink()
        code, failure = run_cli(["--check"])
        assert code is None and "no changelog fragments" in str(failure), failure
        assert run_cli(["--check", "--release"])[0] is None
        assert run_cli([])[0] is None
    finally:
        os.chdir(cwd)

# The CLI refuses a request it cannot fulfil honestly.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    write_fragment(root, "good.md")
    cwd = os.getcwd()
    os.chdir(root)
    try:
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": "example/atlas"}):
            for argv, wanted in (
                (["--release", "--version", "1.2.3", "--head", "abc123", "--date", "2026-13-01"], "--date"),
                (["--release", "--head", "abc123", "--date", "2026-12-31"], "--version"),
                (["--release", "--version", "1.2.3", "--date", "2026-12-31"], "--head"),
                (["--release", "--version", "1.2.3", "--head", "abc123"], "--date"),
            ):
                code, failure = run_cli(argv)
                assert code is None and wanted in str(failure), (argv, failure)
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": ""}):
            code, failure = run_cli([
                "--release", "--version", "1.2.3", "--head", "abc123", "--date", "2026-12-31",
            ])
            assert code is None and "GITHUB_REPOSITORY" in str(failure), failure
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": "example/atlas"}):
            assert run_cli([
                "--release", "--version", "1.2.3", "--previous", "v1.2.2", "--head", "abc123",
                "--date", "2026-12-31", "--notes-file", "notes.md",
            ]) == (0, None)
        assert (root / "notes.md").exists()
        assert (root / "changelog" / "unreleased" / "good.md").exists()
    finally:
        os.chdir(cwd)

# A retried stable publication has no fragments to render: the changelogs the
# version commit carried render the same notes, and nothing is written again.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    released_changelog(root)
    before = {name: (root / name).read_text(encoding="utf-8") for name in ("CHANGELOG.md", "CHANGELOG.ru.md")}
    body = notes.release(
        "1.2.3", "v1.2.2", "abc123", day, "example/atlas",
        root=root, notes_file=root / "release-notes.md", write_changelog=True, consume=True,
    )
    assert body.startswith(
        "## Atlas 1.2.3 · 31 декабря 2026\n\n- Поиск находит заметки\n- Исправлено: Падение при старте\n"
    ), body
    assert "<details>\n<summary>English</summary>" in body
    assert "\n## Atlas 1.2.3 · 31 December 2026\n\n- Search finds notes\n- Fix: Crash on start\n" in body
    assert body.endswith("[Полный список изменений](https://github.com/example/atlas/compare/v1.2.2...abc123)\n")
    assert "Old thing" not in body and "Старое" not in body, body
    assert (root / "release-notes.md").read_text(encoding="utf-8") == body
    assert {name: (root / name).read_text(encoding="utf-8") for name in before} == before

    # One changelog without the section is no retry: with nothing to render the
    # notes are the compare link alone, and neither file is touched.
    (root / "CHANGELOG.ru.md").write_text("# Changelog\n", encoding="utf-8")
    partial = notes.release(
        "1.2.3", "v1.2.2", "abc123", day, "example/atlas",
        root=root, notes_file=root / "missing.md", write_changelog=True, consume=True,
    )
    assert partial == COMPARE, partial
    assert (root / "missing.md").read_text(encoding="utf-8") == partial
    assert (root / "CHANGELOG.md").read_text(encoding="utf-8") == before["CHANGELOG.md"]
    assert (root / "CHANGELOG.ru.md").read_text(encoding="utf-8") == "# Changelog\n"

# --check accepts a released version only when both changelogs carry it.
with tempfile.TemporaryDirectory() as scratch:
    root = Path(scratch).resolve()
    cwd = os.getcwd()
    os.chdir(root)
    try:
        assert run_cli(["--check", "--version", "1.2.3"])[0] is None
        released_changelog(root)
        assert run_cli(["--check", "--version", "1.2.3"]) == (0, None)
        assert run_cli(["--check", "--version", "9.9.9"])[0] is None
        # Without the version there is nothing to look up: an empty set stays a failure.
        assert run_cli(["--check"])[0] is None
        (root / "CHANGELOG.ru.md").write_text("# Changelog\n", encoding="utf-8")
        code, failure = run_cli(["--check", "--version", "1.2.3"])
        assert code is None and "no changelog fragments" in str(failure), failure
        (root / "CHANGELOG.ru.md").write_text(RELEASED_RU, encoding="utf-8")
        # The fragments still win when they exist: the version need not be in a changelog yet.
        write_fragment(root, "next.md")
        assert run_cli(["--check", "--version", "9.9.9"]) == (0, None)
    finally:
        os.chdir(cwd)

print("Release notes checks passed")
