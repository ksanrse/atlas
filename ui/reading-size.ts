import { signal, Storage } from "nsh";

/// The type scale: one number, four tiers. `interfaceSize` is the chrome
/// tier — buttons, labels, the bar — and arrives from the appearance
/// settings (default 15). Every other tier is a step from it, so the whole
/// interface follows the one number the person chose:
///
///   caption    interface − 2   13 at the default — column heads, meta
///   secondary  interface − 1   14 — dates, hints
///   chrome     interface       15 — buttons, labels, the bar's title
///   content    interface + 1   16 — row titles, sidebar rows, composer
///
/// The reading size (the note body) is its own setting and sits on the
/// content tier at the defaults; code has its own setting too. Nothing in
/// the scale goes below 13 at the default — the small end stays readable.
export const textSize = signal(16);
export const codeSize = signal(15);
export const interfaceSize = signal(15);

export const captionSize = () => interfaceSize() - 2;
export const secondarySize = () => interfaceSize() - 1;
export const contentSize = () => interfaceSize() + 1;

/// The sidebar's rows sit on the content tier, with a line box seven above
/// the chrome tier — 16 and 22 at the default 15.
export const navSize = contentSize;
export const navLine = () => interfaceSize() + 7;

/// Editor headings as multiples of the reading size, so the reading-size
/// setting scales them too. At the default 16 these are the numbers the
/// editor always used: 28/36, 22/30, 18/26, 16/24, 15/22, 14/20.
export function headingFontSize(level: number): number {
  const t = textSize();
  if (level <= 1) return Math.round(t * 1.75);
  if (level === 2) return Math.round(t * 1.375);
  if (level === 3) return Math.round(t * 1.125);
  if (level === 4) return t;
  if (level === 5) return t - 1;
  return t - 2;
}

export function headingLineHeight(level: number): number {
  const base = [36, 30, 26, 24, 22, 20][level - 1] ?? 20;
  return Math.round((base * textSize()) / 16);
}

for (const [key, size] of [
  ["text", textSize],
  ["code", codeSize],
] as const) {
  const storageKey = `mundus.atlas.font.${key}`;
  void Storage.getItem(storageKey).then((value) => {
    const px = Number(value);
    if (px >= 12 && px <= 24) size.set(px);
  });
}

export function setReadingSize(kind: "text" | "code", px: number) {
  if (!Number.isFinite(px) || px < 12 || px > 24) return;
  (kind === "text" ? textSize : codeSize).set(px);
  void Storage.setItem(`mundus.atlas.font.${kind}`, String(px));
}
