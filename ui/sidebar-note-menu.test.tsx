import { expect, open, test } from "nsh/test";

/// A note in the sidebar's «Недавние» carries the menu of its three dots.

test("a recent note is deleted from the sidebar", async () => {
  const app = await open("./tabs-fixture.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
        { kind: "note", id: "seed:other", title: "Другая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
  await app.press("id:page >> label:Долгая заметка");
  await app.waitFor("Тело заметки, открытой из недавних.");
  await app.rightClick("id:recent-notes >> label:Долгая заметка");
  const labels = app.menu()?.map((item) => item.label);
  expect(labels).toContain("Экспорт в PDF");
  expect(labels).toContain("Экспорт в Markdown");
  await app.chooseMenuItem("Удалить заметку");
  await app.wait(400);
  expect(app.count("label:Долгая заметка")).toEqual(0);
  expect(app.texts()).not.toContain("Тело заметки, открытой из недавних.");
  expect(app.count("label:Другая заметка")).toBeGreaterThan(0);
});
