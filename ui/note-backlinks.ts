import type { Note } from "./state";

/// Who names whom. A link between notes is stored in the note that writes it,
/// so the way back is found by reading every note: once, and after that only
/// the notes that changed.

const ADDRESS = "atlas://note/";

/// How much of the line stands on each side of the name.
const BEFORE = 40;
const AFTER = 60;

/// A place where a note names another: the words around the name.
export type Around = { before: string; after: string };

export type Backlink = Around & { id: string };

type Node = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: Node[];
};

type Indexed = Pick<Note, "id" | "doc" | "updatedAt">;

function addressOf(node: Node): string | null {
  const href = node.marks?.find((mark) => mark.type === "link")?.attrs?.href;
  return typeof href === "string" && href.startsWith(ADDRESS) ? href : null;
}

function cut(words: string, from: number, to: number): Around {
  const before = words.slice(0, from);
  const after = words.slice(to);
  return {
    before:
      before.length > BEFORE
        ? `…${before.slice(-BEFORE).replace(/^\S*\s+/, "")}`
        : before,
    // Both cuts fall between words: half a word reads as a typo.
    after:
      after.length > AFTER
        ? `${after.slice(0, AFTER).replace(/\s+\S*$/, "")}…`
        : after,
  };
}

/// The notes `doc` names, each with the first line that names it.
export function linksOf(doc: unknown): Map<string, Around> {
  const found = new Map<string, Around>();
  const walk = (node: Node) => {
    const children = node.content;
    if (!children) return;
    let words = "";
    const spans: { href: string; from: number; to: number }[] = [];
    for (const child of children) {
      if (child.content) walk(child);
      if (typeof child.text !== "string") continue;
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
    for (const span of spans) {
      const id = decodeURIComponent(span.href.slice(ADDRESS.length));
      if (!found.has(id)) found.set(id, cut(words, span.from, span.to));
    }
  };
  walk((doc ?? {}) as Node);
  return found;
}

export function createBacklinks() {
  const seen = new Map<
    string,
    { updatedAt: string; round: number; links: Map<string, Around> }
  >();
  /// Note id → the notes that name it.
  const into = new Map<string, Set<string>>();
  let round = 0;

  function drop(id: string) {
    for (const target of seen.get(id)?.links.keys() ?? []) {
      into.get(target)?.delete(id);
    }
    seen.delete(id);
  }

  return {
    /// Takes the library as it is now; a note with the same stamp is not read
    /// again.
    sync(notes: readonly Indexed[]) {
      round += 1;
      for (const note of notes) {
        const id = String(note.id);
        const known = seen.get(id);
        if (known && known.updatedAt === note.updatedAt) {
          known.round = round;
          continue;
        }
        drop(id);
        const links = linksOf(note.doc);
        links.delete(id);
        seen.set(id, { updatedAt: note.updatedAt, round, links });
        for (const target of links.keys()) {
          const sources = into.get(target);
          if (sources) sources.add(id);
          else into.set(target, new Set([id]));
        }
      }
      // Some are gone from the library.
      if (seen.size === notes.length) return;
      for (const [id, note] of seen) if (note.round !== round) drop(id);
    },
    /// The notes that name `id`, the freshest first.
    of(id: string): Backlink[] {
      return [...(into.get(id) ?? [])]
        .sort((a, b) =>
          seen.get(b)!.updatedAt.localeCompare(seen.get(a)!.updatedAt),
        )
        .map((source) => ({ id: source, ...seen.get(source)!.links.get(id)! }));
    },
  };
}
