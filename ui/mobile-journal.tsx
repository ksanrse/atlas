import {
  Clipboard,
  computed,
  effect,
  Keyboard,
  LayoutAnimation,
  List,
  signal,
  Text,
  View,
} from "nsh";
import type { ListRef } from "nsh";
import { AlertDialog, Input } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import { journalWords } from "./journal-links";
import {
  buildJournalDays,
  formatJournalDay,
  formatJournalStamp,
} from "./journal-model";
import { MobileComposerBar } from "./mobile-composer";
import { MOBILE_DOCK_CLEARANCE } from "./mobile-dock";
import {
  addJournalEntry,
  entries,
  removeJournalEntry,
  updateJournalEntry,
} from "./mobile-store";
import {
  mobileColors,
  mobileDark,
  mobileHairline,
  mobileSubtleFill,
} from "./mobile-theme";
import { textSize } from "./reading-size";
import type { JournalEntry } from "./state";

type FeedRow =
  | { kind: "day"; key: string; label: string }
  | { kind: "entry"; key: string; entry: JournalEntry; isLastInDay: boolean };

const draft = signal("");
const editingId = signal<string | null>(null);
const composing = signal(false);
const searchOpen = signal(false);
const searchQuery = signal("");

let listRef: ListRef | null = null;

function animateLayout() {
  LayoutAnimation.configureNext(
    LayoutAnimation.create(
      220,
      LayoutAnimation.Types.easeInEaseOut,
      LayoutAnimation.Properties.opacity,
    ),
  );
}

export const journalComposing = computed(() => composing());

export function openJournalComposer() {
  animateLayout();
  composing.set(true);
}

export function closeJournalComposer() {
  animateLayout();
  composing.set(false);
  editingId.set(null);
  draft.set("");
  Keyboard.dismiss();
}

const rows = computed<FeedRow[]>(() => {
  const needle = searchQuery().trim().toLowerCase();
  const source = needle
    ? entries().filter((item) => item.text.toLowerCase().includes(needle))
    : entries();
  const days = buildJournalDays(source);
  const out: FeedRow[] = [];
  for (const day of days) {
    out.push({
      kind: "day",
      key: `day:${day.key}`,
      label: formatJournalDay(day).toUpperCase(),
    });
    day.entries.forEach((entry, idx) => {
      out.push({
        kind: "entry",
        key: `entry:${entry.id}`,
        entry,
        isLastInDay: idx === day.entries.length - 1,
      });
    });
  }
  return out;
});

function submit() {
  const value = draft().trim();
  if (!value) return;
  const target = editingId();
  if (target) {
    updateJournalEntry(target, value);
    editingId.set(null);
  } else {
    addJournalEntry(value);
  }
  draft.set("");
  animateLayout();
  composing.set(false);
  Keyboard.dismiss();
  Haptics.impact("light");
  setTimeout(() => {
    listRef?.scrollToEnd({ animated: true });
  }, 80);
}

function openEntryActions(entry: JournalEntry) {
  Haptics.selection();
  void AlertDialog.show({
    presentation: "actionSheet",
    title: formatJournalStamp(entry.createdAt),
    actions: [
      { id: "copy", label: "Скопировать", role: "default" },
      { id: "edit", label: "Редактировать", role: "default" },
      { id: "delete", label: "Удалить", role: "destructive" },
      { id: "cancel", label: "Отмена", role: "cancel" },
    ],
    closeOnBackdropPress: true,
    closeOnEscape: true,
  }).then((result) => {
    if (!result?.action) return;
    if (result.action === "copy") {
      void Clipboard.writeText(entry.text);
      Haptics.notification("success");
    } else if (result.action === "edit") {
      editingId.set(entry.id);
      draft.set(entry.text);
      openJournalComposer();
    } else if (result.action === "delete") {
      animateLayout();
      removeJournalEntry(entry.id);
      if (editingId() === entry.id) closeJournalComposer();
      Haptics.notification("warning");
    }
  });
}

