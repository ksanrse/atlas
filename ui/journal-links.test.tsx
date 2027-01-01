import { expect, open, test } from "nsh/test";
import { emit, commands } from "./test-core";
import { createLinkedText } from "./journal-links";
import { fallback } from "./state";

const FIELD = "Новая запись в дневник";
const FIND = "label:Найти заметку";

const note = (id: string, title: string) => ({
  id,
  title,
  preview: "",
  createdAt: "2026-01-01T12:00:00.000Z",
  updatedAt: "2026-01-01T12:00:00.000Z",
});
const PLAN = "[План](atlas://note/note%3Aplan)";
const library = [note("note:plan", "План"), note("note:list", "Список [2]")];

/// A note's chip in the feed: its icon, then its name.
const chip = (name: string) => `\ufffc\u00a0${name}`;

async function openJournal(texts: string[] = []) {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    host: {
      params: {
        atlas: {
          ...fallback,
          todos: [],
          journalEntries: texts.map((text, index) => ({
            id: `entry-${index}`,
            text,
            createdAt: new Date(Date.UTC(2026, 0, index + 1, 12)).toISOString(),
            version: "v1",
          })),
        },
      },
      handlers: { command: null },
    },
  });
  await emit(app, "notes", library);
  await app.press("Дневник");
  const sent = (name: string) =>
    commands(app)
      ?.filter((command) => command.name === name)
      .map((command) => (command.args as { text: string }).text)
      .join("|");
  return { app, sent };
}

test("journal links: an @ names a note, and the entry keeps its address", async () => {
  const { app, sent } = await openJournal();
  await app.type(FIELD, "Смотри @");
  expect(app.layout("id:note-picker")).toBeTruthy();
  await app.type(FIND, "спис");
  expect(app.layout("label:Сослаться на «План»")).toBeFalsy();
  await app.keyboard.press("enter");
  expect(app.layout("id:note-picker")).toBeFalsy();
  expect(app.value(FIELD)).toEqual("Смотри @Список [2] ");
  await app.type(FIELD, "и дальше");
  expect(app.value(FIELD)).toEqual("Смотри @Список [2] и дальше");
  // The plates under the field follow its words, line for line.
  expect(app.texts()).toContain("Смотри @Список [2] и дальше");
  await app.keyboard.press("enter");
  expect(sent("journal.create")).toEqual(
    "Смотри [Список \\[2\\]](atlas://note/note%3Alist) и дальше",
  );
  // The bridge has not answered: the text is still the person's.
  expect(app.value(FIELD)).toEqual("Смотри @Список [2] и дальше");
});

test("journal links: a press on a row names its note", async () => {
  const { app, sent } = await openJournal();
  await app.type(FIELD, "@");
  await app.press("label:Сослаться на «План»");
  await app.press("Отправить запись");
  expect(sent("journal.create")).toEqual(PLAN);
});

test("journal links: an @ that names nothing stays in the text", async () => {
  const { app, sent } = await openJournal();
  await app.type(FIELD, "дома @");
  expect(app.layout("id:journal-plates")).toBeFalsy();
  await app.type(FIND, "нет такой");
  await app.keyboard.press("escape");
  expect(app.value(FIELD)).toEqual("дома @нет такой");
  await app.type(FIELD, ", me@mail");
  expect(app.layout("id:note-picker")).toBeFalsy();
  await app.keyboard.press("enter");
  expect(sent("journal.create")).toEqual("дома @нет такой, me@mail");
});

test("journal links: the feed shows the name the note has now and opens it", async () => {
  const { app } = await openJournal([`Был ${PLAN}.`]);
  await emit(app, "notes", [note("note:plan", "Новый план")]);
  expect(app.texts().join("|")).toContain(`Был ${chip("Новый план")}.`);
  expect(app.texts().join("|")).not.toContain("atlas://");
  await app.press("id:journal-feed >> id:journal-chip");
  expect(commands(app)?.map((one) => one.name)).toContain("notes.read");
  expect(app.layout(`label:${FIELD}`)).toBeFalsy();
});

