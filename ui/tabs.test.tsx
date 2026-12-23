// The tab strip: chips along the top, tabs opening from notes, the bar's
// buttons keeping their places while the layout moves.
//
//   nsh test ui/tabs.test.tsx

import { expect, open, test } from "nsh/test";
import {
  drawsWindowMenu,
  leadingPagesLeft,
  tabChipPlate,
  tabChipWidth,
  tabTileGradient,
  titlebarControlTop,
} from "./chrome";
import { previewThemes } from "./themes";

const light = previewThemes[0].light;
const dark = previewThemes[0].dark;

test("a page's tile keeps its own hue in either appearance", () => {
  const journal = tabTileGradient("journal", dark, true);
  const notes = tabTileGradient("notes", dark, true);
  expect(journal).toEqual({ top: "#ff8f3d", bottom: "#ff6800" });
  expect(notes.top).toEqual("#3f7fd6");
  expect(tabTileGradient("games", dark, true)).toEqual({
    top: "#a02b3c",
    bottom: "#6b1224",
  });
  expect(tabTileGradient("settings", dark, true)).toEqual({
    top: "#565d69",
    bottom: "#333944",
  });
  // The pages without one of their own wear the same slate.
  expect(tabTileGradient("developers", dark, true)).toEqual(
    tabTileGradient("tasks", dark, true),
  );
  // A light page wears the same three hues, none of them the dark one's.
  const lightNotes = tabTileGradient("notes", light, false);
  const lightJournal = tabTileGradient("journal", light, false);
  expect(lightNotes).not.toEqual(notes);
  expect(lightJournal).not.toEqual(journal);
  expect(lightNotes.bottom).not.toEqual(lightJournal.bottom);
});

test("a tile and its plate follow the appearance they are painted in", () => {
  // The page's own colour is not the accent: it never comes from the token.
  const notes = tabTileGradient("notes", light, false);
  expect(notes.top).not.toEqual(light.accent);
  expect(notes.bottom).not.toEqual(light.accent);
  // The plate is the bar's tone, so every state of it moves with the theme.
  for (const state of [
    { active: false, over: false },
    { active: false, over: true },
    { active: true, over: false },
  ]) {
    expect(tabChipPlate(light, state)).not.toEqual(tabChipPlate(dark, state));
  }
});

test("window history walks across pages and truncates forward after a new visit", async () => {
  const app = await open("./tabs-fixture.tsx", {
    // The trail is walked from the burger's menu, and the headless driver only
    // registers a menu a left click opened on its Windows profile.
    platform: "windows",
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
        { kind: "note", id: "seed:other", title: "Другая заметка", at: 1 },
      ]),
    },
  });
  // The trail is walked from the burger's menu now that the bar has no arrows.
  const back = async () => {
    await app.press("label:Меню");
    await app.press("label:Назад");
  };
  const forward = async () => {
    await app.press("label:Меню");
    await app.press("label:Вперёд");
  };
  expect(app.texts()).toContain("Записей пока нет");
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await back();
  expect(app.texts()).toContain("Новая заметка");
  await back();
  expect(app.texts()).toContain("Записей пока нет");
  await forward();
  expect(app.texts()).toContain("Новая заметка");
  await forward();
  expect(app.texts()).toContain("Тело заметки, открытой из недавних.");
  await back();
  await app.press("label:Другая заметка");
  expect(app.texts()).toContain("Другое тело.");
});

// The burger's menu is the app's own dropdown: the edit commands sit one
// level down, under «Правка», not in the same list.
test("the burger's menu keeps edit commands under Правка", async () => {
  const app = await open("./App.tsx", {
    platform: "windows",
    width: 1200,
    height: 800,
  });
  await app.press("label:Меню");
  expect(app.shows("label:Правка")).toBe(true);
  expect(app.shows("label:Вырезать")).toBe(false);
  await app.press("label:Правка");
  await app.waitFor("label:Вырезать", { timeout: 3000 });
  await app.press("label:Вырезать");
  await app.waitUntil(() => !app.shows("label:Правка"));
});

