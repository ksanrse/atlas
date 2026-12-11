import { expect, open, test } from "nsh/test";
import type { OpenOptions } from "nsh/test";
import { voiceBarHeight } from "./JournalPage";
import {
  SIDEBAR_HIDE_MS,
  SIDEBAR_MOTION_MS,
  SIDEBAR_OPEN_MS,
  SIDEBAR_WIDTH,
  animateSidebar,
  drawsCaptionButtons,
  navInk,
  noteBackLeft,
  sidebarFrame,
  sidebarWidthAt,
} from "./chrome";
import {
  composerCaretBox,
  composerFadeEdges,
  composerMaxHeight,
  journalDateDelay,
} from "./JournalPage";
import {
  buildJournalDays,
  formatJournalDay,
  formatJournalStamp,
} from "./journal-model";
import { fallback, resolveAppearanceColors } from "./state";
import { journalBubble } from "./themes";

/// The window opens on «Сегодня» now, so a test that drives the journal's
/// composer walks to the page first, as a person does.
async function openJournal(options?: OpenOptions | null) {
  const app = await open("./App.tsx", options);
  await app.press("Дневник");
  return app;
}

test("shows the shared Atlas navigation and the day's own screen", async () => {
  const app = await open("./App.tsx", {
    clock: { time: new Date(2026, 11, 11, 9) },
  });
  expect(app.texts()).toContain("Сегодня");
  expect(app.texts()).toContain("Дневник");
  expect(app.texts()).toContain("Заметки");
  expect(app.texts()).toContain("Задачи");
  expect(app.texts()).toContain("Игры");
  // The foot of the bar is icons only: the screens there answer to their names
  // in the accessibility tree, and the words stay out of the row.
  expect(app.texts()).not.toContain("Для разработчиков");
  expect(app.texts()).not.toContain("Настройки");
  expect(app.count("label:Настройки")).toEqual(1);
  expect(app.count("label:Для разработчиков")).toEqual(1);
  expect(app.count("label:Сообщить об ошибке")).toEqual(1);
  // One after another in a row, the settings before the tracker's door.
  const foot = ["Для разработчиков", "Настройки", "Сообщить об ошибке"].map(
    (label) => app.layout(`label:${label}`)!,
  );
  expect(foot.every((box) => box.y === foot[0].y)).toEqual(true);
  expect(foot[1].x).toBeGreaterThan(foot[0].x);
  expect(foot[2].x).toBeGreaterThan(foot[1].x);
  expect(app.texts()).not.toContain("О приложении");
  // The landing screen: a greeting, the day's tasks and the line that writes.
  expect(app.texts()).toContain("Доброе утро");
  expect(app.texts()).toContain("На сегодня задач нет");
  expect(app.texts()).toContain("Активность");
  expect(app.texts()).not.toContain("Входящие");
  expect(app.texts()).not.toContain("Эта неделя");
  expect(app.texts()).not.toContain("Быстрый поиск");
});

test("a shipped app keeps the screens it is not ready to ship out of the sidebar", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    // The Rust side answers `devPages: false` for a release build without
    // ATLAS_DEV_PAGES=1: «Сегодня», tasks, games and the developers' page are
    // not shipped, and the window lands on the journal instead of «Сегодня».
    host: { params: { atlas: { ...fallback, devPages: false } } },
  });
  expect(app.texts()).toContain("Дневник");
  expect(app.texts()).toContain("Заметки");
  expect(app.count("label:Настройки")).toEqual(1);
  expect(app.texts()).not.toContain("Сегодня");
  expect(app.texts()).not.toContain("Задачи");
  expect(app.texts()).not.toContain("Игры");
  expect(app.count("label:Для разработчиков")).toEqual(0);
});

