import { expect, open, test } from "nsh/test";
import { commands } from "./test-core";
import { fallback } from "./state";

const KEY = "mundus.atlas.app-icon.v1";
const icons = (app: Parameters<typeof commands>[0]) =>
  commands(app)
    .filter((sent) => sent.name === "app-icon.set")
    .map((sent) => (sent.args as { icon: string }).icon);

test("app icon: the stored choice reaches the Dock and a new one is kept", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    host: { params: { atlas: fallback }, handlers: { command: null } },
    storage: { [KEY]: "dark" },
  });
  await app.waitUntil(() => icons(app).length === 1);
  expect(icons(app)).toEqual(["dark"]);
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  await app.press("label:Иконка: Цветная");
  await app.waitUntil(() => app.storage()[KEY] === "color");
  expect(icons(app)).toEqual(["dark", "color"]);
});

test("app icon: palette and mode are independent, including restored fixed looks", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 900,
    host: { params: { atlas: fallback }, handlers: { command: null } },
    storage: { [KEY]: "orionDark" },
  });
  await app.waitUntil(() => icons(app).length === 1);
  expect(icons(app)).toEqual(["orionDark"]);
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  expect(app.accessibility("label:Палитра: Orion")?.selected).toBe(true);
  expect(app.accessibility("label:Иконка: Тёмная")?.selected).toBe(true);
  for (const name of ["Sirius", "Venus", "Orion", "Aurora"]) {
    await app.press(`label:Палитра: ${name}`);
    for (const [label, look] of [
      ["Светлая", "Light"],
      ["Цветная", "Color"],
      ["Тёмная", "Dark"],
    ]) {
      const expected = name.toLowerCase() + look;
      await app.press(`label:Иконка: ${label}`);
      await app.waitUntil(() => app.storage()[KEY] === expected);
      expect(icons(app).at(-1)).toBe(expected);
      expect(app.accessibility(`label:Палитра: ${name}`)?.selected).toBe(true);
    }
  }
  await app.press("label:Иконка: Авто");
  await app.waitUntil(() => app.storage()[KEY] === "auroraDynamic");
  await app.press("label:Палитра: Eclipse");
  await app.waitUntil(() => app.storage()[KEY] === "dynamic");
  expect(icons(app).at(-1)).toBe("dynamic");
});

test("app icon: Auto follows appearance across palettes until a fixed look is picked", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    colorScheme: "light",
    width: 1200,
    height: 900,
    host: { params: { atlas: fallback }, handlers: { command: null } },
    storage: {
      [KEY]: "siriusDynamic",
      "mundus.atlas.appearance.v1": JSON.stringify({ mode: "system" }),
    },
  });
  await app.waitUntil(() => icons(app).length > 0);
  expect(icons(app).at(-1)).toBe("siriusLight");
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  for (const name of ["Venus", "Orion", "Aurora", "Sirius"]) {
    await app.press(`label:Палитра: ${name}`);
    const prefix = name.toLowerCase();
    await app.waitUntil(() => app.storage()[KEY] === prefix + "Dynamic");
    expect(app.accessibility("label:Иконка: Авто")?.selected).toBe(true);
    await app.setColorScheme("dark");
    expect(icons(app).at(-1)).toBe(prefix + "Dark");
    await app.setColorScheme("light");
    expect(icons(app).at(-1)).toBe(prefix + "Light");
  }
  await app.press("label:Иконка: Цветная");
  await app.press("label:Палитра: Venus");
  await app.setColorScheme("dark");
  expect(icons(app).at(-1)).toBe("venusColor");
});

test("app icon: no picker where the icon is the executable's", async () => {
  const app = await open("./test-app.tsx", {
    platform: "windows",
    width: 1200,
    height: 800,
    host: { params: { atlas: fallback }, handlers: { command: null } },
  });
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  expect(app.texts()).toContain("Размер текста");
  expect(app.texts()).not.toContain("Иконка приложения");
  expect(icons(app)).toEqual([]);
});
