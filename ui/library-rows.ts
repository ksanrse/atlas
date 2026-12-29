// The rows of the notes page: the library after the search, the filter and the
// sort have had their say. A library can be a hundred thousand notes, so each
// step is kept until what it is made of changes, and a step with nothing to do
// hands on the very list it was given: the page then has nothing to redraw.
import { computed, signal } from "nsh";
import { noteLabel, type NoteRow } from "./state";

export type LibrarySort =
  "updated-desc" | "updated-asc" | "title-asc" | "title-desc";
export type LibraryFilter = "all" | "recent" | "empty";

/// «Недавние» means a week: a note touched on any day of the last one still
/// shows, and the filter still says something.
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

type Rows = readonly NoteRow[];
type Source = {
  notes: () => Rows;
  sort: () => LibrarySort;
  filter: () => LibraryFilter;
  /// Tells the notes found; `null` while nothing is looked for.
  found: () => ((id: string) => boolean) | null;
};

export function libraryRows({ notes, sort, filter, found }: Source) {
  /// When the page was last opened: a week is counted from then.
  const opened = signal(0);
  const sorted = computed(() => sortRows(notes(), sort()));
  const filtered = computed(() => {
    const rows = sorted();
    const by = filter();
    if (by === "all") return rows;
    if (by === "empty") return rows.filter((row) => row.wordless === "empty");
    opened();
    const cutoff = Date.now() - RECENT_MS;
    return rows.filter((row) => Date.parse(row.updatedAt) >= cutoff);
  });
  const rows = computed(() => {
    const all = filtered();
    const is = found();
    if (!is) return all;
    const some = all.filter((row) => is(String(row.id)));
    return some.length === all.length ? all : some;
  });
  return { rows, open: () => opened.set(opened() + 1) };
}

function sortRows(rows: Rows, sort: LibrarySort): Rows {
  if (sort === "title-asc" || sort === "title-desc") {
    const way = sort === "title-asc" ? 1 : -1;
    return rows
      .map((row) => ({ row, label: noteLabel(row.title) }))
      .sort((a, b) => way * a.label.localeCompare(b.label, "ru"))
      .map(({ row }) => row);
  }
  const way = sort === "updated-asc" ? 1 : -1;
  const compare = (a: NoteRow, b: NoteRow) =>
    a.updatedAt === b.updatedAt ? 0 : a.updatedAt > b.updatedAt ? way : -way;
  // The host lists the newest first, which is the order most often asked for.
  for (let at = 1; at < rows.length; at += 1)
    if (compare(rows[at - 1]!, rows[at]!) > 0) return [...rows].sort(compare);
  return rows;
}