test("groups journal bubbles by date and omits the current year", () => {
  const entry = (id: string, createdAt: string) => ({
    id,
    text: id,
    createdAt,
  });
  const groups = buildJournalDays([
    entry("one", new Date(2025, 11, 23, 9).toISOString()),
    entry("two", new Date(2025, 11, 23, 11).toISOString()),
    entry("three", new Date(2024, 8, 17, 8).toISOString()),
  ]);
  expect(groups.length).toEqual(2);
  expect(groups[0].entries.length).toEqual(1);
  expect(groups[1].entries.map((entry) => entry.id).join(",")).toEqual(
    "one,two",
  );
  expect(formatJournalDay(groups[0], new Date(2025, 11, 31))).toEqual(
    "вторник, 17 сентября 2024",
  );
  expect(formatJournalDay(groups[1], new Date(2025, 11, 31))).toEqual(
    "вторник, 23 декабря",
  );
});

test("draws caption buttons on Windows and Linux only when the system reserves none", () => {
  expect(drawsCaptionButtons("macos", 0)).toEqual(false);
  expect(drawsCaptionButtons("windows", 0)).toEqual(true);
  expect(drawsCaptionButtons("linux", 0)).toEqual(true);
  expect(drawsCaptionButtons("windows", 108)).toEqual(false);
});

test("shows the journal without a calendar pane", async () => {
  const app = await open("./App.tsx", {
    width: 1100,
    clock: { time: new Date(2026, 9, 26) },
  });
  expect(app.texts()).not.toContain("Показать календарь");
  expect(app.texts()).not.toContain("Скрыть календарь");
  expect(app.texts()).not.toContain("Окт 2026");
});

test("formats a journal stamp and waits only before the first hover", () => {
  expect(formatJournalStamp("not-a-date")).toEqual("");
  expect(
    formatJournalStamp(
      new Date(2025, 11, 23, 9, 5).toISOString(),
      new Date(2025, 11, 31),
    ),
  ).toEqual("09:05");
  expect(
    formatJournalStamp(
      new Date(2024, 8, 17, 8, 0).toISOString(),
      new Date(2025, 11, 31),
    ),
  ).toEqual("08:00");
  expect(journalDateDelay(false)).toEqual(2000);
  expect(journalDateDelay(true)).toEqual(0);
});

test("shows the journal date to the left after a hover", async () => {
  const app = await openJournal({
    platform: "macos",
    width: 1100,
    height: 800,
    clock: { time: new Date(2026, 9, 28, 14, 5) },
  });
  await app.type("Новая запись в дневник", "первая");
  await app.press("Отправить запись");
  await app.clock.fastForward(60_000);
  await app.type("Новая запись в дневник", "вторая");
  await app.press("Отправить запись");
  expect(app.texts()).toContain("среда, 28 октября");
  expect(app.texts()).not.toContain("14:05");
  await app.hover("первая");
  if (!app.texts().includes("14:05")) await app.wait(2000);
  expect(app.texts()).toContain("14:05");
  expect(app.texts()).not.toContain("14:06");
  await app.hover("вторая");
  expect(app.texts()).toContain("14:06");
  expect(app.texts()).not.toContain("14:05");
});

test("dims the composer edges only where lines are still hidden", () => {
  expect(composerFadeEdges(80, 80, 0)).toEqual({ top: false, bottom: false });
  expect(composerFadeEdges(200, 120, 0)).toEqual({ top: false, bottom: true });
  expect(composerFadeEdges(200, 120, 40)).toEqual({ top: true, bottom: true });
  expect(composerFadeEdges(200, 120, 80)).toEqual({ top: true, bottom: false });
});

test("caps the journal composer height at 70% of the window", () => {
  expect(composerMaxHeight(0)).toEqual(168);
  expect(composerMaxHeight(800)).toEqual(560);
  expect(composerMaxHeight(1000)).toEqual(700);
  expect(composerMaxHeight(40)).toEqual(49);
});

test("snaps the journal caret to RichEditor's width and glyph height", () => {
  expect(composerCaretBox({ x: 16, y: 12, height: 22 }, 2)).toEqual({
    left: 15.5,
    top: 15.5,
    width: 1.5,
    height: 15.5,
  });
  expect(composerCaretBox({ x: 16, y: 12, height: 22 }, 1)).toEqual({
    left: 15,
    top: 16,
    width: 2,
    height: 15,
  });
});

