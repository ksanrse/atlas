import { expect, open, test } from "nsh/test";

test("mobile note shows header bar, editable title, metadata, and persists multiple consecutive edits", async () => {
  const app = await open("./mobile-notes-fixture.tsx", {
    width: 390,
    height: 760,
  });
  await app.waitFor("text:План недели");
  await app.press("label:План недели");
  await app.waitFor("label:Назад к заметкам");
  await app.waitFor("label:Название заметки");
  await app.waitFor("label:Свойства заметки");

  const opened = app.texts();
  expect(opened).toContain("Заметки");
  expect(opened).toContain("План недели");
  expect(opened.some((t) => t.startsWith("Заметка · Создана"))).toBe(true);

  // First edit: rename title and wait for autosave to land in mobile-store.
  await app.type("label:Название заметки", " 1");
  await app.waitFor("text:SAVED:План недели 1", { timeout: 3000 });

  // Second edit after first save confirmed: proves confirmNoteSave cleared
  // note-save's sending() lock so subsequent edits are not trapped in kept[].
  await app.type("label:Название заметки", "2");
  await app.waitFor("text:SAVED:План недели 12", { timeout: 3000 });

  // Navigate back and verify updated title is shown in the library list.
  await app.press("label:Назад к заметкам");
  await app.waitFor("text:План недели 12");
});
