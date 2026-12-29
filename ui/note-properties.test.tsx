import { expect, open, test } from "nsh/test";
import { propertyValue, noteSaved } from "./note-properties-model";

const page = { width: 1180, height: 820, platform: "macos" } as const;
const note = {
  id: "a",
  title: "",
  doc: null,
  text: "",
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
};
const dates = { ru: (iso: string) => iso.slice(0, 10) };

test("note properties take the newer of the stored and the saved stamp", () => {
  expect(propertyValue("updatedAt", note, dates)).toBe("2026-11-09");
  noteSaved("a", "2026-12-28T10:00:00.000Z");
  expect(propertyValue("updatedAt", note, dates)).toBe("2026-12-28");
  expect(propertyValue("createdAt", note, dates)).toBe("2026-11-01");
  expect(propertyValue("type", note, dates)).toBe("Заметка");
});

test("note properties stand under the title of an open note", async () => {
  const app = await open("./notes-fixture.tsx", page);
  await app.press("label:Заметка 2");
  await app.wait(200);
  const shown = app.texts().join("|");
  for (const part of [
    "Тип",
    "Заметка",
    "Создана",
    "1 ноя 2026",
    "Изменена",
    "9 ноя 2026",
  ])
    expect(shown).toContain(part);
});
