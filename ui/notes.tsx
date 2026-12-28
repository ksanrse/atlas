import {
  Clipboard,
  computed,
  effect,
  keymap,
  List,
  Scroll,
  signal,
  Text,
  View,
} from "nsh";
import {
  Input,
  RichEditor,
  RichEditorPlugin,
  StarterKit,
  TableKit,
  chain,
  command,
  createRichEditor,
  deleteRange,
  insertTable,
  markdown,
  selectAll,
  setNodeAttribute,
} from "nsh/base";
import { MONO } from "./fonts";
import {
  BLOCK_BLEED,
  BLOCK_INDENT,
  blockCopy,
  blockPlates,
  blockSize,
  drawBlockPlates,
  hasPlates,
} from "./note-blocks";
import type {
  RichCommand,
  RichEditorPastedFiles,
  RichEditorRef,
  RichEditorSession,
  RichEditorStyles,
} from "nsh/base";
import type { ListRef, ViewRef } from "nsh";
import { windows } from "nsh/desktop";
import { type NativeMenuItem, popupNativeMenu } from "./native-menu";
import type { ThemeColors } from "./themes";
import {
  hoverWash,
  mixHex,
  pageTopInset,
  surfaceWash,
  TITLEBAR_HEIGHT,
} from "./chrome";
import { accentMark } from "./themes";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import { EngineBanner } from "./engine-banner";
import { languageOf, scan, tokenColors } from "./highlight";
import type { TokenKind } from "./highlight";
import {
  commitRecent,
  forgetMissingNotes,
  forgetRecent,
  stageRecent,
} from "./recent";
import {
  NOTE_BAR_HEIGHT,
  noteScrollY,
  NoteTitlebar,
  resetNoteBar,
} from "./note-titlebar";
import { NOTE_WEIGHT, noteCaret, useHiddenScrollbar } from "./note-look";
import { NotesOutlineRail, activeOutlineIndex } from "./notes-outline";
import type { OutlineMark } from "./notes-outline";
import { noteLabel } from "./state";
import type { Note } from "./state";
import {
  textSize,
  codeSize,
  secondarySize,
  contentSize,
  headingFontSize,
  headingLineHeight,
} from "./reading-size";

export type { OutlineMark };

/// Notes are rich text: one editing surface, no source and no preview. The
/// document the editor holds is what Engine stores in `contentJson` of a
/// `core.note`; the host derives the plain text the list shows.
///
/// nsh runs a component's body once, so everything that follows a signal is
/// read lazily, inside the JSX.
type NoteCommands = {
  create(title: string, doc: unknown): void;
  save(id: string, title: string, doc: unknown): void;
  remove(id: string): void;
  reload(): void;
  /// Missing where the host has no files to write to, as on a phone.
  exportPdf?(title: string, doc: unknown): void;
  exportMarkdown?(title: string, text: string): void;
};

type SlashItem = {
  id: string;
  label: string;
  hint: string;
  keys: string;
  make: () => RichCommand;
};
type Point = { x: number; y: number };

const idleCommands: NoteCommands = {
  create() {},
  save() {},
  remove() {},
  reload() {},
};
let commands: NoteCommands = idleCommands;
/// The editor's handle, for putting the caret where a press asked for it.
let editorRef: RichEditorRef | null = null;
/// Where the slash menu is placed against: page coordinates are measured
/// from this view's own corner.
let menuAnchor: ViewRef | null = null;
/// The note's headings, in document order, with where they start.
const outline = signal<OutlineMark[]>([]);
const activeOutlinePos = signal(0);
let outlineTimer: ReturnType<typeof setTimeout> | null = null;
let outlineSyncTimer: ReturnType<typeof setTimeout> | null = null;
let outlineSettleTimer: ReturnType<typeof setTimeout> | null = null;
let splitScrollRef:
  | { scrollTo: (options: { y?: number; animated?: boolean }) => void }
  | undefined;
let splitScrollY = 0;
let pageTopY = 48;
let pinnedOutlinePos: number | null = null;
let pinnedScrollY = 0;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const SAVE_DELAY_MS = 700;
/// Below this width the library is a list of rows, the way a phone shows it.
const COMPACT_LIBRARY = 560;
/// Room under the last row for the floating button: it sits over the page, so
/// the page ends above it rather than behind it.
const LIBRARY_BOTTOM = 104;
/// Code is read by its columns, in the face the host registers at start: the
/// medium cut is the same family, picked with `fontWeight: 500`.

const LIBRARY_LIST_PAD = 12;
/// The note itself opens as one column, not as a pane: the text keeps a
/// readable measure however wide the window is.
const PAGE_MAX = 720;
const PAGE_PAD = 40;
/// How many of the note's blocks its card shows.
const PREVIEW_BLOCKS = 14;
/// What the slash menu offers: the blocks the contract of `core.note` allows.
/// Enough of the list to stand for it while placing it: a full list of eleven
/// rows fits, and a longer one scrolls.
const SLASH_MENU_HEIGHT = 320;

const SLASH_ITEMS: SlashItem[] = [
  {
    id: "text",
    label: "Текст",
    hint: "обычный абзац",
    keys: "text paragraph p",
    make: () => command("setParagraph"),
  },
  {
    id: "h1",
    label: "Заголовок 1",
    hint: "крупный раздел",
    keys: "heading h1",
    make: () => command("setHeading", { level: 1 }),
  },
  {
    id: "h2",
    label: "Заголовок 2",
    hint: "раздел",
    keys: "heading h2",
    make: () => command("setHeading", { level: 2 }),
  },
  {
    id: "h3",
    label: "Заголовок 3",
    hint: "подраздел",
    keys: "heading h3",
    make: () => command("setHeading", { level: 3 }),
  },
  {
    id: "bullet",
    label: "Список",
    hint: "маркированный",
    keys: "list bullet ul",
    make: () => command("toggleBulletList"),
  },
  {
    id: "ordered",
    label: "Нумерация",
    hint: "нумерованный список",
    keys: "ordered list ol number",
    make: () => command("toggleOrderedList"),
  },
  {
    id: "task",
    label: "Чек-лист",
    hint: "задачи с галочками",
    keys: "task todo check",
    make: () => command("toggleTaskList"),
  },
  {
    id: "quote",
    label: "Цитата",
    hint: "выделить блок",
    keys: "quote blockquote",
    make: () => command("toggleBlockquote"),
  },
  {
    id: "code",
    label: "Код",
    hint: "блок кода",
    keys: "code",
    make: () => command("toggleCodeBlock"),
  },
  {
    id: "table",
    label: "Таблица",
    hint: "3 на 3 с заголовком",
    keys: "table",
    make: () => insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  },
  {
    id: "rule",
    label: "Разделитель",
    hint: "горизонтальная линия",
    keys: "divider rule hr line",
    make: () => command("setHorizontalRule"),
  },
];

export const notes = signal<Note[]>([]);
/// The editor is made again for every note, and the view with it: the component
/// takes its session once, when it is made.
const editorVersion = signal(0);

/// Two overlapping sheets: the copy button on a code block.

/// One code block as the page draws it. `node` is the position before the
/// block (what `pageNodeRect` and the language attribute take). `pos` is its
/// first character.
type CodeBlock = { node: number; pos: number; language: string; text: string };

/// The fence name as the menu and the scanner share it. A plain fence stays
/// empty, so the block says «Простой текст» instead of the fence's own word.
function shownLanguage(named: string): string {
  const known = languageOf(named);
  if (known) return known;
  const key = named.trim().toLowerCase();
  if (
    !key ||
    key === "text" ||
    key === "plaintext" ||
    key === "plain" ||
    key === "txt"
  )
    return "";
  return named.trim();
}

/// The code blocks of a document, in order.
export function codeBlocksOf(doc: unknown): CodeBlock[] {
  const root = doc as { content?: unknown[] } | null;
  if (!root || !Array.isArray(root.content)) return [];
  const found: CodeBlock[] = [];
  let pos = 0;
  for (const node of root.content) {
    const block = node as {
      type?: string;
      attrs?: { language?: string | null };
      content?: { text?: string }[];
    };
    if (block.type === "codeBlock") {
      const named =
        typeof block.attrs?.language === "string" ? block.attrs.language : "";
      const text = (block.content ?? [])
        .map((child) => child?.text ?? "")
        .join("");
      found.push({
        node: pos,
        pos: pos + 1,
        language: shownLanguage(named),
        text,
      });
    }
    pos += blockSize(node);
  }
  return found;
}

/// The languages the app knows, as a menu names them.
export const codeLanguages: [string, string][] = [
  ["rust", "Rust"],
  ["ts", "TypeScript"],
  ["js", "JavaScript"],
  ["python", "Python"],
  ["json", "JSON"],
  ["bash", "Bash"],
  ["sql", "SQL"],
  ["go", "Go"],
  ["html", "HTML"],
  ["css", "CSS"],
  ["markdown", "Markdown"],
  ["", "Простой текст"],
];

/// What the block's corner says: a known language by its name, anything else
/// by the fence's own word.
export function languageLabel(name: string): string {
  const found = codeLanguages.find(([value]) => value === name);
  return found ? found[1] : name || "Простой текст";
}

/// The picture as the note keeps it: the bytes themselves, in a `data:` URI.
/// A picture beside the note in a file of its own would be smaller, but the
/// note is what travels: copied to another machine or backed up, it still
/// shows its pictures. The bytes gross by a third in base64, so a picture
/// larger than the limit is left out rather than making the note unwieldy.
const PICTURE_LIMIT = 4 * 1024 * 1024;

/// A `file:` URL a file manager copied is worth inserting as a picture when it
/// names one: the editor reads the file itself, so no bytes travel with it.
const PICTURE_FILE = /\.(png|jpe?g|gif|webp|heic|avif)$/i;

export function pictureUri(file: {
  name: string;
  mime: string;
  data: Uint8Array;
}): string | null {
  if (file.data.byteLength > PICTURE_LIMIT) {
    console.log("[atlas-notes] picture is larger than 4 MiB:", file.name);
    return null;
  }
  const mime =
    file.mime && file.mime.startsWith("image/") ? file.mime : "image/png";
  return `data:${mime};base64,${Buffer.from(file.data).toString("base64")}`;
}

/// How wide a pasted picture shows: the page's measure, so a screenshot does
/// not run off the edge of the sheet it lands on.
const PICTURE_WIDTH = 520;

/// The picture at the caret, as wide as the page reads and as tall as its own
/// proportions make it. A node that takes no width keeps its natural size.
function insertPicture(session: RichEditorSession, src: string) {
  session.run(command("setImage", { src }));
  try {
    const found = session.findParentNode("image") as { pos?: number } | null;
    if (typeof found?.pos === "number")
      session.run(setNodeAttribute(found.pos, "width", PICTURE_WIDTH));
  } catch {
    /* A node without a width shows at its natural size, which is fine. */
  }
}

/// The pictures a paste brings, in the order they go in: the files' bytes as
/// `data:` URIs, then the `file:` URLs a file manager copied. Files that are
/// not pictures are left alone: the editor inserts nothing for them, and
/// neither does the app yet. A source knows nothing of the session, so the
/// choice is testable without a screen.
export function pictureSources(pasted: RichEditorPastedFiles): string[] {
  const sources: string[] = [];
  for (const file of pasted.files) {
    if (!file.mime || !file.mime.startsWith("image/")) continue;
    const src = pictureUri(file);
    if (src) sources.push(src);
  }
  for (const uri of pasted.uris) {
    if (PICTURE_FILE.test(uri)) sources.push(uri);
  }
  return sources;
}

/// Puts the pasted pictures into the note, one after another, where the caret
/// was.
function pastePictures(
  pasted: RichEditorPastedFiles,
  session: RichEditorSession,
) {
  for (const src of pictureSources(pasted)) insertPicture(session, src);
}

/// Names a code block: the same attribute the scanner reads.
export function pickCodeLanguage(language: string, node: number) {
  const live = editor;
  if (!live) return;
  live.run(setNodeAttribute(node, "language", language));
  paintCode();
}

const copiedId = signal<number | null>(null);
let copiedTimer: ReturnType<typeof setTimeout> | null = null;

function copyBlock(text: string, id: number) {
  void Clipboard.writeText(text);
  copiedId.set(id);
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedId.set(null);
    copiedTimer = null;
  }, 1400);
}

/// The plugin the code block's colours are handed to.
const highlight = new RichEditorPlugin("highlight");
/// The theme the code colours were picked for, so a switch repaints them.
let paintedDark = true;
const selectedId = signal<string | null>(null);
const draftTitle = signal("");
const dirty = signal(false);
const slashOpen = signal(false);
const slashQuery = signal("");
const slashIndex = signal(0);
const slashTop = signal(0);
const slashLeft = signal(0);
/// Whether the library or page is narrow enough for the phone layout: stored
/// as a discrete flag so width changes within the same band do not remount the
/// whole notes table during layout transitions or sidebar drags.
const compactGrid = signal<boolean | null>(null);

/// A phone's width: the library and the page take the narrow layout.
function compact() {
  const measured = compactGrid();
  if (measured !== null) return measured;
  const room = pageRoom();
  return room > 0 && room < COMPACT_LIBRARY;
}
/// The library shows its skeletons until the host answers with the notes.
const loading = signal(true);
/// The room the note's page has: the column is measured, not stretched.
const pageRoom = signal(0);
const pageTall = signal(0);
/// A note was just asked for: the one that turns up next opens by itself.
let openingNew = false;
let editor: RichEditorSession | null = null;
/// The segment whose editor owns the caret while the list is open, so the
/// caret comes back to it when the list closes.
let slashSeg: number | null = null;
let asked = false;
/// A note with a code block is drawn as a column of pieces: prose stays in an
/// editor, and each code block is a card (a flex header, then the code). The
/// rich editor has no slot for a row inside a code block, so the card is the
/// row. A note with no code stays one editor, which is what scrolling and the
/// slash menu are built on.
type Seg = {
  id: number;
  kind: "prose" | "code";
  session: RichEditorSession;
  paint: RichEditorPlugin | null;
  painted: string;
  paintRevs: Set<number>;
};
type Group =
  { kind: "prose"; nodes: unknown[] } | { kind: "code"; node: unknown };
let segments: Seg[] = [];
let segSerial = 0;
let singlePainted = "";
const singlePaintRevs = new Set<number>();
/// Bumped when the sessions are replaced, so a listener from the previous
/// ones returns without touching a disposed editor.
let epoch = 0;
let split = false;
const codeLayout = signal(false);
const segmentList = signal<{ id: number; kind: "prose" | "code" }[]>([]);
const bodyRev = signal(0);
const singleBodyEmpty = signal(true);
const segRefs = new Map<number, RichEditorRef>();
const segHeights = new Map<number, number>();
const segTops = new Map<number, number>();
const segHeightRev = signal(0);
let wantFocus: number | null = null;
/// The caret a rebuilt piece takes when it mounts: the place the person was in
/// before the page re-cut its editors.
let wantCaret: number | null = null;
let reshaping = false;
let splitTimer: ReturnType<typeof setTimeout> | null = null;
let reshapeTimer: ReturnType<typeof setTimeout> | null = null;
let reshapeRuns = 0;

export function bindNoteCommands(next: NoteCommands) {
  commands = next;
  // The page asks during its first render, before this bind. That ask hits
  // the idle commands, so the real ones ask again.
  if (asked) commands.reload();
}

/// A note the host made: the library gains it, and the request that asked for
/// it opens it. A created note comes back alone, so the library is not resent.
export function addNote(note: Note) {
  loading.set(false);
  const id = text(note.id);
  notes.set([note, ...notes().filter((item) => text(item.id) !== id)]);
  if (openingNew) {
    openingNew = false;
    select(note);
  }
}

