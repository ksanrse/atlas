import { View } from "nsh";
import {
  colorAlpha,
  noteBarInWindowBand,
  pageTopInset,
  TITLEBAR_HEIGHT,
  titlebarControlTop,
} from "./chrome";
import type { ThemeColors } from "./themes";

/// The height of a page's own bar, and how far under it the page's tone still
/// covers what is there: it fades out before it reaches a button.
export const PAGE_BAR_HEIGHT = 40;
export const PAGE_BAR_FADE = 20;

/// Where a control of `size` starts: on the window's own line where the sheet
/// runs up to the window's top, in the middle of the bar where the sheet
/// starts below it.
export const barControlTop = (size: number) =>
  noteBarInWindowBand()
    ? titlebarControlTop(size) - pageTopInset() - 1
    : (PAGE_BAR_HEIGHT - size) / 2;

/// The page's own tone, solid behind the controls and gone below them, and the
/// part of the window's band that moves the window.
export function PageBarGround(props: { colors: ThemeColors }) {
  return (
    <>
      <View
        class="absolute inset-0"
        style={{
          pointerEvents: "none",
          backgroundImage: `linear-gradient(180deg, ${props.colors.background} 0%, ${props.colors.background} 62%, ${colorAlpha(props.colors.background, 0)} 100%)`,
        }}
      />
      {noteBarInWindowBand() && (
        <View
          class="absolute left-0 right-0 top-0"
          desktop={{ windowDrag: true }}
          style={{ height: TITLEBAR_HEIGHT - pageTopInset() }}
        />
      )}
    </>
  );
}
