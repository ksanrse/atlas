import {
  batch,
  Clipboard,
  computed,
  effect,
  keyboardFrame,
  LayoutAnimation,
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
  chain,
  command,
  createRichEditor,
  insertContent,
  insertTable,
  markdown,
  scrollIntoView,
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
import {
  bindMentionColors,
  bindMentionLibrary,
  hasMentionAddress,
  mentionRows,
  mentionsFromLinks,
  mentionsToLinks,
  mentionsToWords,
  wordsOf,
} from "./note-mention";
import { journalMentions, openJournalMention } from "./journal-mentions";
import { createBacklinks } from "./note-backlinks";
import { backlinksHeight, NoteBacklinks } from "./note-backlinks-view";
import {
  bindLinkField,
  closeLinkField,
  editLink,
  LINK_FIELD_WIDTH,
  LinkField,
  linkFieldOpen,
  linkSelected,
} from "./note-link-field";
import { bindSites, settleSites, siteLinks } from "./note-site";
import {
  documentFrom,
  documentOf,
  editorExtensions,
  htmlOf,
  markdownOf,
} from "./note-markdown";
export { markdownOf } from "./note-markdown";
import {
  bindPicker,
  closePicker,
  NotePicker,
  PICKER_HEIGHT,
  PICKER_WIDTH,
  pickerOpen,
  placePicker,
  syncPicker,
} from "./note-picker";
import type {
  RichCommand,
  RichEditorRef,
  RichEditorSession,
  RichEditorStyles,
} from "nsh/base";
import type { ViewRef, WheelEvent } from "nsh";
import { swipeWheel } from "./page-swipe";
import { windows } from "nsh/desktop";
import { type NativeMenuItem, popupNativeMenu } from "./native-menu";
import type { ThemeColors } from "./themes";
import {
  colorAlpha,
  hoverWash,
  mixHex,
  pageTopInset,
  surfaceWash,
  TITLEBAR_HEIGHT,
} from "./chrome";
import { accentMark } from "./themes";
import { MobileFormatBar, MobileNoteBar } from "./note-mobile-bar";

const mobileMode = signal(false);
const isMobile = () => mobileMode();
const mobileBodyFocused = signal(false);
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
import { noteScrollY, NoteTitlebar, resetNoteBar } from "./note-titlebar";
import { PAGE_BAR_HEIGHT } from "./page-bar";
import {
  LINK_LINE,
  LINK_THICKNESS,
  NOTE_WEIGHT,
  noteCaret,
  useHiddenScrollbar,
} from "./note-look";
import {
  bindNoteSender,
  draftFailed,
  draftRefused,
  draftStored,
  dropDraft,
  hasUnsavedDrafts,
  isSending,
  refreshTroubles,
  sendKeptDrafts,
  submitDraft,
  troubledDraft,
  unsavedDraft,
} from "./note-save";
import type { NoteDraft } from "./note-save";
import { bindPictureRoom } from "./note-picture";
import { sendAddressed } from "./note-data-pictures";
import { pictureCopyMenu, watchPictureCopy } from "./note-picture-copy";
import { MAX_PICTURE } from "./note-picture-files";
import { keepOffPictures, pastePictures } from "./note-pictures";
import { NoteNotice, NoteTroubleBanner, UnreadableNote } from "./note-trouble";
import { NoteWait, READ_FAILED } from "./note-wait";
import {
  askBody,
  bindBodyReader,
  notePage,
  pageWait,
  readyVersion,
} from "./note-body";
import {
  LIBRARY_LIST_PAD,
  LIST_ROW_H,
  ListSkeleton,
  TABLE_DATE_W,
  TABLE_GAP,
  TABLE_PAD_X,
  TABLE_ROW_H,
  TableHead,
  TableSkeleton,
} from "./library-frame";
import {
  libraryRows,
  type LibraryFilter,
  type LibrarySort,
} from "./library-rows";
import { firstRows, showFirstNotes } from "./library-first";
import { forgetAhead, hoverRow, leaveRow, readAhead } from "./note-ahead";
import { cancelOpening, openBody, opening } from "./note-opening";
import { changedRows } from "./note-row";
import { bindNoteSearcher, NOTES_LOADING, noteSearch } from "./note-search";
import type { SearchAsk } from "./note-search";
import type { NotesChange } from "./note-row";
import { holdsAll, wordsOf as linesOf } from "./note-readable";
import { NotesOutlineRail, activeOutlineIndex } from "./notes-outline";
import type { OutlineMark } from "./notes-outline";
import { noteLabel } from "./state";
import { NoteProperties, propertiesHeight } from "./note-properties";
import { noteSaved } from "./note-properties-model";
import type {
  NoteBody,
  NoteContent,
  NoteLink,
  NoteRow,
  NoteShown,
} from "./state";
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
  save(id: string, title: string, doc: unknown, version: string): void;
  remove(id: string, version: string): void;
  reload(): void;
  /// The answer is `receiveNoteBody` with the same number.
  read(id: string, request: number): void;
  /// The answer is `receiveFound` with the same number.
  search(ask: SearchAsk): void;
  /// Missing where the host has no files to write to, as on a phone.
  exportPdf?(title: string, doc: unknown): void;
  exportMarkdown?(title: string, text: string): void;
  /// The page's name and icon; the answer is `showSite`.
  linkPreview?(url: string): void;
};

type SlashItem = {
  id: string;
  label: string;
  keys: string;
  make: () => RichCommand;
};
type Point = { x: number; y: number };

const idleCommands: NoteCommands = {
  create() {},
  save() {},
  remove() {},
  reload() {},
  read() {},
  search() {},
};
let commands: NoteCommands = idleCommands;
/// The editor's handle, for putting the caret where a press asked for it.
let editorRef: RichEditorRef | null = null;
/// Whether the note's text has the keyboard.
let bodyFocused = false;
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
/// The note itself opens as one column, not as a pane: the text keeps a
/// readable measure however wide the window is.
const PAGE_MAX = 720;
const PAGE_PAD = 40;
/// What the slash menu offers: the blocks the contract of `core.note` allows.

const SLASH_ITEMS: SlashItem[] = [
  {
    id: "text",
    label: "Текст",
    keys: "text paragraph p",
    make: () => command("setParagraph"),
  },
  {
    id: "h1",
    label: "Заголовок 1",
    keys: "heading h1",
    make: () => command("setHeading", { level: 1 }),
  },
  {
    id: "h2",
    label: "Заголовок 2",
    keys: "heading h2",
    make: () => command("setHeading", { level: 2 }),
  },
  {
    id: "h3",
    label: "Заголовок 3",
    keys: "heading h3",
    make: () => command("setHeading", { level: 3 }),
  },
  {
    id: "bullet",
    label: "Список",
    keys: "list bullet ul",
    make: () => command("toggleBulletList"),
  },
  {
    id: "ordered",
    label: "Нумерация",
    keys: "ordered list ol number",
    make: () => command("toggleOrderedList"),
  },
  {
    id: "task",
    label: "Чек-лист",
    keys: "task todo check",
    make: () => command("toggleTaskList"),
  },
  {
    id: "quote",
    label: "Цитата",
    keys: "quote blockquote",
    make: () => command("toggleBlockquote"),
  },
  {
    id: "code",
    label: "Код",
    keys: "code",
    make: () => command("toggleCodeBlock"),
  },
  {
    id: "table",
    label: "Таблица",
    keys: "table",
    make: () => insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  },
  {
    id: "rule",
    label: "Разделитель",
    keys: "divider rule hr line",
    make: () => command("setHorizontalRule"),
  },
];

export const notes = signal<NoteRow[]>([]);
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
/// Whether the library or page is narrow enough for the phone layout: stored
/// as a discrete flag so width changes within the same band do not remount the
/// whole notes table during layout transitions or sidebar drags.
const compactGrid = signal<boolean | null>(null);

