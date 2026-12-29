import { signal, Storage, Text, View } from "nsh";
import { GraphLegend, hiddenKinds, loadHiddenKinds } from "./graph-legend";
import { NoteGraphView } from "./graph-view";
import type { GraphRecord, GraphSize } from "./graph-view";
import { Toggle } from "./settings";
import type { ThemeColors } from "./themes";

const STORE = "mundus.atlas.graph.unlinked.v1";

const withUnlinked = signal(true);
let asked = false;
let chosen = false;

/// Brings back the switch as it was left, once a run.
function loadWithUnlinked() {
  if (asked || typeof Storage === "undefined") return;
  asked = true;
  void Storage.getItem(STORE).then((raw) => {
    // A press made meanwhile is the newer choice.
    if (raw && !chosen) withUnlinked.set(raw !== "false");
  });
}

function toggleUnlinked() {
  chosen = true;
  const next = !withUnlinked();
  withUnlinked.set(next);
  if (typeof Storage !== "undefined") void Storage.setItem(STORE, String(next));
}

/// Notes and the other records, with their links, as a graph. A press picks a note and lights up
/// its neighbours; a double press (or Enter) opens it.
export function GraphPage(props: {
  colors: ThemeColors;
  titleOf: (id: string, number: number) => string;
  onOpen: (record: GraphRecord) => void;
}) {
  loadHiddenKinds();
  loadWithUnlinked();
  // Unknown until the host has read the records.
  const size = signal<GraphSize | null>(null);
  // Set once: the legend is mounted after the graph, so it is drawn over it.
  const known = signal(false);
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
      testID="graph-page"
      style={{ backgroundColor: props.colors.background }}
    >
      <View
        class="flex-row items-center justify-between py-3 pl-6 pr-3"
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
            onPress={toggleUnlinked}
          />
        </View>
      </View>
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
          onShown={(next) => {
            size.set(next);
            known.set(true);
          }}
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
              {allHidden() ? "Все типы скрыты" : "Пока нет связей"}
            </Text>
            <Text class="text-[13px]" style={{ color: props.colors.muted }}>
              {allHidden()
                ? "Откройте «Легенду» и включите тип."
                : withUnlinked()
                  ? "Наберите @ в заметке, чтобы сослаться на другую."
                  : "Включите «Показывать без связей», чтобы увидеть все записи."}
            </Text>
          </View>
        )}
        {known() && (
          <GraphLegend colors={props.colors} counts={size()?.kinds ?? {}} />
        )}
      </View>
    </View>
  );
}
