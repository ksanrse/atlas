import { computed, signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import { Menu } from "nsh/desktop";
import {
  colorAlpha,
  hoverWash,
  noteBarInWindowBand,
  noteBarTrailing,
  pageTopInset,
  TITLEBAR_HEIGHT,
  titlebarControlTop,
} from "./chrome";
import { Glyph } from "./glyph";
import { secondarySize } from "./reading-size";
import { noteLabel } from "./state";
import type { ThemeColors } from "./themes";

/// The bar's own height, and how far under it the page's tone still covers the
/// text: a line that scrolls up fades out before it reaches a button.
export const NOTE_BAR_HEIGHT = 40;
const NOTE_BAR_FADE = 20;
/// The sidebar's own buttons: a square of 24 with a 16 glyph.
const BUTTON_SIZE = 24;
const GLYPH_SIZE = 16;
/// The name keeps clear of the window's controls on both sides, so it stays in
/// the middle of the sheet whichever side they are on.
const NAME_CLEARANCE = 130;
const NAME_MAX = 420;

/// How far the open note is scrolled, whichever of its two layouts it is in.
export const noteScrollY = signal(0);
const renaming = signal(false);
const draft = signal("");

/// A note opened anew starts at its top with nobody renaming it.
export function resetNoteBar() {
  noteScrollY.set(0);
  renaming.set(false);
}

/// The big name's last line is under the bar: from here the small one stands
/// in for it.
export function nameIsAway(scrollY: number, top: number, height: number) {
  return scrollY > 0 && scrollY >= top + height - NOTE_BAR_HEIGHT;
}

export function NoteTitlebar(props: {
  title: () => string;
  /// Where the big name stands in the scrolled page.
  nameTop: () => number;
  nameHeight: () => number;
  status: () => string | null;
  colors: ThemeColors;
  dark: boolean;
  onRename: (title: string) => void;
  onExportPdf: () => void;
  onExportMarkdown: () => void;
  onDelete: () => void;
  /// A press on the bar's empty part, where the bar is the window's own band.
  onDrag?: (clicks: number) => void;
}) {
  const named = computed(
    () =>
      renaming() ||
      nameIsAway(noteScrollY(), props.nameTop(), props.nameHeight()),
  );
  // On the window's own line where the sheet runs up to the window's top, in
  // the middle of the bar where the sheet starts below it.
  const top = (size: number) =>
    noteBarInWindowBand()
      ? titlebarControlTop(size) - pageTopInset() - 1
      : (NOTE_BAR_HEIGHT - size) / 2;
  const commit = () => {
    if (!renaming()) return;
    renaming.set(false);
    const next = draft().trim();
    if (next !== props.title().trim()) props.onRename(next);
  };
  return (
    <View
      testID="note-titlebar"
      class="absolute left-0 right-0 top-0"
      style={{
        height: NOTE_BAR_HEIGHT + NOTE_BAR_FADE,
        zIndex: 5,
        pointerEvents: "box-none",
      }}
    >
      {/* The page's own tone, solid behind the controls and gone below them:
          over an empty page it is the page, and only a text that comes up
          under it shows that it is there. */}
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
          style={{ height: TITLEBAR_HEIGHT - pageTopInset() }}
          onPressDown={(event) => props.onDrag?.(event?.clickCount ?? 1)}
        />
      )}
      <View
        class="absolute left-0 right-0 flex-row items-center justify-center"
        style={{
          top: top(BUTTON_SIZE),
          height: BUTTON_SIZE,
          paddingLeft: NAME_CLEARANCE,
          paddingRight: NAME_CLEARANCE,
          pointerEvents: "box-none",
        }}
      >
        {renaming() ? (
          <Input
            value={draft()}
            onChange={(event) => draft.set(event.value)}
            onSubmit={commit}
            // Escape reaches the field as a key press, just before it gives the
            // focus up: closing here leaves the blur nothing to save.
            onKeyPress={(event) => {
              if (event.key === "Escape") renaming.set(false);
            }}
            onBlur={commit}
            autoFocus
            selectTextOnFocus
            accessibilityLabel="Новое название заметки"
            style={{
              flex: 1,
              maxWidth: NAME_MAX,
              height: BUTTON_SIZE,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 6,
              borderWidth: 0,
              backgroundColor: hoverWash(props.dark),
              color: props.colors.foreground,
              fontSize: secondarySize(),
              textAlign: "center",
            }}
          />
        ) : named() ? (
          <View
            onPress={() => {
              draft.set(props.title());
              renaming.set(true);
            }}
            role="button"
            accessibilityLabel="Переименовать заметку"
            desktop={{ windowDrag: false }}
            class="items-center justify-center"
            hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
            style={{
              maxWidth: NAME_MAX,
              minWidth: 0,
              flexShrink: 1,
              height: BUTTON_SIZE,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            <Text
              class="min-w-0 truncate"
              style={{
                color: props.colors.foreground,
                fontSize: secondarySize(),
                fontWeight: 500,
              }}
            >
              {noteLabel(props.title())}
            </Text>
          </View>
        ) : null}
      </View>
      <View
        class="absolute flex-row items-center"
        style={{
          top: top(BUTTON_SIZE),
          right: noteBarTrailing(),
          height: BUTTON_SIZE,
          gap: 8,
          pointerEvents: "box-none",
        }}
      >
        {props.status() && (
          <Text style={{ color: props.colors.muted, fontSize: 13 }}>
            {props.status()}
          </Text>
        )}
        <View
          onPress={(event) => {
            void Menu.popup(
              [
                { label: "Экспорт в PDF…", onSelect: props.onExportPdf },
                {
                  label: "Экспорт в Markdown…",
                  onSelect: props.onExportMarkdown,
                },
                { type: "separator" },
                { label: "Удалить заметку", onSelect: props.onDelete },
              ],
              event.pagePosition,
            );
          }}
          role="button"
          accessibilityLabel="Действия с заметкой"
          desktop={{ windowDrag: false }}
          class="items-center justify-center"
          hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
          style={{
            width: BUTTON_SIZE,
            height: BUTTON_SIZE,
            borderRadius: BUTTON_SIZE / 2,
            cursor: "pointer",
          }}
        >
          <Glyph name="more" size={GLYPH_SIZE} color={props.colors.muted} />
        </View>
      </View>
    </View>
  );
}
