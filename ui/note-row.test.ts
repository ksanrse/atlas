import { expect, test } from "nsh/test";
import cases from "../fixtures/notes/rows.json";
import { changedRows, rowOf } from "./note-row";
import { changeNotes, listLine, notes, setNotes } from "./notes";

/// The rows the phone makes for itself say what the host's say: the same
/// documents are asked of `src/store/note_row.rs`.
test("a row says of its note what the library used to work out", () => {
  expect(cases.length).toBeGreaterThan(20);
  const at = { title: "", text: "", createdAt: "", updatedAt: "" };
  for (const { name, doc, preview, wordless, line, links } of cases) {
    const row = rowOf({ id: "own", doc, ...at });
    const { preview: shown, wordless: instead = null } = row;
    expect({
      name,
      preview: shown,
      wordless: instead,
      links: row.links,
    }).toEqual({ name, preview, wordless, links });
    expect({ name, line: listLine(row) }).toEqual({ name, line });
    expect("doc" in row).toBe(false);
  }
});

const row = (id: string, updatedAt: string, title = id) =>
  rowOf({
    id,
    title,
    text: "",
    createdAt: "",
    updatedAt,
    doc: { type: "doc" },
  });

test("a change is laid into the library in its order", () => {
  const library = [row("c", "3"), row("a", "2"), row("b", "2"), row("d", "1")];
  const next = changedRows(library, {
    upsert: [row("d", "4"), row("aa", "2"), row("e", "0")],
    remove: ["b", "never was"],
  });
  expect(next.map((note) => note.id)).toEqual(["d", "c", "a", "aa", "e"]);
  expect(
    changedRows(library, { upsert: [row("a", "2", "new")], remove: [] }).map(
      (note) => note.title,
    ),
  ).toEqual(["c", "new", "b", "d"]);
  expect(changedRows([], { upsert: [row("a", "1")], remove: [] }).length).toBe(
    1,
  );
  expect(changedRows(library, { upsert: [], remove: [] })).toEqual(library);
});

/// Laid into nothing, it would pass for a library of one note.
test("a change that comes before the library waits for it", () => {
  const change = { upsert: [row("a", "2")], remove: [] };
  changeNotes(change);
  expect(notes().length).toBe(0);
  setNotes([row("b", "1")]);
  changeNotes(change);
  expect(notes().map((note) => note.id)).toEqual(["a", "b"]);
});
