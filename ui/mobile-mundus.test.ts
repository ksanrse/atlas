import { expect, test } from "nsh/test";
import {
  LEGACY_JOURNAL_TYPE,
  LEGACY_TASK_TYPE,
  type MundusObject,
  NOTE_TYPE,
  NOTE_VERSION,
  TASK_TYPE,
  TASK_VERSION,
  isMundusObject,
  plainTextFromDoc,
  readTasks,
  splitNotesAndJournal,
  toJournalObject,
  toNoteObject,
  toTaskObject,
} from "./mobile-mundus";

function baseObject(overrides: Partial<MundusObject>): MundusObject {
  return {
    id: "obj:1",
    typeId: NOTE_TYPE,
    typeVersion: NOTE_VERSION,
    title: "Запись",
    createdAt: "2026-12-28T10:00:00.000Z",
    updatedAt: "2026-12-28T10:00:00.000Z",
    deletedAt: null,
    contentJson: { type: "doc", content: [] },
    propsJson: {},
    ...overrides,
  };
}

test("voice journal entries keep voice metadata and round-trip intact", () => {
  const voice = { durationMs: 36298, peaks: [0.1, 0.7, 0.4], data: "b3B1cw==" };
  const obj = baseObject({
    id: "journal:voice-1",
    propsJson: { description: "", kind: "journal", voice },
  });
  const { entries, notes } = splitNotesAndJournal([obj]);
  expect(notes.length).toBe(0);
  expect(entries.length).toBe(1);
  expect(entries[0]?.voice).toEqual(voice);
  expect(entries[0]?.text).toBe("");

  const saved = toJournalObject(entries[0]!, "2026-12-29T10:00:00.000Z");
  expect(saved.propsJson.voice).toEqual(voice);
});

test("empty props.description falls back to contentJson including hardBreak", () => {
  const obj = baseObject({
    id: "journal:text-1",
    contentJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Первая строка" },
            { type: "hardBreak" },
            { type: "text", text: "Вторая строка" },
          ],
        },
      ],
    },
    propsJson: { description: "", kind: "journal", voice: null },
  });
  const { entries } = splitNotesAndJournal([obj]);
  expect(entries[0]?.text).toBe("Первая строка\nВторая строка");
  expect(plainTextFromDoc(obj.contentJson)).toBe(
    "Первая строка\nВторая строка",
  );
});

test("journal entries sort chronologically and deduplicate legacy types", () => {
  const newer = baseObject({
    id: "journal:2",
    createdAt: "2026-12-30T09:00:00.000Z",
    propsJson: { description: "Новее", kind: "journal" },
  });
  const older = baseObject({
    id: "journal:1",
    typeId: LEGACY_JOURNAL_TYPE,
    createdAt: "2026-10-31T14:00:00.000Z",
    propsJson: { description: "Старше" },
  });
  const dup = baseObject({
    id: "journal:2",
    typeId: LEGACY_JOURNAL_TYPE,
    createdAt: "2026-12-30T09:00:00.000Z",
    propsJson: { description: "Дубль" },
  });
  const { entries } = splitNotesAndJournal([newer, older, dup]);
  expect(entries.map((e) => e.id)).toEqual(["journal:1", "journal:2"]);
  expect(entries[1]?.text).toBe("Новее");
});

test("notes with description but empty contentJson stay readable via unreadable flag", () => {
  const obj = baseObject({
    id: "note:unreadable",
    title: "Импорт",
    contentJson: { type: "doc", content: [] },
    propsJson: { description: "Текст из описания", kind: "note" },
  });
  const { notes } = splitNotesAndJournal([obj]);
  expect(notes.length).toBe(1);
  expect(notes[0]?.text).toBe("Текст из описания");
  expect(notes[0]?.unreadable).toBe(true);
});

test("tasks include legacy type, read done/canceled/completed, and deduplicate by id", () => {
  const canonical = baseObject({
    id: "task:1",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: "Актуальная",
    propsJson: { state: { kind: "done" } },
  });
  const legacyDup = baseObject({
    id: "task:1",
    typeId: LEGACY_TASK_TYPE,
    title: "Старая копия",
    propsJson: { state: { kind: "open" } },
  });
  const canceled = baseObject({
    id: "task:2",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: "Отменённая",
    propsJson: { state: { kind: "canceled", at: null } },
  });
  const legacyCompleted = baseObject({
    id: "task:3",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: "Старый Android",
    propsJson: { state: { kind: "completed" } },
  });
  const legacyOnly = baseObject({
    id: "task:4",
    typeId: LEGACY_TASK_TYPE,
    title: "Из старого типа",
    propsJson: { state: { kind: "inProgress" } },
  });
  const items = readTasks([
    canonical,
    legacyDup,
    canceled,
    legacyCompleted,
    legacyOnly,
  ]);
  expect(items).toEqual([
    { id: "task:1", title: "Актуальная", is_completed: true },
    { id: "task:2", title: "Отменённая", is_completed: true },
    { id: "task:3", title: "Старый Android", is_completed: true },
    { id: "task:4", title: "Из старого типа", is_completed: false },
  ]);
});

