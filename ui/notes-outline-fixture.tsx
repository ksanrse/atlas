import { bodiesFrom, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { mount, View } from "nsh";
import { bindNoteCommands, NotesPage, setNotes } from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

/// A notes screen holding one long note: a document with more headings than
/// the rail draws ticks for, which is where the outline board has to keep
/// naming the note's headings instead of stopping at the rail's limit.

const colors = fallback.colors;

const HEADINGS = 63;

function longBody() {
  const content: unknown[] = [];
  for (let index = 1; index <= HEADINGS; index += 1) {
    content.push({
      type: "heading",
      attrs: { level: index % 2 === 0 ? 2 : 1 },
      content: [{ type: "text", text: `Раздел ${index}` }],
    });
    content.push({
      type: "paragraph",
      content: [{ type: "text", text: `Текст раздела ${index}.` }],
    });
  }
  return { type: "doc", content };
}

function body(tag: string) {
  return {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: "Раздел" }],
      },
      {
        type: "paragraph",
        content: [{ type: "text", text: `Текст заметки ${tag}` }],
      },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Подраздел" }],
      },
      { type: "paragraph", content: [{ type: "text", text: "Ещё строка." }] },
    ],
  };
}

const library: Note[] = [
  {
    id: "note-long",
    title: "Длинная заметка",
    doc: longBody(),
    text: "Текст раздела 1.",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
  },
  {
    id: "note-0",
    title: "Заметка 1",
    doc: body("1"),
    text: "Текст заметки 1",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
  },
];

setNotes(rowsOf(library));
// The page asks the host for its notes when it opens; here the answer is the
// same library, as if it had just arrived.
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

function NotesOutlineFixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
    </View>
  );
}

mount(NotesOutlineFixture);
