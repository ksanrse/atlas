import {
  effect,
  Overlay,
  reduceMotion,
  signal,
  Storage,
  Text,
  untracked,
  View,
} from "nsh";
import type { KeyEvent, ViewRef } from "nsh";
import { overlayOpen, pagePressed, useFloating } from "./overlay";
import type { Rect } from "./overlay";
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

const WIDTH = 208;
const ROW = 28;
const GAP = 4;
const OPEN_MS = 160;
const CLOSE_MS = 110;

/// The row an arrow moves to; `at` is undefined while the list is closed, null
/// while no row is picked. Null: the key is not the legend's.
export function arrowed(
  key: string,
  at: number | null | undefined,
  last: number,
): number | null {
  if (key === "ArrowUp") return at == null ? last : Math.max(at - 1, 0);
  if (key === "ArrowDown" && at !== undefined)
    return at === null ? 0 : Math.min(at + 1, last);
  return null;
}

/// The «Легенда» button in the graph's lower left corner; it opens upwards the
/// kinds there are, each with its colour and number. The graph leaves both the
/// mouse in their boxes.
export function GraphLegend(props: {
  colors: ThemeColors;
  counts: KindCounts;
}) {
  const open = signal(false);
  // The row the arrows are on.
  const active = signal<number | null>(null);
  const anchor = signal<ViewRef | null>(null);
  const show = (next: boolean) => {
    open.set(next);
    if (!next) active.set(null);
  };
  effect(() => {
    if (overlayOpen()) show(false);
  });
  effect(() => {
    pagePressed();
    untracked(() => show(false));
  });
  const rows = (): LegendRow[] =>
    KINDS.filter((kind) => props.counts[kind.key] !== undefined).map(
      ({ key, label }) => ({
        kind: key,
        label,
        count: props.counts[key] ?? 0,
        shown: !hiddenKinds().includes(key),
        color: props.colors.types[key],
      }),
    );
  // The list's box as its styles make it: the rows, the padding and the border.
  const list = (button: Rect): Rect => {
    const height = 10 + ROW * rows().length;
    return { x: button.x, y: button.y - GAP - height, width: WIDTH, height };
  };
  const box = useFloating((button) =>
    open() ? [button, list(button)] : [button],
  );
  // Enter and space come as a press.
  const press = () => {
    // A click leaves the keyboard where it was: take it, for the arrows.
    anchor()?.focus();
    const at = active();
    const row = at === null ? undefined : rows()[at];
    if (open() && row) toggleKind(row.kind);
    else show(!open());
  };
  const stroke = (event: KeyEvent) => {
    const { alt, control, platform } = event.modifiers;
    if (alt || control || platform) return;
    const last = rows().length - 1;
    const next = arrowed(event.key, open() ? active() : undefined, last);
    if (next === null) return;
    show(true);
    active.set(next);
  };
  return (
    <View style={{ position: "absolute", left: 12, bottom: 12 }}>
      <View
        ref={(node: ViewRef) => {
          box.ref(node);
          anchor.set(node);
        }}
        onLayout={box.onLayout}
        testID="graph-legend"
        role="button"
        accessibilityLabel="Легенда"
        accessibilityState={{ expanded: open(), hasPopup: true }}
        focusable
        captureKeys={["up", "down"]}
        onKeyDown={stroke}
        onPress={press}
        onMouseEnter={() => active.set(null)}
        class="items-center justify-center rounded-lg border"
        style={{
          width: 96,
          height: 32,
          cursor: "pointer",
          borderColor: props.colors.border,
          backgroundColor: props.colors.card,
        }}
        focusVisibleStyle={{ borderColor: props.colors.accent }}
      >
        <Text class="text-[13px]" style={{ color: props.colors.foreground }}>
          Легенда
        </Text>
      </View>
      <Overlay
        anchor={anchor()}
        placement="top"
        align="start"
        offset={GAP}
        closing={!open()}
        style={{ pointerEvents: "box-none" }}
        onPressOutside={() => show(false)}
        onCancel={() => show(false)}
      >
        <View
          testID="graph-legend-list"
          role="menu"
          accessibilityLabel="Типы на графе"
          accessibilityElementsHidden={!open()}
          class="rounded-lg border"
          style={{
            width: WIDTH,
            padding: 4,
            borderColor: props.colors.border,
            backgroundColor: props.colors.card,
            pointerEvents: open() ? "auto" : "none",
            opacity: open() ? 1 : 0,
            transform: [{ translateY: open() ? 0 : 8 }],
            transitionProperty: "transform, opacity",
            transitionDuration: reduceMotion()
              ? "0ms"
              : `${open() ? OPEN_MS : CLOSE_MS}ms`,
            transitionTimingFunction: "ease-out",
          }}
        >
          {rows().map((row, i) => (
            <View
              testID={`graph-legend-${row.kind}`}
              role="menuitemcheckbox"
              accessibilityLabel={`${row.label}: ${row.count}, ${row.shown ? "показаны" : "скрыты"}`}
              accessibilityState={{ checked: row.shown }}
              focusable={false}
              onPress={() => {
                active.set(null);
                toggleKind(row.kind);
                anchor()?.focus();
              }}
              class="flex-row items-center rounded-md px-2"
              style={{
                height: ROW,
                gap: 8,
                cursor: "pointer",
                backgroundColor:
                  active() === i ? props.colors.background : "transparent",
              }}
              hoverStyle={{ backgroundColor: props.colors.background }}
            >
              <View
                class="rounded-full border"
                style={{
                  width: 9,
                  height: 9,
                  borderColor: row.color,
                  backgroundColor: row.shown ? row.color : "transparent",
                }}
              />
              <Text
                class="flex-1 text-[13px]"
                style={{
                  color: row.shown
                    ? props.colors.foreground
                    : props.colors.muted,
                }}
              >
                {row.label}
              </Text>
              <Text class="text-[13px]" style={{ color: props.colors.muted }}>
                {String(row.count)}
              </Text>
              <Text
                class="text-[13px]"
                style={{ width: 12, color: props.colors.foreground }}
              >
                {row.shown ? "✓" : ""}
              </Text>
            </View>
          ))}
        </View>
      </Overlay>
    </View>
  );
}
