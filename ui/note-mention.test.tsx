import { expect, open, test } from "nsh/test";

async function onFreshLine(platform?: "macos") {
  const app = await open("./notes-fixture.tsx", {
    width: 1180,
    height: 820,
    ...(platform ? { platform } : {}),
  });
  await app.press("label:Заметка 2");
  await app.press("label:Текст заметки");
  await app.keyboard.press("mod+ArrowDown");
  await app.keyboard.press("enter");
  return app;
}

test("an @ lists the notes, and the words after it narrow the list", async () => {
  const app = await onFreshLine();
  await app.type("label:Текст заметки", "@");
  expect(app.layout("id:note-picker")).toBeTruthy();
  await app.type("label:Найти заметку", "Заметка 13");
  expect(app.layout("label:Сослаться на «Заметка 13»")).toBeTruthy();
  expect(app.layout("label:Сослаться на «Заметка 1»")).toBeFalsy();
});

test("Enter names the note, and a press on the name opens it", async () => {
  const app = await onFreshLine();
  await app.type("label:Текст заметки", "@");
  await app.type("label:Найти заметку", "Заметка 13");
  await app.keyboard.press("enter");
  expect(app.layout("id:note-picker")).toBeFalsy();
  await app.press("label:Заметка «Заметка 13»");
  expect(app.texts().join(" ")).toContain("Текст заметки 13");
});

test("a press on a row names its note", async () => {
  const app = await onFreshLine();
  await app.type("label:Текст заметки", "@");
  await app.type("label:Найти заметку", "Заметка 13");
  await app.press("label:Сослаться на «Заметка 13»");
  expect(app.layout("label:Заметка «Заметка 13»")).toBeTruthy();
});

test("Escape leaves the @ as a letter, and so does a name nobody has", async () => {
  const app = await onFreshLine();
  await app.type("label:Текст заметки", "@");
  await app.keyboard.press("escape");
  await app.type("label:Текст заметки", "Зам");
  expect(app.layout("id:note-picker")).toBeFalsy();
  await app.keyboard.press("enter");
  await app.type("label:Текст заметки", "@");
  await app.type("label:Найти заметку", "нет такой");
  await app.keyboard.press("enter");
  expect(app.layout("id:note-picker")).toBeFalsy();
  expect(app.texts().join(" ")).toContain("@Зам");
  expect(app.texts().join(" ")).toContain("@нет такой");
});

test("leaving the text closes the list", async () => {
  const app = await onFreshLine();
  await app.type("label:Текст заметки", "@");
  await app.press("label:Название заметки");
  expect(app.layout("id:note-picker")).toBeFalsy();
});

test("a mention takes the accent under the pointer and gives it back", async () => {
  const app = await onFreshLine("macos");
  await app.type("label:Текст заметки", "@");
  await app.type("label:Найти заметку", "Заметка 13");
  await app.keyboard.press("enter");
  const link = "label:Заметка «Заметка 13»";
  const color = () => app.spanStyle("text:Заметка 13").color;
  const plain = color();
  await app.hover(link);
  expect(color()).not.toEqual(plain);
  await app.hover("label:Название заметки");
  expect(color()).toEqual(plain);
});
