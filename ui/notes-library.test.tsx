import { expect, open, test } from "nsh/test";
import { TITLEBAR_HEIGHT } from "./chrome";

/// The notes screen as a page with a library behind it: the table, the note
/// itself, and the rails that stand for its headings.

test("the library draws the table with its columns", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  // The page names itself in the content, not in the bar: one centered
  // label above the table, and no count drawn anywhere.
  expect(app.texts()).toContain("Заметки");
  expect(app.layout("text:Заметки")!.y).toBeLessThan(
    app.layout("text:Название")!.y,
  );
  expect(app.texts()).not.toContain("24 шт.");
  // The header names the columns, and a row carries its note's name and dates.
  expect(app.texts()).toContain("Название");
  expect(app.texts()).toContain("Изменена");
  expect(app.texts()).toContain("Создана");
  expect(app.texts()).toContain("Заметка 1");
  expect(app.texts().join(" ")).toContain("2026");
});

test("the table's rows sit under its header, flush with its edges", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1440, height: 900 });
  const table = app.layout("id:notes-table")!;
  const row = app.layout("label:Заметка 1")!;
  // The header is a fixed band above the list; the rows start below it and
  // run the full width, so a row's box begins where the list's begins.
  expect(row.y).toBeGreaterThanOrEqual(table.y);
  expect(row.x).toEqual(table.x);
  // No icons anywhere: the header's «Название» and a row's title start on one
  // clean left line, the way a ledger's columns line up.
  expect(app.layout("text:Название")!.x).toEqual(
    app.layout("text:Заметка 1")!.x,
  );
});

test("a row opens the note, and its headings become the rails", async () => {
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

test("a thousand notes show the rows near the viewport, not the whole list", async () => {
  const started = Date.now();
  const app = await open("./notes-fixture-many.tsx", {
    width: 1180,
    height: 820,
  });
  const spent = Date.now() - started;
  expect(app.texts()).toContain("Заметка 1");
  // The list is virtualized: the last row waits for its scroll.
  expect(app.texts()).not.toContain("Заметка 1000");
  expect(spent).toBeLessThan(10_000);
});

test("a scrolled list shows the notes that belong there", async () => {
  const app = await open("./notes-fixture-many.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  const table = app.layout("id:notes-table")!;
  const pitch =
    app.layout("label:Заметка 2")!.y - app.layout("label:Заметка 1")!.y;
  await app.wheel("id:notes-table", { y: pitch * 300 });
  expect(app.layout("label:Заметка 301")!.y).toBe(table.y);
  expect(app.layout("label:Заметка 302")!.y).toBe(table.y + pitch);
  // A press opens the note the row names, not the one it was made for.
  await app.press("label:Заметка 303");
  expect(app.texts()).toContain("Текст заметки 303");
});

test("a scrolled phone list shows the notes that belong there", async () => {
  const app = await open("./notes-fixture-many.tsx", {
    width: 390,
    height: 820,
  });
  const first = app.layout("label:Заметка 1")!.y;
  const pitch = app.layout("label:Заметка 2")!.y - first;
  // The narrow width draws the rows with a line of text, not the table.
  expect(app.layout("id:notes-table")).toBe(null);
  // By steps, as a hand scrolls: every row on the way is measured.
  for (let step = 0; step < 30; step++) {
    await app.wheel(`label:Заметка ${step * 5 + 3}`, { y: pitch * 5 });
  }
  expect(app.layout("label:Заметка 151")!.y).toBe(first);
  expect(app.layout("label:Заметка 152")!.y).toBe(first + pitch);
  await app.press("label:Заметка 153");
  expect(app.texts()).toContain("Текст заметки 153");
});

// The way to a new note is the floating button at the bottom center.
test("the floating button makes a note", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  expect(app.texts()).not.toContain("Без названия");
  await app.press("label:Новая заметка");
  expect(app.texts()).toContain("Без названия");
});

// The tools at the right end of the breadcrumb row: the search field filters
// as it is typed, sort and filter open menus, and a library they emptied
// offers the way back rather than the first-note card.
test("the search field filters the rows as it is typed", async () => {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  await app.press("label:Поиск");
  await app.type("label:Поиск по заметкам", "Борщ");
  expect(app.texts()).toContain("Борщ");
  expect(app.texts()).not.toContain("Заметка 1");
  await app.press("label:Очистить поиск");
  expect(app.texts()).toContain("Заметка 1");
});

test("the sort menu reorders the rows by name", async () => {
  const app = await open("./notes-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.press("label:Сортировка");
  expect(
    app
      .menu()
      ?.map((item) => item.label)
      .join(","),
  ).toContain("По названию А–Я");
  await app.chooseMenuItem("По названию А–Я");
  // Russian collation: Б before З, and «Задачи» before «Заметка».
  expect(app.layout("label:Борщ")!.y).toBeLessThan(
    app.layout("label:Задачи")!.y,
  );
  expect(app.layout("label:Задачи")!.y).toBeLessThan(
    app.layout("label:Заметка 1")!.y,
  );
});

test("the filter menu hides the rows, and the empty state resets it", async () => {
  const app = await open("./notes-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.press("label:Фильтр");
  await app.chooseMenuItem("Пустые");
  // The fixture has no empty notes: the filter hides every row, and the page
  // says so instead of showing the first-note card.
  expect(app.texts()).not.toContain("Заметка 1");
  expect(app.texts()).toContain("Ничего не найдено");
  await app.press("label:Сбросить фильтры");
  expect(app.texts()).toContain("Заметка 1");
});

// The tools sit below the bar's band. The sheet runs to the window's top
// under a bar that floats its own controls and its drag area over the sheet,
// so a row inside the band never answers a press — the bug that made the
// buttons look dead. In the side layout the page clears the band with its
// own top padding, and the tools start on the band's bottom edge.
test("the tools row clears the bar's band in the side layout", async () => {
  const app = await open("./test-app.tsx", {
    width: 1200,
    height: 800,
    platform: "macos",
    storage: { "mundus.atlas.layout.v1": "side" },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Сортировка");
  const sort = app.layout("label:Сортировка")!;
  expect(sort.y).toBeGreaterThanOrEqual(TITLEBAR_HEIGHT);
  // And the press arrives once the row is clear: the menu opens.
  await app.press("label:Сортировка");
  expect(
    app
      .menu()
      ?.map((item) => item.label)
      .join(","),
  ).toContain("По названию");
});
