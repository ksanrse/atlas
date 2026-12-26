import { Scroll, Text, View, signal } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import { LayoutPicker } from "./layout-picker";
import { SettingsSection } from "./settings";
import { TITLEBAR_HEIGHT, mixHex } from "./chrome";
import { interfaceSize } from "./reading-size";
import type { ThemeColors } from "./themes";

const sections = [
  {
    id: "preferences",
    label: "Предпочтения",
    icon: "sliders",
    hint: "Выберите расположение вкладок и содержимое боковой панели.",
    keywords: "макет интерфейса вкладки сверху сбоку входящие",
  },
  {
    id: "appearance",
    label: "Внешний вид",
    icon: "palette",
    hint: "Настройте тему и размер текста.",
    keywords:
      "цветовая схема тема шрифт размер текста код интерфейс дневник заметки",
  },
  {
    id: "shortcuts",
    label: "Горячие клавиши",
    icon: "keyboard",
    hint: "Настройте сочетания для частых действий.",
    keywords: "сочетания клавиатура быстрый поиск новая задача боковая панель",
  },
  {
    id: "updates",
    label: "Обновления",
    icon: "download",
    hint: "Проверьте версию Atlas и выберите канал обновлений.",
    keywords: "версия пробные ночные сборки",
  },
  {
    id: "feedback",
    label: "Обратная связь",
    icon: "bug",
    hint: "Сообщите об ошибке или предложите идею.",
    keywords: "отчёт ошибка сбои идея",
  },
] as const;
type Section = (typeof sections)[number];

