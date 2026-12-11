/// The home screen's own arithmetic: the greeting by the hour, and the activity
/// grid. The screen draws; these rules are what a test can pin.
import { localDayKey } from "./journal-model";

/// One day the Engine counted: how many objects were created or changed on it.
export type ActivityDay = { date: string; count: number };
/// One cell of the heatmap: the day, its count, and which of the five shades it
/// takes.
export type ActivityCell = { date: string; count: number; level: number };

/// Where «Сегодня» keeps the name it greets by: the app's own storage, so it
/// outlasts a restart and costs the Engine no write.
export const HOME_NAME_KEY = "mundus.atlas.name.v1";

/// The greeting's first words, by the hour of the day. Night runs past midnight
/// and into the small hours, so «Доброй ночи» covers 23:00-04:59.
export function greetingWord(hour: number): string {
  if (hour >= 5 && hour < 12) return "Доброе утро";
  if (hour >= 12 && hour < 18) return "Добрый день";
  if (hour >= 18 && hour < 23) return "Добрый вечер";
  return "Доброй ночи";
}

/// The whole greeting. A name that was never set leaves the words alone: a
/// screen that says «Доброе утро, » reads as a bug, not as an empty setting.
export function greetingLine(hour: number, name: string): string {
  const word = greetingWord(hour);
  const trimmed = name.trim();
  return trimmed ? `${word}, ${trimmed}` : word;
}

/// GitHub's five shades: no work, then four sizes of the same accent, against
/// the busiest day the week holds.
export function activityLevel(count: number, max: number): number {
  if (count <= 0) return 0;
  if (max <= 1) return 1;
  const share = count / max;
  if (share <= 0.25) return 1;
  if (share <= 0.5) return 2;
  if (share <= 0.75) return 3;
  return 4;
}

/// `weeks` columns of seven days, Sunday on top and the last column holding
/// `today` — the grid GitHub draws. Days after today stay empty instead of
/// closing the week early, so every column is the same height.
export function activityWeeks(
  days: readonly ActivityDay[],
  today: Date,
  weeks: number,
): ActivityCell[][] {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const max = days.reduce((top, day) => Math.max(top, day.count), 0);
  const saturday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  saturday.setDate(saturday.getDate() - saturday.getDay() + 6);
  const start = new Date(saturday);
  start.setDate(saturday.getDate() - (weeks * 7 - 1));
  const columns: ActivityCell[][] = [];
  for (let week = 0; week < weeks; week += 1) {
    const column: ActivityCell[] = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + week * 7 + weekday);
      const key = localDayKey(date);
      const count = counts.get(key) ?? 0;
      column.push({ date: key, count, level: activityLevel(count, max) });
    }
    columns.push(column);
  }
  return columns;
}

/// «Задачи на сегодня» with the count in Russian: «1 задача», «2 задачи»,
/// «5 задач». Zero says so in words instead of «0 задач».
export function tasksTodayLabel(count: number): string {
  if (count <= 0) return "На сегодня задач нет";
  const tail = count % 100;
  const last = count % 10;
  const word =
    tail >= 11 && tail <= 14
      ? "задач"
      : last === 1
        ? "задача"
        : last >= 2 && last <= 4
          ? "задачи"
          : "задач";
  return `На сегодня ${count} ${word}`;
}
