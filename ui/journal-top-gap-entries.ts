// The entries the journal top-gap test needs: more days than a short window
// holds, so the feed scrolls and its very top can be looked at. The test and the
// fixture share them, so the test knows which date should sit at the top.
import type { JournalEntry } from "./state";

const DAY = 24 * 60 * 60 * 1000;

function entry(day: number, hour: number, text: string): JournalEntry {
  const at = new Date(Date.now() - day * DAY);
  at.setHours(hour, 0, 0, 0);
  return { id: `e${day}-${hour}`, text, createdAt: at.toISOString() };
}

export const topGapEntries: JournalEntry[] = [];
for (let day = 5; day >= 0; day -= 1) {
  for (let hour = 9; hour <= 12; hour += 1) {
    topGapEntries.push(entry(day, hour, `Мысль дня ${day}, час ${hour}`));
  }
}
