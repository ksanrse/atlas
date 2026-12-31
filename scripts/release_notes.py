"""Changelog: `changelog/unreleased/*.md` fragments rendered into release notes.

`--release --version V --previous TAG --head SHA --date YYYY-MM-DD` renders the
release body from those fragments; the stable channel adds `--write-changelog
--consume`, a nightly only renders notes. A malformed fragment is skipped with
a warning, and a release with no valid fragment still succeeds: its body is the
compare link alone. `--check` is the optional strict lint no release calls.

A fragment is frontmatter alone:

    ---
    kind: feature
    order: 10
    en: "**Own caption buttons.** The title bar now draws them."
    ru: "**Свои кнопки окна.** Заголовок теперь рисует их."
    ---

`kind` is `feature` or `fix`; `en` and `ru` are the text a person reads. The
entries come from the fragments alone: nothing is invented from the commits
that shipped them.
"""

import argparse
import json
import os
import re
import sys
from dataclasses import dataclass
from datetime import date
from pathlib import Path

PRODUCT = "Atlas"
FRAGMENTS = Path("changelog") / "unreleased"
CHANGELOG_EN = Path("CHANGELOG.md")
CHANGELOG_RU = Path("CHANGELOG.ru.md")
CHANGELOG_HEADING = "# Changelog"
KEYS = ("kind", "order", "en", "ru")
KINDS = ("feature", "fix")
LANGUAGES = ("en", "ru")
FIX_PREFIX = {"en": "Fix: ", "ru": "Исправлено: "}

MONTHS_EN = (
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
)
MONTHS_RU = (
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
)

# Commit types and hashes are the tools' vocabulary: a fragment carries what a
# person reads. `Fix the crash` is prose; `fix:` and `feat(ui)` are not.
COMMIT_TYPES = "feat|fix|perf|chore|ci|docs|test|refactor|build|style|revert"
COMMIT_PREFIX = re.compile(rf"^(?:{COMMIT_TYPES})(?:\([^)]*\))?!?:", re.IGNORECASE)
COMMIT_SCOPE = re.compile(rf"^(?:{COMMIT_TYPES})\(", re.IGNORECASE)
HEX_SHA = re.compile(r"^[0-9a-fA-F]{7,40}\b")
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class ChangelogError(Exception):
    """A fragment, or a release request, that cannot produce honest notes."""


@dataclass(frozen=True)
class Fragment:
    kind: str
    order: int
    en: str
    ru: str
    path: Path


def english_date(day):
    return f"{day.day} {MONTHS_EN[day.month - 1]} {day.year}"


def russian_date(day):
    return f"{day.day} {MONTHS_RU[day.month - 1]} {day.year}"


def parse_date(value):
    """The `YYYY-MM-DD` a release is dated with; the words are the renderer's."""
    text = (value or "").strip()
    if not ISO_DATE.fullmatch(text):
        raise ChangelogError(f"--date must be YYYY-MM-DD, got {value!r}")
    try:
        return date.fromisoformat(text)
    except ValueError:
        raise ChangelogError(f"--date is not a real day: {value!r}") from None


def _closing_quote(raw):
    escaped = False
    for index in range(1, len(raw)):
        char = raw[index]
        if escaped:
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == '"':
            return index
    return -1


def _value(raw, lines, index, name):
    """One scalar, joining the following lines of an unterminated quote."""
    raw = raw.strip()
    if raw.startswith('"'):
        while True:
            end = _closing_quote(raw)
            if end != -1:
                trailing = raw[end + 1 :].strip()
                if trailing:
                    raise ChangelogError(f"{name}: unexpected text after the quoted value: {trailing!r}")
                try:
                    return json.loads(raw[: end + 1]), index
                except json.JSONDecodeError as error:
                    raise ChangelogError(f"{name}: bad quoted value: {error.msg}") from None
            if index >= len(lines):
                raise ChangelogError(f"{name}: unterminated quoted value")
            raw = f"{raw} {lines[index].strip()}"
            index += 1
    if raw.startswith("'"):
        if len(raw) < 2 or not raw.endswith("'"):
            raise ChangelogError(f"{name}: unterminated quoted value")
        return raw[1:-1].replace("''", "'"), index
    return raw, index


