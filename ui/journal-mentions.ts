/// The journal's part of «Где упоминается»: the entries that name a note.
import { journalPieces, journalWords } from "./journal-links";
import { formatJournalDay } from "./journal-model";
import type { Backlink } from "./note-backlinks";
import { wordsAfter, wordsBefore } from "./note-row";
import type { JournalEntry } from "./state";

type Journal = {
  entries(): readonly JournalEntry[];
  open(id: string): void;
};
let journal: Journal | null = null;

export function bindJournalMentions(next: Journal) {
  journal = next;
}

export const openJournalMention = (id: string) => journal?.open(id);

/// The entries that name `id`, the freshest first.
export function journalMentions(id: string): Backlink[] {
  return [...(journal?.entries() ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((entry) => {
      const named = entryNames(entry.text, id);
      return named ? [{ ...named, id: entry.id, day: dayOf(entry) }] : [];
    });
}

function dayOf({ createdAt }: JournalEntry) {
  const date = new Date(createdAt);
  return Number.isNaN(date.valueOf())
    ? createdAt
    : formatJournalDay({ kind: "dated", key: "", date, entries: [] });
}

/// The words around the first place that names the note.
function entryNames(text: string, id: string) {
  for (const line of text.split("\n")) {
    const pieces = journalPieces(line);
    const at = pieces.findIndex(
      (one) => typeof one !== "string" && one.id === id,
    );
    if (at < 0) continue;
    const words = (part: typeof pieces) =>
      journalWords(
        part.map((one) => (typeof one === "string" ? one : one.raw)).join(""),
      );
    return {
      before: wordsBefore(words(pieces.slice(0, at))),
      after: wordsAfter(words(pieces.slice(at + 1))),
    };
  }
  return null;
}
