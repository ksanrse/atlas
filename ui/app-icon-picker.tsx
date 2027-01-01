import { colorScheme, Image, Text, View } from "nsh";
import {
  appIconChoice,
  iconModes,
  iconPalettes,
  iconPreview,
  pickAppIcon,
} from "./app-icon-model";
import { interfaceSize } from "./reading-size";
import { SettingsSection } from "./settings";
import type { ThemeColors } from "./themes";

function Tile(props: {
  colors: ThemeColors;
  label: string;
  group: string;
  selected: boolean;
  image: string;
  secondImage?: string;
  onPress: () => void;
}) {
  return (
    <View
      class="items-center shrink-0"
      role="button"
      accessibilityLabel={`${props.group}: ${props.label}`}
      accessibilityState={{ selected: props.selected }}
      onPress={props.onPress}
      style={{ gap: 6, cursor: "pointer" }}
    >
      <View
        class="flex-row items-center justify-center"
        style={{
          width: props.secondImage ? 124 : 84,
          height: 68,
          gap: 8,
          borderRadius: 15,
          borderWidth: 2,
          backgroundColor: props.colors.background,
          borderColor: props.selected
            ? props.colors.accent
            : props.colors.border,
        }}
      >
        <Image src={props.image} style={{ width: 44, height: 44 }} />
        {props.secondImage && (
          <Image src={props.secondImage} style={{ width: 44, height: 44 }} />
        )}
      </View>
      <Text
        style={{
          fontSize: interfaceSize() - 1,
          fontWeight: props.selected ? 600 : 400,
          color: props.selected ? props.colors.foreground : props.colors.muted,
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

export function AppIconSection(props: { colors: ThemeColors }) {
  return (
    <SettingsSection colors={props.colors} title="Иконка приложения">
      <View style={{ padding: 14, gap: 14 }}>
        <View
          class="flex-row items-start"
          style={{ gap: 10, flexWrap: "wrap" }}
        >
          {(Object.keys(iconModes) as (keyof typeof iconModes)[]).map(
            (mode) => (
              <Tile
                colors={props.colors}
                group="Иконка"
                label={iconModes[mode]}
                selected={appIconChoice().mode === mode}
                image={iconPreview(appIconChoice().palette, mode)}
                secondImage={
                  mode === "dynamic"
                    ? iconPreview(appIconChoice().palette, mode, true)
                    : undefined
                }
                onPress={() => pickAppIcon({ mode })}
              />
            ),
          )}
        </View>
        <Text style={{ color: props.colors.muted, fontSize: interfaceSize() }}>
          Палитра
        </Text>
        <View
          class="flex-row items-start"
          style={{ gap: 10, flexWrap: "wrap" }}
        >
          {iconPalettes.map((palette) => (
            <Tile
              colors={props.colors}
              group="Палитра"
              label={palette}
              selected={appIconChoice().palette === palette}
              image={iconPreview(
                palette,
                appIconChoice().mode,
                colorScheme() === "dark",
              )}
              onPress={() => pickAppIcon({ palette })}
            />
          ))}
        </View>
      </View>
    </SettingsSection>
  );
}
