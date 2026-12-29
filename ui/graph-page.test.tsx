import { expect, open, test } from "nsh/test";
import type { GraphKind } from "./graph-legend";
import { openGraphRecord } from "./graph-open";

const page = { width: 900, height: 700, platform: "macos" as const };
const empty = "Пока нет связей";
const graph = "id:note-graph";

test("graph page: says when nothing is linked, and what is drawn", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  expect(app.texts()).not.toContain(empty);
  await app.nativeEvent(graph, "shown", { nodes: 0, edges: 0 });
  expect(app.texts()).toContain(empty);
  await app.nativeEvent(graph, "shown", { nodes: 2, edges: 1 });
  expect(app.texts()).not.toContain(empty);
  expect(app.count("label:Граф: узлов 2, связей 1")).toEqual(1);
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

const legend = "id:graph-legend";
type Legend = {
  open: boolean;
  rows: { kind: GraphKind; label: string; count: number; shown: boolean }[];
};
const listed = (app: Awaited<ReturnType<typeof open>>) =>
  app.nativeProps(legend)?.props as Legend;
const graphProps = (app: Awaited<ReturnType<typeof open>>) =>
  app.nativeProps(graph)?.props as {
    hidden: GraphKind[];
    withUnlinked: boolean;
  };

test("graph page: the switch is as far from the right edge as from the top", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  const toggle = app.layout("id:toggle:Показывать без связей")!;
  const whole = app.layout("id:graph-page")!;
  const right = whole.x + whole.width - (toggle.x + toggle.width);
  expect(Math.abs(right - (toggle.y - whole.y)) < 0.5).toBe(true);
});

test("graph page: records without links are shown until switched off", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  expect(graphProps(app).withUnlinked).toBe(true);
  await app.nativeEvent("id:toggle:Показывать без связей", "change", {
    checked: false,
  });
  expect(graphProps(app).withUnlinked).toBe(false);
  await app.nativeEvent(graph, "shown", {
    nodes: 0,
    edges: 0,
    kinds: { game: 0 },
  });
  expect(app.texts()).toContain("Пока нет связей");
  expect(app.texts()).not.toContain("Все типы скрыты");
  expect(listed(app).rows.map((row) => [row.label, row.count])).toEqual([
    ["Игры", 0],
  ]);
});

test("graph page: the legend lists the kinds there are and hides them", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 5,
    edges: 0,
    kinds: { note: 2, game: 3 },
  });
  const rows = () =>
    listed(app).rows.map((row) => [row.label, row.count, row.shown]);
  expect(rows()).toEqual([
    ["Заметки", 2, true],
    ["Игры", 3, true],
  ]);
  expect(listed(app).open).toBe(false);
  await app.nativeEvent(legend, "open", { open: true });
  await app.nativeEvent(legend, "toggle", { kind: "game" });
  expect(graphProps(app).hidden).toEqual(["game"]);
  expect(rows()[1]).toEqual(["Игры", 3, false]);
  expect(listed(app).open).toBe(true);
  await app.nativeEvent(legend, "toggle", { kind: "game" });
  expect(graphProps(app).hidden).toEqual([]);
  await app.nativeEvent(legend, "open", { open: false });
  expect(listed(app).open).toBe(false);
});

test("graph page: the legend's button is as far from the left as from the bottom", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 1,
    edges: 0,
    kinds: { note: 1 },
  });
  const area = app.layout("id:note-graph-area")!;
  const box = app.layout(legend)!;
  expect(box.x - area.x).toBe(12);
  expect(area.y + area.height - (box.y + box.height)).toBe(12);
});

test("graph page: says when every kind is hidden", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 1,
    edges: 0,
    kinds: { training: 1 },
  });
  await app.nativeEvent(legend, "toggle", { kind: "training" });
  await app.nativeEvent(graph, "shown", {
    nodes: 0,
    edges: 0,
    kinds: { training: 1 },
  });
  expect(app.texts()).toContain("Все типы скрыты");
});

test("graph open: each kind goes to its own page", () => {
  const went: string[] = [];
  const ports = {
    note: (id: string) => went.push(`note ${id}`),
    journal: (id: string) => went.push(`journal ${id}`),
    game: (id: string) => went.push(`game ${id}`),
    page: (route: string) => went.push(route),
  };
  const kinds = ["note", "journal", "task", "project", "game", "training"];
  for (const kind of kinds)
    openGraphRecord({ kind: kind as GraphKind, id: "x" }, ports);
  expect(went).toEqual([
    "note x",
    "journal x",
    "tasks",
    "tasks",
    "game x",
    "trainings",
  ]);
});
