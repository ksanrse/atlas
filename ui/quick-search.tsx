import {
  LayoutAnimation,
  Scroll,
  Text,
  View,
  computed,
  effect,
  keymap,
  signal,
  type Point,
} from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import type { ThemeColors } from "./themes";
import { mixHex } from "./chrome";
import { Modal } from "./modal";
import { noteLabel, type NoteRow, type JournalEntry } from "./state";
import { journalWords } from "./journal-links";
import { NOTES_LOADING, noteSearch } from "./note-search";
import { apple, keyLabel } from "./app-shortcuts";

export interface PaletteSpace {
  id: string;
  label: string;
  icon?: GlyphName;
  shortcut?: string;
  select: () => void;
}

export interface PaletteCommand {
  label: string;
  icon?: GlyphName;
  shortcut?: string;
  select: () => void;
}

type PaletteItem = {
  label: string;
  icon?: GlyphName;
  shortcut?: string;
  group: string;
  select: () => void;
};

type PaletteGroup = {
  title: string;
  items: { item: PaletteItem; index: number }[];
};

function formatShortcutParts(combo: string): string[] {
  const parts = combo.split("+").map(keyLabel);
  return apple() ? [parts.join("")] : parts;
}

function groupItems(list: PaletteItem[]): PaletteGroup[] {
  const groups: PaletteGroup[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const last = groups[groups.length - 1];
    if (last && last.title === item.group) {
      last.items.push({ item, index: i });
    } else {
      groups.push({ title: item.group, items: [{ item, index: i }] });
    }
  }
  return groups;
}

/// The most the sections, the commands and the notes take together.
const ROWS = 20;

/// ⌘K searches everything; ⌘P is the same window over the commands alone.
export type PaletteMode = "search" | "commands";

