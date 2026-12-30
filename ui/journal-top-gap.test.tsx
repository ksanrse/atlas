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

// The page takes its size over a few layouts. The feed scrolled to its end on
// the first one only, and the newest entry stayed under the composer.
test("the journal opens with the newest entry in view, also once resized", async () => {
  const app = await open("./journal-top-gap-fixture.tsx", {
    width: 900,
    height: 700,
  });
  await app.waitFor("id:journal-feed");
  await app.wait(100);
  const below = () => {
    const feed = app.layout("id:journal-feed")!;
    const newest = app.layout("text:Мысль дня 0, час 12")!;
    return newest.y + newest.height - (feed.y + feed.height);
  };
  expect(below()).toBeLessThanOrEqual(0);
  await app.setViewport(900, 460);
  await app.wait(100);
  expect(below()).toBeLessThanOrEqual(0);
  // A reader who has moved up is left where they are.
  await app.scroll("id:journal-feed", -600);
  await app.setViewport(900, 420);
  await app.wait(100);
  expect(below()).toBeGreaterThan(0);
});