test("journal links: a note that is gone leaves its last name and no way in", async () => {
  const { app } = await openJournal([
    "Был [Старый](atlas://note/gone) и [Битый](atlas://note/%E0%A4%A).",
  ]);
  expect(app.texts().join("|")).toContain("Был Старый и Битый.");
  const pressed = await app
    .press("id:journal-feed >> id:journal-chip")
    .then(() => true)
    .catch(() => false);
  expect(pressed).toEqual(false);
});

test("journal links: a copy and the search take the names", async () => {
  const { app } = await openJournal([`Был ${PLAN}.`]);
  await app.rightClick(`text:Был ${chip("План")}.`);
  await app.chooseMenuItem("Копировать");
  expect(app.clipboard()).toEqual("Был План.");
  await app.press("Поиск");
  await app.type("Поисковый запрос", "был план");
  expect(app.count("text:Был План.")).toEqual(1);
  await app.clear("Поисковый запрос");
  await app.type("Поисковый запрос", "atlas://");
  expect(app.count("text:Был План.")).toEqual(0);
});

async function edit(text: string) {
  const { app, sent } = await openJournal([text]);
  await app.rightClick(`id:journal-feed >> text:Был ${chip("План")}.`);
  await app.chooseMenuItem("Изменить");
  return { app, sent };
}

test("journal links: an edit around a link keeps it to the letter", async () => {
  const stored = `Был [Прежнее имя](atlas://note/note:plan).`;
  const { app, sent } = await edit(stored);
  expect(app.value("Текст записи")).toEqual("Был @План.");
  await app.type("Текст записи", " И ещё @");
  await app.press("label:Сослаться на «План»");
  await app.press("Сохранить");
  expect(sent("journal.update")).toEqual(`${stored} И ещё ${PLAN}`.concat(" "));
  await emit(app, "journalUpdated", {
    id: "entry-0",
    text: `${stored} И ещё ${PLAN} `,
    version: "v2",
  });
  expect(app.layout("label:Текст записи")).toBeFalsy();
});

test("journal links: an opened and untouched edit gives way to another", async () => {
  const { app, sent } = await edit(`Был ${PLAN}.`);
  await app.press("Сохранить");
  expect(sent("journal.update")).toEqual(`Был ${PLAN}.`);
});

test("journal links: a note says which entries name it, and leads to them", async () => {
  const { app } = await openJournal([`Утро.\nБыл ${PLAN}, и хорошо.`]);
  await app.press("id:journal-feed >> id:journal-chip");
  await emit(app, "noteBody", {
    id: "note:plan",
    request: 1,
    note: {
      ...note("note:plan", "План"),
      text: "",
      doc: { type: "doc", content: [{ type: "paragraph" }] },
      links: [],
    },
  });
  await app.press("label:Где упоминается: 1");
  const suffix = new Date().getFullYear() === 2026 ? "" : " 2026";
  await app.press(`label:Открыть «Дневник, четверг, 1 января${suffix}»`);
  expect(app.layout(`label:${FIELD}`)).toBeTruthy();
});

test("journal links: a name is a link for as long as it stands whole", () => {
  const field = createLinkedText();
  field.set("");
  field.change("@");
  field.put(0, 1, { id: "note:plan", title: "План" });
  expect(field.raw()).toEqual(`${PLAN} `);
  field.change("ну @План и");
  expect(field.raw()).toEqual(`ну ${PLAN} и`);
  field.change("ну @Пла и");
  expect(field.raw()).toEqual("ну @Пла и");
  field.change("ну @План и");
  expect(field.raw()).toEqual(`ну ${PLAN} и`);
  field.change("");
  expect(field.raw()).toEqual("");
  field.change("ну @План и");
  expect(field.raw()).toEqual(`ну ${PLAN} и`);
});
