import { expect, open, test } from "nsh/test";

type Box = { x: number; y: number; width: number; height: number };

test("graph page: tells the graph where the update card lies over it", async () => {
  const app = await open("./graph-notice-fixture.tsx", {
    width: 900,
    height: 700,
    platform: "macos",
  });
  const under = () =>
    (app.nativeProps("id:note-graph")?.props as { under: Box[] }).under;
  await app.waitFor("id:update-notice");
  await app.wait(100);
  const card = app.layout("id:update-notice")!;
  const graph = app.layout("id:note-graph")!;
  expect(under()).toEqual([
    {
      x: card.x - graph.x,
      y: card.y - graph.y,
      width: card.width,
      height: card.height,
    },
  ]);
  // It follows the window.
  await app.setViewport(1100, 600);
  await app.wait(100);
  expect(under()[0].x).toBe(
    app.layout("id:update-notice")!.x - app.layout("id:note-graph")!.x,
  );
  await app.press("label:Скрыть уведомление");
  await app.wait(100);
  expect(under()).toEqual([]);
});
