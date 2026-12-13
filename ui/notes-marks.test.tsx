import { expect, open, test } from "nsh/test";

test("a note draws bold, italic, struck and underlined text as marked", async () => {
  const app = await open("./notes-marks-fixture.tsx", {
    width: 1180,
    height: 820,
  });
  await app.press("label:Знаки");
  const page = "id:note-page-space >> text:";
  expect(app.spanStyle(page + "жирное").fontWeight).toEqual(700);
  expect(app.spanStyle(page + "курсив").italic).toEqual(true);
  expect(app.spanStyle(page + "зачёркнутое").lineThrough).toEqual(true);
  expect(app.spanStyle(page + "подчёркнутое").underline).toEqual(true);
});
