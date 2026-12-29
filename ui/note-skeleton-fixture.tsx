import { mount, signal, Text, View } from "nsh";
import { receiveNoteBody } from "./note-body";
import { bodyOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import {
  addNote,
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  NotesPage,
  notes,
  refuseNoteWrite,
  setNotes,
  takeFirstNotes,
  takeUnreadNotes,
} from "./notes";
import { fixtureNotes } from "./notes-fixture-notes";
import { fallback } from "./state";

/// A notes screen whose host answers when the test says so: the library, and
/// each note.
let library = fixtureNotes(200).map((note) => ({
  ...note,
  version: "v1",
  // A heading would keep a margin of its own over the first line.
  doc: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: note.text }] },
    ],
  },
}));
const saves = signal<string[]>([]);
/// The Engine went away in the middle of the first reading.
const broken = signal(false);
const reads = signal<string[]>([]);
let writes: { id: string; title: string; doc: unknown; version: string }[] = [];
let asks: { id: string; request: number }[] = [];

bindNoteCommands({
  search: searchIn(() => library),
  create() {
    addNote({
      ...bodyOf(library[0]!),
      id: "new",
      title: "Своя",
      version: "v1",
    });
  },
  save(id, title, doc) {
    saves.set([...saves(), id]);
    if (broken()) refuseNoteWrite({ id, reason: "failed" });
    else writes.push({ id, title, doc, version: `v${saves().length + 1}` });
  },
  remove() {},
  reload() {},
  read(id, request) {
    reads.set([...reads(), id]);
    asks.push({ id, request });
  },
  exportPdf() {},
  exportMarkdown() {},
});

const answer = () => {
  for (const write of writes) {
    library = library.map((note) =>
      note.id === write.id ? ({ ...note, ...write } as typeof note) : note,
    );
    confirmNoteSave(write.id, write.version);
  }
  writes = [];
  for (const ask of asks) {
    const note = library.find((other) => other.id === ask.id);
    receiveNoteBody({ ...ask, note: note ? bodyOf(note) : null });
  }
  asks = [];
};

const Button = (props: { label: string; onPress: () => void }) => (
  <View
    role="button"
    accessibilityLabel={props.label}
    onPress={props.onPress}
    style={{ width: 20, height: 20 }}
  />
);

mount(() => (
  <View class="h-full w-full flex-col">
    <View class="min-h-0 flex-1">
      <NotesPage colors={fallback.colors} dark={true} titlebarInset={0} />
    </View>
    <View class="flex-row">
      <Button
        label="список"
        onPress={() => {
          broken.set(false);
          setNotes(rowsOf(library));
        }}
      />
      <Button
        label="список без второй"
        onPress={() =>
          setNotes(rowsOf(library.filter((note) => note.id !== "note-1")))
        }
      />
      <Button
        label="обрыв"
        onPress={() => {
          // The host tells a reading that failed as a list of what it has.
          broken.set(true);
          takeUnreadNotes([]);
        }}
      />
      <Button
        label="начало"
        onPress={() => takeFirstNotes(rowsOf(library).slice(0, 60))}
      />
      <Button label="к списку" onPress={closeOpenNote} />
      <Button label="ответ" onPress={answer} />
      <Text>{`в библиотеке ${notes().length}`}</Text>
      <Text>{`сохранено ${saves().join(" ")}`}</Text>
      <Text>{`прочитано ${reads().join(" ")}`}</Text>
    </View>
  </View>
));
