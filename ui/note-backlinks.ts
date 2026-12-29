import type { NoteLink, NoteRow } from "./state";

/// Who names whom. A row of the library says which notes it names, so the way
/// back is found by going over every row: once, and after that only the rows
/// that changed.

/// What names a note, and the words around the name.
export type Backlink = NoteLink & {
  /// The day of the journal entry that does; a note has none.
  day?: string;
};

type Indexed = Pick<NoteRow, "id" | "links" | "updatedAt" | "version">;

export function createBacklinks() {
  // Not the rows themselves: they would keep the texts of a library that has
  // been read again since.
  const seen = new Map<
    string,
    { updatedAt: string; version?: string; links: NoteLink[]; round: number }
  >();
  /// Note id → the notes that name it.
  const into = new Map<string, Set<string>>();
  let round = 0;

  function drop(id: string) {
    for (const link of seen.get(id)?.links ?? []) {
      into.get(link.id)?.delete(id);
    }
    seen.delete(id);
  }

  return {
    /// Takes the library as it is now; a note with the same stamps is not read
    /// again.
    sync(notes: readonly Indexed[]) {
      round += 1;
      for (const { id: named, updatedAt, version, links = [] } of notes) {
        const id = String(named);
        const known = seen.get(id);
        if (
          known &&
          known.updatedAt === updatedAt &&
          known.version === version
        ) {
          known.links = links;
          known.round = round;
          continue;
        }
        drop(id);
        seen.set(id, { updatedAt, version, links, round });
        for (const link of links) {
          // A note does not mention itself.
          if (link.id === id) continue;
          const sources = into.get(link.id);
          if (sources) sources.add(id);
          else into.set(link.id, new Set([id]));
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
        .map((source) => ({
          ...seen.get(source)!.links.find((link) => link.id === id)!,
          id: source,
        }));
    },
  };
}
