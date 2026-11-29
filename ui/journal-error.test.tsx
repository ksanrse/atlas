import { expect, open, test } from "nsh/test";

const MESSAGE = "Engine не отвечает: запустите Mundus и повторите загрузку.";

// An Engine that is down must say so: the store's own Russian text, a retry,
// and no "no entries yet", which would read as a healthy, empty account.
test("shows the Engine's message instead of an empty journal", async () => {
  const app = await open("./journal-error-fixture.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor(`text:${MESSAGE}`);
  expect(app.texts()).not.toContain("Записей пока нет");
  expect(app.count("label:Повторить загрузку дневника")).toEqual(1);
});

test("clears the banner when the retry reaches the Engine", async () => {
  const app = await open("./journal-error-fixture.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor(`text:${MESSAGE}`);
  await app.press("Повторить загрузку дневника");
  expect(app.texts()).not.toContain(MESSAGE);
});

// The text of a create that never reached the Engine stays in the field: the
// composer is cleared by the confirmation, not by the button.
test("keeps the journal text when the create is not confirmed", async () => {
  const app = await open("./journal-error-fixture.tsx", {
    width: 900,
    height: 700,
  });
  await app.type("Новая запись в дневник", "вторая мысль");
  await app.press("Отправить запись");
  expect(app.value("Новая запись в дневник")).toEqual("вторая мысль");
});