def user_text(raw, language, name):
    """The bullet text: whitespace collapsed, one list marker dropped, no tool talk."""
    text = " ".join(raw.split())
    if text.startswith("- "):
        text = text[2:].strip()
    if not text:
        raise ChangelogError(f"{name}: `{language}` is empty")
    if COMMIT_PREFIX.match(text) or COMMIT_SCOPE.match(text):
        raise ChangelogError(f"{name}: `{language}` starts with a commit type; write what a person sees")
    if HEX_SHA.match(text):
        raise ChangelogError(f"{name}: `{language}` starts with a commit hash")
    return text


def parse_fragment(text, path="<fragment>"):
    name = str(path)
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        raise ChangelogError(f"{name}: the fragment must start with ---")
    fields = {}
    index = 1
    closed = False
    while index < len(lines):
        line = lines[index]
        index += 1
        if line.strip() == "---":
            closed = True
            break
        if not line.strip():
            continue
        if line[0].isspace():
            raise ChangelogError(f"{name}: unexpected indented line {line.strip()!r}")
        key, separator, raw = line.partition(":")
        if not separator:
            raise ChangelogError(f"{name}: expected `key: value`, got {line.strip()!r}")
        key = key.strip()
        if key in fields:
            raise ChangelogError(f"{name}: duplicate key {key!r}")
        if key not in KEYS:
            raise ChangelogError(f"{name}: unknown key {key!r}; expected one of {', '.join(KEYS)}")
        fields[key], index = _value(raw, lines, index, name)
    if not closed:
        raise ChangelogError(f"{name}: the frontmatter is not closed with ---")
    if any(line.strip() for line in lines[index:]):
        raise ChangelogError(f"{name}: a fragment holds frontmatter only; put the text in en and ru")

    kind = fields.get("kind")
    if kind is None:
        raise ChangelogError(f"{name}: missing `kind`")
    kind = kind.strip()
    if kind not in KINDS:
        raise ChangelogError(f"{name}: `kind` is {kind!r}; expected feature or fix")
    order_raw = fields.get("order")
    if order_raw is None:
        order = 0
    else:
        try:
            order = int(order_raw.strip())
        except ValueError:
            raise ChangelogError(f"{name}: `order` must be an integer, got {order_raw!r}") from None
    texts = {}
    for language in LANGUAGES:
        raw = fields.get(language)
        if raw is None:
            raise ChangelogError(f"{name}: missing `{language}`")
        texts[language] = user_text(raw, language, name)
    return Fragment(kind=kind, order=order, en=texts["en"], ru=texts["ru"], path=Path(path))


def warn(message):
    print(f"warning: {message}", file=sys.stderr)


def load_fragments(root=Path("."), strict=False):
    """Every valid fragment; a broken one is skipped with a warning unless `strict`."""
    directory = Path(root) / FRAGMENTS
    if not directory.is_dir():
        return []
    fragments = []
    for path in sorted(directory.glob("*.md")):
        if not path.is_file():
            continue
        try:
            fragments.append(parse_fragment(path.read_text(encoding="utf-8"), path))
        except ChangelogError as error:
            if strict:
                raise
            warn(f"{error}; skipped")
        except OSError as error:
            if strict:
                raise ChangelogError(f"{path}: cannot read: {error}") from None
            warn(f"{path}: cannot read: {error}; skipped")
    return fragments


def no_fragments():
    return f"no changelog fragments in {FRAGMENTS.as_posix()}: write what a person sees"


def require_fragments(fragments):
    """The strict lint's verdict when no fragment and no released section can supply text."""
    if not fragments:
        raise ChangelogError(no_fragments())
    return len(fragments)


