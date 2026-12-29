import { View, Text, signal } from "nsh";
import { colorAlpha, mixHex } from "./chrome";
import { Glyph } from "./glyph";
import { interfaceSize } from "./reading-size";
import { chooseLayout, currentLayout, type Layout } from "./interface-layout";
import { accentMark, type ThemeColors } from "./themes";

const choices = [
  ["rail", "Rail"],
  ["spaces", "Circles"],
  ["palette", "Palette"],
] as const;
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
  // Read on every use: a body constant would keep the palette the card was
  // mounted with, and a new theme would leave the previews behind.
  const c = () => props.colors;
  const active = () => currentLayout() === props.mode;
  const ink = (amount: number) =>
    mixHex(c().background, c().foreground, amount);
  const marker = () => (active() ? colorAlpha(c().accent, 0.44) : ink(0.16));
  return (
    <View
      role="radio"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: active(), selected: active() }}
      onPress={() => chooseLayout(props.mode)}
      class="relative items-center rounded-lg border"
      hoverStyle={{ borderColor: c().muted }}
      style={{
        width: 128,
        flexShrink: 0,
        backgroundColor: c().background,
        borderColor: c().border,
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
          {props.mode === "rail" ? (
            <View class="h-full flex-col">
              {/* Top titlebar strip */}
              <View style={{ height: 9 }} />
              <View
                class="min-h-0 flex-1 flex-row"
                style={{ paddingRight: 3, paddingBottom: 3 }}
              >
                {/* Narrow icon rail */}
                <View
                  class="h-full items-center"
                  style={{
                    width: 16,
                    paddingTop: 2,
                    gap: 3,
                  }}
                >
                  {[0, 1, 2, 3].map((i) => (
                    <View
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 2.5,
                        backgroundColor: i === 0 ? marker() : ink(0.15),
                      }}
                    />
                  ))}
                </View>
                {/* Unified desktop card containing sidebar + content */}
                <View
                  class="min-h-0 flex-1 flex-row overflow-hidden rounded border"
                  style={{
                    backgroundColor: c().background,
                    borderColor: ink(0.16),
                  }}
                >
                  <View
                    class="h-full border-r"
                    style={{
                      width: "44%",
                      padding: 3,
                      gap: 2.5,
                      borderColor: ink(0.12),
                    }}
                  >
                    {[1, 2, 3].map((i) => (
                      <View
                        class="flex-row items-center rounded-sm"
                        style={{
                          height: 7,
                          gap: 2,
                          paddingLeft: 2,
                          backgroundColor: i === 1 ? marker() : "transparent",
                        }}
                      >
                        <View
                          style={{
                            width: 3.5,
                            height: 3.5,
                            borderRadius: 1,
                            backgroundColor: ink(0.23),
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
                    ))}
                  </View>
                </View>
              </View>
            </View>
          ) : props.mode === "spaces" ? (
            /* spaces: Arc-style */
            <View class="h-full">
              {/* Spaces row at top */}
              <View
                class="flex-row border-b"
                style={{
                  gap: 4,
                  padding: 4,
                  borderColor: ink(0.1),
                }}
              >
                {[0, 1, 2].map((i) => (
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: i === 0 ? marker() : ink(0.15),
                      borderWidth: i === 0 ? 1.5 : 0,
                      borderColor: marker(),
                    }}
                  />
                ))}
              </View>
              {/* Sidebar below spaces */}
              <View
                class="h-full border-r"
                style={{
                  width: "43%",
                  padding: 4,
                  gap: 3,
                  borderColor: ink(0.1),
                }}
              >
                {[1, 2, 3].map((i) => (
                  <View
                    class="flex-row items-center rounded-sm"
                    style={{
                      height: 8,
                      gap: 3,
                      paddingLeft: 2,
                      backgroundColor: i === 1 ? marker() : "transparent",
                    }}
                  >
                    <View
                      style={{
                        width: 4,
                        height: 4,
                        borderRadius: 1,
                        backgroundColor: ink(0.23),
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
                ))}
              </View>
            </View>
          ) : (
            /* palette: clean sidebar + command palette overlay */
            <View class="h-full flex-row">
              <View
                class="h-full border-r"
                style={{
                  width: "40%",
                  padding: 4,
                  gap: 3,
                  borderColor: ink(0.1),
                }}
              >
                <View class="flex-row items-center justify-between">
                  <View
                    style={{
                      width: 10,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: ink(0.18),
                    }}
                  />
                  <View
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 2.5,
                      backgroundColor: marker(),
                    }}
                  />
                </View>
                {[1, 2, 3].map((i) => (
                  <View
                    style={{
                      width: i % 2 ? "65%" : "80%",
                      height: 3,
                      borderRadius: 1.5,
                      backgroundColor: ink(0.16),
                    }}
                  />
                ))}
              </View>
              <View class="flex-1 items-center justify-center p-2">
                <View
                  class="w-full rounded border"
                  style={{
                    height: 24,
                    padding: 3,
                    gap: 3,
                    backgroundColor: c().card,
                    borderColor: marker(),
                  }}
                >
                  <View
                    style={{
                      width: "60%",
                      height: 3,
                      borderRadius: 1.5,
                      backgroundColor: marker(),
                    }}
                  />
                  <View class="flex-row" style={{ gap: 2 }}>
                    {[0, 1, 2, 3].map((i) => (
                      <View
                        style={{
                          flex: 1,
                          height: 6,
                          borderRadius: 2,
                          backgroundColor: i === 0 ? marker() : ink(0.16),
                        }}
                      />
                    ))}
                  </View>
                </View>
              </View>
            </View>
          )}
        </View>
        <View
          class="absolute left-0 right-0"
          style={{
            top: 28,
            height: 38,
            backgroundImage: `linear-gradient(180deg, ${colorAlpha(c().background, 0)} 0%, ${c().background} 65%)`,
          }}
        />
      </View>
      <Text
        style={{
          fontSize: 14,
          lineHeight: 16,
          fontWeight: 500,
          textAlign: "center",
          color: active() ? c().foreground : c().muted,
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
          borderColor: c().background,
          backgroundColor: c().accent,
          opacity: active() ? 1 : 0,
          pointerEvents: "none",
        }}
      >
        <Glyph name="check" size={12} color={accentMark(c().accent)} />
      </View>
    </View>
  );
}

export function LayoutPicker(props: { colors: ThemeColors }) {
  const narrow = signal(false);
  return (
    <View
      onLayout={(e) => {
        const next = e.bounds.size.width < 620;
        if (narrow() !== next) narrow.set(next);
      }}
      style={{
        padding: 18,
        gap: 16,
        flexDirection: narrow() ? "column" : "row",
      }}
    >
      <View
        class="min-w-0"
        style={{ flexGrow: 1, flexBasis: narrow() ? "auto" : 0 }}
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
      </View>
      <View
        class="flex-row flex-wrap"
        style={{ gap: 10, width: narrow() ? "100%" : 406 }}
      >
        {choices.map(([mode, label]) => (
          <LayoutCard mode={mode} label={label} colors={props.colors} />
        ))}
      </View>
    </View>
  );
}
