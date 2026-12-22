import { View, Text, signal } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import { interfaceSize } from "./reading-size";
import { SettingsSection } from "./settings";
import type { ThemeColors } from "./themes";
import {
  keyLabel,
  names,
  titles,
  shortcuts,
  saveShortcuts,
} from "./app-shortcuts";
import { Keycaps, ShortcutRow } from "./shortcut-recorder";

export function ShortcutSettings(props: { colors: () => ThemeColors }) {
  const query = signal("");
  const failed = signal(false);
  const matches = (label: string, keys: string) =>
    [label, ...keys.split("+").map(keyLabel)]
      .join(" ")
      .toLowerCase()
      .includes(query().toLowerCase().replaceAll("+", " ").trim());
  const filtered = () =>
    !query()
      ? names
      : names.filter((name) => matches(titles[name], shortcuts()[name]));
  const escape = () => matches("Закрыть поиск", "escape");
  return (
    <View>
      <View
        class="flex-row items-center rounded-lg"
        style={{
          backgroundColor: props.colors().card,
          gap: 9,
          paddingHorizontal: 12,
        }}
      >
        <Glyph name="search" size={15} color={props.colors().muted} />
        <Input
          accessibilityLabel="Поиск горячих клавиш"
          placeholder="Поиск горячих клавиш"
          value={query()}
          onChange={(e) => query.set(e.value)}
          class="min-w-0 flex-1 h-10"
          style={{
            color: props.colors().foreground,
            placeholderColor: props.colors().muted,
          }}
        />
      </View>
      <View class="flex-row justify-end" style={{ marginVertical: 12 }}>
        <View
          role="button"
          onPress={() => {
            failed.set(false);
            void saveShortcuts().catch(() => failed.set(true));
          }}
          hoverStyle={{ opacity: 0.75 }}
          style={{ cursor: "pointer", paddingVertical: 4 }}
        >
          <Text style={{ fontSize: 15, color: props.colors().muted }}>
            Восстановить по умолчанию
          </Text>
        </View>
      </View>
      {failed() && (
        <Text style={{ color: props.colors().accent }}>
          Не удалось восстановить сочетания
        </Text>
      )}
      <SettingsSection colors={props.colors()} title="Основные">
        {filtered().map((name, index) => (
          <ShortcutRow
            name={name}
            colors={props.colors()}
            first={index === 0}
          />
        ))}
        {escape() && (
          <View
            class="flex-row items-center"
            style={{
              paddingHorizontal: 15,
              paddingVertical: 17,
              borderTopWidth: filtered().length ? 1 : 0,
              borderColor: props.colors().border,
            }}
          >
            <Text
              class="flex-1"
              style={{ color: props.colors().muted, fontSize: interfaceSize() }}
            >
              Закрыть поиск
            </Text>
            <Keycaps colors={props.colors()} keys={["escape"]} />
          </View>
        )}
        {filtered().length === 0 && !escape() && (
          <Text class="p-4" style={{ color: props.colors().muted }}>
            Ничего не найдено
          </Text>
        )}
      </SettingsSection>
    </View>
  );
}
