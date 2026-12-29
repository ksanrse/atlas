import { expect, open, test } from "nsh/test";

/// The shapes that stand for the notes until they come: what comes stands
/// where they stood.

type Screen = Awaited<ReturnType<typeof open>>;
const start = (width: number) =>
  open("./note-skeleton-fixture.tsx", {
    width,
    height: 820,
    clock: {},
    platform: "macos",
  });
const near = (left: number, right: number, by = 1) =>
  expect(Math.abs(left - right)).toBeLessThanOrEqual(by);
const reads = (screen: Screen) =>
  screen
    .texts()
    .find((line) => line.startsWith("прочитано"))!
    .split(" ")
    .slice(1)
    .filter(Boolean);

for (const width of [1180, 390])
  test(`skeleton: rows come where their shapes stood, ${width} wide`, async () => {
    const screen = await start(width);
    const shapes = [0, 1, 5].map((row) =>
      screen.layout(`id:skeleton-row-${row}`)!,
    );
    const page = screen.layout("id:notes-skeleton")!;
    let last = 0;
    while (screen.count(`id:skeleton-row-${last + 1}`)) last += 1;
    const foot = screen.layout(`id:skeleton-row-${last}`)!;
    expect(foot.y + foot.height).toBeGreaterThanOrEqual(page.y + page.height);
    const head = screen.layout("text:Название");
    await screen.press("label:список");
    expect(screen.shows("id:notes-skeleton")).toBe(false);
    expect(screen.layout("text:Название")).toEqual(head);
    for (const [at, row] of [1, 2, 6].entries()) {
      const box = screen.layout(`label:Заметка ${row}`)!;
      near(box.y, shapes[at]!.y);
      near(box.height, shapes[at]!.height);
      near(box.x, shapes[at]!.x);
      near(box.width, shapes[at]!.width);
    }
  });

test("skeleton: a note's text and properties come where their shapes stood", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.press("label:Заметка 1");
  expect(screen.shows("label:Загрузка заметки")).toBe(false);
  await screen.wait(150);
  expect(screen.shows("label:Загрузка заметки")).toBe(true);
  const name = screen.layout("text:Заметка 1")!;
  const table = screen.layout("id:skeleton-properties")!;
  const words = screen.layout("id:skeleton-text")!;
  const lines = [0, 1].map((row) =>
    screen.layout(`id:skeleton-property-${row}`)!,
  );
  await screen.press("label:ответ");
  await screen.wait(50);
  expect(screen.shows("label:Загрузка заметки")).toBe(false);
  // The headless host gives an editor no lines, so the title's foot is what
  // can be compared.
  const title = screen.layout("label:Название заметки")!;
  near(title.y + title.height, name.y + name.height);
  const properties = screen.layout("label:Свойства заметки")!;
  near(properties.y + properties.height, table.y + table.height);
  ["Тип: Заметка", "Создана: 1 ноя 2026"].forEach((name, row) => {
    const line = screen.layout(`label:${name}`)!;
    near(line.y, lines[row]!.y);
    near(line.height, lines[row]!.height);
  });
  near(screen.layout("text:Текст заметки 1")!.y, words.y);
});

test("skeleton: a note that answers at once shows no shapes", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.press("label:Заметка 1");
  await screen.press("label:ответ");
  expect(screen.shows("label:Загрузка заметки")).toBe(false);
  expect(screen.shows("label:Текст заметки")).toBe(true);
});

test("read ahead: a row under the pointer is read once, before the press", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.hover("label:Заметка 3");
  expect(reads(screen)).toEqual([]);
  await screen.wait(80);
  expect(reads(screen)).toEqual(["note-2"]);
  await screen.press("label:Заметка 3");
  expect(reads(screen)).toEqual(["note-2"]);
  await screen.press("label:ответ");
  expect(screen.shows("label:Текст заметки")).toBe(true);
});

test("read ahead: the pointer passing over the rows reads nothing", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  for (const row of [1, 2, 3, 4]) {
    await screen.hover(`label:Заметка ${row}`);
    await screen.wait(20);
  }
  await screen.hover("label:список");
  await screen.wait(200);
  expect(reads(screen)).toEqual([]);
});

test("read ahead: what was read before the library changed is read again", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.hover("label:Заметка 3");
  await screen.wait(80);
  await screen.press("label:ответ");
  await screen.press("label:список");
  await screen.press("label:Заметка 3");
  expect(reads(screen)).toEqual(["note-2", "note-2"]);
  expect(screen.shows("label:Текст заметки")).toBe(false);
  await screen.press("label:ответ");
  expect(screen.shows("label:Текст заметки")).toBe(true);
});

test("read ahead: an answer kept too long is not used", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.hover("label:Заметка 3");
  await screen.wait(80);
  await screen.press("label:ответ");
  await screen.wait(4000);
  await screen.press("label:Заметка 3");
  expect(reads(screen)).toEqual(["note-2", "note-2"]);
});

const library = (screen: Screen) =>
  screen.texts().find((line) => line.startsWith("в библиотеке"));

test("the top of the library: shown and opened, and no library", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  expect(screen.shows("id:notes-skeleton")).toBe(false);
  expect(screen.shows("label:Заметка 1")).toBe(true);
  expect(library(screen)).toBe("в библиотеке 0");
  const row = screen.layout("label:Заметка 5");
  await screen.press("label:список");
  expect(library(screen)).toBe("в библиотеке 200");
  expect(screen.layout("label:Заметка 5")).toEqual(row);
  // Late, it does not take the library's place.
  await screen.press("label:начало");
  expect(library(screen)).toBe("в библиотеке 200");
});

