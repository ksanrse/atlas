import { Popover } from "nsh/base";
import { Glyph } from "./glyph";
import { type ViewRef, Text, View, signal, nativeComponent } from "nsh";
import { PageScroll, SectionTitle } from "./kit";
import type { ThemeColors } from "./themes";
import { hoverWash } from "./chrome";
import { interfaceSize } from "./reading-size";

const openSelect = signal<string | null>(null);

/// Imago's own settings switch: geometry, travel, marks and the macOS haptic
/// tick come from the host, the palette from the props below.
const NativeToggle = nativeComponent<
  {
    checked: boolean;
    disabled: boolean;
    label: string;
    accent: string;
    foreground: string;
    surface: string;
  },
  { change: { checked: boolean } }
>("atlas.toggle", {
  props: ["checked", "disabled", "label", "accent", "foreground", "surface"],
  events: ["change"],
});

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
  title: string;
  note?: string;
  children: any;
}) {
  return (
    <View style={{ marginBottom: 22 }}>
      <SectionTitle colors={props.colors}>{props.title}</SectionTitle>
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
        class="rounded-xl border"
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
  leading?: any;
  children?: any;
}) {
  const colors = props.colors;
  const body = (
    <View
      class="flex-row items-center"
      style={{
        gap: 16,
        paddingLeft: 16,
        paddingRight: 16,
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
      style={{ cursor: "pointer" }}
    >
      {body}
    </View>
  );
}

/** A switch: the host's `Toggle`, so the press ticks and the look matches. */
export function Toggle(props: {
  colors: ThemeColors;
  label: string;
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = props.colors;
  // The switch is a host view: it draws at 44.8 x 28.8 and does not
  // report that size to the layout, so the box is reserved here. Without it the
  // row placed the switch on its edge and half of it hung out of the card.
  return (
    <View
      class="shrink-0 items-center justify-center"
      style={{ width: 45, height: 29 }}
    >
      <NativeToggle
        style={{ width: 44.8, height: 28.8 }}
        checked={props.on}
        disabled={!!props.disabled}
        label={props.label}
        accent={colors.accent}
        foreground={colors.foreground}
        surface={colors.card}
        onChange={() => props.onPress()}
      />
    </View>
  );
}

// Read the signal in JSX and at press time. The dev runtime can keep
// the same row mounted across multiple presses.
export function SelectRow(props: {
  id: string;
  colors: ThemeColors;
  title: string;
  description?: string;
  first?: boolean;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onSelect: (value: string) => void;
  disabled?: boolean;
}) {
  const colors = props.colors;
  let anchor: ViewRef | null = null;
  const expanded = () => openSelect() === props.id;
  const wash = hoverWash(darkColors(colors));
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
            height: interfaceSize() + 12,
            opacity: props.disabled ? 0.6 : 1,
            backgroundColor: expanded() ? wash : "transparent",
          }}
        >
          <Text
            style={{
              color: colors.foreground,
              fontWeight: 500,
              fontSize: interfaceSize(),
            }}
          >
            {props.options.find((option) => option.value === props.value)
              ?.label ?? props.value}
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
        width: 164,
        backgroundColor: colors.card,
        borderColor: colors.border,
        boxShadow: darkColors(colors)
          ? "0 5px 14px rgba(0,0,0,0.42)"
          : "0 5px 14px rgba(0,0,0,0.14)",
      }}
    >
      <View accessibilityLabel="Варианты выбора" class="flex-col">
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
              height: interfaceSize() + 15,
              cursor: "pointer",
            }}
          >
            <Text
              class="flex-1"
              style={{ color: colors.foreground, fontSize: interfaceSize() }}
            >
              {option.label}
            </Text>
            {option.value === props.value ? (
              <Glyph name="check" size={14} color={colors.foreground} />
            ) : null}
          </View>
        ))}
      </View>
    </Popover>
  );
}

/** A key binding, drawn as the chip a user presses to rebind it. */ export function KeyChip(props: {
  colors: ThemeColors;
  label: string;
  accessibilityLabel?: string;
  onPress?: () => void;
  muted?: boolean;
}) {
  const colors = props.colors;
  const pressable = !!props.onPress;
  return (
    <View
      onPress={pressable ? props.onPress : undefined}
      role={pressable ? "button" : undefined}
      accessibilityLabel={pressable ? props.accessibilityLabel : undefined}
      class="shrink-0 flex-row items-center justify-center rounded-md border"
      hoverStyle={
        pressable
          ? { backgroundColor: hoverWash(darkColors(colors)) }
          : undefined
      }
      style={{
        height: interfaceSize() + 15,
        paddingLeft: 9,
        paddingRight: 9,
        backgroundColor: colors.background,
        borderColor: colors.border,
        cursor: pressable ? "pointer" : "default",
      }}
    >
      <Text
        style={{
          color: props.muted ? colors.muted : colors.accent,
          fontSize: interfaceSize() - 1,
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}
