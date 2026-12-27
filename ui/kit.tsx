import { Scroll, Text, View } from "nsh";
import { mixHex } from "./chrome";
import type { ThemeColors } from "./themes";
import { interfaceSize } from "./reading-size";

/// The parts every screen draws the same way. They came from the shared
/// `imago-nsh` kit Atlas used to build on; the app keeps them here so the look
/// is its own to change, and a screen that reaches for a button, a dialog, a
/// page column or a section title finds one definition.

/// A pressable label: a bordered box that takes the accent when it is the
/// selected choice of a set.
export function Button(props: {
  label: string;
  colors: ThemeColors;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  style?: Record<string, unknown>;
  /// The plate under the pointer, for a button whose border is its own edge:
  /// a footer's ghost step and its accent one lift when the pointer is over
  /// them, as every other pressable plate of the app does.
  hoverStyle?: Record<string, unknown>;
  textColor?: string;
  primary?: boolean;
}) {
  const pillFill = () =>
    props.selected
      ? props.colors.accent
      : mixHex(props.colors.card, props.colors.foreground, 0.08);
  const pillHover = () =>
    props.selected
      ? { opacity: 0.9 }
      : {
          backgroundColor: mixHex(
            props.colors.card,
            props.colors.foreground,
            0.14,
          ),
        };
  return (
    <View
      onPress={props.disabled ? undefined : props.onPress}
      hoverStyle={
        props.disabled
          ? undefined
          : (props.hoverStyle ?? (props.compact ? pillHover() : undefined))
      }
      role="button"
      accessibilityLabel={props.primary ? props.label : undefined}
      accessibilityState={{
        selected: !!props.selected,
        disabled: !!props.disabled,
      }}
      class={
        props.compact
          ? `items-center justify-center rounded-full ${props.className ?? ""}`
          : `rounded-md border px-3 py-2 ${props.className ?? ""}`
      }
      style={
        props.compact
          ? {
              height: 28,
              paddingHorizontal: 13,
              backgroundColor: pillFill(),
              cursor: props.disabled ? "default" : "pointer",
              opacity: props.disabled ? 0.5 : 1,
              ...props.style,
            }
          : {
              backgroundColor: props.selected
                ? props.colors.card
                : props.colors.background,
              borderColor: props.selected
                ? props.colors.accent
                : props.colors.border,
              opacity: props.disabled ? 0.5 : 1,
              ...props.style,
            }
      }
    >
      <Text
        class={props.compact ? "text-[13px]" : "text-[15px]"}
        style={{
          fontWeight: props.primary ? 600 : props.compact ? 500 : 400,
          color:
            props.textColor ??
            (props.compact
              ? props.selected
                ? "#ffffff"
                : props.colors.foreground
              : props.selected
                ? props.colors.foreground
                : props.colors.muted),
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

/// A dimmed page over everything with one card in the middle, for a short
/// question the app asks before it writes.
export function Dialog(props: {
  title: string;
  colors: ThemeColors;
  children: any;
}) {
  return (
    <View class="absolute inset-0 items-center justify-center bg-[#00000080] px-4">
      <View
        class="w-full max-w-[440px] rounded-xl border p-4"
        style={{
          borderColor: props.colors.border,
          backgroundColor: props.colors.card,
        }}
      >
        <Text
          class="mb-3 text-[16px]"
          style={{ color: props.colors.foreground }}
        >
          {props.title}
        </Text>
        {props.children}
      </View>
    </View>
  );
}

/// The quiet line that names a group of rows.
export function SectionTitle(props: { children: string; colors: ThemeColors }) {
  return (
    <Text
      style={{
        marginBottom: 12,
        color: props.colors.foreground,
        fontSize: interfaceSize() - 1,
        fontWeight: 600,
        lineHeight: interfaceSize() + 6,
      }}
    >
      {props.children}
    </Text>
  );
}

/// A full-height page that scrolls: the column a settings screen lives in. No
/// scroll bar: a page is read from its own top, and a thumb hanging over the
/// card's edge is one mark too many. The wheel, the keys and the trackpad
/// still scroll it.
export function PageScroll(props: { colors: ThemeColors; children: any }) {
  return (
    <Scroll
      scrollbar={false}
      class="min-h-0 flex-1 px-7 pt-4 pb-8"
      style={{ backgroundColor: props.colors.background }}
    >
      {props.children}
    </Scroll>
  );
}
