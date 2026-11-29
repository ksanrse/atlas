import { View } from "nsh";
import { colorAlpha } from "./chrome";
import type { ThemeColors } from "./themes";

/** Bars in the line: enough to read as a wave, few enough to stay cheap. */
export const VOICE_LINE_BARS = 30;
/** Bar heights inside the recording compartment, in points. */
export const VOICE_LINE_MIN = 3;
export const VOICE_LINE_MAX = 30;
/** How fast the crest travels, in radians per second. */
const TRAVEL = 5.2;

/**
 * The bar heights of the live microphone line, top to bottom of the wave.
 *
 * The loudness comes from the host on the recorder's 0..100 scale and takes the
 * same 0.55 curve the recorded bars use, so a quiet word at 20 still draws half
 * the range instead of hugging the floor. The crest moves with `elapsed`, which
 * is what makes the line look alive while a person speaks at one steady volume.
 */
export function voiceLineBars(
  level: number,
  elapsed: number,
  active: boolean,
): number[] {
  const loudness = active
    ? Math.pow(Math.max(0, Math.min(100, level)) / 100, 0.55)
    : 0;
  const phase = (Math.max(0, elapsed) / 1000) * TRAVEL;
  return Array.from({ length: VOICE_LINE_BARS }, (_, index) => {
    const middle = Math.sin((Math.PI * (index + 0.5)) / VOICE_LINE_BARS);
    const crest = 0.55 + 0.45 * Math.sin(index * 0.5 - phase);
    return VOICE_LINE_MIN + Math.round(loudness * VOICE_LINE_MAX * middle * crest);
  });
}

/**
 * The live microphone: a row of bars that rises with the loudness the host
 * sends and lets a crest travel through while the recording runs. This replaced
 * a GPU scope whose every frame went through a shader; the same picture as
 * plain views needs no shader to compile and no second GPU stack to link.
 */
export function VoiceLine(props: {
  level: number;
  elapsed: number;
  active: boolean;
  colors: ThemeColors;
}) {
  const heights = voiceLineBars(props.level, props.elapsed, props.active);
  return (
    <View
      class="h-full w-full flex-row items-center justify-center"
      style={{ gap: 2 }}
    >
      {heights.map((height, index) => (
        <View
          style={{
            width: 3,
            height,
            borderRadius: 1.5,
            // Brighter at the crest of the bell, so the line reads as one shape.
            backgroundColor: colorAlpha(
              props.colors.foreground,
              0.24 +
                0.6 *
                  Math.sin((Math.PI * (index + 0.5)) / VOICE_LINE_BARS),
            ),
          }}
        />
      ))}
    </View>
  );
}
