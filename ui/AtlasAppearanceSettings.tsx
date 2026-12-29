import { Text, View } from "nsh";
import type { Appearance, AtlasTheme } from "./state";
import type { ThemeColors } from "./themes";
import { interfaceSize } from "./reading-size";
import { codeSize, textSize, setReadingSize } from "./reading-size";
import { propertyView, setPropertyView } from "./note-properties-model";
import type { PropertyView } from "./note-properties-model";
import { SelectRow, SettingsSection } from "./settings";
import { AppIconSection } from "./app-icon-picker";
import { canPickAppIcon } from "./app-icon-model";

const themeModes: { value: Appearance["settings"]["mode"]; label: string }[] = [
  { value: "system", label: "Система" },
  { value: "light", label: "Светлая" },
  { value: "dark", label: "Тёмная" },
];
const propertyViews: { value: PropertyView; label: string }[] = [
  { value: "line", label: "В строку" },
  { value: "list", label: "Списком" },
];
const fontSizes = [13, 14, 15, 16, 17, 18];

export function AtlasAppearanceSettings(props: {
  appearance: () => Appearance | undefined;
  editable: () => boolean;
  colors: () => ThemeColors;
  themes: () => AtlasTheme[];
  onPatch: (patch: Record<string, unknown>) => void;
}) {
  const appearance = () => props.appearance();
  const settings = () => appearance()?.settings;
  const colors = () => props.colors();
  const canEdit = () => props.editable() || !appearance()?.policy.following;
  const patch = (values: Record<string, unknown>) => {
    if (canEdit() && appearance()) props.onPatch(values);
  };

  if (!settings() || !appearance())
    return (
      <View class="px-7 pt-4">
        <Text style={{ color: colors().muted, fontSize: interfaceSize() }}>
          Загружаем настройки внешнего вида…
        </Text>
      </View>
    );
  const current = () => settings()!;

  return (
    <View>
      <SettingsSection colors={colors()} title="Цветовая схема">
        {SelectRow({
          id: "theme-mode",
          colors: colors(),
          title: "Тема",
          label: "Выбрать тему",
          first: true,
          disabled: !canEdit(),
          value: current().mode,
          options: themeModes,
          onSelect: (mode) => patch({ mode }),
        })}
        {SelectRow({
          id: "theme-palette",
          colors: colors(),
          title: "Оформление",
          label: "Выбрать оформление",
          disabled: !canEdit(),
          value: (() => {
            const key =
              current().mode === "light"
                ? current().light_theme
                : current().dark_theme;
            // A key an older build stored (cobalt-foundry) resolves to
            // MonoAtlas — the palette it named — so the row shows its name.
            return props.themes().some((theme) => theme.key === key)
              ? key
              : "monoatlas";
          })(),
          options: props.themes().map((theme) => {
            // The stripe previews the palette the way OpenCode Rune does:
            // ground, sidebar, card, accent and ink of the current appearance.
            const palette =
              current().mode === "light" ? theme.light : theme.dark;
            return {
              value: theme.key,
              label: theme.name,
              swatches: [
                palette.background,
                palette.sidebar,
                palette.card,
                palette.accent,
                palette.foreground,
              ],
            };
          }),
          onSelect: (key) => patch({ light_theme: key, dark_theme: key }),
        })}
      </SettingsSection>

      {canPickAppIcon() && <AppIconSection colors={colors()} />}

      <SettingsSection colors={colors()} title="Размер текста">
        {SelectRow({
          id: "font-size",
          colors: colors(),
          title: "Интерфейс",
          first: true,
          label: "Выбрать размер текста",
          disabled: !canEdit(),
          value: String(current().font_size),
          options: [...new Set([...fontSizes, current().font_size])]
            .sort((a, b) => a - b)
            .map((size) => ({ value: String(size), label: `${size} px` })),
          onSelect: (value) => patch({ font_size: Number(value) }),
        })}
        {(
          [
            ["text", "Текст заметок и дневника", textSize],
            ["code", "Код в заметках", codeSize],
          ] as const
        ).map(([kind, label, size]) =>
          SelectRow({
            id: `reading-${kind}`,
            colors: colors(),
            title: label,
            label,
            value: String(size()),
            options: [12, 14, 16, 18, 20, 22, 24].map((px) => ({
              value: String(px),
              label: `${px} px`,
            })),
            onSelect: (value) => setReadingSize(kind, Number(value)),
          }),
        )}
      </SettingsSection>

      <SettingsSection colors={colors()} title="Заметки">
        {SelectRow({
          id: "note-properties",
          colors: colors(),
          title: "Вид свойств",
          label: "Выбрать вид свойств заметки",
          first: true,
          value: propertyView(),
          options: propertyViews,
          onSelect: (view) => setPropertyView(view as PropertyView),
        })}
      </SettingsSection>
    </View>
  );
}
