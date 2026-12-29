import { Popover, Switch } from "nsh/base";
import { Glyph } from "./glyph";
import { type ViewRef, Scroll, Text, View, signal } from "nsh";
import { PageScroll, SectionTitle } from "./kit";
import type { ThemeColors } from "./themes";
import { hoverWash, mixHex } from "./chrome";
import { interfaceSize } from "./reading-size";

const openSelect = signal<string | null>(null);
/// How many options a popup shows before it scrolls.
const VISIBLE_OPTIONS = 12;

/// Settings primitives: a page column, a group of rows and a drop-down. They
/// wear the shared parts' tokens (`SectionTitle`, colors, hover wash) so a
/// screen that uses them matches the rest of the app; the switch is the host's
/// own, through `atlas.toggle`.

/** Whether the palette paints on a dark background, for the hover wash. */
export function darkColors(colors: ThemeColors) {
  const n = Number.parseInt(colors.background.replace("#", ""), 16);
  if (Number.isNaN(n)) return true;
  const y =
    (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  return y < 128;
}

/** The scrolling page every settings screen opens with: one column, centered. */
export function SettingsPage(props: { colors: ThemeColors; children: any }) {
  return (
    <PageScroll colors={props.colors}>
      <View class="mx-auto w-full max-w-[660px]">{props.children}</View>
    </PageScroll>
  );
}

/** A titled group of rows: the rounded card a settings page is built from. */
export function SettingsSection(props: {
  colors: ThemeColors;
  title?: string;
  note?: string;
  children: any;
}) {
  return (
    <View style={{ marginBottom: 22 }}>
      {props.title && (
        <SectionTitle colors={props.colors}>{props.title}</SectionTitle>
      )}
      {props.note ? (
        <Text
          style={{
            marginBottom: 8,
            color: props.colors.muted,
            fontSize: interfaceSize() - 1,
            lineHeight: interfaceSize() + 4,
          }}
        >
          {props.note}
        </Text>
      ) : null}
      <View
        class="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: props.colors.card,
          borderColor: props.colors.border,
        }}
      >
        {props.children}
      </View>
    </View>
  );
}

/**
 * One line of a group: a label, an optional description, and the control on
 * the right. `first` drops the divider the row above would draw.
 */
export function SettingsRow(props: {
  colors: ThemeColors;
  title: string;
  description?: string;
  first?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  flush?: boolean;
  leading?: any;
  children?: any;
}) {
  const colors = props.colors;
  const body = (
    <View
      class="flex-row items-center"
      style={{
        gap: 16,
        paddingHorizontal: props.flush ? 0 : 16,
        paddingTop: 13,
        paddingBottom: 13,
        borderTopWidth: props.first ? 0 : 1,
        borderColor: colors.border,
      }}
    >
      {props.leading}
      <View class="min-w-0 flex-1">
        <Text
          style={{
            color: colors.foreground,
            fontSize: interfaceSize(),
            fontWeight: 500,
            lineHeight: interfaceSize() + 7,
          }}
        >
          {props.title}
        </Text>
        {props.description ? (
          <Text
            style={{
              color: colors.muted,
              fontSize: interfaceSize() - 1,
              lineHeight: interfaceSize() + 4,
              marginTop: 3,
            }}
          >
            {props.description}
          </Text>
        ) : null}
      </View>
      {props.children}
    </View>
  );
  if (!props.onPress) return body;
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.accessibilityLabel ?? props.title}
      hoverStyle={{ backgroundColor: hoverWash(darkColors(colors)) }}
      style={{ cursor: "pointer", borderRadius: 10 }}
    >
      {body}
    </View>
  );
}

/** The settings switch: the same pill `atlas.toggle` drew, on `nsh/base`'s
 * `Switch` (presses, keyboard, focus, disabled state and accessibility). */
const SWITCH_WIDTH = 44.8;
export const SWITCH_HEIGHT = 28.8;
export const SWITCH_TRACK = 20.8;
const SWITCH_INSET = 1.6;
const SWITCH_THUMB = 24;

