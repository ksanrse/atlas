import { expect, test } from "nsh/test";
import {
  UPDATE_CHANNEL_KEY,
  canCheck,
  channelArguments,
  channelFromStored,
  downloadPercent,
  failureText,
  formatBytes,
  idleText,
  notesHeadline,
  notesText,
  storedChannel,
  versionLine,
} from "./update-model";

test("only the trial channel has a name of its own", () => {
  expect(channelFromStored("beta")).toBe("beta");
  expect(channelFromStored("stable")).toBe("stable");
  expect(channelFromStored("что-то")).toBe("stable");
  expect(channelFromStored(null)).toBe("stable");
  expect(storedChannel("beta")).toBe("beta");
  expect(UPDATE_CHANNEL_KEY).toBe("mundus.atlas.updates.channel.v1");
  expect(channelArguments("stable")).toEqual({});
  expect(channelArguments("beta")).toEqual({ channel: "beta" });
});

test("the version line names the build only when there is one", () => {
  expect(versionLine("0.0.4", 4000)).toBe("Версия 0.0.4, сборка 4000");
  expect(versionLine("0.0.4", null)).toBe("Версия 0.0.4");
  expect(versionLine("0.0.4", 0)).toBe("Версия 0.0.4");
  expect(versionLine(null, null)).toBe("Версия не указана");
  expect(canCheck("0.0.4")).toBe(true);
  expect(canCheck("")).toBe(false);
  expect(canCheck(null)).toBe(false);
});

test("the version line names the commit the build came from", () => {
  expect(versionLine("0.0.4", 1, "d5bcfca", "01.12.2026 21:21")).toBe(
    "Версия 0.0.4, сборка 1, коммит d5bcfca · 01.12.2026 21:21",
  );
  // No time is still a commit; no commit is a line without one.
  expect(versionLine("0.0.4", null, "d5bcfca", null)).toBe(
    "Версия 0.0.4, коммит d5bcfca",
  );
  expect(versionLine("0.0.4", null, null, "01.12.2026 21:21")).toBe(
    "Версия 0.0.4",
  );
});

test("sizes read in the units a person expects", () => {
  expect(formatBytes(0)).toBe("0 Б");
  expect(formatBytes(512)).toBe("512 Б");
  expect(formatBytes(2048)).toBe("2 КБ");
  expect(formatBytes(1024 * 1024)).toBe("1,0 МБ");
  expect(formatBytes(Math.round(12.4 * 1024 * 1024))).toBe("12,4 МБ");
  expect(formatBytes(5 * 1024 * 1024 * 1024)).toBe("5,0 ГБ");
  expect(formatBytes(-1)).toBe("0 КБ");
});

test("progress counts only against a known total", () => {
  expect(downloadPercent(512, 1024)).toBe(50);
  expect(downloadPercent(2048, 1024)).toBe(100);
  expect(downloadPercent(10, null)).toBe(null);
  expect(downloadPercent(10, 0)).toBe(null);
});

test("notes are never blank", () => {
  expect(notesText("  Что нового  ")).toBe("Что нового");
  expect(notesText(null)).toBe("Описание изменений не указано.");
  expect(notesText("   ")).toBe("Описание изменений не указано.");
});

test("a failure reads as advice, not as a stack trace", () => {
  expect(failureText(new Error("HTTP 404"))).toBe("Сайт выпуска не отвечает.");
  expect(failureText(new Error("HTTP 503"))).toBe(
    "Сервер выпуска временно недоступен.",
  );
  expect(failureText(new Error("connection reset by peer"))).toBe(
    "Нет связи с сайтом выпуска. Проверьте подключение.",
  );
  expect(failureText(new Error("ERR_NSH_UPDATE_PERMISSION_REQUIRED"))).toBe(
    "Разрешите установку из неизвестных источников и повторите.",
  );
  expect(failureText(new Error("the signature does not match"))).toBe(
    "Подпись обновления не подходит. Скачайте выпуск с сайта вручную.",
  );
  expect(failureText(new Error("the package declares no such channel"))).toBe(
    "В этой сборке нет пробного канала обновлений.",
  );
  expect(failureText("что-то ещё")).toBe("Не удалось проверить обновления.");
});

test("the idle line says whether a check happened", () => {
  expect(idleText(false, false)).toBe("Проверка ещё не выполнялась.");
  expect(idleText(true, false)).toBe("Установлена последняя версия.");
  expect(idleText(true, true)).toBe("");
});

test("the notes headline is the first line without its heading marks", () => {
  expect(notesHeadline("## Голосовые заметки\n\nОбщий поиск.")).toBe(
    "Голосовые заметки",
  );
  expect(notesHeadline("\n\n  Первая строка  \nвторая")).toBe("Первая строка");
  expect(notesHeadline("")).toBe("");
  expect(notesHeadline(null)).toBe("");
});
