import { expect, test } from "nsh/test";
import {
  LEGACY_JOURNAL_TYPE,
  LEGACY_TASK_TYPE,
  type MundusObject,
  NOTE_TYPE,
  NOTE_VERSION,
  TASK_TYPE,
  TASK_VERSION,
  plainTextFromDoc,
  readTasks,
  splitNotesAndJournal,
  toJournalObject,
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

test("tasks include legacy type and deduplicate by id", () => {
  const canonical = baseObject({
    id: "task:1",
    typeId: TASK_TYPE,
    typeVersion: TASK_VERSION,
    title: "Актуальная",
    propsJson: { state: { kind: "completed" } },
  });
  const legacyDup = baseObject({
    id: "task:1",
    typeId: LEGACY_TASK_TYPE,
    title: "Старая копия",
    propsJson: { state: { kind: "open" } },
  });
  const legacyOnly = baseObject({
    id: "task:2",
    typeId: LEGACY_TASK_TYPE,
    title: "Из старого типа",
    propsJson: { state: { kind: "open" } },
  });
  const items = readTasks([canonical, legacyDup, legacyOnly]);
  expect(items).toEqual([
    { id: "task:1", title: "Актуальная", is_completed: true },
    { id: "task:2", title: "Из старого типа", is_completed: false },
  ]);
});