export function SettingsHub(props: {
  colors: () => ThemeColors;
  onBack?: () => void;
  appearance: () => ReturnType<typeof View>;
  shortcuts: () => ReturnType<typeof View>;
  updates: () => ReturnType<typeof View>;
  feedback: () => ReturnType<typeof View>;
}) {
  let content:
    | { scrollTo: (options: { y: number; animated: boolean }) => void }
    | undefined;
  const selected = signal<Section>(sections[0]);
  const query = signal("");
  const width = signal(960);
  const rail = () => width() < 505;
  const compact = () => width() < 800;
  const standalone = !props.onBack;
  const colors = props.colors;
  const ink = (amount: number) =>
    mixHex(colors().background, colors().foreground, amount);
  const matches = () =>
    rail()
      ? sections
      : sections.filter((item) =>
          [item.label, item.hint, item.keywords]
            .join(" ")
            .toLowerCase()
            .replaceAll("ё", "е")
            .includes(query().trim().toLowerCase().replaceAll("ё", "е")),
        );
  const select = (item: Section) => {
    content?.scrollTo({ y: 0, animated: false });
    selected.set(item);
    query.set("");
  };
  const size = () => (compact() ? 13 : interfaceSize());

  const sidebarItems = () => (
    <>
      {props.onBack && (
        <View
          role="button"
          accessibilityLabel="Назад в приложение"
          onPress={props.onBack}
          class="flex-row items-center rounded-md"
          hoverStyle={{ backgroundColor: ink(0.06) }}
          style={{
            height: 32,
            paddingHorizontal: 8,
            gap: 7,
            cursor: "pointer",
          }}
        >
          <Glyph name="arrowLeft" size={14} color={colors().muted} />
          {!rail() && (
            <Text
              class="flex-1"
              style={{ fontSize: size(), color: colors().muted }}
            >
              {compact() ? "Назад" : "Назад в приложение"}
            </Text>
          )}
        </View>
      )}
      {!rail() && (
        <View
          class="flex-row items-center"
          style={
            standalone
              ? {
                  marginBottom: 12,
                  gap: 7,
                  paddingHorizontal: 10,
                  height: 32,
                  borderRadius: 8,
                  backgroundColor: ink(0.05),
                }
              : {
                  marginTop: 30,
                  marginBottom: 12,
                  gap: 7,
                  paddingHorizontal: 8,
                }
          }
        >
          <Glyph name="search" size={15} color={colors().muted} />
          <Input
            class="min-w-0 flex-1 h-8"
            style={{
              fontSize: size(),
              color: colors().foreground,
              placeholderColor: colors().muted,
            }}
            accessibilityLabel="Поиск по настройкам"
            placeholder="Поиск"
            value={query()}
            onChange={(event) => query.set(event.value)}
            onSubmit={() => {
              const first = matches()[0];
              if (first) select(first);
            }}
          />
        </View>
      )}
      <View style={{ gap: 3 }}>
        {matches().map((item) => (
          <View
            role="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: selected().id === item.id }}
            onPress={() => select(item)}
            class="flex-row items-center rounded-md"
            hoverStyle={{ backgroundColor: ink(0.08) }}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 7,
              gap: 7,
              cursor: "pointer",
              backgroundColor:
                selected().id === item.id ? ink(0.13) : "transparent",
            }}
          >
            <Glyph
              name={item.icon}
              size={15}
              color={
                selected().id === item.id ? colors().foreground : colors().muted
              }
            />
            {!rail() && (
              <Text
                class="min-w-0 flex-1"
                style={{
                  fontSize: size(),
                  fontWeight: 500,
                  color:
                    selected().id === item.id
                      ? colors().foreground
                      : colors().muted,
                }}
              >
                {item.label}
              </Text>
            )}
          </View>
        ))}
        {matches().length === 0 && (
          <Text style={{ fontSize: size(), color: colors().muted }}>
            Ничего не найдено
          </Text>
        )}
      </View>
    </>
  );

  const sectionContent = () => (
    <>
      <Text
        style={{
          color: colors().foreground,
          fontWeight: 600,
          fontSize: interfaceSize() + 3,
          lineHeight: 26,
        }}
      >
        {selected().label}
      </Text>
      <Text
        style={{
          color: colors().muted,
          fontSize: interfaceSize() - 1,
          lineHeight: 21,
          marginTop: 6,
          marginBottom: 30,
        }}
      >
        {selected().hint}
      </Text>
      {selected().id === "preferences" && (
        <SettingsSection colors={colors()} title="Основные">
          <LayoutPicker colors={colors()} />
        </SettingsSection>
      )}
      {selected().id === "appearance" && props.appearance()}
      {selected().id === "shortcuts" && props.shortcuts()}
      {selected().id === "updates" && props.updates()}
      {selected().id === "feedback" && props.feedback()}
    </>
  );

  if (standalone) {
    return (
      <View
        class="min-h-0 flex-1 flex-row"
        onLayout={(e) => width.set(e.bounds.size.width)}
      >
        <View
          desktop={{ windowDrag: true }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: TITLEBAR_HEIGHT,
            zIndex: 20,
          }}
        />
        <Scroll
          scrollbar={false}
          style={{
            width: rail() ? 54 : compact() ? 196 : 236,
            flexShrink: 0,
            backgroundColor: ink(0.03),
            borderRightWidth: 1,
            borderColor: colors().border,
            paddingTop: TITLEBAR_HEIGHT + 8,
            paddingHorizontal: rail() ? 10 : 14,
            paddingBottom: 20,
          }}
        >
          {sidebarItems()}
        </Scroll>
        <Scroll
          ref={(node) => {
            content = node;
          }}
          class="min-w-0 flex-1"
          scrollbar={false}
          style={{
            paddingTop: TITLEBAR_HEIGHT + 6,
            paddingHorizontal: compact() ? 24 : 38,
            paddingBottom: 36,
          }}
        >
          <View class="mx-auto w-full" style={{ maxWidth: 660 }}>
            {sectionContent()}
          </View>
        </Scroll>
      </View>
    );
  }

  return (
    <View
      class="min-h-0 flex-1 items-center"
      onLayout={(e) => width.set(e.bounds.size.width)}
    >
      <View
        class="min-h-0 w-full flex-1 flex-row"
        style={{
          maxWidth: 1040,
          paddingHorizontal: rail() ? 6 : compact() ? 12 : 26,
          paddingTop: compact() ? 22 : 44,
          gap: rail() ? 6 : compact() ? 14 : 36,
        }}
      >
        <Scroll
          scrollbar={false}
          style={{
            width: rail() ? 34 : compact() ? 158 : width() < 960 ? 192 : 230,
            flexShrink: 0,
          }}
        >
          {sidebarItems()}
        </Scroll>
        <Scroll
          ref={(node) => {
            content = node;
          }}
          class="min-w-0 flex-1 pb-8"
          scrollbar={false}
        >
          {sectionContent()}
        </Scroll>
      </View>
    </View>
  );
}
