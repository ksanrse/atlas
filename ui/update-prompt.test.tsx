import { expect, open, test } from "nsh/test";
import { UPDATE_CHANNEL_KEY } from "./update-model";

test("a start offers the newer version and installs it on the person's word", async () => {
  const app = await open("./update-prompt.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
  expect(app.texts().join("\n")).toContain("Голосовые заметки и общий поиск.");
  await app.press("Обновить сейчас");
  await app.waitFor("text:Actions: check:stable,download,install,quit:true", {
    timeout: 5000,
  });
});

test("«Пропустить» stands the version ready and leaves the run alone", async () => {
  const app = await open("./update-prompt.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
  await app.press("Пропустить");
  // Downloaded and staged for the next start, never installed behind the
  // person: a plain quit carries it into place.
  await app.waitFor("text:Actions: check:stable,download,install", {
    timeout: 5000,
  });
  expect(app.texts().join("\n")).toContain("Окно: нет");
});

test("a start with nothing newer asks nothing", async () => {
  const app = await open("./update-prompt.host.tsx", {
    width: 900,
    height: 700,
    host: { params: { update: false } },
  });
  await app.waitFor("text:Actions: check:stable", { timeout: 5000 });
  const shown = app.texts().join("\n");
  expect(shown).not.toContain("Доступна версия");
  expect(shown).toContain("Окно: нет");
});

test("the start asks the channel the settings keep", async () => {
  const app = await open("./update-prompt.host.tsx", {
    width: 900,
    height: 700,
    storage: { [UPDATE_CHANNEL_KEY]: "beta" },
  });
  await app.waitFor("text:Actions: check:beta", { timeout: 5000 });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
});

test("release notes taller than the window keep both answers on the screen", async () => {
  const window = { width: 720, height: 460 };
  const app = await open("./update-prompt.host.tsx", {
    ...window,
    host: { params: { longNotes: true } },
  });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
  // The notes are a real release's: they scroll inside the dialog instead of
  // pushing it past the window, where «Пропустить» waits off the bottom edge.
  for (const label of ["Обновить сейчас", "Пропустить"]) {
    const spot = app.layout(`text:${label}`);
    expect(spot).not.toBeNull();
    expect(spot!.clipped).toBe(false);
    expect(spot!.y).toBeGreaterThanOrEqual(0);
    expect(spot!.y + spot!.height).toBeLessThanOrEqual(window.height);
  }
  await app.press("Обновить сейчас");
  await app.waitFor("text:Actions: check:stable,download,install,quit:true", {
    timeout: 5000,
  });
});
