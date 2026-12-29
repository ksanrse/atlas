import { expect, open, test } from "nsh/test";
import { fallback } from "./state";

// The window's own path with a bridge that never answers: whatever the screen
// does here, it does without the Engine having stored anything.
function openJournal(texts: string[]) {
  return open("./test-app.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    host: {
      params: {
        atlas: {
          ...fallback,
          todos: [],
          journalEntries: texts.map((text, index) => ({
            id: `entry-${index}`,
            text,
            createdAt: new Date(Date.UTC(2026, 0, index + 1, 12)).toISOString(),
          })),
        },
      },
      handlers: { command: null },
    },
  });
}

test("data loss: an unconfirmed edit keeps the editor and its text", async () => {
  const app = await openJournal(["старый текст"]);
  await app.press("Дневник");
  await app.rightClick("старый текст");
  await app.chooseMenuItem("Изменить");
  await app.clear("Текст записи");
  await app.type("Текст записи", "длинная правка");
  await app.press("Сохранить");
  expect(app.value("Текст записи")).toEqual("длинная правка");
});

test("data loss: search shows the newest journal matches", async () => {
  const app = await openJournal(
    Array.from({ length: 12 }, (_, index) => `кофе номер ${index + 1}.`),
  );
  await app.press("Поиск");
  await app.type("Поисковый запрос", "кофе номер");
  // Only the palette draws a match; the page behind shows every entry once.
  expect(app.count("text:кофе номер 12.")).toEqual(2);
  expect(app.count("text:кофе номер 1.")).toEqual(1);
});

test("data loss: a take that was not saved says so and offers a retry", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    host: {
      params: {
        atlas: {
          ...fallback,
          todos: [],
          journalEntries: [
            {
              id: "local-1",
              text: "",
              createdAt: "2026-01-01T12:00:00.000Z",
              voice: { durationMs: 4200, peaks: [10, 60, 30], data: "" },
              unsaved: true,
            },
          ],
        },
      },
      handlers: { command: null },
    },
  });
  await app.press("Дневник");
  expect(app.texts()).toContain("Не сохранено");
  expect(app.count("label:Повторить сохранение голосовой записи")).toEqual(1);
  await app.rightClick("0:04");
  expect(
    app
      .menu()
      ?.map((item) => item.label)
      .filter(Boolean)
      .join(","),
  ).toEqual("Повторить сохранение,Удалить");
});

test("data loss: Escape and Cancel while the answer is on its way", async () => {
  const app = await openJournal(["старый текст"]);
  await app.press("Дневник");
  await app.rightClick("старый текст");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", " и правка");
  await app.press("Сохранить");
  await app.keyboard.press("escape");
  expect(app.value("Текст записи")).toEqual("старый текст и правка");
  // Only the person's own Cancel drops the text; the stored entry stays.
  await app.press("Отмена");
  expect(app.texts()).toContain("старый текст");
});

test("data loss: a removed entry hands its unsaved text to the composer", async () => {
  const app = await open("./journal-removed-fixture.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
  });
  await app.rightClick("старый текст");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", " и правка");
  await app.press("Убрать запись");
  expect(app.value("Новая запись в дневник")).toEqual("старый текст и правка");
});

test("data loss: editing another entry keeps a failed edit", async () => {
  const app = await openJournal(["первая запись", "вторая запись"]);
  await app.press("Дневник");
  await app.rightClick("первая запись");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", " и правка");
  // The bridge never answers: this is the write that failed.
  await app.press("Сохранить");
  await app.rightClick("вторая запись");
  await app.chooseMenuItem("Изменить");
  expect(app.value("Текст записи")).toEqual("первая запись и правка");
  // Cancel is the way out, and then the other entry opens as usual.
  await app.press("Отмена");
  await app.rightClick("вторая запись");
  await app.chooseMenuItem("Изменить");
  expect(app.value("Текст записи")).toEqual("вторая запись");
});
