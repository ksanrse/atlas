import { expect, open, test } from "nsh/test";
import { mentionsFromLinks, mentionsToLinks } from "./note-mention";
import { siteAddress } from "./note-site";

const TEXT = "label:Текст заметки";

async function onFreshLine() {
  (globalThis as { atlasSaves?: unknown[] }).atlasSaves = [];
  const app = await open("./notes-fixture.tsx", { width: 1180, height: 820 });
  await app.press("label:Заметка 2");
  await app.press(TEXT);
  await app.keyboard.press("mod+ArrowDown");
  await app.keyboard.press("enter");
  return app;
}

async function selectBack(app: any, letters: number) {
  for (let i = 0; i < letters; i += 1)
    await app.keyboard.press("shift+ArrowLeft");
}

test("a pasted address is a link named by its page", async () => {
  const app = await onFreshLine();
  await app.paste(TEXT, { text: "https://example.com/a" });
  await app.waitFor("label:Ссылка «Example Domain»");
  await app.type(TEXT, " дальше");
  expect(app.texts().join("")).toContain("дальше");
});

test("an address pasted over words links them, and undo gives them back", async () => {
  const app = await onFreshLine();
  await app.type(TEXT, "мой сайт");
  await app.wait(700);
  await selectBack(app, 4);
  await app.paste(TEXT, { text: "https://example.com/b" });
  await app.waitFor("label:Ссылка «сайт»");
  await app.wait(200);
  expect(app.layout("label:Ссылка «сайт»")).toBeTruthy();
  await app.keyboard.press("mod+z");
  await app.wait(200);
  expect(app.layout("label:Ссылка «сайт»")).toBeFalsy();
  expect(app.texts().join("")).toContain("мой сайт");
});

test("the search key over words asks for their address", async () => {
  const app = await onFreshLine();
  await app.type(TEXT, "мой сайт");
  await app.keyboard.press("mod+k");
  await app.wait(100);
  expect(app.layout("id:note-link-field")).toBeFalsy();
  await selectBack(app, 4);
  await app.keyboard.press("mod+k");
  await app.type("label:Адрес ссылки", "не адрес");
  await app.keyboard.press("enter");
  expect(app.texts()).toContain("Это не похоже на адрес сайта");
  // Escape gives the words back still selected.
  await app.keyboard.press("escape");
  await app.waitFor("id:note-page-space");
  await app.keyboard.press("mod+k");
  await app.type("label:Адрес ссылки", "example.com");
  await app.keyboard.press("enter");
  await app.waitFor("label:Ссылка «сайт»");
  expect(app.layout("id:note-link-field")).toBeFalsy();
});

test("a typed address becomes a link and typing goes on after it", async () => {
  const app = await onFreshLine();
  await app.type(TEXT, "https://example.com ");
  await app.wait(300);
  await app.type(TEXT, "хвост");
  // The link is one character of its line, and the tail stands after it.
  expect(app.texts()).toContain("\uFFFC хвост");
  expect(app.layout("label:Ссылка «Example Domain»")).toBeTruthy();
});

test("the link field closes when the caret goes elsewhere", async () => {
  const app = await onFreshLine();
  await app.type(TEXT, "мой сайт");
  await selectBack(app, 4);
  await app.keyboard.press("mod+k");
  await app.press("label:Текст ссылки");
  await app.wait(150);
  expect(app.layout("id:note-link-field")).toBeTruthy();
  await app.press("label:Название заметки");
  await app.wait(150);
  expect(app.layout("id:note-link-field")).toBeFalsy();
});

const words = (text: string, href: string, ...more: string[]) => ({
  type: "text",
  text,
  marks: [...more.map((type) => ({ type })), { type: "link", attrs: { href } }],
});
const line = (...content: unknown[]) => ({
  type: "doc",
  content: [{ type: "paragraph", content }],
});

test("a site link is stored as an ordinary link", () => {
  const stored = line(words("сайт", "https://example.com", "bold"));
  const shown = mentionsFromLinks(stored) as any;
  expect(shown.content[0].content[0].type).toBe("siteLink");
  expect(mentionsToLinks(shown)).toEqual(stored);
});

test("a site link of mixed looks stays one link", () => {
  const stored = line(
    words("мой ", "https://example.com"),
    words("сайт", "https://example.com", "bold"),
  );
  expect(mentionsFromLinks(stored)).toEqual(stored);
});

test("a site address is told from words", () => {
  expect(siteAddress("example.com/a?b")).toBe("https://example.com/a?b");
  expect(siteAddress("http://localhost:3000")).toBe("http://localhost:3000");
  expect(siteAddress("просто слова")).toBe(null);
  expect(siteAddress("слово")).toBe(null);
  expect(siteAddress("javascript:alert(1)")).toBe(null);
});
