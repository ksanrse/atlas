import { expect, test } from "nsh/test";
import { rowOf } from "./note-row";
import { changeNotes, notes, setNotes, takeUnreadNotes } from "./notes";
import { recent, rememberRecent } from "./recent";

const row = (id: string, updatedAt: string) =>
  rowOf({
    id,
    title: id,
    doc: { type: "doc" },
    text: "",
    createdAt: "",
    updatedAt,
  });

/// The sidebar's memory is checked against a library that was read, and a
/// reading that failed says nothing of what there is.
test("a failed reading leaves the sidebar's notes, a true one checks them", () => {
  const kept = () => recent().map((item) => item.id);
  for (const id of ["gone", "b"])
    rememberRecent({ kind: "note", id, title: id });
  takeUnreadNotes([]);
  expect(kept()).toEqual(["b", "gone"]);
  // Something changed since, and the library is still not here.
  changeNotes({ upsert: [row("new", "3")], remove: [] });
  expect(notes().map((note) => note.id)).toEqual(["new"]);
  expect(kept()).toEqual(["b", "gone"]);
  setNotes([row("b", "1")]);
  expect(kept()).toEqual(["b"]);
});
