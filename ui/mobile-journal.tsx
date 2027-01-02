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
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import {
  buildJournalDays,
  formatJournalDay,
  formatJournalStamp,
} from "./journal-model";
import { MobileComposerBar } from "./mobile-composer";
import { MOBILE_DOCK_CLEARANCE } from "./mobile-dock";
import { type JournalFeedRow, MobileJournalRow } from "./mobile-journal-row";
import {
  addJournalEntry,
  entries,
  removeJournalEntry,
  storeError,
  storeLoading,
  updateJournalEntry,
} from "./mobile-store";
import { mobileColors, mobileHairline, mobileSubtleFill } from "./mobile-theme";
import type { JournalEntry } from "./state";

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

const rows = computed<JournalFeedRow[]>(() => {
  const needle = searchQuery().trim().toLowerCase();
  const source = needle
    ? entries().filter(
        (item) =>
          item.text.toLowerCase().includes(needle) ||
          (item.voice !== undefined && "голосовая запись".includes(needle)),
      )
    : entries();
  const days = buildJournalDays(source);
  const out: JournalFeedRow[] = [];
  for (const day of days) {
    const label = formatJournalDay(day).toUpperCase();
    day.entries.forEach((entry, idx) => {
      out.push({
        key: `entry:${entry.id}`,
        entry,
        dayLabel: idx === 0 ? label : null,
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
  const hasText = entry.text.trim().length > 0;
  const actions = [
    ...(hasText
      ? [{ id: "copy", label: "Скопировать", role: "default" as const }]
      : []),
    { id: "edit", label: "Редактировать", role: "default" as const },
    { id: "delete", label: "Удалить", role: "destructive" as const },
    { id: "cancel", label: "Отмена", role: "cancel" as const },
  ];
  void AlertDialog.show({
    presentation: "actionSheet",
    title: formatJournalStamp(entry.createdAt),
    actions,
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
            {String(rows().length)}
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

      {storeError() && (
        <View
          class="shrink-0 flex-row items-center"
          style={{
            paddingLeft: 16,
            paddingRight: 10,
            paddingTop: 8,
            paddingBottom: 8,
            gap: 8,
            borderBottomWidth: 1,
            borderColor: mobileHairline(),
            backgroundColor: mobileSubtleFill(),
          }}
        >
          <Text
            class="min-w-0 flex-1 text-[12.5px]"
            style={{ color: mobileColors().types.training }}
          >
            {storeError()}
          </Text>
          <View
            onPress={() => storeError.set(null)}
            role="button"
            accessibilityLabel="Скрыть ошибку"
            class="items-center justify-center"
            style={{ width: 28, height: 28 }}
          >
            <Glyph name="close" size={13} color={mobileColors().muted} />
          </View>
        </View>
      )}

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
        testID="mobile-journal-list"
        each={rows()}
        keyExtractor={(row: JournalFeedRow) => row.key}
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
              {storeLoading()
                ? "Загрузка…"
                : searchQuery()
                  ? "Ничего не найдено"
                  : "Пока нет записей"}
            </Text>
            {!storeLoading() && (
              <Text
                class="text-[13.5px]"
                style={{ color: mobileColors().muted }}
              >
                {searchQuery()
                  ? "Попробуйте другой запрос"
                  : "Нажмите кнопку справа внизу, чтобы записать мысль."}
              </Text>
            )}
          </View>
        }
      >
        {(row: () => JournalFeedRow) => (
          <MobileJournalRow
            row={row}
            editingId={editingId}
            onAction={openEntryActions}
          />
        )}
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
