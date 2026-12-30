import { cleanup } from "nsh";
import { Scrollbar } from "nsh/base";
import type { ThemeColors } from "./themes";

/// The weight of a note's plain text: between Inter's regular and its medium.
export const NOTE_WEIGHT = 450;

/// How much of the text's own ink the line under a link takes.
export const LINK_LINE = 0.35;
/// How thick that line is: a pixel over the default, grown downwards.
export const LINK_THICKNESS = 1.5;

/// The note's caret: a step wider than the 1.5 the editor draws by itself, and
/// moved back by half of the difference, so it still stands between letters.
const NOTE_CARET_WIDTH = 2.5;

export const noteCaret = (colors: ThemeColors) => ({
  backgroundColor: colors.accent,
  width: NOTE_CARET_WIDTH,
  marginLeft: -0.5,
  borderRadius: NOTE_CARET_WIDTH / 2,
});

/// The note's editor scrolls itself and has no switch of its own for the bar,
/// so the page takes the bar's look away while a note is open. The headings'
/// rail already says where the reader is.
export function useHiddenScrollbar() {
  Scrollbar.setTheme({
    vertical: { thumbStyle: { opacity: 0 }, style: { width: 0 } },
  });
  cleanup(() => Scrollbar.setTheme(null));
}
