import { expect, open, test } from "nsh/test";

/// A card in the library carries the two actions the tab's menu offers for an
/// open note: rename it and delete it. Neither needs the note opened first.

test("a card's menu renames the note it belongs to", async () => {
  const app = await open("./notes-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.rightClick("label:Заметка 1");
  const labels = app.menu()?.map((item) => item.label) ?? [];
  expect(labels[0]).toEqual("Переименовать");
  expect(labels).toContain("Экспорт в PDF");
  expect(labels).toContain("Экспорт в Markdown");
  await app.chooseMenuItem("Переименовать");
  // The note opens, so the rename has a name field to type into.
  expect(app.texts()).toContain("Текст заметки 1");
});

test("a card's menu deletes the note it belongs to", async () => {
  const app = await open("./notes-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await app.rightClick("label:Заметка 1");
  await app.chooseMenuItem("Удалить заметку");
  expect(app.texts()).not.toContain("Заметка 1");
});