test("toTaskObject merges over existing MundusObject without wiping desktop fields", () => {
  const base = baseObject({
    id: "task:desktop-1",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: "Подготовить релиз",
    createdAt: "2026-05-14T09:00:00.000Z",
    updatedAt: "2026-05-15T10:00:00.000Z",
    contentJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Описание задачи" }],
        },
      ],
    },
    propsJson: {
      state: { kind: "open", at: null, actor: "desktop" },
      planning: { kind: "date", date: "2026-05-20", period: "evening" },
      deadline: "2026-05-25",
      reminders: [{ at: "2026-05-20T09:00:00.000Z" }],
      recurrence: { freq: "weekly" },
      priority: "high",
      checklist: [{ id: "c1", text: "Шаг 1", done: false }],
      futureField: { nested: true },
      extensions: {
        description: "Описание задачи",
        scheduled_date: "2026-05-20",
        sort_order: 7,
        status: "todo",
        custom_ext: "keep-me",
      },
    },
  });

  const completed = toTaskObject(
    { id: base.id, title: base.title, is_completed: true },
    "2026-12-30T12:00:00.000Z",
    base,
  );
  expect(completed.createdAt).toBe("2026-05-14T09:00:00.000Z");
  expect(completed.updatedAt).toBe("2026-12-30T12:00:00.000Z");
  expect(completed.contentJson).toEqual(base.contentJson);
  expect(completed.propsJson.planning).toEqual(base.propsJson.planning);
  expect(completed.propsJson.deadline).toBe("2026-05-25");
  expect(completed.propsJson.reminders).toEqual(base.propsJson.reminders);
  expect(completed.propsJson.recurrence).toEqual(base.propsJson.recurrence);
  expect(completed.propsJson.priority).toBe("high");
  expect(completed.propsJson.checklist).toEqual(base.propsJson.checklist);
  expect(completed.propsJson.futureField).toEqual({ nested: true });
  expect(completed.propsJson.state).toEqual({
    kind: "done",
    at: "2026-12-30T12:00:00.000Z",
    actor: "desktop",
  });
  expect(completed.propsJson.extensions).toEqual({
    description: "Описание задачи",
    scheduled_date: "2026-05-20",
    sort_order: 7,
    status: "done",
    custom_ext: "keep-me",
  });
  // Original base object must stay untouched.
  expect((base.propsJson.state as Record<string, unknown>).kind).toBe("open");

  const keptStamp = toTaskObject(
    { id: base.id, title: base.title, is_completed: true },
    "2026-12-31T08:00:00.000Z",
    completed,
  );
  expect((keptStamp.propsJson.state as Record<string, unknown>).at).toBe(
    "2026-12-30T12:00:00.000Z",
  );

  const reopened = toTaskObject(
    { id: base.id, title: base.title, is_completed: false },
    "2026-12-31T09:00:00.000Z",
    completed,
  );
  expect(reopened.propsJson.state).toEqual({
    kind: "open",
    at: null,
    actor: "desktop",
  });
  expect(
    (reopened.propsJson.extensions as Record<string, unknown>).status,
  ).toBe("todo");

  // Legacy states follow desktop mapping/write.rs: canceled stays canceled,
  // inProgress stays inProgress, and legacy Android "completed" upgrades to "done"
  // while keeping its completion timestamp.
  const canceled = baseObject({
    id: "task:canceled",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    propsJson: {
      state: { kind: "canceled", at: null },
      extensions: { status: "done" },
    },
  });
  expect(
    toTaskObject(
      { id: canceled.id, title: canceled.title, is_completed: true },
      "2026-12-31T10:00:00.000Z",
      canceled,
    ).propsJson.state,
  ).toEqual({ kind: "canceled", at: null });

  const inProgress = baseObject({
    id: "task:wip",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    propsJson: {
      state: { kind: "inProgress", at: null },
      planning: { kind: "anytime", date: null, period: "any" },
      extensions: { status: "todo" },
    },
  });
  expect(
    toTaskObject(
      { id: inProgress.id, title: inProgress.title, is_completed: false },
      "2026-12-31T10:00:00.000Z",
      inProgress,
    ).propsJson.state,
  ).toEqual({ kind: "inProgress", at: null });

  const legacyDone = baseObject({
    id: "task:legacy-done",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    propsJson: {
      state: { kind: "completed", at: "2026-12-01T09:00:00.000Z" },
      extensions: { status: "completed" },
    },
  });
  const upgraded = toTaskObject(
    { id: legacyDone.id, title: legacyDone.title, is_completed: true },
    "2026-12-31T10:00:00.000Z",
    legacyDone,
  );
  expect(upgraded.propsJson.state).toEqual({
    kind: "done",
    at: "2026-12-01T09:00:00.000Z",
  });
  expect(
    (upgraded.propsJson.extensions as Record<string, unknown>).status,
  ).toBe("done");
});

