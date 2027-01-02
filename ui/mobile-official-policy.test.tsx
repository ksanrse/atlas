import { Storage } from "nsh";
import { expect, open, test } from "nsh/test";
import {
  isOfficialMobileBuild,
  OFFICIAL_APP_ID,
  setMobileAppIdForTest,
} from "./mobile-build";
import {
  ensureSyncStarted,
  initMobileEngine,
  type AtlasMobileApi,
} from "./mobile-sync";
import {
  availableTypes,
  effectiveEnabledTypes,
  enabledTypes,
  initMobileTypes,
  isTypeEnabled,
  sanitizeEnabledTypes,
  toggleMobileType,
  TYPES_KEY,
  visibleTabs,
} from "./mobile-types";

test("isOfficialMobileBuild keys on official app id for both nightly and prod", () => {
  expect(OFFICIAL_APP_ID).toBe("com.mundus.atlas");
  expect(isOfficialMobileBuild("com.mundus.atlas")).toBe(true);
  expect(isOfficialMobileBuild("com.mundus.atlas.dev")).toBe(false);
  expect(isOfficialMobileBuild(null)).toBe(false);
  expect(isOfficialMobileBuild(undefined)).toBe(false);
});

test("official builds strip devOnly tasks from Storage, tabs, and toggles while preserving defaults", async () => {
  try {
    setMobileAppIdForTest("com.mundus.atlas");

    expect(sanitizeEnabledTypes(["journal", "notes", "tasks"], true)).toEqual([
      "journal",
      "notes",
    ]);
    expect(sanitizeEnabledTypes(["tasks"], true)).toEqual(["journal", "notes"]);
    expect(sanitizeEnabledTypes(["journal", "tasks"], true)).toEqual([
      "journal",
    ]);
    expect(sanitizeEnabledTypes(["journal", "notes", "tasks"], false)).toEqual([
      "journal",
      "notes",
      "tasks",
    ]);

    // Stale preference with all three types saved by an older/dev build.
    await Storage.setItem(
      TYPES_KEY,
      JSON.stringify(["journal", "notes", "tasks"]),
    );
    await initMobileTypes();
    expect(availableTypes().map((t) => t.id)).toEqual(["journal", "notes"]);
    expect(effectiveEnabledTypes()).toEqual(["journal", "notes"]);
    expect(visibleTabs().map((t) => t.id)).toEqual([
      "journal",
      "notes",
      "settings",
    ]);
    expect(isTypeEnabled("tasks")).toBe(false);

    // Toggling tasks in official build is a no-op.
    toggleMobileType("tasks");
    expect(isTypeEnabled("tasks")).toBe(false);
    expect(effectiveEnabledTypes()).toEqual(["journal", "notes"]);

    // Default sections can be toggled individually, and the last one stays locked.
    toggleMobileType("notes");
    expect(effectiveEnabledTypes()).toEqual(["journal"]);
    toggleMobileType("journal");
    expect(effectiveEnabledTypes()).toEqual(["journal"]);

    // Stale preference containing only tasks falls back to default journal + notes.
    await Storage.setItem(TYPES_KEY, JSON.stringify(["tasks"]));
    await initMobileTypes();
    expect(effectiveEnabledTypes()).toEqual(["journal", "notes"]);
    expect(visibleTabs().map((t) => t.id)).toEqual([
      "journal",
      "notes",
      "settings",
    ]);

    // Even if enabledTypes holds only tasks directly, read-time guards keep tasks hidden.
    enabledTypes.set(["tasks"]);
    expect(isTypeEnabled("tasks")).toBe(false);
    expect(isTypeEnabled("journal")).toBe(true);
    expect(isTypeEnabled("notes")).toBe(true);
    expect(visibleTabs().map((t) => t.id)).toEqual([
      "journal",
      "notes",
      "settings",
    ]);

    // Local dev build keeps devOnly tasks toggleable (and locked only if sole tab).
    setMobileAppIdForTest("com.mundus.atlas.dev");
    expect(availableTypes().map((t) => t.id)).toEqual([
      "journal",
      "notes",
      "tasks",
    ]);
    expect(isTypeEnabled("tasks")).toBe(true);
    toggleMobileType("tasks");
    expect(isTypeEnabled("tasks")).toBe(true);

    enabledTypes.set(["journal", "notes", "tasks"]);
    toggleMobileType("tasks");
    expect(isTypeEnabled("tasks")).toBe(false);
    toggleMobileType("tasks");
    expect(isTypeEnabled("tasks")).toBe(true);
  } finally {
    setMobileAppIdForTest(undefined);
    enabledTypes.set(["journal", "notes"]);
  }
});

