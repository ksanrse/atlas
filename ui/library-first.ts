// The top of the library while the rest is still being read. It is for the
// notes page to show and to open notes from, and for nothing else: a note
// missing here may well exist, so nobody counts, searches, filters or forgets
// by it.
import { computed, signal } from "nsh";
import type { NoteRow } from "./state";

const first = signal<readonly NoteRow[]>([]);

export const showFirstNotes = (rows: readonly NoteRow[]) => first.set(rows);

/// The rows to show meanwhile, under those the person has made here.
export function firstRows(made: () => readonly NoteRow[]) {
  return computed<readonly NoteRow[]>(() => {
    const own = made();
    if (!own.length || !first().length) return first();
    const ids = new Set(own.map((row) => row.id));
    return [...own, ...first().filter((row) => !ids.has(row.id))];
  });
}
