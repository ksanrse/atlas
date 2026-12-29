import { expect, open, test } from "nsh/test";
import { albumRows, pictureBoxes, widestPicture } from "./note-picture-layout";
import { pictureFromStore, pictureToStore } from "./note-picture-store";
import {
  bindPictureFiles,
  holdPicture,
  MAX_PICTURE,
  pictureRead,
  PICTURES_KEPT,
} from "./note-picture-files";
import { pastedPictures } from "./note-pictures";
import { rowOf } from "./note-row";

const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const PICTURE = new URL("../assets/app-icon/android.png", import.meta.url).href;

const PHONE = new URL("../docs/screens/android-tasks.png", import.meta.url)
  .href;

const readPaste = (files: unknown[], uris: string[] = []) =>
  pastedPictures({ files, tooLarge: [], uris } as never);

/// The start of the address the fixture's host gives a file of this size:
/// PICTURE and PHONE are told apart by their weight.
const address = (size: number) =>
  `mundus://image/${String(size).padEnd(64, "0")}`.slice(0, 22);
const ICON = address(456_706);
const SCREEN = address(86_294);

test("pasted picture bytes are taken, other files are not", async () => {
  const { pictures, trouble } = await readPaste(
    [
      { name: "shot.jpg", mime: "image/jpeg", data: bytes },
      { name: "notes.pdf", mime: "application/pdf", data: bytes },
    ],
    ["file:///tmp/report.pdf"],
  );
  expect(pictures.map((one) => one.name)).toEqual(["shot.jpg"]);
  expect(trouble).toBe(null);
});

test("a picture over 64 MB is left out and said so", async () => {
  const data = new Uint8Array(MAX_PICTURE + 1);
  const { pictures, trouble } = await readPaste([
    { name: "huge.png", mime: "image/png", data },
  ]);
  expect(pictures).toEqual([]);
  expect(trouble ?? "").toContain("больше 64 МБ");
});

test("a picture is read once, and only unshown ones are let go", () => {
  const asked: string[] = [];
  bindPictureFiles({ store() {}, read: (sha256) => asked.push(sha256[0]!) });
  const big = "x".repeat(Math.ceil(PICTURES_KEPT * 0.6));
  const hold = (letter: string) =>
    holdPicture(`mundus://image/${letter.repeat(64)}`);
  const answer = (letter: string) =>
    pictureRead({ sha256: letter.repeat(64), data: big });

  const first = hold("a");
  const twice = hold("a");
  answer("a");
  const second = hold("b");
  answer("b");
  // Both are on the page: neither goes, whatever they weigh.
  expect(first.data() === big && second.data() === big).toBe(true);
  hold("a").release();
  expect(asked).toEqual(["a", "b"]);
  first.release();
  twice.release();
  second.release();
  hold("b").release();
  hold("a").release();
  expect(asked).toEqual(["a", "b", "a"]);
});

const NOTE = "label:Текст заметки";

const openNote = async () => {
  const app = await open("./notes-picture-fixture.tsx", {
    width: 1000,
    height: 700,
    platform: "macos",
  });
  await app.press("label:Заметка");
  await app.waitFor(NOTE);
  return app;
};

type App = Awaited<ReturnType<typeof openNote>>;
const picture = (src: string) =>
  `картинка ${JSON.stringify({ src, alt: null, title: null })}`;

const words = (app: App) => app.texts().join(" ");
const line = (app: App, start: string) =>
  app.texts().find((text) => text.startsWith(start)) ?? "";

/// Waits for what is looked for, never for a length of time.
const until = (app: App, done: () => boolean) =>
  app.waitUntil(done, { timeout: 8000 });
const says = (app: App, part: string) =>
  until(app, () => words(app).includes(part));

/// The last save, once it holds `part`.
const saved = async (app: App, part: string) => {
  await until(app, () => line(app, "Сохранено:").includes(part));
  return line(app, "Сохранено:");
};

const shows = (app: App, pictures: number) =>
  until(app, () => app.count("label:Картинка") === pictures);

const paste = async (app: App, content: unknown, pictures: number) => {
  await app.paste(NOTE, content as never);
  await shows(app, pictures);
};

const press = async (app: App, label: string) => {
  await app.press(`label:${label}`);
};

