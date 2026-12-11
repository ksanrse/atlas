import { Storage, View, signal } from "nsh";
import { Input } from "nsh/base";
import { GhostButton } from "./chrome";
import { HOME_NAME_KEY } from "./home-model";
import type { ThemeColors } from "./themes";
import { SettingsRow, SettingsSection, darkColors } from "./settings";

/// «Имя» on the settings page: what «Сегодня» greets a person by. The name is
/// the app's own setting — `Storage`, read again on every start, so it outlasts
/// a restart without an Engine write.
export function HomeNameSection(props: { colors: ThemeColors }) {
  const colors = props.colors;
  const draft = signal("");
  /// Set once the stored name answered, so a quick edit is not overwritten by
  /// the read that started first.
  let loaded = false;
  void Storage.getItem(HOME_NAME_KEY).then((value) => {
    if (loaded) return;
    loaded = true;
    draft.set(value ?? "");
  });
  const save = () => {
    loaded = true;
    void Storage.setItem(HOME_NAME_KEY, draft().trim());
  };
  return (
    <SettingsSection
      colors={colors}
      title="Имя"
      note="Так главная страница здоровается с тобой."
    >
      <SettingsRow
        colors={colors}
        title="Как к тебе обращаться"
        description="Подставляется в приветствии на главной"
        first
      >
        <View class="flex-row items-center" style={{ gap: 8 }}>
          <View style={{ width: 180 }}>
            <Input
              value={draft()}
              accessibilityLabel="Имя для приветствия"
              placeholder="Имя"
              onChange={(event) => draft.set(event.value)}
              onSubmit={save}
            />
          </View>
          <GhostButton
            label="Сохранить"
            colors={colors}
            dark={darkColors(colors)}
            onPress={save}
          />
        </View>
      </SettingsRow>
    </SettingsSection>
  );
}
