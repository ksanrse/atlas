// The app's icon a person picked. "dynamic" is the one the system draws: it
// follows the light, dark and tinted looks of macOS by itself.
import { platform, signal, Storage } from "nsh";
import { appIcons } from "./app-icons";

export type AppIconChoice = "dynamic" | "light" | "dark" | "color";
const KEY = "mundus.atlas.app-icon.v1";

export const appIconChoice = signal<AppIconChoice>("dynamic");
let chosen = false;
let send: (name: string, args: unknown) => void = () => {};

/// Only the Dock changes its icon while the app runs; elsewhere the icon is
/// the executable's, in its dark look.
export const canPickAppIcon = () => platform.os === "macos";

const apply = () => {
  if (canPickAppIcon()) send("app-icon.set", { icon: appIconChoice() });
};

/// Puts the stored choice on the Dock through the core's `command`.
export async function restoreAppIcon(command: typeof send) {
  send = command;
  const stored = await Storage.getItem(KEY);
  // A choice made meanwhile is the newer one.
  if (chosen) return;
  if (stored === "light" || stored === "dark" || stored === "color")
    appIconChoice.set(stored);
  apply();
}

export function pickAppIcon(choice: AppIconChoice) {
  chosen = true;
  appIconChoice.set(choice);
  apply();
  void Storage.setItem(KEY, choice);
}

/// The picture of the icon the app wears now.
export function currentAppIcon(dark: boolean): string {
  if (!canPickAppIcon()) return appIcons.dark;
  const choice = appIconChoice();
  return appIcons[choice === "dynamic" ? (dark ? "dark" : "light") : choice];
}
