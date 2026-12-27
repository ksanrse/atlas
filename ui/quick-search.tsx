import {
  LayoutAnimation,
  Scroll,
  Text,
  View,
  effect,
  keymap,
  signal,
} from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import type { ThemeColors } from "./themes";
import { mixHex } from "./chrome";
import { Modal, ModalGhost } from "./modal";
import { noteLabel, type Note, type JournalEntry } from "./state";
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

export function QuickSearch(props: {
  notes: Note[];
  journal: JournalEntry[];
  colors: ThemeColors;
  spaces?: PaletteSpace[];
  commands?: PaletteCommand[];
  onNote: (id: string) => void;
  onJournal: () => void;
  onDismiss: () => void;
}) {
  const query = signal("");
  const preview = signal<JournalEntry | null>(null);
  const selectedIndex = signal(0);
  const ink = (amount: number) =>
    mixHex(props.colors.card, props.colors.foreground, amount);

  const items = (): PaletteItem[] => {
    const needle = query().trim().toLocaleLowerCase();
    if (!needle) {
      return [
        ...(props.spaces ?? []).map((space) => ({
          label: space.label,
          icon: space.icon,
          shortcut: space.shortcut,
          group: "Разделы",
          select: space.select,
        })),
        ...(props.commands ?? []).map((cmd) => ({
          label: cmd.label,
          icon: cmd.icon,
          shortcut: cmd.shortcut,
          group: "Команды",
          select: cmd.select,
        })),
      ];
    }
    const found: PaletteItem[] = [];
    for (const space of props.spaces ?? []) {
      if (space.label.toLocaleLowerCase().includes(needle)) {
        found.push({
          label: space.label,
          icon: space.icon,
          shortcut: space.shortcut,
          group: "Разделы",
          select: space.select,
        });
      }
    }
    for (const cmd of props.commands ?? []) {
      if (cmd.label.toLocaleLowerCase().includes(needle)) {
        found.push({
          label: cmd.label,
          icon: cmd.icon,
          shortcut: cmd.shortcut,
          group: "Команды",
          select: cmd.select,
        });
      }
    }
    for (const note of props.notes) {
      const label = noteLabel(note.title);
      if (`${label} ${note.text}`.toLocaleLowerCase().includes(needle))
        found.push({
          label,
          icon: "note",
          group: "Заметки",
          select: () => props.onNote(String(note.id)),
        });
      if (found.length === 20) break;
    }
    let count = 0;
    for (const entry of props.journal) {
      if (!entry.text.toLocaleLowerCase().includes(needle)) continue;
      found.push({
        label: entry.text.replace(/\s+/g, " ").trim().slice(0, 140),
        icon: "journal",
        group: "Дневник",
        select: () => preview.set(entry),
      });
      if (++count === 10) break;
    }
    return found;
  };

  effect(() => {
    if (preview()) return;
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
    };
  });

  return (
    <Modal
      flush
      topInset={110}
      colors={props.colors}
      onDismiss={props.onDismiss}
      onBack={preview() ? () => preview.set(null) : undefined}
      width={620}
    >
      {preview() ? (
        <View class="gap-3 px-5 pb-5">
          <Scroll style={{ maxHeight: 250 }}>
            <Text
              class="select-text"
              style={{ color: props.colors.foreground }}
            >
              {preview()?.text}
            </Text>
          </Scroll>
          <ModalGhost
            colors={props.colors}
            label="Открыть дневник"
            onPress={props.onJournal}
          />
        </View>
      ) : (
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
              accessibilityLabel="Поисковый запрос"
              placeholder="Введите команду или запрос..."
              onChange={(event) => {
                LayoutAnimation.configureNext({
                  duration: 140,
                  update: { type: "easeOut", duration: 140 },
                });
                query.set(event.value);
                selectedIndex.set(0);
              }}
              onSubmit={() => {
                const list = items();
                const current = list[selectedIndex()] ?? list[0];
                current?.select();
              }}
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
                  query.set("");
                  selectedIndex.set(0);
                }}
              >
                <Glyph name="close" size={14} color={props.colors.muted} />
              </View>
            )}
          </View>
          <Scroll
            style={{ maxHeight: 380, paddingBottom: 8 }}
            scrollbar={false}
          >
            {items().length === 0 && (
              <Text
                style={{
                  color: props.colors.muted,
                  fontSize: 13,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                }}
              >
                Ничего не найдено
              </Text>
            )}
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
          </Scroll>
        </View>
      )}
    </Modal>
  );
}
