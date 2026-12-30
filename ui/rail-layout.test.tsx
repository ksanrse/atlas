// Rail layout geometry: the desktop card starts below the titlebar and beside
// the icon rail, holding both the sidebar and the main page separated by a
// divider line.
//
//   scripts/test.sh "rail layout"

import { expect, open, test } from "nsh/test";
import { CARD_GAP, SIDEBAR_WIDTH, TITLEBAR_HEIGHT } from "./chrome";
import { RAIL_WIDTH } from "./navigation-rail";

test("rail layout places sidebar inside the desktop card below the titlebar", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "rail" },
  });

  const page = app.layout("id:page")!;
  expect(page.x).toEqual(RAIL_WIDTH);
  expect(page.y).toEqual(TITLEBAR_HEIGHT);

  const sidebar = app.layout("id:desktop-sidebar")!;
  expect(sidebar.x).toEqual(RAIL_WIDTH + 1);
  expect(sidebar.y).toEqual(TITLEBAR_HEIGHT + 1);
  expect(sidebar.width).toEqual(SIDEBAR_WIDTH);

  const journal = app.layout("label:Дневник")!;
  expect(journal.x).toBeGreaterThanOrEqual(sidebar.x);
  expect(journal.x + journal.width).toBeLessThanOrEqual(
    sidebar.x + sidebar.width,
  );
  expect(journal.y).toBeGreaterThan(TITLEBAR_HEIGHT);

  // Resize handle sits on the internal divider below the titlebar.
  const edge = app.layout("label:Ширина боковой панели")!;
  expect(edge.y).toEqual(TITLEBAR_HEIGHT);
  expect(edge.x).toEqual(RAIL_WIDTH + SIDEBAR_WIDTH - 4);
  expect(edge.width).toEqual(9);

  // Dragging the divider resizes the in-card sidebar while the desktop card stays put.
  await app.drag("label:Ширина боковой панели", { x: 60 });
  await app.waitUntil(
    () => app.storage()["mundus.atlas.sidebar-width.v1"] === "300",
  );
  expect(app.layout("id:page")!.x).toEqual(RAIL_WIDTH);
  expect(app.layout("id:desktop-sidebar")!.width).toEqual(300);

  // Collapsing the sidebar hides the in-card sidebar without moving the desktop card.
  await app.press("label:Боковая панель");
  await app.waitUntil(() => !app.shows("id:desktop-sidebar"));
  expect(app.layout("id:page")!.x).toEqual(RAIL_WIDTH);
  expect(app.layout("id:page")!.y).toEqual(TITLEBAR_HEIGHT);
});

test("rail layout keeps spaces mode unaffected with outer sidebar", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "spaces" },
  });

  expect(app.shows("id:desktop-sidebar")).toBe(false);
  const page = app.layout("id:page")!;
  expect(page.x).toEqual(SIDEBAR_WIDTH + CARD_GAP);
  expect(page.y).toEqual(CARD_GAP);
});

test("rail layout transitions smoothly between rail, spaces, and palette", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "rail" },
  });

  expect(app.layout("id:page")!.x).toEqual(RAIL_WIDTH);
  expect(app.layout("id:page")!.y).toEqual(TITLEBAR_HEIGHT);
  expect(app.shows("id:desktop-sidebar")).toBe(true);

  await app.press("label:Настройки");
  await app.waitFor("label:Внешний вид");
  await app.press("label:Внешний вид");
  await app.waitFor("label:Circles");

  // Switch rail -> spaces.
  await app.press("label:Circles");
  await app.waitUntil(
    () => app.layout("id:page")!.x === SIDEBAR_WIDTH + CARD_GAP,
  );
  expect(app.layout("id:page")!.y).toEqual(CARD_GAP);
  expect(app.shows("id:desktop-sidebar")).toBe(false);
  const outer = app.layout("id:outer-sidebar")!;
  expect(outer.x).toEqual(0);
  expect(outer.y).toEqual(TITLEBAR_HEIGHT);
  expect(outer.width).toEqual(SIDEBAR_WIDTH);
  // Out of the rail the bar gets its foot back.
  expect(app.shows("id:outer-sidebar >> Сообщить об ошибке")).toBe(true);

  // Switch spaces -> palette hides spaces tiles and updates titlebar search button.
  await app.press("label:Palette");
  await app.waitUntil(() => app.shows("label:Командная палитра"));
  expect(app.layout("id:page")!.x).toEqual(SIDEBAR_WIDTH + CARD_GAP);
  expect(app.layout("id:page")!.y).toEqual(CARD_GAP);

  // Switch palette -> rail restores the unified desktop card and persistent sidebar.
  await app.press("label:Rail");
  await app.waitUntil(() => app.layout("id:page")!.x === RAIL_WIDTH);
  expect(app.layout("id:page")!.y).toEqual(TITLEBAR_HEIGHT);
  const desktopSidebar = app.layout("id:desktop-sidebar")!;
  expect(desktopSidebar.x).toEqual(RAIL_WIDTH + 1);
  expect(desktopSidebar.y).toEqual(TITLEBAR_HEIGHT + 1);
  expect(desktopSidebar.width).toEqual(SIDEBAR_WIDTH);
  expect(app.shows("label:Поиск")).toBe(true);
  // Back in the rail the foot is the rail's alone again.
  expect(app.count("label:Сообщить об ошибке")).toEqual(1);

  // Space tiles are hidden from accessibility in rail mode, and rail buttons
  // stay reactive without remounting when switching sections.
  await app.press("label:Задачи");
  await app.waitUntil(
    () => app.accessibility("label:Задачи")?.selected === true,
  );
  expect(app.shows("label:Все задачи")).toBe(true);
});

test("rail layout keeps the foot buttons in the rail's bottom-left corner", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "rail" },
  });

  // Developers at the top of the foot, the tracker's door in the middle, and
  // settings always at the very bottom of the rail: the bar beside it keeps
  // no foot of its own.
  const foot = ["Для разработчиков", "Сообщить об ошибке", "Настройки"];
  const sidebar = app.layout("id:desktop-sidebar")!;
  let above = app.layout("label:Игры")!;
  for (const name of foot) {
    expect(app.count("label:" + name)).toEqual(1);
    const at = app.layout("label:" + name)!;
    expect(at.x + at.width).toBeLessThanOrEqual(RAIL_WIDTH);
    expect(at.x + at.width).toBeLessThanOrEqual(sidebar.x);
    expect(at.y).toBeGreaterThan(above.y + above.height - 1);
    above = at;
  }
  expect(above.y + above.height).toEqual(800 - 8);
  // The top sections stay at the top: the foot is pushed away from them.
  const games = app.layout("label:Игры")!;
  const developers = app.layout("label:Для разработчиков")!;
  expect(developers.y - (games.y + games.height)).toBeGreaterThan(100);

  await app.press("label:Сообщить об ошибке");
  await app.waitFor("label:Описание", { timeout: 5000 });
});

test("rail layout leaves the foot buttons in the sidebar for spaces", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "spaces" },
  });

  const sidebar = app.layout("id:outer-sidebar")!;
  for (const name of ["Настройки", "Сообщить об ошибке"]) {
    const at = app.layout("id:outer-sidebar >> " + name)!;
    expect(at.x).toBeGreaterThanOrEqual(sidebar.x);
    expect(at.y).toBeGreaterThan(700);
  }
});
