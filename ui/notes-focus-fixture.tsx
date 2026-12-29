import { bodiesFrom, bodyOf, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { mount, View } from "nsh";
import {
  addNote,
  bindNoteCommands,
  confirmNoteExport,
  confirmNoteSave,
  NotesPage,
  setNotes,
} from "./notes";
import { fixtureNotes } from "./notes-fixture-data";
import { fallback } from "./state";
import type { Note } from "./state";

/// A notes page behind an Engine that answers: a save is confirmed, and the
/// change it made comes back as the whole library with a new date on the note,
/// the way the live subscription sends it.
let library: Note[] = fixtureNotes(3);
let clock = 0;

const later = () =>
  new Date(Date.UTC(2026, 10, 20, 10, 0, ++clock)).toISOString();

bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create(title, doc) {
    const note = {
      id: "note-new",
      title,
      doc: doc ?? { type: "doc", content: [{ type: "paragraph" }] },
      text: "",
      createdAt: later(),
      updatedAt: later(),
    } as Note;
    library = [note, ...library];
    setTimeout(() => addNote(bodyOf(note)), 5);
  },
  save(id, title, doc) {
    library = library.map((note) =>
      note.id === id ? { ...note, title, doc, updatedAt: later() } : note,
    );
    setTimeout(() => {
      confirmNoteSave(id, "", rowOf({ ...library[0]!, id, title, doc }));
      setNotes(rowsOf([...library]));
    }, 20);
  },
  remove(id) {
    library = library.filter((note) => note.id !== id);
  },
  exportPdf() {
    confirmNoteExport({});
  },
  exportMarkdown(_title, text) {
    console.log(`[export] ${JSON.stringify(text)}`);
    confirmNoteExport({});
  },
  reload() {
    setNotes(rowsOf(library));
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
