import { effect, nativeComponent, signal, Storage } from "nsh";
import { overlayOpen } from "./overlay";
import type { ThemeColors, TypeColors } from "./themes";

export type GraphKind = keyof TypeColors;
/// How many records of each kind the graph draws while the kind is on; a kind
/// there is none of is not named.
export type KindCounts = Partial<Record<GraphKind, number>>;

const KINDS: { key: GraphKind; label: string }[] = [
  { key: "note", label: "Заметки" },
  { key: "journal", label: "Дневник" },
  { key: "task", label: "Задачи" },
  { key: "project", label: "Проекты" },
  { key: "game", label: "Игры" },
  { key: "training", label: "Тренировки" },
];
const STORE = "mundus.atlas.graph.hidden.v1";

export const hiddenKinds = signal<GraphKind[]>([]);
let asked = false;
let chosen = false;

/// Brings back what was hidden the last time, once a run.
export function loadHiddenKinds() {
  if (asked || typeof Storage === "undefined") return;
  asked = true;
  void Storage.getItem(STORE).then((raw) => {
    // A press made meanwhile is the newer choice.
    if (!raw || chosen) return;
    const kept = raw.split(",");
    hiddenKinds.set(
      KINDS.map((kind) => kind.key).filter((key) => kept.includes(key)),
    );
  });
}

function toggleKind(key: GraphKind) {
  chosen = true;
  const hidden = hiddenKinds();
  const next = hidden.includes(key)
    ? hidden.filter((other) => other !== key)
    : [...hidden, key];
  hiddenKinds.set(next);
  if (typeof Storage !== "undefined")
    void Storage.setItem(STORE, next.join(","));
}

type LegendRow = {
  kind: GraphKind;
  label: string;
  count: number;
  shown: boolean;
  color: string;
};

/// The button and its list are drawn by the host (`graph_legend.rs`): nsh's
/// popovers get no mouse input above the graph's native view.
const NativeLegend = nativeComponent<
  { colors: ThemeColors; rows: LegendRow[]; open: boolean; covered: boolean },
  { toggle: { kind: GraphKind }; open: { open: boolean } }
>("atlas.graph.legend", {
  props: ["colors", "rows", "open", "covered"],
  events: ["toggle", "open"],
});

/// The «Легенда» button in the graph's lower left corner; it opens upwards the
/// kinds there are, each with its colour and number.
export function GraphLegend(props: {
  colors: ThemeColors;
  counts: KindCounts;
}) {
  const open = signal(false);
  effect(() => {
    if (overlayOpen()) open.set(false);
  });
  const rows = () =>
    KINDS.filter((kind) => props.counts[kind.key] !== undefined).map(
      ({ key, label }) => ({
        kind: key,
        label,
        count: props.counts[key] ?? 0,
        shown: !hiddenKinds().includes(key),
        color: props.colors.types[key],
      }),
    );
  // The box is the button, or the button and the list: a native component
  // takes every press in its box, so it is no bigger than what it shows.
  return (
    <NativeLegend
      testID="graph-legend"
      style={{
        position: "absolute",
        left: 12,
        bottom: 12,
        width: open() ? 208 : 96,
        height: open() ? 32 + 4 + 10 + 28 * rows().length : 32,
      }}
      colors={props.colors}
      rows={rows()}
      open={open()}
      covered={overlayOpen()}
      onToggle={(event) => toggleKind(event.kind)}
      onOpen={(event) => open.set(event.open)}
    />
  );
}
