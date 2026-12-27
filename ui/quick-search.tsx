import { Scroll, Text, View, signal } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import type { ThemeColors } from "./themes";
import { Modal, ModalGhost } from "./modal";
import { noteLabel, type Note, type JournalEntry } from "./state";

export interface PaletteSpace {
  id: string;
  label: string;
  active: boolean;
  top: string;
  bottom: string;
  select: () => void;
}

export interface PaletteCommand {
  label: string;
  select: () => void;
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
  const results = () => {
    const needle = query().trim().toLocaleLowerCase();
    if (!needle) return [];
    const found: { label: string; kind: string; select: () => void }[] = [];
    for (const space of props.spaces ?? []) {
      if (space.label.toLocaleLowerCase().includes(needle)) {
        found.push({
          label: space.label,
          kind: "Раздел",
          select: space.select,
        });
      }
    }
    for (const cmd of props.commands ?? []) {
      if (cmd.label.toLocaleLowerCase().includes(needle)) {
        found.push({
          label: cmd.label,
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
        kind: "Дневник",
        select: () => preview.set(entry),
      });
      if (++count === 10) break;
    }
    return found;
  };
  return (
    <Modal
      colors={props.colors}
      onDismiss={props.onDismiss}
      onBack={preview() ? () => preview.set(null) : undefined}
      width={560}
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
        <View class="pt-3 pb-2">
          <View
            class="flex-row items-center rounded-md px-3"
            style={{
              height: 36,
              gap: 8,
              backgroundColor: props.colors.background,
            }}
          >
            <Glyph name="search" size={16} color={props.colors.muted} />
            <Input
              autoFocus
              value={query()}
              accessibilityLabel="Поисковый запрос"
              placeholder="Разделы, команды, заметки и дневник"
              onChange={(event) => query.set(event.value)}
              onSubmit={() => results()[0]?.select()}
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
                hoverStyle={{ backgroundColor: props.colors.card }}
                onPress={() => query.set("")}
              >
                <Glyph name="close" size={14} color={props.colors.muted} />
              </View>
            )}
          </View>
          {!query().trim() &&
          (props.spaces?.length || props.commands?.length) ? (
            <View class="mt-2 px-1" style={{ gap: 8 }}>
              {!!props.spaces?.length && (
                <View class="flex-row" style={{ gap: 8 }}>
                  {props.spaces.map((space) => (
                    <View
                      key={space.id}
                      role="button"
                      accessibilityLabel={space.label}
                      accessibilityState={{ selected: space.active }}
                      onPress={space.select}
                      class="flex-1 items-center justify-center"
                      hoverStyle={{ opacity: 0.88 }}
                      style={{
                        height: 40,
                        borderRadius: 9,
                        backgroundImage: `linear-gradient(180deg, ${space.top} 0%, ${space.bottom} 100%)`,
                        borderWidth: 2,
                        borderColor: space.active
                          ? "#ffffff"
                          : "rgba(255,255,255,0.12)",
                        cursor: "pointer",
                      }}
                    >
                      <Text
                        style={{
                          color: "#ffffff",
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        {space.label}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              {!!props.commands?.length && (
                <View style={{ gap: 2 }}>
                  {props.commands.map((cmd) => (
                    <View
                      class="flex-row items-center rounded-md px-3 py-2"
                      role="button"
                      onPress={cmd.select}
                      hoverStyle={{ backgroundColor: props.colors.background }}
                      style={{ cursor: "pointer" }}
                    >
                      <Text
                        class="flex-1"
                        style={{ color: props.colors.foreground }}
                      >
                        {cmd.label}
                      </Text>
                      <Text style={{ color: props.colors.muted }}>Команда</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}
          {!!query().trim() && (
            <Scroll style={{ maxHeight: 320 }} class="mt-1">
              {results().length === 0 && (
                <Text class="px-3 py-2" style={{ color: props.colors.muted }}>
                  Ничего не найдено
                </Text>
              )}
              {results().map((result) => (
                <View
                  class="flex-row items-center rounded-md px-3 py-2"
                  style={{ gap: 8 }}
                  role="button"
                  onPress={result.select}
                  hoverStyle={{ backgroundColor: props.colors.background }}
                >
                  <Glyph
                    name={result.kind === "Заметка" ? "note" : "journal"}
                    size={14}
                    color={props.colors.muted}
                  />
                  <Text
                    class="flex-1"
                    style={{ color: props.colors.foreground }}
                  >
                    {result.label}
                  </Text>
                  <Text
                    class="text-[13px]"
                    style={{ color: props.colors.muted }}
                  >
                    {result.kind}
                  </Text>
                </View>
              ))}
            </Scroll>
          )}
        </View>
      )}
    </Modal>
  );
}
