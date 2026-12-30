import { expect, open, test } from "nsh/test";

const BODY = "label:Текст заметки";
const WAITS = "label:Загрузка заметки";
const FAILED = "Не удалось прочитать заметку";
const TAKE = "Взять новую";
const SAVE = 900;
/// Longer than the page before is kept up.
const SLOW = 660;

type Screen = Awaited<ReturnType<typeof open>>;
const start = () =>
  open("./note-body-fixture.tsx", { width: 1180, height: 820 });
const page = (screen: Screen) => screen.texts().join("|");
const log = (screen: Screen, of: string) =>
  screen
    .texts()
    .join("\n")
    .split("\n")
    .filter((line) => line.startsWith(`${of} `));
async function act(screen: Screen, keys: string) {
  for (const key of keys) await screen.keyboard.press(`mod+${key}`);
}

test("текст заметки: открывается прочитанное, а не то, что было в списке", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  expect(page(screen)).toContain("текст первой");
  expect(page(screen)).not.toContain("старое из списка");
  await screen.type(BODY, "моё ");
  await screen.wait(SAVE);
  expect(log(screen, "save").length).toBe(1);
  expect(log(screen, "save")[0]).toContain("save a v1");
});

test("текст заметки: старый ответ после перехода отброшен", async () => {
  const screen = await start();
  await act(screen, "156");
  await screen.wait(SLOW);
  expect(screen.shows(WAITS)).toBe(true);
  await act(screen, "3");
  await screen.wait(20);
  expect(page(screen)).toContain("текст второй");
  await act(screen, "2");
  await screen.wait(20);
  expect(page(screen)).toContain("текст второй");
  expect(page(screen)).not.toContain("текст первой");
  expect(page(screen)).toContain("открыта: b Вторая");
  await screen.type(BODY, "моё ");
  await screen.wait(SAVE);
  expect(log(screen, "save").join()).toContain("save b v1");
  expect(log(screen, "save").join()).not.toContain("save a");
});

test("текст заметки: отказ виден, повтор читает снова", async () => {
  const screen = await start();
  await act(screen, "45");
  await screen.wait(50);
  expect(page(screen)).toContain(FAILED);
  expect(screen.shows(BODY)).toBe(false);
  await act(screen, "8");
  await screen.press("label:Повторить");
  await screen.wait(50);
  expect(page(screen)).toContain(FAILED);
  await act(screen, "4");
  await screen.press("label:Повторить");
  await screen.wait(50);
  expect(page(screen)).toContain("текст первой");
  expect(page(screen)).not.toContain(FAILED);
  expect(log(screen, "save")).toEqual([]);
});

test("текст заметки: пока текста нет, сохранять нечего и писать некуда", async () => {
  const screen = await start();
  await act(screen, "15");
  await screen.wait(SLOW);
  expect(screen.shows(WAITS)).toBe(true);
  expect(screen.shows(BODY)).toBe(false);
  expect(screen.shows("label:Название заметки")).toBe(false);
  await screen.keyboard.press("z");
  await act(screen, "8");
  await screen.wait(SAVE);
  await act(screen, "7");
  expect(log(screen, "save")).toEqual([]);
});

test("текст заметки: набранное, пока читается следующая, остаётся у прежней", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await act(screen, "1");
  await screen.press(BODY);
  await act(screen, "6");
  await screen.keyboard.press("z");
  await screen.wait(SLOW);
  expect(screen.shows(WAITS)).toBe(true);
  await act(screen, "2");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("текст второй");
  const saves = log(screen, "save");
  expect(saves.length).toBe(1);
  expect(saves[0]).toContain("save a v1");
  expect(saves[0]).toContain("z");
});

// Two guards stand here: a page that waits has no editor, and nothing is saved
// from a page that is not ready. With both gone the name typed into the bar
// sends the text of the note before under the id of the next one.
test("текст заметки: имя, набранное на странице ожидания, не уносит чужой текст", async () => {
  const screen = await start();
  await act(screen, "l");
  await screen.wait(50);
  await screen.wheel(BODY, { y: 600 });
  await screen.wait(50);
  await screen.press("label:Переименовать заметку");
  await act(screen, "16");
  await screen.wait(SLOW);
  expect(screen.shows(WAITS)).toBe(true);
  for (const key of ["z", "enter"]) await screen.keyboard.press(key);
  await screen.wait(SAVE);
  await act(screen, "8");
  expect(
    log(screen, "save").filter((line) => !line.includes("save t ")),
  ).toEqual([]);
  await act(screen, "2");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("открыта: b Вторая");
  expect(page(screen)).toContain("текст второй");
  expect(log(screen, "save").join()).not.toContain("save b");
});

test("текст заметки: быстрый ответ меняет страницу без пустой", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await act(screen, "1");
  await act(screen, "6");
  expect(page(screen)).toContain("текст первой");
  expect(page(screen)).toContain("открыта: b Вторая");
  await act(screen, "2");
  expect(page(screen)).toContain("текст второй");
});

test("текст заметки: возврат к странице, которая ещё стоит", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await act(screen, "1g");
  expect(page(screen)).toContain("открыта: a Первая");
  await act(screen, "2");
  await screen.wait(SLOW);
  expect(page(screen)).toContain("текст первой");
  expect(screen.shows(WAITS)).toBe(false);
});

