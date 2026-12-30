/// A note named in a journal entry. The entry stays a line of text, so the
/// note stands in it as `[name](atlas://note/<id>)`: the graph finds it by the
/// address, and a reader without the library still has the name.
///
/// A field shows only `@name`. The address waits beside the text and goes back
/// in at the save, for as long as the whole name stands in the field.
import { signal } from "nsh";
import { noteTitle } from "./note-mention";

const ADDRESS = "atlas://note/";
const LINK = /\[((?:\\.|[^\\[\]])*)\]\(atlas:\/\/note\/([^\s()<>]+)\)/g;

type Named = { id: string; label: string; raw: string };
type Piece = string | Named;

/// An address the graph and this file read back whole: brackets and a full stop
/// would end it early.
const addressOf = (id: string) =>
  ADDRESS +
  encodeURIComponent(id).replace(
    /[!'()*.]/g,
    (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`,
  );

function idOf(address: string) {
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
}

export function journalPieces(text: string): Piece[] {
  if (!text.includes(ADDRESS)) return text ? [text] : [];
  const pieces: Piece[] = [];
  let read = 0;
  for (const found of text.matchAll(LINK)) {
    const at = found.index ?? 0;
    if (at > read) pieces.push(text.slice(read, at));
    pieces.push({
      id: idOf(found[2]!),
      label: found[1]!.replace(/\\(.)/g, "$1"),
      raw: found[0],
    });
    read = at + found[0].length;
  }
  if (read < text.length) pieces.push(text.slice(read));
  return pieces;
}

/// The note's name now; the one it had at the save when it is gone.
export const namedAs = (note: Named) =>
  noteTitle(note.id) ?? (note.label || "Без названия");

/// The entry as it is read: names, no addresses.
export const journalWords = (text: string) =>
  journalPieces(text)
    .map((piece) => (typeof piece === "string" ? piece : namedAs(piece)))
    .join("");

type Known = { words: string; raw: string };
type Link = Known & { from: number };

const oneLine = (name: string) => name.replace(/\s+/g, " ").trim();
const endOf = (link: Link) => link.from + link.words.length;

export function createLinkedText() {
  const text = signal("");
  const links = signal<Link[]>([]);
  /// Every note named here so far, the last one first: a name that an undo or
  /// a paste brings back is a link again.
  let known: Known[] = [];

  const remember = ({ words, raw }: Known) => {
    known = [{ words, raw }, ...known.filter((one) => one.raw !== raw)];
  };

  /// Takes the text the field holds now; answers where its caret is.
  function change(next: string): number {
    const old = text();
    const shorter = Math.min(old.length, next.length);
    let from = 0;
    while (from < shorter && old[from] === next[from]) from += 1;
    let same = 0;
    while (
      same < shorter - from &&
      old[old.length - 1 - same] === next[next.length - 1 - same]
    )
      same += 1;
    const to = old.length - same;
    const caret = next.length - same;
    const kept: Link[] = [];
    for (const link of links()) {
      if (endOf(link) <= from) kept.push(link);
      else if (link.from >= to)
        kept.push({ ...link, from: link.from + caret - to });
    }
    // The longest first: one name may begin another.
    const names = [...known].sort((a, b) => b.words.length - a.words.length);
    for (const { words, raw } of names) {
      let at = next.indexOf(words, Math.max(0, from - words.length));
      for (; at >= 0 && at <= caret; at = next.indexOf(words, at + 1)) {
        const end = at + words.length;
        if (!kept.some((link) => link.from < end && endOf(link) > at))
          kept.push({ from: at, words, raw });
      }
    }
    links.set(kept);
    text.set(next);
    return caret;
  }

  /// The text as it is shown, cut at its links.
  function pieces(): (string | Known)[] {
    const shown = text();
    const cut: (string | Known)[] = [];
    let read = 0;
    for (const link of [...links()].sort((a, b) => a.from - b.from)) {
      if (link.from > read) cut.push(shown.slice(read, link.from));
      cut.push(link);
      read = endOf(link);
    }
    if (read < shown.length) cut.push(shown.slice(read));
    return cut;
  }

  return {
    text,
    change,
    /// Opens a stored text.
    set(stored: string) {
      const found: Link[] = [];
      known = [];
      let shown = "";
      for (const piece of journalPieces(stored)) {
        if (typeof piece === "string") {
          shown += piece;
          continue;
        }
        const words = `@${oneLine(namedAs(piece))}`;
        const link = { from: shown.length, words, raw: piece.raw };
        found.push(link);
        remember(link);
        shown += words;
      }
      links.set(found);
      text.set(shown);
    },
    /// Names a note in place of what stands between `from` and `to`; answers
    /// where the caret goes.
    put(from: number, to: number, note: { id: string; title: string }) {
      const title = oneLine(note.title);
      const words = `@${title}`;
      const rest = text().slice(to);
      const space = /^\s/.test(rest) ? "" : " ";
      change(text().slice(0, from) + words + space + rest);
      const end = from + words.length;
      const link = {
        from,
        words,
        raw: `[${title.replace(/[\\[\]]/g, "\\$&")}](${addressOf(note.id)})`,
      };
      links.set([
        ...links().filter((one) => endOf(one) <= from || one.from >= end),
        link,
      ]);
      remember(link);
      return end + 1;
    },
    pieces,
    /// The text as it is stored.
    raw: () =>
      pieces()
        .map((piece) => (typeof piece === "string" ? piece : piece.raw))
        .join(""),
  };
}

export type LinkedText = ReturnType<typeof createLinkedText>;
