import { Scroll, Text, View, signal } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import { LayoutPicker } from "./layout-picker";
import { SettingsSection } from "./settings";
import {
  CAPTION_BUTTON_SIZE,
  CaptionButtons,
  TITLEBAR_HEIGHT,
  hostOs,
  mixHex,
} from "./chrome";
import { interfaceSize } from "./reading-size";
import type { ThemeColors } from "./themes";

const sections = [
  {
    id: "general",
    label: "Общие",
    icon: "sliders",
    hint: "Обновления и версия приложения.",
    keywords: "обновления версия пробные ночные сборки канал",
  },
  {
    id: "appearance",
    label: "Внешний вид",
    icon: "palette",
    hint: "Настройте макет, тему и размер текста.",
    keywords:
      "макет интерфейса вкладки сверху сбоку входящие цветовая схема тема шрифт размер текста код интерфейс дневник заметки",
  },
  {
    id: "shortcuts",
    label: "Горячие клавиши",
    icon: "keyboard",
    hint: "Настройте сочетания для частых действий.",
    keywords: "сочетания клавиатура быстрый поиск новая задача боковая панель",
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
  const history = signal<Section[]>([sections[0]]);
  const historyIndex = signal(0);
  const query = signal("");
  const widthBand = signal<"rail" | "compact" | "medium" | "wide">("wide");
  const setWidth = (w: number) => {
    const next =
      w < 505 ? "rail" : w < 800 ? "compact" : w < 960 ? "medium" : "wide";
    if (widthBand() !== next) widthBand.set(next);
  };
  const rail = () => widthBand() === "rail";
  const compact = () => widthBand() === "rail" || widthBand() === "compact";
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
    if (selected().id !== item.id) {
      const next = [...history().slice(0, historyIndex() + 1), item];
      history.set(next);
      historyIndex.set(next.length - 1);
    }
    selected.set(item);
    query.set("");
  };
  const canBack = () => historyIndex() > 0;
  const canForward = () => historyIndex() < history().length - 1;
  const stepHistory = (delta: -1 | 1) => {
    const next = historyIndex() + delta;
    if (next < 0 || next >= history().length) return;
    historyIndex.set(next);
    content?.scrollTo({ y: 0, animated: false });
    selected.set(history()[next]);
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
                  marginBottom: 14,
                  gap: 7,
                  paddingHorizontal: 12,
                  height: 32,
                  borderRadius: 999,
                  backgroundColor: ink(0.06),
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

  const sectionBody = () => (
    <>
      {selected().id === "general" && props.updates()}
      {selected().id === "appearance" && (
        <>
          <SettingsSection colors={colors()} title="Макет">
            <LayoutPicker colors={colors()} />
          </SettingsSection>
          {props.appearance()}
        </>
      )}
      {selected().id === "shortcuts" && props.shortcuts()}
      {selected().id === "feedback" && props.feedback()}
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
      {sectionBody()}
    </>
  );

  if (standalone) {
    return (
      <View
        class="min-h-0 flex-1 flex-row"
        onLayout={(e) => setWidth(e.bounds.size.width)}
      >
        <Scroll
          scrollbar={false}
          style={{
            width: rail() ? 54 : compact() ? 196 : 236,
            flexShrink: 0,
            backgroundColor: ink(0.03),
            borderRightWidth: 1,
            borderColor: colors().border,
            // Only macOS draws its traffic lights over the sidebar's top edge.
            paddingTop: hostOs() === "macos" ? TITLEBAR_HEIGHT + 6 : 10,
            paddingHorizontal: rail() ? 10 : 14,
            paddingBottom: 20,
          }}
        >
          {hostOs() === "macos" && (
            <View
              desktop={{ windowDrag: true }}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: TITLEBAR_HEIGHT,
              }}
            />
          )}
          {sidebarItems()}
        </Scroll>
        <View class="min-w-0 min-h-0 flex-1">
          <View
            desktop={{ windowDrag: true }}
            class="flex-row items-center"
            style={{
              height: TITLEBAR_HEIGHT,
              flexShrink: 0,
              paddingHorizontal: compact() ? 24 : 36,
              gap: 12,
            }}
          >
            <View
              desktop={{ windowDrag: false }}
              class="flex-row items-center"
              style={{
                height: 28,
                borderRadius: 999,
                backgroundColor: ink(0.06),
                borderWidth: 1,
                borderColor: colors().border,
                paddingHorizontal: 2,
              }}
            >
              <View
                role="button"
                accessibilityLabel="Назад"
                accessibilityState={{ disabled: !canBack() }}
                onPress={() => stepHistory(-1)}
                class="items-center justify-center"
                hoverStyle={canBack() ? { backgroundColor: ink(0.08) } : {}}
                style={{
                  width: 26,
                  height: 24,
                  borderRadius: 999,
                  cursor: canBack() ? "pointer" : "default",
                  opacity: canBack() ? 1 : 0.35,
                }}
              >
                <Glyph name="arrowLeft" size={13} color={colors().foreground} />
              </View>
              <View
                style={{
                  width: 1,
                  height: 14,
                  backgroundColor: colors().border,
                }}
              />
              <View
                role="button"
                accessibilityLabel="Вперёд"
                accessibilityState={{ disabled: !canForward() }}
                onPress={() => stepHistory(1)}
                class="items-center justify-center"
                hoverStyle={canForward() ? { backgroundColor: ink(0.08) } : {}}
                style={{
                  width: 26,
                  height: 24,
                  borderRadius: 999,
                  cursor: canForward() ? "pointer" : "default",
                  opacity: canForward() ? 1 : 0.35,
                }}
              >
                <Glyph
                  name="arrowRight"
                  size={13}
                  color={colors().foreground}
                />
              </View>
            </View>
            <Text
              style={{
                color: colors().foreground,
                fontWeight: 600,
                fontSize: interfaceSize() + 1,
              }}
            >
              {selected().label}
            </Text>
          </View>
          <Scroll
            ref={(node) => {
              content = node;
            }}
            class="min-w-0 min-h-0 flex-1"
            scrollbar={false}
            style={{
              paddingTop: 10,
              paddingHorizontal: compact() ? 24 : 36,
              paddingBottom: 36,
            }}
          >
            <View class="mx-auto w-full" style={{ maxWidth: 660 }}>
              {sectionBody()}
            </View>
          </Scroll>
        </View>
        {hostOs() !== "macos" && (
          <CaptionButtons
            muted={colors().muted}
            wash={ink(0.08)}
            top={(TITLEBAR_HEIGHT - CAPTION_BUTTON_SIZE) / 2}
          />
        )}
      </View>
    );
  }

  return (
    <View
      class="min-h-0 flex-1 items-center"
      onLayout={(e) => setWidth(e.bounds.size.width)}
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
            width: rail()
              ? 34
              : compact()
                ? 158
                : widthBand() === "medium"
                  ? 192
                  : 230,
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
