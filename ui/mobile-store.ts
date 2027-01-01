import { signal, Storage } from "nsh";
import {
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
  initMobileEngine,
  isEngineActive,
} from "./mobile-sync";
import { bodiesFrom, bodyOf, rowOf, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import {
  addNote,
  bindNoteCommands,
  closeOpenNote,
  confirmNoteSave,
  failNoteSave,
  setNotes,
} from "./notes";
import { forgetRecent, loadRecent } from "./recent";
import type { JournalEntry, Note, Todo } from "./state";

const STORAGE_KEY = "mundus.atlas.mobile.v1";

export const entries = signal<JournalEntry[]>([]);
export const todos = signal<Todo[]>([]);
export const library = signal<Note[]>([]);

let saved = false;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

function uid(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 10);
  return `${prefix}:${Date.now().toString(36)}-${rand}`;
}

function doc(text: string, heading?: string) {
  const content: unknown[] = [];
  if (heading) {
    content.push({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: heading }],
    });
  }
  for (const line of text.split("\n")) {
    if (line.trim()) {
      content.push({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      });
    }
  }
  return { type: "doc", content };
}

function demoEntries(): JournalEntry[] {
  const day = (offset: number, hour: number) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  return [
    {
      id: "m-j1",
      text: "Утро началось с тишины. Разобрал входящие, выпил кофе, записал план на день.",
      createdAt: day(2, 8),
    },
    {
      id: "m-j2",
      text: "Долгий день: сводил макеты, спорил про отступы. В итоге оставил 16 на 24.",
      createdAt: day(1, 21),
    },
    {
      id: "m-j3",
      text: "Гулял два часа. Придумал, как сделать нативную навигацию на телефоне.",
      createdAt: day(0, 9),
    },
  ];
}

function demoNotes(): Note[] {
  const stamp = (offset: number) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    return date.toISOString();
  };
  return [
    {
      id: "m-n1",
      title: "Как устроены заметки",
      doc: doc(
        "Заметка живёт в Engine как объект core.note. Другие приложения видят те же заметки.\nТекст — документ, не Markdown. Внутри JSON, снаружи обычный вид.\nТаблицы, код и чек-листы разрешены.",
        "Заметки",
      ),
      text: "Заметки",
      createdAt: stamp(0),
      updatedAt: stamp(0),
    },
    {
      id: "m-n2",
      title: "Идеи",
      doc: doc(
        "быстрый поиск по заметкам\nсвязи между заметками\nэкспорт в папку .md\nсинхронизация с Mundus",
      ),
      text: "Идеи",
      createdAt: stamp(1),
      updatedAt: stamp(1),
    },
    {
      id: "m-n3",
      title: "Борщ",
      doc: doc(
        "Свёкла — 2 шт, капуста — 300 г, говядина — 500 г.\nСварить бульон, потушить свёклу с томатом, добавить капусту.\nДать настояться полчаса.",
        "Рецепт",
      ),
      text: "Борщ",
      createdAt: stamp(2),
      updatedAt: stamp(2),
    },
    {
      id: "m-n4",
      title: "План недели",
      doc: doc(
        "Разобрать входящие\nСвести макеты\nПроверить длинную заметку\nСозвон в четверг",
      ),
      text: "План недели",
      createdAt: stamp(3),
      updatedAt: stamp(3),
    },
  ];
}

function demoTodos(): Todo[] {
  return [
    { id: "m-t1", title: "Перечитать бриф по лендингу", is_completed: false },
    { id: "m-t2", title: "Созвон по дизайну", is_completed: false },
    { id: "m-t3", title: "Отправить инвойс клиенту", is_completed: false },
    { id: "m-t4", title: "Поливать цветы", is_completed: false },
    { id: "m-t5", title: "Утренняя планёрка", is_completed: true },
  ];
}

function readStored<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function persistLocal() {
  if (!saved || isEngineActive()) return;
  void Storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      entries: entries(),
      todos: todos(),
      notes: library(),
    }),
  );
}

async function loadFromEngine() {
  if (!isEngineActive()) return;
  const [noteReply, legacyJournalReply, taskReply, legacyTaskReply] =
    await Promise.all([
      engineCall<MundusObject[]>("objects.list", { typeId: NOTE_TYPE }),
      engineCall<MundusObject[]>("objects.list", {
        typeId: LEGACY_JOURNAL_TYPE,
      }),
      engineCall<MundusObject[]>("objects.list", { typeId: TASK_TYPE }),
      engineCall<MundusObject[]>("objects.list", { typeId: LEGACY_TASK_TYPE }),
    ]);
  if (noteReply.ok && Array.isArray(noteReply.data)) {
    const legacyJournal =
      legacyJournalReply.ok && Array.isArray(legacyJournalReply.data)
        ? legacyJournalReply.data
        : [];
    const split = splitNotesAndJournal([...noteReply.data, ...legacyJournal]);
    entries.set(split.entries);
    library.set(split.notes);
    setNotes(rowsOf(split.notes));
  }
  if (taskReply.ok && Array.isArray(taskReply.data)) {
    const legacyTasks =
      legacyTaskReply.ok && Array.isArray(legacyTaskReply.data)
        ? legacyTaskReply.data
        : [];
    todos.set(readTasks([...taskReply.data, ...legacyTasks]));
  }
}

