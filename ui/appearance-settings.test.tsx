import { expect, open, test } from "nsh/test";

/// The appearance screen: the theme, the window's row of tabs, the size of the
/// text, and the key bindings. The palette is the theme alone — the accent
/// picker and the name it greets by are gone — and every size the screen draws
/// comes from the one the settings keep.

test("keeps appearance settings and configurable keyboard shortcuts", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
  });
  await app.press("Настройки");
  expect(app.texts()).toContain("Размер текста");
  expect(app.texts()).not.toContain("Светлая тема");
  // The palette is the theme alone: no accent picker and nothing to pick from.
  expect(app.texts()).not.toContain("Акцент");
  expect(app.texts()).not.toContain("Цвет акцента");
  expect(app.texts()).not.toContain("Материал окна");
  expect(app.texts()).not.toContain("Виджеты");
  await app.press("Светлая");
  await app.waitUntil(
    () =>
      app
        .storage()
        ["mundus.atlas.appearance.v1"]?.includes('"mode":"light"') === true,
  );
  // The size a person picks is the size the settings keep: the list opens, the
  // choice lands in the stored appearance.
  await app.press("Выбрать размер текста");
  await app.press("Варианты выбора >> 16 px");
  await app.waitUntil(
    () =>
      app
        .storage()
        ["mundus.atlas.appearance.v1"]?.includes('"font_size":16') === true,
  );
  await app.waitUntil(() => app.texts().includes("16 px"));
  // The row itself is a way in, not only the box on its right: the press that
  // misses the box still opens the list, and the second one shuts it.
  await app.press("Интерфейс");
  await app.waitUntil(() => app.count("text:12 px") > 0);
  await app.press("Интерфейс");
  await app.waitUntil(() => app.count("text:12 px") === 0);
  const step = async () =>
    app.press("Изменить сочетание: Боковая панель — открыть/скрыть");
  await step();
  await app.waitUntil(
    () =>
      app.storage()["mundus.atlas.shortcuts.v1"]?.includes("mod+alt+b") ===
      true,
  );
  await step();
  await app.waitUntil(
    () =>
      app.storage()["mundus.atlas.shortcuts.v1"]?.includes("mod+shift+b") ===
      true,
  );
});

test("takes the row of tabs out of the bar", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 800 });
  expect(app.shows("id:tab-page:home")).toBe(true);
  await app.press("Настройки");
  await app.waitFor("id:tab-page:settings");
  await app.press("label:Вкладки сверху");
  await app.waitUntil(() => !app.shows("id:tab-page:settings"));
  expect(app.storage()["mundus.atlas.tabs-shown.v1"]).toEqual("0");
  // The choice is the strip's alone: the tabs stay open behind it.
  expect(app.texts()).toContain("Размер текста");
  await app.press("label:Вкладки сверху");
  await app.waitUntil(() => app.shows("id:tab-page:settings"));
});

test("the page rises into the room the strip leaves", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 800 });
  const tall = app.layout("text:Активность")!.y;
  await app.press("Настройки");
  await app.press("label:Вкладки сверху");
  await app.waitUntil(() => !app.shows("id:tab-page:settings"));
  await app.press("Сегодня");
  await app.waitFor("text:Активность");
  // The bar keeps the room its controls draw and the page takes the rest.
  expect(tall - app.layout("text:Активность")!.y).toEqual(16);
});

test("opens with no strip when the setting is off", async () => {
  const app = await open("./App.tsx", {
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.tabs-shown.v1": "0" },
  });
  await app.waitUntil(() => !app.shows("id:tab-page:home"));
  expect(app.texts()).toContain("Активность");
});
