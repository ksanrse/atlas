import type { WheelEvent } from "nsh";

/// Two fingers across the touchpad walk the pages: to the left is back, to the
/// right is forward, as the arrows point. nsh gives a stream of steps without
/// phases, the system's own glide after the fingers among them, so where one
/// swipe ends is read from the stream itself.

/// How far the fingers go before it is a swipe.
const REACH = 80;
/// A swipe goes across: a scroll that drifts sideways is still a scroll.
const ACROSS = 2;
/// A stream quiet for this long is over, ms.
const QUIET = 150;
/// The glide has all but died, and a step this much longer is a new push.
const STILL = 4;
const PUSH = 10;

type Wheel = Pick<WheelEvent, "delta" | "deltaMode">;

export function createSwipe(
  walk: (step: -1 | 1) => void,
  now: () => number = Date.now,
) {
  let x = 0;
  let y = 0;
  let last = -Infinity;
  /// The swipe has walked: the rest of it is its glide, whose shortest step so
  /// far this is.
  let glide: number | null = null;
  return (event: Wheel) => {
    // A mouse wheel turned with Shift is not a gesture.
    if (event.deltaMode !== "points") return;
    const at = now();
    const step = Math.abs(event.delta.x);
    const pushed = glide !== null && glide < STILL && step > glide + PUSH;
    if (at - last > QUIET || pushed) {
      x = 0;
      y = 0;
      glide = null;
    }
    last = at;
    if (glide !== null) {
      glide = Math.min(glide, step);
      return;
    }
    x += event.delta.x;
    y += event.delta.y;
    if (Math.abs(x) < REACH || Math.abs(x) < Math.abs(y) * ACROSS) return;
    glide = step;
    // The page follows the fingers, so a swipe to the left scrolls right.
    walk(x > 0 ? -1 : 1);
  };
}

let swipe: ((event: Wheel) => void) | null = null;

export function bindSwipe(walk: (step: -1 | 1) => void) {
  swipe = createSwipe(walk);
}

/// For a view that listens to the wheel itself: nsh tells the nearest listener
/// only, and the window's own would not hear of it.
export const swipeWheel = (event: Wheel) => swipe?.(event);