function scheduleEngineReload() {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void loadFromEngine();
  }, 120);
}

function upsertObject(object: MundusObject) {
  if (!isEngineActive()) return;
  void engineCall("objects.upsert", { object });
}

function deleteObject(id: string) {
  if (!isEngineActive()) return;
  void engineCall("objects.delete", { id });
}

export function addJournalEntry(text: string) {
  const clean = text.trim();
  if (!clean) return;
  const now = new Date().toISOString();
  const entry: JournalEntry = {
    id: isEngineActive() ? uid("journal") : `m-j-${Date.now()}`,
    text: clean,
    createdAt: now,
  };
  entries.set([...entries(), entry]);
  if (isEngineActive()) {
    upsertObject(toJournalObject(entry, now));
  } else {
    persistLocal();
  }
}

export function updateJournalEntry(id: string, text: string) {
  const clean = text.trim();
  if (!clean) return;
  const now = new Date().toISOString();
  let updated: JournalEntry | null = null;
  entries.set(
    entries().map((entry) => {
      if (entry.id !== id) return entry;
      updated = { ...entry, text: clean };
      return updated;
    }),
  );
  if (isEngineActive() && updated) {
    upsertObject(toJournalObject(updated, now));
  } else {
    persistLocal();
  }
}

export function removeJournalEntry(id: string) {
  entries.set(entries().filter((entry) => entry.id !== id));
  if (isEngineActive()) {
    deleteObject(id);
  } else {
    persistLocal();
  }
}

export function addTodo(title: string) {
  const clean = title.trim();
  if (!clean) return;
  const now = new Date().toISOString();
  const todo: Todo = {
    id: isEngineActive() ? uid("task") : `m-t-${Date.now()}`,
    title: clean,
    is_completed: false,
  };
  todos.set([todo, ...todos()]);
  if (isEngineActive()) {
    upsertObject(toTaskObject(todo, now));
  } else {
    persistLocal();
  }
}

export function toggleTodo(id: string) {
  const now = new Date().toISOString();
  let toggled: Todo | null = null;
  todos.set(
    todos().map((todo) => {
      if (todo.id !== id) return todo;
      toggled = { ...todo, is_completed: !todo.is_completed };
      return toggled;
    }),
  );
  if (isEngineActive() && toggled) {
    upsertObject(toTaskObject(toggled, now));
  } else {
    persistLocal();
  }
}

export function removeTodo(id: string) {
  todos.set(todos().filter((todo) => todo.id !== id));
  if (isEngineActive()) {
    deleteObject(id);
  } else {
    persistLocal();
  }
}

export function resetMobileDemoData() {
  if (isEngineActive()) return;
  closeOpenNote();
  entries.set(demoEntries());
  todos.set(demoTodos());
  library.set(demoNotes());
  setNotes(rowsOf(library()));
  persistLocal();
}

export function initMobileStore() {
  bindNoteCommands({
    create(title: string, body: unknown) {
      const at = new Date().toISOString();
      const note: Note = {
        id: isEngineActive() ? uid("note") : `m-n-${Date.now()}`,
        title,
        doc: body,
        text: plainTextFromDoc(body) || title,
        createdAt: at,
        updatedAt: at,
        version: at,
      };
      library.set([note, ...library()]);
      addNote(bodyOf(note));
      if (isEngineActive()) {
        upsertObject(toNoteObject(note));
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
      if (isEngineActive()) {
        void engineCall<MundusObject>("objects.upsert", {
          object: toNoteObject(savedNote),
        }).then((reply) => {
          if (!reply.ok) {
            failNoteSave(id);
            return;
          }
          const version = reply.data?.updatedAt || savedNote.updatedAt;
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
      library.set(library().filter((note) => note.id !== id));
      setNotes(rowsOf(library()));
      forgetRecent("note", id);
      if (isEngineActive()) {
        deleteObject(id);
      } else {
        persistLocal();
      }
    },
    reload() {
      if (isEngineActive()) {
        void loadFromEngine();
      } else {
        setNotes(rowsOf(library()));
      }
    },
    read: bodiesFrom(library),
    search: searchIn(library),
  });

  loadRecent();
  void initMobileEngine(scheduleEngineReload).then((active) => {
    if (active) {
      void loadFromEngine();
      return;
    }
    if (engineAvailable()) {
      return;
    }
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
    });
  });
}
