import { View } from "nsh";
import { colorAlpha } from "./chrome";
import type { ThemeColors } from "./themes";

/**
 * The line follows the `Waveform` component from ElevenLabs' UI kit, drawn with
 * views instead of a canvas: bars four points wide with two between them,
 * rounded ends, growing out of the middle, quiet ones dimmer than loud ones,
 * the newest value on the right and both edges faded out.
 */
export const VOICE_LINE_BARS = 88;
/** Bar widths and heights in points, as the reference sets them. */
export const VOICE_LINE_GAP = 2;
export const VOICE_LINE_RADIUS = 2;
export const VOICE_LINE_MIN = 4;
export const VOICE_LINE_MAX = 51;
/** Bars lost to the edge fade: about the 24 points the reference fades. */
export const VOICE_LINE_FADE_BARS = 4;
/** Quietest value a bar can hold, so silence still draws the resting line. */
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
 * value there is what draws the resting line.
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
 * The edge fade: the first and last bars dim to nothing, as the reference's
 * gradient does over the outer 24 points. Without it the line ends on a hard
 * wall and reads as a cut-off picture rather than as a living wave.
 */
export function edgeAlpha(index: number, total: number = VOICE_LINE_BARS) {
  const fromLeft = (index + 1) / VOICE_LINE_FADE_BARS;
  const fromRight = (total - index) / VOICE_LINE_FADE_BARS;
  // The reference's gradient runs from solid in the middle to nothing at the
  // edge, so the outermost bar keeps a quarter of its alpha and the fourth one
  // keeps all of it.
  return Math.max(0, Math.min(1, Math.min(fromLeft, fromRight)));
}

/**
 * The value of the bar at `index`, left to right, for the loudness and the
 * recording clock the host has now.
 *
 * A stopped recording rests on the floor everywhere. While it runs, one value
 * lands per tick and the line fills from the right: what was said a moment ago
 * travels left, and the part not yet reached rests on the floor.
 */
export function voiceBarValue(
  index: number,
  level: number,
  elapsed: number,
  active: boolean,
): number {
  if (!active) {
    resetVoiceLine();
    return VOICE_LINE_FLOOR;
  }
  // A second take counts from zero again.
  if (elapsed < sampledAt) resetVoiceLine();
  if (sampledAt < 0 || elapsed - sampledAt >= SAMPLE_MS) {
    sampledAt = elapsed;
    samples.push(voiceValue(level));
    if (samples.length > VOICE_LINE_BARS) samples.shift();
  }
  const padding = VOICE_LINE_BARS - samples.length;
  return index < padding ? VOICE_LINE_FLOOR : samples[index - padding];
}

/**
 * The live microphone: a row of bars that fills the recording compartment and
 * travels as the loudness comes in. This replaced a GPU scope whose every frame
 * went through a shader; plain views need no shader to compile and no second GPU
 * stack to link.
 *
 * The props are getters, not numbers: a component body runs once, so a value
 * handed over as a number would freeze at the first frame. The style bindings
 * below re-read them on every signal change, which is how the line moves.
 */
export function VoiceLine(props: {
  level: () => number;
  elapsed: () => number;
  active: () => boolean;
  colors: ThemeColors;
}) {
  return (
    <View
      class="h-full w-full flex-row items-center"
      style={{ gap: VOICE_LINE_GAP }}
    >
      {Array.from({ length: VOICE_LINE_BARS }, (_, index) => (
        <View
          class="flex-1"
          style={{
            height: barHeight(
              voiceBarValue(
                index,
                props.level(),
                props.elapsed(),
                props.active(),
              ),
            ),
            borderRadius: VOICE_LINE_RADIUS,
            backgroundColor: colorAlpha(
              props.colors.foreground,
              barAlpha(
                voiceBarValue(
                  index,
                  props.level(),
                  props.elapsed(),
                  props.active(),
                ),
              ) * edgeAlpha(index),
            ),
          }}
        />
      ))}
    </View>
  );
}
