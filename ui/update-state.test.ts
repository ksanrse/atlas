// The shared update state: Russian plural labels for "checked N minutes ago".
//
//   nsh test ui/update-state.test.ts

import { expect, test } from "nsh/test";
import { lastCheckedLabel } from "./update-state";

/// The card's "last checked" line, with the Russian plurals spelled out.
/// The moments are arguments, so no clock and no storage take part.
const NOW = 1_800_000_000_000;
const minutes = (n: number) => NOW - n * 60_000;

test("last checked reads as a person reads it", () => {
  expect(lastCheckedLabel(null, NOW)).toBe("Проверка ещё не выполнялась.");
  expect(lastCheckedLabel(NOW, NOW)).toBe("Проверено только что.");
  expect(lastCheckedLabel(minutes(1), NOW)).toBe("Проверено 1 минуту назад.");
  expect(lastCheckedLabel(minutes(2), NOW)).toBe("Проверено 2 минуты назад.");
  expect(lastCheckedLabel(minutes(5), NOW)).toBe("Проверено 5 минут назад.");
  expect(lastCheckedLabel(minutes(11), NOW)).toBe("Проверено 11 минут назад.");
  expect(lastCheckedLabel(minutes(21), NOW)).toBe("Проверено 21 минуту назад.");
  expect(lastCheckedLabel(minutes(60), NOW)).toBe("Проверено 1 час назад.");
  expect(lastCheckedLabel(minutes(180), NOW)).toBe("Проверено 3 часа назад.");
  expect(lastCheckedLabel(minutes(300), NOW)).toBe("Проверено 5 часов назад.");
  expect(lastCheckedLabel(minutes(60 * 24), NOW)).toBe(
    "Проверено 1 день назад.",
  );
  expect(lastCheckedLabel(minutes(60 * 48), NOW)).toBe(
    "Проверено 2 дня назад.",
  );
  expect(lastCheckedLabel(minutes(60 * 24 * 5), NOW)).toBe(
    "Проверено 5 дней назад.",
  );
});
