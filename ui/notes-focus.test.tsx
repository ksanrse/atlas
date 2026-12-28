import { expect, open, test } from "nsh/test";

async function type(app: any, line: string) {
  for (const key of line) {
    await app.keyboard.press(
      key === " " ? "space" : key === "#" ? "shift+3" : key,
    );
    await app.wait(40);
  }
}

// The Engine answers a save with the whole library, and the page used to be
// built again from it: the caret went away a second after the first word, and
// everything typed next went nowhere.
test("the caret stays in the note when its save comes back", async () => {
  const app = await open("./notes-focus-fixture.tsx", {
    width: 1180,
    height: 820,
  });
  await app.press("label:Заметка 2");
  await app.press("label:Текст заметки");
  await app.keyboard.press("mod+ArrowDown");
  await app.keyboard.press("enter");
  await type(app, "one");
  await app.wait(1200);
  await type(app, "two");
  await app.keyboard.press("enter");
  await type(app, "# head");
  await app.wait(1200);
  await type(app, "ing");
  expect(app.texts()).toContain("onetwo");
  expect(app.texts()).toContain("heading");
});
