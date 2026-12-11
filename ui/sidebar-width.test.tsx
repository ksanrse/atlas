import { expect, open, test } from "nsh/test";

/// The bar's seam: the thing a hand drags to give the sidebar a width of its
/// own. It covers the gap the page keeps from the bar, ends where the content
/// block begins, and keeps what the drag left as the app's own setting.

test("drags the bar's edge to a width of its own", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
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
  // It stops at the narrowest the rows and the page's own names still fit in.
  await app.drag("label:Ширина боковой панели", { x: -400 });
  await app.waitUntil(
    () => app.storage()["mundus.atlas.sidebar-width.v1"] === "200",
  );
  // Its left edge, two points into the bar: the seam covers the gap the page
  // keeps from the bar, so it ends where the content block begins.
  expect(edge().x).toEqual(200 - 2);
  expect(edge().width).toEqual(8 + 2);
});
