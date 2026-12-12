import { expect, open, test } from "nsh/test";
import { issueTitle } from "./report-issue";

/// The report rows and the dialog, with the ingest's answers on rails: what is
/// sent, what the filed ticket reads as, and what a refusal says.
test("a bug report goes out with the window the person chose and shows the ticket", async () => {
  const app = await open("./report-issue.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.press("Сообщить об ошибке");
  await app.waitFor("label:Описание");
  // One field: the ticket's title is the first line of what the person wrote.
  await app.type("label:Описание", "окно не открывается");
  // The log window starts at an hour and is the person's to widen.
  await app.press("Журнал за период");
  await app.press("3 часа");
  await app.press("Отправить");
  await app.waitFor("text:Готово: тикет ATL-42.", { timeout: 5000 });

  const shown = app.texts().join("\n");
  expect(shown).toContain("https://linear.app/mundus/issue/ATL-42");
  expect(shown).toContain(
    "submit:bug:3h:окно не открывается:окно не открывается",
  );
  expect(shown).toContain("log:/tmp/atlas/logs/app.log");

  await app.press("Открыть тикет");
  await app.waitUntil(
    () => app.texts().join("\n").includes("open:https://linear.app/mundus/"),
    { timeout: 5000 },
  );
});

test("a refusal is shown in the server's words and the report can be sent again", async () => {
  const app = await open("./report-issue.host.tsx", {
    width: 900,
    height: 700,
  });
  await app.press("Режим: сбой");
  await app.press("Сообщить об ошибке");
  await app.waitFor("label:Описание");
  await app.type("label:Описание", "горячая клавиша для заметки");
  await app.press("Отправить");
  await app.waitFor(
    "text:сервер ответил 429: слишком много отчётов, попробуйте через час",
    { timeout: 5000 },
  );
  // The words are still there: a retry sends the same report again.
  const submissions = () =>
    app
      .texts()
      .join("\n")
      .match(/submit:bug:1h/g)?.length ?? 0;
  expect(submissions()).toBe(1);
  await app.press("Повторить");
  await app.waitUntil(() => submissions() === 2, { timeout: 5000 });
});

test("the crash reports are offered on by default, beside the manual ones", async () => {
  const app = await open("./report-issue.host.tsx", {
    width: 900,
    height: 700,
  });
  const shown = app.texts().join("\n");
  expect(shown).toContain("Автоматически отправлять отчёты о сбоях");
  // The switch draws what the host keeps, and the host keeps on until the person
  // turns it off (`src/nsh_bridge/report_crash.rs`).
  expect(shown).toContain("Сбои: вкл");
});

test("the settings page offers the one report and opens the dialog", async () => {
  const app = await open("./App.tsx", { width: 1200, height: 900 });
  await app.press("Настройки");
  await app.press("label:Обратная связь");
  const shown = app.texts().join("\n");
  expect(shown).not.toContain("Linear");
  expect(shown).toContain("Обратная связь");
  expect(shown).toContain("Сообщить об ошибке");
  expect(shown).not.toContain("Чего не хватает в Atlas.");
  expect(shown).toContain("Автоматически отправлять отчёты о сбоях");
  await app.press("text:Сообщить об ошибке");
  await app.waitFor("label:Описание", { timeout: 5000 });
  const input = app.layout("label:Описание")!;
  expect(Math.round(input.x + input.width / 2)).toEqual(600);
  expect(app.layout("Закрыть")!.x).toEqual(input.x);
  expect(app.layout("text:Журнал за период")!.x).toEqual(input.x);
  // The card's close step leads the header on the same edge as the fields: its
  // box starts 6 short of the grid so the glyph itself sits on it.
  const close = app.layout("label:Закрыть карточку")!;
  expect(close.x).toEqual(input.x - 6);
  const send = app.layout("label:Отправить")!;
  expect(Math.round(send.x + send.width)).toEqual(
    Math.round(input.x + input.width),
  );
  expect(app.texts().join("\n")).toContain("Журнал за период");
});

// The bar's bug icon is the second way into the same dialog: the settings row is
// for a person already there, the icon for one who is working.
test("the bar's bug icon opens the same dialog", async () => {
  const app = await open("./App.tsx", {
    width: 1200,
    height: 900,
    // The foot of the bar holds the tracker's door: the layout with tabs along
    // the top has no bar, only the strip.
    storage: { "mundus.atlas.layout.v1": "side" },
  });
  await app.press("label:Сообщить об ошибке");
  await app.waitFor("label:Описание", { timeout: 5000 });
  expect(app.texts().join("\n")).toContain("Сообщить об ошибке");
});

// One field, two facts for the tracker: the title comes from the first line the
// person wrote, and a long line is cut where a ticket list stops reading.
test("the ticket's title is the first line of the report", () => {
  expect(issueTitle("  окно не открывается  \nпосле обновления")).toBe(
    "окно не открывается",
  );
  const long = "я".repeat(200);
  expect(issueTitle(long).length).toBe(80);
  expect(issueTitle(long).endsWith("…")).toBe(true);
  expect(issueTitle("\n\n")).toBe("");
});
