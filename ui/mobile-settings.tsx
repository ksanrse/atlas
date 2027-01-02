import { appInfo, Scroll, Text, View } from "nsh";
import { AlertDialog, Tab, Tabs } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import { MOBILE_DOCK_CLEARANCE } from "./mobile-dock";
import { MobilePalettePicker } from "./mobile-palette-picker";
import { resetMobileDemoData } from "./mobile-store";
import { engineAvailable } from "./mobile-sync";
import { MobileSyncSection } from "./mobile-sync-section";
import { mobileUpdatePorts } from "./mobile-update-nsh";
import { MobileUpdateSection } from "./mobile-update-section";
import {
  mobileColors,
  mobileDark,
  mobileHairline,
  mobileSubtleFill,
  setThemeMode,
  themeMode,
} from "./mobile-theme";
import type { MobileThemeMode } from "./mobile-theme";
import {
  availableTypes,
  effectiveEnabledTypes,
  isTypeEnabled,
  toggleMobileType,
} from "./mobile-types";
import { setReadingSize, textSize } from "./reading-size";
import { Toggle } from "./toggle";

const THEME_MODES: { id: MobileThemeMode; label: string }[] = [
  { id: "system", label: "Система" },
  { id: "light", label: "Светлая" },
  { id: "dark", label: "Тёмная" },
];

function SectionHeader(props: { label: string }) {
  return (
    <Text
      role="header"
      style={{
        fontFamily: MONO,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.7,
        color: colorAlpha(mobileColors().muted, 0.85),
        paddingLeft: 4,
        paddingTop: 18,
        paddingBottom: 7,
      }}
    >
      {props.label}
    </Text>
  );
}

function Group(props: { children: unknown }) {
  return (
    <View
      class="overflow-hidden"
      style={{
        backgroundColor: mobileColors().card,
        borderRadius: 12,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: mobileHairline(),
      }}
    >
      {props.children as never}
    </View>
  );
}

function InsetDivider() {
  return (
    <View
      style={{
        height: 1,
        marginLeft: 14,
        backgroundColor: mobileHairline(),
      }}
    />
  );
}

function InfoRow(props: { label: string; value: string; muted?: boolean }) {
  return (
    <View
      class="flex-row items-center"
      style={{
        paddingLeft: 14,
        paddingRight: 14,
        paddingTop: 11,
        paddingBottom: 11,
      }}
    >
      <Text
        class="flex-1 text-[14.5px]"
        style={{ color: mobileColors().muted }}
      >
        {props.label}
      </Text>
      <Text
        style={{
          fontFamily: MONO,
          fontSize: 13,
          fontWeight: props.muted ? 400 : 500,
          color: props.muted ? mobileColors().muted : mobileColors().foreground,
        }}
      >
        {props.value}
      </Text>
    </View>
  );
}

function confirmReset() {
  Haptics.impact("medium");
  void AlertDialog.show({
    presentation: "alert",
    title: "Сбросить демо-данные?",
    description:
      "Локальные записи дневника, заметки и задачи вернутся к стартовому набору.",
    actions: [
      { id: "cancel", label: "Отмена", role: "cancel" },
      { id: "reset", label: "Сбросить", role: "destructive" },
    ],
  }).then((result) => {
    if (result?.action === "reset") {
      resetMobileDemoData();
      Haptics.notification("success");
    }
  });
}

