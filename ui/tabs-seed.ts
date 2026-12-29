// The notes a tab test opens, put in the store before the app mounts: the
// shell's tabs are the app's own, so the test needs a library to open from.
// Imported ahead of `./App.tsx` by `tabs-fixture.tsx`, which is why it is a
// module of its own rather than a call the fixture makes.
import { bodiesFrom, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { bindNoteCommands, setNotes } from "./notes";
import type { Note } from "./state";

const note = (id: string, title: string, text: string): Note => ({
  id,
  title,
  doc: {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  },
  text,
  createdAt: "2026-11-10T09:00:00.000Z",
  updatedAt: "2026-11-10T09:00:00.000Z",
});

const library: Note[] = [
  note("seed:long", "Долгая заметка", "Тело заметки, открытой из недавних."),
  note("seed:other", "Другая заметка", "Другое тело."),
];
/// Answers the notes page's own read, which `App.tsx` binds to the host: these
/// screens stand in for the host, and without an answer the library waits on a
/// reply that never comes. Called again once the app is mounted.
export function bindLibrary() {
  setNotes(rowsOf(library));
  bindNoteCommands({
    read: bodiesFrom(() => library),
    search: searchIn(() => library),
    create() {},
    save() {},
    remove() {},
    reload() {
      setNotes(rowsOf(library));
    },
  });
}

bindLibrary();
