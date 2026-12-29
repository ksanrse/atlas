// The search over the notes, as the screen sees it: a question goes to the
// host, which holds what the notes are searched by (`src/store/note_search.rs`),
// and only the answer to the last one counts.
import { signal } from "nsh";
import { noteLabel, type Note } from "./state";

/// `limit` is the palette's: it wants the first so many and has a rule of its
/// own. The library wants every note there is.
export type SearchAsk = { request: number; needle: string; limit?: number };
/// The ids found, or with `except` those of all the other notes.
export type SearchFound = { request: number; ids: string[]; except: boolean };
/// Instead of an answer, until there is a library to search.
export const NOTES_LOADING = "Загрузка заметок";

type Answer = { needle: string; ids: Set<string>; except: boolean };

let send: (ask: SearchAsk) => void = () => {};
let requests = 0;
/// Who still waits for an answer, by the number of the question.
const waiting = new Map<number, (found: SearchFound) => void>();

export const bindNoteSearcher = (next: (ask: SearchAsk) => void) => {
  send = next;
};

export function receiveFound(found: SearchFound) {
  waiting.get(found.request)?.(found);
}

/// One asker, with one question at a time. The notes of its last answer stand
/// until the next one comes; `behind` tells that they are not those of `needle`.
export function noteSearch(answered: () => void = () => {}) {
  const answer = signal<Answer | null>(null);
  let last = 0;
  return {
    ask(needle: string, limit?: number) {
      waiting.delete(last);
      if (!needle) {
        answer.set(null);
        return;
      }
      last = ++requests;
      waiting.set(last, ({ ids, except }) => {
        waiting.delete(last);
        answer.set({ needle, ids: new Set(ids.map(String)), except });
        answered();
      });
      send({ request: last, needle, ...(limit !== undefined && { limit }) });
    },
    /// Tells the notes found from the others; `null` when all of them are, as
    /// they are before an answer.
    found(): ((id: string) => boolean) | null {
      const now = answer();
      if (!now || (now.except && now.ids.size === 0)) return null;
      return (id) => now.ids.has(id) !== now.except;
    },
    /// The palette's few, in the order of the library.
    ids: () => [...(answer()?.ids ?? [])],
    behind: (needle: string) => needle !== "" && answer()?.needle !== needle,
  };
}

/// Answers a question out of `library`, by the rules of the host: both are held
/// to `fixtures/notes/search.json`.
export function searchNotes(
  library: readonly Note[],
  { request, needle, limit }: SearchAsk,
): SearchFound {
  const found = library.filter(({ title, text }) => {
    const label = noteLabel(title);
    return limit === undefined
      ? label.toLowerCase().includes(needle) ||
          text.toLowerCase().includes(needle)
      : `${label} ${text}`.toLowerCase().includes(needle);
  });
  const ids = found.slice(0, limit).map((note) => String(note.id));
  return { request, ids, except: false };
}

/// The searcher of a screen that keeps its notes itself.
export const searchIn = (library: () => readonly Note[]) => (ask: SearchAsk) =>
  receiveFound(searchNotes(library(), ask));
