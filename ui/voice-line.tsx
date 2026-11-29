import { signal, View } from "nsh";
import { colorAlpha } from "./chrome";
import type { ThemeColors } from "./themes";

/**
 * The line follows the `Waveform` component from ElevenLabs' UI kit, drawn with
 * views instead of a canvas: bars four points wide with two between them,
 * rounded ends, growing out of the middle, quiet ones dimmer than loud ones,
 * the newest value on the right and both edges faded out.
 */
export const VOICE_LINE_BARS = 110;
/** Bar heights in points, as the reference sets them. */
export const VOICE_LINE_GAP = 2;
export const VOICE_LINE_RADIUS = 2;
export const VOICE_LINE_MIN = 4;
export const VOICE_LINE_MAX = 51;
/** Bars lost to the edge fade: about the 24 points the reference fades. */
export const VOICE_LINE_FADE_BARS = 4;
/** Quietest value a bar can hold, so silence still draws the resting line. */
export const VOICE_LINE_FLOOR = 0.05;

/**
 * The clock of the line.
 *
 * The host sends one loudness value every 60 ms, and drawing only when it lands
 * gives ten jumps a second: the line looks like a low frame rate rather than
 * like a wave. So the line keeps its own clock at forty steps a second and
 * slides between the samples it has, which is what the reference's
 * `requestAnimationFrame` loop does on its canvas. The step divides the 100 ms
 * of a bar evenly: an uneven step lands mid-bar and jumps the rest twice.
 */
const STEP_MS = 25;

/** The clock's step, for tests that have to run it by hand. */
export function voiceLineStepMs() {
  return STEP_MS;
}
/** One bar per 100 ms: at five points a bar that is fifty points a second. */
const SAMPLE_MS = 100;
/** Room for the whole line plus the sample the right edge is blending into. */
const CAPACITY = 240;

/**
 * Milliseconds since this take started. It is a signal, not a plain number, so
 * a style binding that reads it is redrawn on every step; a read hidden inside
 * a helper function is not enough to make the drawing follow the clock.
 */
const clock = signal(0);

/** The samples this take holds, by ordinal. */
let ring: number[] = new Array<number>(CAPACITY).fill(VOICE_LINE_FLOOR);
let newest = -1;

/** The component hands its getters over once, so the clock can read the take. */
let readLevel: () => number = () => 0;
let readActive: () => boolean = () => false;
let spinning = false;

/** Forgets the take: a new recording starts from an empty line. */
export function resetVoiceLine() {
  clock.set(0);
  newest = -1;
  ring = new Array<number>(CAPACITY).fill(VOICE_LINE_FLOOR);
}

function wrap(ordinal: number) {
  return ((ordinal % CAPACITY) + CAPACITY) % CAPACITY;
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

/**
 * Quiet bars are barely there and loud ones stay short of solid: the line is a
 * background for the timer and the stop button, not the loudest thing on screen.
 */
export function barAlpha(value: number): number {
  return 0.3 + value * 0.45;
}

/**
 * The edge fade: the first and last bars dim to nothing, as the reference's
 * gradient does over the outer 24 points. Without it the line ends on a hard
 * wall and reads as a cut-off picture rather than as a living wave.
 */
export function edgeAlpha(index: number, total: number = VOICE_LINE_BARS) {
  const fromLeft = (index + 1) / VOICE_LINE_FADE_BARS;
  const fromRight = (total - index) / VOICE_LINE_FADE_BARS;
  return Math.max(0, Math.min(1, Math.min(fromLeft, fromRight)));
}

/** One step of the clock: a stopped take rests, a running one stores its value. */
export function voiceLineStep(level: number, active: boolean) {
  if (!active) {
    if (newest >= 0 || clock() > 0) resetVoiceLine();
    return;
  }
  clock.set(clock() + STEP_MS);
  const ordinal = Math.floor(clock() / SAMPLE_MS);
  while (newest < ordinal) {
    newest += 1;
    ring[wrap(newest)] = voiceValue(level);
  }
}

function sampleAt(ordinal: number) {
  if (newest < 0) return VOICE_LINE_FLOOR;
  // Past the newest sample the line holds it: the wave enters on the right at
  // the loudness the microphone has now, and slides left as the next one lands.
  if (ordinal >= newest) return ring[wrap(newest)];
  if (ordinal < newest - CAPACITY + 1) return VOICE_LINE_FLOOR;
  return ring[wrap(ordinal)];
}

/** The clock as it stands now, in milliseconds of the take. */
export function voiceLineClock() {
  return clock();
}

/**
 * The bar at `index`, left to right, at `at` milliseconds of the take.
 *
 * A bar stands on the 100 ms grid of the samples, so most of the time it sits
 * between two of them: the line slides smoothly instead of jumping a whole bar.
 * The caller passes the clock, so the binding that draws the bar reads the
 * signal itself and is redrawn with it.
 */
export function voiceBarValue(index: number, at: number): number {
  const position = at / SAMPLE_MS - (VOICE_LINE_BARS - 1 - index);
  const whole = Math.floor(position);
  const blend = position - whole;
  const before = sampleAt(whole);
  const after = sampleAt(whole + 1);
  return before + (after - before) * blend;
}

function startSpin() {
  if (spinning) return;
  spinning = true;
  setInterval(() => {
    voiceLineStep(readLevel(), readActive());
  }, STEP_MS);
}

/**
 * The live microphone: a row of bars that fills the recording compartment and
 * travels as the loudness comes in. This replaced a GPU scope whose every frame
 * went through a shader; plain views need no shader to compile and no second GPU
 * stack to link.
 *
 * The props are getters, not numbers: a component body runs once, so a value
 * handed over as a number would freeze at the first frame. The style bindings
 * below re-read the clock on every change, which is how the line moves.
 */
export function VoiceLine(props: {
  level: () => number;
  active: () => boolean;
  colors: ThemeColors;
}) {
  readLevel = props.level;
  readActive = props.active;
  startSpin();
  return (
    <View
      class="h-full w-full flex-row items-center"
      style={{ gap: VOICE_LINE_GAP }}
    >
      {Array.from({ length: VOICE_LINE_BARS }, (_, index) => (
        <View
          class="flex-1"
          style={{
            height: barHeight(voiceBarValue(index, clock())),
            borderRadius: VOICE_LINE_RADIUS,
            backgroundColor: colorAlpha(
              props.colors.foreground,
              barAlpha(voiceBarValue(index, clock())) * edgeAlpha(index),
            ),
          }}
        />
      ))}
    </View>
  );
}
