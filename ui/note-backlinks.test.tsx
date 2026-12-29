import { expect, open, test } from "nsh/test";
import { createBacklinks } from "./note-backlinks";

const BODY = "label:Текст заметки";

async function app() {
  return open("./notes-fixture.tsx", { width: 1180, height: 820 });
}

test("a note nobody names has no block", async () => {
  const screen = await app();
  await screen.press("label:Заметка 2");
  expect(screen.layout("id:note-backlinks")).toBeFalsy();
});

test("a link just written shows on the note it names, and leads back", async () => {
  const screen = await open("./notes-backlinks-fixture.tsx", {
    width: 1180,
    height: 820,
  });
  await screen.press("label:Заметка 2");
  await screen.press(BODY);
  await screen.keyboard.press("mod+ArrowDown");
  await screen.keyboard.press("enter");
  await screen.type(BODY, "Смета для ");
  await screen.type(BODY, "@");
  await screen.type("label:Найти заметку", "Заметка 13");
  await screen.keyboard.press("enter");
  await new Promise((done) => setTimeout(done, 1500));
  await screen.press("label:Заметка «Заметка 13»");
  // At the foot of the page, however few the lines of text.
  const line = screen.layout("id:note-backlinks")!;
  const facts = screen.layout("label:Свойства заметки")!;
  expect(line.y + line.height).toBe(820);
  expect(screen.texts()).not.toContain("Заметка 2");
  await screen.press("label:Где упоминается: 1");
  // The table unfolds under the line, and nothing above it moves.
  expect(screen.layout("label:Свойства заметки")!).toEqual(facts);
  const table = screen.layout("id:note-backlinks-list")!;
  expect(screen.layout("id:note-backlinks")!.y).toBe(line.y);
  expect(table.y).toBeGreaterThan(line.y + 30);
  // The name on the left, the icon on the right.
  const name = screen.layout("id:note-backlinks-list >> text:Заметка 2")!;
  expect(name.x - table.x).toBeLessThan(10);
  // The page is longer by the table: its end is a scroll away.
  await screen.wheel("label:Текст заметки", { y: 2000 });
  await screen.wait(600);
  const end = screen.layout("id:note-backlinks")!;
  expect(end.y + end.height).toBe(820);
  // A second press folds it back.
  await screen.press("label:Где упоминается: 1");
  await screen.wait(300);
  expect(screen.layout("id:note-backlinks-list")).toBeFalsy();
  expect(screen.layout("id:note-backlinks")!).toEqual(line);
  await screen.press("label:Где упоминается: 1");
  await screen.wheel("label:Текст заметки", { y: 2000 });
  await screen.wait(600);
  await screen.press("label:Открыть «Заметка 2»");
  expect(screen.texts().join(" ")).toContain("Текст заметки 2");
});

test("in a note with code the line is at the foot too, and goes with the link", async () => {
  const screen = await open("./notes-backlinks-fixture.tsx", {
    width: 1180,
    height: 820,
  });
  await screen.press("label:Скрипт выпуска");
  const list = screen.layout("id:note-backlinks")!;
  expect(list.y + list.height).toBe(820);
  const code = screen.layout("label:Код")!;
  await screen.press("label:Где упоминается: 1");
  expect(screen.layout("id:note-backlinks-list")).toBeTruthy();
  expect(screen.layout("id:note-backlinks")!.y).toBe(list.y);
  expect(screen.layout("label:Код")!).toEqual(code);
  await screen.keyboard.press("mod+u");
  expect(screen.layout("id:note-backlinks")).toBeFalsy();
});

for (const name of ["Долгая", "Долгая с кодом"]) {
  test(`the end of a tall note shows who names it: ${name}`, async () => {
    const screen = await open("./notes-backlinks-fixture.tsx", {
      width: 1180,
      height: 820,
    });
    await screen.press(`label:${name}`);
    await screen.wait(200);
    expect(screen.layout("id:note-backlinks")!.y).toBeGreaterThan(820);
    await screen.wheel("label:Текст заметки", { y: 20000 });
    await screen.wait(600);
    const list = screen.layout("id:note-backlinks")!;
    expect(list.y).toBeGreaterThan(0);
    // Both kinds of note end with it.
    expect(list.y + list.height).toBe(820);
    await screen.press("label:Где упоминается: 1");
    expect(screen.layout("id:note-backlinks")!.y).toBe(list.y);
    await screen.wheel("label:Текст заметки", { y: 2000 });
    await screen.wait(600);
    await screen.press(`label:Открыть «Ссылка на ${name}»`);
    expect(screen.texts()).toContain(`Ссылка на ${name}`);
  });
}

test("the index follows a note that is edited and a note that is gone", () => {
  const to = (id: string, updatedAt: string, target?: string) => ({
    id,
    updatedAt,
    links: target ? [{ id: target, before: "см. ", after: "" }] : undefined,
  });
  const index = createBacklinks();
  // The third one names itself, which is no mention.
  index.sync([to("a", "1", "c"), to("b", "2", "c"), to("c", "1", "c")]);
  expect(index.of("c").map((link) => link.id)).toEqual(["b", "a"]);
  expect(index.of("c")[0]!.before).toBe("см. ");
  index.sync([to("a", "3"), to("b", "2", "c"), to("c", "1")]);
  expect(index.of("c").map((link) => link.id)).toEqual(["b"]);
  index.sync([to("a", "3"), to("c", "1")]);
  expect(index.of("c")).toEqual([]);
});
