import { expect, open, test } from "nsh/test";
import { emit } from "./test-core";
import { heldKeys } from "./app-shortcuts";
import { fallback, type AtlasTheme } from "./state";

/// The appearance screen: the theme, the window's row of tabs, the size of the
/// text, and the key bindings. The palette is the theme alone — the accent
/// picker and the name it greets by are gone — and every size the screen draws
/// comes from the one the settings keep.

test("keeps appearance settings and text sizes", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.appearance.v1": JSON.stringify({
        mode: "dark",
        font_size: 15,
      }),
    },
  });
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  expect(app.texts()).toContain("Размер текста");
  expect(app.texts()).not.toContain("Светлая тема");
  // The palette is the theme alone: no accent picker and nothing to pick from.
  expect(app.texts()).not.toContain("Акцент");
  expect(app.texts()).not.toContain("Цвет акцента");
  expect(app.texts()).not.toContain("Материал окна");
  expect(app.texts()).not.toContain("Виджеты");
  await app.waitUntil(() => app.texts().includes("15 px"));
  const nextRow = () => app.layout("text:Текст заметок и дневника")!.y;
  const before = nextRow();
  for (let i = 0; i < 4; i++) {
    await app.press("label:Выбрать размер текста");
    expect(nextRow()).toEqual(before);
    expect(app.count("text:13 px") > 0).toBe(i % 2 === 0);
  }
  expect(app.texts()).not.toContain("Светлая");
  await app.press("Выбрать тему");
  await app.press("Варианты выбора >> Светлая");
  await app.waitUntil(
    () =>
      app
        .storage()
        ["mundus.atlas.appearance.v1"]?.includes('"mode":"light"') === true,
  );
  // The size a person picks is the size the settings keep: the list opens, the
  // choice lands in the stored appearance.
  await app.press("Интерфейс");
  await app.press("Варианты выбора >> 16 px");
  await app.waitUntil(
    () =>
      app
        .storage()
        ["mundus.atlas.appearance.v1"]?.includes('"font_size":16') === true,
  );
  await app.waitUntil(() => app.texts().includes("16 px"));
  // A press on the box on the right is a press on the row: it opens the list
  // and shuts it again, never a press that lands nowhere.
  await app.press("Интерфейс");
  await app.waitUntil(() => app.count("text:13 px") > 0);
  await app.press("Интерфейс");
  await app.waitUntil(() => app.count("text:13 px") === 0);
});

test("records a configurable keyboard shortcut and rejects conflicts", async () => {
  // The headless NSH driver only delivers raw key events in its Linux profile.
  const app = await open("./test-app.tsx", {
    platform: "linux",
    width: 1200,
    height: 800,
    // The shortcut hides the bar, and the layout with tabs along the top has
    // none: the test reads the bar's own rows.
    storage: { "mundus.atlas.layout.v1": "side" },
  });
  await app.press("Настройки");
  await app.press("label:Горячие клавиши");
  const record = () =>
    app.press("Изменить сочетание: Боковая панель — открыть/скрыть");
  await record();
  await app.waitFor("text:Нажмите сочетание");

  await app.keyboard.press("shift+b");
  await app.waitFor("text:Shift+B вводит букву. Добавьте Ctrl или Alt");
  await app.keyboard.press("mod+k");
  await app.waitFor("text:Уже используется: Быстрый поиск", { timeout: 500 });
  await app.keyboard.press("mod+alt+j");
  await app.waitFor("text:Сочетание сохранено");
  const saved = () => app.storage()["mundus.atlas.shortcuts.v1"] ?? "";
  await app.waitUntil(() => saved().includes("mod+alt+j"));
  await app.waitUntil(() => !app.shows("text:Сочетание сохранено"));
  await app.keyboard.press("mod+alt+j");
  await app.waitUntil(() => !app.shows("label:Дневник"));
  await app.keyboard.press("mod+alt+j");
  await app.waitUntil(() => app.shows("label:Дневник"));
  await record();
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("text:Нажмите сочетание"));
  expect(saved().includes("mod+alt+j")).toBe(true);
  await app.press("Восстановить по умолчанию");
  await app.waitUntil(() => saved().includes("mod+shift+b"));
});

