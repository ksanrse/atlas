import { expect, open, test } from "nsh/test";
import { selectedBlocks } from "./note-blocks";

const FIELD = "label:Текст заметки";
const NOTE =
  "## Глава\n\nАбзац со snake_case\n\n1. Один\n2. Два\n\n- [ ] Дело\n\nКонец";

async function written(text = NOTE) {
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  await app.press("label:Новая заметка");
  await app.press("label:Без названия");
  await app.paste(FIELD, { text });
  await app.wait(200);
  return app;
}

test("a copied note is pasted with its blocks from text alone", async () => {
  const app = await written();
  const before = app.texts();
  await app.keyboard.press("mod+a");
  await app.keyboard.press("mod+c");
  await app.wait(50);
  const copied = app.clipboard()!;
  expect(copied).toContain("## Глава");
  expect(copied).toContain("1. Один");
  expect(copied).toContain("- [ ] Дело");
  await app.keyboard.press("Backspace");
  await app.paste(FIELD, { text: copied });
  await app.wait(200);
  expect(app.texts()).toEqual(before);
});

test("a part of a block is copied and cut as its words", async () => {
  const app = await written();
  await app.keyboard.press("mod+ArrowUp");
  for (let at = 0; at < 3; at += 1)
    await app.keyboard.press("shift+ArrowRight");
  await app.keyboard.press("mod+c");
  await app.wait(50);
  expect(app.clipboard()).toEqual("Гла");
  await app.keyboard.press("mod+x");
  await app.wait(50);
  expect(app.clipboard()).toEqual("Гла");
  expect(app.texts()).toContain("ва");
});

test("a line keeps its indent under its plate at any depth", async () => {
  const app = await written(
    "Абзац\n\n- Пункт\n  - Внутри\n\n1. Номер\n\n- [ ] Дело\n\n> Цитата\n\nКонец",
  );
  const lines = ["Абзац", "Пункт", "Внутри", "Номер", "Дело", "Цитата"];
  const places = () => lines.map((text) => app.layout(`text:${text}`));
  const before = places();
  const left = before[0]!.x;
  expect(before.map((place) => place!.x - left)).toEqual([
    0, 24, 48, 38, 30, 30,
  ]);
  await app.keyboard.press("mod+a");
  await app.wait(100);
  expect(places()).toEqual(before);
});

test("the text keeps its width when the whole note is replaced", async () => {
  const app = await written();
  const places = () =>
    ["Глава", "Один", "Дело", "Конец"].map((text) =>
      app.layout(`text:${text}`),
    );
  const before = places();
  await app.keyboard.press("mod+a");
  await app.wait(100);
  expect(places()).toEqual(before);
  await app.paste(FIELD, { text: NOTE });
  await app.wait(200);
  expect(places()).toEqual(before);
});

test("a selection holds whole blocks and leaves out the ones it cuts", () => {
  const line = (text: string) => ({
    type: "paragraph",
    content: [{ type: "text", text }],
  });
  const doc = {
    type: "doc",
    content: [
      line("abc"),
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [line("one")] },
          { type: "listItem", content: [line("two")] },
        ],
      },
      line("end"),
    ],
  };
  const held = (from: number, to: number) =>
    selectedBlocks(doc, from, to)
      .filter((block) => block.whole)
      .map((block) => [block.from, block.to]);
  expect(held(1, 4)).toEqual([[0, 5]]);
  expect(held(2, 4)).toEqual([]);
  // From the middle of the first line to the middle of the second item.
  expect(held(2, 16)).toEqual([[7, 12]]);
  expect(held(0, 26)).toEqual([
    [0, 5],
    [7, 12],
    [14, 19],
    [21, 26],
  ]);
});
