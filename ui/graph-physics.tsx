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
import type { ViewRef } from "nsh";
import { Slider } from "nsh/base";
import type { SliderRef, SliderValue } from "nsh/base";
import { overlayOpen, pagePressed, useFloating } from "./overlay";
import type { Rect } from "./overlay";
import type { ThemeColors } from "./themes";

/// The forces of the graph's layout; the host holds them to the same bounds
/// (`graph_sim::Params::tuned`).
const FORCES = [
  {
    key: "length",
    label: "Длина связи",
    min: 30,
    max: 300,
    step: 5,
    usual: 90,
  },
  {
    key: "repel",
    label: "Отталкивание",
    min: 50,
    max: 1500,
    step: 10,
    usual: 320,
  },
  {
    key: "pull",
    label: "Притяжение к центру",
    min: 0.005,
    max: 0.2,
    step: 0.005,
    usual: 0.04,
  },
  {
    key: "gap",
    label: "Зазор между точками",
    min: 0,
    max: 60,
    step: 2,
    usual: 22,
  },
] as const;

type Force = (typeof FORCES)[number];
type Forces = Record<Force["key"], number>;
/// `warm`: the person has changed them, so the graph moves to them; forces
/// brought back from the last time already gave the places it keeps.
export type Physics = Forces & { warm: boolean };

const STORE = "mundus.atlas.graph.physics.v1";

const usual = (): Forces =>
  Object.fromEntries(FORCES.map((f) => [f.key, f.usual])) as Forces;

const forces = signal<Forces>(usual());
let asked = false;
let chosen = false;

export const graphPhysics = (): Physics => ({ ...forces(), warm: chosen });

function kept(raw: string): Forces {
  const next = usual();
  let stored: Partial<Record<Force["key"], unknown>> | null = null;
  try {
    stored = JSON.parse(raw);
  } catch {
    return next;
  }
  for (const { key, min, max } of FORCES) {
    const value = stored?.[key];
    if (typeof value === "number" && Number.isFinite(value))
      next[key] = Math.min(Math.max(value, min), max);
  }
  return next;
}

/// Brings back the forces as they were left, once a run.
export function loadPhysics() {
  if (asked || typeof Storage === "undefined") return;
  asked = true;
  void Storage.getItem(STORE).then((raw) => {
    // A change made meanwhile is the newer choice.
    if (raw && !chosen) forces.set(kept(raw));
  });
}

function save() {
  if (typeof Storage !== "undefined")
    void Storage.setItem(STORE, JSON.stringify(untracked(forces)));
}

function change(key: Force["key"], value: SliderValue) {
  if (typeof value !== "number") return;
  chosen = true;
  // The steps of a small force come out with a tail of binary noise.
  forces.set({ ...untracked(forces), [key]: Math.round(value * 1000) / 1000 });
}

function reset() {
  chosen = true;
  forces.set(usual());
  save();
}

const shown = (force: Force, value: number) =>
  force.step < 1 ? value.toFixed(3).replace(".", ",") : String(value);

const WIDTH = 240;
const ROW = 40;
const BUTTON = 28;
const SPACE = 8;
const PADDING = 12;
const HEIGHT = 2 + 2 * PADDING + FORCES.length * (ROW + SPACE) + BUTTON;
const GAP = 4;
const OPEN_MS = 160;
const CLOSE_MS = 110;

/// The «Физика» button beside the legend's; it opens upwards the sliders of
/// the layout's forces. The graph leaves both the mouse in their boxes.
export function GraphPhysics(props: { colors: ThemeColors }) {
  const open = signal(false);
  const anchor = signal<ViewRef | null>(null);
  let first: SliderRef | undefined;
  effect(() => {
    if (overlayOpen()) open.set(false);
  });
  effect(() => {
    pagePressed();
    untracked(() => open.set(false));
  });
  const panel = (button: Rect): Rect => ({
    x: button.x,
    y: button.y - GAP - HEIGHT,
    width: WIDTH,
    height: HEIGHT,
  });
  const box = useFloating((button) =>
    open() ? [button, panel(button)] : [button],
  );
  const press = () => {
    anchor()?.focus();
    open.set(!open());
    // The panel is drawn over the window, out of the button's tab order.
    if (open()) setTimeout(() => open() && first?.focus(), 0);
  };
  return (
    <View style={{ position: "absolute", left: 116, bottom: 12 }}>
      <View
        ref={(node: ViewRef) => {
          box.ref(node);
          anchor.set(node);
        }}
        onLayout={box.onLayout}
        testID="graph-physics"
        role="button"
        accessibilityLabel="Физика"
        accessibilityState={{ expanded: open(), hasPopup: true }}
        focusable
        onPress={press}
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
          Физика
        </Text>
      </View>
      <Overlay
        anchor={anchor()}
        placement="top"
        align="start"
        offset={GAP}
        closing={!open()}
        style={{ pointerEvents: "box-none" }}
        onPressOutside={() => open.set(false)}
        onCancel={() => {
          open.set(false);
          anchor()?.focus();
        }}
      >
        <View
          testID="graph-physics-panel"
          role="group"
          accessibilityLabel="Физика графа"
          accessibilityElementsHidden={!open()}
          class="rounded-lg border"
          style={{
            width: WIDTH,
            height: HEIGHT,
            padding: PADDING,
            gap: SPACE,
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
          {FORCES.map((force, i) => (
            <View style={{ height: ROW }}>
              <View class="flex-row justify-between">
                <Text
                  class="text-[13px]"
                  style={{ color: props.colors.foreground }}
                >
                  {force.label}
                </Text>
                <Text class="text-[13px]" style={{ color: props.colors.muted }}>
                  {shown(force, forces()[force.key])}
                </Text>
              </View>
              <Slider
                ref={(slider: SliderRef) => {
                  if (i === 0) first = slider;
                }}
                testID={`graph-physics-${force.key}`}
                accessibilityLabel={force.label}
                value={forces()[force.key]}
                min={force.min}
                max={force.max}
                step={force.step}
                disabled={!open()}
                onChange={(event) => change(force.key, event.value)}
                onChangeEnd={save}
                class="w-full"
                trackClass="h-5 justify-center"
                indicatorClass="h-1 rounded-full"
                indicatorStyle={{ backgroundColor: props.colors.border }}
                rangeClass="rounded-full"
                rangeStyle={{ backgroundColor: props.colors.accent }}
                thumbClass="size-3 rounded-full focus-visible:size-4"
                thumbStyle={{ backgroundColor: props.colors.foreground }}
              />
            </View>
          ))}
          <View
            testID="graph-physics-reset"
            role="button"
            accessibilityLabel="Сбросить"
            focusable={open()}
            onPress={reset}
            class="items-center justify-center rounded-md border"
            style={{
              height: BUTTON,
              cursor: "pointer",
              borderColor: props.colors.border,
            }}
            hoverStyle={{ backgroundColor: props.colors.background }}
            focusVisibleStyle={{ borderColor: props.colors.accent }}
          >
            <Text
              class="text-[13px]"
              style={{ color: props.colors.foreground }}
            >
              Сбросить
            </Text>
          </View>
        </View>
      </Overlay>
    </View>
  );
}
