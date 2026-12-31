import { Text, View } from "nsh";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { Glyph } from "./glyph";
import {
  mobileColors,
  mobileDark,
  mobileHairline,
  paletteKey,
  setPaletteKey,
} from "./mobile-theme";
import { previewThemes } from "./themes";

/// Side-by-side miniature workspace preview cards for Atlas's palettes
/// (`MonoAtlas` and `Mundus`), rendered live in the active light/dark mode.
export function MobilePalettePicker() {
  return (
    <View class="flex-row" style={{ gap: 10 }}>
      {previewThemes.map((item) => {
        const selected = () => paletteKey() === item.key;
        const swatch = () => (mobileDark() ? item.dark : item.light);
        return (
          <View
            onPress={() => {
              Haptics.selection();
              setPaletteKey(item.key);
            }}
            role="button"
            accessibilityLabel={`Палитра ${item.name}`}
            class="min-w-0 flex-1 overflow-hidden"
            activeStyle={{ opacity: 0.85 }}
            style={{
              borderRadius: 10,
              borderWidth: selected() ? 1.5 : 1,
              borderColor: selected()
                ? mobileColors().accent
                : mobileHairline(),
              backgroundColor: swatch().background,
              cursor: "pointer",
            }}
          >
            <View
              class="flex-row"
              style={{
                height: 44,
                borderBottomWidth: 1,
                borderColor: colorAlpha(swatch().foreground, 0.08),
              }}
            >
              <View
                style={{
                  width: 24,
                  backgroundColor: swatch().sidebar,
                  padding: 6,
                  gap: 4,
                }}
              >
                <View
                  style={{
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: swatch().accent,
                  }}
                />
                <View
                  style={{
                    height: 3,
                    borderRadius: 1.5,
                    backgroundColor: colorAlpha(swatch().muted, 0.45),
                  }}
                />
                <View
                  style={{
                    height: 3,
                    borderRadius: 1.5,
                    backgroundColor: colorAlpha(swatch().muted, 0.3),
                  }}
                />
              </View>
              <View
                class="flex-1 justify-center"
                style={{ paddingLeft: 8, paddingRight: 8, gap: 4 }}
              >
                <View
                  style={{
                    width: "55%",
                    height: 5,
                    borderRadius: 2.5,
                    backgroundColor: colorAlpha(swatch().foreground, 0.75),
                  }}
                />
                <View
                  style={{
                    width: "80%",
                    height: 3.5,
                    borderRadius: 2,
                    backgroundColor: colorAlpha(swatch().muted, 0.4),
                  }}
                />
              </View>
            </View>
            <View
              class="flex-row items-center"
              style={{
                paddingLeft: 10,
                paddingRight: 8,
                paddingTop: 7,
                paddingBottom: 7,
                gap: 6,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: swatch().accent,
                }}
              />
              <Text
                class="min-w-0 flex-1 truncate text-[13px] font-medium"
                style={{ color: swatch().foreground }}
              >
                {item.name}
              </Text>
              {selected() && (
                <Glyph name="check" size={13} color={mobileColors().accent} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}
