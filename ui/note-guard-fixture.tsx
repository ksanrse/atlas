import { keymap, mount, signal, Text, View } from "nsh";
import {
  addNote,
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  flushNotes,
  noteUnsaved,
  NotesPage,
  refuseNoteWrite,
  setNotes,
} from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

const colors = fallback.colors;
const para = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const make = (id: string, title: string, content: unknown[], text = title) =>
  ({
    id,
    title,
    doc: { type: "doc", content },
    text,
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
    version: "v1",
  }) as Note;

// A stand-in for the Engine: what it stores, and what it was sent.
let stored: Note[] = [
  make("a", "Обычная", [para("начало")]),
  make(
    "b",
    "Чужой блок",
    [para("видно"), { type: "alienBlock", content: [para("чужое")] }],
    "видно\nчужое",
  ),
  {
    ...make("c", "Без документа", [], "один только текст"),
    doc: null,
    unreadable: true,
  },
  // The editor's schema takes this one without an error and leaves out a word.
  make(
    "g",
    "Текст в тексте",
    [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "видно", content: para("скрытое").content },
        ],
      },
    ],
    "видно скрытое",
  ),
  { ...make("d", "Пустая", [], ""), doc: null },
  make("f", "Пустой кусок", [
    { type: "paragraph", content: [{ type: "text", text: "" }] },
  ]),
  make("e", "Соседняя", [para("рядом")]),
];
let versions = 1;
let held: (() => void)[] | null = null;
let failing = false;
const sent = signal<string[]>([]);
const put = (note: Note) => {
  stored = [note, ...stored.filter((other) => other.id !== note.id)];
  return note;
};
const answer = (reply: () => void) => {
  if (held) held.push(reply);
  else setTimeout(reply, 10);
};
const edit = (words: string) => {
  versions += 1;
  const note = make("a", "Обычная", [para(words)], words);
  put({ ...note, version: `v${versions}` });
};
const line = (...parts: unknown[]) =>
  sent.set([...sent(), parts.map((part) => JSON.stringify(part)).join(" ")]);

setNotes(stored);
bindNoteCommands({
  create(title, doc) {
    line("create", title, doc);
    answer(() => {
      versions += 1;
      const id = `new${versions}`;
      const made = make(id, title, [], "");
      addNote(put({ ...made, doc: doc as never, version: `v${versions}` }));
    });
  },
  save(id, title, doc, version) {
    line("save", id, version, title, doc);
    answer(() => {
      const before = stored.find((note) => note.id === id);
      if (failing) refuseNoteWrite({ id, reason: "failed" });
      else if (!before) refuseNoteWrite({ id, reason: "deleted" });
      else if (before.version !== version)
        refuseNoteWrite({ id, reason: "changed", note: before });
      else {
        versions += 1;
        put({ ...before, title, doc: doc as never, version: `v${versions}` });
        confirmNoteSave(id, `v${versions}`);
      }
    });
  },
  remove(id, version) {
    line("delete", id, version);
    const before = stored.find((note) => note.id === id);
    if (before && before.version !== version)
      answer(() => refuseNoteWrite({ id, reason: "kept", note: before }));
    else stored = stored.filter((note) => note.id !== id);
  },
  reload: () => setNotes(stored),
});

const actions: Record<string, () => void> = {
  // Somebody else's change, and the library read again after it.
  "1": () => {
    edit("чужая правка");
    setNotes(stored);
  },
  "2": () => {
    stored = stored.filter((note) => note.id !== "a");
    setNotes(stored);
  },
  // The same change, before this screen hears of it.
  "3": () => edit("тихая правка"),
  // Answers wait until they are let go.
  "4": () => {
    held = [];
  },
  "5": () => {
    const waiting = held ?? [];
    held = null;
    for (const reply of waiting) reply();
  },
  "6": () => {
    failing = !failing;
    if (!failing) setNotes([...stored]);
  },
  "7": closeOpenNote,
  "8": flushNotes,
};
for (const [key, action] of Object.entries(actions))
  keymap.bind(`mod+${key}`, () => void action(), { overFocused: true });

function Fixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
      <Text testID="sent">{sent().join("\n")}</Text>
      <Text testID="unsaved">{noteUnsaved() ? "есть" : "нет"}</Text>
    </View>
  );
}
mount(Fixture);