for (const [how, content] of [
  ["bytes", { files: [PICTURE] }],
  ["a copied file", { uris: [PICTURE] }],
] as const)
  test(`a picture pasted as ${how} is saved on its own line`, async () => {
    const ONE = picture(ICON);
    const app = await openNote();
    await app.paste(NOTE, content as never);
    await saved(app, `[Строка] [${ONE}] []`);
  });

test("pictures pasted together, and one pasted after, are one album", async () => {
  const ONE = picture(SCREEN);
  const app = await openNote();
  await paste(app, { files: [PHONE, PHONE] }, 2);
  await paste(app, { files: [PHONE] }, 3);
  await saved(app, `[Строка] [${ONE}, ${ONE}, ${ONE}] []`);
});

test("typing after a picture goes to the line under it", async () => {
  const ONE = picture(SCREEN);
  const app = await openNote();
  await paste(app, { files: [PHONE] }, 1);
  await app.type(NOTE, "Подпись");
  await saved(app, `[${ONE}] [Подпись]`);
});

test("arrows go through a picture, not beside it", async () => {
  const ONE = picture(SCREEN);
  const app = await openNote();
  await paste(app, { files: [PHONE] }, 1);
  await app.keyboard.press("left");
  await app.keyboard.press("left");
  await app.keyboard.press("a");
  await saved(app, `[Строкаa] [${ONE}] []`);
});

test("a dragged edge gives the picture its width", async () => {
  const app = await openNote();
  await paste(app, { files: [PICTURE] }, 1);
  await app.drag("label:Ширина картинки справа", { x: -100, y: 0 });
  const text = await saved(app, '"alt":"|');
  const width = Number(/"alt":"\|(\d+)"/.exec(text)?.[1]);
  expect(width > 100 && width < 720).toBe(true);
});

test("the width is stored in the description, with no other keys", () => {
  const attrs = {
    src: "a",
    alt: "схема",
    title: null,
    width: 520.4,
    height: 9,
  };
  const stored = pictureToStore({ type: "image", attrs });
  expect(stored.attrs as unknown).toEqual({
    src: "a",
    alt: "схема|520",
    title: null,
  });
  expect(pictureFromStore(stored).attrs as unknown).toEqual({
    src: "a",
    alt: "схема",
    title: null,
    width: 520,
  });
});

test("a picture alone may be half as wide again as the text", async () => {
  expect(pictureBoxes([2], 700, 2000, widestPicture(700, 1400))).toEqual([
    { width: 1050, height: 525, before: -175, after: -175 },
  ]);
  // A narrow window keeps it on the page, a narrower one in the text.
  expect(widestPicture(700, 900)).toBe(868);
  expect(widestPicture(700, 700)).toBe(700);
  const app = await openNote();
  await paste(app, { files: [PICTURE] }, 1);
  await app.drag("label:Ширина картинки справа", { x: 60, y: 0 });
  const text = await saved(app, '"alt":"|');
  const width = Number(/"alt":"\|(\d+)"/.exec(text)?.[1]);
  expect(width > 720 && width <= 1080).toBe(true);
});

test("a picture alone is centred, an album's rows fill the column", () => {
  expect(pictureBoxes([2], 700, 300)).toEqual([
    { width: 300, height: 150, before: 200, after: 200 },
  ]);
  expect([2, 3, 4, 5, 7].map(albumRows)).toEqual([
    [2],
    [3],
    [2, 2],
    [3, 2],
    [3, 2, 2],
  ]);
  const boxes = pictureBoxes([1.5, 0.5, 1, 2, 0.5], 700);
  const wide = (row: typeof boxes) =>
    Math.round(
      row.reduce((all, box) => all + box.before + box.width + box.after, 0),
    );
  expect([wide(boxes.slice(0, 3)), wide(boxes.slice(3))]).toEqual([700, 700]);
});

test("a picture copied as a file that is gone says so", async () => {
  const app = await openNote();
  await app.paste("label:Текст заметки", {
    uris: ["file:///tmp/atlas-no-such-picture.png"],
  });
  await says(app, "Не удалось прочитать файл картинки");
});

