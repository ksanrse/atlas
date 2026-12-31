import { Text, View } from "nsh";
import { Tab, Tabs } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import {
  mobileBottomScrim,
  mobileColors,
  mobileDark,
  mobileDockSurface,
  mobileGlassBorder,
} from "./mobile-theme";
import type { MobileTab, MobileTabId } from "./mobile-types";

/// Bottom clearance lists and scrolls leave so content glides cleanly under
/// the floating Liquid Glass dock without being clipped at the end.
export const MOBILE_DOCK_CLEARANCE = 108;

export type DockAction = {
  glyph: GlyphName;
  label: string;
  onPress: () => void;
};

function tabGlyph(tab: MobileTab, selected: boolean): GlyphName {
  if (tab.id === "notes" && selected) return "noteSolid";
  return tab.glyph;
}

/// Floating Liquid Glass bottom navigation bar:
/// - Soft bottom gradient scrim so scrolling items dissolve cleanly underneath
/// - Frosted glass tab capsule (`glassEffect: "regular"`) with native spring
///   `<Tabs>` pill indicator and fixed geometry that never stretches
/// - Permanent right circular interactive glass Quick Capture button with
///   spring press feedback and smooth hide/show slide physics
export function MobileGlassDock(props: {
  tabs: () => MobileTab[];
  active: () => MobileTabId;
  bottomInset: () => number;
  hidden: () => boolean;
  action: () => DockAction;
  onSelect: (id: MobileTabId) => void;
}) {
  return (
    <View
      class="absolute bottom-0 left-0 right-0"
      style={{
        height: Math.max(props.bottomInset(), 8) + 108,
        pointerEvents: props.hidden() ? "none" : "box-none",
        opacity: props.hidden() ? 0 : 1,
        transform: [{ translateY: props.hidden() ? 88 : 0 }],
        transitionProperty: "opacity, transform",
        transitionTimingFunction: "spring(380, 32)",
      }}
    >
      {/* Soft fade scrim under the floating glass bar */}
      <View
        class="absolute bottom-0 left-0 right-0"
        style={{
          height: Math.max(props.bottomInset(), 8) + 104,
          backgroundImage: mobileBottomScrim(),
          pointerEvents: "none",
        }}
      />

      {/* Floating glass row — fixed 2-slot geometry on every tab */}
      <View
        class="absolute left-0 right-0 flex-row items-center justify-center"
        style={{
          bottom: Math.max(props.bottomInset(), 8) + 12,
          paddingLeft: 16,
          paddingRight: 16,
          gap: 10,
          pointerEvents: "box-none",
        }}
      >
        <View
          class="min-w-0 flex-1 overflow-hidden"
          style={{
            maxWidth: 320,
            height: 60,
            borderRadius: 30,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: mobileGlassBorder(),
            backgroundColor: mobileDockSurface(),
            backdropFilter: "blur(24px)",
          }}
        >
          <Tabs
            orientation="horizontal"
            accessibilityLabel="Разделы Атласа"
            class="h-full w-full flex-row items-center"
            style={{ paddingLeft: 5, paddingRight: 5 }}
            indicatorStyle={{
              top: 5,
              bottom: 5,
              left: 5,
              right: 5,
              borderRadius: 25,
              borderCurve: "continuous",
              backgroundColor: colorAlpha(
                mobileColors().foreground,
                mobileDark() ? 0.16 : 0.085,
              ),
            }}
          >
            {props.tabs().map((tab) => {
              const selected = () => props.active() === tab.id;
              return (
                <Tab
                  selected={selected()}
                  accessibilityLabel={tab.label}
                  onPress={() => {
                    if (props.active() === tab.id) return;
                    Haptics.selection();
                    props.onSelect(tab.id);
                  }}
                  class="h-full flex-1 flex-col items-center justify-center"
                  activeStyle={{ transform: [{ scale: 0.93 }], opacity: 0.78 }}
                  style={{
                    gap: 2,
                    cursor: "pointer",
                    transform: [{ scale: selected() ? 1.03 : 0.97 }],
                    transitionProperty: "transform, opacity",
                    transitionTimingFunction: "spring(440, 28)",
                  }}
                >
                  <Glyph
                    name={tabGlyph(tab, selected())}
                    size={19}
                    color={
                      selected()
                        ? mobileColors().foreground
                        : colorAlpha(
                            mobileColors().foreground,
                            mobileDark() ? 0.56 : 0.52,
                          )
                    }
                  />
                  <Text
                    class="truncate text-[10.5px] font-medium"
                    style={{
                      color: selected()
                        ? mobileColors().foreground
                        : colorAlpha(
                            mobileColors().foreground,
                            mobileDark() ? 0.58 : 0.54,
                          ),
                    }}
                  >
                    {tab.label}
                  </Text>
                </Tab>
              );
            })}
          </Tabs>
        </View>

        <View
          onPress={() => {
            Haptics.impact("light");
            props.action().onPress();
          }}
          role="button"
          accessibilityLabel={props.action().label}
          class="shrink-0 items-center justify-center"
          activeStyle={{ transform: [{ scale: 0.9 }], opacity: 0.84 }}
          style={{
            width: 60,
            height: 60,
            borderRadius: 30,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: mobileGlassBorder(),
            backgroundColor: mobileDockSurface(),
            backdropFilter: "blur(24px)",
            transitionProperty: "transform, opacity",
            transitionTimingFunction: "spring(460, 28)",
            cursor: "pointer",
          }}
        >
          <Glyph
            name={props.action().glyph}
            size={21}
            color={mobileColors().foreground}
          />
        </View>
      </View>
    </View>
  );
}
