import { mount, signal, Text, untracked, View } from "nsh";
import {
  bindPictureFiles,
  pictureArrived,
  pictureRead,
  pictureStored,
} from "./note-picture-files";
import { retryNotePictures } from "./note-data-pictures";
import { bodiesFrom, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import {
  bindNoteCommands,
  confirmNoteSave,
  flushNotes,
  NotesPage,
  openNoteById,
  refuseNoteWrite,
  setNotes,
} from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

/// An open note, the pictures it was last saved with, and a stand-in for the
/// host's picture files. The buttons make the host slow, old, or bring a file.

const LATE = "f".repeat(64);
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const library: Note[] = [
  {
    id: "note",
    title: "Заметка",
    doc: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Строка" }] },
      ],
    },
    text: "",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
  },
  {
    id: "other",
    title: "Другая",
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "image",
              attrs: { src: `mundus://image/${LATE}`, alt: "поздняя" },
            },
          ],
        },
        {
          type: "paragraph",
          content: [{ type: "image", attrs: { src: PIXEL, alt: "старая" } }],
        },
      ],
    },
    text: "",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-08T10:00:00.000Z",
  },
];
const files = new Map<string, string>();
const reads = signal(0);
const stores = signal(0);
const saves = signal(0);
/// Saves that carried a picture's bytes inside the note.
const embedded = signal(0);
let manner: "quick" | "slow" | "old" | "down" = "quick";
const delayed: (() => void)[] = [];
let reading: "quick" | "slow" | "broken" = "quick";
const unread: (() => void)[] = [];
bindPictureFiles({
  store(request, _name, mime, data) {
    stores.set(untracked(stores) + 1);
    const answer = () => {
      if (manner === "old")
        return pictureStored({ request, error: "old-engine" });
      if (manner === "down") return pictureStored({ request, error: "failed" });
      // PNG fixtures differ in width, regardless of compression.
      const width = Buffer.from(data.slice(0, 28), "base64").readUInt32BE(16);
      const sha256 = String(width).padEnd(64, "0");
      files.set(sha256, `data:${mime};base64,${data}`);
      pictureStored({ request, sha256 });
    };
    if (manner === "slow") delayed.push(answer);
    else setTimeout(answer, 0);
  },
  read(sha256) {
    reads.set(untracked(reads) + 1);
    // What is there when the read is made, however late the answer.
    const data = files.get(sha256) ?? null;
    const failed = reading === "broken";
    const answer = () =>
      pictureRead(failed ? { sha256, data: null, failed } : { sha256, data });
    if (reading === "slow") unread.push(answer);
    else setTimeout(answer, 0);
  },
});
const buttons: [string, () => void][] = [
  ["Медленный хост", () => (manner = "slow")],
  [
    "Ответить",
    () => {
      manner = "quick";
      // Last first: a host owes no order, the page has to keep it.
      delayed
        .splice(0)
        .reverse()
        .forEach((answer) => answer());
    },
  ],
  ["Старый Engine", () => (manner = "old")],
  ["Запись ломается", () => (manner = "down")],
  // The Engine is well again, and nothing has said so to the page yet.
  ["Запись чинится", () => (manner = "quick")],
  [
    "Сохранение не дошло",
    () => {
      refuseNoteWrite({ id: "note", reason: "failed" });
      flushNotes();
    },
  ],
  ["Открыть другую", () => openNoteById("other")],
  ["Открыть первую", () => openNoteById("note")],
  ["Медленное чтение", () => (reading = "slow")],
  [
    "Прочитано",
    () => {
      reading = "quick";
      unread.splice(0).forEach((answer) => answer());
    },
  ],
  ["Чтение ломается", () => (reading = "broken")],
  [
    "Связь вернулась",
    () => {
      reading = "quick";
      manner = "quick";
      files.set(LATE, PIXEL);
      retryNotePictures();
    },
  ],
  [
    "Файл пришёл",
    () => {
      files.set(LATE, PIXEL);
      pictureArrived(LATE);
    },
  ],
];
type Block = {
  text?: string;
  attrs?: Record<string, unknown>;
  content?: Block[];
};
const shown = ({ attrs }: Block) => ({
  ...attrs,
  src: String(attrs?.src).slice(0, 22),
});
const saved = signal("");
setNotes(rowsOf(library));
bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create() {},
  save(id: string, title: string, doc: unknown) {
    // One line of the note in brackets, a picture by its stored description.
    const lines = (doc as { content: Block[] }).content.map(
      (block) =>
        `[${(block.content ?? [])
          .map((one) => one.text ?? `картинка ${JSON.stringify(shown(one))}`)
          .join(", ")}]`,
    );
    saved.set(lines.join(" "));
    saves.set(untracked(saves) + 1);
    if (JSON.stringify(doc).includes("data:image"))
      embedded.set(untracked(embedded) + 1);
    const note = library.find((one) => one.id === id)!;
    setTimeout(
      () => confirmNoteSave(id, "", rowOf({ ...note, title, doc })),
      30,
    );
  },
  remove() {},
  reload() {
    setNotes(rowsOf(library));
  },
});

mount(() => (
  <View style={{ flex: 1 }}>
    <Text>{`Сохранено: ${saved()}`}</Text>
    <Text>{`Чтений: ${reads()}`}</Text>
    <Text>{`Записей файлов: ${stores()}`}</Text>
    <Text>{`Сохранений: ${saves()}, с байтами: ${embedded()}`}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {buttons.map(([label, press]) => (
        <View accessibilityLabel={label} onPress={press}>
          <Text>{label}</Text>
        </View>
      ))}
    </View>
    <NotesPage colors={fallback.colors} dark={true} titlebarInset={0} />
  </View>
));
