import { expect, test } from "nsh/test";
import {
  VOICE_LINE_BARS,
  VOICE_LINE_MAX,
  VOICE_LINE_MIN,
  voiceLineBars,
} from "./voice-line";

test("keeps the line quiet and flat until a recording runs", () => {
  // Not recording: the compartment may still be fading out, and it must not
  // keep waving at a level nobody is measuring.
  expect(voiceLineBars(90, 500, false).every((h) => h === VOICE_LINE_MIN)).toBe(
    true,
  );
  // Recording but silent: the same flat line, so a mute microphone reads as
  // silence instead of as a broken meter.
  expect(voiceLineBars(0, 500, true).every((h) => h === VOICE_LINE_MIN)).toBe(
    true,
  );
});

test("rises with the microphone and never leaves the compartment", () => {
  let previous = 0;
  for (const level of [20, 50, 80, 100]) {
    const bars = voiceLineBars(level, 0, true);
    expect(bars).toHaveLength(VOICE_LINE_BARS);
    const loudest = Math.max(...bars);
    expect(loudest).toBeGreaterThan(previous);
    expect(loudest).toBeLessThanOrEqual(VOICE_LINE_MIN + VOICE_LINE_MAX);
    previous = loudest;
  }
});

test("lets a crest travel while the volume holds still", () => {
  const start = voiceLineBars(70, 0, true);
  const later = voiceLineBars(70, 400, true);
  // Same loudness, different picture: that motion is what keeps a long word
  // from freezing the line.
  expect(later).not.toEqual(start);
  expect(Math.max(...later)).toBeGreaterThanOrEqual(VOICE_LINE_MIN);
  expect(Math.max(...later)).toBeLessThanOrEqual(
    VOICE_LINE_MIN + VOICE_LINE_MAX,
  );
});

test("tapers the ends of the line", () => {
  const bars = voiceLineBars(100, 120, true);
  const middle = bars[Math.floor(VOICE_LINE_BARS / 2)];
  expect(bars[0]).toBeLessThan(middle);
  expect(bars[VOICE_LINE_BARS - 1]).toBeLessThan(middle);
});
