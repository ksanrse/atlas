import { expect, open, test } from "nsh/test";
import { createSwipe } from "./page-swipe";

const BACK = "label:Предыдущая страница";
const FORWARD = "label:Следующая страница";

const shell = (width = 1200) =>
  open("./tabs-fixture.tsx", {
    platform: "macos",
    width,
    height: 800,
    storage: {
      "mundus.atlas.layout.v1": "palette",
      "mundus.atlas.recent.v1": JSON.stringify([
        { kind: "note", id: "seed:long", title: "Долгая заметка", at: 1 },
        { kind: "note", id: "seed:other", title: "Другая заметка", at: 1 },
      ]),
    },
  });

test("page arrows walk the pages, from the corner across the note's dots", async () => {
  const app = await shell();
  const other = "text:Другая заметка";
  await app.press("text:Долгая заметка");
  await app.press(other);
  const page = app.layout("id:page")!;
  const back = app.layout(BACK)!;
  const dots = app.layout("label:Действия с заметкой")!;
  expect([back.width, back.height, back.y]).toEqual([
    dots.width,
    dots.height,
    dots.y,
  ]);
  expect(
    Math.abs(back.x - page.x - (page.x + page.width - dots.x - dots.width)),
  ).toBeLessThan(2);
  await app.press(BACK);
  expect(app.texts()).toContain("Тело заметки, открытой из недавних.");
  await app.press(FORWARD);
  expect(app.texts()).not.toContain("Тело заметки, открытой из недавних.");
  // Nowhere further: the arrow is off.
  await expect(app.press(FORWARD)).rejects.toThrow("is disabled");
});

test("page arrows stand clear of the window's buttons without the sidebar", async () => {
  const app = await shell();
  await app.press("label:Боковая панель");
  await app.wait(400);
  const search =
    app.layout("label:Командная палитра") ?? app.layout("label:Поиск");
  expect(app.layout(BACK)!.x).toBeGreaterThan(search!.x + search!.width);
});

test("page swipe over an open note goes back, a scroll does not", async () => {
  const app = await shell();
  await app.press("text:Долгая заметка");
  const body = "Тело заметки, открытой из недавних.";
  expect(app.texts()).toContain(body);
  await app.wheel("id:note-page-space", { x: 20, y: 200 });
  expect(app.texts()).toContain(body);
  await app.wait(200);
  await app.wheel("id:note-page-space", { x: 120, y: 0 });
  expect(app.texts()).not.toContain(body);
  await app.wait(200);
  await app.wheel("id:page", { x: -120, y: 0 });
  expect(app.texts()).toContain(body);
});

test("page swipe walks once for the push and its glide", () => {
  let at = 0;
  const steps: number[] = [];
  const swipe = createSwipe(
    (step) => steps.push(step),
    () => at,
  );
  const push = (...xs: number[]) => {
    for (const x of xs) {
      at += 16;
      swipe({ delta: { x, y: 1 }, deltaMode: "points" });
    }
  };
  push(10, 30, 50, 60, 40, 20, 9, 4, 2);
  expect(steps).toEqual([-1]);
  // A new push before the glide is over.
  push(-15, -40, -50);
  expect(steps).toEqual([-1, 1]);
  at += 500;
  push(40, 5);
  expect(steps).toEqual([-1, 1]);
  swipe({ delta: { x: 500, y: 0 }, deltaMode: "lines" });
  expect(steps).toEqual([-1, 1]);
});