test("pictures keep their order when the host is slow", async () => {
  const app = await openNote();
  await press(app, "Медленный хост");
  await app.paste(NOTE, { files: [PICTURE] });
  await app.paste(NOTE, { files: [PHONE] });
  await says(app, "Записей файлов: 1");
  expect(words(app)).not.toContain("картинка {");
  await press(app, "Ответить");
  await saved(app, `[${picture(ICON)}, ${picture(SCREEN)}]`);
});

test("a picture does not land in a note opened while it was stored", async () => {
  const app = await openNote();
  await press(app, "Медленный хост");
  await app.paste(NOTE, { files: [PICTURE] });
  await says(app, "Записей файлов: 1");
  await press(app, "Открыть другую");
  await says(app, "Картинка ещё не получена");
  await press(app, "Ответить");
  await says(app, "заметку закрыли");
  expect(line(app, "Сохранено:")).not.toContain(ICON.slice(15));
});

test("an old Engine says to update and the note gets no picture", async () => {
  const app = await openNote();
  await press(app, "Старый Engine");
  await app.paste(NOTE, { files: [PICTURE] });
  await says(app, "Обновите Mundus");
  await app.type(NOTE, "!");
  const text = await saved(app, "[!Строка]");
  expect(text).not.toContain("картинка");
});

const waiting = (app: App) =>
  app.texts().filter((one) => one.includes("ещё не получена"));

test("a picture whose file has not come waits, then shows", async () => {
  const app = await openNote();
  await press(app, "Открыть другую");
  // The note's older picture kept in itself shows as before.
  await until(app, () => waiting(app).length === 1);
  expect(words(app)).not.toContain("mundus://");
  await press(app, "Файл пришёл");
  await until(app, () => waiting(app).length === 0);
});

test("a file announced while it was being read is read again", async () => {
  const app = await openNote();
  await press(app, "Медленное чтение");
  await press(app, "Открыть другую");
  await says(app, "Чтений: 1");
  // The read on its way found nothing; the announcement overtakes its answer.
  await press(app, "Файл пришёл");
  await press(app, "Прочитано");
  await says(app, "Чтений: 2");
  await until(app, () => waiting(app).length === 0);
});

test("a read that failed says so and is made again with the Engine", async () => {
  const app = await openNote();
  await press(app, "Чтение ломается");
  await press(app, "Открыть другую");
  await says(app, "Не удалось прочитать картинку");
  expect(waiting(app)).toEqual([]);
  await press(app, "Связь вернулась");
  await until(app, () => !words(app).includes("Не удалось прочитать"));
  expect(waiting(app)).toEqual([]);
});

const DATA =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PIXEL = address(70);
const EMBEDDED = DATA.slice(0, 22);

for (const [how, content] of [
  ["HTML", { html: `<p><img src="${DATA}" alt="кот|320"></p>` }],
  ["Markdown", { text: `![кот|320](${DATA})` }],
] as const)
  test(`a data: picture pasted as ${how} is saved as a file`, async () => {
    const app = await openNote();
    await app.paste(NOTE, content as never);
    const text = await saved(app, PIXEL);
    expect(text).toContain('"alt":"кот|320"');
    expect(words(app)).toContain("с байтами: 0");
  });

test("an old note's data: picture moves out on the first edit only", async () => {
  const app = await openNote();
  await press(app, "Открыть другую");
  await until(app, () => waiting(app).length === 1);
  // Looked at and left: nothing is written.
  await press(app, "Открыть первую");
  await until(app, () => waiting(app).length === 0);
  expect(words(app)).toContain("Сохранений: 0");
  expect(words(app)).toContain("Записей файлов: 0");
  await press(app, "Открыть другую");
  await until(app, () => waiting(app).length === 1);
  await app.type(NOTE, "!");
  const text = await saved(app, PIXEL);
  expect(text).toContain("!");
  expect(text).toContain('"alt":"старая"');
  expect(words(app)).toContain("с байтами: 0");
});

test("undo does not bring the bytes back into the saved note", async () => {
  const app = await openNote();
  await app.paste(NOTE, { text: `![кот](${DATA})` });
  await saved(app, PIXEL);
  await app.keyboard.press("cmd+a");
  await app.keyboard.press("backspace");
  await until(app, () => !line(app, "Сохранено:").includes("картинка"));
  await app.keyboard.press("cmd+z");
  await saved(app, PIXEL);
  expect(words(app)).toContain("с байтами: 0");
});

