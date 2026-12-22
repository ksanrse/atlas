// The sidebar's width: dragging the seam resizes the bar, pulling past the
// narrowest hides it, and the width persists between runs.
//
//   nsh test ui/sidebar-width.test.tsx

import { expect, open, test } from "nsh/test";

/// The bar's seam: the thing a hand drags to give the sidebar a width of its
/// own. It covers the gap the page keeps from the bar, ends where the content
/// block begins, and keeps what the drag left as the app's own setting.

test("drags the bar's edge to a width of its own", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    // Tabs along the top replace the bar outright: a seam needs a layout with
    // a bar to drag.
    storage: { "mundus.atlas.layout.v1": "side" },
  });
  const edge = () => app.layout("label:Ширина боковой панели")!;
  const before = edge();
  // Sixty points to the right widen the bar by sixty: the edge the hand drags
  // is the number the page's inset and the bar's own width are.
  await app.drag("label:Ширина боковой панели", { x: 60 });
  await app.waitUntil(
    () => app.storage()["mundus.atlas.sidebar-width.v1"] === "300",
  );
  expect(edge().x - before.x).toEqual(60);
  // It stops at the narrowest the rows and the page's own names still fit in:
  // a hundred points back, and no further.
  await app.drag("label:Ширина боковой панели", { x: -100 });
  await app.waitUntil(
    () => app.storage()["mundus.atlas.sidebar-width.v1"] === "200",
  );
  // Its left edge is two points inside the bar, and it runs past the page's own
  // left border: the border is what a hand grabs, and the seam is what takes it.
  expect(edge().x).toEqual(200 - 2);
  expect(edge().width).toEqual(8 + 2 + 3);
});

// The page's own left border stands `CARD_GAP` past the bar, and it is the part
// a hand reaches for: the seam runs past it, over the page drawn there.
test("the seam reaches past the page's own left border", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    // Tabs along the top replace the bar outright: a seam needs a layout with
    // a bar to drag.
    storage: { "mundus.atlas.layout.v1": "side" },
  });
  const edge = app.layout("label:Ширина боковой панели")!;
  // The bar opens at 240 and the page's border stands 8 past it.
  expect(edge.x).toEqual(240 - 2);
  expect(edge.x + edge.width).toBeGreaterThan(240 + 8 + 1);
});

// The seam stops at the narrowest width for a hand that only meant to narrow
// the bar, and hides it for a hand that keeps pulling: the same end the toggle
// reaches, and the width it opens at next is the one before the pull.
test("pulling the seam past the narrowest hides the bar", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    // Tabs along the top replace the bar outright: a seam needs a layout with
    // a bar to drag.
    storage: { "mundus.atlas.layout.v1": "side" },
  });
  // The bar's own row carries the name and leaves with the bar: with the tabs
  // beside the page there is nothing else to hold it — a main page opens no
  // tab that could carry the name a second time.
  const rows = () => app.texts().filter((text) => text === "Задачи").length;
  expect(rows()).toEqual(1);
  await app.drag("label:Ширина боковой панели", { x: -120 });
  await app.waitUntil(() => rows() === 0);
  // Hiding it keeps no width: the bar opens at the one it had before the pull.
  expect(app.storage()["mundus.atlas.sidebar-width.v1"]).toBeUndefined();
});