def ordered(fragments):
    """Features first, then fixes; inside a kind by `order`, then by file name."""
    return sorted(fragments, key=lambda fragment: (fragment.kind != "feature", fragment.order, fragment.path.name))


def heading(version, day, language):
    when = english_date(day) if language == "en" else russian_date(day)
    return f"## {PRODUCT} {version} · {when}"


def render_section(fragments, version, day, language):
    lines = [heading(version, day, language), ""]
    for fragment in ordered(fragments):
        prefix = "" if fragment.kind == "feature" else FIX_PREFIX[language]
        lines.append(f"- {prefix}{getattr(fragment, language)}")
    return "\n".join(lines)


def compare_url(repository, previous, head):
    if previous:
        return f"https://github.com/{repository}/compare/{previous}...{head}"
    return f"https://github.com/{repository}/commits/{head}"


def render_body(sections, previous, head, repository):
    """The release a person reads: Russian first, English behind the fold, the diff below.

    With nothing to render (`sections` is None) the body is the compare link
    alone: no section, no invented text.
    """
    footer = f"[Полный список изменений]({compare_url(repository, previous, head)})\n"
    if sections is None:
        return footer
    return (
        f"{sections['ru']}\n\n"
        "<details>\n<summary>English</summary>\n\n"
        f"{sections['en']}\n\n"
        "</details>\n\n"
        f"{footer}"
    )


def render_release(fragments, version, day, previous, head, repository):
    sections = {language: render_section(fragments, version, day, language) for language in LANGUAGES}
    return render_body(sections, previous, head, repository)


def _read_changelog(path):
    if not path.exists():
        return [CHANGELOG_HEADING]
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError as error:
        raise ChangelogError(f"{path}: cannot read: {error}") from None
    if not lines or lines[0].strip() != CHANGELOG_HEADING:
        raise ChangelogError(f"{path}: must start with `{CHANGELOG_HEADING}`")
    return lines


def _find_section(lines, version):
    """One version's section from a changelog: from its heading to the next one."""
    marker = f"## {PRODUCT} {version}"
    start = None
    for index, line in enumerate(lines):
        if line == marker or line.startswith(f"{marker} "):
            start = index
            break
    if start is None:
        return None
    end = start + 1
    while end < len(lines) and not lines[end].startswith("## "):
        end += 1
    return "\n".join(lines[start:end]).strip("\n")


def write_changelogs(root, version, sections):
    """Prepend the new sections below `# Changelog`; a version already there is an error."""
    root = Path(root)
    prepared = []
    for path, section in ((root / CHANGELOG_EN, sections["en"]), (root / CHANGELOG_RU, sections["ru"])):
        lines = _read_changelog(path)
        if _find_section(lines, version) is not None:
            raise ChangelogError(f"{path}: {PRODUCT} {version} is already in the changelog")
        rest = "\n".join(lines[1:]).strip("\n")
        content = f"{CHANGELOG_HEADING}\n\n{section.strip()}\n"
        if rest:
            content += f"\n{rest}\n"
        prepared.append((path, content))
    for path, content in prepared:
        path.write_text(content, encoding="utf-8", newline="\n")
    return [path for path, _ in prepared]


def released_sections(root=Path("."), version=None):
    """Both changelogs' sections for a version, or None when either lacks it."""
    version = (version or "").strip()
    if not version:
        return None
    sections = {}
    for language, name in (("en", CHANGELOG_EN), ("ru", CHANGELOG_RU)):
        section = _find_section(_read_changelog(Path(root) / name), version)
        if section is None:
            return None
        sections[language] = section
    return sections


def check(root=Path("."), version=None):
    """The optional strict lint: valid fragments, or a version both changelogs already carry."""
    fragments = load_fragments(root, strict=True)
    if not fragments and released_sections(root, version) is not None:
        return 0
    return require_fragments(fragments)


