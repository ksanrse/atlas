import { signal, Storage } from "nsh";
import {
  isMundusObject,
  LEGACY_JOURNAL_TYPE,
  LEGACY_TASK_TYPE,
  type MundusObject,
  NOTE_TYPE,
  plainTextFromDoc,
  readTasks,
  splitNotesAndJournal,
  TASK_TYPE,
  toJournalObject,
  toNoteObject,
  toTaskObject,
} from "./mobile-mundus";
import {
  engineAvailable,
  engineCall,
  type EngineReply,
  initMobileEngine,
  isEngineActive,
  syncError,
} from "./mobile-sync";
import {
  demoEntries,
  demoNotes,
  demoTodos,
  readStored,
  replaceKnownObjects,
  restoreItem,
  sameEntries,
  sameNotes,
  sameTodos,
} from "./mobile-store-data";
import { bodiesFrom, bodyOf, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import {
  addNote,
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  failNoteSave,
  setNotes,
  takeUnreadNotes,
} from "./notes";
import { forgetRecent, loadRecent } from "./recent";
import type { JournalEntry, Note, Todo } from "./state";

const STORAGE_KEY = "mundus.atlas.mobile.v1";

export interface MobileStorePorts {
  engineAvailable: () => boolean;
  isEngineActive: () => boolean;
  engineCall: typeof engineCall;
  initEngine: typeof initMobileEngine;
  syncError: () => string | null;
}

const defaultPorts: MobileStorePorts = {
  engineAvailable,
  isEngineActive,
  engineCall,
  initEngine: initMobileEngine,
  syncError,
};

let ports: MobileStorePorts = defaultPorts;

export function bindMobileStorePorts(next: MobileStorePorts) {
  ports = next;
}

export const entries = signal<JournalEntry[]>([]);
export const todos = signal<Todo[]>([]);
export const library = signal<Note[]>([]);
export const storeLoading = signal(true);
export const storeError = signal<string | null>(null);

let saved = false;
let storeMode: "pending" | "engine" | "demo" = "pending";
let loadingInFlight = false;
let reloadPending = false;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;
const knownNotes = new Map<string, MundusObject>();
const knownTasks = new Map<string, MundusObject>();

function uid(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 10);
  return `${prefix}:${Date.now().toString(36)}-${rand}`;
}

function persistLocal() {
  if (!saved || ports.isEngineActive()) return;
  void Storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      entries: entries(),
      todos: todos(),
      notes: library(),
    }),
  );
}

function reportError(message: string | null | undefined, fallback: string) {
  storeError.set(message && message.trim() ? message : fallback);
}

export async function loadFromEngine() {
  if (!ports.isEngineActive()) return;
  if (loadingInFlight) {
    reloadPending = true;
    return;
  }
  loadingInFlight = true;
  try {
    const call = ports.engineCall;
    const [noteReply, legacyJournalReply, taskReply, legacyTaskReply] =
      await Promise.all([
        call<MundusObject[]>("objects.list", { typeId: NOTE_TYPE }),
        call<MundusObject[]>("objects.list", { typeId: LEGACY_JOURNAL_TYPE }),
        call<MundusObject[]>("objects.list", { typeId: TASK_TYPE }),
        call<MundusObject[]>("objects.list", { typeId: LEGACY_TASK_TYPE }),
      ]);
    const errors: string[] = [];
    if (noteReply.ok && Array.isArray(noteReply.data)) {
      const legacy =
        legacyJournalReply.ok && Array.isArray(legacyJournalReply.data)
          ? legacyJournalReply.data
          : [];
      const merged = [...noteReply.data, ...legacy];
      replaceKnownObjects(knownNotes, merged);
      const split = splitNotesAndJournal(merged);
      if (!sameEntries(entries(), split.entries)) entries.set(split.entries);
      const notesChanged = !sameNotes(library(), split.notes);
      if (notesChanged) library.set(split.notes);
      if (storeLoading() || notesChanged) setNotes(rowsOf(split.notes));
    } else {
      errors.push(noteReply.error ?? "Не удалось загрузить заметки и дневник");
      takeUnreadNotes(rowsOf(library()));
    }
    if (taskReply.ok && Array.isArray(taskReply.data)) {
      const legacy =
        legacyTaskReply.ok && Array.isArray(legacyTaskReply.data)
          ? legacyTaskReply.data
          : [];
      const merged = [...taskReply.data, ...legacy];
      replaceKnownObjects(knownTasks, merged);
      const nextTodos = readTasks(merged);
      if (!sameTodos(todos(), nextTodos)) todos.set(nextTodos);
    } else {
      errors.push(taskReply.error ?? "Не удалось загрузить задачи");
    }
    if (errors.length > 0) storeError.set(errors.join(". "));
    else if (storeError() !== null) storeError.set(null);
  } finally {
    loadingInFlight = false;
    if (storeLoading()) storeLoading.set(false);
    if (reloadPending) {
      reloadPending = false;
      void loadFromEngine();
    }
  }
}

