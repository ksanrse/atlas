import { expect, test } from "nsh/test";
import { cutOf } from "./note-blocks";
import { mentionsFromLinks, mentionsToLinks } from "./note-mention";
import { headingsOf, markdownOf, setNotes } from "./notes";
import { fixtureNotes } from "./notes-fixture-data";

const stored = (name: string) => ({
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [
        { type: "text", text: "См. " },
        {
          type: "text",
          text: name,
          marks: [{ type: "link", attrs: { href: "atlas://note/note-4" } }],
        },
      ],
    },
  ],
});

const library = (title: string) =>
  setNotes(
    fixtureNotes(6).map((note) =>
      note.id === "note-4" ? { ...note, title } : note,
    ),
  );

test("a renamed note is named by its new name everywhere", () => {
  library("Новое имя");
  const doc = mentionsFromLinks(stored("Старое имя"));
  expect(headingsOf(doc)[0]!.text).toBe("См. Новое имя");
  expect(mentionsToLinks(doc)).toEqual(stored("Новое имя"));
});

test("a deleted note keeps the last name it had", () => {
  setNotes(fixtureNotes(2));
  const doc = mentionsFromLinks(stored("Старое имя"));
  expect(mentionsToLinks(doc)).toEqual(stored("Старое имя"));
});

test("a copied piece keeps the note it names", () => {
  library("Новое имя");
  const doc = mentionsFromLinks(stored("Старое имя"));
  expect(markdownOf(cutOf(doc, 3, 6)).trim()).toBe(
    "# . [Новое имя](atlas://note/note-4)",
  );
});
