import { expect, open, test } from "nsh/test";

const desktop = { width: 1200, height: 800, platform: "macos" as const };

// The key is bound once for the app, so over the settings it reached the main
// window and closed that one.
test("the close key over the settings closes the settings only", async () => {
  const app = await open("./test-app.tsx", desktop);
  await app.press("label:Настройки");
  await app.waitUntil(() => app.windowIds().includes("settings"));
  const main = app.windowIds().filter((id) => id !== "settings");
  await app.keyboard.press("mod+w");
  await app.wait(100);
  expect(app.windowIds()).toEqual(main);
});
