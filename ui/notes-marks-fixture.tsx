import { bodiesFrom, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { mount, View } from "nsh";
import { bindNoteCommands, NotesPage, setNotes } from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

/// A notes screen holding one note whose text carries every inline mark the
/// starter schema draws, so a test can read what the page paints for each.

const colors = fallback.colors;

const markedNote: Note = {
  id: "demo:marks",
  title: "Знаки",
  doc: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "жирное", marks: [{ type: "bold" }] },
          { type: "text", text: " и " },
          { type: "text", text: "курсив", marks: [{ type: "italic" }] },
          { type: "text", text: " и " },
          { type: "text", text: "зачёркнутое", marks: [{ type: "strike" }] },
        ],
      },
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "подчёркнутое",
            marks: [{ type: "underline" }],
          },
        ],
      },
    ],
  },
  text: "жирное и курсив",
  createdAt: "2026-12-12T09:00:00.000Z",
  updatedAt: "2026-12-12T09:00:00.000Z",
};

const library: Note[] = [markedNote];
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

function NotesMarksFixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
    </View>
  );
}

mount(NotesMarksFixture);