function scheduleEngineReload() {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void loadFromEngine();
  }, 120);
}

async function upsertObject(
  object: MundusObject,
  target: Map<string, MundusObject>,
  onError?: () => void,
): Promise<EngineReply<MundusObject>> {
  const reply = await ports.engineCall<MundusObject>("objects.upsert", {
    object,
  });
  if (!reply.ok) {
    reportError(reply.error, "Не удалось сохранить изменения");
    onError?.();
    return reply;
  }
  target.set(object.id, isMundusObject(reply.data) ? reply.data : object);
  if (storeError() !== null) storeError.set(null);
  return reply;
}

async function deleteObject(
  id: string,
  target: Map<string, MundusObject>,
  onError?: () => void,
): Promise<EngineReply> {
  const reply = await ports.engineCall("objects.delete", { id });
  if (!reply.ok) {
    reportError(reply.error, "Не удалось удалить запись");
    onError?.();
    return reply;
  }
  target.delete(id);
  if (storeError() !== null) storeError.set(null);
  return reply;
}

export function addJournalEntry(text: string) {
  const clean = text.trim();
  if (!clean) return;
  const now = new Date().toISOString();
  const entry: JournalEntry = {
    id: ports.isEngineActive() ? uid("journal") : `m-j-${Date.now()}`,
    text: clean,
    createdAt: now,
  };
  entries.set([...entries(), entry]);
  if (ports.isEngineActive()) {
    void upsertObject(toJournalObject(entry, now), knownNotes, () => {
      entries.set(entries().filter((item) => item.id !== entry.id));
    });
  } else {
    persistLocal();
  }
}

export function updateJournalEntry(id: string, text: string) {
  const clean = text.trim();
  if (!clean) return;
  const now = new Date().toISOString();
  let previous: JournalEntry | null = null;
  let updated: JournalEntry | null = null;
  entries.set(
    entries().map((entry) => {
      if (entry.id !== id) return entry;
      previous = entry;
      updated = { ...entry, text: clean };
      return updated;
    }),
  );
  if (ports.isEngineActive() && updated && previous) {
    const prevEntry = previous;
    const nextEntry = updated;
    void upsertObject(
      toJournalObject(nextEntry, now, knownNotes.get(id)),
      knownNotes,
      () => {
        entries.set(
          entries().map((item) => (item === nextEntry ? prevEntry : item)),
        );
      },
    );
  } else {
    persistLocal();
  }
}

export function removeJournalEntry(id: string) {
  const current = entries();
  const index = current.findIndex((entry) => entry.id === id);
  if (index === -1) return;
  const removed = current[index]!;
  entries.set(current.filter((entry) => entry.id !== id));
  if (ports.isEngineActive()) {
    void deleteObject(id, knownNotes, () => {
      entries.set(restoreItem(entries(), removed, index));
    });
  } else {
    persistLocal();
  }
}

export function addTodo(title: string) {
  const clean = title.trim();
  if (!clean) return;
  const now = new Date().toISOString();
  const todo: Todo = {
    id: ports.isEngineActive() ? uid("task") : `m-t-${Date.now()}`,
    title: clean,
    is_completed: false,
  };
  todos.set([todo, ...todos()]);
  if (ports.isEngineActive()) {
    void upsertObject(toTaskObject(todo, now), knownTasks, () => {
      todos.set(todos().filter((item) => item.id !== todo.id));
    });
  } else {
    persistLocal();
  }
}

export function toggleTodo(id: string) {
  const now = new Date().toISOString();
  let previous: Todo | null = null;
  let toggled: Todo | null = null;
  todos.set(
    todos().map((todo) => {
      if (todo.id !== id) return todo;
      previous = todo;
      toggled = { ...todo, is_completed: !todo.is_completed };
      return toggled;
    }),
  );
  if (ports.isEngineActive() && toggled && previous) {
    const prevTodo = previous;
    const nextTodo = toggled;
    void upsertObject(
      toTaskObject(nextTodo, now, knownTasks.get(id)),
      knownTasks,
      () => {
        todos.set(todos().map((item) => (item === nextTodo ? prevTodo : item)));
      },
    );
  } else {
    persistLocal();
  }
}