test("types into the journal composer from the keyboard", async () => {
  // Wide enough for the tab strip to sit clear of the window's own captions:
  // with three pages open a narrow window puts a chip under a caption button.
  const app = await openJournal({ width: 1200, height: 800 });
  await app.keyboard.press("a");
  expect(app.value("Новая запись в дневник")).toEqual("a");
  await app.press("Заметки");
  await app.press("Дневник");
  await app.keyboard.press("b");
  expect(app.value("Новая запись в дневник")).toEqual("ab");
});

test("leaves the composer while a journal entry is being edited", async () => {
  const app = await openJournal({ platform: "macos" });
  await app.type("Новая запись в дневник", "текст");
  await app.press("Отправить запись");
  await app.rightClick("текст");
  await app.chooseMenuItem("Изменить");
  await app.keyboard.press("q");
  expect(app.value("Текст записи")).toContain("q");
  expect(app.value("Новая запись в дневник")).toEqual("");
  await app.press("Сохранить");
  await app.keyboard.press("w");
  expect(app.value("Новая запись в дневник")).toEqual("w");
});

test("submits on Enter and accepts multiline text", async () => {
  const app = await openJournal();
  await app.type("Новая запись в дневник", "первая строка");
  await app.type("Новая запись в дневник", "\nвторая строка");
  await app.type("Новая запись в дневник", "\nтретья строка");
  expect(app.value("Новая запись в дневник")).toEqual(
    "первая строка\nвторая строка\nтретья строка",
  );
  await app.keyboard.press("enter");
  expect(app.value("Новая запись в дневник")).toEqual("");
  expect(app.texts()).toContain("первая строка\nвторая строка\nтретья строка");
});

test("edits and deletes a journal entry from its context menu", async () => {
  const app = await openJournal({ platform: "macos" });
  await app.type("Новая запись в дневник", "текст меню");
  await app.press("Отправить запись");
  expect(app.texts()).not.toContain("Изменить");
  expect(app.texts()).not.toContain("Удалить");
  await app.rightClick("текст меню");
  expect(
    app
      .menu()
      ?.map((item) => item.label)
      .join(","),
  ).toEqual("Копировать,Изменить,Удалить");
  await app.chooseMenuItem("Копировать");
  expect(app.clipboard()).toContain("текст меню");
  await app.rightClick("текст меню");
  await app.chooseMenuItem("Изменить");
  await app.clear("Текст записи");
  await app.type("Текст записи", "новый текст");
  await app.press("Сохранить");
  expect(app.texts()).toContain("новый текст");
  await app.rightClick("новый текст");
  await app.chooseMenuItem("Удалить");
  expect(app.texts()).not.toContain("новый текст");
});

test("sends a journal entry from the composer button without the engine", async () => {
  const app = await openJournal();
  await app.type("Новая запись в дневник", "текст кнопкой");
  await app.press("Отправить запись");
  expect(app.value("Новая запись в дневник")).toEqual("");
  expect(app.texts()).toContain("текст кнопкой");
});

test("keeps preview journal entries without the engine", async () => {
  const app = await openJournal();
  await app.type("Новая запись в дневник", "локальная запись");
  await app.press("Отправить запись");
  await app.waitUntil(
    () =>
      app.storage()["mundus.atlas.preview.v1"]?.includes("локальная запись") ===
      true,
  );
});

test("adds a task in preview without the engine", async () => {
  // The dialog's footer needs a window the app itself would have: at the
  // harness's tiny default the card is cut and its buttons leave the tree.
  const app = await open("./App.tsx", {
    width: 1200,
    height: 800,
  });
  await app.press("Задачи");
  await app.press("Новая задача");
  await app.type("Название задачи", "купить хлеб");
  await app.press("Добавить");
  expect(app.texts()).toContain("купить хлеб");
  await app.waitUntil(
    () =>
      app.storage()["mundus.atlas.preview.v1"]?.includes("купить хлеб") ===
      true,
  );
});
test("routes to the all-tasks screen", async () => {
  const app = await open("./App.tsx");
  await app.press("Задачи");
  expect(app.texts()).toContain("Задач пока нет");
});

