import { expect, test } from "nsh/test";
import {
  type MundusObject,
  NOTE_TYPE,
  NOTE_VERSION,
  TASK_TYPE,
  TASK_VERSION,
} from "./mobile-mundus";
import {
  addJournalEntry,
  addTodo,
  bindMobileStorePorts,
  entries,
  initMobileStore,
  library,
  loadFromEngine,
  removeJournalEntry,
  removeTodo,
  storeError,
  storeLoading,
  todos,
  toggleTodo,
  updateJournalEntry,
} from "./mobile-store";
import { shouldReloadOnResume, type EngineReply } from "./mobile-sync";

function flush() {
  return new Promise<void>((resolve) => setTimeout(resolve, 10));
}

function makeHarness() {
  entries.set([]);
  todos.set([]);
  library.set([]);
  const upserts: MundusObject[] = [];
  const deletes: string[] = [];
  const lists = new Map<string, MundusObject[]>();
  let failUpsert: string | null = null;
  let failDelete: string | null = null;
  let failListType: string | null = null;
  let active = true;
  let onDataChange: (() => void) | null = null;

  bindMobileStorePorts({
    engineAvailable: () => true,
    isEngineActive: () => active,
    syncError: () => null,
    initEngine: async (cb) => {
      onDataChange = cb;
      return active;
    },
    engineCall: async <T>(
      op: string,
      params: Record<string, unknown> = {},
    ): Promise<EngineReply<T>> => {
      if (op === "objects.list") {
        const typeId = String(params.typeId ?? "");
        if (failListType === typeId) {
          return {
            ok: false,
            data: null as T,
            error: `list failed: ${typeId}`,
          };
        }
        return {
          ok: true,
          data: (lists.get(typeId) ?? []) as T,
          error: null,
        };
      }
      if (op === "objects.upsert") {
        if (failUpsert) {
          return { ok: false, data: null as T, error: failUpsert };
        }
        upserts.push(params.object as MundusObject);
        return { ok: true, data: params.object as T, error: null };
      }
      if (op === "objects.delete") {
        if (failDelete) {
          return { ok: false, data: null as T, error: failDelete };
        }
        deletes.push(String(params.id ?? ""));
        return { ok: true, data: true as T, error: null };
      }
      return { ok: false, data: null as T, error: `unknown op: ${op}` };
    },
  });

  return {
    upserts,
    deletes,
    lists,
    setFailUpsert: (msg: string | null) => {
      failUpsert = msg;
    },
    setFailDelete: (msg: string | null) => {
      failDelete = msg;
    },
    setFailListType: (typeId: string | null) => {
      failListType = typeId;
    },
    getOnDataChange: () => onDataChange,
    setActive: (next: boolean) => {
      active = next;
    },
  };
}

test("toggleTodo and updateJournalEntry preserve desktop MundusObject fields", async () => {
  const h = makeHarness();
  const desktopTask: MundusObject = {
    id: "task:desk",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: "Сверстать экран",
    createdAt: "2026-05-01T08:00:00.000Z",
    updatedAt: "2026-05-02T08:00:00.000Z",
    deletedAt: null,
    contentJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Важная заметка" }],
        },
      ],
    },
    propsJson: {
      state: { kind: "open", at: null },
      planning: { kind: "date", date: "2026-05-20", period: "morning" },
      deadline: "2026-05-22",
      reminders: [{ at: "2026-05-20T07:00:00.000Z" }],
      recurrence: { freq: "daily" },
      priority: "high",
      checklist: [{ id: "1", text: "Проверить", done: false }],
      extensions: {
        description: "Важная заметка",
        scheduled_date: "2026-05-20",
        sort_order: 3,
        status: "todo",
        origin: "desktop",
      },
    },
  };
  const desktopJournal: MundusObject = {
    id: "journal:desk",
    typeId: NOTE_TYPE,
    typeVersion: NOTE_VERSION,
    title: "День",
    createdAt: "2026-05-01T09:00:00.000Z",
    updatedAt: "2026-05-01T09:00:00.000Z",
    deletedAt: null,
    contentJson: { type: "doc", content: [] },
    propsJson: {
      description: "Исходная запись",
      kind: "journal",
      voice: { durationMs: 4000, peaks: [0.3], data: "AA==" },
      extensions: { tag: "morning" },
    },
  };
  h.lists.set(TASK_TYPE, [desktopTask]);
  h.lists.set(NOTE_TYPE, [desktopJournal]);

  initMobileStore();
  await flush();

  expect(storeLoading()).toBe(false);
  expect(storeError()).toBe(null);

  toggleTodo("task:desk");
  updateJournalEntry("journal:desk", "Обновлённая запись");
  await flush();

  expect(h.upserts.length).toBe(2);
  const taskUpsert = h.upserts.find((o) => o.id === "task:desk")!;
  expect(taskUpsert.createdAt).toBe("2026-05-01T08:00:00.000Z");
  expect(taskUpsert.contentJson).toEqual(desktopTask.contentJson);
  expect(taskUpsert.propsJson.planning).toEqual(desktopTask.propsJson.planning);
  expect(taskUpsert.propsJson.deadline).toBe("2026-05-22");
  expect(taskUpsert.propsJson.priority).toBe("high");
  expect(taskUpsert.propsJson.checklist).toEqual(
    desktopTask.propsJson.checklist,
  );
  expect(
    (taskUpsert.propsJson.extensions as Record<string, unknown>).origin,
  ).toBe("desktop");
  expect((taskUpsert.propsJson.state as Record<string, unknown>).kind).toBe(
    "done",
  );
  expect(
    (taskUpsert.propsJson.extensions as Record<string, unknown>).status,
  ).toBe("done");

  const journalUpsert = h.upserts.find((o) => o.id === "journal:desk")!;
  expect(journalUpsert.title).toBe("День");
  expect(journalUpsert.propsJson.voice).toEqual(desktopJournal.propsJson.voice);
  expect(journalUpsert.propsJson.extensions).toEqual({ tag: "morning" });
  expect(journalUpsert.propsJson.description).toBe("Обновлённая запись");
});