/// A phone's width: the library and the page take the narrow layout.
function compact() {
  if (isMobile()) return true;
  const measured = compactGrid();
  if (measured !== null) return measured;
  const room = pageRoom();
  return room > 0 && room < COMPACT_LIBRARY;
}
/// The library shows its skeletons until the host answers with the notes.
const loading = signal(true);
export const notesLoading = () => loading();
bindMentionLibrary({
  title(id) {
    const note = notes().find((item) => text(item.id) === id);
    if (note) return noteLabel(note.title);
    return null;
  },
  open: (id) => openNoteById(id),
  revision: () => bodyRev(),
  targets: () =>
    notes()
      .filter(
        (note) => text(note.id) !== selectedId() && text(note.title).trim(),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((note) => ({
        id: text(note.id),
        title: noteLabel(note.title),
      })),
});
const backlinks = createBacklinks();
/// The notes and the journal entries that name the open one.
const mentionedIn = computed(() => {
  const id = selectedId();
  if (!id) return [];
  backlinks.sync(notes());
  return [...backlinks.of(id), ...journalMentions(id)];
});
/// `number` is where the note stood in the list when it was last seen: looked
/// at first, so that a large library is not searched for one name.
export const noteName = (id: string, number = -1) => {
  const all = notes();
  const there = all[number];
  const note =
    there && text(there.id) === id
      ? there
      : all.find((item) => text(item.id) === id);
  return noteLabel(note?.title);
};
/// The note whose mentions are unfolded: another note opens with them folded.
const mentionsOpenOn = signal<string | null>(null);
const mentionsOpen = () =>
  mentionsOpenOn() !== null && mentionsOpenOn() === openNoteId();
/// The room they take at the page's end; none without mentions.
const mentionsRoom = (open = mentionsOpen()) =>
  mentionedIn().length > 0 ? backlinksHeight(mentionedIn().length, open) : 0;
/// Their line stands at the foot of the page, or of a text taller than it, and
/// stays there unfolded: the table below it makes the page longer.
const mentionsTop = () =>
  Math.max(
    textTop() + textTall() + NOTE_TAIL,
    pageTall() - mentionsRoom(false),
  );
/// What the page keeps free below a one-piece text's own tail.
const mentionsTail = () =>
  mentionsOpen()
    ? mentionsTop() + mentionsRoom() - textTop() - textTall() - NOTE_TAIL
    : mentionsRoom();
const toggleMentions = () =>
  mentionsOpenOn.set(mentionsOpen() ? null : openNoteId());
/// Where the text of a one-piece note starts, and how tall it is laid out.
const textTop = () =>
  noteTopPad() + titleHeight() + NOTE_TITLE_GAP + NOTE_TOP_PAD;
const textTall = signal(0);
/// The empty page below the last line; a press there goes to the text's end.
const NOTE_TAIL = 120;
function Mentions(props: { colors: ThemeColors; dark: boolean; pad: number }) {
  return (
    <NoteBacklinks
      colors={props.colors}
      items={mentionedIn()}
      title={noteName}
      hover={surfaceWash(props.dark, 0.05)}
      pad={props.pad}
      open={mentionsOpen()}
      onToggle={toggleMentions}
      onOpen={(item) =>
        item.day ? openJournalMention(item.id) : openNoteById(item.id)
      }
    />
  );
}
/// The room the note's page has: the column is measured, not stretched.
const pageRoom = signal(0);
const pageTall = signal(0);
/// A note was just asked for: the one that turns up next opens by itself.
let openingNew = false;
let editor: RichEditorSession | null = null;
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

bindBodyReader((id, request) => commands.read(id, request));
bindNoteSearcher((ask) => commands.search(ask));

/// A note the host made: the library gains it, and the request that asked for
/// it opens it. A created note comes back alone, so the library is not resent.
export function addNote(note: NoteBody) {
  const id = text(note.id);
  const { doc: _, text: __, ...row } = note;
  notes.set([row, ...notes().filter((item) => text(item.id) !== id)]);
  if (settleSeparate(note)) return;
  if (openingNew) {
    openingNew = false;
    openWhole(note);
  }
}

/// Whether the library has come: a change to one that has not is no library.
let listed = false;
/// Whether it was read: a reading that failed brings a list as well.
let whole = false;

/// What changed in the library since the screen was last told.
export function changeNotes(change: NotesChange) {
  if (listed) takeNotes(changedRows(notes(), change));
}

export function setNotes(next: NoteRow[]) {
  whole = true;
  takeNotes(next);
}

/// What the host has when it could not read the library. A note missing from it
/// is not a deleted one.
export function takeUnreadNotes(next: NoteRow[]) {
  takeNotes(next);
}

function takeNotes(next: NoteRow[]) {
  forgetAhead();
  listed = true;
  loading.set(false);
  showFirstNotes([]);
  // The sidebar's memory is checked against the library it just received: a
  // note deleted elsewhere leaves it here, and its row would open nothing.
  if (whole) forgetMissingNotes(new Set(next.map((note) => text(note.id))));
  if (openingNew) {
    const before = new Set(notes().map((note) => text(note.id)));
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
  if (!sameLibrary(notes(), next)) {
    notes.set(next);
    refreshTroubles(next);
    meetOpenNote(next);
  }
  // The Engine answers again: what did not reach it goes out now.
  sendKeptDrafts();
}

/// The top of a library still being read. Once it has come, it knows better.
export function takeFirstNotes(rows: NoteRow[]) {
  if (loading()) showFirstNotes(rows);
}

/// The open note against the library just read. Text of the person's own is
/// never replaced from here: it is sent, and the Engine says whether it goes
/// over what is there.
function meetOpenNote(next: readonly NoteRow[]) {
  const current = selectedId();
  if (!current) return;
  const fresh = next.find((note) => text(note.id) === current);
  const opened = readyVersion(current);
  if (fresh && (opened === null || text(fresh.version ?? "") === opened))
    return;
  if (hasOwnText(current)) {
    flushSave();
    return;
  }
  // On the way to another note this page is about to go by itself.
  if (!fresh) {
    if (!opening()) closeNote();
  } else if (fresh.version) refreshOpen(current);
}

/// How soon a newer text that could not be read is asked for again: the older
/// one stays on the page meanwhile, and the Engine refuses a save over it.
const REFRESH_AGAIN_MS = 5000;
let refreshing: object | null = null;

/// The open note was changed elsewhere: its new text is read and takes the
/// page, unless the person has typed something meanwhile.
function refreshOpen(id: string) {
  const turn = {};
  refreshing = turn;
  askBody(id, ({ note, failed }) => {
    const opened = readyVersion(id);
    if (refreshing !== turn || opened === null) return;
    if (failed) {
      setTimeout(() => {
        if (refreshing === turn && readyVersion(id) !== null) refreshOpen(id);
      }, REFRESH_AGAIN_MS);
      return;
    }
    refreshing = null;
    if (note && text(note.version ?? "") === opened) return;
    if (hasOwnText(id)) flushSave();
    else if (note) batch(() => reopen(note));
    else if (!opening()) closeNote();
  });
}

function hasOwnText(id: string): boolean {
  if (unsavedDraft(id)) return true;
  return (
    dirty() &&
    unreadableText() === null &&
    (JSON.stringify(currentDoc()) !== savedBody ||
      noteLabel(draftTitle()) !== savedTitle)
  );
}

/// A caret on its way from the page's old editor to the one made in its place.
let carriedCaret: number | null = null;

/// Puts the newer text of the open note on the page. The editor is a new one,
/// so an undo cannot bring the older text back over it; the caret and the
/// keyboard go to it when the old one had them.
function reopen(note: NoteBody) {
  carriedCaret = bodyFocused ? caretDocPos() : null;
  pendingPreview = null;
  dirty.set(false);
  draftTitle.set(text(note.title));
  open(note);
  if (split || !editor) carriedCaret = null;
}

/// The page's one editor is mounted: it takes the caret carried to it.
function takeCarriedCaret(ref: RichEditorRef) {
  if (carriedCaret === null) return;
  const last = blockSize(currentDoc()) - 3;
  const at = Math.max(1, Math.min(carriedCaret, last));
  carriedCaret = null;
  setTimeout(() => {
    if (editorRef !== ref) return;
    ref.focus();
    ref.setSelection(at, at);
  }, 0);
}

function sameLibrary(
  left: readonly NoteRow[],
  right: readonly NoteRow[],
): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (text(left[index].id) !== text(right[index].id)) return false;
    if (text(left[index].updatedAt) !== text(right[index].updatedAt))
      return false;
    if (text(left[index].title) !== text(right[index].title)) return false;
    if (text(left[index].version) !== text(right[index].version)) return false;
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

/// Where a pasted picture goes once it is stored: this note's page and no
/// other. The editor it was pasted into may have been rebuilt meanwhile.
function pictureTarget(session: RichEditorSession) {
  const note = selectedId();
  return () => {
    if (!note || selectedId() !== note) return null;
    if (liveSessions().includes(session)) return session;
    if (!split) return editor;
    return segments.findLast((seg) => seg.kind === "prose")?.session ?? null;
  };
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
    syncPicker(session);
    scheduleSites(session);
    scheduleOutline();
    if (seg.kind === "code" || session.findParentNode("codeBlock"))
      schedulePaint();
    bodyRev.set(bodyRev() + 1);
    if (split && shapeDrifted()) scheduleReshape();
  });
}