test("keeps every sidebar row on the same ink", () => {
  const colors = { foreground: "#e7e5ea", muted: "#8d8a94" };
  expect(navInk(true, false, colors)).toEqual("#b1aeb6");
  expect(navInk(false, false, colors)).toEqual("#b1aeb6");
  expect(navInk(false, true, colors)).toEqual("#b1aeb6");
});

test("one theme keeps Apple accents saturated in both modes", () => {
  expect(fallback.themes.map((theme) => theme.key).join(",")).toEqual(
    "cobalt-foundry",
  );
  const appearance = fallback.appearance;
  if (!appearance) throw new Error("fallback appearance");
  const dark = resolveAppearanceColors(
    appearance,
    fallback.themes,
    fallback.colors,
  );
  const light = resolveAppearanceColors(
    { ...appearance, settings: { ...appearance.settings, mode: "light" } },
    fallback.themes,
    fallback.colors,
  );
  expect(dark.background).toEqual("#090c15");
  expect(light.background).toEqual("#f7f8fa");
  expect(dark.accent).toEqual("#1784fc");
  expect(light.accent).toEqual("#1f6df5");
  // A palette the app does not ship — an Engine theme id, or one left by a
  // build that had a picker — paints the one it has.
  const elsewhere = resolveAppearanceColors(
    {
      ...appearance,
      settings: { ...appearance.settings, dark_theme: "claude" },
    },
    fallback.themes,
    fallback.colors,
  );
  expect(elsewhere.background).toEqual(dark.background);
  const red = {
    ...appearance,
    settings: {
      ...appearance.settings,
      accent_source: "custom" as const,
      accent_color: "#e74347",
    },
  };
  expect(
    resolveAppearanceColors(red, fallback.themes, fallback.colors).accent,
  ).toEqual("#fc2d3e");
  expect(
    resolveAppearanceColors(
      { ...red, settings: { ...red.settings, mode: "light" } },
      fallback.themes,
      fallback.colors,
    ).accent,
  ).toEqual("#fb2c3f");
  const green = {
    ...appearance,
    settings: {
      ...appearance.settings,
      accent_source: "custom" as const,
      accent_color: "#59be77",
    },
  };
  const greenDark = resolveAppearanceColors(
    green,
    fallback.themes,
    fallback.colors,
  ).accent;
  expect(greenDark).toEqual("#13c370");
  expect(journalBubble(greenDark)).toEqual("#169f5c");
  expect(
    journalBubble(
      resolveAppearanceColors(
        { ...green, settings: { ...green.settings, mode: "light" } },
        fallback.themes,
        fallback.colors,
      ).accent,
    ),
  ).toEqual("#13c16f");
});

test("reverses the sidebar from wherever the width is", () => {
  expect(sidebarWidthAt(SIDEBAR_WIDTH, 0, 0)).toEqual(SIDEBAR_WIDTH);
  expect(sidebarWidthAt(SIDEBAR_WIDTH, 0, SIDEBAR_MOTION_MS)).toEqual(0);
  const mid = sidebarWidthAt(SIDEBAR_WIDTH, 0, SIDEBAR_MOTION_MS / 2);
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(SIDEBAR_WIDTH);
  expect(sidebarWidthAt(mid, SIDEBAR_WIDTH, 0)).toEqual(mid);
  expect(sidebarWidthAt(mid, SIDEBAR_WIDTH, SIDEBAR_MOTION_MS)).toEqual(
    SIDEBAR_WIDTH,
  );
  const started = 1_000;
  animateSidebar(false, started);
  const painted = sidebarFrame(started + SIDEBAR_MOTION_MS / 2);
  expect(painted).toEqual(mid);
  animateSidebar(true, started + SIDEBAR_MOTION_MS / 2);
  expect(sidebarFrame(started + SIDEBAR_MOTION_MS / 2)).toEqual(painted);
  expect(
    sidebarFrame(started + SIDEBAR_MOTION_MS / 2 + SIDEBAR_MOTION_MS),
  ).toEqual(SIDEBAR_WIDTH);
});