export function removeTodo(id: string) {
  const current = todos();
  const index = current.findIndex((todo) => todo.id === id);
  if (index === -1) return;
  const removed = current[index]!;
  todos.set(current.filter((todo) => todo.id !== id));
  if (ports.isEngineActive()) {
    void deleteObject(id, knownTasks, () => {
      todos.set(restoreItem(todos(), removed, index));
    });
  } else {
    persistLocal();
  }
}

export function resetMobileDemoData() {
  if (ports.isEngineActive()) return;
  closeOpenNote();
  entries.set(demoEntries());
  todos.set(demoTodos());
  library.set(demoNotes());
  setNotes(rowsOf(library()));
  persistLocal();
}

export function initMobileStore() {
  storeMode = "pending";
  storeLoading.set(true);
  storeError.set(null);
  knownNotes.clear();
  knownTasks.clear();

  bindNoteCommands({
    create(title: string, body: unknown) {
      const at = new Date().toISOString();
      const note: Note = {
        id: ports.isEngineActive() ? uid("note") : `m-n-${Date.now()}`,
        title,
        doc: body,
        text: plainTextFromDoc(body) || title,
        createdAt: at,
        updatedAt: at,
        version: at,
      };
      library.set([note, ...library()]);
      addNote(bodyOf(note));
      if (ports.isEngineActive()) {
        void upsertObject(toNoteObject(note), knownNotes, () => {
          library.set(library().filter((item) => item.id !== note.id));
          setNotes(rowsOf(library()));
        });
      } else {
        persistLocal();
      }
    },
    save(id: string, title: string, body: unknown) {
      const at = new Date().toISOString();
      let updated: Note | null = null;
      library.set(
        library().map((note) => {
          if (note.id !== id) return note;
          updated = {
            ...note,
            title,
            doc: body,
            text: plainTextFromDoc(body) || title,
            updatedAt: at,
            version: at,
          };
          return updated;
        }),
      );
      if (!updated) {
        failNoteSave(id);
        return;
      }
      const savedNote: Note = updated;
      const row = rowOf(savedNote);
      const shown = {
        preview: row.preview,
        wordless: row.wordless,
        links: row.links,
      };
      if (ports.isEngineActive()) {
        const object = toNoteObject(savedNote, knownNotes.get(id));
        void upsertObject(object, knownNotes, () => {
          failNoteSave(id);
        }).then((reply) => {
          if (!reply.ok) return;
          const version =
            (isMundusObject(reply.data) && reply.data.updatedAt) ||
            savedNote.updatedAt;
          if (version !== savedNote.updatedAt) {
            library.set(
              library().map((note) =>
                note.id === id
                  ? { ...note, updatedAt: version, version }
                  : note,
              ),
            );
          }
          confirmNoteSave(id, version, shown);
        });
      } else {
        persistLocal();
        confirmNoteSave(id, savedNote.updatedAt, shown);
      }
    },
    remove(id: string) {
      const current = library();
      const index = current.findIndex((note) => note.id === id);
      if (index === -1) return;
      const removed = current[index]!;
      library.set(current.filter((note) => note.id !== id));
      setNotes(rowsOf(library()));
      forgetRecent("note", id);
      if (ports.isEngineActive()) {
        void deleteObject(id, knownNotes, () => {
          library.set(restoreItem(library(), removed, index));
          setNotes(rowsOf(library()));
        });
      } else {
        persistLocal();
      }
    },
    reload() {
      if (ports.isEngineActive()) {
        void loadFromEngine();
      } else if (storeMode === "demo") {
        setNotes(rowsOf(library()));
      } else if (storeMode === "engine") {
        takeUnreadNotes(rowsOf(library()));
      }
    },
    read: bodiesFrom(library),
    search: searchIn(library),
  });

  loadRecent();
  void ports.initEngine(scheduleEngineReload).then((active) => {
    if (active) {
      storeMode = "engine";
      void loadFromEngine();
      return;
    }
    if (ports.engineAvailable()) {
      storeMode = "engine";
      reportError(ports.syncError(), "Не удалось открыть базу Mundus");
      storeLoading.set(false);
      takeUnreadNotes(rowsOf(library()));
      return;
    }
    storeMode = "demo";
    void Storage.getItem(STORAGE_KEY).then((raw) => {
      const stored = readStored<{
        entries?: JournalEntry[];
        todos?: Todo[];
        notes?: Note[];
      }>(raw);
      entries.set(stored?.entries ?? demoEntries());
      todos.set(stored?.todos ?? demoTodos());
      library.set(stored?.notes ?? demoNotes());
      setNotes(rowsOf(library()));
      saved = true;
      storeLoading.set(false);
    });
  });
}