export function setNotes(next: Note[]) {
  loading.set(false);
  // The sidebar's memory is checked against the library it just received: a
  // note deleted elsewhere leaves it here, and its row would open nothing.
  forgetMissingNotes(new Set(next.map((note) => text(note.id))));
  const before = new Set(notes().map((note) => text(note.id)));
  if (openingNew) {
    notes.set(next);
    const fresh = next.find((note) => !before.has(text(note.id)));
    if (fresh) {
      openingNew = false;
      select(fresh);
    }
    return;
  }
  // A reload of the same library must not touch the open page: each new array
  // re-runs the page, and its entrance plays again.
  if (sameLibrary(notes(), next)) return;
  notes.set(next);
  const current = selectedId();
  if (current && next.some((note) => text(note.id) === current)) return;
  if (current) closeNote();
}

function sameLibrary(left: readonly Note[], right: readonly Note[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (text(left[index].id) !== text(right[index].id)) return false;
    if (text(left[index].updatedAt) !== text(right[index].updatedAt))
      return false;
    if (text(left[index].title) !== text(right[index].title)) return false;
  }
  return true;
}

/// Ids and titles cross the host boundary as values of their own type, so they
/// compare by their text, not by identity.
function text(value: unknown): string {
  return String(value);
}

/// Walks the document counting positions the way the editor does, and marks the
/// words inside its code blocks.
function paintNodes(
  nodes: unknown[],
  from: number,
  palette: Record<TokenKind, string>,
  out: { from: number; to: number; kind: string; attrs: { class: string } }[],
): number {
  let at = from;
  for (const node of nodes as {
    type?: string;
    text?: string;
    attrs?: { language?: string };
    content?: unknown[];
  }[]) {
    const kind = node?.type;
    if (kind === "text") {
      at += String(node.text ?? "").length;
      continue;
    }
    if (kind === "codeBlock") {
      const body = (Array.isArray(node.content) ? node.content : [])
        .map((child) => String((child as { text?: string })?.text ?? ""))
        .join("");
      for (const token of scan(body, languageOf(node?.attrs?.language))) {
        // The view takes a decoration's `class`, not its style: the colour is
        // a Tailwind arbitrary value, as everywhere else in the app.
        out.push({
          from: at + 1 + token.from,
          to: at + 1 + token.to,
          kind: "inline",
          attrs: { class: `text-[${palette[token.kind]}]` },
        });
      }
      at += body.length + 2;
      continue;
    }
    if (Array.isArray(node?.content)) {
      at = paintNodes(node.content, at + 1, palette, out) + 1;
      continue;
    }
    at += 1;
  }
  return at;
}

/// Colours the code blocks of the open note, once its text has settled.
function paintCode() {
  const palette = tokenColors(paintedDark);
  if (split) {
    for (const seg of segments) {
      if (!seg.paint) continue;
      const doc = seg.session.getJSON() as { content?: unknown[] };
      const sig = `${paintedDark}|${JSON.stringify(doc)}`;
      if (seg.painted === sig) continue;
      const marks: {
        from: number;
        to: number;
        kind: string;
        attrs: { class: string };
      }[] = [];
      paintNodes(doc.content ?? [], 0, palette, marks);
      seg.session.setDecorations(seg.paint.key, marks as never);
      seg.painted = sig;
      seg.paintRevs.add(seg.session.revision);
    }
    return;
  }
  const live = editor;
  if (!live) return;
  const doc = live.getJSON() as { content?: unknown[] };
  const sig = `${paintedDark}|${JSON.stringify(doc)}`;
  if (singlePainted === sig) return;
  const marks: {
    from: number;
    to: number;
    kind: string;
    attrs: { class: string };
  }[] = [];
  paintNodes(doc.content ?? [], 0, palette, marks);
  live.setDecorations("highlight", marks as never);
  singlePainted = sig;
  singlePaintRevs.add(live.revision);
}

let paintTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePaint() {
  if (paintTimer) clearTimeout(paintTimer);
  paintTimer = setTimeout(paintCode, 60);
}

function editorExtensions(trailing = true) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      // Markdown's blocks and marks: a task list is `- [ ]`, which the
      // document keeps as a `checked` attribute. The rest — text alignment,
      // highlight, sub- and superscript — has no Markdown spelling and stays
      // off.
      highlight: false,
      subscript: false,
      superscript: false,
      textStyle: false,
      textAlign: false,
      // Split-note pieces hold one run (e.g. a lone codeBlock card). Letting
      // TrailingNode append a phantom paragraph on the first transaction
      // (including syntax-highlight setDecorations) mutates the doc, trips
      // shapeDrifted(), rebuilds the split note, and hijacks focus/scroll.
      ...(trailing ? {} : { trailingNode: false }),
    }),
    TableKit.configure({ table: { resizable: false } }),
  ];
}

function docOf(nodes: unknown[]): unknown {
  return {
    type: "doc",
    content: nodes.length ? nodes : [{ type: "paragraph" }],
  };
}

function hasCodeBlock(doc: unknown): boolean {
  const content = (doc as { content?: { type?: string }[] } | null)?.content;
  return (
    Array.isArray(content) && content.some((node) => node?.type === "codeBlock")
  );
}

function groupsOf(doc: unknown): Group[] {
  const content = (doc as { content?: unknown[] } | null)?.content;
  const nodes = Array.isArray(content) ? content : [];
  const groups: Group[] = [];
  let prose: unknown[] = [];
  const flush = () => {
    if (!prose.length) return;
    groups.push({ kind: "prose", nodes: prose });
    prose = [];
  };
  for (const node of nodes) {
    if ((node as { type?: string })?.type === "codeBlock") {
      flush();
      groups.push({ kind: "code", node });
    } else prose.push(node);
  }
  flush();
  if (!groups.length)
    groups.push({ kind: "prose", nodes: [{ type: "paragraph" }] });
  return groups;
}

function groupKinds(doc: unknown): string {
  return groupsOf(doc)
    .map((group) => group.kind)
    .join(",");
}

/// The note as one document: the single editor, or the pieces joined back.
function currentDoc(): unknown {
  if (!split) return editor ? editor.getJSON() : docOf([]);
  const content: unknown[] = [];
  for (const seg of segments) {
    const doc = seg.session.getJSON() as { content?: unknown[] };
    content.push(...(doc.content ?? []));
  }
  return docOf(content);
}

function currentText(): string {
  if (!split) return editor ? editor.getText() : "";
  return segments
    .map((seg) => seg.session.getText())
    .filter((part) => part.length > 0)
    .join("\n");
}

function codeOrdinal(doc: unknown, pos: number): number {
  const content = (doc as { content?: unknown[] }).content ?? [];
  let at = 0;
  let ordinal = 0;
  for (const node of content) {
    const size = blockSize(node);
    if ((node as { type?: string }).type === "codeBlock") {
      if (pos >= at && pos <= at + size) return ordinal;
      ordinal += 1;
    }
    at += size;
  }
  return Math.max(0, ordinal - 1);
}

function shapeDrifted(): boolean {
  return groupKinds(currentDoc()) !== segments.map((seg) => seg.kind).join(",");
}

function activeCodeOrdinal(): number {
  const index = segments.findIndex((seg) => seg.session === editor);
  if (index < 0 || segments[index].kind !== "code") return -1;
  return (
    segments.slice(0, index + 1).filter((seg) => seg.kind === "code").length - 1
  );
}

function retireSeg(seg: Seg) {
  try {
    seg.session.dispose();
  } catch {
    /* already gone */
  }
  try {
    seg.paint?.dispose();
  } catch {
    /* already gone */
  }
  headingLocsCache.delete(seg.session);
  segRefs.delete(seg.id);
  segHeights.delete(seg.id);
  segTops.delete(seg.id);
}

function bindSeg(session: RichEditorSession, epochAt: number) {
  session.on("revision", (event) => {
    if (epoch !== epochAt || reshaping) return;
    const seg = segments.find((item) => item.session === session);
    if (!seg) return;
    // Our own syntax-highlight decoration transaction must not overwrite the
    // active segment, hijack focus, or schedule another paint pass.
    if (
      typeof event?.revision === "number" &&
      seg.paintRevs.delete(event.revision)
    )
      return;
    editor = session;
    scheduleSave();
    syncSlash();
    scheduleOutline();
    if (seg.kind === "code" || session.findParentNode("codeBlock"))
      schedulePaint();
    bodyRev.set(bodyRev() + 1);
    if (split && shapeDrifted()) scheduleReshape();
  });
}

function createSeg(group: Group): Seg {
  const id = ++segSerial;
  const paint =
    group.kind === "code" ? new RichEditorPlugin(`paint-${id}`) : null;
  const content =
    group.kind === "code" ? docOf([group.node]) : docOf(group.nodes);
  const epochAt = epoch;
  const make = (body: unknown) => {
    const paste = paint ? null : new RichEditorPlugin("note-markdown-paste");
    const copy = blockCopy(() => session);
    const session: RichEditorSession = createRichEditor({
      extensions: editorExtensions(false),
      plugins: paste
        ? [blockPlates(), copy, markdownPaste(), paste]
        : paint
          ? [paint]
          : [],
      content: body as never,
      format: "json",
    });
    if (paste) bindMarkdownPaste(paste, session);
    return session;
  };
  let session: RichEditorSession;
  try {
    session = make(content);
  } catch {
    session = make(docOf([{ type: "paragraph" }]));
  }
  const paintRevs = new Set<number>();
  bindSeg(session, epochAt);
  return {
    id,
    kind: group.kind,
    session,
    paint,
    painted: "",
    paintRevs,
  };
}

function markdownPaste() {
  return markdown({
    blockRules: false,
    inlineRules: false,
    copyAsMarkdown: true,
  });
}