test("loadFromEngine skips signal writes when data is unchanged and reports list errors", async () => {
  const h = makeHarness();
  h.lists.set(TASK_TYPE, [
    {
      id: "task:1",
      typeId: TASK_TYPE,
      typeVersion: TASK_VERSION,
      title: "Стабильная",
      createdAt: "2026-05-01T08:00:00.000Z",
      updatedAt: "2026-05-01T08:00:00.000Z",
      deletedAt: null,
      contentJson: { type: "doc", content: [] },
      propsJson: { state: { kind: "open", at: null } },
    },
  ]);
  h.lists.set(NOTE_TYPE, [
    {
      id: "note:1",
      typeId: NOTE_TYPE,
      typeVersion: NOTE_VERSION,
      title: "Заметка",
      createdAt: "2026-05-01T08:00:00.000Z",
      updatedAt: "2026-05-01T08:00:00.000Z",
      deletedAt: null,
      contentJson: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Текст" }] },
        ],
      },
      propsJson: { description: "Текст", kind: "note" },
    },
    {
      id: "journal:1",
      typeId: NOTE_TYPE,
      typeVersion: NOTE_VERSION,
      title: "Запись",
      createdAt: "2026-05-01T09:00:00.000Z",
      updatedAt: "2026-05-01T09:00:00.000Z",
      deletedAt: null,
      contentJson: { type: "doc", content: [] },
      propsJson: { description: "Мысль", kind: "journal", voice: null },
    },
  ]);

  initMobileStore();
  await flush();

  const initialTodos = todos();
  const initialEntries = entries();
  const initialLibrary = library();

  await loadFromEngine();
  expect(todos()).toBe(initialTodos);
  expect(entries()).toBe(initialEntries);
  expect(library()).toBe(initialLibrary);

  h.setFailListType(TASK_TYPE);
  await loadFromEngine();
  expect(storeError()).toBe(`list failed: ${TASK_TYPE}`);
  expect(storeLoading()).toBe(false);
});

test("failed upsert and delete roll back optimistic state and surface storeError", async () => {
  const h = makeHarness();
  h.lists.set(TASK_TYPE, [
    {
      id: "task:1",
      typeId: TASK_TYPE,
      typeVersion: TASK_VERSION,
      title: "Задача 1",
      createdAt: "2026-05-01T08:00:00.000Z",
      updatedAt: "2026-05-01T08:00:00.000Z",
      deletedAt: null,
      contentJson: { type: "doc", content: [] },
      propsJson: { state: { kind: "open", at: null } },
    },
  ]);
  h.lists.set(NOTE_TYPE, [
    {
      id: "journal:1",
      typeId: NOTE_TYPE,
      typeVersion: NOTE_VERSION,
      title: "Запись",
      createdAt: "2026-05-01T09:00:00.000Z",
      updatedAt: "2026-05-01T09:00:00.000Z",
      deletedAt: null,
      contentJson: { type: "doc", content: [] },
      propsJson: { description: "Запись 1", kind: "journal", voice: null },
    },
  ]);

  initMobileStore();
  await flush();

  h.setFailUpsert("disk full");
  toggleTodo("task:1");
  addTodo("Не сохранится");
  addJournalEntry("Тоже не сохранится");
  await flush();

  expect(storeError()).toBe("disk full");
  expect(todos()).toEqual([
    { id: "task:1", title: "Задача 1", is_completed: false },
  ]);
  expect(entries().map((e) => e.id)).toEqual(["journal:1"]);

  h.setFailDelete("locked");
  removeTodo("task:1");
  removeJournalEntry("journal:1");
  await flush();

  expect(storeError()).toBe("locked");
  expect(todos().map((t) => t.id)).toEqual(["task:1"]);
  expect(entries().map((e) => e.id)).toEqual(["journal:1"]);
});

test("shouldReloadOnResume only reloads when event pump stopped and sync is running", () => {
  expect(shouldReloadOnResume(false, { running: true })).toBe(false);
  expect(shouldReloadOnResume(false, null)).toBe(false);
  expect(shouldReloadOnResume(true, { running: false })).toBe(false);
  expect(shouldReloadOnResume(true, null)).toBe(false);
  expect(shouldReloadOnResume(true, { running: true })).toBe(true);
});