test("the top of the library: a note opened from it stays when the rest comes", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.press("label:Заметка 2");
  await screen.press("label:ответ");
  expect(screen.shows("text:Текст заметки 2")).toBe(true);
  await screen.press("label:список");
  expect(screen.shows("text:Текст заметки 2")).toBe(true);
  expect(reads(screen)).toEqual(["note-1"]);
});

test("the top of the library: a search waits for all of it", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.press("label:Поиск");
  await screen.type("label:Поиск по заметкам", "Заметка 1");
  await screen.wait(300);
  expect(screen.shows("text:Загрузка заметок")).toBe(true);
  expect(screen.shows("label:Заметка 1")).toBe(false);
  await screen.press("label:список");
  await screen.wait(300);
  expect(screen.shows("label:Заметка 1")).toBe(true);
});

test("the top of the library: the list keeps its place when the rest comes", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.scroll("id:notes-table", 600);
  await screen.wait(50);
  const row = screen.layout("label:Заметка 20");
  await screen.press("label:список");
  await screen.wait(50);
  expect(screen.layout("label:Заметка 20")).toEqual(row);
});

test("the top of the library: «Пустые» wait for all of it", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.press("label:Фильтр");
  await screen.chooseMenuItem("Пустые");
  expect(screen.shows("text:Загрузка заметок")).toBe(true);
  await screen.press("label:список");
  expect(screen.shows("text:Загрузка заметок")).toBe(false);
});

test("the list starts from its top in another order", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.scroll("id:notes-table", 600);
  await screen.press("label:Сортировка");
  await screen.chooseMenuItem("Сначала старые");
  await screen.wait(50);
  const head = screen.layout("text:Название")!;
  const top = screen.layout("label:Заметка 1")!;
  near(top.y, head.y + head.height, 12);
});

test("the top of the library: another order waits for all of it", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.press("label:Сортировка");
  await screen.chooseMenuItem("Сначала старые");
  expect(screen.shows("id:notes-skeleton")).toBe(true);
});

test("the top of the library: a note made meanwhile stands over it", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.press("label:Новая заметка");
  await screen.press("label:к списку");
  expect(screen.shows("label:Своя")).toBe(true);
  expect(screen.shows("label:Заметка 1")).toBe(true);
});

test("read ahead: a note with text of the person's own is not read", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.press("label:Заметка 3");
  await screen.press("label:ответ");
  await screen.type("label:Текст заметки", "ещё");
  await screen.press("label:к списку");
  await screen.hover("label:Заметка 3");
  await screen.wait(80);
  await screen.press("label:Заметка 3");
  expect(reads(screen)).toEqual(["note-2"]);
});

test("the top of the library: its rows offer no menu", async () => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.rightClick("label:Заметка 1");
  expect(screen.menu()).toBeFalsy();
  await screen.press("label:список");
  await screen.rightClick("label:Заметка 1");
  expect(screen.menu()).toBeTruthy();
});

test("read ahead: what was read before a save is not shown after it", async () => {
  const screen = await start(1180);
  await screen.press("label:список");
  await screen.press("label:Заметка 3");
  // Back on the row while its note is still on the way: it is read once more.
  await screen.hover("label:Заметка 4");
  await screen.hover("label:Заметка 3");
  await screen.wait(70);
  expect(reads(screen)).toEqual(["note-2", "note-2"]);
  await screen.press("label:ответ");
  await screen.type("label:Текст заметки", "НОВОЕ ");
  await screen.press("label:к списку");
  expect(screen.texts()).toContain("сохранено note-2");
  await screen.press("label:ответ");
  await screen.press("label:Заметка 3");
  await screen.press("label:ответ");
  expect(screen.texts().some((line) => line.includes("НОВОЕ"))).toBe(true);
  expect(reads(screen)).toHaveLength(3);
});

/// A note opened from the top of a library whose reading then broke.
const cut = async (typed: string) => {
  const screen = await start(1180);
  await screen.press("label:начало");
  await screen.press("label:Заметка 2");
  await screen.press("label:ответ");
  if (typed) await screen.type("label:Текст заметки", typed);
  await screen.press("label:обрыв");
  // Past the pause after which typed text is saved by itself.
  await screen.wait(800);
  return screen;
};

test("a reading broken after the top: typed text stays and is stored later", async () => {
  const screen = await cut("НОВОЕ ");
  const typed = () => screen.texts().some((line) => line.includes("НОВОЕ"));
  expect(typed()).toBe(true);
  expect(screen.texts()).toContain("сохранено note-1");
  await screen.press("label:список");
  await screen.wait(50);
  expect(typed()).toBe(true);
  expect(screen.texts()).toContain("сохранено note-1 note-1");
  await screen.press("label:к списку");
  await screen.press("label:Заметка 2");
  await screen.press("label:ответ");
  expect(typed()).toBe(true);
});

test("a reading broken after the top: an open note stays, and closes once the library comes without it", async () => {
  const screen = await cut("");
  expect(screen.shows("label:Текст заметки")).toBe(true);
  await screen.press("label:список без второй");
  expect(screen.shows("label:Текст заметки")).toBe(false);
  expect(screen.shows("label:Заметка 1")).toBe(true);
  expect(screen.shows("label:Заметка 2")).toBe(false);
});
