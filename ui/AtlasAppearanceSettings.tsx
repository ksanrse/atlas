import { Text, View, keymap } from "nsh";
import type { Appearance } from "./state";
import { SectionTitle } from "./kit";
import type { ThemeColors } from "./themes";
import { interfaceSize } from "./reading-size";
import { codeSize, textSize, setReadingSize } from "./reading-size";
import {
  KeyChip,
  SelectRow,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "./settings";
import { previewThemes } from "./themes";
import { setTabsShown, tabsShown } from "./tabs-shown";

type ShortcutName = "sidebar" | "create" | "search" | "reload";

const modePreviews: { value: Appearance["settings"]["mode"]; label: string }[] =
  [
    { value: "system", label: "Система" },
    { value: "light", label: "Светлая" },
    { value: "dark", label: "Тёмная" },
  ];
const fontSizes = [12, 13, 14, 15, 16, 18];

export function AtlasAppearanceSettings(props: {
  appearance: () => Appearance | undefined;
  editable: () => boolean;
  colors: () => ThemeColors;
  shortcuts: Record<ShortcutName, string>;
  onPatch: (patch: Record<string, unknown>) => void;
  onChangeShortcut: (name: ShortcutName) => void;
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

  const modePalette = (mode: Appearance["settings"]["mode"]) => {
    if (mode === "system") return colors();
    const theme = previewThemes[0];
    return mode === "dark" ? theme.dark : theme.light;
  };
  const modeCard = (mode: {
    value: Appearance["settings"]["mode"];
    label: string;
  }) => {
    const palette = () => modePalette(mode.value);
    const selected = current().mode === mode.value;
    return (
      <View
        onPress={() => patch({ mode: mode.value })}
        role="button"
        accessibilityLabel={mode.label}
        accessibilityState={{ selected, disabled: !canEdit() }}
        class="min-w-0 flex-1"
        hoverStyle={{ opacity: canEdit() ? 0.85 : 0.65 }}
        style={{
          opacity: canEdit() ? 1 : 0.65,
          cursor: canEdit() ? "pointer" : "default",
        }}
      >
        <View
          class="items-center justify-center overflow-hidden rounded-lg border p-2.5"
          style={{
            height: 104,
            borderColor: selected ? colors().accent : palette().border,
            backgroundColor: palette().background,
          }}
        >
          <View
            class="h-full w-full flex-row overflow-hidden rounded-md border"
            style={{
              borderColor: palette().border,
              backgroundColor: palette().card,
            }}
          >
            <View
              class="w-1/3 gap-2 border-r p-2"
              style={{ borderColor: palette().border }}
            >
              <View
                class="h-2 rounded"
                style={{ backgroundColor: palette().accent }}
              />
              <View
                class="h-1.5 rounded"
                style={{ backgroundColor: palette().muted }}
              />
              <View
                class="h-1.5 rounded"
                style={{ backgroundColor: palette().border }}
              />
            </View>
            <View class="flex-1 gap-2 p-2">
              <View
                class="h-2 w-1/2 rounded"
                style={{ backgroundColor: palette().muted }}
              />
              <View
                class="h-6 rounded"
                style={{ backgroundColor: palette().background }}
              />
              <View
                class="h-1.5 w-2/3 rounded"
                style={{ backgroundColor: palette().border }}
              />
            </View>
          </View>
        </View>
        <Text
          class="mt-1.5 text-center"
          style={{
            color: selected ? colors().accent : colors().muted,
            fontSize: interfaceSize() - 1,
          }}
        >
          {mode.label}
        </Text>
      </View>
    );
  };

  return (
    <View>
      <SectionTitle colors={colors()}>Тема</SectionTitle>
      <View class="mb-5 flex-row gap-3">{modePreviews.map(modeCard)}</View>

      <SettingsSection colors={colors()} title="Окно">
        <SettingsRow
          colors={colors()}
          title="Вкладки сверху"
          description="Полоса открытых страниц в строке заголовка."
          first
          onPress={() => setTabsShown(!tabsShown())}
        >
          <Toggle
            colors={colors()}
            label="Показывать вкладки сверху"
            on={tabsShown()}
            onPress={() => setTabsShown(!tabsShown())}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection colors={colors()} title="Размер текста">
        {SelectRow({
          id: "font-size",
          colors: colors(),
          title: "Интерфейс",
          description: "Размер подписей, кнопок и боковой панели",
          first: true,
          label: "Выбрать размер текста",
          disabled: !canEdit(),
          width: 120,
          value: String(current().font_size),
          options: [...new Set([...fontSizes, current().font_size])]
            .sort((a, b) => a - b)
            .map((size) => ({ value: String(size), label: `${size} px` })),
          onSelect: (value) => patch({ font_size: Number(value) }),
        })}
        {(
          [
            [
              "text",
              "Текст заметок и дневника",
              "Размер того, что вы читаете и пишете",
              textSize,
            ],
            ["code", "Код в заметках", "Размер текста в блоках кода", codeSize],
          ] as const
        ).map(([kind, label, description, size]) =>
          SelectRow({
            id: `reading-${kind}`,
            colors: colors(),
            title: label,
            description,
            label,
            width: 120,
            value: String(size()),
            options: [12, 14, 16, 18, 20, 22, 24].map((px) => ({
              value: String(px),
              label: `${px} px`,
            })),
            onSelect: (value) => setReadingSize(kind, Number(value)),
          }),
        )}
      </SettingsSection>

      <SettingsSection
        colors={colors()}
        title="Горячие клавиши"
        note="Нажмите на сочетание, чтобы сменить его."
      >
        <SettingsRow
          colors={colors()}
          title="Боковая панель — открыть/скрыть"
          description="Показывает и убирает список страниц"
          first
        >
          <KeyChip
            colors={colors()}
            label={keymap.label(props.shortcuts.sidebar)}
            accessibilityLabel="Изменить сочетание: Боковая панель — открыть/скрыть"
            onPress={() => props.onChangeShortcut("sidebar")}
          />
        </SettingsRow>
        <SettingsRow
          colors={colors()}
          title="Новая задача — панель справа"
          description="Открывает панель с полем новой задачи"
        >
          <KeyChip
            colors={colors()}
            label={keymap.label(props.shortcuts.create)}
            accessibilityLabel="Изменить сочетание: Новая задача — панель справа"
            onPress={() => props.onChangeShortcut("create")}
          />
        </SettingsRow>
        <SettingsRow
          colors={colors()}
          title="Быстрый поиск"
          description="Ищет по заметкам и страницам"
        >
          <KeyChip
            colors={colors()}
            label={keymap.label(props.shortcuts.search)}
            accessibilityLabel="Изменить сочетание: Быстрый поиск"
            onPress={() => props.onChangeShortcut("search")}
          />
        </SettingsRow>
        <SettingsRow
          colors={colors()}
          title="Новая заметка"
          description="Создаёт заметку в текущем разделе"
        >
          <KeyChip colors={colors()} label={keymap.label("mod+t")} muted />
        </SettingsRow>
        <SettingsRow
          colors={colors()}
          title="Следующая вкладка"
          description="Переключает на следующую открытую вкладку"
        >
          <KeyChip colors={colors()} label={keymap.label("ctrl+tab")} muted />
        </SettingsRow>
        <SettingsRow
          colors={colors()}
          title="Закрыть вкладку"
          description="Закрывает вкладку, которую вы читаете"
        >
          <KeyChip colors={colors()} label={keymap.label("mod+w")} muted />
        </SettingsRow>
        <SettingsRow
          colors={colors()}
          title="Закрыть поиск"
          description="Выходит из поля поиска"
        >
          <KeyChip colors={colors()} label="Esc" muted />
        </SettingsRow>
      </SettingsSection>
      <View style={{ height: 6 }} />
    </View>
  );
}