/// After the transaction that brought the link, never inside it.
function scheduleSites(session: RichEditorSession) {
  setTimeout(() => {
    if (liveSessions().includes(session)) settleSites(session);
  }, 0);
}

const liveSessions = () =>
  split ? segments.map((seg) => seg.session) : editor ? [editor] : [];

function createSeg(group: Group): Seg {
  const id = ++segSerial;
  const paint =
    group.kind === "code" ? new RichEditorPlugin(`paint-${id}`) : null;
  const content =
    group.kind === "code" ? docOf([group.node]) : docOf(group.nodes);
  const epochAt = epoch;
  const make = (body: unknown) => {
    const paste = paint ? null : new RichEditorPlugin("note-markdown-paste");
    const copy = blockCopy(() => session, markdownOf, htmlOf);
    const session: RichEditorSession = createRichEditor({
      extensions: editorExtensions(false),
      plugins: paste
        ? [blockPlates(), copy, siteLinks(), markdownPaste(), paste]
        : paint
          ? [paint]
          : [],
      content: body as never,
      format: "json",
    });
    if (paste) bindMarkdownPaste(paste, session);
    return session;
  };
  const session = make(content);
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
    // A named note is copied as its address, and pasted as itself.
    if (hasMentionAddress(text) && !session.findParentNode("codeBlock")) {
      const doc = mentionsFromLinks(documentFrom(text)) as {
        content?: unknown[];
      };
      session.run(insertContent(doc.content as never));
      return true;
    }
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
  const caret = focusOrdinal >= 0 ? null : (carriedCaret ?? caretDocPos());
  let groups = groupsOf(doc);
  let built: Seg[] = [];
  const build = () => {
    for (const seg of built) retireSeg(seg);
    built = [];
    for (const group of groups) built.push(createSeg(group));
  };
  try {
    build();
    const flat = docOf(
      built.flatMap(
        (seg) =>
          (seg.session.getJSON() as { content?: unknown[] }).content ?? [],
      ),
    );
    if (groupKinds(flat) !== groups.map((group) => group.kind).join(",")) {
      groups = groupsOf(flat);
      build();
    }
  } catch (error) {
    // The page on screen stays as it was: a piece that could not be made would
    // be a hole in the text, and the next save would store the hole.
    for (const seg of built) retireSeg(seg);
    epoch -= 1;
    reshaping = false;
    throw error;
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

/// The layout of a page being written. When it cannot be made the page stays in
/// the shape it has, with all of its text.
function tryReshape(doc: unknown, ordinal: number) {
  try {
    becomeSplit(doc, ordinal);
  } catch (error) {
    console.warn("note layout failed", error);
  }
}

function scheduleSplit(ordinal: number) {
  if (splitTimer || split) return;
  const epochAt = epoch;
  splitTimer = setTimeout(() => {
    splitTimer = null;
    if (epoch !== epochAt || !editor || split) return;
    const doc = editor.getJSON();
    if (!hasCodeBlock(doc)) return;
    tryReshape(doc, ordinal);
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
    tryReshape(currentDoc(), activeCodeOrdinal());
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
function open(stored: NoteBody | null) {
  closePicker();
  closeLinkField();
  teardownEditors();
  resetNoteBar();
  // Text of this note that is not stored yet is what the page shows, not the
  // library's older copy of it.
  const draft = stored ? unsavedDraft(text(stored.id)) : null;
  // The page left behind has its text among the drafts by now.
  dirty.set(draft !== null);
  const note = stored && draft ? { ...stored, ...draft } : stored;
  notePage.set(
    note && {
      at: "ready",
      id: text(note.id),
      version: text(note.version ?? ""),
    },
  );
  openNote.set(stored);
  const doc = note ? mentionsFromLinks(documentOf(note.doc)) : null;
  const refused = note !== null && !showDocument(note, doc);
  unreadableText.set(
    refused ? text(note.text) || linesOf(note.doc) || " " : null,
  );
  if (note && !refused) {
    buildTitleEditor(text(note.title));
    // What is on disk already: a caret move must not look like an edit and
    // send the library back through the host.
    savedBody = draft ? draft.body : JSON.stringify(currentDoc());
    savedTitle = noteLabel(note.title);
    if (draft) {
      draftTitle.set(draft.title);
      if (keptWaiting(draft)) savedBody = "";
    }
    // The rails come from the note's own document: the session's copy is the
    // same one, and this way they are there on the first frame.
    const marks = headingsOf(doc);
    outline.set(marks);
    activeOutlinePos.set(marks[0]?.pos ?? 0);
    paintCode();
  } else {
    if (refused) dropTitleEditor();
    else buildTitleEditor("");
    outline.set([]);
    activeOutlinePos.set(0);
  }
  editorVersion.set(editorVersion() + 1);
}

/// Builds the page's editors. `false` when they cannot hold the whole text:
/// then there is no editor at all, and nothing that could be saved over it.
function showDocument(note: NoteBody, doc: unknown): boolean {
  if (note.unreadable) return false;
  try {
    if (hasCodeBlock(doc)) becomeSplit(doc, -1);
    else mountSingle(doc);
  } catch {
    teardownEditors();
    return false;
  }
  if (holdsAll(doc, currentDoc())) return true;
  teardownEditors();
  return false;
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
    syncPicker(made);
    scheduleSites(made);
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

/// The editor for a document. A document the schema does not take is an error:
/// an empty page in its place would be saved over the text.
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
          blockCopy(() => editor, markdownOf, htmlOf),
          siteLinks(),
          markdownPaste(),
          paste,
        ]
      : [],
    content: content as never,
    format: "json" as const,
  });
  return createRichEditor(options(doc));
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
      content?: unknown[];
    };
    if (block.type === "heading" && Array.isArray(block.content)) {
      const text = block.content.map(wordsOf).join("").trim();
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

function onSingleWheel(event: WheelEvent) {
  swipeWheel(event);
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

/// Puts the list by the caret: page coordinates, less the page's own corner.
/// A split page holds one editor per segment, and their own caret
/// coordinates are read against the page of the whole note, so the segment's
/// own corner is what places the list when the note is split.
function segOf(session: RichEditorSession) {
  return segments.find((item) => item.session === session);
}

type Spot = { left: number; top?: number; bottom?: number };

function placeMenu(
  pos: number,
  put: (spot: Spot) => void = placePicker,
  wide = PICKER_WIDTH,
) {
  const live = editor;
  const anchor = menuAnchor;
  if (!live || !anchor) return;
  const seg = segOf(live);
  const view = seg ? segRefs.get(seg.id) : null;
  const page = live.pageCoordsAtPos(pos) as Point | null;
  if (!page && !view) return;
  const segBox = view ? view.node.measure() : Promise.resolve(null);
  void Promise.all([anchor.measure(), segBox]).then(([box, piece]) => {
    if (!box) return;
    const x = piece
      ? piece.pagePosition.x - box.pagePosition.x
      : (page as Point).x - box.pagePosition.x;
    const y = piece
      ? piece.pagePosition.y - box.pagePosition.y + 30
      : (page as Point).y - box.pagePosition.y;
    const { width, height } = box.bounds.size;
    const left = Math.max(0, Math.min(x, width - wide - 8));
    // The caret sits at the bottom edge as the editor follows it: below it
    // there is no room for the list, so the list goes above.
    const below = y + 26;
    if (below + PICKER_HEIGHT <= height || y < PICKER_HEIGHT)
      put({ left, top: below });
    else put({ left, bottom: height - y + 6 });
  });
}

bindPicker({
  rows: (mark, query) => (mark === "@" ? mentionRows(query) : blocks(query)),
  place: placeMenu,
  focusCaret: () => focusCaret(),
});

bindLinkField({
  place: (pos, put) => placeMenu(pos, put, LINK_FIELD_WIDTH),
  focusCaret: () => focusCaret(),
});

bindSites({
  preview: (url) => commands.linkPreview?.(url),
  sessions: liveSessions,
  edit: editLink,
});

/// Takes the search's key when words of the note are selected.
export const linkSelection = () =>
  selectedId() !== null && linkSelected(editor);

function blocks(query: string): SlashItem[] {
  const wanted = query.trim().toLowerCase();
  return SLASH_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(wanted) || item.keys.includes(wanted),
  );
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

function currentRecentEntry() {
  const next = opening();
  if (next)
    return {
      kind: "note" as const,
      id: text(next.id),
      title: noteLabel(next.title),
    };
  const id = selectedId();
  if (!id) return null;
  const title = noteLabel(draftTitle() || text(selected()?.title ?? ""));
  return { kind: "note" as const, id, title };
}

/// Opens a note of the library: its text is read first. Text of the person's
/// own that is not stored yet is shown as it is, and nothing is read for it.
function select(row: NoteRow) {
  const id = text(row.id);
  if (text(opening()?.id) === id) return;
  // Opening the one already on screen tears the editor down and builds it again.
  if (
    id === selectedId() &&
    (editor || unreadableText() !== null || pageWait() === "loading")
  ) {
    if (opening()) {
      moveRecent(row);
      cancelOpening();
    }
    return;
  }
  if (isMobile()) {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        220,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity,
      ),
    );
  }
  flushSave();
  moveRecent(row);
  const draft = unsavedDraft(id);
  if (draft) showNote({ ...row, doc: draft.doc, text: "" });
  else openBody(row, faces);
}

/// Opens a note that came from the host whole.
function openWhole(note: NoteBody) {
  moveRecent(note);
  showNote(note);
}

function moveRecent(next: NoteRow) {
  const leaving = currentRecentEntry();
  if (leaving && leaving.id !== text(next.id)) commitRecent(leaving);
  stageRecent({
    kind: "note",
    id: text(next.id),
    title: noteLabel(next.title),
  });
}

const faces = { show: showNote, wait: showWait, gone: () => closeNote() };

/// The page before this one could be typed into until now: what it holds goes
/// out under its own note first.
function turnPage(note: NoteRow, put: () => void) {
  batch(() => {
    flushSave();
    applyPreview();
    draftTitle.set(text(note.title));
    dirty.set(false);
    put();
    selectedId.set(text(note.id));
  });
}

function showNote(note: NoteBody) {
  turnPage(note, () => {
    cancelOpening();
    open(note);
  });
}

function showWait(row: NoteRow, at: "loading" | "failed") {
  turnPage(row, () => {
    open(null);
    dropTitleEditor();
    openNote.set(row);
    notePage.set({ at, id: text(row.id) });
  });
}

function rereadPage() {
  const row = selected();
  if (row) openBody(row, faces);
}

/// The open note's name, for the window's title bar and the tab: one line,
/// however many the note's own title takes.
export const openNoteTitle = () =>
  openNoteId()
    ? text(opening()?.title ?? draftTitle())
        .replace(/\s+/g, " ")
        .trim()
    : "";
/// The open note's id, so the sidebar can highlight it.
export const openNoteId = () =>
  opening() ? text(opening()?.id) : selectedId();
/// Whether a note is open, so the title bar names it instead of the page.
export const hasOpenNote = () => openNoteId() !== null;
export const closeOpenNote = () => {
  if (isMobile()) {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        220,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity,
      ),
    );
  }
  closeNote();
};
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
  if (opening() || readyVersion(selectedId()) === null) return false;
  if (openNoteTitle() !== "") return false;
  return unreadableText() === null && isBlankDoc(currentDoc());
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

