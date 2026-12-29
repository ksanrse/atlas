import { signal, Storage, Text, View } from "nsh";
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

/// The kinds there are, each with its colour and number; a press hides one and
/// shows it again.
export function GraphLegend(props: {
  colors: ThemeColors;
  counts: KindCounts;
}) {
  const present = () =>
    KINDS.filter((kind) => props.counts[kind.key] !== undefined);
  return (
    <View class="flex-row flex-wrap px-5 pb-2" style={{ gap: 4 }}>
      <Each of={present()} key={(kind: (typeof KINDS)[number]) => kind.key}>
        {(item) => {
          const key = item().key;
          const label = item().label;
          const off = () => hiddenKinds().includes(key);
          const count = () => props.counts[key] ?? 0;
          return (
            <View
              role="button"
              focusable
              accessibilityLabel={`${label}: ${count()}, ${off() ? "скрыты" : "показаны"}`}
              accessibilityState={{ selected: !off() }}
              onPress={() => toggleKind(key)}
              class="h-7 flex-row items-center rounded-[8px] border px-2"
              hoverStyle={{ backgroundColor: props.colors.card }}
              focusVisibleStyle={{ borderColor: props.colors.accent }}
              style={{
                gap: 6,
                cursor: "pointer",
                borderColor: props.colors.background,
              }}
            >
              <View
                class="rounded-full border"
                style={{
                  width: 9,
                  height: 9,
                  borderColor: props.colors.types[key],
                  backgroundColor: off()
                    ? props.colors.background
                    : props.colors.types[key],
                }}
              />
              <Text
                class="text-[13px]"
                style={{
                  color: off() ? props.colors.muted : props.colors.foreground,
                }}
              >
                {label}
              </Text>
              <Text class="text-[13px]" style={{ color: props.colors.muted }}>
                {String(count())}
              </Text>
            </View>
          );
        }}
      </Each>
    </View>
  );
}
