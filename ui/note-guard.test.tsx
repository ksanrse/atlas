import { expect, open, test } from "nsh/test";
import { holdsAll } from "./note-readable";

const BODY = "label:Текст заметки";
const TAKE = "Взять новую";
const KEEP = "Сохранить мою отдельной заметкой";
/// Longer than the pause before an autosave.
const SAVE = 900;

type Screen = Awaited<ReturnType<typeof open>>;

const start = () =>
  open("./note-guard-fixture.tsx", { width: 1180, height: 820 });
const page = (screen: Screen) => screen.texts().join("|");
const sent = (screen: Screen) =>
  screen
    .texts()
    .join("\n")
    .split("\n")
    .filter((line) => /^"(save|create|delete)"/.test(line));
const act = (screen: Screen, key: string) =>
  screen.keyboard.press(`mod+${key}`);

async function openNote(name: string) {
  const screen = await start();
  await screen.press(`label:${name}`);
  return screen;
}

test("защита заметки: чужая правка видна, когда своих нет", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "1");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("чужая правка");
  expect(page(screen)).not.toContain("начало");
  expect(sent(screen)).toEqual([]);
  await screen.type(BODY, "дальше ");
  await screen.wait(SAVE);
  expect(sent(screen).length).toBe(1);
  expect(sent(screen)[0]).toContain('"save" "a" "v2"');
  expect(page(screen)).toContain("нет");
});

test("защита заметки: каретка остаётся в тексте после чужой правки", async () => {
  const screen = await openNote("Обычная");
  await screen.press(BODY);
  await act(screen, "1");
  await screen.wait(100);
  await screen.keyboard.press("z");
  await screen.wait(SAVE);
  expect(sent(screen).join()).toContain("чужая zправка");
});

test("защита заметки: своё не пишется поверх чужой правки", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  await act(screen, "1");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("моё начало");
  expect(page(screen)).toContain("изменили в другом месте");
  expect(screen.shows(`label:${TAKE}`)).toBe(true);
  expect(screen.shows(`label:${KEEP}`)).toBe(true);
  const before = sent(screen).length;
  await screen.type(BODY, "ещё ");
  await screen.wait(SAVE * 2);
  expect(sent(screen).length).toBe(before);
  expect(page(screen)).toContain("ещё");
  expect(page(screen)).toContain("есть");
});

test("защита заметки: «Взять новую» показывает чужую", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  await act(screen, "3");
  await screen.wait(SAVE);
  await screen.press(`label:${TAKE}`);
  await screen.wait(100);
  expect(page(screen)).toContain("тихая правка");
  expect(page(screen)).not.toContain("моё начало|");
  expect(screen.shows(`label:${TAKE}`)).toBe(false);
  await screen.type(BODY, "дальше ");
  await screen.wait(SAVE);
  expect(sent(screen).at(-1)).toContain('"save" "a" "v2"');
});

test("защита заметки: своё уходит в отдельную заметку целиком", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  await act(screen, "3");
  await screen.wait(SAVE);
  await act(screen, "4");
  await screen.press(`label:${KEEP}`);
  expect(sent(screen).at(-1)).toContain('"create" "Обычная"');
  expect(sent(screen).at(-1)).toContain("моё начало");
  // Typed while the new note is being made.
  await screen.type(BODY, "вдогонку ");
  await act(screen, "5");
  await screen.wait(SAVE);
  expect(sent(screen).at(-1)).toContain('"save" "new3" "v3"');
  expect(sent(screen).at(-1)).toContain("вдогонку");
  expect(page(screen)).toContain("вдогонку");
  expect(page(screen)).toContain("нет");
  expect(
    sent(screen).filter((line) => line.startsWith('"save" "a"')).length,
  ).toBe(1);
});

test("защита заметки: чужое удаление оставляет набранное", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  await act(screen, "2");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("моё начало");
  expect(page(screen)).toContain("удалили в другом месте");
  await screen.press(`label:${KEEP}`);
  await screen.wait(100);
  expect(sent(screen).at(-1)).toContain("моё начало");
  expect(page(screen)).toContain("нет");
  expect(page(screen)).not.toContain("удалили в другом месте");
});

test("защита заметки: чужое удаление закрывает нетронутую", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "2");
  await screen.wait(100);
  expect(screen.shows(BODY)).toBe(false);
  expect(sent(screen)).toEqual([]);
});

test("защита заметки: отказ после ухода со страницы не теряет текст", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  await act(screen, "3");
  await act(screen, "7");
  await screen.wait(200);
  expect(page(screen)).toContain("Заметку «Обычная» изменили в другом месте");
  await screen.press("label:Обычная");
  expect(page(screen)).toContain("моё начало");
});

test("защита заметки: неудачное сохранение уходит само, когда связь есть", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "6");
  await screen.type(BODY, "моё ");
  await act(screen, "7");
  await screen.wait(200);
  expect(page(screen)).toContain("есть");
  await act(screen, "6");
  await act(screen, "8");
  await screen.wait(200);
  expect(sent(screen).length).toBe(2);
  expect(sent(screen)[1]).toContain("моё начало");
  expect(page(screen)).toContain("нет");
});