/// The first page to show notes owns the read: the host answers with them.
export function askForNotes() {
  if (asked) return;
  asked = true;
  loading.set(true);
  commands.reload();
}

/// Opens a note from elsewhere in the app, the sidebar's recent list first.
export function openNoteById(id: string) {
  const note = notes().find((item) => text(item.id) === id);
  if (note) select(note);
}

function selected(): NoteRow | null {
  const id = selectedId();
  if (!id) return null;
  return (
    notes().find((note) => text(note.id) === id) ??
    // Deleted elsewhere while the person's own text is on the page: the page
    // stays for as long as that text does.
    (text(openNote()?.id) === id ? openNote() : null)
  );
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
let pendingPreview: {
  id: string;
  title: string;
  updatedAt: string;
  version: string;
  preview?: string;
  wordless?: NoteRow["wordless"];
  links?: NoteLink[];
} | null = null;

/// The document and title as they were last written: a revision fires on a
/// caret move too, and saving then would refresh the whole library.
let savedBody = "";
let savedTitle = "";

/// The note the page was opened on.
const openNote = signal<NoteRow | null>(null);
/// The text of an open note no editor can hold; `null` for every other note.
const unreadableText = signal<string | null>(null);

bindNoteSender((draft) => {
  forgetAhead(draft.id);
  sendAddressed(
    draft.doc,
    (doc) => {
      // Given up while its pictures were stored: it is sent anew, and a second
      // write over the same version would be refused as somebody else's change.
      if (isSending(draft))
        commands.save(draft.id, draft.title, doc, draft.version);
    },
    notice.set,
  );
});

/// Whether text exists that the Engine has not stored. `dirty` is the open
/// page's, and stays true until the bridge confirms the write.
export const noteUnsaved = computed(() => dirty() || hasUnsavedDrafts());

/// Everything unsaved goes out now, before the app or its window goes away.
export function flushNotes() {
  flushSave();
  sendKeptDrafts();
}

/// Whether the draft waits here, and is not the one on its way.
const keptWaiting = (draft: NoteDraft) => "trouble" in draft;

function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  const id = selectedId();
  const version = readyVersion(id);
  if (!dirty() || !id || version === null || (!editor && !split)) return;
  const title = noteLabel(draftTitle());
  const doc = currentDoc();
  const body = JSON.stringify(doc);
  const waiting = unsavedDraft(id);
  const held = waiting ?? { body: savedBody, title: savedTitle };
  if (held.body === body && held.title === title) {
    if (!waiting) dirty.set(false);
    // The same text is on its way: the answer clears the mark.
    if (!waiting || !keptWaiting(waiting)) return;
  }
  submitDraft({
    id,
    title,
    doc: mentionsToLinks(doc),
    body,
    version,
  });
}

/// The bridge stored the note: only now is the text what the library holds.
/// `shown` is what the library says of the text from here on.
export function confirmNoteSave(
  id: string,
  version = "",
  shown: NoteShown | null = null,
) {
  const stored = draftStored(id, version);
  if (!stored) return;
  noteSaved(stored.id);
  // The library's copy waits: writing it here re-renders the page under the
  // editor, and the editor loses the caret (the slash menu never opens after a
  // save). It lands when the page is left.
  if (pendingPreview?.id !== stored.id) applyPreview();
  pendingPreview = {
    id: stored.id,
    title: stored.title,
    updatedAt: new Date().toISOString(),
    version,
    ...(shown && {
      preview: shown.preview,
      wordless: shown.wordless,
      links: shown.links,
    }),
  };
  if (stored.id === selectedId()) {
    if (readyVersion(id) !== null) notePage.set({ at: "ready", id, version });
    savedBody = stored.body;
    savedTitle = stored.title;
    // Typed again while the save was on its way: that text is newer than the
    // one the Engine stored, so it goes out as the next save.
    if (hasOwnText(id)) scheduleSave();
    else dirty.set(false);
  } else {
    // The page was left before the answer came: nothing to wait for.
    applyPreview();
  }
  sendKeptDrafts();
}

