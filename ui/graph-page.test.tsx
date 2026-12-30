import { expect, open, test } from "nsh/test";
import { arrowed } from "./graph-legend";
import type { GraphKind } from "./graph-legend";
import { openGraphRecord } from "./graph-open";

const page = { width: 900, height: 700, platform: "macos" as const };
const empty = "Пока нет записей";
const graph = "id:note-graph";

test("graph page: says when there is nothing, and what is drawn", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  expect(app.texts()).not.toContain(empty);
  await app.nativeEvent(graph, "shown", { nodes: 0, edges: 0 });
  expect(app.texts()).toContain(empty);
  await app.nativeEvent(graph, "shown", { nodes: 2, edges: 1 });
  expect(app.texts()).not.toContain(empty);
  expect(app.count("label:Граф: узлов 2, связей 1")).toEqual(1);
});

test("graph page: a drag is told to the end, not only its first step", async () => {
  const app = await open("./graph-drag-fixture.tsx", page);
  await app.drag(graph, { x: 120, y: -40 });
  const told = app.texts("id:told").join("");
  const at = (kind: string) =>
    told
      .match(new RegExp(`${kind} (\\S+) ([^,\\s]+)`))!
      .slice(1)
      .map(Number);
  const [down, move, up] = ["down", "move", "up"].map(at);
  expect([move[0] - down[0], move[1] - down[1]]).toEqual([120, -40]);
  expect(up).toEqual(move);
});

test("graph page: the wheel is told where it turned and how far", async () => {
  const app = await open("./graph-drag-fixture.tsx", page);
  await app.wheel(graph, { y: -60 });
  expect(app.texts("id:told").join("")).toMatch(/wheel [\d.]+ [\d.]+/);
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
const rowOf = (kind: GraphKind) => `id:graph-legend-${kind}`;
type App = Awaited<ReturnType<typeof open>>;
type Box = { x: number; y: number; width: number; height: number };
/// What the graph leaves the mouse in: the button, and the list while open.
const holes = (app: App) =>
  (app.nativeProps(graph)?.props as { under: Box[] }).under;
const graphProps = (app: Awaited<ReturnType<typeof open>>) =>
  app.nativeProps(graph)?.props as {
    hidden: GraphKind[];
    links: { on: boolean; fade: boolean };
    physics: Record<string, number | boolean>;
  };

test("graph page: the switch is as far from the right edge as from the top", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  const toggle = app.layout("id:toggle:Связи")!;
  const whole = app.layout("id:graph-page")!;
  const right = whole.x + whole.width - (toggle.x + toggle.width);
  expect(Math.abs(right - (toggle.y - whole.y)) <= 1).toBe(true);
});

test("graph page: the name and the switch stand on one line, over the graph", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.wait(100);
  const whole = app.layout("id:graph-page")!;
  const area = app.layout(graph)!;
  expect([area.y, area.height]).toEqual([whole.y, whole.height]);
  const middle = (box: Box) => [box.x + box.width / 2, box.y + box.height / 2];
  const name = middle(app.layout("text:Граф")!);
  const toggle = middle(app.layout("id:toggle:Связи")!);
  expect(Math.abs(name[0] - (whole.x + whole.width / 2)) <= 1).toBe(true);
  expect(Math.abs(name[1] - toggle[1]) <= 1).toBe(true);
});

test("graph page: the words beside the switch turn it too", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.press("text:Связи");
  expect(graphProps(app).links.on).toBe(false);
});

test("graph page: the switch follows a drag to the end it is let go at", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  const drag = (x: number) => app.drag("id:toggle:Связи", { x, y: 0 });
  await drag(30);
  expect(graphProps(app).links.on).toBe(true);
  await drag(-30);
  expect(graphProps(app).links.on).toBe(false);
  await drag(-30);
  expect(graphProps(app).links.on).toBe(false);
  await drag(30);
  expect(graphProps(app).links.on).toBe(true);
});

test("graph page: links are drawn until switched off", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  expect(graphProps(app).links.on).toBe(true);
  const press = () => app.press("id:toggle:Связи");
  await press();
  expect(graphProps(app).links).toEqual({ on: false, fade: true });
  await press();
  expect(graphProps(app).links).toEqual({ on: true, fade: true });
});