test("защита заметки: набранное за время сохранения уходит следом", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "4");
  await screen.type(BODY, "раз ");
  await screen.wait(SAVE);
  await screen.type(BODY, "два ");
  await act(screen, "7");
  // Back before the answer: the page shows the newest text, not the library's.
  await screen.press("label:Обычная");
  expect(page(screen)).toContain("два");
  await act(screen, "5");
  await screen.wait(200);
  expect(sent(screen).length).toBe(2);
  expect(sent(screen)[1]).toContain('"save" "a" "v2"');
  expect(sent(screen)[1]).toContain("два");
  expect(page(screen)).toContain("нет");
});

test("защита заметки: непонятное показано только для чтения", async () => {
  for (const [name, words] of [
    ["Чужой блок", "чужое"],
    ["Текст в тексте", "скрытое"],
    ["Без документа", "один только текст"],
  ]) {
    const screen = await openNote(name);
    expect(page(screen)).toContain(words);
    expect(page(screen)).toContain("только для чтения");
    expect(screen.shows(BODY)).toBe(false);
    await screen.keyboard.press("x");
    await act(screen, "7");
    await screen.wait(SAVE);
    expect(sent(screen)).toEqual([]);
  }
});

test("защита заметки: пустая правится как раньше", async () => {
  for (const name of ["Пустая", "Пустой кусок"]) {
    const screen = await openNote(name);
    await screen.type(BODY, "первое");
    await screen.wait(SAVE);
    expect(sent(screen).length).toBe(1);
    expect(sent(screen)[0]).toContain("первое");
    expect(page(screen)).toContain("нет");
  }
});

test("защита заметки: перед выходом уходит всё, не дожидаясь паузы", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  expect(page(screen)).toContain("есть");
  await act(screen, "8");
  await screen.wait(50);
  expect(sent(screen).length).toBe(1);
  expect(page(screen)).toContain("нет");
});

test("защита заметки: сообщение и действия названы для чтения вслух", async () => {
  const screen = await openNote("Обычная");
  await screen.type(BODY, "моё ");
  await act(screen, "3");
  await screen.wait(SAVE);
  const tree = JSON.stringify(screen.accessibility());
  expect(tree).toContain('"role":"alert","name":"Заметку «Обычная» изменили');
  for (const name of [TAKE, KEEP])
    expect(tree).toContain(`"role":"button","label":"${name}"`);
});

test("защита заметки: пропавший без слов блок или вид текста замечен", () => {
  const rule = { type: "horizontalRule" };
  const line = (...marks: string[]) => ({
    type: "text",
    text: "слово",
    marks: marks.map((type) => ({ type })),
  });
  const doc = (...content: unknown[]) => ({ type: "doc", content });
  expect(holdsAll(doc(line(), rule), doc(line(), rule))).toBe(true);
  expect(holdsAll(doc(line(), rule), doc(line()))).toBe(false);
  expect(holdsAll(doc(line("bold")), doc(line()))).toBe(false);
});

test("защита заметки: удаление называет прочитанную версию", async () => {
  const screen = await open("./note-guard-fixture.tsx", {
    width: 1180,
    height: 820,
    platform: "macos",
  });
  await act(screen, "3");
  await screen.rightClick("label:Обычная");
  await screen.chooseMenuItem("Удалить заметку");
  await screen.wait(100);
  expect(sent(screen).at(-1)).toBe('"delete" "a" "v1"');
  expect(page(screen)).toContain("она не удалена");
  await screen.rightClick("label:Обычная");
  await screen.chooseMenuItem("Удалить заметку");
  await screen.wait(100);
  expect(sent(screen).at(-1)).toBe('"delete" "a" "v2"');
  expect(screen.shows("label:Обычная")).toBe(false);
});

test("изменение библиотеки: чужая правка открытой заметки видна", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "9");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("чужая правка");
  expect(page(screen)).not.toContain("начало");
  await screen.type(BODY, "дальше ");
  await screen.wait(SAVE);
  expect(sent(screen)[0]).toContain('"save" "a" "v2"');
});

test("изменение библиотеки: удалённая уходит, остальные на месте", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "0");
  await screen.wait(SAVE);
  expect(screen.shows("label:Обычная")).toBe(false);
  expect(screen.shows("label:Соседняя")).toBe(true);
  expect(sent(screen)).toEqual([]);
});

test("изменение библиотеки: пустое отправляет несохранённое снова", async () => {
  const screen = await openNote("Обычная");
  await act(screen, "6");
  await screen.type(BODY, "моё ");
  await screen.wait(SAVE);
  expect(page(screen)).toContain("есть");
  const before = sent(screen).length;
  await act(screen, "k");
  await screen.wait(100);
  expect(sent(screen).length).toBe(before + 1);
  expect(page(screen)).toContain("нет");
});