/// The save did not reach the Engine: the text stays marked unsaved, and the
/// banner's retry sends it again.
export function failNoteSave(id: string | null) {
  draftFailed(id);
}

/// Sends the failed save again; the retry on the notes banner calls this.
export function retryNoteSave() {
  flushNotes();
}

/// What a refused delete says, until it is read.
const notice = signal<string | null>(null);

/// The host did not write what it was sent, and says why.
export function refuseNoteWrite(event: {
  id: string;
  reason: "changed" | "deleted" | "failed" | "kept" | "not-created";
  note?: NoteRow | null;
}) {
  if (event.reason === "failed") draftFailed(event.id);
  else if (event.reason === "not-created") {
    openingNew = false;
    separate = null;
  } else if (event.reason === "kept") {
    const theirs = event.note;
    if (theirs)
      notes.set([
        theirs,
        ...notes().filter((note) => text(note.id) !== event.id),
      ]);
    notice.set(
      `Заметку «${noteLabel(event.note?.title ?? "")}» изменили в другом месте, она не удалена. Прочитайте новую версию и, если она не нужна, удалите ещё раз.`,
    );
  } else {
    draftRefused(event.id, event.note ?? null);
    sendKeptDrafts();
  }
}

/// The refused text's way out: what the note says now takes the page. The text
/// is let go only once there is another to put in its place.
function takeTheirs(id: string) {
  if (selectedId() !== id || !troubledDraft(id)?.trouble?.theirs) {
    dropMine(id);
    if (selectedId() === id) closeNote();
    return;
  }
  const mine = JSON.stringify(currentDoc());
  if (notice() === READ_FAILED) notice.set(null);
  askBody(id, ({ note, failed }) => {
    if (!troubledDraft(id)) return;
    if (failed) {
      notice.set(READ_FAILED);
      return;
    }
    // Typed after the press: that text was not the one given up.
    if (selectedId() === id && JSON.stringify(currentDoc()) !== mine) return;
    batch(() => {
      dropMine(id);
      if (selectedId() !== id) return;
      if (note) reopen(note);
      else closeNote();
    });
  });
}

/// Lets the refused text go; the library shows what the note says now.
function dropMine(id: string) {
  const theirs = troubledDraft(id)?.trouble?.theirs ?? null;
  dropDraft(id);
  if (theirs)
    notes.set(notes().map((note) => (text(note.id) === id ? theirs : note)));
  if (selectedId() !== id) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  dirty.set(false);
}

/// The refused text on its way to a note of its own. It stays kept under the
/// old note until the new one exists.
let separate: { id: string; body: string; title: string } | null = null;

function keepMine(id: string) {
  if (separate || openingNew) return;
  if (selectedId() === id) flushSave();
  const draft = troubledDraft(id);
  if (!draft) return;
  separate = { id, body: draft.body, title: draft.title };
  sendAddressed(
    draft.doc,
    (doc) => commands.create(draft.title, doc),
    notice.set,
  );
}

/// The note the refused text was put in is there: the text has left the old
/// one, and what was typed meanwhile follows it.
function settleSeparate(note: NoteBody): boolean {
  const from = separate;
  if (!from) return false;
  separate = null;
  if (selectedId() === from.id) flushSave();
  const draft = unsavedDraft(from.id);
  dropMine(from.id);
  if (draft && (draft.body !== from.body || draft.title !== from.title))
    submitDraft({
      ...draft,
      id: text(note.id),
      version: text(note.version ?? ""),
    });
  openWhole(note);
  return true;
}

function applyPreview() {
  if (!pendingPreview) return;
  const { id, ...saved } = pendingPreview;
  pendingPreview = null;
  notes.set(
    notes().map((item) =>
      text(item.id) === id ? { ...item, ...saved } : item,
    ),
  );
}

export function createNote() {
  if (separate) return;
  flushSave();
  applyPreview();
  openingNew = true;
  commands.create("", null);
}

