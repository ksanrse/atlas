import { bodiesFrom, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { keymap, mount, signal, Text, View } from "nsh";
import {
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  NotesPage,
  setNotes,
} from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

/// A notes screen whose host answers a save the way the app's does: it says
/// the note is stored and sends nothing else back. What was sent last is on
/// screen, for a test to read.

const colors = fallback.colors;
let library: Note[] = Array.from({ length: 3 }, (_, index) => ({
  id: `note-${index}`,
  title: `Заметка ${index + 1}`,
  doc: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: `Текст заметки ${index + 1}` }],
      },
    ],
  },
  text: `Текст заметки ${index + 1}`,
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
}));
const sent = signal("");

setNotes(rowsOf(library));
bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create() {},
  save: (id: string, title: string, doc: unknown) => {
    library = library.map((note) =>
      note.id === id ? { ...note, title, doc } : note,
    );
    sent.set(`отправлено: ${JSON.stringify(doc)}`);
    setTimeout(
      () => confirmNoteSave(id, "", rowOf({ ...library[0]!, id, title, doc })),
      30,
    );
  },
  remove() {},
  reload: () => setNotes(rowsOf(library)),
});

function Fixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
      <Text testID="sent">{sent()}</Text>
    </View>
  );
}

mount(Fixture);

/// The way back to the library, which the app gives by its title bar.
keymap.bind("mod+j", () => void closeOpenNote(), { overFocused: true });
