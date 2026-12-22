// The corner update notice: appears when a check finds a release, shows
// download progress, and the restart action.
//
//   nsh test ui/update-notice.test.tsx

import { expect, open, test } from "nsh/test";
import { UPDATE_CHANNEL_KEY } from "./update-model";

test("a start shows the capsule, and its action downloads and restarts", async () => {
  const app = await open("./update-notice.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
  await app.press("label:Скачать");
  await app.waitFor("text:Actions: check:stable,download", { timeout: 5000 });
  await app.waitFor("text:Версия 0.0.5 готова", { timeout: 5000 });
  await app.press("label:Перезапустить");
  await app.waitFor("text:Actions: check:stable,download,install,quit:true", {
    timeout: 5000,
  });
});

test("the close button dismisses the capsule without downloading", async () => {
  const app = await open("./update-notice.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
  await app.press("label:Скрыть уведомление");
  await app.waitUntil(() => !app.shows("id:update-notice"));
  const shown = app.texts().join("\n");
  expect(shown).toContain("Actions: check:stable");
  expect(shown).not.toContain("download");
});

test("a start with nothing newer shows no capsule", async () => {
  const app = await open("./update-notice.host.tsx", {
    width: 900,
    height: 700,
    host: { params: { update: false } },
  });
  await app.waitFor("text:Actions: check:stable", { timeout: 5000 });
  const shown = app.texts().join("\n");
  expect(shown).not.toContain("Доступна версия");
  expect(app.shows("id:update-notice")).toBe(false);
});

test("the start asks the channel the settings keep", async () => {
  const app = await open("./update-notice.host.tsx", {
    width: 900,
    height: 700,
    storage: { [UPDATE_CHANNEL_KEY]: "beta" },
  });
  await app.waitFor("text:Actions: check:beta", { timeout: 5000 });
});

test("a version this run cannot install opens its page", async () => {
  const app = await open("./update-notice.host.tsx", {
    width: 900,
    height: 700,
    host: { params: { canInstall: false } },
  });
  await app.waitFor("text:Доступна версия 0.0.5", { timeout: 5000 });
  await app.press("label:Открыть страницу");
  await app.waitFor(
    "text:Actions: check:stable,open:https://example.invalid/atlas-0.0.5",
    { timeout: 5000 },
  );
});