/// Back to the library: the page is one screen, so leaving it is a step back.
function closeNote() {
  leaveOpenNote();
  cancelOpening();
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

/// The open note comes without its document: its editor has a newer one.
type ExportedNote = NoteRow & Partial<Pick<NoteBody, "doc" | "text">>;

/// Hands over a note with its text: the page's own is here already.
function withBody(row: NoteRow, then: (note: ExportedNote) => void) {
  const id = text(row.id);
  if (readyVersion(id) !== null) then(row);
  else
    askBody(id, ({ note }) => (note ? then(note) : sayOfExport(READ_FAILED)));
}

/// The open note is read from its editor, which is ahead of the library until
/// the save comes back; any other one is as the library has it.
function noteForExport(note: ExportedNote) {
  const open = readyVersion(text(note.id)) !== null;
  // Its text is all there is of such a note, and an empty page is not it.
  const words = open
    ? unreadableText()
    : note.unreadable
      ? (note.text ?? "")
      : null;
  if (words !== null)
    return {
      title: noteLabel(note.title),
      doc: docOf(
        words
          .split("\n")
          .filter((line) => line.trim())
          .map((line) => ({
            type: "paragraph",
            content: [{ type: "text", text: line }],
          })),
      ),
    };
  return {
    title: noteLabel(open ? openNoteTitle() : note.title),
    doc: open ? currentDoc() : mentionsFromLinks(documentOf(note.doc)),
  };
}

function exportNotePdf(note: ExportedNote) {
  const { title, doc } = noteForExport(note);
  commands.exportPdf?.(title, mentionsToWords(doc));
}

/// The file is the note's text alone: its name is the file's own.
function exportNoteMarkdown(note: ExportedNote) {
  const { title, doc } = noteForExport(note);
  let body: string;
  try {
    body = markdownOf(mentionsToWords(doc));
  } catch (error) {
    confirmNoteExport({ error: String(error) });
    return;
  }
  commands.exportMarkdown?.(title, `${body.trim()}\n`);
}

function copyNoteMarkdown(note: ExportedNote) {
  const { title, doc } = noteForExport(note);
  let body: string;
  try {
    body = markdownOf(mentionsToWords(doc));
  } catch (error) {
    confirmNoteExport({ error: String(error) });
    return;
  }
  const heading = title.trim() ? `# ${title.trim()}\n\n` : "";
  void Clipboard.writeText(`${heading}${body.trim()}\n`);
}

/// What can be done with a note wherever it is named: under the three dots, in
/// the sidebar and in the library. `onDeleted` is for a place that holds more
/// than the note itself, as its tab.
export function noteMenu(id: string, onDeleted?: () => void): NativeMenuItem[] {
  const note = notes().find((item) => text(item.id) === id);
  if (!note) return [];
  const exportItems: NativeMenuItem[] = isMobile()
    ? [
        {
          label: "Скопировать Markdown",
          icon: "copy",
          onSelect: () => withBody(note, copyNoteMarkdown),
        },
      ]
    : [
        {
          label: "Экспорт в PDF",
          icon: "pdf",
          onSelect: () => withBody(note, exportNotePdf),
        },
        {
          label: "Экспорт в Markdown",
          icon: "code",
          onSelect: () => withBody(note, exportNoteMarkdown),
        },
      ];
  return [
    ...exportItems,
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
  sayOfExport(event.error ? "Не удалось сохранить файл" : "Файл сохранён");
}

function sayOfExport(words: string) {
  exportStatus.set(words);
  if (exportStatusTimer) clearTimeout(exportStatusTimer);
  exportStatusTimer = setTimeout(() => exportStatus.set(null), 4000);
}

/// Puts the caret in the open note's own name, where a document is renamed:
/// the tab's "Переименовать" goes here. The page mounts in the frame the tab
/// brings it in, so the name may not be there yet and this is asked again.
export function requestNoteTitleFocus() {
  const tryFocus = (tries: number) => {
    // The name on the page is the previous note's, or its text is on the way.
    if (opening() || pageWait() === "loading") {
      setTimeout(() => tryFocus(tries), 16);
      return;
    }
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
function deleteNote(note: NoteRow) {
  const id = text(note.id);
  const version = readyVersion(id) ?? text(note.version ?? "");
  if (text(opening()?.id) === id) cancelOpening();
  if (selectedId() === id) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    dirty.set(false);
    closeNote();
  }
  dropDraft(id);
  notes.set(notes().filter((item) => text(item.id) !== id));
  forgetRecent("note", id);
  commands.remove(id, version);
}

/// The notes screen has two faces: the library of cards, and the note itself.
/// Picking a card opens the note across the content's whole width.
export function NotesPage(props: {
  colors: ThemeColors;
  dark: boolean;
  titlebarInset: number;
  mobile?: boolean;
  onBack?: () => void;
  /// The Engine's own Russian text while notes cannot be read or written.
  error?: () => string | null;
  onRetry?: () => void;
}) {
  mobileMode.set(Boolean(props.mobile));
  askForNotes();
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
      <NoteTroubleBanner
        draft={() => troubledDraft(selectedId())}
        colors={props.colors}
        onTakeTheirs={() => {
          const draft = troubledDraft(selectedId());
          if (draft) takeTheirs(draft.id);
        }}
        onKeepMine={() => {
          const draft = troubledDraft(selectedId());
          if (draft) keepMine(draft.id);
        }}
      />
      <NoteNotice
        message={notice}
        colors={props.colors}
        onClose={() => notice.set(null)}
      />
      {noteShown() ? (
        <Each
          of={[{ id: selectedId() ?? "" }]}
          key={((row: { id: string }) => row.id) as any}
        >
          {(row) => <NoteView colors={props.colors} dark={props.dark} />}
        </Each>
      ) : (
        <LibraryView
          colors={props.colors}
          dark={props.dark}
          onBack={props.onBack}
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
const libraryQuery = signal("");
const libraryNeedle = () => libraryQuery().trim().toLowerCase();
const librarySearch = noteSearch();
const librarySearchOpen = signal(false);
const librarySort = signal<LibrarySort>("updated-desc");
const libraryFilter = signal<LibraryFilter>("all");

const library = libraryRows({
  notes,
  sort: librarySort,
  filter: libraryFilter,
  found: librarySearch.found,
});
const firstOnes = firstRows(notes);
/// A search or a filter picks from the whole library, so it waits for it.
const narrowed = () => libraryNeedle() !== "" || libraryFilter() !== "all";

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
  engineError?: () => string | null;
}) {
  const colors = props.colors;
  const waits = () => loading();
  /// Only the usual order can be told from the top of the library.
  const early = () =>
    librarySort() === "updated-desc" && firstOnes().length > 0;
  const items = () => (loading() ? firstOnes() : library.rows());
  /// What the page is, as a value of its own: the rows change under a list that
  /// stays, and with it the place it was scrolled to.
  const face = computed(() => {
    if (waits() && narrowed()) return "wait";
    if (waits() && !early()) return "skeleton";
    if (items().length === 0) return "empty";
    // Another search, filter or order starts a list from its top.
    return `rows ${librarySort()} ${libraryFilter()} ${libraryNeedle()}`;
  });
  library.open();
  // Asked again when the library changes: the answer is about the notes it had.
  effect(() => {
    notes();
    librarySearch.ask(loading() ? "" : libraryNeedle());
  });
  return (
    <View
      class="relative min-h-0 flex-1 flex-col"
      // Clear of the bar's band. The sheet runs to the window's top under a
      // bar that keeps its own controls and its drag area floating over the
      // sheet, so a row inside the band never answers a press: the page's
      // own rows start below the band, where the press reaches them.
      style={{
        paddingTop: isMobile()
          ? 0
          : Math.max(0, TITLEBAR_HEIGHT - pageTopInset()),
      }}
    >
      {isMobile() ? (
        <View
          class="shrink-0 flex-row items-center"
          style={{
            height: 52,
            paddingLeft: 18,
            paddingRight: 10,
            gap: 6,
            borderBottomWidth: 1,
            borderColor: colorAlpha(
              colors.foreground,
              props.dark ? 0.09 : 0.08,
            ),
          }}
        >
          {props.onBack ? (
            <View
              onPress={props.onBack}
              role="button"
              accessibilityLabel="Назад"
              class="items-center justify-center"
              style={{ width: 32, height: 36, cursor: "pointer" }}
            >
              <Glyph name="arrowLeft" size={18} color={colors.muted} />
            </View>
          ) : null}
          <Text
            class="text-[20px] font-semibold"
            style={{ color: colors.foreground, letterSpacing: -0.4 }}
          >
            Заметки
          </Text>
          <View
            style={{
              paddingLeft: 7,
              paddingRight: 7,
              paddingTop: 2,
              paddingBottom: 2,
              borderRadius: 6,
              backgroundColor: colorAlpha(
                colors.foreground,
                props.dark ? 0.07 : 0.045,
              ),
            }}
          >
            <Text
              style={{
                fontFamily: MONO,
                fontSize: 11.5,
                fontWeight: 500,
                color: colors.muted,
              }}
            >
              {String(items().length)}
            </Text>
          </View>
          <View class="flex-1" />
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
      ) : (
        <>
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
          <View
            class="items-center"
            style={{ paddingTop: 10, paddingBottom: 6 }}
          >
            <Text
              style={{
                color: colors.foreground,
                fontSize: 20,
                fontWeight: 600,
              }}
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
        </>
      )}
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
        style={{ pointerEvents: "auto" }}
        onLayout={(event) => {
          const w = event.bounds.size.width;
          const next = w > 0 ? w < COMPACT_LIBRARY : null;
          if (compactGrid() !== next) compactGrid.set(next);
        }}
      >
        {face() === "wait" ? (
          <Text
            class="text-center text-[14px]"
            style={{ color: colors.muted, paddingTop: 96 }}
          >
            {NOTES_LOADING}
          </Text>
        ) : face() === "skeleton" ? (
          compact() ? (
            <ListSkeleton colors={colors} dark={props.dark} />
          ) : (
            <TableSkeleton colors={colors} dark={props.dark} />
          )
        ) : face() === "empty" ? (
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
          libraryList(items, colors, props.dark)
        ) : (
          libraryTable(items, colors, props.dark)
        )}
      </View>
      {/* Out of the header and over the page: the one thing the library always
        offers stays within reach of the thumb and of the last row. On mobile
        the floating Liquid Glass dock owns the contextual `+` button beside it,
        so we avoid double floating buttons. */}
      {!isMobile() && (
        <View
          onPress={() => createNote()}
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
      )}
    </View>
  );
}

/// The row's own menu: what a note offers anywhere, and its name, without
/// opening it first.
function openNoteMenu(
  note: NoteRow,
  event: { pagePosition: { x: number; y: number } },
) {
  // Until the library has come its rows only open.
  if (loading()) return;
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

/// A row the pointer rests on, or goes down on, is read before it is opened.
/// The open note and one with text of the person's own have nothing to read.
const readsAhead = (note: () => NoteRow) => {
  const wanted = (then: (id: string) => void) => () => {
    const id = text(note().id);
    if (id !== selectedId() && !unsavedDraft(id)) then(id);
  };
  return {
    onMouseEnter: wanted(hoverRow),
    onMouseLeave: leaveRow,
    onPressDown: wanted(readAhead),
  };
};

/// The library as a table, the way Notion shows a database: a header of column
/// names that stays put, then one row per note. The name column takes the
/// room that is left; the dates are properties of a fixed width.
/// The rows go through a virtualized list, as the cards did: a library
/// of ten thousand notes draws the rows that are in view and no others.
function libraryTable(
  items: () => readonly NoteRow[],
  colors: ThemeColors,
  dark: boolean,
) {
  const wash = surfaceWash(dark, 0.07);
  /// No icons anywhere in the table: the header's labels and the rows' texts
  /// start on one clean left line, and each date sits under its column's name.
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
      <TableHead colors={colors} />
      <List
        each={items()}
        keyExtractor={(note: NoteRow) => "note:" + text(note.id)}
        estimatedItemSize={TABLE_ROW_H}
        testID="notes-table"
        class="min-h-0 flex-1"
        contentStyle={{ paddingBottom: LIBRARY_BOTTOM }}
      >
        {(note: () => NoteRow) => {
          // The list reuses a row for another note as it scrolls, so the note
          // is read where it is drawn, never once for the row.
          const title = () => noteLabel(note().title);
          return (
            <View
              {...readsAhead(note)}
              onPress={() => select(note())}
              onContextMenu={(event: {
                pagePosition: { x: number; y: number };
              }) => openNoteMenu(note(), event)}
              role="button"
              accessibilityLabel={title()}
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
                {title()}
              </Text>
              {dateCell(note().updatedAt)}
              {dateCell(note().createdAt)}
            </View>
          );
        }}
      </List>
    </View>
  );
}

/// The library on a phone: one row per note, its title and the first line of
/// the text. Rows go through the same virtualized list as the table.
function libraryList(
  items: () => readonly NoteRow[],
  colors: ThemeColors,
  dark: boolean,
) {
  const wash = surfaceWash(dark, 0.07);
  if (isMobile()) {
    const hairline = colorAlpha(colors.foreground, dark ? 0.09 : 0.08);
    const badgeFill = colorAlpha(colors.foreground, dark ? 0.07 : 0.045);
    return (
      <List
        each={items()}
        keyExtractor={(note: NoteRow) => "note:" + text(note.id)}
        estimatedItemSize={76}
        class="min-h-0 flex-1"
        contentStyle={{
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 12,
          paddingBottom: 112,
        }}
      >
        {(note: () => NoteRow) => {
          const title = () => noteLabel(note().title);
          return (
            <View
              {...readsAhead(note)}
              class="flex-row items-center"
              style={{
                marginBottom: 8,
                borderRadius: 13,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: hairline,
                backgroundColor: colors.card,
              }}
            >
              <View
                onPress={() => select(note())}
                onLongPress={(event) => openNoteMenu(note(), event)}
                role="button"
                accessibilityLabel={title()}
                activeStyle={{ transform: [{ scale: 0.985 }], opacity: 0.88 }}
                class="min-w-0 flex-1 flex-row items-center"
                style={{
                  paddingLeft: 12,
                  paddingRight: 6,
                  paddingTop: 11,
                  paddingBottom: 11,
                  gap: 11,
                  transitionProperty: "transform, opacity",
                  transitionTimingFunction: "spring(460, 32)",
                  cursor: "pointer",
                }}
              >
                <View
                  class="shrink-0 items-center justify-center"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9,
                    backgroundColor: badgeFill,
                  }}
                >
                  <Glyph name="note" size={16} color={colors.muted} />
                </View>
                <View class="min-w-0 flex-1" style={{ gap: 2 }}>
                  <View class="flex-row items-center" style={{ gap: 8 }}>
                    <Text
                      class="min-w-0 flex-1 truncate text-[15px] font-semibold"
                      style={{ color: colors.foreground }}
                    >
                      {title()}
                    </Text>
                    <Text
                      class="shrink-0"
                      style={{
                        fontFamily: MONO,
                        fontSize: 11,
                        color: colorAlpha(colors.muted, 0.78),
                      }}
                    >
                      {stamp(note().updatedAt)}
                    </Text>
                  </View>
                  <Text
                    class="truncate text-[13.5px]"
                    style={{ color: colors.muted }}
                  >
                    {listLine(note())}
                  </Text>
                </View>
              </View>
              <View
                onPress={(event) => openNoteMenu(note(), event)}
                role="button"
                accessibilityLabel={`Меню: ${title()}`}
                class="items-center justify-center"
                activeStyle={{ backgroundColor: wash }}
                style={{
                  width: 36,
                  height: 44,
                  marginRight: 4,
                  borderRadius: 10,
                  cursor: "pointer",
                }}
              >
                <Glyph name="more" size={16} color={colors.muted} />
              </View>
            </View>
          );
        }}
      </List>
    );
  }
  return (
    <List
      each={items()}
      keyExtractor={(note: NoteRow) => "note:" + text(note.id)}
      estimatedItemSize={LIST_ROW_H}
      class="min-h-0 flex-1"
      contentStyle={{
        paddingLeft: LIBRARY_LIST_PAD,
        paddingRight: LIBRARY_LIST_PAD,
        paddingTop: LIBRARY_LIST_PAD,
        paddingBottom: LIBRARY_BOTTOM,
      }}
    >
      {(note: () => NoteRow) => {
        const title = () => noteLabel(note().title);
        return (
          <View
            {...readsAhead(note)}
            class="flex-row items-center"
            style={{
              marginBottom: 8,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
            }}
          >
            <View
              onPress={() => select(note())}
              onLongPress={(event) => openNoteMenu(note(), event)}
              role="button"
              accessibilityLabel={title()}
              hoverStyle={{ backgroundColor: wash }}
              activeStyle={{ backgroundColor: wash }}
              class="min-w-0 flex-1"
              style={{
                paddingLeft: 14,
                paddingRight: 8,
                paddingTop: 12,
                paddingBottom: 12,
                gap: 3,
                borderRadius: 16,
                cursor: "pointer",
              }}
            >
              <Text
                class="truncate text-[16px] font-semibold"
                style={{ color: colors.foreground }}
              >
                {title()}
              </Text>
              <Text
                class="truncate text-[14px]"
                style={{ color: colors.muted }}
              >
                {listLine(note())}
              </Text>
              <Text
                class="text-[12px]"
                style={{ color: colorAlpha(colors.muted, 0.85) }}
              >
                {stamp(note().updatedAt)}
              </Text>
            </View>
            <View
              onPress={(event) => openNoteMenu(note(), event)}
              role="button"
              accessibilityLabel={`Меню: ${title()}`}
              class="items-center justify-center"
              style={{
                width: 40,
                height: 44,
                marginRight: 4,
                borderRadius: 10,
                cursor: "pointer",
              }}
            >
              <Glyph name="more" size={18} color={colors.muted} />
            </View>
          </View>
        );
      }}
    </List>
  );
}

const WORDLESS: Record<NoteContent, string> = {
  empty: "Пустая заметка",
  table: "Таблица",
  picture: "Картинка",
  voice: "Голосовая запись",
  other: "Без текста",
};

/// The first line of a note's text, as the phone's list shows it.
export function listLine(row: NoteRow): string {
  return row.preview || WORDLESS[row.wordless ?? "other"];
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
        onSelectionChange={({ selection }) => {
          watchPictureCopy(seg.session);
          syncOutlineFromCaret(props.id, selection.from);
        }}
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
        keepOffPictures(seg.session, selection);
        watchPictureCopy(seg.session);
        scheduleCaretOutline(props.id, selection.from);
      }}
      pasteMaxSize={MAX_PICTURE}
      onPasteFiles={(event) => {
        void pastePictures(event.paste, pictureTarget(seg.session), notice.set);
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
        keyboardDismissMode={isMobile() ? "interactive" : undefined}
        // No bar: the rail says where the reader is, and a second indicator down
        // the page's edge only competes with it.
        scrollbar={false}
        class="min-h-0 flex-1"
        contentStyle={{
          paddingTop: noteTopPad(),
          paddingBottom: isMobile() && keyboardFrame().height > 0 ? 48 : 0,
          paddingLeft: pagePad(),
          paddingRight: pagePad(),
          flexGrow: 1,
          minHeight:
            pageTall() +
            (mentionsOpen() ? mentionsRoom() - mentionsRoom(false) : 0),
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
          class="shrink-0"
          style={{ flexGrow: 1, minHeight: NOTE_TAIL }}
        />
        {mentionsRoom() > 0 && (
          <Mentions colors={props.colors} dark={props.dark} pad={0} />
        )}
      </Scroll>
    </View>
  );
}

/// The keyboard the list keeps while it is open: invisible, takes no presses,
/// and does not type, so every key reaches the keymap.
function onPageSpacePress() {
  if (pickerOpen()) {
    closePicker();
    focusCaret();
    return;
  }
  // In a split note, side margins, gaps between cards, and code headers sit
  // inside this wrapper: only the empty tail below the last block belongs to
  // the end of the note, not every stray tap on the sheet.
  if (split) return;
  caretToEnd();
}

function NoteView(props: { colors: ThemeColors; dark: boolean }) {
  useHiddenScrollbar();
  bindMentionColors(
    () => props.colors,
    () => props.dark,
  );
  bindPictureRoom(() => pieceWidth(pageRoom()), pageRoom);
  const wash = surfaceWash(props.dark, 0.07);
  const id = selectedId() ?? "";
  // The session is a plain module variable: a reload of the module drops it,
  // while the chosen note stays. Open the note again instead of a blank page.
  if (id && !editor && unreadableText() === null && !pageWait()) rereadPage();
  // A theme switch repaints the code: the colours are picked for the surface.
  effect(() => {
    if (paintedDark === props.dark) return;
    paintedDark = props.dark;
    queueMicrotask(paintCode);
  });
  // On phones, keep the active caret above the software keyboard once the
  // viewport shrinks for it.
  if (isMobile()) {
    effect(() => {
      const kb = keyboardFrame().height;
      if (kb > 0 && editor && bodyFocused) {
        setTimeout(() => {
          editor?.run(scrollIntoView());
        }, 80);
      }
    });
  }
  // No entrance motion on the page: the note's name and its text are native
  // editors, and a translate or an opacity over them is composited once, at
  // the frame the motion starts — the text stays drawn those few pixels up,
  // and the page's clip then shaves the top of its first line.
  return (
    <View class="min-h-0 flex-1 flex-col">
      {compact() && (
        <MobileNoteBar
          title={openNoteTitle}
          scrolled={() => noteScrollY() > 72}
          colors={() => props.colors}
          onBack={closeOpenNote}
          onMenu={(at) => popupNativeMenu(noteMenu(selectedId() ?? ""), at)}
        />
      )}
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
            onContextMenu={pictureCopyMenu(
              (live) =>
                editorVersion() >= 0 &&
                (live === editor ||
                  segments.some((seg) => seg.session === live)),
              markdownOf,
              htmlOf,
            )}
            testID="note-page-space"
          >
            {pageWait() ? (
              <NoteWait
                at={pageWait}
                title={draftTitle}
                shape={pageShape}
                colors={props.colors}
                dark={props.dark}
                onRetry={rereadPage}
              />
            ) : unreadableText() !== null ? (
              <UnreadableNote
                title={draftTitle}
                text={() => unreadableText() ?? ""}
                pad={pagePad}
                colors={props.colors}
              />
            ) : codeLayout() ? (
              <SplitNote colors={props.colors} dark={props.dark} wash={wash} />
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
                        if (ref) takeCarriedCaret(ref);
                      }}
                      onFocus={() => {
                        bodyFocused = true;
                        if (isMobile()) {
                          mobileBodyFocused.set(true);
                          setTimeout(() => {
                            editor?.run(scrollIntoView());
                          }, 120);
                        }
                      }}
                      onBlur={() => {
                        bodyFocused = false;
                        if (isMobile()) mobileBodyFocused.set(false);
                      }}
                      class="min-h-0 flex-1"
                      classes={NOTE_CLASSES}
                      onChange={() => {
                        if (editor && !split) {
                          singleBodyEmpty.set(editor.getText().length === 0);
                        }
                      }}
                      // One box of no height: the layer takes one child, and a
                      // box over the text would take the text's presses.
                      contentLayer={
                        <View
                          class="absolute left-0 right-0 top-0"
                          style={{ height: 0 }}
                        >
                          <View
                            class="absolute left-0 right-0"
                            style={{
                              top: noteTopPad(),
                              pointerEvents: "box-none",
                            }}
                          >
                            <NoteTitle colors={props.colors} pad />
                          </View>
                          {mentionsRoom() > 0 && (
                            <View
                              class="absolute left-0 right-0"
                              style={{ top: mentionsTop() }}
                            >
                              <Mentions
                                colors={props.colors}
                                dark={props.dark}
                                pad={pagePad()}
                              />
                            </View>
                          )}
                        </View>
                      }
                      onContentSizeChange={({ contentSize }) =>
                        textTall.set(contentSize.height)
                      }
                      placeholder={NOTE_PLACEHOLDER}
                      accessibilityLabel="Текст заметки"
                      autoCorrect={isMobile()}
                      autoCapitalize={isMobile() ? "sentences" : "none"}
                      scrollMargin={{
                        top: compact() ? 16 : PAGE_BAR_HEIGHT,
                        bottom: isMobile() ? 56 : 0,
                      }}
                      onScroll={({ offset }) => noteScrollY.set(offset.y)}
                      onSelectionChange={({ selection }) => {
                        if (editor && !split) {
                          drawBlockPlates(editor, selection, singlePaintRevs);
                          keepOffPictures(editor, selection);
                          watchPictureCopy(editor);
                        }
                        scheduleCaretOutline(null, selection.from);
                      }}
                      pasteMaxSize={MAX_PICTURE}
                      onPasteFiles={(event) => {
                        void pastePictures(
                          event.paste,
                          pictureTarget(editor as RichEditorSession),
                          notice.set,
                        );
                      }}
                      styles={platedStyles(
                        noteStyles(
                          props.colors,
                          props.dark,
                          pagePad(),
                          false,
                          textTop(),
                          singleBodyEmpty(),
                          mentionsTail(),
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
            {pickerOpen() && <NotePicker colors={props.colors} />}
            {linkFieldOpen() && <LinkField colors={props.colors} />}
          </View>
        </View>
        {!compact() && (
          <NoteTitlebar
            title={openNoteTitle}
            nameTop={noteTopPad}
            nameHeight={() => titleHeight() - propertiesHeight()}
            status={exportStatus}
            colors={props.colors}
            dark={props.dark}
            onRename={renameOpenNote}
            menu={() => noteMenu(selectedId() ?? "")}
          />
        )}
        {!isMobile() && (
          <NotesOutlineRail
            marks={outline}
            activePos={activeOutlinePos}
            colors={props.colors}
            dark={props.dark}
            maxHeight={() => pageTall()}
            onHoverOpen={syncOutlineFromViewport}
            onSelect={jumpToOutline}
          />
        )}
      </View>
      {isMobile() && (mobileBodyFocused() || keyboardFrame().height > 0) && (
        <MobileFormatBar colors={() => props.colors} editor={() => editor} />
      )}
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
        minHeight: NOTE_TITLE_BLOCK + propertiesHeight(),
        marginLeft: props.pad ? pagePad() : 0,
        marginRight: props.pad ? pagePad() : 0,
        marginBottom: NOTE_TITLE_GAP,
      }}
    >
      <RichEditor
        editor={editor}
        placeholder={NOTE_TITLE_HINT}
        accessibilityLabel="Название заметки"
        onSelectionChange={() => watchPictureCopy(editor)}
        styles={titleStyles(props.colors, draftTitle().length === 0)}
        class="shrink-0"
      />
      <NoteProperties
        note={selected}
        colors={props.colors}
        dates={{ ru: stamp }}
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

function dropTitleEditor() {
  const previous = titleSession;
  titleSession = null;
  if (previous) {
    try {
      previous.dispose();
    } catch {
      /* already gone */
    }
  }
}

function buildTitleEditor(title: string) {
  titleHeight.set(NOTE_TITLE_BLOCK);
  dropTitleEditor();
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

/// Where a note's page has its parts, for the page shown before the text comes.
const pageShape = () => ({
  top: noteTopPad(),
  pad: pagePad(),
  titleBlock: NOTE_TITLE_BLOCK,
  titleGap: NOTE_TITLE_GAP + NOTE_TOP_PAD,
  properties: propertiesHeight(),
});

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
  if (isMobile()) return 8;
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
  tail = 0,
) {
  const key = `${tail}|${piece}|${dark}|${pad}|${topPad}|${empty}|${textSize()}|${codeSize()}|${colors.background}|${colors.foreground}|${colors.muted}|${colors.border}`;
  if (documentStylesCache?.key !== key) {
    documentStylesCache = {
      key,
      styles: documentStyles(colors, dark, pad, piece, topPad, empty, tail),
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
  tail = 0,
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
      // The empty tail, and the mentions that end the page.
      paddingBottom: piece ? 0 : tail + NOTE_TAIL,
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
      link: {
        color: colors.foreground,
        textDecorationLine: "underline",
        textDecorationColor: colorAlpha(colors.foreground, LINK_LINE),
        textDecorationThickness: LINK_THICKNESS,
      },
    },
  } as const;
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
