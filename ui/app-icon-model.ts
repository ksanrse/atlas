import { colorScheme, effect, platform, signal, Storage, untracked } from "nsh";
import { appIcons } from "./app-icons";

const KEY = "mundus.atlas.app-icon.v1";
export const iconPalettes = [
  "Eclipse",
  "Sirius",
  "Venus",
  "Orion",
  "Aurora",
] as const;
export const iconModes = {
  dynamic: "Авто",
  light: "Светлая",
  dark: "Тёмная",
  color: "Цветная",
} as const;
type Palette = (typeof iconPalettes)[number];
type Mode = keyof typeof iconModes;
type Choice = { palette: Palette; mode: Mode };
const initial: Choice = { palette: "Eclipse", mode: "dynamic" };
export const appIconChoice = signal<Choice>(initial);
export const canPickAppIcon = () => platform.os === "macos";

// Keep the existing storage keys, including fixed looks such as orionDark.
function key(palette: Palette, mode: Mode) {
  return palette === "Eclipse"
    ? mode
    : palette.toLowerCase() + mode[0].toUpperCase() + mode.slice(1);
}

function decode(stored: string | null): Choice {
  if (stored) {
    for (const palette of iconPalettes) {
      for (const mode of Object.keys(iconModes) as Mode[]) {
        if (key(palette, mode) === stored) return { palette, mode };
      }
    }
  }
  return initial;
}

export function iconPreview(palette: Palette, mode: Mode, dark = false) {
  const look = mode === "dynamic" ? (dark ? "dark" : "light") : mode;
  return appIcons[key(palette, look) as keyof typeof appIcons];
}

type Command = (name: string, args: unknown) => void;
const dockCommand = signal<Command | null>(null);

// Eclipse can use the native bundle icon, including macOS tinting. For other
// palettes follow the active appearance only while Auto is selected.
effect(() => {
  const command = dockCommand();
  if (!command) return;
  const { palette, mode } = appIconChoice();
  const look =
    mode === "dynamic" && palette !== "Eclipse" ? colorScheme() : mode;
  untracked(() => command("app-icon.set", { icon: key(palette, look) }));
});

export async function restoreAppIcon(command: Command) {
  if (!canPickAppIcon()) return;
  const stored = await Storage.getItem(KEY);
  // Don't overwrite a selection made while storage was loading.
  if (appIconChoice() === initial) appIconChoice.set(decode(stored));
  dockCommand.set(command);
}

export function pickAppIcon(change: Partial<Choice>) {
  const choice = { ...appIconChoice(), ...change };
  appIconChoice.set(choice);
  void Storage.setItem(KEY, key(choice.palette, choice.mode));
}

export function currentAppIcon(dark: boolean): string {
  if (!canPickAppIcon()) return appIcons.dark;
  const { palette, mode } = appIconChoice();
  return iconPreview(palette, mode, dark);
}
