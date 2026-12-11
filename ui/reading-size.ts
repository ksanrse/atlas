import { signal, Storage } from "nsh";

export const textSize = signal(16);
export const codeSize = signal(14);
export const interfaceSize = signal(13);

/// The sidebar's rows: one step above the interface size, with a line box
/// seven above it — 14 and 20 at the default 13, which is where they sat when
/// both numbers were written into the class.
export const navSize = () => interfaceSize() + 1;
export const navLine = () => interfaceSize() + 7;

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