test("текст заметки: закрытая во время чтения не открывается сама", async () => {
  const screen = await start();
  await act(screen, "157");
  await act(screen, "2");
  await screen.wait(SLOW);
  expect(page(screen)).toContain("открыта: ничего");
  expect(screen.shows(BODY)).toBe(false);
});

test("текст заметки: удаление во время чтения называет версию из списка", async () => {
  const screen = await start();
  await act(screen, "15");
  await screen.wait(SLOW);
  await act(screen, "02");
  await screen.wait(50);
  expect(page(screen)).toContain("открыта: ничего");
  expect(page(screen)).not.toContain("текст первой");
  expect(log(screen, "delete")).toEqual(["delete a v1"]);
});

test("текст заметки: удалённая в другом месте не открывается", async () => {
  const screen = await start();
  await act(screen, "u5");
  await screen.wait(SLOW);
  expect(page(screen)).toContain("открыта: ничего");
  expect(page(screen)).not.toContain(FAILED);
});

test("текст заметки: неудачное чтение чужой правки не трогает страницу", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await act(screen, "4j");
  await screen.wait(SLOW);
  expect(page(screen)).toContain("текст первой");
  expect(page(screen)).not.toContain(FAILED);
  await act(screen, "4");
  await screen.wait(5100);
  expect(page(screen)).toContain("чужая правка");
});

test("текст заметки: набранное за время чтения чужой правки не пропадает", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await act(screen, "1j");
  await screen.type(BODY, "моё ");
  await act(screen, "2");
  await screen.wait(50);
  expect(page(screen)).toContain("моё ");
  expect(log(screen, "save")[0]).toContain("save a v1");
});

test("текст заметки: экспорт неоткрытой читает её", async () => {
  const screen = await start();
  await act(screen, "9");
  await screen.wait(50);
  expect(log(screen, "md")).toEqual(["md Первая текст первой"]);
  await act(screen, "49");
  await screen.wait(50);
  expect(log(screen, "md").length).toBe(1);
});

/// The person's own text, refused over somebody else's change.
async function refused() {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await screen.type(BODY, "моё ");
  await act(screen, "j");
  await screen.wait(50);
  expect(page(screen)).toContain(TAKE);
  return screen;
}

test("текст заметки: «Взять новую» отдаёт своё только за прочитанное", async () => {
  const screen = await refused();
  await act(screen, "4");
  await screen.press(`label:${TAKE}`);
  await screen.wait(50);
  expect(screen.texts()).toContain("моё текст первой");
  expect(page(screen)).toContain(FAILED);
  await act(screen, "4");
  await screen.press(`label:${TAKE}`);
  await screen.wait(50);
  expect(screen.texts()).toContain("чужая правка");
  expect(screen.texts()).not.toContain("моё текст первой");
  expect(page(screen)).not.toContain(FAILED);
});

test("текст заметки: набранное после «Взять новую» остаётся", async () => {
  const screen = await refused();
  await act(screen, "1");
  await screen.press(`label:${TAKE}`);
  await screen.type(BODY, "ещё ");
  await act(screen, "2");
  await screen.wait(50);
  expect(page(screen)).toContain("ещё ");
  expect(page(screen)).toContain(TAKE);
});

test("текст заметки: после сохранения удаление называет новую версию", async () => {
  const screen = await start();
  await act(screen, "5");
  await screen.wait(50);
  await screen.type(BODY, "моё ");
  await screen.wait(SAVE);
  await act(screen, "0");
  expect(log(screen, "delete")).toEqual(["delete a v1+"]);
});

test("заметка с картинками: открытие и закрытие без правок не пишет в Engine", async () => {
  const screen = await start();
  await act(screen, "v");
  await screen.wait(50);
  expect(page(screen)).toContain("Соседний абзац");
  await act(screen, "78");
  await screen.wait(SAVE);
  expect(log(screen, "save")).toEqual([]);
});

test("заметка с картинками: правка соседнего абзаца не меняет картинки", async () => {
  const screen = await start();
  await act(screen, "v");
  await screen.wait(50);
  await screen.type(BODY, "правка ");
  await screen.wait(SAVE);
  const saves = log(screen, "save");
  expect(saves.length).toBe(1);
  expect(saves[0]).toContain("save p v1 ");
  const doc = JSON.parse(saves[0]!.slice("save p v1 ".length)) as {
    content: unknown[];
  };
  const pixel = `mundus://image/${"a".repeat(64)}`;
  expect(doc.content[0]).toEqual({
    type: "paragraph",
    content: [{ type: "text", text: "правка Соседний абзац" }],
  });
  expect(doc.content[1]).toEqual({
    type: "paragraph",
    content: [
      { type: "text", text: "До " },
      {
        type: "image",
        attrs: { alt: "схема", src: pixel, title: null },
      },
      { type: "text", text: " после" },
    ],
  });
  expect(doc.content[2]).toEqual({
    type: "paragraph",
    content: [
      {
        type: "image",
        attrs: { alt: "схема", src: pixel, title: null },
        marks: [
          {
            type: "link",
            attrs: { href: "https://example.com/page", title: null },
          },
        ],
      },
    ],
  });
});

test("заметка с картинками: тема и фоновое обновление без правок не пишут в Engine", async () => {
  const screen = await start();
  await act(screen, "v");
  await screen.wait(50);
  await act(screen, "t");
  await screen.wait(50);
  await act(screen, "y");
  await screen.wait(50);
  await act(screen, "b");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("Фоновая правка");
  expect(log(screen, "save")).toEqual([]);
});
