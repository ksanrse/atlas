import { expect, open, test } from "nsh/test";
import { noteSaved, propertyValue, typeColor } from "./note-properties-model";
import { previewThemes } from "./themes";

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

test("note properties keep the values in one column, wide and narrow", async () => {
  for (const width of [1180, 800]) {
    const app = await open("./notes-fixture.tsx", { ...page, width });
    await app.press("label:Заметка 2");
    await app.wait(200);
    const row = (name: string) => app.layout(`label:${name}`)!;
    const rows = [
      "Тип: Заметка",
      "Создана: 1 ноя 2026",
      "Изменена: 9 ноя 2026",
    ];
    const values = ["Заметка", "1 ноя 2026", "9 ноя 2026"].map((text, i) =>
      app.layout(`label:${rows[i]} >> text:${text}`)!,
    );
    // The dates share an edge; the type stands an icon further in.
    expect(values[1].x).toEqual(values[2].x);
    expect(values[0].x - values[1].x).toEqual(19);
    // Air between the rows, and nothing past the last one.
    const [first, second, last] = rows.map(row);
    expect(second.y - first.y - first.height).toEqual(6);
    const block = row("Свойства заметки");
    expect(block.y + block.height).toEqual(last.y + last.height);
    for (const value of values)
      expect(value.x + value.width <= block.x + block.width).toBe(true);
  }
});

test("note properties take the type's colour from the theme", () => {
  for (const { light, dark } of previewThemes)
    for (const colors of [light, dark])
      expect(
        typeColor("note", {
          ...colors,
          types: { ...colors.types, note: "#123456" },
        }),
      ).toEqual("#123456");
});
