import { bodiesFrom, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { keymap, mount, View } from "nsh";
import {
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  NotesPage,
  setNotes,
} from "./notes";
import { fixtureNotes } from "./notes-fixture-data";
import { fallback } from "./state";

/// A notes screen whose host answers a save the way the app's does: it says
/// the note is stored and sends nothing else back.

const colors = fallback.colors;
const base = fixtureNotes(14);
/// A pair of its own: a note with code, laid out in pieces, and one naming it.
const piece = (id: string, title: string, content: unknown[]) => ({
  ...base[0]!,
  id,
  title,
  doc: { type: "doc", content },
});
/// Taller than the window: one in a single piece, one laid out in pieces.
const lines = Array.from({ length: 60 }, (_, line) => ({
  type: "paragraph",
  content: [{ type: "text", text: `Строка ${line + 1}` }],
}));
const naming = (id: string, title: string) =>
  piece(`names-${id}`, `Ссылка на ${title}`, [
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: title,
          marks: [{ type: "link", attrs: { href: `atlas://note/${id}` } }],
        },
      ],
    },
  ]);
const library = [
  piece("long", "Долгая", lines),
  piece("long-code", "Долгая с кодом", [
    ...lines,
    { type: "codeBlock", content: [{ type: "text", text: "just demo" }] },
  ]),
  naming("long", "Долгая"),
  naming("long-code", "Долгая с кодом"),
  piece("code", "Скрипт выпуска", [
    { type: "codeBlock", content: [{ type: "text", text: "just demo" }] },
  ]),
  piece("plan", "План", [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Запуск: " },
        {
          type: "text",
          text: "Скрипт выпуска",
          marks: [{ type: "link", attrs: { href: "atlas://note/code" } }],
        },
      ],
    },
  ]),
  ...base,
];

setNotes(rowsOf(library));
bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create() {},
  save(id, title, doc) {
    const shown = rowOf({ ...base[0]!, id, title, doc });
    setTimeout(() => confirmNoteSave(id, "", shown), 30);
  },
  remove() {},
  linkPreview() {},
  reload: () => setNotes(rowsOf(library)),
});

function Fixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
    </View>
  );
}

mount(Fixture);

/// The way back to the library, which the app gives by its title bar.
keymap.bind("mod+j", () => void closeOpenNote(), { overFocused: true });
/// The naming note loses its link somewhere else.
keymap.bind(
  "mod+u",
  () =>
    setNotes(
      rowsOf(
        library.map((note) =>
          note.id === "plan"
            ? {
                ...piece("plan", "План", []),
                updatedAt: "2027-01-01T00:00:00Z",
              }
            : note,
        ),
      ),
    ),
  { overFocused: true },
);
