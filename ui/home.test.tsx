import { expect, open, test } from "nsh/test";
import {
  activityLevel,
  activityWeeks,
  greetingLine,
  greetingWord,
  tasksTodayLabel,
} from "./home-model";

const NAME_KEY = "mundus.atlas.name.v1";

/// The screen twice an hour: the manual clock decides which greeting it shows.
function home(storage: Record<string, string> = {}, hour = 9, height = 900) {
  return open("./home-fixture.tsx", {
    width: 1100,
    height,
    clock: { time: new Date(2026, 11, 11, hour) },
    storage,
  });
}

test("greets by the hour, and by name once there is one", () => {
  expect(greetingWord(5)).toEqual("Доброе утро");
  expect(greetingWord(11)).toEqual("Доброе утро");
  expect(greetingWord(12)).toEqual("Добрый день");
  expect(greetingWord(18)).toEqual("Добрый вечер");
  expect(greetingWord(23)).toEqual("Доброй ночи");
  expect(greetingWord(3)).toEqual("Доброй ночи");
  expect(greetingLine(9, "Джек")).toEqual("Доброе утро, Джек");
  // A name that was never set leaves the words alone: no trailing comma.
  expect(greetingLine(9, "  ")).toEqual("Доброе утро");
});

test("counts today's tasks the way Russian counts them", () => {
  expect(tasksTodayLabel(0)).toEqual("На сегодня задач нет");
  expect(tasksTodayLabel(1)).toEqual("На сегодня 1 задача");
  expect(tasksTodayLabel(3)).toEqual("На сегодня 3 задачи");
  expect(tasksTodayLabel(5)).toEqual("На сегодня 5 задач");
  expect(tasksTodayLabel(11)).toEqual("На сегодня 11 задач");
  expect(tasksTodayLabel(21)).toEqual("На сегодня 21 задача");
  expect(tasksTodayLabel(112)).toEqual("На сегодня 112 задач");
});

test("shades a day against the busiest one", () => {
  expect(activityLevel(0, 10)).toEqual(0);
  expect(activityLevel(1, 10)).toEqual(1);
  expect(activityLevel(3, 10)).toEqual(2);
  expect(activityLevel(6, 10)).toEqual(3);
  expect(activityLevel(10, 10)).toEqual(4);
  // One busy day is still shown as work, not as the palest nothing.
  expect(activityLevel(1, 1)).toEqual(1);
});

test("lays the days out in 26 weeks of seven, ending with today's", () => {
  const today = new Date(2026, 11, 11); // Friday
  const weeks = activityWeeks(
    [
      { date: "2026-12-11", count: 4 },
      { date: "2026-12-10", count: 1 },
    ],
    today,
    26,
  );
  expect(weeks.length).toEqual(26);
  expect(weeks.every((week) => week.length === 7)).toEqual(true);
  // Sunday on top, as GitHub draws it.
  expect(new Date(weeks[0][0].date).getDay()).toEqual(0);
  expect(new Date(weeks[25][6].date).getDay()).toEqual(6);
  expect(weeks[25][5].date).toEqual("2026-12-11");
  expect(weeks[25][5].count).toEqual(4);
  expect(weeks[25][5].level).toEqual(4);
  expect(weeks[25][4].level).toEqual(1);
  // Days the Engine never counted are pale, not missing.
  expect(weeks[25][6].count).toEqual(0);
  expect(weeks[0][0].count).toEqual(0);
});

test("says hello by name and keeps what is typed for you", async () => {
  const app = await home({ [NAME_KEY]: "Джек", "home-fixture.today": "3" });
  await app.waitFor("text:Доброе утро, Джек");
  expect(app.texts()).toContain("На сегодня 3 задачи");
  await app.type("label:Запись в дневник с главной", "первая мысль");
  await app.press("label:Записать");
  expect(app.storage()["home-fixture.created"]).toEqual("первая мысль");
  // The entry the host confirmed is what empties the line, not the press.
  await app.waitUntil(
    () => app.value("label:Запись в дневник с главной") === "",
  );
});

test("keeps the words when the write never reaches the Engine", async () => {
  const app = await home({ "home-fixture.fail": "1" });
  await app.waitFor("text:Engine не отвечает.");
  await app.type("label:Запись в дневник с главной", "вторая мысль");
  await app.press("label:Записать");
  expect(app.value("label:Запись в дневник с главной")).toEqual("вторая мысль");
});

test("greets a nameless night and says the day is free", async () => {
  const app = await home({}, 23);
  await app.waitFor("text:Доброй ночи");
  expect(app.texts()).not.toContain("Доброй ночи, ");
  expect(app.texts()).toContain("На сегодня задач нет");
});

test("names the calendar the Engine cannot reach yet", async () => {
  const app = await home();
  await app.waitFor("text:Google Календарь");
  const said = app.texts().join(" ");
  // No meeting is invented, and the app does not reach for Google itself.
  expect(said.includes("Engine получит доступ к Google Календарю")).toEqual(
    true,
  );
  expect(said.includes("сам в Google не ходит")).toEqual(true);
});

test("draws half a year of activity, empty days included", async () => {
  const app = await home({
    "home-fixture.activity": JSON.stringify([
      { date: "2026-12-10", count: 1 },
      { date: "2026-12-11", count: 4 },
    ]),
  });
  await app.waitFor("id:home-activity-4");
  expect(app.count("id:home-activity-0")).toEqual(180);
  expect(app.count("id:home-activity-1")).toEqual(1);
  expect(app.count("id:home-activity-4")).toEqual(1);
  expect(app.texts()).not.toContain("Пока пусто.");
});

test("says so when there is nothing to draw", async () => {
  const app = await home();
  await app.waitFor("text:Пока пусто.");
  expect(app.count("id:home-activity-0")).toEqual(182);
});

test("keeps the name the settings page saves", async () => {
  const app = await open("./home-name-fixture.tsx", {
    width: 800,
    height: 400,
    storage: { [NAME_KEY]: "Джек" },
  });
  await app.waitFor("label:Имя для приветствия");
  expect(app.value("label:Имя для приветствия")).toEqual("Джек");
  await app.clear("label:Имя для приветствия");
  await app.type("label:Имя для приветствия", "Джек Воробей");
  await app.press("label:Сохранить");
  // The name is a setting of the app itself: it is read again on the next start.
  expect(app.storage()[NAME_KEY]).toEqual("Джек Воробей");
});