const MARKDOWN_BLOCK =
  /^ {0,3}(?:#{1,6}[ \t]+|>[ \t]+|[-*+][ \t]+|\d+[.)][ \t]+|`{3,}|~{3,}|---[ \t]*$)/m;

// A browser can wrap copied Markdown source in HTML, which NSH reads first.
// Only recover source from unformatted blocks, preserving rich HTML pastes.
function bindMarkdownPaste(
  plugin: RichEditorPlugin,
  session: RichEditorSession,
) {
  plugin.handlePaste((slice, { text, html }) => {
    if (!html || session.findParentNode("codeBlock")) return false;
    const blocks = slice.content ?? [];
    if (
      !MARKDOWN_BLOCK.test(text) ||
      !blocks.length ||
      html.includes("data-pm-slice") ||
      !blocks.every(
        (block) =>
          (block.type === "paragraph" ||
            (block.type === "codeBlock" && !block.attrs?.language)) &&
          (block.content ?? []).every(
            (node) =>
              node.type === "hardBreak" ||
              (node.type === "text" && !node.marks?.length),
          ),
      )
    ) {
      return false;
    }
    return session.insertContent(text, "markdown");
  });
}

/// How many positions a piece's blocks take, counted the way the editor counts
/// them (`blockSize`), so a position read in one split page means the same
/// thing in the page that replaces it.
function segSize(seg: Seg): number {
  const doc = seg.session.getJSON() as { content?: unknown[] } | null;
  let size = 0;
  for (const node of doc?.content ?? []) size += blockSize(node);
  return size;
}

/// Where the caret sits in the note as one document: its own position in its
/// piece plus the blocks of the pieces before it.
function caretDocPos(): number | null {
  const session = editor;
  if (!session) return null;
  const selection = session.selection as {
    anchor?: number;
    head?: number;
  } | null;
  const local = selection?.head ?? selection?.anchor;
  if (typeof local !== "number") return null;
  if (!split) return local;
  const index = segments.findIndex((seg) => seg.session === session);
  if (index < 0) return local;
  let offset = 0;
  for (let at = 0; at < index; at += 1) offset += segSize(segments[at]);
  return offset + local;
}

/// The piece holding a document position, and that position inside the piece.
function pieceAt(pos: number): { seg: Seg; local: number } | null {
  let offset = 0;
  for (const seg of segments) {
    const size = segSize(seg);
    if (pos <= offset + size)
      return { seg, local: Math.max(0, Math.min(pos - offset, size)) };
    offset += size;
  }
  const last = segments[segments.length - 1];
  return last ? { seg: last, local: segSize(last) } : null;
}

/// A caret position a piece can hold: inside its last block, never past it.
function clampCaret(seg: Seg, local: number): number {
  const size = segSize(seg);
  return size > 1 ? Math.max(1, Math.min(local, size - 1)) : 1;
}

/// Replaces the open editors with one session per run of prose and per code
/// block. `focusOrdinal` is the code block the caret was in, so typing
/// continues there.
function becomeSplit(doc: unknown, focusOrdinal: number) {
  epoch += 1;
  reshaping = true;
  if (splitTimer) {
    clearTimeout(splitTimer);
    splitTimer = null;
  }
  if (reshapeTimer) {
    clearTimeout(reshapeTimer);
    reshapeTimer = null;
  }
  const retiring = segments.slice();
  const retiringSingle =
    editor && !retiring.some((seg) => seg.session === editor) ? editor : null;
  // Read before the pieces are replaced: a caret in prose has no code ordinal
  // to carry it across the rebuild, and without this the new page was left with
  // nothing focused — the text took no keys until a press put the caret back.
  const caret = focusOrdinal >= 0 ? null : caretDocPos();
  let groups = groupsOf(doc);
  let built = groups.map((group) => createSeg(group));
  const flat = docOf(
    built.flatMap(
      (seg) => (seg.session.getJSON() as { content?: unknown[] }).content ?? [],
    ),
  );
  if (groupKinds(flat) !== groups.map((group) => group.kind).join(",")) {
    for (const seg of built) retireSeg(seg);
    groups = groupsOf(flat);
    built = groups.map((group) => createSeg(group));
  }
  segments = built;
  split = true;
  codeLayout.set(true);
  const codes = built.filter((seg) => seg.kind === "code");
  const focus = focusOrdinal >= 0 ? (codes[focusOrdinal] ?? null) : null;
  const held = focus || caret === null ? null : pieceAt(caret);
  const active =
    focus ??
    held?.seg ??
    built.find((seg) => seg.kind === "prose") ??
    built[0] ??
    null;
  editor = active?.session ?? null;
  wantFocus = focus?.id ?? held?.seg.id ?? null;
  // A rebuilt piece with a caret from the page it replaced takes it back; the
  // code block a split was made for keeps the rule it had.
  wantCaret = focus || !held ? null : clampCaret(held.seg, held.local);
  segmentList.set(built.map((seg) => ({ id: seg.id, kind: seg.kind })));
  reshaping = false;
  for (const seg of retiring) retireSeg(seg);
  if (retiringSingle) {
    try {
      retiringSingle.dispose();
    } catch {
      /* already gone */
    }
  }
  paintCode();
}

function scheduleSplit(ordinal: number) {
  if (splitTimer || split) return;
  const epochAt = epoch;
  splitTimer = setTimeout(() => {
    splitTimer = null;
    if (epoch !== epochAt || !editor || split) return;
    const doc = editor.getJSON();
    if (!hasCodeBlock(doc)) return;
    becomeSplit(doc, ordinal);
  }, 0);
}

function scheduleReshape() {
  if (reshapeTimer || reshapeRuns > 8) return;
  const epochAt = epoch;
  reshapeTimer = setTimeout(() => {
    reshapeTimer = null;
    if (epoch !== epochAt || !split || reshaping) return;
    if (!shapeDrifted()) return;
    reshapeRuns += 1;
    becomeSplit(currentDoc(), activeCodeOrdinal());
  }, 0);
}

function teardownEditors() {
  epoch += 1;
  reshaping = true;
  if (splitTimer) {
    clearTimeout(splitTimer);
    splitTimer = null;
  }
  if (reshapeTimer) {
    clearTimeout(reshapeTimer);
    reshapeTimer = null;
  }
  if (outlineSyncTimer) {
    clearTimeout(outlineSyncTimer);
    outlineSyncTimer = null;
  }
  if (outlineSettleTimer) {
    clearTimeout(outlineSettleTimer);
    outlineSettleTimer = null;
  }
  reshapeRuns = 0;
  if (paintTimer) {
    clearTimeout(paintTimer);
    paintTimer = null;
  }
  const retiring = segments.slice();
  const single =
    editor && !retiring.some((seg) => seg.session === editor) ? editor : null;
  segments = [];
  editor = null;
  split = false;
  splitScrollY = 0;
  pinnedOutlinePos = null;
  pinnedScrollY = 0;
  wantFocus = null;
  wantCaret = null;
  singlePainted = "";
  singlePaintRevs.clear();
  segRefs.clear();
  segHeights.clear();
  segTops.clear();
  codeLayout.set(false);
  segmentList.set([]);
  copiedId.set(null);
  for (const seg of retiring) retireSeg(seg);
  if (single) {
    try {
      single.dispose();
    } catch {
      /* already gone */
    }
  }
  reshaping = false;
}

/// Opens a note: one editor when the note has no code, a column of cards
/// when it does.
function open(note: Note | null) {
  teardownEditors();
  resetNoteBar();
  closeSlash();
  slashIndex.set(0);
  if (note) {
    const doc = documentOf(note.doc);
    if (hasCodeBlock(doc)) becomeSplit(doc, -1);
    else mountSingle(doc);
    buildTitleEditor(text(note.title));
    // What is on disk already: a caret move must not look like an edit and
    // send the library back through the host.
    savedBody = JSON.stringify(currentDoc());
    savedTitle = text(note.title);
    // The rails come from the note's own document: the session's copy is the
    // same one, and this way they are there on the first frame.
    const marks = headingsOf(doc);
    outline.set(marks);
    activeOutlinePos.set(marks[0]?.pos ?? 0);
    paintCode();
  } else {
    buildTitleEditor("");
    outline.set([]);
    activeOutlinePos.set(0);
  }
  editorVersion.set(editorVersion() + 1);
}

/// One editor for the whole note. A code block inserted later becomes a card.
function mountSingle(doc: unknown) {
  const epochAt = epoch;
  const paste = new RichEditorPlugin("note-markdown-paste");
  const made = makeEditor(doc, paste);
  singleBodyEmpty.set(made.getText().length === 0);
  bindMarkdownPaste(paste, made);
  made.on("revision", (event) => {
    if (epoch !== epochAt || editor !== made) return;
    if (
      typeof event?.revision === "number" &&
      singlePaintRevs.delete(event.revision)
    )
      return;
    scheduleSave();
    // The suggestion state lands with the transaction: reading it a second
    // time once the update is applied is what keeps `/` from opening the
    // menu every other try.
    syncSlash();
    scheduleOutline();
    // Colouring a page of ten thousand blocks on every keystroke is what
    // made typing stutter: the code is painted while the caret is in it.
    if (made.findParentNode("codeBlock")) schedulePaint();
    if (hasCodeBlock(made.getJSON())) {
      const parent = made.findParentNode("codeBlock") as {
        pos?: number;
      } | null;
      scheduleSplit(codeOrdinal(made.getJSON(), parent?.pos ?? 0));
    }
  });
  editor = made;
}

/// The editor for a document when the schema takes it, an empty one
/// otherwise, so a broken note still opens.
/// The classes every note editor wears. A task's checkbox is one box the
/// editor makes (`taskCheckbox`): a `Checkbox` paints nothing itself, so the
/// box is the square. It carries both states — the empty square, and the
/// accent fill of a checked task — because NSH follows the item's `checked`
/// state in classes and has no per-state style for the box. `primary` is the
/// palette's accent, in both appearances.
const NOTE_CLASSES = {
  taskCheckbox:
    "w-4 h-4 rounded-[4px] border-[1.5px] border-muted-foreground/50 checked:border-primary checked:bg-primary",
  // A line's room for its plate. A class and not a style: the plate's own
  // class widens it to the column's edge, and a style would win over it.
  nodes: { paragraph: "px-2", heading: "px-2" },
};

function makeEditor(doc: unknown, paste?: RichEditorPlugin): RichEditorSession {
  const options = (content: unknown) => ({
    extensions: editorExtensions(),
    plugins: paste
      ? [
          highlight,
          blockPlates(),
          blockCopy(() => editor),
          markdownPaste(),
          paste,
        ]
      : [],
    content: content as never,
    format: "json" as const,
  });
  try {
    return createRichEditor(options(doc));
  } catch {
    return createRichEditor(options(documentOf(null)));
  }
}

/// A document that crossed from the host as a value of its own type goes back
/// into the editor as plain JSON; an empty body is a document with one
/// paragraph, which the schema needs.
function documentOf(doc: unknown): unknown {
  if (!doc) return { type: "doc", content: [{ type: "paragraph" }] };
  try {
    return JSON.parse(JSON.stringify(doc));
  } catch {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
}

/// The headings of a document, in order, with their positions. A position is
/// what the editor's selection takes: a node starts after its content and one
/// position per block, so the marks need the sizes of the blocks before them.
/// A note as Markdown, as the editor writes it. The document is the truth; the
/// Markdown spelling is the check that it stays Markdown's shape.
export function markdownOf(doc: unknown): string {
  const session = createRichEditor({
    extensions: editorExtensions(),
    content: documentOf(doc) as never,
    format: "json",
  });
  try {
    return session.getMarkdown();
  } finally {
    session.dispose();
  }
}

export function headingsOf(doc: unknown): OutlineMark[] {
  const root = doc as { content?: unknown[] } | null;
  if (!root || !Array.isArray(root.content)) return [];
  const marks: OutlineMark[] = [];
  let pos = 1;
  for (const node of root.content) {
    const block = node as {
      type?: string;
      attrs?: { level?: number };
      content?: { text?: string }[];
    };
    if (block.type === "heading" && Array.isArray(block.content)) {
      const text = block.content
        .map((child) => child?.text ?? "")
        .join("")
        .trim();
      marks.push({
        level: Math.min(6, Math.max(1, block.attrs?.level ?? 1)),
        text,
        pos: pos + 1,
      });
    }
    pos += nodeSize(node);
  }
  return marks;
}

export function nodeSize(node: unknown): number {
  const block = node as { text?: string; content?: unknown[] } | null;
  if (!block) return 1;
  if (typeof block.text === "string") return block.text.length;
  if (!Array.isArray(block.content)) return 1;
  let size = 1;
  for (const child of block.content) size += nodeSize(child);
  return size;
}

/// Heading edits arrive with every keystroke; the rails can wait a moment.
function scheduleOutline() {
  if (outlineTimer) clearTimeout(outlineTimer);
  outlineTimer = setTimeout(() => {
    outlineTimer = null;
    if (!editor && !split) return;
    const next = headingsOf(currentDoc());
    const current = outline();
    // A caret move fires a revision too: only a changed outline re-renders.
    const same =
      next.length === current.length &&
      next.every((mark, index) => {
        const old = current[index];
        return (
          mark.pos === old.pos &&
          mark.text === old.text &&
          mark.level === old.level
        );
      });
    if (!same) {
      outline.set(next);
      if (!next.some((mark) => mark.pos === activeOutlinePos())) {
        activeOutlinePos.set(next[0]?.pos ?? 0);
      }
    }
  }, 320);
}

/// Real ProseMirror positions for each heading in `doc`, matching `headingsOf`
/// one-to-one by index without `nodeSize` drift on long documents.
function headingPmLocations(
  doc: unknown,
): { nodePos: number; textPos: number }[] {
  const root = doc as { content?: unknown[] } | null;
  if (!root || !Array.isArray(root.content)) return [];
  const out: { nodePos: number; textPos: number }[] = [];
  let pos = 0;
  for (const node of root.content) {
    const block = node as { type?: string; content?: unknown[] };
    if (block.type === "heading" && Array.isArray(block.content)) {
      out.push({ nodePos: pos, textPos: pos + 1 });
    }
    pos += blockSize(node);
  }
  return out;
}

/// Heading positions are asked for on every pointer move while a selection is
/// dragged, and a session's JSON costs an FFI round trip each time. They only
/// change when the document does, so they are kept per session and revision.
export function cachedByRev<K, V>(
  cache: Map<K, { rev: number; value: V }>,
  key: K,
  rev: number,
  make: () => V,
): V {
  const hit = cache.get(key);
  if (hit && hit.rev === rev) return hit.value;
  const value = make();
  cache.set(key, { rev, value });
  return value;
}

const headingLocsCache = new Map<
  RichEditorSession,
  { rev: number; value: { nodePos: number; textPos: number }[] }
>();

/// A session's heading positions for the document it currently holds.
function headingLocsOf(session: RichEditorSession) {
  return cachedByRev(headingLocsCache, session, bodyRev(), () =>
    headingPmLocations(session.getJSON()),
  );
}

function splitHeadingLocations(): {
  segId: number;
  session: RichEditorSession;
  nodePos: number;
  textPos: number;
}[] {
  const out: {
    segId: number;
    session: RichEditorSession;
    nodePos: number;
    textPos: number;
  }[] = [];
  for (const seg of segments) {
    if (seg.kind !== "prose") continue;
    for (const loc of headingLocsOf(seg.session)) {
      out.push({
        segId: seg.id,
        session: seg.session,
        nodePos: loc.nodePos,
        textPos: loc.textPos,
      });
    }
  }
  return out;
}

function outlineThreshold() {
  return Math.max(96, Math.round(pageTall() * 0.36));
}

function syncOutlineFromCaret(segId: number | null, localPos: number) {
  const marks = outline();
  if (marks.length < 2) return;
  if (split && segId !== null) {
    const segOrder = segments.findIndex((seg) => seg.id === segId);
    if (segOrder < 0) return;
    const locs = splitHeadingLocations();
    const count = Math.min(marks.length, locs.length);
    if (!count) return;
    let active = 0;
    for (let index = 0; index < count; index += 1) {
      const locOrder = segments.findIndex(
        (seg) => seg.id === locs[index].segId,
      );
      if (
        locOrder < segOrder ||
        (locOrder === segOrder && locs[index].nodePos <= localPos)
      ) {
        active = index;
      } else {
        break;
      }
    }
    if (activeOutlinePos() !== marks[active].pos)
      activeOutlinePos.set(marks[active].pos);
    return;
  }
  if (!editor) return;
  const locs = headingLocsOf(editor);
  const count = Math.min(marks.length, locs.length);
  if (!count) return;
  const active = activeOutlineIndex(
    locs.slice(0, count).map((loc) => loc.nodePos),
    localPos,
  );
  if (activeOutlinePos() !== marks[active].pos)
    activeOutlinePos.set(marks[active].pos);
}

function syncOutlineFromViewport() {
  if (pinnedOutlinePos !== null) return;
  const marks = outline();
  if (marks.length < 2) return;
  const threshold = outlineThreshold();
  if (split) {
    const locs = splitHeadingLocations();
    const count = Math.min(marks.length, locs.length);
    if (!count) return;
    const ys: (number | null)[] = [];
    for (let index = 0; index < count; index += 1) {
      const loc = locs[index];
      const segTop = segTops.get(loc.segId);
      if (typeof segTop !== "number") {
        ys.push(null);
        continue;
      }
      let localY = 0;
      try {
        const rect = (loc.session.nodeRect(loc.nodePos) ??
          loc.session.coordsAtPos(loc.textPos)) as Point | null;
        if (rect && typeof rect.y === "number") localY = rect.y;
      } catch {
        // Stale position while a reshape or edit settles.
      }
      ys.push(segTop + localY);
    }
    if (!ys.some((y) => y !== null)) return;
    const active = activeOutlineIndex(ys, splitScrollY + threshold);
    if (activeOutlinePos() !== marks[active].pos)
      activeOutlinePos.set(marks[active].pos);
    return;
  }
  if (!editor) return;
  const locs = headingLocsOf(editor);
  const count = Math.min(marks.length, locs.length);
  if (!count) return;
  const ys: (number | null)[] = [];
  for (let index = 0; index < count; index += 1) {
    const loc = locs[index];
    let y: number | null = null;
    try {
      const rect = (editor.pageNodeRect(loc.nodePos) ??
        editor.pageCoordsAtPos(loc.textPos)) as Point | null;
      if (rect && typeof rect.y === "number") y = rect.y;
    } catch {
      // Stale position during edit.
    }
    ys.push(y);
  }
  if (!ys.some((y) => y !== null)) return;
  const active = activeOutlineIndex(ys, pageTopY + threshold);
  if (activeOutlinePos() !== marks[active].pos)
    activeOutlinePos.set(marks[active].pos);
}

let caretSyncTimer: ReturnType<typeof setTimeout> | null = null;
let caretSyncAt: { segId: number | null; pos: number } | null = null;

/// Which heading the caret is under is read from the editor's geometry, and a
/// drag fires a selection on every pointer move: the rail may settle a moment
/// after the drag, the highlight must not wait behind it.
function scheduleCaretOutline(segId: number | null, pos: number) {
  caretSyncAt = { segId, pos };
  if (caretSyncTimer) return;
  caretSyncTimer = setTimeout(() => {
    caretSyncTimer = null;
    const at = caretSyncAt;
    caretSyncAt = null;
    if (at) syncOutlineFromCaret(at.segId, at.pos);
  }, 60);
}

function scheduleOutlineSync() {
  if (outlineSyncTimer) return;
  outlineSyncTimer = setTimeout(() => {
    outlineSyncTimer = null;
    syncOutlineFromViewport();
  }, 60);
}

function onSplitScroll(y: number) {
  noteScrollY.set(y);
  splitScrollY = y;
  if (
    pinnedOutlinePos !== null &&
    !outlineSettleTimer &&
    Math.abs(y - pinnedScrollY) > 24
  ) {
    pinnedOutlinePos = null;
  }
  scheduleOutlineSync();
}

function onSingleWheel() {
  if (split || outline().length < 2) return;
  pinnedOutlinePos = null;
  syncOutlineFromViewport();
  scheduleOutlineSync();
  if (outlineSettleTimer) clearTimeout(outlineSettleTimer);
  outlineSettleTimer = setTimeout(() => {
    outlineSettleTimer = null;
    syncOutlineFromViewport();
  }, 220);
}

function jumpToOutline(mark: OutlineMark) {
  const marks = outline();
  const index = marks.findIndex((item) => item.pos === mark.pos);
  if (index < 0) return;
  activeOutlinePos.set(mark.pos);
  pinnedOutlinePos = mark.pos;
  pinnedScrollY = splitScrollY;
  if (outlineSettleTimer) clearTimeout(outlineSettleTimer);
  outlineSettleTimer = setTimeout(() => {
    outlineSettleTimer = null;
    pinnedScrollY = splitScrollY;
  }, 450);

  if (split) {
    const loc = splitHeadingLocations()[index];
    if (!loc) return;
    const segTop = segTops.get(loc.segId);
    if (typeof segTop === "number" && splitScrollRef) {
      let localY = 0;
      try {
        const rect = (loc.session.nodeRect(loc.nodePos) ??
          loc.session.coordsAtPos(loc.textPos)) as Point | null;
        if (rect && typeof rect.y === "number") localY = rect.y;
      } catch {
        // Fall back to segment top.
      }
      const targetY = Math.max(
        0,
        Math.round(segTop + localY - Math.max(40, pageTall() * 0.14)),
      );
      pinnedScrollY = targetY;
      splitScrollRef.scrollTo({ y: targetY, animated: true });
    }
    const ref = segRefs.get(loc.segId);
    if (ref) {
      editor = loc.session;
      ref.focus();
      ref.setSelection(loc.textPos, loc.textPos);
    }
    return;
  }
  if (!editor || !editorRef) return;
  const loc = headingLocsOf(editor)[index];
  const targetPos = loc ? loc.textPos : mark.pos;
  editorRef.focus();
  editorRef.setSelection(targetPos, targetPos);
}

/// Puts the caret at the end of the note: what a press below the text means.
function caretToEnd() {
  if (split && segments.length) {
    const last = segments[segments.length - 1];
    const ref = segRefs.get(last.id);
    if (!ref) return;
    editor = last.session;
    ref.focus();
    ref.setSelection(
      headingsEnd(last.session.getJSON()),
      headingsEnd(last.session.getJSON()),
    );
    return;
  }
  if (!editor || !editorRef) return;
  const end = headingsEnd(editor.getJSON());
  editorRef.focus();
  editorRef.setSelection(end, end);
}

function headingsEnd(doc: unknown): number {
  const root = doc as { content?: unknown[] } | null;
  if (!root || !Array.isArray(root.content) || root.content.length === 0)
    return 1;
  let pos = 1;
  for (const node of root.content) pos += nodeSize(node);
  // The last position inside the document, where typing continues the last
  // block rather than starting a new one after it.
  return Math.max(1, pos - 1);
}

/// The letters of the Russian layout, as the US keys that type them: a keymap
/// names keys by the US layout on every layout, so `/заг` arrives as `pfu`.
const US_OF_RU: Record<string, string> = {
  й: "q",
  ц: "w",
  у: "e",
  к: "r",
  е: "t",
  н: "y",
  г: "u",
  ш: "i",
  щ: "o",
  з: "p",
  х: "[",
  ъ: "]",
  ф: "a",
  ы: "s",
  в: "d",
  а: "f",
  п: "g",
  р: "h",
  о: "j",
  л: "k",
  д: "l",
  ж: ";",
  э: "'",
  я: "z",
  ч: "x",
  с: "c",
  м: "v",
  и: "b",
  т: "n",
  ь: "m",
  б: ",",
  ю: ".",
  ё: "`",
};

/// A word as the keys that type it on a Russian keyboard: `Заголовок` and a
/// typed `pfu…` become one string, so the list filters on either layout.
function usForm(text: string): string {
  return Array.from(text.toLowerCase())
    .map((letter) => US_OF_RU[letter] ?? letter)
    .join("");
}

/// The `/query` typed right before the caret: where it starts, where it ends,
/// and what follows the slash. Read from the text itself, so a transaction the
/// plugin state has not caught up with cannot hide the list.
type SlashMatch = { from: number; to: number; query: string };

let slashRange: SlashMatch | null = null;

function slashMatch(): SlashMatch | null {
  const live = editor;
  if (!live || live.findParentNode("codeBlock")) return null;
  const selection = live.selection as {
    type?: string;
    anchor?: number;
    head?: number;
  } | null;
  const at = selection?.anchor;
  const head = selection?.head ?? at;
  // A cursor, not a selection: the list belongs where the user types.
  if (selection?.type !== "text" || typeof at !== "number" || at !== head)
    return null;
  // The document's text up to the caret, blocks apart: a block's own start is
  // not always a position the resolver gives back.
  const before = live.textBetween(0, at, "\n");
  // A block's own start or a space before the slash: the same place Tiptap
  // would offer its list, and the only place a slash is not just a character.
  const found = /(?:^|\s)\/([^\s/]*)$/.exec(before);
  if (!found) return null;
  const query = found[1] ?? "";
  return { from: at - (query.length + 1), to: at, query };
}

/// Puts the list by the caret: page coordinates, less the page's own corner.
/// A split page holds one editor per segment, and their own caret
/// coordinates are read against the page of the whole note, so the segment's
/// own corner is what places the list when the note is split.
function placeSlash(pos: number) {
  const live = editor;
  const anchor = menuAnchor;
  if (!live || !anchor) return;
  const seg = slashSeg !== null ? segRefs.get(slashSeg) : null;
  const segBox = seg ? seg.node.measure() : Promise.resolve(null);
  const page = live.pageCoordsAtPos(pos) as Point | null;
  if (!page && !seg) return;
  void Promise.all([anchor.measure(), segBox]).then(([box, piece]) => {
    if (!box) return;
    const x = piece
      ? piece.pagePosition.x - box.pagePosition.x
      : (page as Point).x - box.pagePosition.x;
    const y = piece
      ? piece.pagePosition.y - box.pagePosition.y + 30
      : (page as Point).y - box.pagePosition.y;
    // The caret sits at the bottom edge as the editor follows it: below it
    // there is no room for the list, so the list goes above.
    const below = y + 24;
    const above = y - SLASH_MENU_HEIGHT - 8;
    slashLeft.set(Math.max(0, x));
    slashTop.set(
      below + SLASH_MENU_HEIGHT <= box.bounds.size.height
        ? below
        : Math.max(0, above),
    );
  });
}

function syncSlash() {
  // A split page has an editor per segment, and the ones the list is not in
  // take transactions of their own: they neither move nor close the list.
  if (slashOpen() && slashSession && editor !== slashSession) return;
  const match = slashMatch();
  if (!match) {
    if (slashOpen()) closeSlash();
    return;
  }
  slashRange = match;
  // While the list is open its query comes from its own keys: the text holds
  // the slash and nothing else, and reading it again would empty the query.
  if (!slashOpen()) {
    slashQuery.set(usForm(match.query));
    slashIndex.set(0);
    slashSession = editor;
    slashSeg = segmentAt(match.from)?.id ?? null;
    slashOpen.set(true);
    bindSlashKeys();
    // Once, on opening: every later keystroke would measure the page again
    // for a list that has not moved.
    placeSlash(match.from);
  }
  const count = filtered(slashQuery()).length;
  if (slashIndex() > count - 1) slashIndex.set(0);
}

function filtered(query: string): SlashItem[] {
  if (!query) return SLASH_ITEMS;
  return SLASH_ITEMS.filter(
    (item) => usForm(item.label).includes(query) || item.keys.includes(query),
  );
}

/// The keys the list takes while it is open: the arrows move, Enter and Tab
/// pick, Escape closes.
function onSlashKey(key: string) {
  if (!slashOpen()) return;
  if (key === "Escape") {
    closeSlash(true);
    return;
  }
  if (key === "Enter" || key === "Tab") {
    pick();
    return;
  }
  const count = filtered(slashQuery()).length;
  if (count === 0) return;
  if (key === "ArrowDown") slashIndex.set((slashIndex() + 1) % count);
  if (key === "ArrowUp") slashIndex.set((slashIndex() + count - 1) % count);
}

/// Drops the typed `/query` and makes the block in one step, so undo takes both
/// back together.
function pick() {
  const item = filtered(slashQuery())[slashIndex()];
  const range = slashRange;
  closeSlash();
  if (!item || !editor || !range) return;
  editor.run(
    chain([deleteRange({ from: range.from, to: range.to }), item.make()]),
  );
  // The block may have split the page into segments, whose editors mount after
  // this run: the caret's keyboard is claimed once they are there.
  setTimeout(focusCaret, 0);
}

/// Closes the list and gives the keyboard back to the caret. `discard` drops
/// the `/query` as well: Escape cancels the typing, not just the list.
function closeSlash(discard = false) {
  const range = slashRange;
  const live = editor;
  slashRange = null;
  slashSeg = null;
  slashSession = null;
  const wasOpen = slashOpen();
  if (wasOpen) slashOpen.set(false);
  unbindSlashKeysNow();
  // Return the keyboard only when the list had taken it: otherwise every
  // unrelated revision steals focus and scrolls the page to that segment.
  if (wasOpen) focusCaret();
  if (discard && wasOpen && range && live) {
    live.run(deleteRange({ from: range.from, to: range.to }));
  }
}

/// The caret's keyboard, whichever editor holds it: the page's own, or the
/// segment whose session the caret is in.
function focusCaret() {
  if (split) {
    const seg = segments.find((item) => item.session === editor);
    if (seg) segRefs.get(seg.id)?.focus();
    // The caret's session may be retired by a reshape that has not mounted the
    // new editors yet: their own refs take the keyboard when they do.
    return;
  }
  editorRef?.focus();
}

/// Keys that type into the list's own query while the list has the keyboard.
/// A keymap names keys by the US layout's characters on every layout, so the
/// same physical key that types `з` on a Russian keyboard arrives as `p`; the
/// list reads both through `usForm`.
const SLASH_TYPE_KEYS = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
  "r",
  "s",
  "t",
  "u",
  "v",
  "w",
  "x",
  "y",
  "z",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "minus",
];

let unbindSlashKeys: (() => void) | null = null;
/// The view that holds the keyboard while the list is open: a view, not a text
/// field, so the keys reach the app's keymap instead of a caret.
let slashFocus: ViewRef | null = null;
/// The editor the list was opened from: the other editors of a split page
/// report revisions of their own, and those must not close the list.
let slashSession: RichEditorSession | null = null;
/// Set while the list itself takes the keyboard away: the editor hears a blur
/// of the app's own making, which must not close the list it just opened.
let slashHold = false;

/// The list takes the keyboard from the caret's editor. A focused text field
/// keeps the arrows and Enter for the caret, so the list hears them only after
/// the editor has let go; the caret comes back when the list closes.
function bindSlashKeys() {
  if (unbindSlashKeys) return;
  // Every editor of the page lets go, not just the caret's: a blur moves the
  // focus on to the next one, and the list's keys would land in its text.
  slashHold = true;
  editorRef?.blur();
  for (const ref of segRefs.values()) ref.blur();
  // The keys go to a view of the list's own: a caret would take them back.
  slashFocus?.focus();
  const bindings: Record<string, () => void> = {
    up: () => onSlashKey("ArrowUp"),
    down: () => onSlashKey("ArrowDown"),
    enter: () => onSlashKey("Enter"),
    tab: () => onSlashKey("Tab"),
    escape: () => onSlashKey("Escape"),
    backspace: () => {
      slashQuery.set(slashQuery().slice(0, -1));
      slashIndex.set(0);
    },
  };
  for (const key of SLASH_TYPE_KEYS) {
    bindings[key] = () => {
      slashQuery.set(slashQuery() + (key === "minus" ? "-" : key));
      slashIndex.set(0);
    };
  }
  unbindSlashKeys = keymap.bind(bindings);
}

function unbindSlashKeysNow() {
  if (unbindSlashKeys) {
    unbindSlashKeys();
    unbindSlashKeys = null;
  }
}

function currentRecentEntry() {
  const id = selectedId();
  if (!id) return null;
  const title = noteLabel(draftTitle() || text(selected()?.title ?? ""));
  return { kind: "note" as const, id, title };
}

function select(note: Note | null) {
  const id = note ? text(note.id) : null;
  // The host reports the new note twice, as the created note and as the list.
  // Opening the one already on screen tears the editor down and builds it again.
  if (id && id === selectedId() && editor) return;
  flushSave();
  applyPreview();
  const leaving = currentRecentEntry();
  if (leaving && leaving.id !== id) commitRecent(leaving);
  draftTitle.set(note ? text(note.title) : "");
  dirty.set(false);
  open(note);
  selectedId.set(id);
  if (note)
    stageRecent({
      kind: "note",
      id: text(note.id),
      title: noteLabel(note.title),
    });
}

/// The open note's name, for the window's title bar and the tab: one line,
/// however many the note's own title takes.
export const openNoteTitle = () =>
  selectedId() ? draftTitle().replace(/\s+/g, " ").trim() : "";
/// The open note's id, so the sidebar can highlight it.
export const openNoteId = () => selectedId();
/// Whether a note is open, so the title bar names it instead of the page.
export const hasOpenNote = () => selectedId() !== null;
export const closeOpenNote = () => closeNote();
/// A new note straight from the keyboard, the way the floating button does it.
/// On a note that is still blank this is nothing: a held or repeated press must
/// not leave a stack of empty notes behind, and the blank note already open is
/// the new note the press asked for.
export function createOpenNote() {
  if (openNoteIsBlank()) return;
  createNote();
}

/// Whether the note being read has nothing in it yet: no name and no words.
export function openNoteIsBlank(): boolean {
  if (selectedId() === null) return false;
  if (openNoteTitle() !== "") return false;
  return isBlankDoc(currentDoc());
}

function isBlankDoc(node: unknown): boolean {
  if (!node || typeof node !== "object") return true;
  const block = node as { text?: unknown; content?: unknown[] };
  if (typeof block.text === "string" && block.text.trim() !== "") return false;
  if (Array.isArray(block.content)) return block.content.every(isBlankDoc);
  return true;
}

/// Commits the open note to the top of the recent list when leaving its page.
export function leaveOpenNote() {
  flushSave();
  applyPreview();
  const current = currentRecentEntry();
  if (current) commitRecent(current);
}

/// Opens a note from elsewhere in the app, the sidebar's recent list first.
export function openNoteById(id: string) {
  const note = notes().find((item) => text(item.id) === id);
  if (note) select(note);
}

function selected(): Note | null {
  const id = selectedId();
  if (!id) return null;
  return notes().find((note) => text(note.id) === id) ?? null;
}

/// Whether a note is on the page, as a value of its own. The library is a new
/// array after every save the Engine answers, and a page that asked the library
/// itself was built again each time: a fresh editor, and the caret gone from
/// under the person's hands.
const noteShown = computed(() => selected() !== null);

function editTitle(value: string) {
  draftTitle.set(value);
  scheduleSave();
}

function scheduleSave() {
  dirty.set(true);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

/// A saved note's library copy, applied when the page is left.
let pendingPreview: { id: string; title: string; text: string } | null = null;

/// The document and title as they were last written: a revision fires on a
/// caret move too, and saving then would refresh the whole library.
let savedBody = "";
let savedTitle = "";

/// The save the editor is waiting on. `dirty` stays true until the bridge
/// confirms the write: a failed save must not look saved, and the retry has to
/// send the same text again.
let pendingSave: {
  id: string;
  body: string;
  title: string;
  text: string;
} | null = null;

function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!dirty() || pendingSave) return;
  const note = selected();
  if (!note || (!editor && !split)) return;
  const title = noteLabel(draftTitle());
  const doc = currentDoc();
  const body = currentText();
  const serialized = JSON.stringify(doc);
  if (serialized === savedBody && title === savedTitle) {
    dirty.set(false);
    return;
  }
  pendingSave = { id: text(note.id), body: serialized, title, text: body };
  commands.save(text(note.id), title, doc);
}