test("graph page: the legend lists the kinds there are and hides them", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 5,
    edges: 0,
    kinds: { note: 2, game: 3 },
  });
  expect(app.count(rowOf("note"))).toEqual(1);
  expect(app.count(rowOf("game"))).toEqual(1);
  expect(app.count(rowOf("task"))).toEqual(0);
  await app.press(legend);
  await app.press(rowOf("game"));
  expect(graphProps(app).hidden).toEqual(["game"]);
  // The list stays open over the graph.
  expect(holes(app).length).toBe(3);
  await app.press(rowOf("game"));
  expect(graphProps(app).hidden).toEqual([]);
  await app.press(legend);
  await app.wait(100);
  expect(holes(app).length).toBe(2);
});

test("graph page: the graph leaves the mouse in the legend's boxes only", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 1,
    edges: 0,
    kinds: { note: 1, game: 1 },
  });
  await app.wait(100);
  const own = app.layout(graph)!;
  const button = app.layout(legend)!;
  const corner = {
    x: button.x - own.x,
    y: button.y - own.y,
    width: button.width,
    height: button.height,
  };
  const sliders = app.layout("id:graph-physics")!;
  const beside = { ...corner, x: sliders.x - own.x };
  expect(holes(app)).toEqual([corner, beside]);
  await app.press(legend);
  await app.wait(300);
  const list = app.layout("id:graph-legend-list")!;
  expect(holes(app)).toEqual([
    corner,
    {
      x: list.x - own.x,
      y: list.y - own.y,
      width: list.width,
      height: list.height,
    },
    beside,
  ]);
  // It follows the window.
  await app.setViewport(page.width, page.height - 100);
  await app.wait(100);
  expect(holes(app)[0].y).toBe(app.layout(legend)!.y - app.layout(graph)!.y);
  // A press on the graph, which nsh does not hear, closes the list.
  await app.nativeEvent(graph, "pressed", {});
  await app.wait(100);
  expect(holes(app).length).toBe(2);
});

// A headless test sends no keys to a plain view: the choice is checked alone.
test("graph page: the arrows walk the legend and open it upwards", () => {
  expect(arrowed("ArrowUp", undefined, 2)).toBe(2);
  expect(arrowed("ArrowDown", undefined, 2)).toBe(null);
  expect(arrowed("ArrowUp", null, 2)).toBe(2);
  expect(arrowed("ArrowDown", null, 2)).toBe(0);
  expect(arrowed("ArrowUp", 0, 2)).toBe(0);
  expect(arrowed("ArrowDown", 2, 2)).toBe(2);
  expect(arrowed("a", 1, 2)).toBe(null);
});

test("graph page: Escape closes the legend", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 1,
    edges: 0,
    kinds: { note: 1 },
  });
  await app.press(legend);
  expect(holes(app).length).toBe(3);
  await app.keyboard.press("escape");
  await app.wait(100);
  expect(holes(app).length).toBe(2);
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
  await app.press(legend);
  await app.press(rowOf("training"));
  await app.nativeEvent(graph, "shown", {
    nodes: 0,
    edges: 0,
    kinds: { training: 1 },
  });
  expect(app.texts()).toContain("Все типы скрыты");
});

const forces = { length: 90, repel: 320, pull: 0.04, gap: 22 };

test("graph page: the sliders change the layout's forces and reset them", async () => {
  const app = await open("./graph-page-fixture.tsx", page);
  await app.nativeEvent(graph, "shown", {
    nodes: 1,
    edges: 0,
    kinds: { note: 1 },
  });
  expect(graphProps(app).physics).toEqual({ ...forces, warm: false });
  await app.press("id:graph-physics");
  await app.wait(300);
  await app.keyboard.press("right");
  expect(graphProps(app).physics).toEqual({
    ...forces,
    length: 95,
    warm: true,
  });
  // The panel is as tall as what the graph leaves the mouse in.
  const panel = app.layout("id:graph-physics-panel")!;
  const own = app.layout(graph)!;
  expect(holes(app)[2]).toEqual({
    x: panel.x - own.x,
    y: panel.y - own.y,
    width: panel.width,
    height: panel.height,
  });
  await app.press("id:graph-physics-reset");
  expect(graphProps(app).physics).toEqual({ ...forces, warm: true });
  await app.keyboard.press("escape");
  await app.wait(100);
  expect(holes(app).length).toBe(2);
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
