import { bodiesFrom, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { keymap, mount, Text, View } from "nsh";
import { bindNoteCommands, linkSelection, NotesPage, setNotes } from "./notes";
import { showSite } from "./note-site";
import { fixtureNotes } from "./notes-fixture-data";
import { fallback } from "./state";
import type { Note } from "./state";

/// A notes screen with a library of its own, so the tests can open it without
/// a host: the page draws the same components the app draws.

const colors = fallback.colors;

/// A note the way a hand writes one: a paragraph, a heading, a list, a quote.
/// The tests that add a block to it check the note comes back whole.
function richBody() {
  const line = (text: string) => ({ type: "text", text });
  return {
    type: "doc",
    content: [
      { type: "paragraph", content: [line("На четыре порции, полтора часа.")] },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [line("Продукты")],
      },
      {
        type: "bulletList",
        content: ["свёкла — 2 шт", "капуста — 300 г"].map((text) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: [line(text)] }],
        })),
      },
      {
        type: "blockquote",
        content: [
          {
            type: "paragraph",
            content: [line("Свёклу не варить, а тушить.")],
          },
        ],
      },
    ],
  };
}

const library = fixtureNotes(
  Number(
    (globalThis as { notesFixtureCount?: number }).notesFixtureCount ?? 24,
  ),
);
library.push({
  id: "note-tasks",
  title: "Задачи",
  doc: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Две недели до переезда." }],
      },
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: true },
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Выбрать район" }],
              },
            ],
          },
          {
            type: "taskItem",
            attrs: { checked: false },
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Собрать коробки" }],
              },
            ],
          },
        ],
      },
    ],
  },
  text: "Две недели до переезда.",
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
});
library.push({
  id: "note-rich",
  title: "Борщ",
  doc: richBody(),
  text: "На четыре порции, полтора часа.",
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
});
// A new note joins this very list, so it waits in the library to be opened.
const rows = rowsOf(library);
setNotes(rows);
// The page asks the host for its notes when it opens; here the answer is the
// same library, as if it had just arrived.
bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create() {
    library.unshift({
      id: "note-new",
      title: "",
      doc: { type: "doc", content: [{ type: "paragraph" }] },
      text: "",
      createdAt: "2026-11-10T10:00:00.000Z",
      updatedAt: "2026-11-10T10:00:00.000Z",
    });
    rows.unshift(rowOf(library[0]!));
    setNotes([...rows]);
  },
  save(id: string, title: string, doc: unknown) {
    // The page writes the note back through this: the tests read what it sent.
    const log = (
      globalThis as {
        atlasSaves?: { id: string; title: string; doc: unknown }[];
      }
    ).atlasSaves;
    log?.push({ id, title, doc });
  },
  remove() {},
  linkPreview: (url) =>
    setTimeout(
      () => showSite({ url, title: "Example Domain", icon: null }),
      50,
    ),
  reload() {
    setNotes(rows);
  },
});

function NotesFixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
    </View>
  );
}

mount(NotesFixture);

/// The app's search key, as `App` binds it.
keymap.bind("mod+k", () => void linkSelection(), { overFocused: true });
