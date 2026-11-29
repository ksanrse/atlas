import { View } from "nsh";
import { colorAlpha } from "./chrome";
import type { ThemeColors } from "./themes";

/**
 * The line is ElevenLabs' live waveform, drawn with views instead of a canvas:
 * bars three points wide with a point between them, growing out of the middle,
 * quiet ones dimmer than loud ones, and the newest value on the right.
 */
export const VOICE_LINE_BARS = 128;
/** A bar at rest is a dot; at full voice it takes eight tenths of the height. */
export const VOICE_LINE_MIN = 4;
export const VOICE_LINE_MAX = 51;
/** Quietest value a bar can hold, so silence still draws the dotted resting line. */
export const VOICE_LINE_FLOOR = 0.05;
/** One bar per tick: the same 50 ms the composer counts the recording in. */
const SAMPLE_MS = 50;

/**
 * The values seen so far, oldest first, and when the last one landed. The wave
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
 * One bar's value: the recorder's 0..100 loudness on a 0..1 scale.
 *
 * The 0.55 curve is the one the recorded bars use, so a quiet word at 20 draws
 * half the range instead of hugging the floor. Nothing goes below the floor: a
 * value there is what draws the dotted line the compartment rests on.
 */
export function voiceValue(level: number): number {
  const clamped = Math.max(0, Math.min(100, level)) / 100;
  return Math.max(VOICE_LINE_FLOOR, Math.pow(clamped, 0.55));
}

/** A bar's height in points, and how solid it is: quiet bars stay faint. */
export function barHeight(value: number): number {
  return Math.max(VOICE_LINE_MIN, Math.round(value * VOICE_LINE_MAX));
}

export function barAlpha(value: number): number {
  return 0.4 + value * 0.6;
}

/**
 * The bars of the live microphone line, left to right.
 *
 * A stopped recording rests on the floor everywhere. While it runs, one value
 * lands per tick and the line fills from the right: what was said a moment ago
 * travels left, and the part of the line not yet reached rests on the floor.
 */
export function voiceLineValues(
  level: number,
  elapsed: number,
  active: boolean,
): number[] {
  if (!active) {
    resetVoiceLine();
    return new Array<number>(VOICE_LINE_BARS).fill(VOICE_LINE_FLOOR);
  }
  // A second take counts from zero again.
  if (elapsed < sampledAt) resetVoiceLine();
  if (sampledAt < 0 || elapsed - sampledAt >= SAMPLE_MS) {
    sampledAt = elapsed;
    samples.push(voiceValue(level));
    if (samples.length > VOICE_LINE_BARS) samples.shift();
  }
  const padding = VOICE_LINE_BARS - samples.length;
  return Array.from({ length: VOICE_LINE_BARS }, (_, index) =>
    index < padding ? VOICE_LINE_FLOOR : samples[index - padding],
  );
}

/**
 * The live microphone: a row of bars that fills the recording compartment and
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
  const values = voiceLineValues(props.level, props.elapsed, props.active);
  return (
    <View class="h-full w-full flex-row items-center" style={{ gap: 1 }}>
      {values.map((value) => (
        <View
          class="flex-1"
          style={{
            height: barHeight(value),
            borderRadius: 1.5,
            backgroundColor: colorAlpha(
              props.colors.foreground,
              barAlpha(value),
            ),
          }}
        />
      ))}
    </View>
  );
}