// The burger is the window's menu where the platform gives the app no menu bar
// of its own. macOS has one in the system's bar (`src/macos_menu.rs`), so the
// button there is a second door to commands the person already has, standing
// over the traffic lights.
test("the burger stands only where the platform has no menu bar", () => {
  expect(drawsWindowMenu("macos")).toBe(false);
  // The pages take the slot the burger leaves: the cluster still starts where
  // the traffic lights end, with nothing empty in front of it.
  expect(leadingPagesLeft("macos", 0)).toEqual(88);
  expect(drawsWindowMenu("windows")).toBe(true);
  expect(drawsWindowMenu("linux")).toBe(true);
  expect(leadingPagesLeft("windows", 0)).toEqual(16 + 24 + 8);
});

/// The bar's row of tabs: what a page or a note looks like up there, how wide
/// it is, and what its own menu offers. Split from `App.test.tsx` to keep both
/// files under the size gate.

test("keeps macOS traffic lights and names the open page on its button", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
  });
  expect(app.texts()).not.toContain("Свернуть окно");
  expect(app.texts()).not.toContain("Развернуть окно");
  expect(app.texts()).not.toContain("Закрыть окно");
  // The page's name lives on its button alone now: a main page opens no tab,
  // so no chip carries the name a second time — not as a text, not as a
  // second control answering to it.
  expect(app.texts().filter((text) => text === "Дневник").length).toEqual(0);
  expect(app.count("label:Дневник")).toEqual(1);
});

test("a tab is a chip of one width, whatever it is called", async () => {
  const app = await open("./tabs-fixture.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.waitFor("id:tab-note:seed:long");
  expect(app.layout("id:tab-note:seed:long")?.width).toEqual(300);
});

test("the bar's buttons keep their places while the layout moves", async () => {
  const app = await open("./tabs-fixture.tsx", {
    platform: "windows",
    width: 1440,
    height: 900,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.waitFor("id:tab-note:seed:long");
  const pages = () => app.layout("label:Поиск")!;
  const menu = () => app.layout("label:Меню")!;
  const tab = () => app.layout("id:tab-note:seed:long")!;
  // The burger keeps its slot, a card gap in from the window's edge: a switch
  // between layouts does not move the button a hand aims at.
  expect(menu().x).toEqual(16);
  // The pages follow the burger, and the chips follow the pages.
  expect(pages().x).toEqual(16 + 24 + 8);
  expect(tab().x).toBeGreaterThan(pages().x);
  const menuX = menu().x;
  await app.press("label:Настройки");
  await app.press("label:Вкладки сбоку");
  // Beside the page the chips leave the bar for the list, and nothing in the
  // bar moves to make room for them.
  await app.waitUntil(() => app.layout("id:tab-note:seed:long")!.x < 240);
  expect(menu().x).toEqual(menuX);
  expect(app.shows("id:strip-page:search")).toBe(false);
});

test("a main page opens no tab of its own", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 800 });
  // The window opens on the journal with the bar empty: the page buttons are
  // enough, and no tab exists until content inside a page earns one.
  expect(app.texts()).toContain("Записей пока нет");
  expect(app.shows("id:tab-page:journal")).toBe(false);
  await app.press("label:Заметки");
  expect(app.texts()).not.toContain("Записей пока нет");
  expect(app.shows("id:tab-page:notes")).toBe(false);
  await app.press("label:Дневник");
  expect(app.texts()).toContain("Записей пока нет");
  expect(app.shows("id:tab-page:journal")).toBe(false);
  await app.press("label:Задачи");
  expect(app.texts()).not.toContain("Записей пока нет");
  expect(app.shows("id:tab-page:tasks")).toBe(false);
});

