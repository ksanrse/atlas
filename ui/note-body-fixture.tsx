import { bodyOf, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { keymap, mount, signal, Text, View } from "nsh";
import { receiveNoteBody } from "./note-body";
import { HOLD_MS } from "./note-opening";
import {
  addNote,
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  flushNotes,
  noteMenu,
  NotesPage,
  openNoteById,
  openNoteId,
  openNoteTitle,
  refuseNoteWrite,
  setNotes,
} from "./notes";
import { fallback } from "./state";
import { previewThemes } from "./themes";
import type { Note } from "./state";

/// A notes screen whose host answers a read when the test says so.
const dark = signal(true);
const colors = signal(fallback.colors);
const make = (id: string, title: string, words: string, version = "v1") =>
  ({
    id,
    title,
    doc: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: words }] },
      ],
    },
    text: words,
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
    version,
  }) as Note;

// A press in a test takes longer than the page before is kept up: here it stays
// long enough to be typed into.
const timer = globalThis.setTimeout;
globalThis.setTimeout = ((run: () => void, ms?: number) =>
  timer(run, ms === HOLD_MS ? HOLD_MS * 6 : ms)) as typeof setTimeout;

let stored = [
  make("a", "Первая", "текст первой"),
  make("b", "Вторая", "текст второй"),
];
/// Taller than the window, so that its name moves to the bar.
const tall = make("t", "Долгая", "текст долгой");
tall.doc = {
  type: "doc",
  content: Array.from({ length: 60 }, (_, line) => ({
    type: "paragraph",
    content: [{ type: "text", text: `строка долгой ${line}` }],
  })),
};
stored.push(tall);
/// A note with a picture inside a paragraph and a picture that is a link.
const PIXEL = `mundus://image/${"a".repeat(64)}`;
const pictured = make("p", "Картинки", "соседний абзац");
pictured.doc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Соседний абзац" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "До " },
        {
          type: "image",
          attrs: {
            alt: "схема",
            height: null,
            src: PIXEL,
            title: null,
            width: null,
          },
        },
        { type: "text", text: " после" },
      ],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "image",
          attrs: {
            alt: "схема",
            height: null,
            src: PIXEL,
            title: null,
            width: null,
          },
          marks: [
            {
              type: "link",
              attrs: { href: "https://example.com/page", title: null },
            },
          ],
        },
      ],
    },
  ],
};
stored.push(pictured);
/// The library as it was read before anybody else's change: its texts are old.
const listed = stored.map((note) =>
  make(note.id, note.title, "старое из списка"),
);
let asked: { id: string; request: number }[] = [];
let held = false;
let failing = false;
const log = signal<string[]>([]);
const line = (...parts: unknown[]) => log.set([...log(), parts.join(" ")]);
const answer = (ask?: { id: string; request: number }) => {
  if (!ask) return;
  asked = asked.filter((other) => other !== ask);
  const note = stored.find((other) => other.id === ask.id) ?? null;
  receiveNoteBody({
    ...ask,
    note: failing || !note ? null : bodyOf(note),
    failed: failing,
  });
};

setNotes(rowsOf(listed));
bindNoteCommands({
  search: searchIn(() => stored),
  create(title) {
    addNote(bodyOf(make("new", title, "новая")));
  },
  save(id, title, doc, version) {
    line("save", id, version, JSON.stringify(doc));
    const theirs = stored.find((note) => note.id === id);
    setTimeout(() => {
      if (theirs?.version === "v2" && version === "v1")
        refuseNoteWrite({ id, reason: "changed", note: rowOf(theirs) });
      else
        confirmNoteSave(
          id,
          `${version}+`,
          rowOf({ ...stored[0]!, id, title, doc }),
        );
    }, 5);
  },
  remove: (id, version) => line("delete", id, version),
  reload: () => setNotes(rowsOf(listed)),
  read(id, request) {
    line("read", id);
    const ask = { id, request };
    asked.push(ask);
    if (!held) setTimeout(() => answer(ask), 1);
  },
  exportPdf: (title, doc) => line("pdf", title, JSON.stringify(doc)),
  exportMarkdown: (title, words) => line("md", title, words.trim()),
});

const pick = (id: string, label: string) => () =>
  noteMenu(id)
    .find((item) => item?.label === label)
    ?.onSelect?.();
const actions: Record<string, () => void> = {
  "1": () => {
    held = !held;
  },
  "2": () => answer(asked[0]),
  "3": () => answer(asked.at(-1)),
  "4": () => {
    failing = !failing;
  },
  "5": () => openNoteById("a"),
  "6": () => openNoteById("b"),
  v: () => openNoteById("p"),
  // Theme switch, the same library read again, and a background change of the
  // note with pictures.
  t: () => {
    const next = !dark();
    dark.set(next);
    colors.set(previewThemes[0][next ? "dark" : "light"]);
  },
  y: () => setNotes(rowsOf(listed)),
  b: () => {
    const at = stored.findIndex((note) => note.id === "p");
    const prev = stored[at]!;
    const content = (prev.doc as { content: unknown[] }).content;
    stored[at] = {
      ...prev,
      version: "v2",
      updatedAt: "2026-11-10T10:00:00.000Z",
      text: "Фоновая правка",
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Фоновая правка" }],
          },
          ...content.slice(1),
        ],
      },
    };
    setNotes(rowsOf(stored));
  },
  l: () => openNoteById("t"),
  // To the second note and back within one press.
  g: () => {
    openNoteById("b");
    openNoteById("a");
  },
  "7": closeOpenNote,
  "8": flushNotes,
  "9": pick("a", "Экспорт в Markdown"),
  "0": pick("a", "Удалить заметку"),
  // Somebody else's change of the first note, and the library read after it.
  j: () => {
    stored = [
      make("a", "Первая", "чужая правка", "v2"),
      ...stored.filter((note) => note.id !== "a"),
    ];
    setNotes(rowsOf(stored));
  },
  // The first note is deleted elsewhere, before the library hears of it.
  u: () => {
    stored = stored.filter((note) => note.id !== "a");
  },
};
for (const [key, action] of Object.entries(actions))
  keymap.bind(`mod+${key}`, () => void action(), { overFocused: true });

function Fixture() {
  return (
    <View
      class="h-full w-full"
      style={{ backgroundColor: colors().background }}
    >
      <NotesPage colors={colors()} dark={dark()} titlebarInset={0} />
      <Text testID="log">{log().join("\n")}</Text>
      <Text>{`открыта: ${openNoteId() ?? "ничего"} ${openNoteTitle()}`}</Text>
    </View>
  );
}
mount(Fixture);