test("ensureSyncStarted and initMobileEngine start sync automatically without calling sync.stop", async () => {
  let startCalls = 0;
  expect(
    await ensureSyncStarted(
      async () => ({ running: true }),
      async () => {
        startCalls += 1;
        return true;
      },
    ),
  ).toBe(true);
  expect(startCalls).toBe(0);

  expect(
    await ensureSyncStarted(
      async () => ({ running: false }),
      async () => {
        startCalls += 1;
        return true;
      },
    ),
  ).toBe(true);
  expect(startCalls).toBe(1);

  expect(
    await ensureSyncStarted(
      async () => null,
      async () => {
        startCalls += 1;
        return true;
      },
    ),
  ).toBe(true);
  expect(startCalls).toBe(2);

  const ops: string[] = [];
  let running = false;
  const fakeApi: AtlasMobileApi = {
    open: async () => ({
      ok: true,
      data: { deviceId: "dev-1" },
      error: null,
    }),
    call: async (op) => {
      ops.push(op);
      if (op === "sync.start") running = true;
      if (op === "sync.snapshot") {
        return { ok: true, data: { running }, error: null };
      }
      return { ok: true, data: null, error: null };
    },
    nextEvents: async () => [],
    shutdown: () => ({ ok: true, data: null, error: null }),
  };

  const ok = await initMobileEngine(() => {}, {
    native: fakeApi,
    dataDir: "/tmp/atlas-test",
  });
  expect(ok).toBe(true);
  // Wait a tick for the fire-and-forget startup sync check + start to complete.
  await new Promise<void>((resolve) => setTimeout(resolve, 25));
  expect(ops).toContain("sync.snapshot");
  expect(ops).toContain("sync.start");
  expect(ops).not.toContain("sync.stop");
});

test("settings hide tasks and sync toggle in official build while keeping pairing UI", async () => {
  const app = await open("./mobile-official-policy-fixture.tsx", {
    width: 390,
    height: 1100,
  });

  await app.waitFor("text:РАЗДЕЛЫ И ТИПЫ");

  const initial = app.texts();
  expect(initial).toContain("Дневник");
  expect(initial).toContain("Заметки");
  expect(initial).not.toContain("Задачи");
  expect(initial).not.toContain("DEV");
  expect(initial).toContain("Запуск синхронизации…");
  expect(initial).not.toContain("Синхронизация на паузе");
  expect(app.shows("label:Синхронизация Mundus")).toBe(false);
  expect(app.shows("label:Код пейринга Mundus")).toBe(true);
  expect(app.shows("label:Показать код этого устройства")).toBe(true);

  await app.press("label:Синк готов");
  await app.waitFor("text:Подключено 1 устройство");
  const connected = app.texts();
  expect(connected).toContain("Desktop Mac");
  expect(connected).toContain("Work Laptop");
  expect(connected).toContain("Принять");
  expect(connected).toContain("Отклонить");
  expect(app.shows("label:Синхронизация Mundus")).toBe(false);

  await app.press("label:Ошибка синка");
  await app.waitFor("text:Ошибка запуска синхронизации");
  expect(app.texts()).not.toContain("Синхронизация на паузе");
  expect(app.shows("label:Синхронизация Mundus")).toBe(false);

  await app.press("label:Режим dev");
  await app.waitFor("text:Задачи");
  expect(app.texts()).toContain("DEV");
  expect(app.shows("label:Задачи")).toBe(true);
  expect(app.shows("label:Синхронизация Mundus")).toBe(false);

  await app.press("label:Режим official");
  await app.waitFor("text:Дневник");
  expect(app.texts()).not.toContain("Задачи");
  expect(app.texts()).not.toContain("DEV");
});
