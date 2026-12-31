import { expect, open, test } from "nsh/test";

test("mobile journal scrolls from newest to first entry in strict order and updates recycled cells", async () => {
  const app = await open("./mobile-journal-fixture.tsx", {
    width: 390,
    height: 760,
  });
  await app.waitFor("text:Запись номер 25");

  const bottom = app.texts();
  expect(bottom).toContain("25");
  expect(bottom).toContain("Голосовая запись");
  expect(bottom).toContain("0:36");
  expect(bottom.indexOf("Голосовая запись")).toBeLessThan(
    bottom.indexOf("Запись номер 25"),
  );

  // Scroll step by step from the bottom all the way to the very first entry
  // and verify every rendered slice is strictly ascending and reaches entry 01.
  const seen = new Set<number>();
  const recordSlice = () => {
    const nums: number[] = [];
    for (const line of app.texts()) {
      const m = /^Запись номер (\d+)$/.exec(line);
      if (m) {
        const n = Number(m[1]);
        nums.push(n);
        seen.add(n);
      } else if (line === "Голосовая запись") {
        nums.push(24);
        seen.add(24);
      }
    }
    for (let i = 1; i < nums.length; i += 1) {
      expect(nums[i]!).toBeGreaterThan(nums[i - 1]!);
    }
  };

  recordSlice();
  for (let step = 0; step < 12 && !seen.has(1); step += 1) {
    await app.scroll("id:mobile-journal-list", -320);
    recordSlice();
  }

  expect(seen.size).toBe(25);
  expect(seen.has(1)).toBe(true);
  expect(seen.has(24)).toBe(true);
  expect(seen.has(25)).toBe(true);

  // Replacing the list forces NSH <List> to recycle existing cells with new
  // row values: stale cells would keep showing old entries.
  await app.press("Заменить записи");
  await app.waitFor("text:Обновлённая вторая");
  const updated = app.texts();
  expect(updated).toContain("2");
  expect(updated).toContain("Обновлённая первая");
  expect(updated).toContain("Обновлённая вторая");
  expect(updated).not.toContain("Запись номер 01");
  expect(updated).not.toContain("Запись номер 25");
  expect(updated.indexOf("Обновлённая первая")).toBeLessThan(
    updated.indexOf("Обновлённая вторая"),
  );
});
