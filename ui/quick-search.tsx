import { Scroll, Text, View, signal } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import type { ThemeColors } from "./themes";
import { Modal, ModalGhost } from "./modal";
import { noteLabel, type Note, type JournalEntry } from "./state";

export function QuickSearch(props: {
  notes: Note[];
  journal: JournalEntry[];
  colors: ThemeColors;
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
        <View class="pt-3">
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
              placeholder="Заметки и дневник"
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
          {!!query().trim() && (
            <Scroll style={{ maxHeight: 320 }} class="mt-1">
              {results().length === 0 && (
                <Text
                  class="px-3 py-2"
                  style={{ color: props.colors.muted }}
                >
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
                    class="text-[11px]"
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
