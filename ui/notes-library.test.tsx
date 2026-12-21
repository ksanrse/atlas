import { expect, open, test } from "nsh/test";

/// The notes screen as a page with a library behind it: the cards, the note
/// itself, and the rails that stand for its headings.

test("the library draws the cards with their previews", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  // The page does not name itself: the name is on the tab, and no count is
  // drawn anywhere.
  expect(app.texts()).not.toContain("Заметки");
  expect(app.texts()).not.toContain("24 шт.");
  expect(app.texts()).toContain("Заметка 1");
  // A card carries its note's first blocks, not only its title.
  expect(app.texts()).toContain("Текст заметки 1");
});

test("the note grid has the same top and side inset", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1440, height: 900 });
  const grid = app.layout("id:notes-grid")!;
  const card = app.layout("label:Заметка 1")!;
  expect(card.y - grid.y).toEqual(card.x - grid.x);
});

test("a card opens the note, and its headings become the rails", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  await app.press("label:Заметка 1");
  // The way back and the note's name sit in the window's title bar, which a
  // page fixture does not draw: the rails are what this page owns.
  expect(app.texts()).toContain("Раздел");
  // Two headings, so two marks; each one carries its heading's text, and a
  // press on a mark moves the caret to that heading.
  await app.press("label:Раздел");
  await app.press("label:Подраздел");
});

test("pointing at the rail opens the outline board beside it", async () => {
  const app = await open("./notes-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.press("label:Заметка 1");
  expect(app.texts().filter((item) => item === "Подраздел").length).toBe(1);
  // The marks alone say where the reader is; pointing at them opens the board
  // that names every heading, so the page reads the name twice: once as the
  // document's, once as the board's.
  await app.hover("id:notes-outline-rail");
  expect(app.texts().filter((item) => item === "Подраздел").length).toBe(2);
});

test("the board of a long note names the headings past the rail's ticks", async () => {
  const app = await open("./notes-outline-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.press("label:Длинная заметка");
  // The rail draws one tick for each of at most fifty headings; the board is
  // the list that names them all. A reader at the end of a sixty-three-heading
  // note finds that end there, not only the note's beginning.
  const last = "Раздел 63";
  expect(app.texts().filter((item) => item === last).length).toBe(1);
  await app.hover("id:notes-outline-rail");
  expect(app.texts().filter((item) => item === last).length).toBe(2);
});

test("the slash menu offers Markdown's blocks, check lists among them", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  await app.press("label:Заметка 2");
  await app.type("label:Текст заметки", "/");
  const shown = app.texts();
  expect(shown).toContain("Заголовок 1");
  expect(shown).toContain("Список");
  expect(shown).toContain("Чек-лист");
  expect(shown).toContain("Таблица");
  expect(shown).toContain("Код");
});

test("a press below the text puts the caret where writing continues", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  await app.press("label:Заметка 1");
  await app.press("id:note-page-space");
  await app.type("label:Текст заметки", " пишу с пустого места");
  expect(app.texts().join(" ")).toContain("пишу с пустого места");
});

test("a thousand notes show the cards near the viewport, not the whole list", async () => {
  const started = Date.now();
  const app = await open("./notes-fixture-many.tsx", {
    width: 1180,
    height: 820,
  });
  const spent = Date.now() - started;
  expect(app.texts()).toContain("Заметка 1");
  // The list is virtualized: the last card waits for its scroll.
  expect(app.texts()).not.toContain("Заметка 1000");
  expect(spent).toBeLessThan(10_000);
});

// The header carried the way to a new note; the floating button carries it now.
test("the floating button makes a note", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  expect(app.texts()).not.toContain("Без названия");
  await app.press("label:Новая заметка");
  expect(app.texts()).toContain("Без названия");
});