test("with an old Engine the words are saved and it is said once", async () => {
  const app = await openNote();
  await press(app, "Старый Engine");
  await app.paste(NOTE, { text: `![кот](${DATA})` });
  await says(app, "Обновите Mundus");
  await saved(app, EMBEDDED);
  await press(app, "Понятно");
  await app.type(NOTE, "!");
  await saved(app, "!");
  expect(line(app, "Сохранено:")).toContain(EMBEDDED);
  expect(words(app)).not.toContain("Обновите Mundus");
  expect(words(app)).toContain("Записей файлов: 1");
});

test("a picture that failed to store is tried with the next save", async () => {
  const app = await openNote();
  await press(app, "Запись ломается");
  await app.paste(NOTE, { text: `![кот](${DATA})` });
  await says(app, "сохранить её файлом не удалось");
  await saved(app, EMBEDDED);
  await press(app, "Запись чинится");
  await app.type(NOTE, "!");
  await saved(app, PIXEL);
});

test("after Mundus is updated the picture moves out", async () => {
  const app = await openNote();
  await press(app, "Старый Engine");
  await app.paste(NOTE, { text: `![кот](${DATA})` });
  await says(app, "Обновите Mundus");
  await saved(app, EMBEDDED);
  await press(app, "Связь вернулась");
  await app.type(NOTE, "!");
  await saved(app, PIXEL);
});

test("a save given up while its picture was stored is sent once", async () => {
  const app = await openNote();
  await press(app, "Медленный хост");
  await app.paste(NOTE, { text: `![кот](${DATA})` });
  await says(app, "Записей файлов: 1");
  await press(app, "Сохранение не дошло");
  await says(app, "Записей файлов: 2");
  await press(app, "Ответить");
  await saved(app, PIXEL);
  // Long enough for a second save, had one been on its way.
  await app.wait(200);
  expect(words(app)).toContain("Сохранений: 1,");
});

test("a right click over a picture copies without its address", async () => {
  const app = await openNote();
  await paste(app, { files: [PICTURE] }, 1);
  await app.keyboard.press("cmd+a");
  await app.rightClick(NOTE);
  expect(app.menu()?.map((item) => item.label)).toEqual([
    "Вырезать",
    "Скопировать",
    "Выбрать всё",
  ]);
  await app.chooseMenuItem("Скопировать");
  await until(app, () => (app.clipboard() ?? "").includes("Строка"));
  expect(app.clipboard() ?? "").not.toContain("mundus://");
});

test("the picture's own menu and the text's stay as they were", async () => {
  const app = await openNote();
  const labels = () => app.menu()?.map((item) => item.label) ?? [];
  await paste(app, { files: [PICTURE] }, 1);
  await app.rightClick("label:Картинка");
  expect(labels()).toContain("Удалить картинку");
  expect(labels()).not.toContain("Скопировать");
  await app.keyboard.press("escape");
  await app.type(NOTE, "Слово");
  await app.rightClick(NOTE);
  expect(labels()).not.toContain("Выбрать всё");
});

test("a copied note carries its words, not the picture's address", async () => {
  const app = await openNote();
  await paste(app, { files: [PICTURE] }, 1);
  await app.keyboard.press("cmd+a");
  await app.keyboard.press("cmd+c");
  await until(app, () => (app.clipboard() ?? "").includes("Строка"));
  expect(app.clipboard() ?? "").not.toContain("mundus://");
  // Pasted back over the note, the picture is there again.
  await app.keyboard.press("cmd+v");
  await saved(app, picture(ICON).slice(0, 40));
});

test("a note of pictures shows as such in the list, with no address", () => {
  const address = `mundus://image/${"a".repeat(64)}`;
  const row = rowOf({
    id: "p",
    title: "",
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "image", attrs: { src: address } }],
        },
      ],
    },
    text: "",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-01T09:00:00.000Z",
  });
  expect([row.preview, row.wordless]).toEqual(["", "picture"]);
  expect(JSON.stringify(row)).not.toContain("mundus://");
});