test("toTaskObject without base creates a fresh inbox task", () => {
  const created = toTaskObject(
    { id: "task:new", title: "Купить хлеб", is_completed: false },
    "2026-12-30T10:00:00.000Z",
  );
  expect(created.createdAt).toBe("2026-12-30T10:00:00.000Z");
  expect(created.propsJson.planning).toEqual({
    kind: "inbox",
    date: null,
    period: "any",
  });
  expect(created.propsJson.state).toEqual({ kind: "open", at: null });
  expect((created.propsJson.extensions as Record<string, unknown>).status).toBe(
    "inbox",
  );
});

test("toNoteObject and toJournalObject preserve unknown propsJson fields and extensions", () => {
  const noteBase = baseObject({
    id: "note:1",
    title: "Старое имя",
    createdAt: "2026-11-01T10:00:00.000Z",
    propsJson: {
      description: "Старое описание",
      kind: "note",
      voice: { durationMs: 5000, peaks: [0.2], data: "AA==" },
      extensions: { pinned: true, folder: "work" },
      futureKey: 42,
    },
  });
  const savedNote = toNoteObject(
    {
      id: "note:1",
      title: "Новое имя",
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Новый текст" }],
          },
        ],
      },
      text: "Новый текст",
      createdAt: "2026-12-30T10:00:00.000Z",
      updatedAt: "2026-12-30T11:00:00.000Z",
    },
    noteBase,
  );
  expect(savedNote.title).toBe("Новое имя");
  expect(savedNote.createdAt).toBe("2026-11-01T10:00:00.000Z");
  expect(savedNote.propsJson.description).toBe("Новый текст");
  expect(savedNote.propsJson.voice).toEqual(noteBase.propsJson.voice);
  expect(savedNote.propsJson.extensions).toEqual({
    pinned: true,
    folder: "work",
  });
  expect(savedNote.propsJson.futureKey).toBe(42);

  const journalBase = baseObject({
    id: "journal:1",
    title: "Сегодня · 2026-10-24",
    typeId: LEGACY_JOURNAL_TYPE,
    typeVersion: "0.1.0",
    createdAt: "2026-10-24T09:00:00.000Z",
    propsJson: {
      description: "Старая мысль",
      voice: { durationMs: 3000, peaks: [0.5], data: "AQ==" },
      extensions: { entry_kind: "journal", mood: "calm" },
      extra: "kept",
    },
  });
  const savedJournal = toJournalObject(
    {
      id: "journal:1",
      text: "Обновлённая мысль",
      createdAt: "2026-10-24T09:00:00.000Z",
    },
    "2026-12-30T12:00:00.000Z",
    journalBase,
  );
  expect(savedJournal.typeId).toBe(LEGACY_JOURNAL_TYPE);
  expect(savedJournal.typeVersion).toBe("0.1.0");
  expect(savedJournal.title).toBe("Сегодня · 2026-10-24");
  expect(savedJournal.propsJson.description).toBe("Обновлённая мысль");
  expect(savedJournal.propsJson.voice).toEqual(journalBase.propsJson.voice);
  expect(savedJournal.propsJson.extensions).toEqual({
    entry_kind: "journal",
    mood: "calm",
  });
  expect(savedJournal.propsJson.extra).toBe("kept");
});

test("isMundusObject distinguishes object payloads from boolean replies", () => {
  expect(isMundusObject(true)).toBe(false);
  expect(isMundusObject(null)).toBe(false);
  expect(isMundusObject({ id: "a" })).toBe(false);
  expect(isMundusObject(baseObject({ id: "note:ok" }))).toBe(true);
});
