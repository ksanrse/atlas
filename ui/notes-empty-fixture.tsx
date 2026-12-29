import { keymap, mount, View } from "nsh";
import { bodiesFrom, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import {
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  NotesPage,
  setNotes,
} from "./notes";
import { fallback } from "./state";
import type { Note, NoteRow } from "./state";

/// A library of notes with no words in them, and one with words.

const blank = { type: "paragraph" };
const picture = { type: "image", attrs: { src: "a.png" } };
const table = { type: "table", content: [] };

const note = (title: string, words: string, content: object[]): Note => ({
  id: title,
  title,
  doc: { type: "doc", content },
  text: words,
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
});

const line = "Две недели до переезда.";
const library = [
  note("Написанная", line, [
    { type: "paragraph", content: [{ type: "text", text: line }] },
  ]),
  note("Чистый лист", "", [blank]),
  note("С таблицей", "", [table, blank]),
  note("С картинкой", "", [picture]),
  note("Со всем сразу", "", [table, picture]),
  note("С неизвестным", "", [{ type: "callout" }]),
  { ...note("Нечитаемая", "", []), unreadable: true },
  note("С голосом", "", [blank]),
];
/// Only the host knows of a recording.
const rows = rowsOf(library).map((row): NoteRow =>
  row.id === "С голосом" ? { ...row, wordless: "voice" } : row,
);
setNotes(rows);
bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create() {},
  save: (id: string, title: string, doc: unknown) =>
    setTimeout(
      () => confirmNoteSave(id, "", rowOf({ ...library[0]!, id, title, doc })),
      30,
    ),
  remove() {},
  reload() {
    setNotes(rows);
  },
});

mount(() => (
  <View
    class="h-full w-full"
    style={{ backgroundColor: fallback.colors.background }}
  >
    <NotesPage colors={fallback.colors} dark={true} titlebarInset={0} />
  </View>
));

/// The way back to the library, which the app gives by its title bar.
keymap.bind("mod+j", () => void closeOpenNote(), { overFocused: true });
