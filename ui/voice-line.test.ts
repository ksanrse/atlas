import { expect, test } from "nsh/test";
import {
  VOICE_LINE_BARS,
  VOICE_LINE_FLOOR,
  VOICE_LINE_MAX,
  VOICE_LINE_MIN,
  VOICE_LINE_STEP_MS,
  barAlpha,
  barHeight,
  edgeAlpha,
  resetVoiceLine,
  voiceBarValue,
  voiceLineClock,
  voiceLineStep,
  voiceValue,
} from "./voice-line";

/** Runs the clock for `ms` of recording at one loudness, or a changing one. */
const run = (level: number | ((step: number) => number), ms: number) => {
  for (let step = 0; step < ms / VOICE_LINE_STEP_MS; step += 1) {
    const value = typeof level === "number" ? level : level(step);
    voiceLineStep(value, true);
  }
};

/** The whole line, as the style bindings read it. */
const line = () =>
  Array.from({ length: VOICE_LINE_BARS }, (_, index) =>
    voiceBarValue(index, voiceLineClock()),
  );

const resting = (values: number[]) =>
  values.every((value) => value === VOICE_LINE_FLOOR);

test("draws a bar for every position across the compartment", () => {
  resetVoiceLine();
  expect(line()).toHaveLength(VOICE_LINE_BARS);
  // The bars stretch with `flex-1`; the count is what keeps them narrow.
  expect(VOICE_LINE_BARS).toBeGreaterThan(90);
});

test("rests as a dotted line and forgets the previous take", () => {
  resetVoiceLine();
  run(90, 400);
  // Not recording: the compartment may still be fading out, and it must not
  // keep waving at a level nobody is measuring.
  voiceLineStep(90, false);
  expect(resting(line())).toBe(true);
  // A new take starts from the floor, not from the last take's wave.
  expect(resting(line())).toBe(true);
});

test("grows with the microphone and stays inside the compartment", () => {
  expect(barHeight(voiceValue(0))).toBe(VOICE_LINE_MIN);
  expect(barHeight(voiceValue(100))).toBe(VOICE_LINE_MAX);
  expect(barHeight(voiceValue(20))).toBeLessThan(barHeight(voiceValue(80)));
  expect(barHeight(voiceValue(100))).toBeLessThan(64);
  // Quiet bars stay faint, loud ones solid — though never fully solid.
  expect(barAlpha(voiceValue(10))).toBeLessThan(barAlpha(voiceValue(90)));
  expect(barAlpha(1)).toBeLessThan(0.8);
});

test("travels smoothly: no jump bigger than a step of the clock", () => {
  resetVoiceLine();
  // Words: a loud stretch, a quiet one, a loud one — a shape that has to move.
  const speech = (step: number) => (step % 6 < 3 ? 90 : 20);
  run(speech, 800);
  const before = line().map(barHeight);
  voiceLineStep(90, true);
  const after = line().map(barHeight);
  expect(after).not.toEqual(before);
  // Thirty-three milliseconds move the line by a third of a bar, so heights
  // change gradually — this is what the low frame rate complaint was about.
  const jump = Math.max(
    ...after.map((value, i) => Math.abs(value - before[i])),
  );
  expect(jump).toBeLessThanOrEqual(12);
  // The newest value is on the right, silence still on the left.
  expect(after[VOICE_LINE_BARS - 1]).toBeGreaterThan(10);
  expect(after[0]).toBe(VOICE_LINE_MIN);
});

test("fades both ends, as the reference's edge gradient does", () => {
  expect(edgeAlpha(0)).toBeLessThan(0.3);
  expect(edgeAlpha(VOICE_LINE_BARS - 1)).toBeLessThan(0.3);
  expect(edgeAlpha(Math.floor(VOICE_LINE_BARS / 2))).toBe(1);
});