export function QuickSearch(props: {
  mode: PaletteMode;
  notes: NoteRow[];
  /// The library has not come yet.
  loading?: boolean;
  journal: JournalEntry[];
  colors: ThemeColors;
  spaces?: PaletteSpace[];
  commands?: PaletteCommand[];
  onNote: (id: string) => void;
  onJournal: (entryId: string) => void;
  onDismiss: () => void;
  /// The press on its button, when that is what opened it.
  from?: Point;
}) {
  const query = signal("");
  const selectedIndex = signal(0);
  const ink = (amount: number) =>
    mixHex(props.colors.card, props.colors.foreground, amount);

  const actions = (): PaletteItem[] => {
    const spaces = (props.spaces ?? []).map((space) => ({
      ...space,
      group: "Разделы",
    }));
    const commands = (props.commands ?? []).map((command) => ({
      ...command,
      group: "Команды",
    }));
    return props.mode === "commands"
      ? [...commands, ...spaces]
      : [...spaces, ...commands];
  };

  const needle = () => query().trim().toLocaleLowerCase();
  const found = () =>
    actions().filter((item) =>
      item.label.toLocaleLowerCase().includes(needle()),
    );
  /// What the notes may take of the list. The sections and the commands come
  /// first, and are never cut for them.
  const room = () => Math.max(0, ROWS - found().length);
  /// The needle the notes are searched for; empty when they are not.
  const noteNeedle = () =>
    props.mode === "commands" || props.loading || !room() ? "" : needle();

  /// Enter was pressed before the notes came: it is for the first of them.
  let entered = false;
  const search = noteSearch(() => {
    if (selectedIndex() >= items().length) selectedIndex.set(0);
    if (entered) submit();
  });
  // Asked again when the library changes: the answer is about the notes it had.
  effect(() => {
    void props.notes;
    search.ask(noteNeedle(), room());
  });

  const noteItems = computed((): PaletteItem[] => {
    const ids = new Set(noteNeedle() ? search.ids() : []);
    if (!ids.size) return [];
    const rows = new Map(
      props.notes
        .filter((note) => ids.has(String(note.id)))
        .map((note) => [String(note.id), note]),
    );
    return [...ids].flatMap((id) => {
      const note = rows.get(id);
      return note
        ? {
            label: noteLabel(note.title),
            icon: "note" as const,
            group: "Заметки",
            select: () => props.onNote(id),
          }
        : [];
    });
  });

  const submit = () => {
    const index = selectedIndex();
    const list = items();
    // The notes on the list may still be those of the words before these, and
    // the first row is theirs when no section or command has it.
    const theirs = index ? noteItems().includes(list[index]) : !found().length;
    entered = theirs && !index && search.behind(noteNeedle());
    if (theirs && search.behind(noteNeedle())) return;
    (list[index] ?? list[0])?.select();
  };

  const items = (): PaletteItem[] => {
    const list = found();
    if (!needle() || props.mode === "commands") return list;
    list.push(...noteItems().slice(0, room()));
    let count = 0;
    // The journal arrives oldest first; a capped list has to start at today.
    for (const entry of [...props.journal].reverse()) {
      const words = journalWords(entry.text);
      if (!words.toLocaleLowerCase().includes(needle())) continue;
      list.push({
        label: words.replace(/\s+/g, " ").trim().slice(0, 140),
        icon: "journal",
        group: "Дневник",
        select: () => props.onJournal(String(entry.id)),
      });
      if (++count === 10) break;
    }
    return list;
  };

  /// What stands under the list instead of the notes that are not on it.
  const notice = () => {
    const searched = needle() !== "" && props.mode === "search";
    if (searched && props.loading) return NOTES_LOADING;
    if (items().length || search.behind(noteNeedle())) return "";
    return "Ничего не найдено";
  };

  effect(() => {
    const move = (delta: -1 | 1) => {
      const list = items();
      if (list.length === 0) return;
      selectedIndex.set((selectedIndex() + delta + list.length) % list.length);
    };
    const opts = { when: "always", overFocused: true, repeat: true } as const;
    const unbindUp = keymap.bind("up", () => move(-1), opts);
    const unbindDown = keymap.bind("down", () => move(1), opts);
    return () => {
      unbindUp();
      unbindDown();
      search.ask("");
    };
  });

  return (
    <Modal
      flush
      frosted
      from={props.from}
      topInset={110}
      colors={props.colors}
      onDismiss={props.onDismiss}
      width={620}
    >
      <View>
        <View
          class="flex-row items-center"
          style={{
            height: 48,
            gap: 10,
            paddingHorizontal: 16,
          }}
        >
          <Input
            autoFocus
            value={query()}
            accessibilityLabel={
              props.mode === "commands" ? "Поиск команды" : "Поисковый запрос"
            }
            placeholder={
              props.mode === "commands"
                ? "Введите команду..."
                : "Введите команду или запрос..."
            }
            onChange={(event) => {
              LayoutAnimation.configureNext({
                duration: 140,
                update: { type: "easeOut", duration: 140 },
              });
              entered = false;
              query.set(event.value);
              selectedIndex.set(0);
            }}
            submitBehavior="submit"
            onSubmit={submit}
            style={{
              flex: 1,
              height: 28,
              fontSize: 15,
              backgroundColor: "transparent",
              borderWidth: 0,
              color: props.colors.foreground,
              placeholderColor: props.colors.muted,
            }}
          />
          {!!query() && (
            <View
              role="button"
              accessibilityLabel="Очистить запрос"
              class="h-6 w-6 items-center justify-center rounded-md"
              hoverStyle={{ backgroundColor: ink(0.08) }}
              onPress={() => {
                LayoutAnimation.configureNext({
                  duration: 140,
                  update: { type: "easeOut", duration: 140 },
                });
                entered = false;
                query.set("");
                selectedIndex.set(0);
              }}
            >
              <Glyph name="close" size={14} color={props.colors.muted} />
            </View>
          )}
        </View>
        <Scroll style={{ maxHeight: 380, paddingBottom: 8 }} scrollbar={false}>
          {groupItems(items()).map((group) => (
            <View>
              <Text
                style={{
                  color: props.colors.muted,
                  fontSize: 12,
                  fontWeight: 500,
                  paddingHorizontal: 16,
                  paddingTop: 10,
                  paddingBottom: 4,
                }}
              >
                {group.title}
              </Text>
              {group.items.map(({ item, index }) => {
                const active = () => index === selectedIndex();
                return (
                  <View
                    class="flex-row items-center"
                    role="button"
                    accessibilityState={{ selected: active() }}
                    onPress={item.select}
                    hoverStyle={
                      active() ? undefined : { backgroundColor: ink(0.05) }
                    }
                    style={{
                      height: 36,
                      marginHorizontal: 4,
                      paddingHorizontal: 12,
                      borderRadius: 8,
                      gap: 10,
                      cursor: "pointer",
                      backgroundColor: active() ? ink(0.09) : "transparent",
                    }}
                  >
                    {item.icon ? (
                      <Glyph
                        name={item.icon}
                        size={15}
                        color={
                          active()
                            ? props.colors.foreground
                            : props.colors.muted
                        }
                      />
                    ) : null}
                    <Text
                      class="min-w-0 flex-1 truncate"
                      style={{
                        color: props.colors.foreground,
                        fontSize: 14,
                      }}
                    >
                      {item.label}
                    </Text>
                    {item.shortcut ? (
                      <View class="flex-row items-center" style={{ gap: 4 }}>
                        {formatShortcutParts(item.shortcut).map((part) => (
                          <View
                            style={{
                              backgroundColor: ink(0.07),
                              borderRadius: 5,
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                            }}
                          >
                            <Text
                              style={{
                                color: props.colors.muted,
                                fontSize: 11,
                                fontWeight: 500,
                              }}
                            >
                              {part}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
          {!!notice() && (
            <Text
              style={{
                color: props.colors.muted,
                fontSize: 13,
                paddingHorizontal: 16,
                paddingVertical: 14,
              }}
            >
              {notice()}
            </Text>
          )}
        </Scroll>
      </View>
    </Modal>
  );
}
