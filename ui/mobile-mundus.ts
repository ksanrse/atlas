import { isJournalVoice } from "./state";
import type { JournalEntry, JournalVoice, Note, Todo } from "./state";

/// Pure schema adapter between Mundus Core `core.note` (0.2.0) / `core.task`
/// (0.2.0) objects and Atlas UI state. Matches `src/store/{types,notes,journal,mapping}.rs`.

export const NOTE_TYPE = "core.note";
export const NOTE_VERSION = "0.2.0";
export const LEGACY_JOURNAL_TYPE = "com.mundus.atlas.journal";
export const TASK_TYPE = "core.task";
export const TASK_VERSION = "0.2.0";
export const LEGACY_TASK_TYPE = "com.mundus.atlas.task";

export interface MundusObject {
  id: string;
  typeId: string;
  typeVersion: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  contentJson: Record<string, unknown>;
  propsJson: Record<string, unknown>;
}

function collectText(node: unknown, out: string[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectText(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.type === "hardBreak") {
    out.push("\n");
    return;
  }
  if (typeof obj.text === "string") {
    out.push(obj.text);
    return;
  }
  if (Array.isArray(obj.content)) {
    for (const child of obj.content) collectText(child, out);
    if (obj.type !== "text") out.push("\n");
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function isDocument(doc: Record<string, unknown>): boolean {
  return doc.type === "doc";
}

function isUnreadableNote(
  content: Record<string, unknown>,
  propDesc: string,
): boolean {
  const described = propDesc.trim().length > 0;
  if (isDocument(content)) {
    const blocks = content.content;
    const blank = !Array.isArray(blocks) || blocks.length === 0;
    return described && blank;
  }
  return described || Object.keys(content).length > 0;
}

function voiceOf(props: Record<string, unknown>): JournalVoice | undefined {
  const ext = asRecord(props.extensions);
  const candidate = props.voice ?? ext.voice;
  return isJournalVoice(candidate) ? candidate : undefined;
}

export function plainTextFromDoc(doc: unknown): string {
  const parts: string[] = [];
  collectText(doc, parts);
  return parts.join("").trimEnd();
}

export function docFromText(text: string): Record<string, unknown> {
  const content = text
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => ({
      type: "paragraph",
      content: [{ type: "text", text: line }],
    }));
  return { type: "doc", content };
}

function isDeleted(obj: MundusObject): boolean {
  return typeof obj.deletedAt === "string" && obj.deletedAt.length > 0;
}

function isJournalObject(obj: MundusObject): boolean {
  const props = asRecord(obj.propsJson);
  const ext = asRecord(props.extensions);
  return (
    obj.typeId === LEGACY_JOURNAL_TYPE ||
    props.kind === "journal" ||
    ext.entry_kind === "journal"
  );
}

export function splitNotesAndJournal(objects: MundusObject[]): {
  notes: Note[];
  entries: JournalEntry[];
} {
  const seen = new Set<string>();
  const notes: Note[] = [];
  const entries: JournalEntry[] = [];
  for (const obj of objects) {
    if (isDeleted(obj) || seen.has(obj.id)) continue;
    seen.add(obj.id);
    const props = asRecord(obj.propsJson);
    const content = asRecord(obj.contentJson);
    const contentText = plainTextFromDoc(content);
    const propDesc =
      typeof props.description === "string" ? props.description : "";
    const text = contentText.trim().length > 0 ? contentText : propDesc;
    if (isJournalObject(obj)) {
      const voice = voiceOf(props);
      entries.push({
        id: obj.id,
        text,
        createdAt: obj.createdAt,
        ...(voice ? { voice } : {}),
      });
    } else if (obj.typeId === NOTE_TYPE) {
      const unreadable = isUnreadableNote(content, propDesc);
      notes.push({
        id: obj.id,
        title: obj.title || "Без названия",
        doc: isDocument(content) ? content : docFromText(""),
        text,
        createdAt: obj.createdAt,
        updatedAt: obj.updatedAt,
        version: obj.updatedAt,
        ...(unreadable ? { unreadable: true } : {}),
      });
    }
  }
  entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { notes, entries };
}

export function readTasks(objects: MundusObject[]): Todo[] {
  const seen = new Set<string>();
  const items: Todo[] = [];
  for (const obj of objects) {
    if (isDeleted(obj) || seen.has(obj.id)) continue;
    seen.add(obj.id);
    const props = asRecord(obj.propsJson);
    const state = asRecord(props.state);
    items.push({
      id: obj.id,
      title: obj.title || "",
      is_completed: state.kind === "completed",
    });
  }
  return items;
}

export function toJournalObject(
  entry: JournalEntry,
  updatedAt: string,
): MundusObject {
  return {
    id: entry.id,
    typeId: NOTE_TYPE,
    typeVersion: NOTE_VERSION,
    title: "Запись",
    createdAt: entry.createdAt,
    updatedAt,
    deletedAt: null,
    contentJson: docFromText(entry.text),
    propsJson: {
      description: entry.text,
      kind: "journal",
      voice: entry.voice ?? null,
    },
  };
}

export function toNoteObject(note: Note): MundusObject {
  const body =
    note.doc &&
    typeof note.doc === "object" &&
    (note.doc as Record<string, unknown>).type === "doc"
      ? (note.doc as Record<string, unknown>)
      : docFromText(note.text ?? "");
  return {
    id: note.id,
    typeId: NOTE_TYPE,
    typeVersion: NOTE_VERSION,
    title: note.title.trim() || "Без названия",
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    deletedAt: null,
    contentJson: body,
    propsJson: {
      description: plainTextFromDoc(body),
      kind: "note",
    },
  };
}

export function toTaskObject(todo: Todo, now: string): MundusObject {
  return {
    id: todo.id,
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: todo.title,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    contentJson: { type: "doc", content: [] },
    propsJson: {
      state: {
        kind: todo.is_completed ? "completed" : "open",
        at: todo.is_completed ? now : null,
      },
      planning: { kind: "inbox", date: null, period: "any" },
      deadline: null,
      reminders: [],
      recurrence: null,
      priority: "none",
      checklist: [],
      extensions: {
        description: null,
        scheduled_date: null,
        sort_order: 0,
        status: todo.is_completed ? "completed" : "inbox",
      },
    },
  };
}
