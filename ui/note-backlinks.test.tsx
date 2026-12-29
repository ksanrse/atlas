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
  // Right under the few lines of text, not at the foot of the window.
  const list = screen.layout("id:note-backlinks")!;
  const facts = screen.layout("label:Свойства заметки")!;
  expect(list.y).toBeGreaterThan(facts.y + facts.height);
  expect(list.y).toBeLessThan(facts.y + facts.height + 300);
  expect(screen.texts().join(" ")).toContain("Смета для Заметка 13");
  await screen.press("label:Открыть «Заметка 2»");
  expect(screen.texts().join(" ")).toContain("Текст заметки 2");
});

test("in a note with code the list follows the text, and goes with the link", async () => {
  const screen = await open("./notes-backlinks-fixture.tsx", {
    width: 1180,
    height: 820,
  });
  await screen.press("label:Скрипт выпуска");
  const list = screen.layout("id:note-backlinks")!;
  const code = screen.layout("label:Код")!;
  expect(list.y).toBeGreaterThan(code.y);
  expect(list.y).toBeLessThan(500);
  expect(screen.texts().join(" ")).toContain("Запуск: Скрипт выпуска");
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
    // Both kinds of note leave the same room below it.
    expect(list.y + list.height).toBe(700);
    await screen.press(`label:Открыть «Ссылка на ${name}»`);
    expect(screen.texts()).toContain(`Ссылка на ${name}`);
  });
}

test("the index follows a note that is edited and a note that is gone", () => {
  const to = (id: string, updatedAt: string, target?: string) => ({
    id,
    updatedAt,
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: target
            ? [
                { type: "text", text: "см. " },
                {
                  type: "text",
                  text: "имя",
                  marks: [
                    {
                      type: "link",
                      attrs: { href: `atlas://note/${target}` },
                    },
                  ],
                },
              ]
            : [],
        },
      ],
    },
  });
  const index = createBacklinks();
  index.sync([to("a", "1", "c"), to("b", "2", "c"), to("c", "1")]);
  expect(index.of("c").map((link) => link.id)).toEqual(["b", "a"]);
  expect(index.of("c")[0]!.before).toBe("см. ");
  index.sync([to("a", "3"), to("b", "2", "c"), to("c", "1")]);
  expect(index.of("c").map((link) => link.id)).toEqual(["b"]);
  index.sync([to("a", "3"), to("c", "1")]);
  expect(index.of("c")).toEqual([]);
});
