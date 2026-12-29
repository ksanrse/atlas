import { expect, open, test } from "nsh/test";

const page = { width: 900, height: 700, platform: "macos" as const };
const empty = "Пока нет ссылок между заметками";
const graph = "id:note-graph";

test("graph page: says when nothing is linked, and what is drawn", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  expect(app.texts()).not.toContain(empty);
  await app.nativeEvent(graph, "shown", { nodes: 0, edges: 0 });
  expect(app.texts()).toContain(empty);
  await app.nativeEvent(graph, "shown", { nodes: 2, edges: 1 });
  expect(app.texts()).not.toContain(empty);
  expect(app.count("label:Граф заметок: узлов 2, связей 1")).toEqual(1);
});

const named = (app: Awaited<ReturnType<typeof open>>) =>
  (app.nativeProps(graph)?.props as { named?: unknown }).named ?? null;

test("graph page: names the note pointed at, and no other", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  expect(named(app)).toBe(null);
  await app.nativeEvent(graph, "pointed", { note: { id: "8", number: 1 } });
  expect(named(app)).toEqual({ id: "8", title: "Заметка 8" });
  await app.nativeEvent(graph, "pointed", { note: null });
  expect(named(app)).toBe(null);
});

test("graph page: names the right note after the list has changed", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  const eighth = { note: { id: "8", number: 1 } };
  // The graph was built from [7, 8]; a new note comes first and 7 takes 8's place.
  await app.press("Добавить заметку");
  await app.nativeEvent(graph, "pointed", eighth);
  expect(named(app)).toEqual({ id: "8", title: "Заметка 8" });
  // And now nothing stands at that number.
  await app.press("Оставить одну");
  await app.nativeEvent(graph, "pointed", { note: null });
  await app.nativeEvent(graph, "pointed", eighth);
  expect(named(app)).toEqual({ id: "8", title: "Заметка 8" });
});

test("graph page: the sidebar leads to it", async () => {
  const app = await open("./App.tsx", {
    width: 1200,
    height: 800,
    platform: "macos",
  });
  await app.press("Граф");
  expect(app.texts()).toContain("Показывать без связей");
});
