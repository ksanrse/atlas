import { expect, open, test } from "nsh/test";
import { SIDEBAR_WIDTH } from "./chrome";

test("the palette button rides in beside the toggle as the sidebar hides", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    clock: {},
    storage: { "mundus.atlas.layout.v1": "palette" },
  });
  const palette = "label:Командная палитра";
  const rest = app.layout(palette)!;
  expect(rest.x + rest.width).toBeLessThan(SIDEBAR_WIDTH);

  await app.press("label:Боковая панель");
  const toggle = app.layout("label:Боковая панель")!;
  await app.waitUntil(
    () => app.layout(palette)!.x === toggle.x + toggle.width + 8,
  );
  expect(app.layout(palette)!.y).toEqual(toggle.y);
  await app.press("label:Боковая панель");
  await app.waitUntil(() => app.layout(palette)!.x === rest.x);

  // It answers a press over the page too.
  await app.press("label:Боковая панель");
  await app.waitUntil(() => app.layout(palette)!.x < rest.x);
  await app.press(palette);
  await app.waitFor("label:Поисковый запрос");
  // Escape leaves the palette though its field has the keyboard.
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("label:Поисковый запрос"));
  // So does a press outside; the palette is seen on its way back.
  await app.press(palette);
  await app.waitFor("label:Поисковый запрос");
  app.clock!.pause();
  await app.press("label:Закрыть диалог", { position: { x: 20, y: 400 } });
  await app.clock!.runFor(50);
  expect(app.shows("label:Поисковый запрос")).toBe(true);
  await app.clock!.runFor(100);
  expect(app.shows("label:Поисковый запрос")).toBe(false);
});

test("a titlebar button names itself and its key after a pause", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "palette" },
  });
  await app.hover("label:Боковая панель");
  expect(app.texts()).not.toContain("Скрыть боковую панель");
  await app.waitUntil(() => app.texts().includes("Скрыть боковую панель"));
  expect(app.texts()).toContain("⌘⇧B");
  await app.press("label:Боковая панель");
  await app.hover("label:Командная палитра");
  await app.waitUntil(() => app.texts().includes("⌘K"));
});
