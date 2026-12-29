import { signal } from "nsh";
import { expect, test } from "nsh/test";
import {
  libraryRows,
  type LibraryFilter,
  type LibrarySort,
} from "./library-rows";
import type { NoteRow } from "./state";

/// The rows of the notes page: what stands in them, and that nothing is worked
/// out again, nor drawn again, while nothing has changed.

const day = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * day).toISOString();
const row = (id: string, title: string, days: number, empty = false) =>
  ({
    id,
    title,
    createdAt: ago(days),
    updatedAt: ago(days),
    preview: "",
    wordless: empty ? "empty" : "table",
  }) as NoteRow;
const newest = [
  row("a", "Яблоко", 1),
  row("b", "", 2, true),
  row("c", "арбуз", 9),
  row("d", "Ёлка", 20, true),
];

function page(library = newest) {
  const notes = signal<readonly NoteRow[]>(library);
  const sort = signal<LibrarySort>("updated-desc");
  const filter = signal<LibraryFilter>("all");
  const found = signal<((id: string) => boolean) | null>(null);
  let reads = 0;
  const { rows, open } = libraryRows({
    notes: () => ((reads += 1), notes()),
    sort,
    filter,
    found,
  });
  const ids = () =>
    rows()
      .map((note) => note.id)
      .join("");
  return { notes, sort, filter, found, rows, open, ids, reads: () => reads };
}

test("library rows: every sort and filter", () => {
  const { sort, filter, found, ids } = page();
  expect(ids()).toEqual("abcd");
  sort.set("updated-asc");
  expect(ids()).toEqual("dcba");
  sort.set("title-asc");
  expect(ids()).toEqual("cbda");
  sort.set("title-desc");
  expect(ids()).toEqual("adbc");
  filter.set("empty");
  expect(ids()).toEqual("db");
  filter.set("recent");
  expect(ids()).toEqual("ab");
  found.set((id: string) => id === "b" || id === "c");
  expect(ids()).toEqual("b");
});

test("library rows: a host's list out of order is put in order", () => {
  const [a, b, c, d] = newest as [NoteRow, NoteRow, NoteRow, NoteRow];
  const { ids, notes, rows } = page([c, a, d, b]);
  expect(ids()).toEqual("abcd");
  expect(notes()[0]).toBe(c);
  expect(rows()).not.toBe(notes());
});

test("library rows: coming back works nothing out again", () => {
  const { rows, open, notes, reads } = page();
  const first = rows();
  expect(first).toBe(notes());
  for (let n = 0; n < 5; n += 1) {
    open();
    expect(rows()).toBe(first);
  }
  expect(reads()).toEqual(1);
});

test("library rows: a search that finds them all leaves the list as it was", () => {
  const { rows, found, notes } = page();
  found.set(() => true);
  expect(rows()).toBe(notes());
  found.set((id: string) => id !== "a");
  expect(rows().length).toEqual(3);
});

test("library rows: the week is counted from the last opening of the page", () => {
  const { filter, ids, open } = page();
  filter.set("recent");
  expect(ids()).toEqual("ab");
  const now = Date.now;
  Date.now = () => now() + 5.5 * day;
  try {
    open();
    expect(ids()).toEqual("a");
  } finally {
    Date.now = now;
  }
});