/// The bridge stored the note: only now is the text what the library holds.
export function confirmNoteSave(id: string) {
  const pending = pendingSave;
  if (!pending || pending.id !== id) return;
  pendingSave = null;
  savedBody = pending.body;
  savedTitle = pending.title;
  // The library's copy waits: writing it here re-renders the page under the
  // editor, and the editor loses the caret (the slash menu never opens after a
  // save). It lands when the page is left.
  pendingPreview = { id: pending.id, title: pending.title, text: pending.text };
  const note = selected();
  const unchanged =
    note !== null &&
    JSON.stringify(currentDoc()) === savedBody &&
    noteLabel(draftTitle()) === savedTitle;
  if (unchanged) dirty.set(false);
  // Typed again while the save was on its way: that text is newer than the one
  // the Engine stored, so it goes out as the next save.
  else scheduleSave();
}

/// The save did not reach the Engine: the text stays marked unsaved, and the
/// banner's retry sends it again.
export function failNoteSave(id: string | null) {
  if (!pendingSave || (id && pendingSave.id !== id)) return;
  pendingSave = null;
  dirty.set(true);
}

/// Sends the failed save again; the retry on the notes banner calls this.
export function retryNoteSave() {
  flushSave();
}

function applyPreview() {
  if (!pendingPreview) return;
  const { id, title, text: body } = pendingPreview;
  pendingPreview = null;
  notes.set(
    notes().map((item) =>
      text(item.id) === id ? { ...item, title, text: body } : item,
    ),
  );
}

function createNote() {
  flushSave();
  applyPreview();
  openingNew = true;
  commands.create("", null);
}

/// Back to the library: the page is one screen, so leaving it is a step back.
function closeNote() {
  leaveOpenNote();
  selectedId.set(null);
  draftTitle.set("");
  open(null);
}

