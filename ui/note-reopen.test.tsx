import { expect, open, test } from "nsh/test";

const BODY = "label:Текст заметки";

async function writeAndLeave(wait: number, words: readonly string[]) {
  const screen = await open("./notes-reopen-fixture.tsx", {
    width: 1180,
    height: 820,
  });
  for (const word of words) {
    await screen.press("label:Заметка 2");
    await screen.press(BODY);
    await screen.keyboard.press("mod+ArrowDown");
    await screen.type(BODY, ` ${word}`);
    await new Promise((done) => setTimeout(done, wait));
    await screen.keyboard.press("mod+j");
    await new Promise((done) => setTimeout(done, 200));
  }
  return screen;
}

const sent = (screen: Awaited<ReturnType<typeof writeAndLeave>>) =>
  screen.texts().find((line) => line.startsWith("отправлено:")) ?? "";

test("a second edit keeps what the first one saved", async () => {
  const screen = await writeAndLeave(1500, ["первое", "второе"]);
  expect(sent(screen)).toContain("первое");
  expect(sent(screen)).toContain("второе");
});

test("a note left before its save keeps it for the next edit", async () => {
  const screen = await writeAndLeave(0, ["раннее", "позднее"]);
  expect(sent(screen)).toContain("раннее");
  expect(sent(screen)).toContain("позднее");
});
