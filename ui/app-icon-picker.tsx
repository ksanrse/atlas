import { Image, Text, View } from "nsh";
import { appIconChoice, pickAppIcon } from "./app-icon-model";
import type { AppIconChoice } from "./app-icon-model";
import { appIcons } from "./app-icons";
import { interfaceSize } from "./reading-size";
import { SettingsSection } from "./settings";
import type { ThemeColors } from "./themes";

type Look = keyof typeof appIcons;

const ALTERNATES: { choice: AppIconChoice & Look; label: string }[] = [
  { choice: "light", label: "Светлая" },
  { choice: "dark", label: "Тёмная" },
  { choice: "color", label: "Цветная" },
];

/// One choice: its icons on a plate, ringed while it is the one picked.
function Tile(props: {
  colors: ThemeColors;
  choice: AppIconChoice;
  label: string;
  looks: Look[];
  width: number;
}) {
  const selected = () => appIconChoice() === props.choice;
  return (
    <View class="items-center shrink-0" style={{ gap: 7 }}>
      <View
        role="button"
        accessibilityLabel={`Иконка: ${props.label}`}
        accessibilityState={{ selected: selected() }}
        onPress={() => pickAppIcon(props.choice)}
        style={{
          padding: 3,
          borderRadius: 17,
          borderWidth: 2,
          borderColor: selected() ? props.colors.accent : "transparent",
          cursor: "pointer",
        }}
      >
        <View
          class="flex-row items-center justify-center border"
          style={{
            width: props.width,
            height: 70,
            gap: 8,
            borderRadius: 13,
            backgroundColor: props.colors.background,
            borderColor: props.colors.border,
          }}
        >
          {props.looks.map((look) => (
            <Image src={appIcons[look]} style={{ width: 44, height: 44 }} />
          ))}
        </View>
      </View>
      <Text
        style={{
          fontSize: interfaceSize() - 1,
          fontWeight: selected() ? 600 : 400,
          color: selected() ? props.colors.foreground : props.colors.muted,
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

/** The app's icon: the system's adaptive one, or one look that stays. */
export function AppIconSection(props: { colors: ThemeColors }) {
  return (
    <SettingsSection colors={props.colors} title="Иконка приложения">
      <View
        class="flex-row items-start"
        style={{ padding: 14, gap: 8, flexWrap: "wrap" }}
      >
        <Tile
          colors={props.colors}
          choice="dynamic"
          label="Динамическая"
          looks={["light", "dark", "tinted"]}
          width={172}
        />
        {ALTERNATES.map((item) => (
          <Tile
            colors={props.colors}
            choice={item.choice}
            label={item.label}
            looks={[item.choice]}
            width={94}
          />
        ))}
      </View>
    </SettingsSection>
  );
}
