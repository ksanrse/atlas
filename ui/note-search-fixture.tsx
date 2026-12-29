import { mount, signal, Text, View } from "nsh";
import { rowsOf } from "./note-row";
import { receiveFound, searchNotes } from "./note-search";
import {
  bindNoteCommands,
  changeNotes,
  notes,
  notesLoading,
  NotesPage,
  setNotes,
} from "./notes";
import { QuickSearch } from "./quick-search";
import { fallback, type Note } from "./state";

/// The palette over the notes page, with a host whose answers take their time:
/// a word that starts with «хл» is looked for the longest, so its answer comes
/// after the ones to later questions.
const note = (id: string, title: string, text: string, day = 10): Note => ({
  id,
  title,
  text,
  doc: {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  },
  createdAt: `2026-11-${day}T09:00:00.000Z`,
  updatedAt: `2026-11-${day}T09:00:00.000Z`,
});
let library = [
  note("milk", "Молоко", "купить утром", 12),
  note("bread", "Хлеб", "испечь утром", 11),
  note("sugar", "Сахар", "к чаю", 10),
];
const asked = signal("ничего");
const sections = signal(1);
const shown = signal(false);
const opened = signal("ничего");
let count = 0;

bindNoteCommands({
  create() {},
  save() {},
  remove() {},
  reload() {},
  read() {},
  search(ask) {
    count += 1;
    asked.set(`${count}, предел ${ask.limit ?? "нет"}`);
    // What the host looks through is the library as it was when asked.
    // And most of it is told by the rest.
    const found = searchNotes(library, ask);
    if (!ask.limit && found.ids.length > library.length / 2) {
      const others = library.map((note) => note.id);
      found.ids = others.filter((id) => !found.ids.includes(id));
      found.except = true;
    }
    setTimeout(
      () => receiveFound(found),
      ask.needle.startsWith("хл") ? 2000 : 100,
    );
  },
});

function rewrite(id: string, text: string) {
  library = library.map((old) =>
    old.id === id ? { ...note(id, old.title, text, 13), version: "2" } : old,
  );
  changeNotes({
    upsert: rowsOf(library.filter((old) => old.id === id)),
    remove: [],
  });
}
const evening = () => rewrite("bread", "испечь вечером");
const load = () => setNotes(rowsOf(library));
const steps: [string, () => void][] = [
  ["загрузить", load],
  ["загрузить позже", () => void setTimeout(load, 1000)],
  ["палитра", () => shown.set(true)],
  ["19 разделов", () => sections.set(19)],
  ["20 разделов", () => sections.set(20)],
  ["25 разделов", () => sections.set(25)],
  ["хлеб вечером", evening],
  ["хлеб вечером позже", () => void setTimeout(evening, 1000)],
];

const colors = fallback.colors;

mount(() => (
  <View class="flex-1">
    <NotesPage colors={colors} dark={true} titlebarInset={0} />
    <Text>{`открыто: ${opened()}`}</Text>
    <Text>{`спрошено: ${asked()}`}</Text>
    <View class="flex-row">
      {steps.map(([name, run]) => (
        <View accessibilityLabel={name} onPress={run}>
          <Text>{name}</Text>
        </View>
      ))}
    </View>
    {shown() && (
      <QuickSearch
        mode="search"
        colors={colors}
        notes={notes()}
        loading={notesLoading()}
        journal={[
          { id: "j1", text: "хлебный день", createdAt: "2026-11-10T09:00Z" },
        ]}
        spaces={Array.from({ length: sections() }, (_, at) => ({
          id: `space-${at}`,
          label: `Утром раздел ${at + 1}`,
          select: () => opened.set(`раздел ${at + 1}`),
        }))}
        onNote={(id) => opened.set(id)}
        onJournal={(id) => opened.set(id)}
        onDismiss={() => shown.set(false)}
      />
    )}
  </View>
));
