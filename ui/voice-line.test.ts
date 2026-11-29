import { expect, test } from "nsh/test";
import {
  VOICE_LINE_BARS,
  VOICE_LINE_MAX,
  VOICE_LINE_MIN,
  resetVoiceLine,
  voiceLineBars,
} from "./voice-line";

const flat = (heights: number[]) => heights.every((h) => h === VOICE_LINE_MIN);

test("fills every bar position, not a short run in the middle", () => {
  resetVoiceLine();
  // The bars stretch across the compartment with `flex-1`: the count is what
  // decides how many there are, and every one of them must be drawn.
  expect(voiceLineBars(70, 200, true)).toHaveLength(VOICE_LINE_BARS);
  expect(VOICE_LINE_BARS).toBeGreaterThan(60);
});

test("rests flat until a recording runs, and forgets the last take", () => {
  resetVoiceLine();
  voiceLineBars(90, 0, true);
  voiceLineBars(90, 60, true);
  // Not recording: the compartment may still be fading out, and it must not
  // keep waving at a level nobody is measuring.
  expect(flat(voiceLineBars(90, 120, false))).toBe(true);
  // The next take starts empty: nothing from the previous one survives.
  const fresh = voiceLineBars(0, 0, true);
  expect(flat(fresh)).toBe(true);
});

test("rises with the microphone and stays inside the compartment", () => {
  resetVoiceLine();
  for (const level of [20, 50, 80, 100]) {
    voiceLineBars(level, level, true);
  }
  const loudest = Math.max(...voiceLineBars(100, 400, true));
  expect(loudest).toBeGreaterThan(VOICE_LINE_MIN);
  expect(loudest).toBeLessThanOrEqual(VOICE_LINE_MIN + VOICE_LINE_MAX);
  // A silent stretch draws nothing: the line reads as silence, not as a
  // meter stuck at its last value.
  resetVoiceLine();
  expect(flat(voiceLineBars(0, 0, true))).toBe(true);
});

test("travels: the same loudness draws a different line a moment later", () => {
  resetVoiceLine();
  voiceLineBars(70, 0, true);
  const first = voiceLineBars(70, 100, true);
  const second = voiceLineBars(70, 200, true);
  voiceLineBars(90, 300, true);
  const third = voiceLineBars(90, 400, true);
  expect(second).not.toEqual(first);
  expect(third).not.toEqual(second);
  // The same 96 bars are drawn all along; only their heights move.
  expect(second).toHaveLength(VOICE_LINE_BARS);
  expect(third).toHaveLength(VOICE_LINE_BARS);
});
