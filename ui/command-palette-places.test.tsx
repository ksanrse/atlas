import { expect, open, test } from "nsh/test";

/// ⌘P and ⌘K from wherever the keyboard is. The window's own focus is the
/// host's (`src/nsh_host_tests.rs`), and the native graph is not drawn here.

const page = { width: 1200, height: 800, platform: "macos" as const };
const commands = "label:Поиск команды";
const search = "label:Поисковый запрос";
const keys = [
  ["mod+p", commands],
  ["mod+k", search],
] as const;

type App = Awaited<ReturnType<typeof open>>;
const openNote = async (app: App) => {
  await app.press("label:Заметки");
  await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
  await app.press("id:page >> label:Долгая заметка");
  await app.waitFor("label:Текст заметки");
};
const places: [string, (app: App) => Promise<unknown>][] = [
  ["with no focus", async () => {}],
  [
    "on the graph's page",
    async (app) => {
      await app.keyboard.press("mod+p");
      await app.press("text:Открыть граф");
      await app.waitFor("text:Показывать без связей");
    },
  ],
  [
    "in the note's text",
    async (app) => {
      await openNote(app);
      await app.press("label:Текст заметки");
    },
  ],
  [
    "in the note's name",
    async (app) => {
      await openNote(app);
      await app.press("label:Название заметки");
    },
  ],
  ["on the games' page", (app) => app.press("label:Игры")],
  ["in the settings", (app) => app.press("label:Настройки")],
];

for (const [place, go] of places)
  test(`command palette keys: work ${place}`, async () => {
    for (const [key, field] of keys) {
      const app = await open("./tabs-fixture.tsx", page);
      await go(app);
      await app.wait(100);
      await app.keyboard.press(key);
      await app.waitFor(field);
      // The field hears the typing, and Enter runs what was found.
      await app.keyboard.press("x");
      await app.waitFor("text:Ничего не найдено");
      await app.keyboard.press("backspace");
      await app.type(field, "граф");
      await app.keyboard.press("enter");
      await app.waitFor("text:Показывать без связей");
      expect(app.count(field)).toEqual(0);
    }
  });

test("command palette keys: a press on a row runs it", async () => {
  for (const [key, field] of keys) {
    const app = await open("./tabs-fixture.tsx", page);
    await app.press("label:Настройки");
    await app.keyboard.press(key);
    await app.waitFor(field);
    await app.press("text:Открыть граф");
    await app.waitFor("text:Показывать без связей");
    expect(app.count(field)).toEqual(0);
  }
});

test("command palette keys: the other key changes an open window", async () => {
  const app = await open("./tabs-fixture.tsx", page);
  await app.keyboard.press("mod+k");
  await app.waitFor(search);
  // A row picked in one list is not the row at that place in the other.
  await app.keyboard.press("down");
  await app.keyboard.press("down");
  await app.keyboard.press("mod+p");
  await app.waitFor(commands);
  expect(app.count(search)).toEqual(0);
  await app.keyboard.press("enter");
  await app.waitFor("text:Показывать без связей");
});

test("command palette keys: the graph lets go of the mouse under a window", async () => {
  const app = await open("./tabs-fixture.tsx", page);
  const graph = () =>
    app.nativeProps("id:note-graph")?.props as { covered: boolean };
  const legend = () =>
    app.nativeProps("id:graph-legend")?.props as {
      covered: boolean;
      open: boolean;
    };
  await app.keyboard.press("mod+p");
  await app.press("text:Открыть граф");
  await app.waitFor("text:Показывать без связей");
  await app.nativeEvent("id:note-graph", "shown", {
    nodes: 1,
    edges: 0,
    kinds: { note: 1 },
  });
  for (const [key, field] of keys) {
    await app.nativeEvent("id:graph-legend", "open", { open: true });
    expect([graph().covered, legend().covered, legend().open]).toEqual([
      false,
      false,
      true,
    ]);
    await app.keyboard.press(key);
    await app.waitFor(field);
    expect([graph().covered, legend().covered, legend().open]).toEqual([
      true,
      true,
      false,
    ]);
    await app.keyboard.press("escape");
    await app.wait(100);
    expect(app.count(field)).toEqual(0);
    expect([graph().covered, legend().covered]).toEqual([false, false]);
  }
});

test("command palette keys: the window's menu covers the graph only while open", async () => {
  const app = await open("./tabs-fixture.tsx", {
    ...page,
    platform: "windows",
  });
  const covered = () =>
    (app.nativeProps("id:note-graph")?.props as { covered: boolean }).covered;
  await app.keyboard.press("mod+p");
  await app.press("text:Открыть граф");
  await app.waitFor("text:Показывать без связей");
  expect(covered()).toBe(false);
  await app.press("label:Меню");
  await app.wait(100);
  expect(covered()).toBe(true);
  await app.keyboard.press("escape");
  await app.wait(300);
  expect(covered()).toBe(false);
});
