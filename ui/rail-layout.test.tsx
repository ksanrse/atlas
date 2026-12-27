// Rail layout geometry: the desktop card starts below the titlebar and beside
// the icon rail, holding both the sidebar and the main page separated by a
// divider line.
//
//   scripts/test.sh "rail layout"

import { expect, open, test } from "nsh/test";
import { CARD_GAP, SIDEBAR_WIDTH, TITLEBAR_HEIGHT } from "./chrome";
import { RAIL_WIDTH } from "./navigation-rail";

test("rail layout places sidebar inside the desktop card below the titlebar", async () => {
  const app = await open("./App.tsx", {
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
  const app = await open("./App.tsx", {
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
