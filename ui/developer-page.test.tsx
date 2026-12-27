// The developers' page: supported types open as code blocks, the benchmark
// exports a report, quick search finds notes, and the dev demo runs the whole
// update flow against fake ports.
//
//   nsh test ui/developer-page.test.tsx
//   nsh test --filter "dev demo"

import { expect, open, test } from "nsh/test";

test("a supported type opens as a code block under its icon", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 820 });
  await app.press("Для разработчиков");
  expect(app.texts().join("\n")).not.toContain("objects.list");
  await app.press("Тип Дневник");
  const shown = app.texts().join("\n");
  expect(shown).toContain("objects.list");
  expect(shown).toContain("core.note");
  expect(shown).not.toContain("Пример результата");
});

test("developer tools export a full benchmark report", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 820 });
  await app.press("Для разработчиков");
  await app.press("Запустить полный тест");
  await app.waitFor("label:Скопировать отчёт JSON", { timeout: 15000 });
  await app.press("Скопировать отчёт JSON");
  const report = JSON.parse(app.clipboard() ?? "");
  expect(report.stages.length).toBe(12);
  expect(
    report.stages
      .slice(-2)
      .map((stage: { syntheticNotes: number }) => stage.syntheticNotes),
  ).toEqual([10_000, 100_000]);
  expect(report.stages[0].frameIntervalsMs.length).toBeGreaterThan(0);
  expect(report.stages[11].scrollJumps.length).toBe(4);
});

test("quick search opens a matching note from Ctrl+K", async () => {
  const app = await open("./tabs-fixture.tsx", {
    width: 1200,
    height: 820,
    platform: "windows",
  });
  await app.keyboard.press("ctrl+k");
  await app.type("Поисковый запрос", "из недавних");
  await app.press("text:Долгая заметка >> nth=1");
  expect(app.texts()).toContain("Тело заметки, открытой из недавних.");
});

test("the dev demo exercises the whole flow without a package", async () => {
  const app = await open("./developer-page.host.tsx", {
    width: 900,
    height: 700,
    host: { params: { noVersion: true } },
  });
  // No package version: the real updater is out, and the dev row on the
  // developers' page offers the demo instead.
  const shown = app.texts().join("\n");
  expect(shown).toContain("Демо обновления");
  await app.press("Включить демо");
  // The toggle kicks a check on the fake ports: the capsule appears with the
  // invented release.
  await app.waitFor("text:Доступна версия 99.0.0-dev", { timeout: 5000 });
  expect(app.shows("id:update-notice")).toBe(true);
  await app.press("label:Скачать");
  await app.waitFor("text:Версия 99.0.0-dev готова", { timeout: 5000 });
  await app.press("label:Перезапустить");
  // The fake restart installs nothing and quits nothing: it resets the
  // simulation, so the capsule goes away and no quit reaches the host.
  await app.waitUntil(() => !app.shows("id:update-notice"));
  expect(app.texts().join("\n")).not.toContain("quit:");
  expect(app.texts().join("\n")).not.toContain("install");
});
