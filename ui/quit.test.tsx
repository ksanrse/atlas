import { expect, open, test } from "nsh/test";
import { bodyOf, rowsOf } from "./note-row";
import { fallback } from "./state";
import type { Note } from "./state";
import { commands, emit } from "./test-core";

const page = { platform: "macos" as const, width: 1200, height: 800 };

const note: Note = {
  id: "seed:long",
  title: "Долгая заметка",
  doc: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Тело." }] },
    ],
  },
  text: "Тело.",
  createdAt: "2026-11-10T09:00:00.000Z",
  updatedAt: "2026-11-10T09:00:00.000Z",
};

/// Opens the notes page, loads one note through the core, and types into it
/// so the screen has unsaved text of its own.
async function openUnsaved(withCore: boolean) {
  const app = await open(
    "./tabs-fixture.tsx",
    withCore
      ? {
          ...page,
          host: { params: { atlas: fallback }, handlers: { command: null } },
        }
      : page,
  );
  await app.press("label:Заметки");
  if (withCore) {
    await emit(app, "notes", rowsOf([note]));
    await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
    await app.press("id:page >> label:Долгая заметка");
    await app.wait(50);
    const ask = commands(app).find((command) => command.name === "notes.read");
    expect(ask).toBeTruthy();
    const read = ask!.args as { id: string; request: number };
    await emit(app, "noteBody", {
      id: read.id,
      request: read.request,
      note: bodyOf(note),
    });
  } else {
    await app.waitFor("id:page >> label:Долгая заметка", { timeout: 5000 });
    await app.press("id:page >> label:Долгая заметка");
  }
  await app.waitFor("label:Текст заметки");
  await app.type("label:Текст заметки", "x");
  return app;
}

// Nothing unsaved: the app leaves at once, without waiting for the core.
test("quits at once when nothing is unsaved", async () => {
  const app = await open("./test-app.tsx", {
    ...page,
    host: { params: { atlas: fallback }, handlers: { command: null } },
  });
  await app.quitRequest();
  expect(
    commands(app).filter((command) => command.name === "leave.ask"),
  ).toEqual([]);
  expect(app.quit()).toBe(true);
});

// Unsaved text asks the core first; the app goes when the core says it may.
test("asks the core on quit with unsaved text and leaves when it answers", async () => {
  const app = await openUnsaved(true);
  await app.quitRequest();
  expect(commands(app)).toContainEqual({
    name: "leave.ask",
    args: { way: "app" },
  });
  expect(app.quit()).toBe(false);
  await emit(app, "leaveAsk", {
    way: "app",
    title: "Заметка не сохранена",
    detail:
      "Последние правки не попали в хранилище. Если выйти сейчас, они пропадут.",
    stay: "Остаться",
    leave: "Выйти без сохранения",
  });
  await app.press("Выйти без сохранения");
  expect(commands(app)).toContainEqual({
    name: "leave.answer",
    args: { leave: true },
  });
  await emit(app, "leaveReady", { way: "app" });
  expect(app.quit()).toBe(true);
  expect(
    commands(app).filter((command) => command.name === "leave.ask"),
  ).toHaveLength(1);
});

// A core that never started cannot answer leave.ask: the screen asks itself.
test("quits after the screen asks when the core never started", async () => {
  const app = await openUnsaved(false);
  await app.quitRequest();
  expect(app.shows("text:Заметка не сохранена")).toBe(true);
  expect(
    commands(app).filter((command) => command.name === "leave.ask"),
  ).toEqual([]);
  await app.press("Выйти без сохранения");
  expect(app.quit()).toBe(true);
});
