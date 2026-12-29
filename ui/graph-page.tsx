import { reduceMotion, signal, Storage, Text, View } from "nsh";
import { GraphLegend, hiddenKinds, loadHiddenKinds } from "./graph-legend";
import { GraphPhysics, graphPhysics, loadPhysics } from "./graph-physics";
import { NoteGraphView } from "./graph-view";
import type {
  GraphRecord,
  GraphSize,
  GraphSurfaceComponent,
} from "./graph-view";
import { noteBarTrailing } from "./chrome";
import {
  barControlTop,
  PAGE_BAR_FADE,
  PAGE_BAR_HEIGHT,
  PageBarGround,
} from "./page-bar";
import { secondarySize } from "./reading-size";
import { SWITCH_HEIGHT, SWITCH_TRACK, Toggle } from "./settings";
import type { ThemeColors } from "./themes";

const STORE = "mundus.atlas.graph.links.v1";
/// The line of the page's name.
const LINE = 24;

const linksOn = signal(true);
let asked = false;
let chosen = false;

/// Brings back the switch as it was left, once a run.
function loadLinksOn() {
  if (asked || typeof Storage === "undefined") return;
  asked = true;
  void Storage.getItem(STORE).then((raw) => {
    // A press made meanwhile is the newer choice.
    if (raw && !chosen) linksOn.set(raw !== "false");
  });
}

function toggleLinks() {
  chosen = true;
  const next = !linksOn();
  linksOn.set(next);
  if (typeof Storage !== "undefined") void Storage.setItem(STORE, String(next));
}

/// The page's name and the links' switch on the line of the window's buttons.
/// The graph runs up under them and fades out there, as a note's text does.
function GraphBar(props: { colors: ThemeColors }) {
  return (
    <View
      testID="graph-bar"
      class="absolute left-0 right-0 top-0"
      style={{
        height: PAGE_BAR_HEIGHT + PAGE_BAR_FADE,
        pointerEvents: "box-none",
      }}
    >
      <PageBarGround colors={props.colors} />
      <View
        class="absolute left-0 right-0 items-center justify-center"
        style={{
          top: barControlTop(LINE),
          height: LINE,
          pointerEvents: "none",
        }}
      >
        <Text
          class="font-medium"
          style={{ color: props.colors.foreground, fontSize: secondarySize() }}
        >
          Граф
        </Text>
      </View>
      {/* The window's top band moves the window and would keep the presses. */}
      <View
        class="absolute flex-row items-center"
        desktop={{ windowDrag: false }}
        style={{
          top: barControlTop(SWITCH_HEIGHT),
          right: noteBarTrailing(barControlTop(SWITCH_TRACK)),
          height: SWITCH_HEIGHT,
        }}
      >
        <View
          onPress={toggleLinks}
          role="none"
          class="h-full justify-center"
          style={{ paddingRight: 8, cursor: "pointer" }}
        >
          <Text class="text-[13px]" style={{ color: props.colors.muted }}>
            Показывать связи
          </Text>
        </View>
        <Toggle
          colors={props.colors}
          label="Показывать связи"
          on={linksOn()}
          onPress={toggleLinks}
        />
      </View>
    </View>
  );
}

/// Notes and the other records, with their links, as a graph. A press picks a note and lights up
/// its neighbours; a double press (or Enter) opens it.
export function GraphPage(props: {
  colors: ThemeColors;
  titleOf: (id: string, number: number) => string;
  graphInput: (event: unknown) => void;
  surface?: GraphSurfaceComponent;
  onOpen: (record: GraphRecord) => void;
}) {
  loadHiddenKinds();
  loadLinksOn();
  loadPhysics();
  // Unknown until the host has read the records.
  const size = signal<GraphSize | null>(null);
  // Set once: the legend and the sliders are mounted after the graph, so it is drawn over it.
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
        class="min-h-0 flex-1"
        testID="note-graph-area"
        accessibilityLabel={summary()}
      >
        <NoteGraphView
          colors={props.colors}
          links={{ on: linksOn(), fade: chosen && !reduceMotion() }}
          physics={graphPhysics()}
          hidden={hiddenKinds()}
          titleOf={props.titleOf}
          graphInput={props.graphInput}
          surface={props.surface}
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
              {allHidden() ? "Все типы скрыты" : "Пока нет записей"}
            </Text>
            <Text class="text-[13px]" style={{ color: props.colors.muted }}>
              {allHidden()
                ? "Откройте «Легенду» и включите тип."
                : "Создайте заметку, и она появится здесь."}
            </Text>
          </View>
        )}
        {known() && (
          <GraphLegend colors={props.colors} counts={size()?.kinds ?? {}} />
        )}
        {known() && <GraphPhysics colors={props.colors} />}
      </View>
      <GraphBar colors={props.colors} />
    </View>
  );
}
