import { expect, open, test } from "nsh/test";
import cases from "../fixtures/notes/search.json";
import { noteSearch, bindNoteSearcher, searchIn } from "./note-search";
import type { Note } from "./state";

/// The search over the notes: its rules, which `src/store/note_search.rs` is
/// held to as well, and what the screen does while the answer is on its way.

const size = { width: 1180, height: 820, clock: {} };
const field = "label:Поисковый запрос";
const nothing = "text:Ничего не найдено";
const listField = "label:Поиск по заметкам";
const loading = "text:Загрузка заметок";

test("note search: a screen with its own notes finds what the host finds", () => {
  const notes = cases.notes as unknown as Note[];
  const palette = noteSearch();
  const library = noteSearch();
  bindNoteSearcher(searchIn(() => notes));
  expect(cases.asks.length).toBeGreaterThan(90);
  for (const { needle, ...found } of cases.asks) {
    library.ask(needle);
    palette.ask(needle, 20);
    const here = library.found() ?? (() => true);
    expect({
      needle,
      library: notes
        .map((note) => note.id)
        .filter(here)
        .join(" "),
      palette: palette.ids().join(" "),
    }).toEqual({ needle, ...found });
  }
});

async function openPalette(...before: string[]) {
  const app = await open("./note-search-fixture.tsx", size);
  for (const step of [...before, "палитра"]) await app.press(`label:${step}`);
  await app.waitFor(field);
  return app;
}

test("note search: a late answer to an older question is dropped", async () => {
  const app = await openPalette("загрузить");
  await app.type(field, "хлеб");
  await app.clear(field);
  await app.type(field, "молоко");
  await app.wait(150);
  expect(app.count("text:Молоко")).toEqual(2);
  await app.wait(3000);
  expect(app.count("text:Молоко")).toEqual(2);
  expect(app.count("text:Хлеб")).toEqual(1);
});

test("note search: Enter before the answer opens nothing of the last one", async () => {
  const app = await openPalette("загрузить");
  await app.type(field, "молоко");
  await app.wait(150);
  await app.clear(field);
  await app.type(field, "хлеб");
  await app.keyboard.press("enter");
  await app.wait(1000);
  expect(app.shows("text:открыто: ничего")).toBe(true);
  // The press is for the first note of the answer, as it was before the search
  // took any time.
  await app.wait(1500);
  expect(app.shows("text:открыто: bread")).toBe(true);
});

test("note search: more typing takes the early Enter back", async () => {
  const app = await openPalette("загрузить");
  await app.type(field, "молок");
  await app.keyboard.press("enter");
  await app.type(field, "о");
  await app.wait(150);
  expect(app.count("text:Молоко")).toEqual(2);
  expect(app.shows("text:открыто: ничего")).toBe(true);
});

test("note search: an old row chosen with the arrows is not opened either", async () => {
  const app = await openPalette("загрузить");
  await app.type(field, "х");
  await app.wait(150);
  // Both notes with that letter stand there still, and «Сахар» is no answer.
  await app.type(field, "л");
  await app.keyboard.press("down");
  await app.keyboard.press("enter");
  await app.wait(2500);
  expect(app.shows("text:открыто: ничего")).toBe(true);
  // What was a row of the notes is one of the journal's now.
  await app.keyboard.press("enter");
  expect(app.shows("text:открыто: j1")).toBe(true);
});

test("note search: a section answers Enter without the notes", async () => {
  const app = await openPalette("загрузить");
  await app.type(field, "утром");
  await app.keyboard.press("enter");
  expect(app.shows("text:открыто: раздел 1")).toBe(true);
});

test("note search: nothing is called missing before the answer", async () => {
  const app = await openPalette("загрузить");
  await app.type(field, "хлоп");
  expect(app.shows(nothing)).toBe(false);
  await app.wait(2500);
  expect(app.shows(nothing)).toBe(true);
});

test("note search: the notes fill the list up to twenty rows", async () => {
  const app = await openPalette("загрузить", "19 разделов");
  await app.type(field, "утром");
  await app.wait(150);
  expect(app.texts().some((text) => text.endsWith("предел 1"))).toBe(true);
  expect(app.count("text:Молоко")).toEqual(2);
  expect(app.count("text:Хлеб")).toEqual(1);
});

test("note search: a full list of sections has no notes and loses none", async () => {
  for (const count of [20, 25]) {
    const app = await openPalette("загрузить", `${count} разделов`);
    await app.type(field, "утром");
    await app.wait(150);
    expect(app.shows("text:спрошено: ничего")).toBe(true);
    expect(app.shows(`text:Утром раздел ${count}`)).toBe(true);
    expect(app.count("text:Молоко")).toEqual(1);
  }
});

test("note search: the palette waits for the notes to come", async () => {
  const app = await openPalette("загрузить позже");
  await app.type(field, "молоко");
  await app.wait(500);
  expect(app.shows(loading)).toBe(true);
  expect(app.shows(nothing)).toBe(false);
  await app.wait(1000);
  expect(app.shows(loading)).toBe(false);
  expect(app.count("text:Молоко")).toEqual(2);
});

test("note search: the library waits for the notes to come", async () => {
  const app = await open("./note-search-fixture.tsx", size);
  await app.press("label:Поиск");
  await app.type(listField, "молоко");
  await app.wait(150);
  expect(app.shows(loading)).toBe(true);
  await app.press("label:загрузить");
  await app.wait(150);
  expect(app.shows(loading)).toBe(false);
  expect(app.shows("text:Молоко")).toBe(true);
  expect(app.shows("text:Хлеб")).toBe(false);
});

test("note search: an edit under a search is searched again", async () => {
  const app = await open("./note-search-fixture.tsx", size);
  await app.press("label:загрузить");
  await app.press("label:Поиск");
  await app.type(listField, "утром");
  await app.wait(150);
  expect(app.shows("text:Хлеб")).toBe(true);
  expect(app.shows("text:Сахар")).toBe(false);
  await app.press("label:хлеб вечером");
  await app.wait(150);
  expect(app.shows("text:Молоко")).toBe(true);
  expect(app.shows("text:Хлеб")).toBe(false);
});

test("note search: the palette searches a changed library again", async () => {
  const app = await openPalette("загрузить", "хлеб вечером позже");
  await app.type(field, "вечером");
  await app.wait(500);
  expect(app.shows(nothing)).toBe(true);
  await app.wait(1000);
  expect(app.count("text:Хлеб")).toEqual(2);
});