/// The name typed in the note's bar goes into the big name's own editor, which
/// is the one place the note's title is read and saved from.
function renameOpenNote(title: string) {
  titleSession?.setContent({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: title ? [{ type: "text", text: title }] : [],
      },
    ],
  });
}

/// What the note's bar says about the last export, for a few seconds.
const exportStatus = signal<string | null>(null);
let exportStatusTimer: ReturnType<typeof setTimeout> | null = null;

/// The open note is read from its editor, which is ahead of the library until
/// the save comes back; any other one is as the library has it.
function noteForExport(note: Note) {
  const open = selectedId() === text(note.id);
  return {
    title: noteLabel(open ? openNoteTitle() : note.title),
    doc: open ? currentDoc() : documentOf(note.doc),
  };
}

function exportNotePdf(note: Note) {
  const { title, doc } = noteForExport(note);
  commands.exportPdf?.(title, doc);
}

/// The file is the note's text alone: its name is the file's own.
function exportNoteMarkdown(note: Note) {
  const { title, doc } = noteForExport(note);
  let body: string;
  try {
    body = markdownOf(doc);
  } catch (error) {
    confirmNoteExport({ error: String(error) });
    return;
  }
  commands.exportMarkdown?.(title, `${body.trim()}\n`);
}

/// What can be done with a note wherever it is named: under the three dots, in
/// the sidebar and in the library. `onDeleted` is for a place that holds more
/// than the note itself, as its tab.
export function noteMenu(id: string, onDeleted?: () => void): NativeMenuItem[] {
  const note = notes().find((item) => text(item.id) === id);
  if (!note) return [];
  return [
    {
      label: "Экспорт в PDF",
      icon: "pdf",
      onSelect: () => exportNotePdf(note),
    },
    {
      label: "Экспорт в Markdown",
      icon: "code",
      onSelect: () => exportNoteMarkdown(note),
    },
    null,
    {
      label: "Удалить заметку",
      icon: "trash",
      destructive: true,
      onSelect: () => {
        deleteNote(note);
        onDeleted?.();
      },
    },
  ];
}

/// The host wrote the file, or says why it could not.
export function confirmNoteExport(event: { error?: string | null }) {
  exportStatus.set(event.error ? "Не удалось сохранить файл" : "Файл сохранён");
  if (exportStatusTimer) clearTimeout(exportStatusTimer);
  exportStatusTimer = setTimeout(() => exportStatus.set(null), 4000);
}

/// Puts the caret in the open note's own name, where a document is renamed:
/// the tab's "Переименовать" goes here. The page mounts in the frame the tab
/// brings it in, so the name may not be there yet and this is asked again.
export function requestNoteTitleFocus() {
  const tryFocus = (tries: number) => {
    const session = titleSession;
    if (session) {
      try {
        session.focus();
        // The whole name is selected, as a rename starts: typing replaces it.
        session.run(selectAll());
      } catch {
        /* the editor went away between the two lines */
      }
      return;
    }
    if (tries > 0) setTimeout(() => tryFocus(tries - 1), 16);
  };
  tryFocus(8);
}

/// Deletes one note by id: a card's menu deletes a note that is not open, so
/// the editor's own state is touched only when the note leaving is the open one.
function deleteNote(note: Note) {
  const id = text(note.id);
  if (selectedId() === id) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    dirty.set(false);
    closeNote();
  }
  notes.set(notes().filter((item) => text(item.id) !== id));
  forgetRecent("note", id);
  commands.remove(id);
}

/// The notes screen has two faces: the library of cards, and the note itself.
/// Picking a card opens the note across the content's whole width.
export function NotesPage(props: {
  colors: ThemeColors;
  dark: boolean;
  titlebarInset: number;
  onBack?: () => void;
  benchmarkNotes?: Note[] | null;
  /// The Engine's own Russian text while notes cannot be read or written.
  error?: () => string | null;
  onRetry?: () => void;
  /// A press on the open note's bar where that bar is the window's own band.
  onDrag?: (clicks: number) => void;
}) {
  if (!asked) {
    // The page owns the read: the host answers with the current notes.
    asked = true;
    loading.set(true);
    commands.reload();
  }
  const engineError = () => props.error?.() ?? null;
  const retry = () => {
    // The failed save goes first: the retry reloads the library, and the reload
    // must not swallow the text that never reached the Engine.
    retryNoteSave();
    props.onRetry?.();
  };
  return (
    <View
      class="min-h-0 flex-1 flex-col"
      style={{ paddingTop: props.titlebarInset }}
    >
      {props.error && (
        <EngineBanner
          message={engineError}
          onRetry={retry}
          colors={props.colors}
          retryLabel="Повторить сохранение заметки"
        />
      )}
      {noteShown() ? (
        <Each
          of={[{ id: selectedId() ?? "" }]}
          key={((row: { id: string }) => row.id) as any}
        >
          {(row) => (
            <NoteView
              colors={props.colors}
              dark={props.dark}
              onDrag={props.onDrag}
            />
          )}
        </Each>
      ) : (
        <LibraryView
          colors={props.colors}
          dark={props.dark}
          onBack={props.onBack}
          benchmarkNotes={props.benchmarkNotes}
          engineError={props.error}
        />
      )}
    </View>
  );
}

/// The library's tools: search, sort and filter, small buttons at the right
/// end of the breadcrumb row. The pipeline they feed is one function: the
/// notes the page shows are the host's notes after the query, the filter and
/// the sort have had their say.
type LibrarySort = "updated-desc" | "updated-asc" | "title-asc" | "title-desc";
type LibraryFilter = "all" | "recent" | "empty";

const libraryQuery = signal("");
const librarySearchOpen = signal(false);
const librarySort = signal<LibrarySort>("updated-desc");
const libraryFilter = signal<LibraryFilter>("all");

/// «Недавние» means a week: a note touched on any day of the last one still
/// shows, and the filter still says something.
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

function libraryItems(source: readonly Note[]): Note[] {
  let out = source.slice();
  const filter = libraryFilter();
  if (filter === "recent") {
    const cutoff = Date.now() - RECENT_MS;
    out = out.filter((note) => Date.parse(note.updatedAt) >= cutoff);
  } else if (filter === "empty") {
    out = out.filter((note) => listLine(note) === "Пустая заметка");
  }
  const query = libraryQuery().trim().toLowerCase();
  if (query) {
    out = out.filter(
      (note) =>
        noteLabel(note.title).toLowerCase().includes(query) ||
        note.text.toLowerCase().includes(query),
    );
  }
  const sort = librarySort();
  if (sort === "updated-asc") {
    out.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  } else if (sort === "updated-desc") {
    out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } else if (sort === "title-asc") {
    out.sort((a, b) =>
      noteLabel(a.title).localeCompare(noteLabel(b.title), "ru"),
    );
  } else {
    out.sort((a, b) =>
      noteLabel(b.title).localeCompare(noteLabel(a.title), "ru"),
    );
  }
  return out;
}

function openSortMenu(event: { pagePosition: Point }) {
  const choose = (sort: LibrarySort) => () => librarySort.set(sort);
  const items: NativeMenuItem[] = [
    {
      label: "Сначала изменённые",
      checked: librarySort() === "updated-desc",
      onSelect: choose("updated-desc"),
    },
    {
      label: "Сначала старые",
      checked: librarySort() === "updated-asc",
      onSelect: choose("updated-asc"),
    },
    null,
    {
      label: "По названию А–Я",
      checked: librarySort() === "title-asc",
      onSelect: choose("title-asc"),
    },
    {
      label: "По названию Я–А",
      checked: librarySort() === "title-desc",
      onSelect: choose("title-desc"),
    },
  ];
  popupNativeMenu(items, event.pagePosition);
}

function openFilterMenu(event: { pagePosition: Point }) {
  const choose = (filter: LibraryFilter) => () => libraryFilter.set(filter);
  const items: NativeMenuItem[] = [
    {
      label: "Все заметки",
      checked: libraryFilter() === "all",
      onSelect: choose("all"),
    },
    {
      label: "Недавние (7 дней)",
      checked: libraryFilter() === "recent",
      onSelect: choose("recent"),
    },
    {
      label: "Пустые",
      checked: libraryFilter() === "empty",
      onSelect: choose("empty"),
    },
  ];
  popupNativeMenu(items, event.pagePosition);
}

/// One small button of the row: the glyph alone, in the accent while its tool
/// is doing something. `active` is a closure, not a boolean — a plain prop
/// would not repaint when the signal behind it changes.
function LibraryToolButton(props: {
  icon: GlyphName;
  label: string;
  active: () => boolean;
  onPress: (event: { pagePosition: Point }) => void;
  colors: ThemeColors;
  dark: boolean;
}) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      class="items-center justify-center"
      hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
      style={{ width: 28, height: 28, borderRadius: 6, cursor: "pointer" }}
    >
      <Glyph
        name={props.icon}
        size={14}
        color={props.active() ? props.colors.accent : props.colors.muted}
      />
    </View>
  );
}

/// A library filtered to nothing is not an empty library: the notes are
/// there, the tools hid them, and the way back is one press.
function EmptySearch(props: { colors: ThemeColors; dark: boolean }) {
  const colors = props.colors;
  return (
    <View class="items-center" style={{ paddingTop: 96, gap: 10 }}>
      <Text class="text-[16px]" style={{ color: colors.foreground }}>
        Ничего не найдено
      </Text>
      <Text class="text-[14px]" style={{ color: colors.muted }}>
        Измените запрос или сбросьте фильтры.
      </Text>
      <View
        onPress={() => {
          libraryQuery.set("");
          libraryFilter.set("all");
          librarySearchOpen.set(false);
        }}
        role="button"
        accessibilityLabel="Сбросить фильтры"
        class="mt-1 rounded-md px-3 py-1.5"
        hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
        style={{ cursor: "pointer" }}
      >
        <Text class="text-[14px] font-medium" style={{ color: colors.accent }}>
          Сбросить
        </Text>
      </View>
    </View>
  );
}

