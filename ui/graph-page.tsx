import { signal, Text, View } from "nsh";
import { GraphLegend, hiddenKinds, loadHiddenKinds } from "./graph-legend";
import { NoteGraphView } from "./graph-view";
import type { GraphRecord, GraphSize } from "./graph-view";
import { Toggle } from "./settings";
import type { ThemeColors } from "./themes";

const withUnlinked = signal(false);

/// Notes and the other records, with their links, as a graph. A press picks a note and lights up
/// its neighbours; a double press (or Enter) opens it.
export function GraphPage(props: {
  colors: ThemeColors;
  titleOf: (id: string, number: number) => string;
  onOpen: (record: GraphRecord) => void;
}) {
  loadHiddenKinds();
  // Unknown until the host has read the records.
  const size = signal<GraphSize | null>(null);
  const summary = () => {
    const now = size();
    return now ? `Граф: узлов ${now.nodes}, связей ${now.edges}` : "Граф";
  };
  // Every kind there is was hidden.
  const allHidden = () =>
    Object.keys(size()?.kinds ?? {}).length > 0 &&
    Object.keys(size()?.kinds ?? {}).every((kind) =>
      hiddenKinds().includes(kind as GraphRecord["kind"]),
    );
  return (
    <View
      class="min-h-0 flex-1"
      style={{ backgroundColor: props.colors.background }}
    >
      <View
        class="flex-row items-center justify-between px-6 py-3"
        style={{ gap: 12 }}
      >
        <Text
          class="text-[15px] font-semibold"
          style={{ color: props.colors.foreground }}
        >
          Граф
        </Text>
        <View class="flex-row items-center" style={{ gap: 8 }}>
          <Text class="text-[13px]" style={{ color: props.colors.muted }}>
            Показывать без связей
          </Text>
          <Toggle
            colors={props.colors}
            label="Показывать без связей"
            on={withUnlinked()}
            onPress={() => withUnlinked.set(!withUnlinked())}
          />
        </View>
      </View>
      <GraphLegend colors={props.colors} counts={size()?.kinds ?? {}} />
      <View
        class="min-h-0 flex-1"
        testID="note-graph-area"
        accessibilityLabel={summary()}
      >
        <NoteGraphView
          colors={props.colors}
          withUnlinked={withUnlinked()}
          hidden={hiddenKinds()}
          titleOf={props.titleOf}
          onShown={(next) => size.set(next)}
          onOpen={props.onOpen}
        />
        {size()?.nodes === 0 && (
          <View
            class="absolute inset-0 items-center justify-center px-6"
            style={{ gap: 6 }}
          >
            <Text
              class="text-[15px] font-medium"
              style={{ color: props.colors.foreground }}
            >
              {allHidden()
                ? "Все типы скрыты"
                : "Пока нет ссылок между заметками"}
            </Text>
            <Text class="text-[13px]" style={{ color: props.colors.muted }}>
              {allHidden()
                ? "Нажмите на тип в легенде, чтобы показать его."
                : "Наберите @ в заметке, чтобы сослаться на другую."}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
