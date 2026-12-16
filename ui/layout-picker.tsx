import { View, Text, signal } from "nsh";
import { colorAlpha, mixHex } from "./chrome";
import { Glyph } from "./glyph";
import { interfaceSize } from "./reading-size";
import { chooseLayout, currentLayout, type Layout } from "./interface-layout";
import { accentMark, type ThemeColors } from "./themes";

const choices = [
  ["top", "Вкладки сверху"],
  ["side", "Вкладки сбоку"],
  ["inbox", "Входящие"],
] as const;
// `as const` keeps the durations and the easing as literals: nsh types them as
// `${number}ms` and the easing keywords, and a plain `string` no longer fits.
const fade = {
  transitionProperty: "opacity",
  transitionDuration: "120ms",
  transitionTimingFunction: "ease",
} as const;

function LayoutCard(props: {
  mode: Layout;
  label: string;
  colors: ThemeColors;
}) {
  const c = props.colors;
  const active = () => currentLayout() === props.mode;
  const ink = (amount: number) => mixHex(c.background, c.foreground, amount);
  const marker = () => (active() ? colorAlpha(c.accent, 0.44) : ink(0.16));
  const inbox = props.mode === "inbox";
  return (
    <View
      role="radio"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: active(), selected: active() }}
      onPress={() => chooseLayout(props.mode)}
      class="relative items-center rounded-lg border"
      hoverStyle={{ borderColor: c.muted }}
      style={{
        width: 128,
        flexShrink: 0,
        backgroundColor: c.background,
        borderColor: c.border,
        cursor: "pointer",
        paddingBottom: 8,
      }}
    >
      <View
        accessibilityElementsHidden
        class="w-full"
        style={{ height: 51, pointerEvents: "none" }}
      >
        <View
          class="absolute overflow-hidden rounded-md border"
          style={{
            ...fade,
            left: 9,
            right: 9,
            top: 9,
            height: 56,
            backgroundColor: ink(0.035),
            borderColor: ink(0.1),
            opacity: active() ? 1 : 0.45,
          }}
        >
          {props.mode === "top" ? (
            <View
              class="flex-row border-b"
              style={{ gap: 3, padding: 4, borderColor: ink(0.14) }}
            >
              {[0, 1, 2].map((i) => (
                <View
                  class="flex-1 rounded-sm"
                  style={{
                    height: 8,
                    backgroundColor: i === 0 ? marker() : ink(0.1),
                  }}
                />
              ))}
              <View style={{ width: 15 }} />
            </View>
          ) : (
            <View
              class="h-full border-r"
              style={{
                width: inbox ? "52%" : "43%",
                padding: 4,
                gap: 3,
                borderColor: ink(0.1),
              }}
            >
              {(inbox ? [0, 1, 2, 3, 4, 5] : [1, 2, 3]).map((i) =>
                inbox && i % 3 === 0 ? (
                  <View
                    style={{
                      height: 2,
                      width: "46%",
                      backgroundColor: ink(0.28),
                    }}
                  />
                ) : (
                  <View
                    class="flex-row items-center rounded-sm"
                    style={{
                      height: inbox ? 5 : 8,
                      gap: 3,
                      paddingLeft: 2,
                      backgroundColor:
                        !inbox && i === 2 ? marker() : "transparent",
                    }}
                  >
                    <View
                      style={{
                        width: 4,
                        height: 4,
                        borderRadius: inbox ? 2 : 1,
                        backgroundColor: inbox ? marker() : ink(0.23),
                      }}
                    />
                    <View
                      style={{
                        width: i % 2 ? "55%" : "70%",
                        height: 2,
                        backgroundColor: ink(0.2),
                      }}
                    />
                  </View>
                ),
              )}
            </View>
          )}
        </View>
        <View
          class="absolute left-0 right-0"
          style={{
            top: 28,
            height: 38,
            backgroundImage: `linear-gradient(180deg, ${colorAlpha(c.background, 0)} 0%, ${c.background} 65%)`,
          }}
        />
      </View>
      <Text
        style={{
          fontSize: 12,
          lineHeight: 16,
          fontWeight: 500,
          textAlign: "center",
          color: active() ? c.foreground : c.muted,
        }}
      >
        {props.label}
      </Text>
      <View
        class="absolute rounded-lg"
        style={{
          ...fade,
          top: -1,
          left: -1,
          right: -1,
          bottom: -1,
          borderWidth: 2,
          borderColor: ink(0.28),
          opacity: active() ? 1 : 0,
          pointerEvents: "none",
        }}
      />
      <View
        class="absolute items-center justify-center"
        style={{
          ...fade,
          top: 3,
          right: 3,
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: 2,
          borderColor: c.background,
          backgroundColor: c.accent,
          opacity: active() ? 1 : 0,
          pointerEvents: "none",
        }}
      >
        <Glyph name="check" size={12} color={accentMark(c.accent)} />
      </View>
    </View>
  );
}

export function LayoutPicker(props: { colors: ThemeColors }) {
  const narrow = signal(false);
  return (
    <View
      onLayout={(e) => narrow.set(e.bounds.size.width < 620)}
      style={{
        padding: 18,
        gap: 16,
        flexDirection: narrow() ? "column" : "row",
      }}
    >
      <View
        class="min-w-0"
        style={{ flexGrow: 1, flexBasis: narrow() ? "auto" : 0, gap: 4 }}
      >
        <Text
          style={{
            color: props.colors.foreground,
            fontSize: interfaceSize(),
            fontWeight: 500,
          }}
        >
          Макет интерфейса
        </Text>
        <Text
          style={{
            color: props.colors.muted,
            fontSize: interfaceSize() - 1,
            lineHeight: interfaceSize() + 5,
          }}
        >
          Выберите, как переключаться между страницами и заметками.
        </Text>
      </View>
      <View
        class="flex-row flex-wrap"
        style={{ gap: 10, width: narrow() ? "100%" : 404 }}
      >
        {choices.map(([mode, label]) => (
          <LayoutCard mode={mode} label={label} colors={props.colors} />
        ))}
      </View>
    </View>
  );
}
