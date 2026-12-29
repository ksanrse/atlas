// A note as the library shows it, made from the note itself. The host makes
// these for its own notes (`src/store/note_row.rs`, the same rules, held to one
// answer by `fixtures/notes/rows.json`); this is for a screen that keeps its
// notes itself, as the phone does.
import { receiveNoteBody } from "./note-body";
import type { Note, NoteBody, NoteContent, NoteLink, NoteRow } from "./state";

const ADDRESS = "atlas://note/";
/// The blocks looked at for the line of the list.
const BLOCKS = 14;
/// How much of the line stands on each side of a name.
const BEFORE = 40;
const AFTER = 60;

type Node = {
  type?: string;
  text?: unknown;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: Node[];
};
type Block = { readable: boolean; text: string };

const childrenOf = (node: Node | null | undefined): Node[] =>
  Array.isArray(node?.content) ? node.content : [];

export function bodyOf(note: Note): NoteBody {
  const preview = previewOf(note.doc);
  return {
    ...note,
    preview,
    ...(!preview && { wordless: contentOf(note) }),
    links: linksOf(note.doc),
  };
}

export function rowOf(note: Note): NoteRow {
  const { doc: _, text: __, ...row } = bodyOf(note);
  return row;
}

export const rowsOf = (library: readonly Note[]) => library.map(rowOf);

/// Answers a request for a note's text out of `library`.
export function bodiesFrom(library: () => readonly Note[]) {
  return (id: string, request: number) => {
    const note = library().find((other) => other.id === id);
    receiveNoteBody({ id, request, note: note ? bodyOf(note) : null });
  };
}

/// The first line of a note's text; empty when there is nothing to show.
function previewOf(doc: unknown): string {
  const blocks: Block[] = [];
  let seen = 0;
  const walk = (node: Node) => {
    for (const child of childrenOf(node)) {
      if (seen >= BLOCKS) return;
      const type = child?.type;
      if (type === "paragraph" || type === "heading" || type === "codeBlock") {
        const text = wordsIn(child);
        if (!text) continue;
        seen += 1;
        blocks.push({ readable: type === "paragraph", text: text.trim() });
      } else if (type === "horizontalRule" || type === "table") seen += 1;
      else walk(child);
    }
  };
  walk(doc as Node);
  const worded = blocks.filter((block) => block.text);
  const line = (worded.find((block) => block.readable) ?? worded[0])?.text;
  if (!line) return "";
  return line.length > 80 ? `${head(line, 78)}…` : line;
}

/// What a note with no first line has instead (`src/store/note_content.rs`).
function contentOf(note: Note): NoteContent {
  if (note.unreadable) return "other";
  const found = contentIn((note.doc as Node | null)?.content);
  return found === "empty" && note.text.trim() ? "other" : found;
}

function contentIn(content: unknown): NoteContent {
  if (content === undefined || content === null) return "empty";
  if (!Array.isArray(content)) return "other";
  const found = new Set(content.map(contentOfBlock));
  found.delete("empty");
  const [one = "empty"] = found;
  return found.size > 1 ? "other" : one;
}

function contentOfBlock(node: Node | null): NoteContent {
  switch (node?.type) {
    case "paragraph":
      return contentIn(node.content);
    case "hardBreak":
      return "empty";
    case "text":
      return typeof node.text === "string" && !node.text.trim()
        ? "empty"
        : "other";
    case "table":
      return "table";
    case "image":
      return "picture";
    default:
      return "other";
  }
}

function wordsIn(node: Node): string {
  if (typeof node?.text === "string") return node.text;
  return childrenOf(node).map(wordsIn).join("");
}

/// Half of a character that takes two units is a mark of a broken text.
const head = (text: string, units: number) =>
  text.slice(0, units).replace(/[\uD800-\uDBFF]$/, "");
const tail = (text: string, units: number) =>
  text.slice(-units).replace(/^[\uDC00-\uDFFF]/, "");

function addressOf(node: Node): string | null {
  const href = node.marks?.find((mark) => mark.type === "link")?.attrs?.href;
  return typeof href === "string" && href.startsWith(ADDRESS) ? href : null;
}

// Both cuts fall between words: half a word reads as a typo.
export const wordsBefore = (words: string) =>
  words.length > BEFORE
    ? `…${tail(words, BEFORE).replace(/^\S*\s+/, "")}`
    : words;
export const wordsAfter = (words: string) =>
  words.length > AFTER
    ? `${head(words, AFTER).replace(/\s+\S*$/, "")}…`
    : words;

/// The notes `doc` names, each once, with the first line that names it.
function linksOf(doc: unknown): NoteLink[] {
  const found = new Map<string, NoteLink>();
  const walk = (node: Node) => {
    let words = "";
    const spans: { href: string; from: number; to: number }[] = [];
    for (const child of childrenOf(node)) {
      walk(child);
      if (typeof child?.text !== "string") continue;
      const from = words.length;
      words += child.text;
      const href = addressOf(child);
      if (!href) continue;
      const last = spans[spans.length - 1];
      // A name of mixed looks is several pieces under one address.
      if (last && last.href === href && last.to === from)
        last.to = words.length;
      else spans.push({ href, from, to: words.length });
    }
    for (const { href, from, to } of spans) {
      const id = decodeURIComponent(href.slice(ADDRESS.length));
      if (!found.has(id))
        found.set(id, {
          id,
          before: wordsBefore(words.slice(0, from)),
          after: wordsAfter(words.slice(to)),
        });
    }
  };
  walk(doc as Node);
  return [...found.values()];
}

/// Notes that are new or read again, and the ids that are gone.
export type NotesChange = { upsert: NoteRow[]; remove: string[] };

/// The library with the change in it. Both are in the order the host lists
/// notes, so the change is laid in without sorting the library again.
export function changedRows(
  rows: readonly NoteRow[],
  { upsert, remove }: NotesChange,
): NoteRow[] {
  const out = new Set([...remove, ...upsert.map((row) => row.id)].map(String));
  const next: NoteRow[] = [];
  let laid = 0;
  for (const row of rows) {
    if (out.has(String(row.id))) continue;
    while (laid < upsert.length && goesBefore(upsert[laid], row))
      next.push(upsert[laid++]);
    next.push(row);
  }
  return next.concat(upsert.slice(laid));
}

/// The newest first, and of one time by id.
function goesBefore(left: NoteRow, right: NoteRow): boolean {
  const [a, b] = [String(left.updatedAt), String(right.updatedAt)];
  return a === b ? String(left.id) < String(right.id) : a > b;
}
