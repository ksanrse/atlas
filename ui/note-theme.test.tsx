import { expect, open, test } from "nsh/test";
import { tokenColors } from "./highlight";
import { fallback } from "./state";

/// The theme changes while a note is open: the page follows at once, not when
/// the note is opened again.

const page = { width: 1180, height: 820, platform: "macos" } as const;

for (const title of ["Текст", "Код"])
  test(`an open note follows the theme: ${title}`, async () => {
    const app = await open("./note-theme-fixture.tsx", page);
    await app.press(`label:${title}`);
    await app.wait(200);
    // A date is written in the theme's muted ink.
    const ink = () => app.spanStyle("text:9 ноя 2026").color;
    expect(ink()).toBe(`${fallback.colors.muted.toLowerCase()}ff`);
    await app.press("label:Сменить тему");
    await app.wait(200);
    expect(ink()).toBe("#707070ff");
  });

test("an open note's code is recoloured for the theme", async () => {
  const app = await open("./note-theme-fixture.tsx", page);
  await app.press("label:Код");
  await app.wait(200);
  const shown = (dark: boolean) => `Код: text-[${tokenColors(dark).keyword}]`;
  expect(app.texts()).toContain(shown(true));
  await app.press("label:Сменить тему");
  await app.wait(200);
  expect(app.texts()).toContain(shown(false));
  await app.press("label:Сменить тему");
  await app.wait(200);
  expect(app.texts()).toContain(shown(true));
});
