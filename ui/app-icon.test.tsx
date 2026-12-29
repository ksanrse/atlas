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