export function Toggle(props: {
  colors: ThemeColors;
  label: string;
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = props.colors;
  const dark = darkColors(colors);
  const trackOn = dark
    ? mixHex(colors.accent, "#000000", 0.14)
    : mixHex(colors.accent, "#ffffff", 0.1);
  const trackOff = mixHex(colors.card, colors.foreground, dark ? 0.18 : 0.1);
  const borderOn = mixHex(trackOn, "#ffffff", 0.12);
  const borderOff = mixHex(trackOff, colors.foreground, 0.08);
  const thumb = dark ? mixHex(colors.card, "#ffffff", 0.96) : "#ffffff";
  const thumbBorder = mixHex(thumb, "#000000", dark ? 0.1 : 0.08);
  const at = () => (props.on ? 1 : 0);
  const blend = (from: string, to: string) => mixHex(from, to, at());
  return (
    <Switch
      checked={props.on}
      disabled={!!props.disabled}
      testID={`toggle:${props.label}`}
      accessibilityLabel={props.label}
      style={{
        width: SWITCH_WIDTH,
        height: SWITCH_HEIGHT,
        flexShrink: 0,
        cursor: props.disabled ? "default" : "pointer",
        opacity: props.disabled ? 0.5 : 1,
      }}
      trackStyle={{
        position: "absolute",
        left: 0,
        top: (SWITCH_HEIGHT - SWITCH_TRACK) / 2,
        width: SWITCH_WIDTH,
        height: SWITCH_TRACK,
        borderRadius: 999,
        borderWidth: 1,
        backgroundColor: blend(trackOff, trackOn),
        borderColor: blend(borderOff, borderOn),
        transitionProperty: "background-color, border-color",
        transitionDuration: "220ms",
        transitionTimingFunction: "cubic-bezier(0.33, 1, 0.68, 1)",
      }}
      thumbStyle={{
        position: "absolute",
        left: SWITCH_INSET,
        transform: [
          {
            translateX: (SWITCH_WIDTH - SWITCH_THUMB - 2 * SWITCH_INSET) * at(),
          },
        ],
        top: SWITCH_INSET,
        width: SWITCH_THUMB,
        height: SWITCH_TRACK - 2 * SWITCH_INSET,
        borderRadius: 999,
        borderWidth: 1,
        backgroundColor: thumb,
        borderColor: thumbBorder,
        transitionProperty: "transform",
        transitionDuration: "220ms",
        transitionTimingFunction: "cubic-bezier(0.33, 1, 0.68, 1)",
      }}
      onChange={() => props.onPress()}
    />
  );
}

// Read the signal in JSX and at press time. The dev runtime can keep
// the same row mounted across multiple presses.

/** The palette strip: the same swatches on the closed row and in the open list. */
function SwatchStrip(props: { swatches: string[]; colors: ThemeColors }) {
  return (
    <View
      class="flex-row overflow-hidden rounded-sm"
      style={{
        width: 92,
        height: 10,
        borderWidth: 1,
        borderColor: props.colors.border,
      }}
    >
      {props.swatches.map((swatch) => (
        <View class="flex-1" style={{ backgroundColor: swatch }} />
      ))}
    </View>
  );
}

export function SelectRow(props: {
  flush?: boolean;
  id: string;
  colors: ThemeColors;
  title: string;
  description?: string;
  first?: boolean;
  label: string;
  value: string;
  options: { value: string; label: string; swatches?: string[] }[];
  onSelect: (value: string) => void;
  disabled?: boolean;
}) {
  const colors = props.colors;
  let anchor: ViewRef | null = null;
  const expanded = () => openSelect() === props.id;
  const wash = hoverWash(darkColors(colors));
  const current = props.options.find((option) => option.value === props.value);
  const optionHeight = () => interfaceSize() + 15;
  /// Where the list opens: the chosen option in the middle of it.
  const chosenOffset = () => {
    const index = props.options.findIndex(
      (option) => option.value === props.value,
    );
    const last = Math.max(0, props.options.length - VISIBLE_OPTIONS);
    const first = Math.min(last, index - Math.floor(VISIBLE_OPTIONS / 2));
    return Math.max(0, first) * optionHeight();
  };
  const row = (
    <View
      role="button"
      accessibilityLabel={props.title}
      accessibilityState={{ disabled: !!props.disabled }}
      style={{ cursor: props.disabled ? "default" : "pointer" }}
    >
      <SettingsRow
        colors={colors}
        title={props.title}
        description={props.description}
        first={props.first}
        flush={props.flush}
      >
        <View
          ref={(node) => {
            anchor = node;
          }}
          accessibilityLabel={props.label}
          class="flex-row items-center rounded-md"
          hoverStyle={props.disabled ? undefined : { backgroundColor: wash }}
          style={{
            gap: 8,
            paddingHorizontal: 8,
            // A flush row sits on a card's own padding (a modal), so the
            // control's pill hangs back out over it and its text ends on the
            // line the fields above it end on.
            marginRight: props.flush ? -8 : 0,
            height: interfaceSize() + 12,
            opacity: props.disabled ? 0.6 : 1,
            backgroundColor: expanded() ? wash : "transparent",
          }}
        >
          {current?.swatches ? (
            <SwatchStrip swatches={current.swatches} colors={colors} />
          ) : null}
          <Text
            style={{
              color: colors.foreground,
              fontWeight: 500,
              fontSize: interfaceSize(),
            }}
          >
            {current?.label ?? props.value}
          </Text>
          <View
            style={{ transform: [{ rotate: expanded() ? "-90deg" : "90deg" }] }}
          >
            <Glyph name="arrowRight" size={11} color={colors.muted} />
          </View>
        </View>
      </SettingsRow>
    </View>
  );
  if (props.disabled) return row;
  return (
    <Popover
      trigger={row}
      anchor={expanded() ? anchor : undefined}
      open={expanded()}
      onOpenChange={({ open }: { open: boolean }) => {
        if (open || expanded()) openSelect.set(open ? props.id : null);
      }}
      placement="bottom"
      align="end"
      offset={4}
      margin={8}
      popupClass="rounded-lg border p-1"
      popupStyle={{
        width: props.options.some((option) => option.swatches) ? 300 : 164,
        backgroundColor: colors.card,
        borderColor: colors.border,
        boxShadow: darkColors(colors)
          ? "0 5px 14px rgba(0,0,0,0.42)"
          : "0 5px 14px rgba(0,0,0,0.14)",
      }}
    >
      <Scroll
        accessibilityLabel="Варианты выбора"
        // A long list (the themes) scrolls inside the popup and opens on the
        // chosen option instead of running off the window.
        style={{ maxHeight: optionHeight() * VISIBLE_OPTIONS }}
        contentOffset={{ y: chosenOffset() }}
        scrollbar={props.options.length > VISIBLE_OPTIONS}
      >
        {props.options.map((option) => (
          <View
            onPress={() => {
              openSelect.set(null);
              props.onSelect(option.value);
            }}
            role="option"
            accessibilityState={{ selected: option.value === props.value }}
            class="flex-row items-center gap-2 rounded-md px-2"
            hoverStyle={{ backgroundColor: wash }}
            style={{
              backgroundColor:
                option.value === props.value ? wash : "transparent",
              height: optionHeight(),
              cursor: "pointer",
            }}
          >
            <View style={{ width: 14, alignItems: "center" }}>
              {option.value === props.value ? (
                <Glyph name="check" size={14} color={colors.foreground} />
              ) : null}
            </View>
            {option.swatches ? (
              <SwatchStrip swatches={option.swatches} colors={colors} />
            ) : null}
            <Text
              class="min-w-0 flex-1 truncate"
              style={{ color: colors.foreground, fontSize: interfaceSize() }}
            >
              {option.label}
            </Text>
          </View>
        ))}
      </Scroll>
    </Popover>
  );
}
