import { expect, open, test } from "nsh/test";
import { noteSaved, propertyValue } from "./note-properties-model";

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

const ROWS = ["Тип: Заметка", "Создана: 1 ноя 2026", "Изменена: 9 ноя 2026"];

async function shown(width: number, storage: Record<string, string> = {}) {
  const app = await open("./notes-fixture.tsx", { ...page, width, storage });
  await app.press("label:Заметка 2");
  await app.wait(200);
  const block = app.layout("label:Свойства заметки")!;
  return { app, block, rows: ROWS.map((row) => app.layout(`label:${row}`)!) };
}

test("note properties in a line stand centred on one row", async () => {
  const { app, block, rows } = await shown(1180);
  expect(app.texts()).toContain("Создана 1 ноя 2026");
  expect(new Set(rows.map((row) => row.y)).size).toEqual(1);
  const last = rows[2]!;
  const left = rows[0]!.x - block.x;
  const right = block.x + block.width - last.x - last.width;
  expect(Math.abs(left - right) <= 1).toBe(true);
  expect(left > 0).toBe(true);
});

test("note properties as a list keep the values in one column", async () => {
  for (const width of [1180, 800]) {
    const { app, block, rows } = await shown(width, {
      "mundus.atlas.notes.properties.v1": "list",
    });
    const values = ["Заметка", "1 ноя 2026", "9 ноя 2026"].map((text, i) =>
      app.layout(`label:${ROWS[i]} >> text:${text}`)!,
    );
    expect(new Set(values.map((value) => value.x)).size).toEqual(1);
    expect(rows[1]!.y - rows[0]!.y - rows[0]!.height).toEqual(2);
    const last = rows[2]!;
    expect(block.y + block.height).toEqual(last.y + last.height);
  }
});