/// The library: every note as a row of a table, its name and its dates. The
/// rows come one after another.
function LibraryView(props: {
  colors: ThemeColors;
  dark: boolean;
  onBack?: () => void;
  benchmarkNotes?: Note[] | null;
  engineError?: () => string | null;
}) {
  const colors = props.colors;
  const items = () => props.benchmarkNotes ?? libraryItems(notes());
  return (
    <View
      class="relative min-h-0 flex-1 flex-col"
      // Clear of the bar's band. The sheet runs to the window's top under a
      // bar that keeps its own controls and its drag area floating over the
      // sheet, so a row inside the band never answers a press: the page's
      // own rows start below the band, where the press reaches them.
      style={{ paddingTop: Math.max(0, TITLEBAR_HEIGHT - pageTopInset()) }}
    >
      {/* A phone keeps the way back, and nothing else. */}
      {compact() && props.onBack ? (
        <View
          class="flex-row items-center"
          style={{ height: 44, paddingLeft: 12, gap: 10 }}
        >
          <View
            onPress={props.onBack}
            role="button"
            accessibilityLabel="Назад"
            class="items-center justify-center"
            style={{ width: 24, height: 28, cursor: "pointer" }}
          >
            <Text class="text-[20px]" style={{ color: colors.accent }}>
              ‹
            </Text>
          </View>
        </View>
      ) : null}
      {/* The page names itself here, in the content and not in the bar: one
        centered label, no icon, a step above the text it heads. Only the
        library carries it — an open note is a note, not the page, so no
        other screen ever shows it. The table sits below it. */}
      <View class="items-center" style={{ paddingTop: 10, paddingBottom: 6 }}>
        <Text
          style={{ color: colors.foreground, fontSize: 20, fontWeight: 600 }}
        >
          Заметки
        </Text>
      </View>
      {/* The library's tools at the row's right end, the way AnyType sets
        them beside its New button: search, sort, filter. */}
      <View
        class="flex-row items-center"
        style={{
          height: 36,
          paddingLeft: 16,
          paddingRight: 16,
          gap: 4,
          justifyContent: "flex-end",
        }}
      >
        <LibraryToolButton
          icon="search"
          label="Поиск"
          active={() => librarySearchOpen()}
          onPress={() => librarySearchOpen.set(!librarySearchOpen())}
          colors={colors}
          dark={props.dark}
        />
        <LibraryToolButton
          icon="sort"
          label="Сортировка"
          active={() => librarySort() !== "updated-desc"}
          onPress={openSortMenu}
          colors={colors}
          dark={props.dark}
        />
        <LibraryToolButton
          icon="filter"
          label="Фильтр"
          active={() => libraryFilter() !== "all"}
          onPress={openFilterMenu}
          colors={colors}
          dark={props.dark}
        />
      </View>
      {/* The search field appears under the tools row while the search
        button is on: the query filters the rows as it is typed. */}
      {librarySearchOpen() ? (
        <View
          class="flex-row items-center"
          style={{
            marginLeft: 16,
            marginRight: 16,
            marginBottom: 8,
            height: 34,
            gap: 8,
            paddingHorizontal: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <Glyph name="search" size={14} color={colors.muted} />
          <Input
            autoFocus
            value={libraryQuery()}
            accessibilityLabel="Поиск по заметкам"
            placeholder="Название или текст"
            onChange={(event) => libraryQuery.set(event.value)}
            style={{
              flex: 1,
              height: 24,
              backgroundColor: "transparent",
              borderWidth: 0,
              color: colors.foreground,
              placeholderColor: colors.muted,
            }}
          />
          {libraryQuery() ? (
            <View
              onPress={() => libraryQuery.set("")}
              role="button"
              accessibilityLabel="Очистить поиск"
              class="h-6 w-6 items-center justify-center rounded-md"
              hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
            >
              <Glyph name="close" size={12} color={colors.muted} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View
        class="min-h-0 flex-1"
        style={{ pointerEvents: props.benchmarkNotes ? "none" : "auto" }}
        onLayout={(event) => {
          const w = event.bounds.size.width;
          const next = w > 0 ? w < COMPACT_LIBRARY : null;
          if (compactGrid() !== next) compactGrid.set(next);
        }}
      >
        {loading() && !props.benchmarkNotes ? (
          skeletonLibrary(colors, props.dark)
        ) : items().length === 0 ? (
          // An unreadable library is not an empty one: the banner above says
          // what happened, and a "create your first note" card would lie. A
          // library the tools filtered to nothing offers the way back instead.
          props.engineError?.() ? null : libraryQuery() ||
            libraryFilter() !== "all" ? (
            <EmptySearch colors={colors} dark={props.dark} />
          ) : (
            <EmptyLibrary colors={colors} />
          )
        ) : compact() ? (
          libraryList(
            items(),
            colors,
            props.dark,
            Boolean(props.benchmarkNotes),
          )
        ) : (
          libraryTable(
            items(),
            colors,
            props.dark,
            Boolean(props.benchmarkNotes),
          )
        )}
      </View>
      {/* Out of the header and over the page: the one thing the library always
        offers stays within reach of the thumb and of the last row. Filled with
        the accent rather than glassy: a floating button that lets the rows
        show through reads as disabled. */}
      <View
        onPress={() => {
          if (!props.benchmarkNotes) createNote();
        }}
        role="button"
        accessibilityLabel="Новая заметка"
        class="absolute flex-row items-center justify-center"
        hoverStyle={{ backgroundColor: filledHover(colors.accent) }}
        activeStyle={{ backgroundColor: filledPressed(colors.accent) }}
        style={{
          left: "50%",
          marginLeft: -92,
          bottom: 24,
          width: 184,
          height: 40,
          gap: 8,
          borderRadius: 20,
          backgroundColor: colors.accent,
          cursor: "pointer",
          boxShadow: cardShadow(props.dark),
        }}
      >
        <Glyph name="plus" size={15} color={accentMark(colors.accent)} />
        <Text
          class="text-[15px] font-medium"
          style={{ color: accentMark(colors.accent) }}
        >
          Новая заметка
        </Text>
      </View>
    </View>
  );
}

/// The library as a table, the way Notion shows a database: a header of column
/// names that stays put, then one row per note. The name column takes the
/// room that is left; the dates are properties of a fixed width.
const TABLE_DATE_W = 118;
const TABLE_ROW_H = 40;
const TABLE_GAP = 10;
const TABLE_PAD_X = LIBRARY_LIST_PAD + 4;

/// The row's own menu: what a note offers anywhere, and its name, without
/// opening it first.
function openNoteMenu(
  note: Note,
  event: { pagePosition: { x: number; y: number } },
) {
  popupNativeMenu(
    [
      {
        label: "Переименовать",
        icon: "edit",
        onSelect: () => {
          select(note);
          requestNoteTitleFocus();
        },
      },
      ...noteMenu(text(note.id)),
    ],
    event.pagePosition,
  );
}

/// The cards in rows, as many to a row as their smallest width allows. The rows
/// go through a virtualized list: a library of ten thousand notes makes the
/// cards that are in view and no others.
let benchmarkList: { ref: ListRef; count: number } | null = null;

export function jumpBenchmarkLibrary(fraction: number) {
  if (!benchmarkList) return false;
  const { ref, count } = benchmarkList;
  ref.scrollToIndex({
    index: Math.floor((count - 1) * fraction),
    animated: false,
  });
  return true;
}

/// The table's rows go through a virtualized list, as the cards did: a library
/// of ten thousand notes draws the rows that are in view and no others.
function libraryTable(
  items: readonly Note[],
  colors: ThemeColors,
  dark: boolean,
  benchmark = false,
) {
  const wash = surfaceWash(dark, 0.07);
  /// No icons anywhere in the table: the header's labels and the rows' texts
  /// start on one clean left line, and each date sits under its column's name.
  const headerCell = (label: string, width?: number) => (
    <Text
      class={width ? "shrink-0 truncate" : "min-w-0 flex-1 truncate"}
      style={{
        width,
        color: colors.muted,
        fontSize: contentSize(),
        fontWeight: 500,
      }}
    >
      {label}
    </Text>
  );
  const dateCell = (value: string | undefined) => (
    <Text
      class="shrink-0"
      style={{
        width: TABLE_DATE_W,
        color: colors.muted,
        fontSize: secondarySize(),
      }}
    >
      {stamp(value)}
    </Text>
  );
  return (
    <View class="min-h-0 flex-1 flex-col">
      {/* The header does not scroll: the columns keep their names while the
        rows move under them. */}
      <View
        class="flex-row items-center"
        style={{
          height: 32,
          gap: TABLE_GAP,
          paddingLeft: TABLE_PAD_X,
          paddingRight: LIBRARY_LIST_PAD,
          borderBottomWidth: 1,
          borderColor: colors.border,
        }}
      >
        {headerCell("Название")}
        {headerCell("Изменена", TABLE_DATE_W)}
        {headerCell("Создана", TABLE_DATE_W)}
      </View>
      <List
        ref={
          benchmark
            ? (ref) => {
                benchmarkList = ref ? { ref, count: items.length } : null;
              }
            : undefined
        }
        each={items}
        keyExtractor={(note: Note) => "note:" + text(note.id)}
        estimatedItemSize={TABLE_ROW_H}
        testID="notes-table"
        class="min-h-0 flex-1"
        contentStyle={{ paddingBottom: LIBRARY_BOTTOM }}
      >
        {(note: () => Note) => {
          const item = note();
          const title = noteLabel(item.title);
          return (
            <View
              onPress={() => select(item)}
              onContextMenu={(event: {
                pagePosition: { x: number; y: number };
              }) => openNoteMenu(item, event)}
              role="button"
              accessibilityLabel={title}
              hoverStyle={{ backgroundColor: wash }}
              class="flex-row items-center"
              style={{
                height: TABLE_ROW_H,
                gap: TABLE_GAP,
                paddingLeft: TABLE_PAD_X,
                paddingRight: LIBRARY_LIST_PAD,
                borderBottomWidth: 1,
                borderColor: colors.border,
                cursor: "pointer",
              }}
            >
              <Text
                class="min-w-0 flex-1 truncate"
                style={{
                  color: colors.foreground,
                  fontWeight: 500,
                  fontSize: contentSize(),
                }}
              >
                {title}
              </Text>
              {dateCell(item.updatedAt)}
              {dateCell(item.createdAt)}
            </View>
          );
        }}
      </List>
    </View>
  );
}

/// While the host answers with the notes, the library shows the shape of the
/// page it is about to draw: the header and the rows without text, pulsing
/// quietly.
function skeletonLibrary(colors: ThemeColors, dark: boolean) {
  const fill = surfaceWash(dark, 0.06);
  const line = (width: number) => (
    <View
      style={{ width, height: 5, borderRadius: 3, backgroundColor: fill }}
    />
  );
  const widths = [0.5, 0.72, 0.64, 0.8, 0.58, 0.7, 0.66, 0.74];
  return (
    <View class="min-h-0 flex-1 flex-col">
      <View
        class="justify-center"
        style={{
          height: 32,
          paddingLeft: TABLE_PAD_X,
          borderBottomWidth: 1,
          borderColor: colors.border,
        }}
      >
        {line(72)}
      </View>
      {widths.map((fraction, index) => (
        <View
          key={index}
          class="justify-center"
          style={{
            height: TABLE_ROW_H,
            paddingLeft: TABLE_PAD_X,
            borderBottomWidth: 1,
            borderColor: colors.border,
          }}
        >
          {line(Math.round(300 * fraction))}
        </View>
      ))}
    </View>
  );
}

/// The library on a phone: one row per note, its title and the first line of
/// the text. Rows go through the same virtualized list as the table.
function libraryList(
  items: readonly Note[],
  colors: ThemeColors,
  dark: boolean,
  benchmark = false,
) {
  const wash = surfaceWash(dark, 0.07);
  return (
    <List
      ref={
        benchmark
          ? (ref) => {
              benchmarkList = ref ? { ref, count: items.length } : null;
            }
          : undefined
      }
      each={items}
      keyExtractor={(note: Note) => "note:" + text(note.id)}
      estimatedItemSize={78}
      class="min-h-0 flex-1"
      contentStyle={{
        paddingLeft: LIBRARY_LIST_PAD,
        paddingRight: LIBRARY_LIST_PAD,
        paddingTop: LIBRARY_LIST_PAD,
        paddingBottom: LIBRARY_BOTTOM,
      }}
    >
      {(note: () => Note) => {
        const item = note();
        const title = noteLabel(item.title);
        return (
          <View
            onPress={() => select(item)}
            role="button"
            accessibilityLabel={title}
            hoverStyle={{ backgroundColor: wash }}
            style={{
              paddingLeft: 12,
              paddingRight: 12,
              paddingTop: 12,
              paddingBottom: 12,
              gap: 3,
              borderRadius: 14,
              cursor: "pointer",
            }}
          >
            <Text
              class="text-[16px] font-semibold"
              style={{ color: colors.foreground }}
            >
              {title}
            </Text>
            <Text class="text-[15px]" style={{ color: colors.muted }}>
              {listLine(item)}
            </Text>
            <Text class="text-[13px]" style={{ color: colors.muted }}>
              {stamp(item.updatedAt)}
            </Text>
          </View>
        );
      }}
    </List>
  );
}

/// The first line of a note's text, as the phone's list shows it.
function listLine(note: Note): string {
  const blocks = previewOf(note.doc);
  const readable = blocks.filter(
    (block) =>
      block.text.trim() &&
      (block.kind === "text" ||
        block.kind === "item" ||
        block.kind === "quote"),
  );
  const line = text(
    (readable[0] ?? blocks.find((block) => block.text.trim()))?.text,
  ).trim();
  if (!line) return "Пустая заметка";
  return line.length > 80 ? `${line.slice(0, 78)}…` : line;
}

function EmptyLibrary(props: { colors: ThemeColors }) {
  const colors = props.colors;
  return (
    <View class="items-center" style={{ paddingTop: 96, gap: 10 }}>
      <Text class="text-[16px]" style={{ color: colors.foreground }}>
        Заметок пока нет
      </Text>
      <Text class="text-[14px]" style={{ color: colors.muted }}>
        Первая заметка — как чистый лист.
      </Text>
      <View
        onPress={createNote}
        role="button"
        accessibilityLabel="Создать заметку"
        class="flex-row items-center"
        hoverStyle={{ backgroundColor: surfaceWash(false, 0.07) }}
        style={{
          marginTop: 6,
          height: 30,
          paddingLeft: 12,
          paddingRight: 14,
          gap: 6,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          cursor: "pointer",
        }}
      >
        <Glyph name="plus" size={13} color={colors.foreground} />
        <Text class="text-[15px]" style={{ color: colors.foreground }}>
          Создать заметку
        </Text>
      </View>
    </View>
  );
}

/// The note itself, across the content's width: a back chip, the title, then
/// one column of text with the rails of its headings on the right.
function codeFields(
  id: number,
  rev?: number,
): { language: string; text: string } {
  void rev;
  const seg = segments.find((item) => item.id === id);
  const content =
    (
      seg?.session.getJSON() as
        | {
            content?: {
              type?: string;
              attrs?: { language?: string | null };
              content?: { text?: string }[];
            }[];
          }
        | undefined
    )?.content ?? [];
  const block =
    content.find((node) => node?.type === "codeBlock") ?? content[0];
  const named =
    typeof block?.attrs?.language === "string" ? block.attrs.language : "";
  const text = (block?.content ?? [])
    .map((child) => child?.text ?? "")
    .join("");
  return { language: shownLanguage(named), text };
}

function setCodeLanguage(id: number, language: string) {
  const seg = segments.find((item) => item.id === id && item.kind === "code");
  if (!seg) return;
  const content =
    (seg.session.getJSON() as { content?: { type?: string }[] }).content ?? [];
  let pos = 0;
  for (const node of content) {
    if (node?.type === "codeBlock") break;
    pos += blockSize(node);
  }
  seg.session.run(setNodeAttribute(pos, "language", language));
  paintCode();
}

function codeLanguageMenu(id: number, at: Point) {
  popupNativeMenu(
    codeLanguages.map(([value, label]) => ({
      label,
      onSelect: () => setCodeLanguage(id, value),
    })),
    at,
  );
}

function attachRef(id: number, ref: RichEditorRef | null) {
  if (!ref) {
    segRefs.delete(id);
    return;
  }
  segRefs.set(id, ref);
  if (wantFocus !== id) return;
  wantFocus = null;
  const caret = wantCaret;
  wantCaret = null;
  try {
    ref.focus();
    // A piece the page rebuilt puts the caret back where the person had it.
    if (typeof caret === "number") ref.setSelection(caret, caret);
    // Otherwise only an empty block is put at its start. A block that already
    // has text keeps the caret the session opened with.
    else if (!codeFields(id).text) ref.setSelection(1, 1);
  } catch {
    // The session already has a caret. Typing still lands in the block.
  }
}

const TEXT_BLOCKS = new Set([
  "paragraph",
  "heading",
  "listItem",
  "bulletList",
  "orderedList",
  "blockquote",
  "codeBlock",
  "table",
  "tableRow",
  "taskList",
  "taskItem",
]);

function plainOf(node: unknown): string {
  const block = node as {
    type?: string;
    text?: string;
    content?: unknown[];
  } | null;
  if (!block) return "";
  if (typeof block.text === "string") return block.text;
  if (!Array.isArray(block.content)) return "";
  const blocky = block.content.some((child) =>
    TEXT_BLOCKS.has(String((child as { type?: string })?.type ?? "")),
  );
  return block.content
    .map(plainOf)
    .filter((part) => part.length > 0)
    .join(blocky ? "\n" : "");
}

function wrappedLines(text: string, width: number, font: number): number {
  const per = Math.max(8, Math.floor(Math.max(40, width) / (font * 0.62)));
  let lines = 0;
  for (const line of (text || " ").split("\n"))
    lines += Math.max(1, Math.ceil(line.length / per));
  return lines;
}

function pieceWidth(room: number): number {
  const pad =
    room > 0
      ? room < COMPACT_LIBRARY
        ? 16
        : Math.max((room - PAGE_MAX) / 2, PAGE_PAD / 2)
      : PAGE_PAD;
  return Math.max(220, (room > 0 ? room : 720) - pad * 2);
}

function updateSegHeight(id: number, height: number) {
  const rounded = Math.max(24, Math.ceil(height));
  if (segHeights.get(id) === rounded) return;
  segHeights.set(id, rounded);
  segHeightRev.update((n) => n + 1);
}

function measuredSegHeight(id: number, fallbackHeight: number) {
  void segHeightRev();
  return segHeights.get(id) ?? fallbackHeight;
}

/// Initial height estimate for a prose piece before RichEditor reports its
/// exact laid-out height via `onContentSizeChange`.
function proseBoxHeight(id: number, room: number, rev?: number): number {
  void rev;
  const seg = segments.find((item) => item.id === id);
  if (!seg) return 32;
  const width = pieceWidth(room);
  const content =
    (
      seg.session.getJSON() as {
        content?: {
          type?: string;
          attrs?: { level?: number };
          content?: unknown[];
        }[];
      }
    ).content ?? [];
  let height = 0;
  for (const node of content) {
    const type = node?.type;
    const level = node?.attrs?.level ?? 1;
    if (type === "heading") {
      const line =
        level === 1
          ? 36
          : level === 2
            ? 30
            : level === 3
              ? 26
              : level === 4
                ? 24
                : level === 5
                  ? 22
                  : 20;
      const above =
        level === 1
          ? 32
          : level === 2
            ? 26
            : level === 3
              ? 20
              : level === 4
                ? 16
                : level === 5
                  ? 14
                  : 12;
      const below = level === 1 ? 8 : level === 2 ? 6 : level <= 4 ? 4 : 2;
      height +=
        above +
        wrappedLines(plainOf(node), width, line > 26 ? 26 : 18) * line +
        below;
    } else if (type === "horizontalRule") height += 38;
    else if (type === "table")
      height += 40 * Math.max(1, (node.content ?? []).length) + 12;
    else if (
      type === "bulletList" ||
      type === "orderedList" ||
      type === "blockquote"
    )
      height += 10 + wrappedLines(plainOf(node), width - 32, 16) * 24;
    else height += 8 + wrappedLines(plainOf(node), width, 16) * 24;
  }
  return Math.max(28, Math.ceil(height));
}

/// How far a code card runs past the text column on each side. The card is a
/// ground of its own, and a ground wants the room the words do not; the code
/// and the language label sit that far inside it and so keep the column's own
/// left edge. On a narrow page the card gives way before it reaches the page's
/// edge.
const CODE_BLEED = 20;
const CODE_EDGE = 8;

export function codeBleedFor(pad: number): number {
  return Math.max(0, Math.min(CODE_BLEED, pad - CODE_EDGE));
}

function codeBleed(): number {
  return codeBleedFor(pagePad());
}

/// Initial height estimate for a code card: the code runs the column's width
/// whatever the bleed is, so a line wraps where the prose beside it would.
function codeBoxHeight(text: string, room: number): number {
  const per = Math.max(
    8,
    Math.floor(Math.max(80, pieceWidth(room)) / (codeSize() * 0.6)),
  );
  const lines = (text.length ? text : " ")
    .split("\n")
    .reduce(
      (count, line) => count + Math.max(1, Math.ceil(line.length / per)),
      0,
    );
  return 12 + 14 + lines * Math.round(codeSize() * 1.57);
}

/// A code block as shadcn draws it: a header row, then the code. The row is
/// flex, so the language stays on the left and copy on the right without a
/// measured overlay.
function CodeCard(props: {
  id: number;
  colors: ThemeColors;
  dark: boolean;
  wash: string;
}) {
  const seg = segments.find((item) => item.id === props.id);
  if (!seg) return <View />;
  const bleed = codeBleed();
  return (
    <View
      testID="note-code-card"
      style={{
        marginTop: 4,
        marginBottom: 8,
        // Wider than the column: the card's ground carries the code, and the
        // code stays where the text is.
        marginLeft: -bleed,
        marginRight: -bleed,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: props.colors.border,
        backgroundColor: surfaceWash(props.dark, 0.06),
        overflow: "hidden",
      }}
    >
      <View
        class="flex-row items-center justify-between"
        style={{
          height: 36,
          // The language chip's own 8 px of padding carries the rest: the
          // label reads on the column's left edge, the way the code does.
          paddingLeft: Math.max(0, bleed - 8),
          paddingRight: bleed + 4,
          borderBottomWidth: 1,
          borderColor: props.colors.border,
        }}
      >
        <View
          onPress={(event) => codeLanguageMenu(props.id, event.pagePosition)}
          role="button"
          accessibilityLabel={languageLabel(
            codeFields(props.id, bodyRev()).language,
          )}
          hoverStyle={{ backgroundColor: props.wash }}
          style={{
            height: 26,
            paddingLeft: 8,
            paddingRight: 8,
            borderRadius: 6,
            cursor: "pointer",
            justifyContent: "center",
          }}
        >
          <Text
            class="text-[14px] font-medium"
            style={{ color: props.colors.muted }}
          >
            {languageLabel(codeFields(props.id, bodyRev()).language)}
          </Text>
        </View>
        <View
          onPress={() => copyBlock(codeFields(props.id).text, props.id)}
          role="button"
          accessibilityLabel="Скопировать"
          class="items-center justify-center"
          hoverStyle={{ backgroundColor: props.wash }}
          style={{ width: 28, height: 28, borderRadius: 6, cursor: "pointer" }}
        >
          {copiedId() === props.id ? (
            <Glyph name="check" size={14} color={props.colors.foreground} />
          ) : (
            <Glyph name="copy" size={14} color={props.colors.muted} />
          )}
        </View>
      </View>
      <RichEditor
        editor={seg.session}
        ref={(ref) => attachRef(props.id, ref)}
        accessibilityLabel="Код"
        onContentSizeChange={({ contentSize }) =>
          updateSegHeight(props.id, Math.max(40, contentSize.height))
        }
        onSelectionChange={({ selection }) =>
          syncOutlineFromCaret(props.id, selection.from)
        }
        style={{
          height: measuredSegHeight(
            props.id,
            codeBoxHeight(codeFields(props.id, bodyRev()).text, pageRoom()),
          ),
        }}
        styles={codeStyles(props.colors, props.dark, bleed - 1)}
      />
    </View>
  );
}

function ProsePiece(props: { id: number; colors: ThemeColors; dark: boolean }) {
  const seg = segments.find((item) => item.id === props.id);
  if (!seg) return <View />;
  return (
    <RichEditor
      editor={seg.session}
      ref={(ref) => attachRef(props.id, ref)}
      classes={NOTE_CLASSES}
      accessibilityLabel="Текст заметки"
      placeholder={
        segmentList()[0]?.id === props.id ? NOTE_PLACEHOLDER : undefined
      }
      onContentSizeChange={({ contentSize }) =>
        updateSegHeight(props.id, contentSize.height)
      }
      onSelectionChange={({ selection }) => {
        drawBlockPlates(seg.session, selection, seg.paintRevs);
        scheduleCaretOutline(props.id, selection.from);
      }}
      onPasteFiles={(event) => {
        pastePictures(event.paste, seg.session);
      }}
      onBlur={() => {
        // The blur the list asked for is not a leave: the caret's editor keeps
        // the keyboard off while the list has it.
        if (!slashOpen()) return;
        if (slashHold) {
          slashHold = false;
          return;
        }
        if (seg.session !== slashSession) return;
        closeSlash();
      }}
      style={{
        // Room for a table and for a block's plate, wider than the text.
        marginLeft: -BLOCK_BLEED,
        marginRight: -BLOCK_BLEED,
        height: measuredSegHeight(
          props.id,
          proseBoxHeight(props.id, pageRoom(), bodyRev()),
        ),
      }}
      styles={platedStyles(
        noteStyles(props.colors, props.dark, 0, true),
        seg.session,
      )}
    />
  );
}

function SplitNote(props: {
  colors: ThemeColors;
  dark: boolean;
  wash: string;
}) {
  // The sheet is pinned to the page. A flex-1 scroll inside a percentage-height
  // column collapses, and then the cards are gone while the rails stay.
  return (
    <View
      class="relative min-h-0 flex-1"
      ref={(node) => {
        menuAnchor = node;
      }}
    >
      <Scroll
        ref={(node) => {
          splitScrollRef = node;
        }}
        onScroll={(event) => onSplitScroll(event.offset.y)}
        // The wheel: a notch glides instead of jumping a fixed step, and a line
        // is 40 px — the reading rhythm of the page's own 20 px leading — so a
        // notch (three lines on Windows) carries the eye a paragraph, not an
        // eighth of the screen.
        smoothWheel
        wheelLineHeight={40}
        // No bar: the rail says where the reader is, and a second indicator down
        // the page's edge only competes with it.
        scrollbar={false}
        class="min-h-0 flex-1"
        contentStyle={{
          paddingTop: noteTopPad(),
          paddingBottom: 0,
          paddingLeft: pagePad(),
          paddingRight: pagePad(),
        }}
      >
        {/* The title is the document's first block, not a band over it: it
            scrolls away with the text the way a heading does. */}
        <NoteTitle colors={props.colors} />
        <Each
          of={segmentList()}
          key={
            ((row: { id: number; kind: "prose" | "code" }) =>
              String(row.id)) as any
          }
        >
          {(row) => {
            const item = row();
            return (
              <View
                onLayout={(event) => {
                  segTops.set(item.id, event.bounds.origin.y);
                }}
              >
                {item.kind === "code" ? (
                  <CodeCard
                    id={item.id}
                    colors={props.colors}
                    dark={props.dark}
                    wash={props.wash}
                  />
                ) : (
                  <ProsePiece
                    id={item.id}
                    colors={props.colors}
                    dark={props.dark}
                  />
                )}
              </View>
            );
          }}
        </Each>
        <View
          onPress={caretToEnd}
          testID="split-note-tail"
          style={{ height: 120 }}
        />
      </Scroll>
    </View>
  );
}

/// The keyboard the list keeps while it is open: invisible, takes no presses,
/// and does not type, so every key reaches the keymap.
function slashKeyboard() {
  return (
    <View
      ref={(node) => {
        slashFocus = node;
      }}
      focusable
      style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
    />
  );
}

function slashMenu(colors: ThemeColors, wash: string) {
  return (
    <View
      class="absolute rounded-lg border"
      style={{
        left: slashLeft(),
        top: slashTop(),
        width: 264,
        backgroundColor: colors.card,
        borderColor: colors.border,
        paddingTop: 4,
        paddingBottom: 4,
      }}
    >
      {filtered(slashQuery()).map((item, index) => (
        <View
          onPress={() => {
            slashIndex.set(index);
            pick();
          }}
          role="button"
          accessibilityLabel={item.label}
          class="flex-row items-center"
          hoverStyle={{ backgroundColor: wash }}
          style={{
            height: 28,
            paddingLeft: 10,
            paddingRight: 10,
            gap: 8,
            cursor: "pointer",
            backgroundColor: index === slashIndex() ? wash : "transparent",
          }}
        >
          <Text class="text-[15px] flex-1" style={{ color: colors.foreground }}>
            {item.label}
          </Text>
          <Text class="text-[13px]" style={{ color: colors.muted }}>
            {item.hint}
          </Text>
        </View>
      ))}
    </View>
  );
}

function onPageSpacePress() {
  if (slashOpen()) {
    closeSlash();
    return;
  }
  // In a split note, side margins, gaps between cards, and code headers sit
  // inside this wrapper: only the empty tail below the last block belongs to
  // the end of the note, not every stray tap on the sheet.
  if (split) return;
  caretToEnd();
}

function NoteView(props: {
  colors: ThemeColors;
  dark: boolean;
  onDrag?: (clicks: number) => void;
}) {
  useHiddenScrollbar();
  const colors = props.colors;
  const wash = surfaceWash(props.dark, 0.07);
  const id = selectedId() ?? "";
  // The session is a plain module variable: a reload of the module drops it,
  // while the chosen note stays. Open the note again instead of a blank page.
  if (id && !editor) {
    const note = notes().find((item) => text(item.id) === id);
    if (note) open(note);
  }
  // A theme switch repaints the code: the colours are picked for the surface.
  if (paintedDark !== props.dark) {
    paintedDark = props.dark;
    queueMicrotask(paintCode);
  }
  // No entrance motion on the page: the note's name and its text are native
  // editors, and a translate or an opacity over them is composited once, at
  // the frame the motion starts — the text stays drawn those few pixels up,
  // and the page's clip then shaves the top of its first line.
  return (
    <View class="min-h-0 flex-1 flex-col">
      {/* The sheet is the page, not the column: the scroll view takes the whole
        width, so its indicator sits at the page's edge, and the text is inset
        to the column's width instead. */}
      <View
        class="relative min-h-0 flex-1"
        onLayout={(event) => {
          pageRoom.set(event.bounds.size.width);
          pageTall.set(event.bounds.size.height);
          void menuAnchor?.measure().then((box) => {
            if (box) pageTopY = box.pagePosition.y;
          });
        }}
      >
        <View
          class="min-h-0 flex-col"
          style={{
            height: pageTall() > 0 ? pageTall() : undefined,
          }}
        >
          {/* A press on the page below the text belongs to the text: the caret
          goes to the end, the way a word processor takes a click on the
          empty part of a sheet. A split note puts that press target below its
          last block inside the scroll view so margins, gaps, and code headers
          never yank focus and scroll to the bottom.
          No clip on this box. The editor is a native surface, and it draws a
          few pixels above its frame: the clip here shaved the top of the
          note's first line on every note without a code block. The page card
          has a clip of its own, and that is the one that matters. */}
          <View
            class="relative min-h-0 flex-1"
            ref={(node) => {
              menuAnchor = node;
            }}
            onPress={onPageSpacePress}
            onWheel={onSingleWheel}
            testID="note-page-space"
          >
            {codeLayout() ? (
              <SplitNote colors={colors} dark={props.dark} wash={wash} />
            ) : (
              <Each
                of={[{ stamp: editorVersion() }]}
                key={((row: { stamp: number }) => row.stamp) as any}
              >
                {(row) =>
                  editor ? (
                    <RichEditor
                      editor={editor}
                      ref={(ref) => {
                        editorRef = ref;
                      }}
                      class="min-h-0 flex-1"
                      classes={NOTE_CLASSES}
                      onChange={() => {
                        if (editor && !split) {
                          singleBodyEmpty.set(editor.getText().length === 0);
                        }
                      }}
                      contentLayer={
                        <View
                          class="absolute left-0 right-0"
                          style={{
                            top: noteTopPad(),
                            pointerEvents: "box-none",
                          }}
                        >
                          <NoteTitle colors={colors} pad />
                        </View>
                      }
                      placeholder={NOTE_PLACEHOLDER}
                      accessibilityLabel="Текст заметки"
                      scrollMargin={{ top: NOTE_BAR_HEIGHT }}
                      onScroll={({ offset }) => noteScrollY.set(offset.y)}
                      onSelectionChange={({ selection }) => {
                        if (editor && !split)
                          drawBlockPlates(editor, selection, singlePaintRevs);
                        scheduleCaretOutline(null, selection.from);
                      }}
                      onPasteFiles={(event) => {
                        pastePictures(event.paste, editor as RichEditorSession);
                      }}
                      onBlur={() => {
                        // The blur the list asked for is not a leave: the caret's editor
                        // keeps the keyboard off while the list has it.
                        if (!slashOpen()) return;
                        if (slashHold) {
                          slashHold = false;
                          return;
                        }
                        if (editor !== slashSession) return;
                        closeSlash();
                      }}
                      styles={platedStyles(
                        noteStyles(
                          colors,
                          props.dark,
                          pagePad(),
                          false,
                          noteTopPad() +
                            titleHeight() +
                            NOTE_TITLE_GAP +
                            NOTE_TOP_PAD,
                          singleBodyEmpty(),
                        ),
                        editor,
                      )}
                    />
                  ) : (
                    <View class="h-full" />
                  )
                }
              </Each>
            )}
            {slashOpen() && slashKeyboard()}
            {slashOpen() && slashMenu(colors, wash)}
          </View>
        </View>
        {!compact() && (
          <NoteTitlebar
            title={openNoteTitle}
            nameTop={noteTopPad}
            nameHeight={titleHeight}
            status={exportStatus}
            colors={colors}
            dark={props.dark}
            onRename={renameOpenNote}
            menu={() => noteMenu(selectedId() ?? "")}
            onDrag={props.onDrag}
          />
        )}
        <NotesOutlineRail
          marks={outline}
          activePos={activeOutlinePos}
          colors={colors}
          dark={props.dark}
          maxHeight={() => pageTall()}
          onHoverOpen={syncOutlineFromViewport}
          onSelect={jumpToOutline}
        />
      </View>
    </View>
  );
}

/// The note's name where the note is written — a page opens with its title.
/// The title bar carries the same name, so renaming works from either one.
function NoteTitle(props: { colors: ThemeColors; pad?: boolean }) {
  const editor = titleEditor();
  if (!editor) return <View />;
  return (
    <View
      class="shrink-0 flex-col justify-end"
      onLayout={(event) => titleHeight.set(event.bounds.size.height)}
      style={{
        minHeight: NOTE_TITLE_BLOCK,
        marginLeft: props.pad ? pagePad() : 0,
        marginRight: props.pad ? pagePad() : 0,
        marginBottom: NOTE_TITLE_GAP,
      }}
    >
      <RichEditor
        editor={editor}
        placeholder={NOTE_TITLE_HINT}
        accessibilityLabel="Название заметки"
        styles={titleStyles(props.colors, draftTitle().length === 0)}
        class="shrink-0"
      />
    </View>
  );
}

/// The title is an editor of its own, not a text field: it wraps at the
/// column's width, grows with its lines, and carries the same caret the body
/// does — a field's caret is thinner, and that reads as a different cursor.
let titleSession: RichEditorSession | null = null;

function titleEditor() {
  return titleSession;
}

function buildTitleEditor(title: string) {
  titleHeight.set(NOTE_TITLE_BLOCK);
  const previous = titleSession;
  titleSession = null;
  if (previous) {
    try {
      previous.dispose();
    } catch {
      /* already gone */
    }
  }
  const made = makeEditor({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: title ? [{ type: "text", text: title }] : [],
      },
    ],
  });
  made.on("revision", () => editTitle(titleTextOf(made)));
  titleSession = made;
}

/// What a title editor holds as plain text: its blocks, a line each.
function titleTextOf(session: RichEditorSession): string {
  const doc = session.getJSON() as {
    content?: { content?: { text?: string }[] }[];
  };
  const blocks = Array.isArray(doc?.content) ? doc.content : [];
  return blocks
    .map((block) =>
      (Array.isArray(block.content) ? block.content : [])
        .map((leaf) => leaf.text ?? "")
        .join(""),
    )
    .join("\n");
}

let titleStylesCache: { key: string; styles: unknown } | null = null;

function titleStyles(colors: ThemeColors, empty: boolean) {
  const foreground = empty ? colors.muted : colors.foreground;
  const key = `${foreground}|${colors.muted}|${colors.accent}`;
  if (titleStylesCache?.key !== key) {
    titleStylesCache = {
      key,
      styles: {
        content: {
          color: foreground,
          backgroundColor: "transparent",
          paddingTop: 0,
          paddingBottom: 0,
          paddingLeft: 0,
          paddingRight: 0,
          minHeight: 0,
        },
        placeholder: { color: colors.muted },
        caret: noteCaret(colors),
        nodes: {
          paragraph: {
            fontSize: 32,
            fontWeight: 600,
            lineHeight: 40,
            marginTop: 0,
            marginBottom: 0,
            textAlign: "center",
          },
        },
      },
    };
  }
  return titleStylesCache.styles as RichEditorStyles;
}

/// The page's side margin: on a phone it is a phone's margin, on a wide page
/// the text keeps a column and the margin takes the rest.
function pagePad() {
  const room = pageRoom();
  if (!(room > 0)) return PAGE_PAD;
  if (compact()) return 16;
  return Math.max((room - PAGE_MAX) / 2, PAGE_PAD / 2);
}

/// The title's block: exactly two of its own lines (40 each). The text sits at
/// the block's foot, so the first line leaves one line of air above it and the
/// second line goes up into that air instead of moving the page. Only a third
/// line makes the block taller, and then everything below it moves down. The
/// gap between the block and the note's text is NOTE_TITLE_GAP, never a share
/// of the page.
export const NOTE_TITLE_GAP = 20;
const NOTE_TOP_PAD = 4;
const NOTE_TITLE_LINE = 40;
const NOTE_TITLE_MIN_LINES = 2;
export const NOTE_TITLE_BLOCK = NOTE_TITLE_LINE * NOTE_TITLE_MIN_LINES;
const titleHeight = signal(NOTE_TITLE_BLOCK);
/// The empty space above the title, where the page opens: a fifth of the
/// visible page, so the writing does not start against the window's edge.
const NOTE_TOP_SHARE = 0.2;

/// The visible page's height: the page itself once it is measured, and before
/// the first layout pass the window's content area below the title bar — the
/// page never opens with its name against the edge and then jumps down.
function pageVisibleTall(): number {
  if (pageTall() > 0) return pageTall();
  const bounds = windows()[0]?.state()?.contentBounds;
  const tall = Number(bounds?.size?.height ?? 0);
  return tall > 0 ? tall - TITLEBAR_HEIGHT : 0;
}

/// The air above the note's name: a fifth of the visible page. The name's own
/// block keeps a line of air over the text, so that line comes off the padding
/// — the words start a fifth of the page down, not a fifth and a line.
export function noteTopPadFor(tall: number): number {
  if (!(tall > 0)) return NOTE_TOP_PAD;
  return Math.max(0, Math.round(tall * NOTE_TOP_SHARE) - NOTE_TITLE_LINE);
}

function noteTopPad() {
  return noteTopPadFor(pageVisibleTall());
}
/// The empty page's hints. They open with a zero-width space: nsh paints the
/// glyph the caret stands on in the editor's own ink, so the hint's first
/// letter came out white beside the grey rest — the invisible space takes that
/// place instead. Written through one helper, because a JSX attribute is a
/// plain string: `placeholder="\u200B…"` there reaches the page as the six
/// characters `\u200B`, and the title did show exactly that.
export const emptyHint = (text: string) => `\u200B${text}`;
export const NOTE_PLACEHOLDER = emptyHint(
  "Пишите. Слэш открывает блоки: заголовок, список, таблица…",
);
export const NOTE_TITLE_HINT = emptyHint("Без названия");

/// The document's scale, taken from AnyType's blocks: body 16 on 24, headings
/// 28..14 with clear breathing room above and tighter rhythm below so each
/// heading stays visually bound to its own section.
/// The same inputs give the same object: a fresh one on every render made the
/// editor take its styles again for no reason at all.
let documentStylesCache: { key: string; styles: unknown } | null = null;

/// Where a heading mark falls once the note is several editors: the same
/// counting `headingsOf` uses, started again inside the piece.
function segmentAt(markPos: number): { id: number; local: number } | null {
  let pos = 1;
  for (let index = 0; index < segments.length; index += 1) {
    const seg = segments[index];
    const start = pos;
    const doc = seg.session.getJSON() as { content?: unknown[] };
    for (const node of doc.content ?? []) pos += nodeSize(node);
    if (markPos < pos || index === segments.length - 1)
      return { id: seg.id, local: markPos - (start - 1) };
  }
  return null;
}

/// The side of a task's checkbox, `w-4` in `NOTE_CLASSES`.
const TASK_BOX = 16;

/// A selection drawn as plates is not drawn a second time under the text.
function platedStyles(
  styles: ReturnType<typeof documentStyles>,
  session: RichEditorSession | null,
) {
  return hasPlates(session)
    ? { ...styles, selection: { backgroundColor: "transparent" } }
    : styles;
}

function noteStyles(
  colors: ThemeColors,
  dark: boolean,
  pad: number,
  piece = false,
  topPad = 2,
  empty = false,
) {
  const key = `${piece}|${dark}|${pad}|${topPad}|${empty}|${textSize()}|${codeSize()}|${colors.background}|${colors.foreground}|${colors.muted}|${colors.border}`;
  if (documentStylesCache?.key !== key) {
    documentStylesCache = {
      key,
      styles: documentStyles(colors, dark, pad, piece, topPad, empty),
    };
  }
  return documentStylesCache.styles as ReturnType<typeof documentStyles>;
}

let codeStylesCache: { key: string; styles: unknown } | null = null;

function codeStyles(colors: ThemeColors, dark: boolean, pad: number) {
  const key = `${dark}|${colors.foreground}|${colors.accent}|${colors.muted}|${pad}|${codeSize()}`;
  if (codeStylesCache?.key !== key) {
    codeStylesCache = {
      key,
      styles: {
        content: {
          color: colors.foreground,
          backgroundColor: "transparent",
          paddingTop: 0,
          paddingBottom: 0,
          paddingLeft: 0,
          paddingRight: 0,
          minHeight: 0,
        },
        placeholder: { color: colors.muted },
        caret: noteCaret(colors),
        nodes: {
          codeBlock: {
            fontFamily: MONO,
            fontSize: codeSize(),
            fontWeight: 500,
            lineHeight: Math.round(codeSize() * 1.57),
            paddingTop: 12,
            paddingBottom: 14,
            paddingLeft: pad,
            paddingRight: pad,
            marginTop: 0,
            marginBottom: 0,
            backgroundColor: "transparent",
          },
          paragraph: {
            fontFamily: MONO,
            fontSize: codeSize(),
            fontWeight: 500,
            lineHeight: Math.round(codeSize() * 1.57),
            marginTop: 0,
            marginBottom: 0,
          },
        },
        marks: {},
      },
    };
  }
  return codeStylesCache.styles as ReturnType<typeof documentStyles>;
}

function documentStyles(
  colors: ThemeColors,
  dark: boolean,
  pad: number,
  piece = false,
  topPad = 2,
  empty = false,
) {
  return {
    // The text is as tall as the note and no taller: the page's own box takes
    // the presses below the last line, and the editor needs no min height to
    // be reachable. The side margins keep the text in its column while the
    // scroll view keeps the page's whole width. A piece sits in the column's
    // own padding.
    content: {
      // GPUI can paint the first hint glyph with the empty block's text color.
      color: empty ? colors.muted : colors.foreground,
      backgroundColor: "transparent",
      paddingTop: piece ? 0 : topPad,
      paddingBottom: piece ? 0 : 120,
      paddingLeft: piece ? 0 : pad - BLOCK_BLEED,
      paddingRight: piece ? 0 : pad - BLOCK_BLEED,
      minHeight: 0,
    },
    placeholder: { color: colors.muted },
    // Beside the text, whose own padding is between them, and over the plate
    // that reaches under it.
    bulletMarker: { marginRight: -BLOCK_BLEED, marginTop: 2, zIndex: 1 },
    orderedMarker: { marginRight: -BLOCK_BLEED, marginTop: 2, zIndex: 1 },
    caret: noteCaret(colors),
    // The box a task's checkbox sits in: the editor keeps room for it, and the
    // box itself is the square — a `Checkbox` draws nothing of its own. Its
    // size, border and checked fill come from the `checked:` classes in
    // `NOTE_CLASSES`; only the room around it is a style here.
    taskCheckbox: { marginLeft: BLOCK_BLEED, marginTop: 6, zIndex: 1 },
    nodes: {
      paragraph: {
        fontSize: textSize(),
        fontWeight: NOTE_WEIGHT,
        lineHeight: Math.round(textSize() * 1.5),
        marginTop: 2,
        marginBottom: 4,
      },
      "heading[level=1]": {
        fontSize: headingFontSize(1),
        lineHeight: headingLineHeight(1),
        fontWeight: "bold",
        marginTop: 32,
        marginBottom: 8,
      },
      "heading[level=2]": {
        fontSize: headingFontSize(2),
        lineHeight: headingLineHeight(2),
        fontWeight: "bold",
        marginTop: 26,
        marginBottom: 6,
      },
      "heading[level=3]": {
        fontSize: headingFontSize(3),
        lineHeight: headingLineHeight(3),
        fontWeight: "bold",
        marginTop: 20,
        marginBottom: 4,
      },
      "heading[level=4]": {
        fontSize: headingFontSize(4),
        lineHeight: headingLineHeight(4),
        fontWeight: "bold",
        marginTop: 16,
        marginBottom: 4,
      },
      "heading[level=5]": {
        fontSize: headingFontSize(5),
        lineHeight: headingLineHeight(5),
        fontWeight: "bold",
        marginTop: 14,
        marginBottom: 2,
      },
      "heading[level=6]": {
        fontSize: headingFontSize(6),
        lineHeight: headingLineHeight(6),
        fontWeight: "bold",
        marginTop: 12,
        marginBottom: 2,
      },
      blockquote: {
        marginLeft: BLOCK_BLEED,
        paddingLeft: BLOCK_INDENT.blockquote - BLOCK_BLEED - 2,
        marginTop: 6,
        marginBottom: 6,
        borderLeftWidth: 2,
        borderColor: colors.border,
      },
      // NSH draws markers to the left of each item, inside the list's indent.
      bulletList: {
        marginTop: 2,
        marginBottom: 4,
        paddingLeft: BLOCK_INDENT.bulletList,
      },
      orderedList: {
        marginTop: 2,
        marginBottom: 4,
        paddingLeft: BLOCK_INDENT.orderedList,
      },
      listItem: {
        fontSize: textSize(),
        fontWeight: NOTE_WEIGHT,
        lineHeight: Math.round(textSize() * 1.5),
      },
      // A task list is a list with a box instead of a marker, and the box sits
      // in the same padding. Its own entries matter: without them the editor
      // lays the tasks out as plain lines, which is what a checklist turned
      // into before these two lines.
      taskList: {
        marginTop: 2,
        marginBottom: 4,
        paddingLeft: BLOCK_INDENT.taskList - TASK_BOX - BLOCK_BLEED,
      },
      taskItem: {
        fontSize: textSize(),
        fontWeight: NOTE_WEIGHT,
        lineHeight: Math.round(textSize() * 1.5),
      },
      codeBlock: {
        fontFamily: MONO,
        fontSize: codeSize(),
        fontWeight: 500,
        lineHeight: Math.round(codeSize() * 1.57),
        paddingTop: 12,
        paddingBottom: 12,
        paddingLeft: 14,
        paddingRight: 14,
        marginLeft: BLOCK_BLEED,
        marginRight: BLOCK_BLEED,
        marginTop: piece ? 0 : 6,
        marginBottom: piece ? 0 : 6,
        borderRadius: piece ? 0 : 8,
        backgroundColor: piece ? "transparent" : surfaceWash(dark, 0.08),
      },
      image: { marginLeft: BLOCK_BLEED, marginRight: BLOCK_BLEED },
      horizontalRule: {
        marginLeft: BLOCK_BLEED,
        marginRight: BLOCK_BLEED,
        marginTop: 18,
        marginBottom: 18,
        borderColor: colors.border,
      },
      table: { marginTop: 6, marginBottom: 6 },
      tableCell: {
        fontSize: 16,
        lineHeight: 22,
        // The sides are the padding of the paragraph in it.
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 0,
        paddingRight: 0,
        borderColor: colors.border,
      },
      tableHeader: {
        fontSize: 16,
        lineHeight: 22,
        // The sides are the padding of the paragraph in it.
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 0,
        paddingRight: 0,
        fontWeight: "bold",
        backgroundColor: surfaceWash(dark, 0.05),
      },
    },
    marks: {
      // A mark draws only the style the app gives it: the starter schema's
      // bold, italic, strike and underline have none of their own, so without
      // these four the words keep the paragraph's look and `Mod-b` (or `**`)
      // reads as if nothing happened (ATL-34).
      bold: { fontWeight: "bold" },
      italic: { fontStyle: "italic" },
      strike: { textDecorationLine: "line-through" },
      underline: { textDecorationLine: "underline" },
      code: {
        fontFamily: MONO,
        fontSize: codeSize(),
        fontWeight: 500,
        color: colors.foreground,
        backgroundColor: surfaceWash(dark, 0.08),
      },
      link: { color: colors.accent, textDecorationLine: "underline" },
    },
  } as const;
}

type PreviewBlock = {
  kind: "heading" | "text" | "item" | "code" | "quote" | "rule";
  text: string;
  level: number;
};

/// The first blocks of a note, small enough to stand for the page: the same
/// order, the same kinds, taken far enough to fill the phone's list line.
function previewOf(doc: unknown): PreviewBlock[] {
  const body = documentOf(doc) as { content?: unknown };
  const blocks = Array.isArray(body.content) ? body.content : [];
  const out: PreviewBlock[] = [];
  const push = (block: PreviewBlock) => {
    if (out.length < PREVIEW_BLOCKS && (block.text || block.kind === "rule"))
      out.push(block);
  };
  const walk = (node: unknown, depth: number) => {
    if (out.length >= PREVIEW_BLOCKS || !node || typeof node !== "object")
      return;
    const value = node as {
      type?: string;
      attrs?: { level?: number };
      content?: unknown[];
    };
    const nodes = Array.isArray(value.content) ? value.content : [];
    for (const child of nodes) {
      if (out.length >= PREVIEW_BLOCKS) return;
      const type = String((child as { type?: string })?.type ?? "");
      const text = inlineText(child);
      if (type === "heading")
        push({
          kind: "heading",
          text,
          level: Number(
            (child as { attrs?: { level?: number } }).attrs?.level ?? 1,
          ),
        });
      else if (type === "paragraph")
        push({ kind: depth > 0 ? "item" : "text", text, level: 0 });
      else if (type === "codeBlock") push({ kind: "code", text, level: 0 });
      else if (type === "blockquote") walk(child, depth + 1);
      else if (type === "bulletList" || type === "orderedList")
        walk(child, depth + 1);
      else if (type === "listItem") walk(child, depth);
      else if (type === "horizontalRule")
        push({ kind: "rule", text: "", level: 0 });
      else if (type === "table") push({ kind: "rule", text: "", level: 0 });
      else if (Array.isArray((child as { content?: unknown[] }).content))
        walk(child, depth);
    }
  };
  walk(body, 0);
  return out;
}

function inlineText(node: unknown): string {
  const value = node as { text?: unknown; content?: unknown[] };
  if (typeof value?.text === "string") return value.text;
  if (!Array.isArray(value?.content)) return "";
  return value.content.map((child) => inlineText(child)).join("");
}

/// A sheet's shadow: barely there in the light theme, a lifted edge in the dark.
function cardShadow(dark: boolean) {
  return dark
    ? "0 1px 2px rgba(0,0,0,0.45), 0 8px 24px rgba(0,0,0,0.35)"
    : "0 1px 2px rgba(15,23,42,0.06), 0 10px 26px rgba(15,23,42,0.09)";
}

/// A filled button's hover and press: the accent mixed toward its own ink, so
/// the shade stays solid (nothing of the page shows through) and the label
/// keeps its contrast.
const filledHover = (accent: string) =>
  mixHex(accent, accentMark(accent), 0.12);
const filledPressed = (accent: string) =>
  mixHex(accent, accentMark(accent), 0.22);

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "мая",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

/// "9 ноя 2026" from the note's stamp; nothing when it has none.
function stamp(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}