test("modifier preview retains press order and removes released keys", () => {
  const held = { control: false, alt: true, shift: true, platform: false };
  expect(heldKeys(["shift"], held)).toEqual(["shift", "alt"]);
  expect(heldKeys(["alt"], held)).toEqual(["alt", "shift"]);
  expect(heldKeys(["shift", "alt"], { ...held, shift: false })).toEqual([
    "alt",
  ]);
});

test("loads a recorded shortcut after reopening Atlas", async () => {
  const app = await open("./test-app.tsx", {
    width: 1200,
    height: 800,
    storage: {
      "mundus.atlas.shortcuts.v1": JSON.stringify({ search: "alt+shift+f" }),
    },
  });
  await app.press("Настройки");
  await app.keyboard.press("alt+shift+f");
  await app.waitFor("label:Поисковый запрос");
});

test("main pages open no tabs of their own", async () => {
  const app = await open("./test-app.tsx", {
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "spaces" },
  });
  // Every main page is reached by its own button and opens no tab: not the
  // journal, not the settings, not the library.
  await app.press("label:Дневник");
  await app.press("label:Настройки");
  await app.press("label:Заметки");
  expect(app.shows("id:tab-page:journal")).toBe(false);
  expect(app.shows("id:tab-page:settings")).toBe(false);
  expect(app.shows("id:tab-page:notes")).toBe(false);
});

test("search is one mini icon at the bar's top right", async () => {
  const app = await open("./test-app.tsx", {
    platform: "windows",
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.layout.v1": "spaces" },
  });
  // The search leaves the list: one mini icon in the burger's row, against
  // the bar's right edge, and a press opens the palette.
  const search = app.layout("label:Поиск")!;
  const menu = app.layout("label:Меню")!;
  expect(search.y).toEqual(menu.y);
  expect(search.x).toBeGreaterThan(menu.x);
  expect(search.x + search.width).toBeLessThanOrEqual(240);
  await app.press("label:Поиск");
  await app.waitFor("label:Поисковый запрос");
});

test("opens with no strip when the setting is off", async () => {
  const app = await open("./test-app.tsx", {
    width: 1200,
    height: 800,
    storage: { "mundus.atlas.tabs-shown.v1": "0" },
  });
  await app.waitUntil(() => app.texts().includes("Записей пока нет"));
  expect(app.shows("id:tab-page:journal")).toBe(false);
});

test("layout picker fits a narrow page", async () => {
  const app = await open("./test-app.tsx", {
    width: 800,
    height: 720,
    storage: { "mundus.atlas.layout.v1": "spaces" },
  });
  await app.press("label:Настройки");
  await app.press("label:Внешний вид");
  const rail = app.layout("label:Rail")!;
  const circles = app.layout("label:Circles")!;
  const palette = app.layout("label:Palette")!;
  expect(rail.x >= 240 && palette.x + palette.width <= 800).toBe(true);
  expect(circles.width).toEqual(rail.width);
  expect(palette.width).toEqual(rail.width);
});

test("settings navigation separates sections and returns to the previous page", async () => {
  const app = await open("./test-app.tsx", { width: 1200, height: 800 });
  const row = (name: string) => app.layout("label:" + name)!;
  await app.press("Дневник");
  await app.press("Настройки");
  expect(row("Общие").x < app.layout("text:Канал обновлений")!.x).toBe(true);
  expect(app.texts()).not.toContain("Размер текста");
  await app.type("Поиск по настройкам", "шрифт");
  expect(app.shows("label:Горячие клавиши")).toBe(false);
  await app.press("label:Внешний вид");
  expect(app.shows("label:Горячие клавиши")).toBe(true);
  expect(app.texts()).toContain("Размер текста");
  expect(app.texts()).toContain("Макет интерфейса");
  await app.press("label:Назад в приложение");
  await app.waitFor("Новая запись в дневник");
});