test("frames the sheet's corner with one margin", async () => {
  const app = await open("./App.tsx", {
    platform: "windows",
    width: 1440,
    height: 900,
    storage: { "mundus.atlas.tabs-shown.v1": "0" },
  });
  await app.press("label:Боковая панель");
  await app.waitUntil(() => app.layout("id:page")!.x === 8);
  const page = () => app.layout("id:page")!;
  const menu = () => app.layout("label:Меню")!;
  const close = () => app.layout("label:Закрыть окно")!;
  // The sheet runs to the top with no tabs: the buttons keep the same air above
  // themselves as beside them, and the same on the far side.
  expect(page().y).toEqual(8);
  expect(menu().y - page().y).toEqual(8);
  expect(menu().x - page().x).toEqual(8);
  expect(page().x + page().width - (close().x + close().width)).toEqual(8);
  // The plate that lights under the pointer is the burger's own square, not a
  // wider rectangle beside it.
  expect(close().width).toEqual(menu().width);
  expect(close().y).toEqual(menu().y);
});

test("stands titlebar controls on one line with the traffic lights", () => {
  // The line sits 25pt from the window's top edge, on the traffic lights'
  // centre (main.rs puts theirs at 25pt too): a 24-tall control starts at
  // 13, a 28-tall one at 11, and both centre on 25.
  expect(titlebarControlTop(24)).toEqual(13);
  expect(titlebarControlTop(28)).toEqual(11);
});

