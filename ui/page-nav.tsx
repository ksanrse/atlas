import { View } from "nsh";
import { hoverWash, pageNavLeft, titlebarControlTop } from "./chrome";
import { Glyph } from "./glyph";
import type { ThemeColors } from "./themes";

/// The arrows at the page's top left: the note's three dots, mirrored. Same
/// square, same glyph, same air to the sheet's corner.
const BUTTON = 24;

export function PageNav(props: {
  colors: ThemeColors;
  dark: boolean;
  railOffset: number;
  can(step: -1 | 1): boolean;
  onWalk(step: -1 | 1): void;
}) {
  const arrow = (step: -1 | 1) => (
    <View
      onPress={() => props.onWalk(step)}
      role="button"
      accessibilityLabel={
        step < 0 ? "Предыдущая страница" : "Следующая страница"
      }
      accessibilityState={{ disabled: !props.can(step) }}
      desktop={{ windowDrag: false }}
      class="items-center justify-center"
      hoverStyle={{
        backgroundColor: props.can(step) ? hoverWash(props.dark) : undefined,
      }}
      style={{
        width: BUTTON,
        height: BUTTON,
        borderRadius: BUTTON / 2,
        opacity: props.can(step) ? 1 : 0.35,
        cursor: props.can(step) ? "pointer" : "default",
      }}
    >
      <Glyph
        name={step < 0 ? "arrowLeft" : "arrowRight"}
        size={16}
        color={props.colors.muted}
      />
    </View>
  );
  return (
    <View
      testID="page-nav"
      class="flex-row"
      style={{
        position: "fixed",
        // Over the window's own band, which drags the window.
        zIndex: 26,
        top: titlebarControlTop(BUTTON),
        left: pageNavLeft(props.railOffset),
      }}
    >
      {arrow(-1)}
      {arrow(1)}
    </View>
  );
}
