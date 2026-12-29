import { expect, open, test } from "nsh/test";
import { withSaved } from "./app-shortcuts";
import { fallback } from "./state";

/// ⌘P: the quick search's window over the commands alone.

const page = { width: 1200, height: 800, platform: "macos" as const };
const field = "label:Поиск команды";
const storageKey = "mundus.atlas.shortcuts.v1";

test("command palette: lists commands and opens the graph", async () => {
  const app = await open("./test-app.tsx", page);
  await app.keyboard.press("mod+p");
  await app.waitFor(field);
  for (const name of [
    "Открыть граф",
    "Новая заметка",
    "Новая задача",
    "Настройки",
    "Дневник",
    "Тренировки",
  ])
    expect(app.texts()).toContain(name);
  await app.type(field, "граф");
  expect(app.texts()).not.toContain("Новая заметка");
  await app.keyboard.press("enter");
  await app.waitFor("text:Показывать связи");
  expect(app.count(field)).toEqual(0);
});

test("command palette: works over a note's caret and lists no notes", async () => {
  const app = await open("./tabs-fixture.tsx", page);
  await app.press("label:Заметки");
  await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
  await app.press("id:page >> label:Долгая заметка");
  await app.waitFor("label:Текст заметки");
  await app.press("label:Текст заметки");
  await app.keyboard.press("mod+p");
  await app.waitFor(field);
  await app.type(field, "другая");
  expect(app.texts()).toContain("Ничего не найдено");
  // The other key turns the open window into the search, over everything.
  await app.keyboard.press("mod+k");
  await app.waitFor("label:Поисковый запрос");
  expect(app.texts()).toContain("Открыть граф");
  await app.type("label:Поисковый запрос", "другая");
  expect(app.texts()).toContain("Заметки");
  expect(app.texts()).not.toContain("Ничего не найдено");
});

test("command palette: offers only the sections of this build", async () => {
  const app = await open("./test-app.tsx", {
    ...page,
    host: {
      params: { atlas: { ...fallback, devPages: false } },
      handlers: { command: null },
    },
  });
  await app.keyboard.press("mod+p");
  await app.waitFor(field);
  expect(app.texts()).not.toContain("Игры");
});

test("command palette: its key keeps clear of the saved ones", async () => {
  expect(withSaved({ create: "mod+p" })?.create).toEqual("mod+p");
  expect(withSaved({ create: "mod+p" })?.commands).toEqual("mod+shift+p");
  expect(withSaved({ commands: "mod+alt+j" })?.commands).toEqual("mod+alt+j");
  expect(withSaved({ create: "mod+j", note: "mod+j" })).toEqual(null);
  const app = await open("./test-app.tsx", {
    ...page,
    storage: { [storageKey]: JSON.stringify({ search: "mod+p" }) },
  });
  await app.press("label:Заметки");
  await app.keyboard.press("mod+p");
  await app.waitFor("label:Поисковый запрос");
  await app.keyboard.press("escape");
  await app.keyboard.press("mod+shift+p");
  await app.waitFor(field);
});

test("a second press of its key closes what the key opened", async () => {
  const app = await open("./test-app.tsx", page);
  const search = "label:Поисковый запрос";
  for (const [key, own] of [
    ["mod+k", search],
    ["mod+p", field],
    ["mod+n", "label:Закрыть диалог"],
  ]) {
    for (let time = 0; time < 2; time++) {
      await app.keyboard.press(key);
      await app.waitFor(own);
      await app.keyboard.press(key);
      expect(app.shows(own)).toBe(false);
    }
  }
  // The other list's key turns to that list instead.
  await app.keyboard.press("mod+k");
  await app.waitFor(search);
  await app.keyboard.press("mod+p");
  await app.waitFor(field);
});
