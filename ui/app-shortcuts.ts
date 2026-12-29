import { keymap, signal, Storage } from "nsh";

export const titles = {
  sidebar: "Боковая панель — открыть/скрыть",
  create: "Новая задача",
  search: "Быстрый поиск",
  commands: "Команды",
  note: "Новая заметка",
  next: "Следующая вкладка",
  previous: "Предыдущая вкладка",
  close: "Закрыть вкладку",
  reload: "Обновить данные",
};
export type ShortcutName = keyof typeof titles;
export const names = Object.keys(titles) as ShortcutName[];
type Shortcuts = Record<ShortcutName, string>;
const defaults: Shortcuts = {
  sidebar: "mod+shift+b",
  create: "mod+n",
  search: "mod+k",
  commands: "mod+p",
  note: "mod+t",
  next: "ctrl+tab",
  previous: "ctrl+shift+tab",
  close: "mod+w",
  reload: "mod+r",
};
const storageKey = "mundus.atlas.shortcuts.v1";
export const shortcuts = signal<Shortcuts>(defaults);
export const recording = signal<ShortcutName | null>(null);
export const apple = () => keymap.label("mod+k").includes("⌘");
export type Held = {
  control: boolean;
  alt: boolean;
  shift: boolean;
  platform: boolean;
};
export function heldKeys(before: string[], held: Held) {
  const active = [
    held.control && (apple() ? "ctrl" : "mod"),
    held.alt && "alt",
    held.shift && "shift",
    held.platform && (apple() ? "mod" : "cmd"),
  ].filter(Boolean) as string[];
  return [
    ...before.filter((k) => active.includes(k)),
    ...active.filter((k) => !before.includes(k)),
  ];
}
const symbols: Record<string, string> = {
  left: "←",
  right: "→",
  up: "↑",
  down: "↓",
  escape: "ESC",
  backspace: "⌫",
  enter: "↵",
};
export function keyLabel(key: string) {
  const mod = apple()
    ? { mod: "⌘", ctrl: "⌃", alt: "⌥", shift: "⇧", cmd: "⌘" }
    : { mod: "CTRL", ctrl: "CTRL", alt: "ALT", shift: "SHIFT", cmd: "WIN" };
  return symbols[key] ?? mod[key as keyof typeof mod] ?? key.toUpperCase();
}
export function baseKey(raw: string) {
  const key = raw.toLowerCase().replace(/^arrow/, "");
  if (key === " ") return "space";
  const shifted = '~!@#$%^&*()_+{}|:"<>?'.indexOf(key);
  return shifted >= 0 ? "`1234567890-=[]\\;\u0027,./"[shifted] : key;
}
function identity(binding: string) {
  const parts = binding.split("+");
  const key = parts.pop();
  const mods = parts.map((m) => (m === "mod" ? (apple() ? "cmd" : "ctrl") : m));
  return [...mods.sort(), key].join("+");
}
function valid(binding: string) {
  const parts = binding.split("+");
  const key = parts.pop()!;
  const fn = /^f([1-9]|1\d|2[0-4])$/.test(key);
  if (
    !fn &&
    !/^(?:[a-z0-9]|enter|space|tab|backspace|delete|insert|up|down|left|right|home|end|pageup|pagedown|[-=\[\]\\;\u0027,./`])$/.test(
      key,
    )
  )
    return false;
  if (!parts.every((m) => ["ctrl", "alt", "shift", "mod", "cmd"].includes(m)))
    return false;
  const id = identity(binding);
  if (new Set(id.split("+")).size !== parts.length + 1) return false;
  return (
    (fn || parts.some((m) => m !== "shift")) &&
    ![
      "ctrl+q",
      "cmd+q",
      "cmd+h",
      "cmd+m",
      "alt+cmd+h",
      "cmd+ctrl+f",
      "alt+f4",
      "f11",
      "alt+tab",
      "ctrl+b",
      "cmd+b",
    ].includes(id)
  );
}
export function conflict(name: ShortcutName, binding: string) {
  if (/^shift\+[a-z]$/.test(binding))
    return `Shift+${binding.slice(-1).toUpperCase()} вводит букву. Добавьте ${apple() ? "⌘ или ⌥" : "Ctrl или Alt"}`;
  if (!valid(binding)) return "Попробуйте другое сочетание";
  const other = names.find(
    (n) => n !== name && identity(shortcuts()[n]) === identity(binding),
  );
  return other ? "Уже используется: " + titles[other] : null;
}
/// Where an action goes whose own default the person already gave to another.
const spare = ["mod+shift+p", "mod+alt+p", "mod+alt+shift+p"];
/// Saved bindings over the defaults. An action the save does not know (it came
/// with a later version) steps aside for the saved ones: a clash would throw
/// the person's whole set away. `null` when the saved ones clash themselves.
export function withSaved(saved: Record<string, unknown>): Shortcuts | null {
  const loaded = { ...defaults };
  const taken = new Set<string>();
  const missing: ShortcutName[] = [];
  for (const name of names) {
    const binding = saved[name];
    if (typeof binding !== "string" || !valid(binding)) {
      missing.push(name);
      continue;
    }
    if (taken.has(identity(binding))) return null;
    loaded[name] = binding;
    taken.add(identity(binding));
  }
  for (const name of missing) {
    const free = [defaults[name], ...spare].find(
      (binding) => !taken.has(identity(binding)),
    );
    if (!free) return null;
    loaded[name] = free;
    taken.add(identity(free));
  }
  return loaded;
}
let edited = false;
void Storage.getItem(storageKey).then((value) => {
  if (!value || edited) return;
  try {
    const loaded = withSaved(JSON.parse(value));
    if (loaded) shortcuts.set(loaded);
  } catch {
    /* Keep defaults for damaged preferences. */
  }
});
export async function saveShortcuts(next: Shortcuts = defaults) {
  edited = true;
  await Storage.setItem(storageKey, JSON.stringify(next));
  shortcuts.set(next);
}
