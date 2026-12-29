import { expect, open, test } from "nsh/test";
import { fallback } from "./state";

const CONFLICT = "Запись изменили в другом месте";

async function editing(text: string) {
  const app = await open("./journal-conflict-fixture.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
  });
  await app.rightClick("старый текст");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", text);
  return app;
}

test("journal conflict: a list read under the editor does not let it overwrite", async () => {
  const app = await editing(" и правка");
  await app.press("Чужая правка");
  for (let attempt = 0; attempt < 2; attempt++) {
    await app.press("Сохранить");
    await app.press("Ответ хранилища");
    expect(app.texts()).toContain(CONFLICT);
    expect(app.value("Текст записи")).toEqual("старый текст и правка");
  }
  await app.press("Отмена");
  expect(app.texts()).toContain("чужой текст");
});

test("journal conflict: one edit and the next one are stored", async () => {
  const app = await editing(" раз");
  await app.press("Сохранить");
  await app.press("Ответ хранилища");
  expect(app.texts()).toContain("старый текст раз");
  await app.rightClick("старый текст раз");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", " два");
  await app.press("Сохранить");
  await app.press("Ответ хранилища");
  expect(app.texts()).toContain("старый текст раз два");
  expect(app.texts()).not.toContain(CONFLICT);
});

// The answer finds newer text in the field: the editor stays, and what it holds
// is now an edit of the entry that was just stored.
test("journal conflict: typing on during a save is not a conflict", async () => {
  const app = await editing(" раз");
  await app.press("Сохранить");
  await app.type("Текст записи", " два");
  await app.press("Ответ хранилища");
  expect(app.value("Текст записи")).toEqual("старый текст раз два");
  await app.press("Сохранить");
  await app.press("Ответ хранилища");
  expect(app.texts()).toContain("старый текст раз два");
  expect(app.texts()).not.toContain(CONFLICT);
});

// The window's own path: what the bridge is sent, and what its answers do.
const bridge = "id:atlas-bridge";

async function openWindow() {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 1100,
    height: 800,
    host: { params: { atlas: { ...fallback, todos: [] } } },
  });
  // One reading of the list: it always comes with the storage's own answer.
  const list = async (text: string, version: string, more = {}) => {
    const createdAt = "2026-01-01T12:00:00.000Z";
    const entry = { id: "a", text, createdAt, version, ...more };
    await app.nativeEvent(bridge, "storage", {
      scope: "journal",
      message: null,
    });
    await app.nativeEvent(bridge, "journal", [entry]);
  };
  const sent = (name: string) =>
    JSON.stringify(
      app
        .nativeCommands(bridge)
        ?.filter((command) => command.name === name)
        .map((command) => command.args),
    );
  const refuse = (version: string) =>
    app.nativeEvent(bridge, "journalConflict", {
      id: "a",
      version,
      message: CONFLICT,
    });
  return { app, list, sent, refuse };
}

test("journal conflict: the window sends the version the editor opened", async () => {
  const { app, list, sent, refuse } = await openWindow();
  await list("старый текст", "v1");
  await app.press("Дневник");
  await app.rightClick("старый текст");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", "!");
  await list("чужой текст", "v2");
  await app.press("Сохранить");
  const first = { id: "a", text: "старый текст!", version: "v1" };
  expect(sent("journal.update")).toEqual(JSON.stringify([first]));
  await refuse("v1");
  expect(app.texts()).toContain(CONFLICT);
  expect(app.value("Текст записи")).toEqual("старый текст!");
  await app.press("Отмена");
  await app.rightClick("чужой текст");
  await app.chooseMenuItem("Изменить");
  await app.type("Текст записи", "?");
  await app.press("Сохранить");
  const second = { id: "a", text: "чужой текст?", version: "v2" };
  expect(sent("journal.update")).toEqual(JSON.stringify([first, second]));
  // More was typed before the answer: the next save names the stored version.
  await app.type("Текст записи", "!");
  await app.nativeEvent(bridge, "journalUpdated", {
    id: "a",
    text: "чужой текст?",
    version: "v3",
  });
  await list("чужой текст?", "v3");
  await app.press("Сохранить");
  const third = { id: "a", text: "чужой текст?!", version: "v3" };
  expect(sent("journal.update")).toEqual(
    JSON.stringify([first, second, third]),
  );
});

test("journal conflict: the message stays while the refused edit is open", async () => {
  const { app, list, refuse } = await openWindow();
  await list("старый текст", "v1");
  await app.press("Дневник");
  const edit = async (text: string) => {
    await app.rightClick(text);
    await app.chooseMenuItem("Изменить");
    await app.type("Текст записи", "!");
    await app.press("Сохранить");
  };
  await edit("старый текст");
  await refuse("v1");
  await list("чужой текст", "v2");
  await list("чужой текст", "v2");
  expect(app.texts()).toContain(CONFLICT);
  // A storage failure is shown as ever, and its end brings the refusal back.
  await app.nativeEvent(bridge, "storage", {
    scope: "journal",
    message: "Engine временно недоступен",
  });
  expect(app.texts()).toContain("Engine временно недоступен");
  await list("чужой текст", "v2");
  expect(app.texts()).toContain(CONFLICT);
  await app.press("Отмена");
  expect(app.texts()).not.toContain(CONFLICT);
  await edit("чужой текст");
  expect(app.texts()).not.toContain(CONFLICT);
  // The late answer to the edit that was cancelled is not about this one.
  await refuse("v1");
  expect(app.texts()).not.toContain(CONFLICT);
  await refuse("v2");
  expect(app.texts()).toContain(CONFLICT);
  await app.nativeEvent(bridge, "journalUpdated", {
    id: "a",
    text: "чужой текст!",
    version: "v3",
  });
  await list("чужой текст!", "v3");
  expect(app.texts()).not.toContain(CONFLICT);
});

test("journal conflict: delete names the version its menu was opened on", async () => {
  const { app, list, sent } = await openWindow();
  await list("старый текст", "v1");
  await app.press("Дневник");
  await app.rightClick("старый текст");
  await list("чужой текст", "v2");
  await app.chooseMenuItem("Удалить");
  const first = { id: "a", version: "v1" };
  expect(sent("journal.delete")).toEqual(JSON.stringify([first]));
  // The bridge refuses it and sends the list: the entry is back.
  await list("чужой текст", "v2");
  expect(app.texts()).toContain("чужой текст");
  // A take that was not saved goes without a version.
  await list("", "", {
    version: undefined,
    unsaved: true,
    voice: { durationMs: 4200, peaks: [10, 60, 30], data: "" },
  });
  await app.rightClick("0:04");
  await app.chooseMenuItem("Удалить");
  expect(sent("journal.delete")).toEqual(JSON.stringify([first, { id: "a" }]));
});
