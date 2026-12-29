import {
  computed,
  LayoutAnimation,
  reduceMotion,
  signal,
  Text,
  View,
} from "nsh";
import { Input } from "nsh/base";
import {
  colorAlpha,
  hoverWash,
  noteBarInWindowBand,
  noteBarTrailing,
  pageNavRoom,
  pageTopInset,
  TITLEBAR_HEIGHT,
  titlebarControlTop,
} from "./chrome";
import { Glyph } from "./glyph";
import { type NativeMenuItem, popupNativeMenu } from "./native-menu";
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
const NAME_CLEARANCE = 144;
const NAME_MAX = 420;
const NAME_PAD = 8;
const NAME_ROLL_MS = 260;
const FIELD_GROW_MS = 200;

/// How far the open note is scrolled, whichever of its two layouts it is in.
export const noteScrollY = signal(0);
const renaming = signal(false);
const draft = signal("");

/// The next change of the name's width is walked, not jumped: a width is
/// layout, which a style's transition does not move.
function growField() {
  if (reduceMotion()) return;
  LayoutAnimation.configureNext({
    duration: FIELD_GROW_MS,
    update: { type: "easeOut", duration: FIELD_GROW_MS },
  });
}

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
  /// What the three dots offer for the note.
  menu: () => NativeMenuItem[];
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
  // A name on its way out is still the one that was read: the note opened in
  // its place has another, and it is not in the bar yet.
  let lastName = "";
  const shownName = computed(() => {
    if (named()) lastName = noteLabel(props.title());
    return lastName;
  });
  const lineWidth = signal(0);
  const nameWidth = signal(0);
  const plateInset = () =>
    renaming() ? 0 : Math.max(0, (lineWidth() - nameWidth()) / 2);
  const startRename = () => {
    growField();
    draft.set(props.title());
    renaming.set(true);
  };
  const endRename = () => {
    growField();
    renaming.set(false);
  };
  const commit = () => {
    if (!renaming()) return;
    endRename();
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
      {/* The name rolls up into the line as the big one goes under the bar, and
          back down as it returns: the line is a window it moves through. */}
      <View
        class="absolute left-0 right-0 overflow-hidden"
        style={{
          top: top(BUTTON_SIZE),
          height: BUTTON_SIZE,
          pointerEvents: named() ? "box-none" : "none",
        }}
      >
        <View
          class="h-full flex-row items-center justify-center"
          style={{
            paddingLeft: Math.max(NAME_CLEARANCE, pageNavRoom() + 8),
            paddingRight: Math.max(NAME_CLEARANCE, pageNavRoom() + 8),
            pointerEvents: "box-none",
            opacity: named() ? 1 : 0,
            transform: [{ translateY: named() ? 0 : BUTTON_SIZE }],
            transitionProperty: "transform, opacity",
            transitionDuration: reduceMotion() ? "0ms" : `${NAME_ROLL_MS}ms`,
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {/* The plate grows to both sides behind the name. The name and its
              field stand in the same middle, apart from the plate, so the
              letters do not move while it grows. */}
          <View
            class="relative h-full flex-row items-center justify-center"
            onLayout={(event) => lineWidth.set(event.bounds.size.width)}
            style={{
              flex: 1,
              maxWidth: NAME_MAX,
              pointerEvents: "box-none",
            }}
          >
            <View
              onPress={() => {
                if (!renaming()) startRename();
              }}
              role={named() && !renaming() ? "button" : undefined}
              accessibilityLabel={
                named() && !renaming() ? "Переименовать заметку" : undefined
              }
              desktop={{ windowDrag: false }}
              testID="note-name-plate"
              class="absolute top-0 bottom-0"
              hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
              style={{
                left: plateInset(),
                right: plateInset(),
                borderRadius: 6,
                backgroundColor: renaming()
                  ? hoverWash(props.dark)
                  : colorAlpha(props.colors.foreground, 0),
                transitionProperty: "background-color",
                transitionDuration: `${FIELD_GROW_MS}ms`,
                cursor: renaming() ? "text" : "pointer",
              }}
            />
            {renaming() ? (
              <Input
                value={draft()}
                onChange={(event) => draft.set(event.value)}
                onSubmit={commit}
                // Escape reaches the field as a key press, just before it gives
                // the focus up: closing here leaves the blur nothing to save.
                onKeyPress={(event) => {
                  if (event.key === "Escape") endRename();
                }}
                onBlur={commit}
                autoFocus
                selectTextOnFocus
                accessibilityLabel="Новое название заметки"
                style={{
                  flex: 1,
                  height: BUTTON_SIZE,
                  paddingLeft: NAME_PAD,
                  paddingRight: NAME_PAD,
                  borderWidth: 0,
                  backgroundColor: "transparent",
                  color: props.colors.foreground,
                  caretColor: props.colors.accent,
                  fontSize: secondarySize(),
                  fontWeight: 500,
                  textAlign: "center",
                }}
              />
            ) : (
              <View
                class="min-w-0"
                onLayout={(event) => nameWidth.set(event.bounds.size.width)}
                style={{
                  paddingLeft: NAME_PAD,
                  paddingRight: NAME_PAD,
                  pointerEvents: "none",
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
                  {shownName()}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
      <View
        class="absolute flex-row items-center"
        style={{
          top: top(BUTTON_SIZE),
          right: noteBarTrailing(top(BUTTON_SIZE)),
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
            popupNativeMenu(props.menu(), event.pagePosition);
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
