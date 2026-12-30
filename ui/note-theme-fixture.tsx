import { bodiesFrom, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { mount, signal, Text, View } from "nsh";
import { RichEditorSession } from "nsh/base";
import { bindNoteCommands, NotesPage, setNotes } from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

/// An open note while the person changes the theme: one page of text, one with
/// code, and the switch above them.

const code = {
  type: "codeBlock",
  attrs: { language: "rust" },
  content: [{ type: "text", text: "fn main() {}" }],
};
const line = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});

function note(title: string, content: unknown[]): Note {
  return {
    id: title,
    title,
    doc: { type: "doc", content },
    text: "",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
  };
}

const library = [note("Текст", [line("Строка")]), note("Код", [code])];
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

/// What the code's first word was last coloured with. The tests see no colour
/// inside an editor, so the fixture says what the editor was handed.
const painted = signal("");
const setDecorations = RichEditorSession.prototype.setDecorations;
RichEditorSession.prototype.setDecorations = function (key, marks) {
  const first = (marks as { attrs?: { class?: string } }[])[0]?.attrs?.class;
  if (first?.startsWith("text-[")) painted.set(first);
  return setDecorations.call(this, key, marks);
};

const dark = signal(true);
const colors = () =>
  dark()
    ? { ...fallback.colors, foreground: "#fefefe" }
    : { ...fallback.colors, foreground: "#010101", muted: "#707070" };

mount(() => (
  <View class="h-full w-full">
    <View
      onPress={() => dark.set(!dark())}
      accessibilityLabel="Сменить тему"
      style={{ height: 20 }}
    >
      <Text>{`Код: ${painted()}`}</Text>
    </View>
    <NotesPage colors={colors()} dark={dark()} titlebarInset={0} />
  </View>
));
