import { expect, open, test } from "nsh/test";
import { nameIsAway } from "./note-titlebar";

const page = { width: 1180, height: 820, platform: "macos" } as const;

async function longNote() {
  const app = await open("./notes-focus-fixture.tsx", page);
  await app.press("label:Заметка 2");
  await app.press("label:Текст заметки");
  await app.keyboard.press("mod+ArrowDown");
  for (let line = 0; line < 40; line += 1) await app.keyboard.press("enter");
  await app.wait(300);
  return app;
}

test("the small name waits until the big one is under the bar", () => {
  expect(nameIsAway(0, 0, 0)).toBe(false);
  expect(nameIsAway(150, 120, 80)).toBe(false);
  expect(nameIsAway(160, 120, 80)).toBe(true);
});

test("a scrolled note shows its name in the bar and is renamed there", async () => {
  const app = await longNote();
  await app.press("label:Переименовать заметку");
  await app.wait(100);
  await app.type("label:Новое название заметки", "Plan");
  await app.keyboard.press("Enter");
  await app.wait(200);
  expect(app.texts().filter((line) => line.includes("Plan")).length).toEqual(2);
});

test("Escape leaves the name as it was", async () => {
  const app = await longNote();
  await app.press("label:Переименовать заметку");
  await app.wait(100);
  await app.type("label:Новое название заметки", "Plan");
  await app.keyboard.press("Escape");
  await app.wait(200);
  expect(app.texts().join("|")).not.toContain("Plan");
  expect(app.count("label:Переименовать заметку")).toEqual(1);
});

test("a note at its top keeps the bar empty but for the menu", async () => {
  const app = await open("./notes-focus-fixture.tsx", page);
  await app.press("label:Заметка 2");
  await app.wait(200);
  expect(app.count("label:Переименовать заметку")).toEqual(0);
  await app.press("label:Действия с заметкой");
  expect(app.menu()?.map((item) => item.label)).toContain("Экспорт в PDF");
  await app.chooseMenuItem("Экспорт в PDF");
  await app.wait(100);
  expect(app.texts()).toContain("Файл сохранён");
});

test("the menu exports the note as Markdown", async () => {
  const app = await open("./notes-focus-fixture.tsx", page);
  await app.press("label:Заметка 2");
  await app.press("label:Действия с заметкой");
  await app.chooseMenuItem("Экспорт в Markdown");
  await app.wait(100);
  expect(app.texts()).toContain("Файл сохранён");
});

test("the menu deletes the open note", async () => {
  const app = await open("./notes-focus-fixture.tsx", page);
  await app.press("label:Заметка 2");
  await app.press("label:Действия с заметкой");
  await app.chooseMenuItem("Удалить заметку");
  await app.wait(200);
  expect(app.texts()).not.toContain("Заметка 2");
  expect(app.texts()).toContain("Заметка 1");
});

test("the small name rolls in, grows into its field and shrinks back", async () => {
  const app = await longNote();
  const name = "label:Переименовать заметку";
  const small = app.layout(name)!;
  const middle = small.x + small.width / 2;
  await app.press(name);
  const field = "label:Новое название заметки";
  await app.wait(300);
  const grown = app.layout("id:note-name-plate")!;
  expect(grown.width).toBeGreaterThan(small.width);
  // To both sides, behind a name that stays in the middle.
  expect(grown.x + grown.width / 2).toBeCloseTo(middle, 0);
  const typed = app.layout(field)!;
  expect(typed.x + typed.width / 2).toBeCloseTo(middle, 0);
  await app.keyboard.press("Escape");
  await app.wait(300);
  expect(app.layout(name)!.width).toBeCloseTo(small.width, 0);
  await app.wheel("label:Текст заметки", { y: -5000 });
  await app.wait(400);
  expect(app.count(name)).toEqual(0);
});
