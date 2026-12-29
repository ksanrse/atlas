// The updates settings card: a check finds a release, the download runs, the
// restart asks the host, and a failed check says so in Russian.
//
//   nsh test ui/update-settings.test.tsx
//   nsh test --filter "update"

import { expect, open, test } from "nsh/test";

test("a check offers the release, the download runs and the restart asks the host", async () => {
  const app = await open("./update-settings.host.tsx", {
    width: 900,
    height: 700,
  });
  expect(app.texts().join("\n")).toContain("Версия 0.0.4, сборка 4000");
  expect(app.texts().join("\n")).not.toContain("Проверка ещё не выполнялась.");
  await app.press("Проверить");
  await app.waitFor("text:Доступна версия 0.0.5.", { timeout: 5000 });
  expect(app.texts().join("\n")).toContain("Голосовые заметки и общий поиск.");
  // The card and the corner notice read one phase: the check from the card
  // raises the capsule too.
  expect(app.shows("id:update-notice")).toBe(true);
  await app.press("Скачать");
  await app.waitFor("text:Версия 0.0.5 скачана и ждёт перезапуска.", {
    timeout: 5000,
  });
  await app.press("Перезапустить");
  await app.waitFor("text:Actions: check:stable,download,install,quit:true", {
    timeout: 5000,
  });
});

test("a failed check says so in Russian and leaves the section usable", async () => {
  const app = await open("./update-settings.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.press("Режим: сбой");
  await app.press("Проверить");
  await app.waitFor("text:Сервер выпуска временно недоступен.", {
    timeout: 5000,
  });
  expect(app.texts().join("\n")).not.toContain("Доступна версия");
  // The failure stays in the card; the corner notice keeps out of it.
  expect(app.shows("id:update-notice")).toBe(false);
});

test("the settings page offers the update card", async () => {
  const app = await open("./test-app.tsx", { width: 1200, height: 900 });
  await app.press("Настройки");
  await app.press("label:Общие");
  const shown = app.texts().join("\n");
  expect(shown).toContain("Общие");
  expect(shown).toContain("Канал обновлений");
  expect(shown).not.toContain("Проверка ещё не выполнялась.");
});
