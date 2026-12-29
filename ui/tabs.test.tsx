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
  expect(tabTileGradient("tasks", dark, true)).toEqual({
    top: "#2d9e5f",
    bottom: "#1a6b3d",
  });
  // Pages without a hue of their own wear the same slate as settings.
  expect(tabTileGradient("developers", dark, true)).toEqual(
    tabTileGradient("settings", dark, true),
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
  // With the tabs along the top the trail is walked from the burger's menu.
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
  await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
  await app.press("id:page >> label:Долгая заметка");
  await back();
  expect(app.texts()).toContain("Новая заметка");
  await back();
  expect(app.texts()).toContain("Записей пока нет");
  await forward();
  expect(app.texts()).toContain("Новая заметка");
  await forward();
  expect(app.texts()).toContain("Тело заметки, открытой из недавних.");
  await back();
  await app.press("id:page >> label:Другая заметка");
  expect(app.texts()).toContain("Другое тело.");
});

// The burger's menu is the app's own dropdown: the edit commands sit one
// level down, under «Правка», not in the same list.
test("the burger's menu keeps edit commands under Правка", async () => {
  const app = await open("./test-app.tsx", {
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
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
  });
  expect(app.texts()).not.toContain("Свернуть окно");
  expect(app.texts()).not.toContain("Развернуть окно");
  expect(app.texts()).not.toContain("Закрыть окно");
  // The journal sits as one sidebar row and opens no separate tab.
  expect(app.texts().filter((text) => text === "Дневник").length).toEqual(1);
  expect(app.count("label:Дневник")).toEqual(1);
});

test("a main page opens no tab of its own", async () => {
  const app = await open("./test-app.tsx", { width: 1200, height: 800 });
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
  const app = await open("./test-app.tsx", {
    platform: "windows",
    width: 1440,
    height: 900,
    storage: { "mundus.atlas.layout.v1": "spaces" },
  });
  await app.press("label:Боковая панель");
  await app.waitUntil(() => app.layout("id:page")!.x === 8);
  const page = () => app.layout("id:page")!;
  const menu = () => app.layout("label:Меню")!;
  const close = () => app.layout("label:Закрыть окно")!;
  // The sheet runs to the top with no tabs: the buttons stand on the titlebar
  // centre line (`titlebarControlTop(24)`) and keep the same side margins.
  expect(page().y).toEqual(8);
  expect(menu().y).toEqual(titlebarControlTop(24));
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
  await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
  await app.press("id:page >> label:Долгая заметка");
  await app.wait(400);
  // The note itself, not the list of them.
  expect(app.texts().join(" | ")).toContain(
    "Тело заметки, открытой из недавних.",
  );
});

// The strip is one width for all of its chips: the full 300 while they fit,
// then narrower, and at the end just the icon's plate — 5 of air, the 28
// tile and 5 again — with no name and no cross.
test("a chip gives up its name first and stops at its plate", () => {
  expect(tabChipWidth(1200, 3)).toEqual(300);
  expect(tabChipWidth(500, 10)).toEqual(48);
  expect(tabChipWidth(200, 10)).toEqual(38);
});
