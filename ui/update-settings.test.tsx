import { expect, open, test } from "nsh/test";

test("a check offers the release, the download runs and the restart asks the host", async () => {
  const app = await open("./update-settings.host.tsx", {
    width: 900,
    height: 700,
  });
  expect(app.texts().join("\n")).toContain("Версия 0.0.4, сборка 4000");
  await app.press("Проверить");
  await app.waitFor("text:Доступна версия 0.0.5.", { timeout: 5000 });
  expect(app.texts().join("\n")).toContain("Голосовые заметки и общий поиск.");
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
});

test("the settings page offers the update check", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 900 });
  await app.press("Настройки");
  await app.press("label:Обновления");
  const shown = app.texts().join("\n");
  expect(shown).toContain("Обновления");
  expect(shown).toContain("Проверка обновлений");
});
