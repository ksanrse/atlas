import { View } from "nsh";
import { colorAlpha } from "./chrome";
import type { ThemeColors } from "./themes";

/** Bars across the line: they stretch to the compartment's width (`flex-1`). */
export const VOICE_LINE_BARS = 96;
/** Bar heights inside the recording compartment, in points. */
export const VOICE_LINE_MIN = 3;
export const VOICE_LINE_MAX = 30;
/** One bar per tick: the same 50 ms the composer counts the recording in. */
const SAMPLE_MS = 50;

/**
 * The levels seen so far, oldest first, and when the last one landed. The wave
 * has to remember: a line that only knows the current loudness can pulse, but
 * it cannot travel the way a microphone looks when someone is speaking.
 */
let samples: number[] = [];
let sampledAt = -1;

/** Forgets the take: a new recording starts from an empty line. */
export function resetVoiceLine() {
  samples = [];
  sampledAt = -1;
}

/**
 * The bar heights of the live microphone line, left to right.
 *
 * The loudness arrives from the host on the recorder's 0..100 scale, one value
 * per tick, and takes the same 0.55 curve the recorded bars use: a quiet word
 * at 20 draws half the range instead of hugging the floor. A stopped recording,
 * and silence before the first sound, both rest at the minimum height.
 */
export function voiceLineBars(
  level: number,
  elapsed: number,
  active: boolean,
): number[] {
  if (!active) {
    resetVoiceLine();
    return new Array<number>(VOICE_LINE_BARS).fill(VOICE_LINE_MIN);
  }
  // A second take counts from zero again.
  if (elapsed < sampledAt) resetVoiceLine();
  if (sampledAt < 0 || elapsed - sampledAt >= SAMPLE_MS) {
    sampledAt = elapsed;
    samples.push(Math.max(0, Math.min(100, level)));
    if (samples.length > VOICE_LINE_BARS) samples.shift();
  }
  // The line fills from the right: what was said a moment ago travels left.
  const padding = VOICE_LINE_BARS - samples.length;
  return Array.from({ length: VOICE_LINE_BARS }, (_, index) => {
    if (index < padding) return VOICE_LINE_MIN;
    const value = samples[index - padding];
    const loudness = Math.pow(value / 100, 0.55);
    return VOICE_LINE_MIN + Math.round(loudness * VOICE_LINE_MAX);
  });
}

/**
 * The live microphone: a line of bars that fills the recording compartment and
 * travels as the loudness comes in. This replaced a GPU scope whose every frame
 * went through a shader; plain views need no shader to compile and no second GPU
 * stack to link.
 */
export function VoiceLine(props: {
  level: number;
  elapsed: number;
  active: boolean;
  colors: ThemeColors;
}) {
  const heights = voiceLineBars(props.level, props.elapsed, props.active);
  return (
    <View class="h-full w-full flex-row items-center" style={{ gap: 1 }}>
      {heights.map((height) => (
        <View
          class="flex-1"
          style={{
            height,
            borderRadius: 2,
            backgroundColor: colorAlpha(props.colors.foreground, 0.82),
          }}
        />
      ))}
    </View>
  );
}