export function MobileJournalScreen() {
  let didInitialScroll = false;
  effect(() => {
    const count = rows().length;
    if (!didInitialScroll && count > 0) {
      didInitialScroll = true;
      setTimeout(() => {
        listRef?.scrollToEnd({ animated: false });
      }, 120);
    }
  });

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
          paddingRight: 10,
          gap: 8,
          borderBottomWidth: 1,
          borderColor: mobileHairline(),
        }}
      >
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: mobileColors().types.journal,
          }}
        />
        <Text
          class="text-[20px] font-semibold"
          style={{ color: mobileColors().foreground, letterSpacing: -0.4 }}
        >
          Дневник
        </Text>
        <View
          style={{
            paddingLeft: 7,
            paddingRight: 7,
            paddingTop: 2,
            paddingBottom: 2,
            borderRadius: 6,
            backgroundColor: mobileSubtleFill(),
          }}
        >
          <Text
            style={{
              fontFamily: MONO,
              fontSize: 11.5,
              fontWeight: 500,
              color: mobileColors().muted,
            }}
          >
            {String(entries().length)}
          </Text>
        </View>
        <View class="flex-1" />
        <View
          onPress={() => {
            Haptics.selection();
            animateLayout();
            const next = !searchOpen();
            searchOpen.set(next);
            if (!next) searchQuery.set("");
          }}
          role="button"
          accessibilityLabel="Поиск по дневнику"
          class="items-center justify-center"
          activeStyle={{ transform: [{ scale: 0.9 }] }}
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            backgroundColor: searchOpen()
              ? mobileSubtleFill(true)
              : "transparent",
            transitionProperty: "transform, background-color",
            transitionTimingFunction: "spring(460, 30)",
            cursor: "pointer",
          }}
        >
          <Glyph
            name={searchOpen() ? "close" : "search"}
            size={18}
            color={
              searchOpen() ? mobileColors().foreground : mobileColors().muted
            }
          />
        </View>
      </View>

      {searchOpen() && (
        <View
          class="shrink-0"
          style={{
            paddingLeft: 16,
            paddingRight: 16,
            paddingTop: 10,
            paddingBottom: 6,
          }}
        >
          <View
            class="flex-row items-center"
            style={{
              height: 38,
              paddingLeft: 12,
              paddingRight: 8,
              gap: 8,
              borderRadius: 10,
              backgroundColor: mobileSubtleFill(),
              borderWidth: 1,
              borderColor: mobileHairline(),
            }}
          >
            <Glyph name="search" size={14} color={mobileColors().muted} />
            <Input
              autoFocus
              value={searchQuery()}
              onChange={(event) => searchQuery.set(event.value)}
              placeholder="Найти в дневнике…"
              accessibilityLabel="Поиск по дневнику"
              class="min-w-0 flex-1 text-[15px]"
              style={{
                color: mobileColors().foreground,
                placeholderColor: mobileColors().muted,
                backgroundColor: "transparent",
                borderWidth: 0,
              }}
            />
            {searchQuery() && (
              <View
                onPress={() => searchQuery.set("")}
                role="button"
                accessibilityLabel="Очистить поиск"
                class="items-center justify-center"
                style={{ width: 28, height: 28 }}
              >
                <Glyph name="close" size={13} color={mobileColors().muted} />
              </View>
            )}
          </View>
        </View>
      )}

      <List
        ref={(ref) => {
          listRef = ref;
        }}
        each={rows()}
        keyExtractor={(row: FeedRow) => row.key}
        estimatedItemSize={94}
        initialScrollAtEnd
        keyboardDismissMode="interactive"
        class="min-h-0 flex-1"
        contentStyle={{
          paddingTop: 8,
          paddingBottom: composing() ? 14 : MOBILE_DOCK_CLEARANCE,
        }}
        empty={
          <View class="items-center" style={{ paddingTop: 96, gap: 6 }}>
            <Text
              class="text-[15px] font-medium"
              style={{ color: mobileColors().foreground }}
            >
              {searchQuery() ? "Ничего не найдено" : "Пока нет записей"}
            </Text>
            <Text class="text-[13.5px]" style={{ color: mobileColors().muted }}>
              {searchQuery()
                ? "Попробуйте другой запрос"
                : "Нажмите кнопку справа внизу, чтобы записать мысль."}
            </Text>
          </View>
        }
      >
        {(row: () => FeedRow) => {
          const item = row();
          if (item.kind === "day") {
            return (
              <View
                class="flex-row items-center"
                style={{
                  paddingLeft: 18,
                  paddingRight: 18,
                  paddingTop: 18,
                  paddingBottom: 10,
                  gap: 10,
                }}
              >
                <Text
                  style={{
                    fontFamily: MONO,
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: 0.7,
                    color: colorAlpha(mobileColors().muted, 0.85),
                  }}
                >
                  {item.label}
                </Text>
                <View
                  class="flex-1"
                  style={{ height: 1, backgroundColor: mobileHairline() }}
                />
              </View>
            );
          }
          const entry = item.entry;
          const isEditing = editingId() === entry.id;
          return (
            <View
              class="flex-row"
              style={{
                paddingLeft: 18,
                paddingRight: 16,
                paddingBottom: item.isLastInDay ? 6 : 10,
                gap: 10,
              }}
            >
              {/* Timeline spine */}
              <View class="items-center" style={{ width: 12, paddingTop: 16 }}>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: isEditing
                      ? mobileColors().accent
                      : colorAlpha(
                          mobileColors().types.journal,
                          mobileDark() ? 0.75 : 0.8,
                        ),
                  }}
                />
                {!item.isLastInDay && (
                  <View
                    class="flex-1"
                    style={{
                      width: 1,
                      marginTop: 6,
                      backgroundColor: mobileHairline(),
                    }}
                  />
                )}
              </View>

              {/* Elevated Linear card */}
              <View
                onPress={() => openEntryActions(entry)}
                onLongPress={() => openEntryActions(entry)}
                role="button"
                accessibilityLabel={entry.text}
                activeStyle={{ transform: [{ scale: 0.985 }], opacity: 0.88 }}
                class="min-w-0 flex-1"
                style={{
                  paddingLeft: 14,
                  paddingRight: 10,
                  paddingTop: 11,
                  paddingBottom: 13,
                  borderRadius: 13,
                  borderCurve: "continuous",
                  borderWidth: 1,
                  borderColor: isEditing
                    ? mobileColors().accent
                    : mobileHairline(),
                  backgroundColor: mobileColors().card,
                  transitionProperty: "transform, opacity",
                  transitionTimingFunction: "spring(460, 32)",
                  cursor: "pointer",
                }}
              >
                <View
                  class="flex-row items-center"
                  style={{ marginBottom: 4, gap: 6 }}
                >
                  <Text
                    class="flex-1"
                    style={{
                      fontFamily: MONO,
                      fontSize: 11.5,
                      fontWeight: 500,
                      color: isEditing
                        ? mobileColors().accent
                        : colorAlpha(mobileColors().muted, 0.82),
                    }}
                  >
                    {formatJournalStamp(entry.createdAt)}
                  </Text>
                  <View
                    class="items-center justify-center"
                    style={{ width: 24, height: 20, opacity: 0.45 }}
                  >
                    <Glyph name="more" size={14} color={mobileColors().muted} />
                  </View>
                </View>
                <Text
                  style={{
                    paddingRight: 4,
                    color: mobileColors().foreground,
                    fontSize: textSize(),
                    lineHeight: Math.round(textSize() * 1.44),
                  }}
                >
                  {journalWords(entry.text)}
                </Text>
              </View>
            </View>
          );
        }}
      </List>

      {composing() && (
        <MobileComposerBar
          icon="edit"
          header={() =>
            editingId() ? "Редактирование записи" : "Новая запись в дневник"
          }
          accentHeader={() => editingId() !== null}
          value={draft}
          placeholder="Записать мысль…"
          inputLabel="Новая запись в дневник"
          submitIcon={() => (editingId() ? "check" : "arrowRight")}
          submitLabel={() =>
            editingId() ? "Сохранить запись" : "Отправить запись"
          }
          onChange={(v) => draft.set(v)}
          onSubmit={submit}
          onClose={closeJournalComposer}
        />
      )}
    </View>
  );
}
