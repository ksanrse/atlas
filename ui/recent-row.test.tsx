import { expect, open, test } from "nsh/test";
import { LONG_TITLE } from "./recent-row-fixture";

// A name the bar cannot hold ends in an ellipsis: its box stops inside the row
// instead of running under the bar's clip, where the word was cut in half.
test("a name too long for the bar ends inside the row", async () => {
  const app = await open("./recent-row-fixture.tsx", {
    width: 400,
    height: 200,
  });
  const row = app.layout(`label:${LONG_TITLE}`)!;
  const name = app.layout(`text:${LONG_TITLE}`)!;
  expect(row.width).toEqual(200);
  // The row's paddings, the icon and the gap between them: 10 + 16 + 10 + 10.
  expect(name.width).toEqual(200 - 10 - 16 - 10 - 10);
});
