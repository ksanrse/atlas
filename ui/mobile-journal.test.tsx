import { expect, open, test } from "nsh/test";

test("mobile journal renders voice entry and updates recycled cells reactively", async () => {
  const app = await open("./mobile-journal-fixture.tsx", {
    width: 390,
    height: 760,
  });
  await app.waitFor("text:Запись номер 25");
  const shown = app.texts();
  expect(shown).toContain("25");
  expect(shown).toContain("Голосовая запись");
  expect(shown).toContain("0:36");
  expect(shown.indexOf("Голосовая запись")).toBeLessThan(
    shown.indexOf("Запись номер 25"),
  );

  // Replacing the list forces NSH <List> to recycle existing cells with new
  // row values: stale cells would keep showing "Запись номер 25".
  await app.press("Заменить записи");
  await app.waitFor("text:Обновлённая вторая");
  const updated = app.texts();
  expect(updated).toContain("Обновлённая первая");
  expect(updated).toContain("Обновлённая вторая");
  expect(updated).not.toContain("Запись номер 25");
  expect(updated.indexOf("Обновлённая первая")).toBeLessThan(
    updated.indexOf("Обновлённая вторая"),
  );
});
