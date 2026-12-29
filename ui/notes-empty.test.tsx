import { expect, open, test } from "nsh/test";

const BODY = "label:Текст заметки";

/// A note with no words: the library says what is in it, and calls empty only
/// the one with nothing at all.

test("пустая заметка: фильтр «Пустые» оставляет только её", async () => {
  const app = await open("./notes-empty-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  expect(app.texts()).toContain("Написанная");
  await app.press("label:Фильтр");
  await app.chooseMenuItem("Пустые");
  const left = app.texts();
  expect(left).toContain("Чистый лист");
  for (const title of [
    "Написанная",
    "С таблицей",
    "С картинкой",
    "Со всем сразу",
    "С неизвестным",
    "Нечитаемая",
    "С голосом",
  ])
    expect(left).not.toContain(title);
});

test("пустая заметка: узкий список говорит, что в заметке без слов", async () => {
  const app = await open("./notes-empty-fixture.tsx", {
    width: 480,
    height: 820,
  });
  const said = (line: string) =>
    app.texts().filter((text) => text === line).length;
  expect(said("Две недели до переезда.")).toBe(1);
  expect(said("Пустая заметка")).toBe(1);
  expect(said("Таблица")).toBe(1);
  expect(said("Картинка")).toBe(1);
  expect(said("Голосовая запись")).toBe(1);
  expect(said("Без текста")).toBe(3);
});

test("пустая заметка: со словами она уходит из «Пустых»", async () => {
  const app = await open("./notes-empty-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.press("label:Чистый лист");
  await app.press(BODY);
  await app.type(BODY, "первые слова");
  await new Promise((done) => setTimeout(done, 1500));
  await app.keyboard.press("mod+j");
  await app.press("label:Фильтр");
  await app.chooseMenuItem("Пустые");
  expect(app.texts()).not.toContain("Чистый лист");
});
