import { expect, open, test } from "nsh/test";
import { voiceFailureLine } from "./journal-model";

test("says why a take that recorded nothing left no entry", async () => {
  // A take the host threw away as silent: a tap, or a word said too quietly.
  expect(voiceFailureLine("empty")).toEqual(
    "Запись пустая: скажите несколько слов и нажмите стоп.",
  );
  // Anything else is the microphone's own words, and they are worth passing on.
  expect(voiceFailureLine("no microphone")).toEqual(
    "Голос не записался: no microphone",
  );
  // The composer draws that line where the person is looking.
  const app = await open("./journal-voice-failure-fixture.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
  });
  expect(app.texts()).toContain(
    "Запись пустая: скажите несколько слов и нажмите стоп.",
  );
});