export function MobileSettingsScreen() {
  const info = appInfo();
  return (
    <View
      class="min-h-0 flex-1 flex-col"
      style={{ backgroundColor: mobileColors().background }}
    >
      <View
        class="shrink-0 flex-row items-center"
        style={{
          height: 52,
          paddingLeft: 18,
          paddingRight: 18,
          borderBottomWidth: 1,
          borderColor: mobileHairline(),
        }}
      >
        <Text
          class="text-[20px] font-semibold"
          style={{ color: mobileColors().foreground, letterSpacing: -0.4 }}
        >
          Настройки
        </Text>
      </View>

      <Scroll
        class="min-h-0 flex-1"
        contentStyle={{
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 2,
          paddingBottom: MOBILE_DOCK_CLEARANCE,
        }}
      >
        <SectionHeader label="ОФОРМЛЕНИЕ" />
        <Group>
          <View style={{ padding: 14, gap: 10 }}>
            <Text
              class="text-[13px] font-medium"
              style={{ color: mobileColors().muted }}
            >
              Тема
            </Text>
            <View
              class="overflow-hidden"
              style={{
                height: 36,
                borderRadius: 9,
                backgroundColor: mobileSubtleFill(),
                padding: 3,
              }}
            >
              <Tabs
                orientation="horizontal"
                accessibilityLabel="Выбор темы"
                class="h-full w-full flex-row items-center"
                indicatorStyle={{
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: 0,
                  borderRadius: 7,
                  backgroundColor: mobileColors().background,
                  boxShadow: mobileDark()
                    ? "0 1px 3px rgba(0, 0, 0, 0.45)"
                    : "0 1px 3px rgba(0, 0, 0, 0.1)",
                }}
              >
                {THEME_MODES.map((item) => {
                  const active = () => themeMode() === item.id;
                  return (
                    <Tab
                      selected={active()}
                      accessibilityLabel={`Тема: ${item.label}`}
                      onPress={() => {
                        Haptics.selection();
                        setThemeMode(item.id);
                      }}
                      class="h-full flex-1 items-center justify-center"
                      style={{ cursor: "pointer" }}
                    >
                      <Text
                        class="text-[13px] font-medium"
                        style={{
                          color: active()
                            ? mobileColors().foreground
                            : mobileColors().muted,
                        }}
                      >
                        {item.label}
                      </Text>
                    </Tab>
                  );
                })}
              </Tabs>
            </View>
          </View>

          <InsetDivider />

          <View style={{ padding: 14, gap: 10 }}>
            <Text
              class="text-[13px] font-medium"
              style={{ color: mobileColors().muted }}
            >
              Палитра
            </Text>
            <MobilePalettePicker />
          </View>

          <InsetDivider />

          <View
            class="flex-row items-center"
            style={{
              paddingLeft: 14,
              paddingRight: 14,
              paddingTop: 11,
              paddingBottom: 11,
              gap: 10,
            }}
          >
            <Text
              class="min-w-0 flex-1 text-[14.5px]"
              style={{ color: mobileColors().foreground }}
            >
              Размер текста
            </Text>
            <View
              class="flex-row items-center"
              style={{
                borderRadius: 9,
                backgroundColor: mobileSubtleFill(),
                padding: 2,
                gap: 2,
              }}
            >
              <View
                onPress={() => {
                  Haptics.selection();
                  setReadingSize("text", Math.max(14, textSize() - 1));
                }}
                role="button"
                accessibilityLabel="Уменьшить текст"
                class="items-center justify-center"
                activeStyle={{ backgroundColor: mobileSubtleFill(true) }}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 7,
                  cursor: "pointer",
                }}
              >
                <Glyph
                  name="windowMin"
                  size={15}
                  color={mobileColors().foreground}
                />
              </View>
              <Text
                class="text-center"
                style={{
                  width: 44,
                  fontFamily: MONO,
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: mobileColors().foreground,
                }}
              >
                {`${textSize()}px`}
              </Text>
              <View
                onPress={() => {
                  Haptics.selection();
                  setReadingSize("text", Math.min(22, textSize() + 1));
                }}
                role="button"
                accessibilityLabel="Увеличить текст"
                class="items-center justify-center"
                activeStyle={{ backgroundColor: mobileSubtleFill(true) }}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 7,
                  cursor: "pointer",
                }}
              >
                <Glyph
                  name="plus"
                  size={15}
                  color={mobileColors().foreground}
                />
              </View>
            </View>
          </View>
        </Group>

        <SectionHeader label="РАЗДЕЛЫ И ТИПЫ" />
        <Group>
          {availableTypes().map((type, index) => {
            const on = () => isTypeEnabled(type.id);
            const locked = () => on() && effectiveEnabledTypes().length <= 1;
            return (
              <View>
                {index > 0 && <InsetDivider />}
                <View
                  class="flex-row items-center"
                  style={{
                    paddingLeft: 14,
                    paddingRight: 14,
                    paddingTop: 11,
                    paddingBottom: 11,
                    gap: 11,
                  }}
                >
                  <View
                    class="items-center justify-center"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 7,
                      backgroundColor: mobileSubtleFill(),
                    }}
                  >
                    <Glyph
                      name={type.glyph}
                      size={15}
                      color={
                        on() ? mobileColors().foreground : mobileColors().muted
                      }
                    />
                  </View>
                  <View
                    class="min-w-0 flex-1 flex-row items-center"
                    style={{ gap: 7 }}
                  >
                    <Text
                      class="text-[14.5px] font-medium"
                      style={{ color: mobileColors().foreground }}
                    >
                      {type.label}
                    </Text>
                    {type.devOnly && (
                      <View
                        style={{
                          paddingLeft: 5,
                          paddingRight: 5,
                          paddingTop: 1,
                          paddingBottom: 1,
                          borderRadius: 4,
                          backgroundColor: mobileSubtleFill(),
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: MONO,
                            fontSize: 10,
                            fontWeight: 600,
                            color: mobileColors().muted,
                          }}
                        >
                          DEV
                        </Text>
                      </View>
                    )}
                  </View>
                  <Toggle
                    colors={mobileColors()}
                    label={type.label}
                    on={on()}
                    disabled={locked()}
                    onPress={() => {
                      Haptics.selection();
                      toggleMobileType(type.id);
                    }}
                  />
                </View>
              </View>
            );
          })}
        </Group>

        <MobileSyncSection />

        <MobileUpdateSection />

        {!engineAvailable() && (
          <View>
            <SectionHeader label="ДЕМО-ДАННЫЕ" />
            <Group>
              <View
                onPress={confirmReset}
                role="button"
                accessibilityLabel="Сбросить демо-данные"
                activeStyle={{ backgroundColor: mobileSubtleFill() }}
                class="flex-row items-center"
                style={{
                  paddingLeft: 14,
                  paddingRight: 14,
                  paddingTop: 12,
                  paddingBottom: 12,
                  gap: 10,
                  cursor: "pointer",
                }}
              >
                <Glyph name="trash" size={15} color={mobileColors().muted} />
                <Text
                  class="flex-1 text-[14.5px]"
                  style={{ color: mobileColors().foreground }}
                >
                  Сбросить демо-данные
                </Text>
              </View>
            </Group>
          </View>
        )}

        <SectionHeader label="О ПРИЛОЖЕНИИ" />
        <Group>
          <InfoRow
            label="Версия"
            value={mobileUpdatePorts().version() ?? info.version ?? "dev"}
          />
          <InsetDivider />
          <InfoRow label="Пакет" value={info.id ?? "com.mundus.atlas"} muted />
        </Group>
      </Scroll>
    </View>
  );
}
