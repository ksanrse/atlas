import { expect, open, test } from "nsh/test";
import { buildJournalDays, formatJournalDay } from "./journal-model";
import { topGapEntries } from "./journal-top-gap-entries";

const firstDay = formatJournalDay(buildJournalDays(topGapEntries)[0]);

// Scrolled to its very top the feed used to glue the first day's date to the
// card's edge — the digits touched the top while the sides had their gutter.
// The date needs a gap above it too.
test("the first day's date keeps a gap from the top of the journal", async () => {
  const app = await open("./journal-top-gap-fixture.tsx", {
    width: 900,
    height: 460,
  });
  await app.waitFor("id:journal-feed");
  await app.scroll("id:journal-feed", -4000);
  await app.wait(100);
  const feed = app.layout("id:journal-feed")!;
  const date = app.layout(`text:${firstDay}`)!;
  expect(date.y - feed.y).toBeGreaterThanOrEqual(12);
});
