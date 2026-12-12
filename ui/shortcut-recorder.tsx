import { View, Text, signal, effect, nativeComponent, type ViewRef } from "nsh";
import { Popover } from "nsh/base";
import { mixHex } from "./chrome";
import { Glyph } from "./glyph";
import { interfaceSize } from "./reading-size";
import type { ThemeColors } from "./themes";
import {
  baseKey,
  heldKeys,
  keyLabel,
  conflict,
  titles,
  shortcuts,
  saveShortcuts,
  recording,
  type ShortcutName,
  type Held,
} from "./app-shortcuts";

type Stroke = { key: string; modifiers: Held; repeat?: boolean };
const Listener = nativeComponent<{}, { held: Held; stroke: Stroke }>(
  "atlas.shortcut",
  { props: [], events: ["held", "stroke"] },
);

export function Keycaps(props: {
  keys: string[];
  colors: ThemeColors;
  large?: boolean;
  lit?: boolean;
}) {
  const c = props.colors;
  return (
    <View
      class="flex-row items-center justify-center"
      style={{ gap: props.large ? 5 : 3 }}
    >
      {props.keys.map((key) => (
        <View
          class="items-center justify-center"
          style={{
            backgroundColor: mixHex(
              c.card,
              props.lit ? c.accent : c.foreground,
              props.lit ? 0.16 : 0.09,
            ),
            borderRadius: props.large ? 7 : 4,
            height: props.large ? 32 : 19,
            minWidth: props.large ? 32 : 18,
            paddingHorizontal: props.large ? 8 : 5,
          }}
        >
          <Text
            style={{
              color: props.lit ? c.accent : c.muted,
              fontWeight: 600,
              fontSize: props.large ? 14 : 11,
            }}
          >
            {keyLabel(key)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function ShortcutRow(props: {
  name: ShortcutName;
  colors: ThemeColors;
  first: boolean;
}) {
  const c = props.colors;
  const name = props.name;
  const active = () => recording() === name;
  const keys = signal<string[]>([]);
  const error = signal("");
  const saved = signal(false);
  const pending = signal(false);
  const below = signal(false);
  let focus: ViewRef | null = null;
  let trigger: ViewRef | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  function close() {
    generation++;
    clearTimeout(timer);
    if (active()) {
      trigger?.focus();
      recording.set(null);
    }
  }
  effect(() => () => close());
  function open() {
    generation++;
    clearTimeout(timer);
    saved.set(false);
    pending.set(false);
    keys.set([]);
    error.set("");
    recording.set(name);
  }
  function held(m: Held) {
    if (!active() || pending() || saved()) return;
    const next = heldKeys(keys(), m);
    if (
      next.length > keys().length ||
      next.some((key) => !keys().includes(key))
    )
      error.set("");
    keys.set(next);
  }
  async function stroke(e: Stroke) {
    if (!active() || e.repeat) return;
    const key = baseKey(e.key);
    if (key === "escape") {
      close();
      return;
    }
    if (saved() || pending()) return;
    const parts = heldKeys(keys(), e.modifiers);
    if (["control", "shift", "alt", "meta", "platform"].includes(key)) {
      keys.set(parts);
      return;
    }
    const next = [...parts, key];
    keys.set(next);
    const binding = next.join("+");
    const warning = conflict(name, binding);
    error.set(warning ?? "");
    if (warning) return;
    pending.set(true);
    const id = generation;
    try {
      await saveShortcuts({ ...shortcuts(), [name]: binding });
      if (id !== generation || !active()) return;
      saved.set(true);
      timer = setTimeout(close, 850);
    } catch {
      if (id === generation) error.set("Не удалось сохранить");
    } finally {
      if (id === generation) pending.set(false);
    }
  }
  const wash = mixHex(c.card, c.foreground, 0.055);
  return (
    <View
      class="flex-row items-center"
      style={{
        gap: 8,
        paddingLeft: 15,
        paddingRight: 10,
        paddingVertical: 12,
        borderTopWidth: props.first ? 0 : 1,
        borderColor: c.border,
      }}
    >
      <Text
        class="min-w-0 flex-1"
        style={{
          color: c.foreground,
          fontSize: interfaceSize(),
          fontWeight: 500,
        }}
      >
        {titles[name]}
      </Text>
      <Popover
        open={active()}
        placement="top"
        align="end"
        margin={10}
        offset={6}
        onOpenChange={({ open: show }: { open: boolean }) =>
          show ? open() : close()
        }
        onOpen={() => focus?.focus()}
        onPosition={({ placement }: { placement: string }) =>
          below.set(placement === "bottom")
        }
        popupClass="rounded-2xl border"
        popupStyle={{
          width: 310,
          backgroundColor: c.card,
          borderColor: mixHex(c.card, c.foreground, 0.23),
          boxShadow: "0 8px 26px rgba(0,0,0,0.28)",
        }}
        trigger={
          <View
            focusable
            ref={(node) => {
              trigger = node;
            }}
            role="button"
            accessibilityLabel={`Изменить сочетание: ${titles[name]}`}
            class="flex-row items-center"
            hoverStyle={{ backgroundColor: wash }}
            style={{
              borderRadius: 6,
              padding: 5,
              cursor: "pointer",
              backgroundColor: active() ? wash : "transparent",
            }}
          >
            <Keycaps keys={shortcuts()[name].split("+")} colors={c} />
          </View>
        }
      >
        <View
          focusable
          captureKeys="all"
          ref={(node) => {
            focus = node;
          }}
          onKeyDown={stroke}
          class="items-center"
          style={{ paddingTop: 30 }}
        >
          {active() && (
            <Listener
              style={{ position: "absolute", width: 1, height: 1 }}
              onHeld={held}
              onStroke={stroke}
            />
          )}
          <View
            class="absolute"
            style={{
              right: 42,
              top: below() ? -6 : undefined,
              bottom: below() ? undefined : -6,
              width: 12,
              height: 12,
              backgroundColor: c.card,
              transform: [{ rotate: "45deg" }],
              pointerEvents: "none",
            }}
          />
          <View
            role="button"
            accessibilityLabel="Отменить запись"
            onPress={close}
            class="absolute items-center justify-center rounded-md"
            hoverStyle={{ backgroundColor: wash }}
            style={{
              right: 6,
              top: 6,
              width: 23,
              height: 23,
              cursor: "pointer",
            }}
          >
            <Glyph name="close" size={13} color={c.muted} />
          </View>
          <View style={{ opacity: keys().length ? 1 : 0.52 }}>
            <Keycaps
              colors={c}
              keys={keys().length ? keys() : ["mod", "shift", "space"]}
              large
              lit={keys().length > 0}
            />
          </View>
          <Text
            style={{
              marginTop: 12,
              marginBottom: 20,
              fontSize: error() ? 13 : 16,
              fontWeight: 500,
              color: error() || saved() ? c.accent : c.foreground,
              textAlign: "center",
            }}
          >
            {error() ||
              (saved()
                ? "Сочетание сохранено"
                : keys().length
                  ? "Запись…"
                  : "Нажмите сочетание")}
          </Text>
          <View
            class="w-full flex-row items-center"
            style={{
              padding: 13,
              gap: 8,
              borderTopWidth: 1,
              borderColor: c.border,
            }}
          >
            <Glyph name="keyboard" size={16} color={c.accent} />
            <Text
              class="flex-1 truncate"
              style={{ color: c.foreground, fontSize: 12 }}
            >
              {name === "sidebar" ? "Боковая панель" : titles[name]}
            </Text>
            {saved() ? (
              <Glyph name="check" size={16} color={c.accent} />
            ) : (
              <Text style={{ fontSize: 11, color: c.muted }}>Esc · Отмена</Text>
            )}
          </View>
        </View>
      </Popover>
    </View>
  );
}
