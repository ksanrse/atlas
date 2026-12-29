import {
  createAnimatedValue,
  effect,
  reduceMotion,
  untracked,
  View,
} from "nsh";
import { Switch } from "nsh/base";
import { mixHex } from "./chrome";
import { darkColors } from "./settings";
import type { ThemeColors } from "./themes";

const WIDTH = 44;
export const TOGGLE_HEIGHT = 22;
const BORDER = 1;
/// Between the track's border and the thumb, the same on every side.
const INSET = 1;
const THUMB_WIDTH = 24;
const THUMB_HEIGHT = TOGGLE_HEIGHT - 2 * (BORDER + INSET);
const TRAVEL = WIDTH - 2 * (BORDER + INSET) - THUMB_WIDTH;
/// How much wider a held thumb gets, away from the end it rests at.
const HELD = 4;
/// How far ahead of the hand a flick carries the thumb, in seconds.
const FLICK = 0.1;
const SPRING = { stiffness: 520, damping: 32 };

/// The app's switch, on `nsh/base`'s `Switch` (presses, keyboard, focus,
/// disabled state and accessibility). The thumb can be dragged as well: the
/// track's colour goes with it, and let go it springs to the nearer end.
export function Toggle(props: {
  colors: ThemeColors;
  label: string;
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const end = () => (props.on ? TRAVEL : 0);
  const x = createAnimatedValue(untracked(end));
  const held = createAnimatedValue(0);
  const settle = (velocity = 0) => {
    const to = untracked(end);
    if (untracked(reduceMotion)) x.set(to);
    else x.spring(to, { ...SPRING, velocity });
  };
  const hold = (on: boolean) => {
    if (untracked(reduceMotion)) held.set(0);
    else held.spring(on ? 1 : 0, SPRING);
  };
  effect(() => {
    end();
    settle();
  });
  const look = () => {
    const { accent, card, foreground } = props.colors;
    const dark = darkColors(props.colors);
    const on = mixHex(accent, dark ? "#000000" : "#ffffff", dark ? 0.14 : 0.1);
    const off = mixHex(card, foreground, dark ? 0.18 : 0.1);
    const thumb = dark ? mixHex(card, "#ffffff", 0.96) : "#ffffff";
    return {
      track: [off, on],
      border: [mixHex(off, foreground, 0.08), mixHex(on, "#ffffff", 0.12)],
      thumb,
      thumbBorder: mixHex(thumb, "#000000", dark ? 0.1 : 0.08),
    };
  };
  const inputRange = [0, TRAVEL];
  const along = (outputRange: string[]) =>
    x.interpolate({ inputRange, outputRange });
  const place = x.interpolate({ inputRange, outputRange: [0, TRAVEL] });
  // It widens from its middle: this keeps its outer edge where it was.
  const lean = x.interpolate({
    inputRange,
    outputRange: [HELD / 2, -HELD / 2],
  });
  return (
    <View
      class="shrink-0"
      pan={props.disabled ? undefined : { x }}
      panActivation={{ activeOffsetX: 3 }}
      onTouchStart={() => !props.disabled && hold(true)}
      onTouchEnd={() => hold(false)}
      onTouchCancel={() => hold(false)}
      onPanEnd={(event) => {
        hold(false);
        const at = event.value?.x ?? untracked(end);
        const speed = event.velocity.x;
        // The hand may be far past the track; the thumb is at its end.
        x.set(Math.min(Math.max(at, 0), TRAVEL));
        const on = at + speed * FLICK > TRAVEL / 2;
        if (on !== untracked(() => props.on)) props.onPress();
        settle(speed);
      }}
    >
      <Switch
        checked={props.on}
        disabled={!!props.disabled}
        testID={`toggle:${props.label}`}
        accessibilityLabel={props.label}
        onChange={() => props.onPress()}
        style={{
          width: WIDTH,
          height: TOGGLE_HEIGHT,
          cursor: props.disabled ? "default" : "pointer",
          opacity: props.disabled ? 0.5 : 1,
        }}
        trackStyle={{
          width: WIDTH,
          height: TOGGLE_HEIGHT,
          borderRadius: TOGGLE_HEIGHT / 2,
          borderWidth: BORDER,
          backgroundColor: along(look().track),
          borderColor: along(look().border),
        }}
        thumbStyle={{
          position: "absolute",
          left: INSET,
          top: INSET,
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          borderRadius: THUMB_HEIGHT / 2,
          borderWidth: 1,
          backgroundColor: look().thumb,
          borderColor: look().thumbBorder,
          transform: [
            {
              translateX: place.add(held.mul(lean)),
            },
            {
              scaleX: held.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1 + HELD / THUMB_WIDTH],
              }),
            },
          ],
        }}
      />
    </View>
  );
}
