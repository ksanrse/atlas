import { expect, open, test } from "nsh/test";
import { fallback } from "./state";

// The window's own path, not the preview's: the host hands in the snapshot the
// Rust side builds, and this one says its storage failed. That is what a person
// sees with Mundus stopped — and the composer must keep what they typed.
const MESSAGE = "Engine не запущен. Запустите Mundus и повторите загрузку.";

function offline() {
  return {
    ...fallback,
    todos: [],
    journalEntries: [],
    storage: { state: "error", message: MESSAGE },
  };
}

test("a window with a failed Engine shows its message, not an empty list", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    host: { params: { atlas: offline() }, handlers: { command: null } },
  });
  await app.press("Задачи");
  await app.waitFor(`text:${MESSAGE}`);
  // An unreadable list is not an empty one.
  expect(app.texts()).not.toContain("Задач пока нет");
  expect(app.count("label:Повторить загрузку задач")).toEqual(1);
});

test("a window with a failed Engine keeps the journal text in the field", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    host: { params: { atlas: offline() }, handlers: { command: null } },
  });
  // The journal is the landing screen now; its composer takes the write.
  await app.press("Дневник");
  await app.type("Новая запись в дневник", "вторая мысль");
  await app.press("Отправить запись");
  // The bridge answered nothing: the entry was never stored, so the text is
  // still the person's to keep.
  expect(app.value("Новая запись в дневник")).toEqual("вторая мысль");
});