test("stands the notes' arrows against the pane's edge, on the toggle's line", () => {
  // Two arrows and their gap keep to the right edge of the pane; a hidden pane
  // leaves nothing to hold them, so they fall back beside the toggle instead of
  // landing on top of it.
  const toggleLeft = 8;
  const trail = 24 + 2 + 24;
  expect(noteBackLeft(0, toggleLeft)).toEqual(toggleLeft + 24 + 6);
  expect(noteBackLeft(SIDEBAR_WIDTH, toggleLeft)).toEqual(
    SIDEBAR_WIDTH - trail,
  );
});

test("lifts a recorded bar with the voice", () => {
  expect(voiceBarHeight(0)).toEqual(3);
  expect(voiceBarHeight(20)).toBeGreaterThanOrEqual(9);
  expect(voiceBarHeight(45)).toBeGreaterThanOrEqual(14);
  expect(voiceBarHeight(100)).toEqual(20);
  expect(voiceBarHeight(30)).toBeGreaterThan(voiceBarHeight(20));
  expect(voiceBarHeight(120)).toEqual(20);
});

test("opens the sidebar 1.5 times faster than it hides", () => {
  expect(SIDEBAR_HIDE_MS / SIDEBAR_OPEN_MS).toEqual(1.5);
  expect(SIDEBAR_HIDE_MS).toBeLessThan(200);
});

test("drags the bar's edge to a width of its own", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
  });
  const edge = () => app.layout("label:Ширина боковой панели")!;
  const before = edge();
  // Sixty points to the right widen the bar by sixty: the edge the hand drags
  // is the number the page's inset and the bar's own width are.
  await app.drag("label:Ширина боковой панели", { x: 60 });
  await app.waitUntil(
    () => app.storage()["mundus.atlas.sidebar-width.v1"] === "300",
  );
  expect(edge().x - before.x).toEqual(60);
  // It stops at the narrowest the rows and the page's own names still fit in.
  await app.drag("label:Ширина боковой панели", { x: -400 });
  await app.waitUntil(
    () => app.storage()["mundus.atlas.sidebar-width.v1"] === "200",
  );
  expect(edge().x).toEqual(200 - 6);
});

test("toggles the sidebar from the keyboard without the engine", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1200,
    height: 800,
  });
  // The row and the page's tab both carry the name, so hiding the pane takes
  // one away and the tab stays.
  expect(app.texts().filter((text) => text === "Сегодня").length).toEqual(2);
  // Shifted: plain mod+b is the note editor's bold, so the sidebar takes the
  // shifted key everywhere.
  await app.keyboard.press("mod+shift+b");
  expect(app.texts().filter((text) => text === "Сегодня").length).toEqual(1);
  await app.keyboard.press("mod+shift+b");
  expect(app.texts().filter((text) => text === "Сегодня").length).toEqual(2);
});

test("keeps appearance controls usable in a narrow window", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 760,
    height: 700,
  });
  await app.press("Настройки");
  await app.press("Выбрать размер текста");
  // The reading-size rows show their own "14 px" values: the option list is
  // the only place a press there means the interface size.
  await app.press("Варианты выбора >> 14 px");
  await app.waitUntil(() => app.texts().includes("14 px"));
});

// `mod+t` is the keyboard's way to a new note, from any page.
test("mod+t opens the notes page", async () => {
  const app = await open("./App.tsx");
  await app.keyboard.press("mod+t");
  expect(app.texts()).toContain("Заметки");
  expect(app.texts()).toContain("Новая заметка");
});