// A recent row opens its note in a tab of its own, and that tab is the one
// being read: going through the page tab instead put the note away again and
// left the new chip inert.
test("a recent note opens as the tab being read", async () => {
  const app = await open("./tabs-fixture.tsx", {
    // A window the app itself would have: the strip holds the pages, the tabs
    // and the bar's foot, and the harness's own size is smaller than any of them.
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.wait(400);
  // The note itself, not the list of them.
  expect(app.texts().join(" | ")).toContain(
    "Тело заметки, открытой из недавних.",
  );
});

{
  test("a page button takes over from an open note, and its tab brings it back", async () => {
    const app = await open("./tabs-fixture.tsx", {
      width: 1200,
      height: 800,
      storage: {
        "mundus.atlas.recent.v1": JSON.stringify([
          { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
        ]),
      },
    });
    await app.press("label:Заметки");
    await app.waitFor("label:Долгая заметка", { timeout: 5000 });
    await app.press("label:Долгая заметка");
    await app.waitFor("id:tab-note:seed:long");
    for (let attempt = 0; attempt < 2; attempt++) {
      // The page's own button, not a tab: a main page has no tab to press, and
      // the note's tab stays open behind the page it left.
      await app.press("label:Задачи");
      expect(app.texts()).not.toContain("Тело заметки, открытой из недавних.");
      expect(app.shows("id:tab-note:seed:long")).toBe(true);
      await app.press("id:tab-note:seed:long");
      expect(app.texts()).toContain("Тело заметки, открытой из недавних.");
    }
  });
}

// A tab carries its own menu on the secondary button, where the note is
// renamed in place and put away; the bar no longer keeps a bin of its own.
test("a tab's menu renames its note and deletes it", async () => {
  const app = await open("./tabs-fixture.tsx", {
    platform: "windows",
    // Wide enough for a chip to carry a name: in a window this narrow the
    // strip gives the names up and the rename is read in the note itself.
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.waitFor("id:tab-note:seed:long");
  await app.rightClick("id:tab-note:seed:long");
  await app.chooseMenuItem("Переименовать");
  // The caret is in the note's own name, selected whole: typing replaces it.
  await app.type("label:Название заметки", "Новое имя");
  await app.waitUntil(
    () => app.texts().filter((text) => text === "Новое имя").length >= 2,
    { timeout: 3000 },
  );
  await app.rightClick("id:tab-note:seed:long");
  await app.chooseMenuItem("Удалить заметку");
  expect(app.texts()).not.toContain("Тело заметки, открытой из недавних.");
});

// How fast the bar hands over, measured on a clock the test moves a frame at a
// time: a note is on screen when its own words are. Both tabs here are notes,
// since a main page opens no tab of its own anymore.
test("a switch between tabs lands in the next frame", async () => {
  const app = await open("./tabs-fixture.tsx", {
    platform: "windows",
    // The window's own captions sit at its right edge; in a window as narrow
    // as the default they reach the tab strip, and a press on a tab there
    // lands on a caption instead (0.9 fails such a press, as the user would).
    width: 1200,
    height: 800,
    clock: { time: new Date(2026, 10, 25) },
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
        { kind: "note", id: "seed:other", title: "Другая заметка", at: 1 },
      ]),
    },
  });
  const body = "Тело заметки, открытой из недавних.";
  const other = "Другое тело.";
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.waitUntil(() => app.texts().includes(body), { timeout: 3000 });
  // Back to the library by its button and into the other note: two tabs now.
  await app.press("label:Заметки");
  await app.waitFor("label:Другая заметка", { timeout: 5000 });
  await app.press("label:Другая заметка");
  await app.waitUntil(() => app.texts().includes(other), { timeout: 3000 });
  await app.waitFor("id:tab-note:seed:long");

  // From one note to the next tab: the other editor is built as it opens.
  await app.keyboard.press("ctrl+tab");
  let light = 0;
  while (app.texts().includes(other) && light < 40) {
    await app.wait(16);
    light += 1;
  }
  expect(app.texts()).toContain(body);

  // And back to the first note: its editor is built as the tab opens.
  await app.press("id:tab-note:seed:other");
  let heavy = 0;
  while (!app.texts().includes(other) && heavy < 40) {
    await app.wait(16);
    heavy += 1;
  }
  // Either editor is there within a couple of frames in this renderer.
  expect(light).toBeLessThanOrEqual(2);
  expect(heavy).toBeLessThanOrEqual(2);
});

// The strip is one width for all of its chips: the full 300 while they fit,
// then narrower, and at the end just the icon's plate — 5 of air, the 28
// tile and 5 again — with no name and no cross.
test("a chip gives up its name first and stops at its plate", () => {
  expect(tabChipWidth(1200, 3)).toEqual(300);
  expect(tabChipWidth(500, 10)).toEqual(48);
  expect(tabChipWidth(200, 10)).toEqual(38);
});

// `mod+w` puts the tab being read away, the way every window with tabs does.
// The last tab was a note's own, so the note goes away with it and the library
// it came from shows — with no tab left, a main page never needed one.
test("mod+w closes the tab being read", async () => {
  const app = await open("./tabs-fixture.tsx", {
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.waitFor("id:tab-note:seed:long");
  expect(app.texts()).toContain("Тело заметки, открытой из недавних.");
  await app.keyboard.press("mod+w");
  await app.waitUntil(() => !app.shows("id:tab-note:seed:long"));
  // The library comes back with the note as one of its cards again, and no
  // page tab pretends to be somewhere to go.
  expect(app.shows("id:tab-page:notes")).toBe(false);
  expect(app.texts()).toContain("Новая заметка");
});

// The caret in a note's text kept the key for itself: no binding of the app's
// ever saw it, so what answered was the window's own close, and the tab — with
// the note in it — went out with the window. The key belongs to the tab
// whatever holds the keyboard.
test("mod+w closes the tab with the caret in the note", async () => {
  const app = await open("./tabs-fixture.tsx", {
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
      ]),
    },
  });
  await app.press("label:Заметки");
  await app.waitFor("label:Долгая заметка", { timeout: 5000 });
  await app.press("label:Долгая заметка");
  await app.waitFor("id:tab-note:seed:long");
  // Writing is what puts the caret in the note, as it was when the key came.
  await app.type("Текст заметки", "!");
  await app.keyboard.press("mod+w");
  await app.waitUntil(() => !app.shows("id:tab-note:seed:long"));
  expect(app.shows("id:tab-page:notes")).toBe(false);
  expect(app.texts()).toContain("Новая заметка");
});
