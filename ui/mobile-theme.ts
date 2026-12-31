import {
  colorScheme,
  computed,
  effect,
  setColorScheme,
  signal,
  Storage,
} from "nsh";
import { colorAlpha } from "./chrome";
import { applyShellTheme } from "./shell-theme";
import { previewThemes } from "./themes";
import type { PreviewTheme, ThemeColors } from "./themes";
import baseTheme from "./theme.json";

export type MobileThemeMode = "system" | "light" | "dark";

const APPEARANCE_KEY = "mundus.atlas.mobile.appearance.v1";

export const themeMode = signal<MobileThemeMode>("system");
export const paletteKey = signal<string>("monoatlas");

let loaded = false;

function currentPreviewTheme(): PreviewTheme {
  return (
    previewThemes.find((item) => item.key === paletteKey()) ?? previewThemes[0]
  );
}

export const mobileDark = computed<boolean>(() => {
  const mode = themeMode();
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return colorScheme() === "dark";
});

export const mobileColors = computed<ThemeColors>(() => {
  const chosen = currentPreviewTheme();
  return mobileDark() ? chosen.dark : chosen.light;
});

export const mobileThemeStamp = computed(
  () => `${paletteKey()}:${mobileDark() ? "dark" : "light"}`,
);

/// Ultra-subtle Linear hairline divider/outline derived from foreground alpha
/// rather than heavy opaque borders.
export function mobileHairline(): string {
  const c = mobileColors();
  return colorAlpha(c.foreground, mobileDark() ? 0.09 : 0.08);
}

/// Restrained recessed fill for chips, search inputs, and active tab pills.
export function mobileSubtleFill(strong = false): string {
  const c = mobileColors();
  if (strong) return colorAlpha(c.foreground, mobileDark() ? 0.13 : 0.085);
  return colorAlpha(c.foreground, mobileDark() ? 0.07 : 0.045);
}

/// Dense, minimally translucent frosted surface for the floating bottom dock
/// (~94% opaque so underlying text never bleeds through sharply).
export function mobileDockSurface(): string {
  const c = mobileColors();
  return mobileDark() ? colorAlpha("#232429", 0.94) : colorAlpha(c.card, 0.95);
}

/// Crisp hairline border around the floating dock capsules.
export function mobileGlassBorder(): string {
  const c = mobileColors();
  return colorAlpha(c.foreground, mobileDark() ? 0.13 : 0.1);
}

/// Vertical fade scrim behind the floating bottom dock so scrolling content
/// dissolves cleanly beneath the dock without rectangular shadow artifacts.
export function mobileBottomScrim(): string {
  const bg = mobileColors().background;
  return `linear-gradient(180deg, ${colorAlpha(bg, 0)} 0%, ${colorAlpha(bg, 0.72)} 45%, ${colorAlpha(bg, 0.95)} 78%, ${bg} 100%)`;
}

function nshThemeFor(theme: PreviewTheme) {
  if (theme.key === "monoatlas") return baseTheme;
  const mapVars = (c: ThemeColors, dark: boolean) => ({
    background: c.background,
    foreground: c.foreground,
    card: c.card,
    "card-foreground": c.foreground,
    popover: c.card,
    "popover-foreground": c.foreground,
    primary: c.accent,
    "primary-foreground": dark ? "#141517" : "#ffffff",
    secondary: c.sidebar,
    "secondary-foreground": c.foreground,
    muted: c.sidebar,
    "muted-foreground": c.muted,
    accent: c.sidebar,
    "accent-foreground": c.foreground,
    border: c.border,
    input: c.border,
    ring: c.accent,
    sidebar: c.sidebar,
    "sidebar-foreground": c.foreground,
  });
  return {
    cssVars: {
      theme: baseTheme.cssVars.theme,
      light: { ...baseTheme.cssVars.light, ...mapVars(theme.light, false) },
      dark: { ...baseTheme.cssVars.dark, ...mapVars(theme.dark, true) },
    },
  };
}

function persistAppearance() {
  if (!loaded) return;
  void Storage.setItem(
    APPEARANCE_KEY,
    JSON.stringify({ mode: themeMode(), palette: paletteKey() }),
  );
}

export function setThemeMode(mode: MobileThemeMode) {
  themeMode.set(mode);
  persistAppearance();
}

export function setPaletteKey(key: string) {
  if (!previewThemes.some((item) => item.key === key)) return;
  paletteKey.set(key);
  persistAppearance();
}

export function initMobileTheme() {
  void Storage.getItem(APPEARANCE_KEY).then((raw) => {
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          mode?: MobileThemeMode;
          palette?: string;
        };
        if (
          parsed.mode === "system" ||
          parsed.mode === "light" ||
          parsed.mode === "dark"
        ) {
          themeMode.set(parsed.mode);
        }
        if (
          parsed.palette &&
          previewThemes.some((item) => item.key === parsed.palette)
        ) {
          paletteKey.set(parsed.palette);
        }
      } catch {
        /* ignore malformed stored appearance */
      }
    }
    loaded = true;
  });

  effect(() => {
    const mode = themeMode();
    if (typeof setColorScheme === "function") setColorScheme(mode);
  });

  effect(() => {
    applyShellTheme(nshThemeFor(currentPreviewTheme()));
  });
}