def release(
    version,
    previous,
    head,
    day,
    repository,
    root=Path("."),
    notes_file=Path("release-notes.md"),
    write_changelog=False,
    consume=False,
):
    """Render one release and, on the stable channel, write the changelogs and consume the fragments.

    Broken fragments never stop a release: they are skipped with a warning, and
    when nothing valid rendered the notes carry the compare link alone. The
    changelogs are then left untouched, as are the fragments themselves.
    """
    fragments = load_fragments(root)
    version = (version or "").strip()
    if not version:
        raise ChangelogError("--release needs --version")
    if not (head or "").strip():
        raise ChangelogError("--release needs --head")
    if not (repository or "").strip():
        raise ChangelogError("GITHUB_REPOSITORY is not set: the compare link needs it")
    day = day if isinstance(day, date) else parse_date(day)
    if fragments:
        sections = {language: render_section(fragments, version, day, language) for language in LANGUAGES}
    else:
        # A retried stable publication follows the version commit that consumed
        # the fragments: the changelogs it already carries render the same
        # notes, and there is nothing left to write or delete.
        sections = released_sections(root, version)
        write_changelog = consume = False
        if sections is not None:
            print(f"{PRODUCT} {version} is already in the changelogs: rendering the notes from them")
        else:
            # The changelog is an ideal, never a release gate: a release without
            # fragments has no section to tell, not a reason to fail.
            warn(f"{PRODUCT} {version}: nothing to render, the notes carry the compare link alone")
    body = render_body(sections, previous, head, repository)
    recorded = not write_changelog
    if write_changelog:
        try:
            write_changelogs(root, version, sections)
            recorded = True
        except (ChangelogError, OSError) as error:
            # The changelog is an ideal: a history it refuses (a version
            # already written, an unwritable file) is a warning, not a failed
            # release.
            warn(f"could not write the changelog — the release continues ({error})")
    if notes_file:
        Path(notes_file).write_text(body, encoding="utf-8", newline="\n")
    if consume and not recorded:
        warn("the changelog was not written — fragments left for a retry")
    elif consume:
        try:
            for fragment in fragments:
                fragment.path.unlink()
            print(f"Consumed {len(fragments)} changelog fragment(s)")
        except OSError as error:
            warn(f"could not delete the rendered fragments — the release continues ({error})")
    return body


def build_parser():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument(
        "--check", action="store_true",
        help="strict lint: validate every fragment, or accept a version both changelogs already carry",
    )
    parser.add_argument("--release", action="store_true", help="render the release from the fragments")
    parser.add_argument("--version", help="the version the release carries, without the tag's `v`")
    parser.add_argument("--previous", default="", help="the published tag this release follows")
    parser.add_argument("--head", help="the commit the release is built from")
    parser.add_argument("--date", help="the release day, YYYY-MM-DD")
    parser.add_argument("--notes-file", default="release-notes.md", help="where the release body is written")
    parser.add_argument("--write-changelog", action="store_true", help="prepend the section to CHANGELOG.md and CHANGELOG.ru.md")
    parser.add_argument("--consume", action="store_true", help="delete the fragments once the release rendered")
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        if args.check and args.release:
            raise ChangelogError("pass either --check or --release, not both")
        if args.check:
            count = check(Path("."), args.version)
            if count:
                print(f"Changelog: {count} fragment(s) ready")
            else:
                print(f"Changelog: {PRODUCT} {(args.version or '').strip()} is already released")
            return 0
        if not args.release:
            raise ChangelogError("pass --check or --release")
        if not args.version:
            raise ChangelogError("--release needs --version")
        if not args.head:
            raise ChangelogError("--release needs --head")
        if not args.date:
            raise ChangelogError("--release needs --date YYYY-MM-DD")
        repository = os.environ.get("GITHUB_REPOSITORY", "").strip()
        release(
            args.version,
            args.previous,
            args.head,
            args.date,
            repository,
            notes_file=Path(args.notes_file),
            write_changelog=args.write_changelog,
            consume=args.consume,
        )
        print(f"Wrote {args.notes_file}")
    except ChangelogError as error:
        raise SystemExit(str(error)) from None
    return 0


if __name__ == "__main__":
    sys.exit(main())
