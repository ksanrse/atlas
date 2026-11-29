import { expect, test } from "nsh/test";
import {
  VOICE_LINE_BARS,
  VOICE_LINE_FLOOR,
  VOICE_LINE_MAX,
  VOICE_LINE_MIN,
  barAlpha,
  barHeight,
  edgeAlpha,
  resetVoiceLine,
  voiceBarValue,
  voiceValue,
} from "./voice-line";

/** The whole line as the style bindings read it: one value per bar. */
const line = (level: number, elapsed: number, active: boolean) =>
  Array.from({ length: VOICE_LINE_BARS }, (_, index) =>
    voiceBarValue(index, level, elapsed, active),
  );

const resting = (values: number[]) =>
  values.every((value) => value === VOICE_LINE_FLOOR);

test("draws a bar for every position across the compartment", () => {
  resetVoiceLine();
  // The bars stretch with `flex-1`; the count is what keeps them about four
  // points wide on a desktop window.
  expect(line(70, 200, true)).toHaveLength(VOICE_LINE_BARS);
  expect(VOICE_LINE_BARS).toBeGreaterThan(60);
});

test("rests as a dotted line and forgets the previous take", () => {
  resetVoiceLine();
  line(90, 0, true);
  line(90, 60, true);
  // Not recording: the compartment may still be fading out, and it must not
  // keep waving at a level nobody is measuring.
  expect(resting(line(90, 120, false))).toBe(true);
  // A new take starts from the floor, not from the last take's wave.
  expect(resting(line(0, 0, true))).toBe(true);
});

test("grows with the microphone and stays inside the compartment", () => {
  expect(barHeight(voiceValue(0))).toBe(VOICE_LINE_MIN);
  expect(barHeight(voiceValue(100))).toBe(VOICE_LINE_MAX);
  // Louder is taller, and never past the bar's room in a 64 point compartment.
  expect(barHeight(voiceValue(20))).toBeLessThan(barHeight(voiceValue(80)));
  expect(barHeight(voiceValue(100))).toBeLessThan(64);
  expect(barHeight(voiceValue(80)) - barHeight(voiceValue(20))).toBeGreaterThan(
    5,
  );
  // Quiet bars stay faint, loud ones solid.
  expect(barAlpha(voiceValue(10))).toBeLessThan(barAlpha(voiceValue(90)));
});

test("travels: the same voice draws a different line a moment later", () => {
  resetVoiceLine();
  line(70, 0, true);
  const first = line(70, 100, true);
  const second = line(70, 200, true);
  line(90, 300, true);
  const third = line(90, 400, true);
  expect(second).not.toEqual(first);
  expect(third).not.toEqual(second);
  // Newest on the right: the wave enters there and leaves on the left.
  expect(second[VOICE_LINE_BARS - 1]).toBeGreaterThan(VOICE_LINE_FLOOR);
});

test("fades both ends, as the reference's edge gradient does", () => {
  // The outermost bars are nearly gone, the middle is untouched.
  expect(edgeAlpha(0)).toBeLessThan(0.3);
  expect(edgeAlpha(VOICE_LINE_BARS - 1)).toBeLessThan(0.3);
  expect(edgeAlpha(Math.floor(VOICE_LINE_BARS / 2))).toBe(1);
});
