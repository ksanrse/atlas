import { Scroll, Text, View, effect, keymap, signal } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import type { ThemeColors } from "./themes";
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
  kind?: string;
  select: () => void;
};

function formatShortcut(combo: string): string {
  return combo
    .split("+")
    .map(keyLabel)
    .join(apple() ? "" : "+");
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

  const items = (): PaletteItem[] => {
    const needle = query().trim().toLocaleLowerCase();
    if (!needle) {
      return [
        ...(props.spaces ?? []).map((space) => ({
          label: space.label,
          icon: space.icon,
          shortcut: space.shortcut,
          select: space.select,
        })),
        ...(props.commands ?? []).map((cmd) => ({
          label: cmd.label,
          icon: cmd.icon,
          shortcut: cmd.shortcut,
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
          kind: "Раздел",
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
          kind: "Команда",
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
          kind: "Заметка",
          select: () => props.onNote(String(note.id)),
        });
      if (found.length === 20) break;
    }
    let count = 0;
    for (const entry of props.journal) {
      if (!entry.text.toLocaleLowerCase().includes(needle)) continue;
      found.push({
        label: entry.text.slice(0, 100),
        icon: "journal",
        kind: "Дневник",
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
    const unbindUp = keymap.bind("up", () => move(-1), {
      overFocused: true,
      repeat: true,
    });
    const unbindDown = keymap.bind("down", () => move(1), {
      overFocused: true,
      repeat: true,
    });
    return () => {
      unbindUp();
      unbindDown();
    };
  });

  return (
    <Modal
      colors={props.colors}
      onDismiss={props.onDismiss}
      onBack={preview() ? () => preview.set(null) : undefined}
      width={520}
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
              height: 40,
              gap: 8,
              paddingHorizontal: 12,
              borderBottomWidth: 1,
              borderColor: props.colors.border,
            }}
          >
            <Glyph name="search" size={15} color={props.colors.muted} />
            <Input
              autoFocus
              value={query()}
              accessibilityLabel="Поисковый запрос"
              placeholder="Разделы, команды, заметки и дневник..."
              onChange={(event) => {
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
                height: 24,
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
                hoverStyle={{ backgroundColor: props.colors.background }}
                onPress={() => {
                  query.set("");
                  selectedIndex.set(0);
                }}
              >
                <Glyph name="close" size={14} color={props.colors.muted} />
              </View>
            )}
          </View>
          <Scroll style={{ maxHeight: 340 }} scrollbar={false}>
            {items().length === 0 && (
              <Text
                style={{
                  color: props.colors.muted,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                }}
              >
                Ничего не найдено
              </Text>
            )}
            {items().map((item, index) => {
              const active = () => index === selectedIndex();
              const fg = () => (active() ? "#ffffff" : props.colors.foreground);
              const muted = () =>
                active() ? "rgba(255,255,255,0.8)" : props.colors.muted;
              return (
                <View
                  class="flex-row items-center"
                  role="button"
                  accessibilityState={{ selected: active() }}
                  onPress={item.select}
                  hoverStyle={
                    active()
                      ? undefined
                      : { backgroundColor: props.colors.background }
                  }
                  style={{
                    height: 34,
                    paddingHorizontal: 12,
                    gap: 8,
                    cursor: "pointer",
                    backgroundColor: active()
                      ? props.colors.accent
                      : "transparent",
                  }}
                >
                  {item.icon ? (
                    <Glyph name={item.icon} size={15} color={muted()} />
                  ) : null}
                  <Text
                    class="min-w-0 flex-1"
                    numberOfLines={1}
                    style={{ color: fg(), fontSize: 13 }}
                  >
                    {item.label}
                  </Text>
                  {item.shortcut ? (
                    <Text style={{ color: muted(), fontSize: 12 }}>
                      {formatShortcut(item.shortcut)}
                    </Text>
                  ) : item.kind ? (
                    <Text style={{ color: muted(), fontSize: 12 }}>
                      {item.kind}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </Scroll>
          <View
            class="flex-row items-center justify-end"
            style={{
              height: 28,
              paddingHorizontal: 12,
              gap: 12,
              borderTopWidth: 1,
              borderColor: props.colors.border,
            }}
          >
            <Text style={{ color: props.colors.muted, fontSize: 11 }}>
              ↑↓ Навигация
            </Text>
            <Text style={{ color: props.colors.muted, fontSize: 11 }}>
              ↵ Открыть
            </Text>
            <Text style={{ color: props.colors.muted, fontSize: 11 }}>
              Esc Закрыть
            </Text>
          </View>
        </View>
      )}
    </Modal>
  );
}
