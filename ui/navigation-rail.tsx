import { View } from "nsh";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import type { ThemeColors } from "./themes";
import { colorAlpha } from "./chrome";

/// The width of the navigation rail: a narrow icon strip on the far left,
/// narrower than any sidebar row so it reads as a different layer.
export const RAIL_WIDTH = 52;

/// One section of the navigation rail: an icon that switches the sidebar
/// to that section's context.
export type RailItem = {
  id: string;
  icon: GlyphName;
  label: string;
};

/// A single rail button: a square icon plate that highlights when its
/// section is active. No label — the rail is icons only, the sidebar
/// next to it carries the names.
function RailButton(props: {
  item: RailItem;
  active: boolean;
  colors: ThemeColors;
  dark: boolean;
  onPress: () => void;
}) {
  const ink = props.active
    ? props.colors.accent
    : props.colors.muted;
  const bg = props.active
    ? colorAlpha(props.colors.accent, 0.15)
    : "transparent";
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.item.label}
      accessibilityState={{ selected: props.active }}
      desktop={{ windowDrag: false }}
      class="items-center justify-center"
      hoverStyle={{
        backgroundColor: colorAlpha(props.colors.muted, 0.1),
      }}
      style={{
        width: RAIL_WIDTH - 8,
        height: RAIL_WIDTH - 8,
        borderRadius: 10,
        backgroundColor: bg,
        cursor: "pointer",
      }}
    >
      <Glyph name={props.item.icon} size={20} color={ink} />
    </View>
  );
}

/// The navigation rail: a narrow vertical icon strip on the far left edge
/// of the window. Each icon switches the sidebar beside it to that
/// section's context — the rail picks the type, the sidebar lists the
/// pages within it.
export function NavigationRail(props: {
  items: RailItem[];
  footerItems: RailItem[];
  activeId: string;
  colors: ThemeColors;
  dark: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <View
      class="items-center"
      style={{
        width: RAIL_WIDTH,
        paddingTop: 8,
        paddingBottom: 8,
        gap: 4,
        backgroundColor: props.colors.sidebar,
        borderRightWidth: 1,
        borderRightColor: props.colors.border,
      }}
    >
      {/* Top sections */}
      {props.items.map((item) => (
        <RailButton
          item={item}
          active={props.activeId === item.id}
          colors={props.colors}
          dark={props.dark}
          onPress={() => props.onSelect(item.id)}
        />
      ))}

      {/* Spacer pushes footer to the bottom */}
      <View class="flex-1" />

      {/* Footer sections (settings, etc.) */}
      {props.footerItems.map((item) => (
        <RailButton
          item={item}
          active={props.activeId === item.id}
          colors={props.colors}
          dark={props.dark}
          onPress={() => props.onSelect(item.id)}
        />
      ))}
    </View>
  );
}