test("the palette picker lists the themes and sets both appearances", async () => {
  // A hosted run's snapshot carries the whole theme table (MonoAtlas, the
  // shared seven, the OpenCode Rune themes); the picker lists it with a color
  // stripe per theme, like Rune's own.
  const extra: AtlasTheme = {
    key: "dracula",
    name: "Dracula",
    light: { ...fallback.colors },
    dark: {
      background: "#282a36",
      foreground: "#f8f8f2",
      muted: "#6272a4",
      border: "#44475a",
      accent: "#bd93f9",
      card: "#343646",
      sidebar: "#21222c",
      types: fallback.colors.types,
    },
  };
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    host: {
      params: {
        atlas: {
          ...fallback,
          devPages: false,
          themes: [...fallback.themes, extra],
        },
      },
      handlers: { command: null },
    },
    storage: {
      "mundus.atlas.appearance.v1": JSON.stringify({
        mode: "dark",
        light_theme: "monoatlas",
        dark_theme: "monoatlas",
        font_size: 13,
      }),
    },
  });
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  await app.waitUntil(() => app.texts().includes("Оформление"));
  await app.press("label:Выбрать оформление");
  await app.waitUntil(() => app.texts().includes("Dracula"));
  expect(app.texts()).toContain("MonoAtlas");
  // Picking a theme sets it for both appearances, as one palette.
  await app.press("Варианты выбора >> Dracula");
  await app.waitUntil(
    () =>
      app
        .storage()
        ["mundus.atlas.appearance.v1"]?.includes('"light_theme":"dracula"') ===
        true &&
      app
        .storage()
        ["mundus.atlas.appearance.v1"]?.includes('"dark_theme":"dracula"') ===
        true,
  );
});

test("the host's state keeps its whole theme table and paints the chosen one", async () => {
  // Every state the host sends carries all its palettes. The screen once put
  // its own two in their place, so the picker offered nothing else.
  const themes: AtlasTheme[] = [
    ...fallback.themes,
    ...Array.from({ length: 30 }, (_, index) => ({
      key: `extra-${index}`,
      name: `Extra ${index}`,
      light: { ...fallback.colors },
      dark: { ...fallback.colors, background: "#123456" },
    })),
  ];
  const state = { ...fallback, devPages: false, themes };
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    host: { params: { atlas: state }, handlers: { command: null } },
    storage: {
      "mundus.atlas.appearance.v1": JSON.stringify({
        mode: "dark",
        light_theme: "extra-29",
        dark_theme: "extra-29",
        font_size: 13,
      }),
    },
  });
  await emit(app, "state", state);
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  await app.waitUntil(() => app.texts().includes("Extra 29"));
  await app.press("label:Выбрать оформление");
  await app.waitUntil(() => app.texts().includes("Extra 0"));
  expect(app.texts()).toContain("Extra 28");
});

test("the layout previews wear the theme picked while they are open", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
    host: {
      params: { atlas: { ...fallback, devPages: false } },
      handlers: { command: null },
    },
    storage: {
      "mundus.atlas.appearance.v1": JSON.stringify({
        mode: "dark",
        light_theme: "monoatlas",
        dark_theme: "monoatlas",
        font_size: 13,
      }),
    },
  });
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  const ground = () => app.viewStyle("label:Rail")?.backgroundColor;
  const before = ground();
  await app.press("label:Выбрать оформление");
  await app.press("Варианты выбора >> Mundus");
  await app.waitUntil(() => ground() !== before);
});

test("the view of a note's properties is chosen and kept", async () => {
  const app = await open("./test-app.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
  });
  await app.press("Настройки");
  await app.press("label:Внешний вид");
  await app.press("Выбрать вид свойств заметки");
  await app.press("Варианты выбора >> Списком");
  await app.waitUntil(
    () => app.storage()["mundus.atlas.notes.properties.v1"] === "list",
  );
  expect(app.texts()).toContain("Списком");
});
