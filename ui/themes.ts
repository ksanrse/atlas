import theme from "./theme.json";

/// The colours one appearance of a palette paints with: the page, the ink on
/// it, and the ground the page lies on.
export type ThemeColors = {
  background: string;
  foreground: string;
  muted: string;
  border: string;
  accent: string;
  card: string;
  sidebar: string;
};

export type PreviewTheme = {
  key: string;
  name: string;
  light: ThemeColors;
  dark: ThemeColors;
};

/// One appearance of the theme the host paints with. `ui/theme.json` is
/// written from the palette in `src/palettes.rs` (`ATLAS_THEME_WRITE=1 cargo
/// test --bin atlas -- theme`), and that test fails while the file is stale, so
/// reading it here is what keeps a screen from wearing a colour the host does
/// not paint — the accent included. The names differ: this side says `muted`
/// for the text a screenshot would call `muted-foreground`, and `accent` for
/// what shadcn calls `primary`.
function painted(tokens: {
  background: string;
  foreground: string;
  muted: string;
  border: string;
  card: string;
  sidebar: string;
  primary: string;
  "muted-foreground": string;
}): ThemeColors {
  return {
    background: tokens.background,
    foreground: tokens.foreground,
    muted: tokens["muted-foreground"],
    border: tokens.border,
    accent: tokens.primary,
    card: tokens.card,
    sidebar: tokens.sidebar,
  };
}

// MonoAtlas — the palette Atlas wears: the one `src/palettes.rs` puts in
// front of the shared table, read out of the theme that palette generates
// rather than copied beside it. Then «Ну просто мундус», the scheme the Mundus
// Manager wears today (Yorha grey).
export const previewThemes: PreviewTheme[] = [
  {
    key: "monoatlas",
    name: "MonoAtlas",
    light: painted(theme.cssVars.light),
    dark: painted(theme.cssVars.dark),
  },
  {
    key: "nu-prosto-mundus",
    name: "Ну просто мундус",
    light: {
      background: "#ececeb",
      foreground: "#1c1d1e",
      muted: "#65686a",
      border: "#cbcecd",
      accent: "#43464a",
      card: "#f7f7f6",
      sidebar: "#e2e3e2",
    },
    dark: {
      background: "#17181a",
      foreground: "#e6e7e8",
      muted: "#9a9d9f",
      border: "#34383c",
      accent: "#d7d9da",
      card: "#1f2124",
      sidebar: "#121315",
    },
  },
];

/// The ink that reads on a surface filled with `hex`: dark on the palette's
/// amber, white on the deeper amber of the light appearance.
export function accentMark(hex: string) {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  if (Number.isNaN(n)) return "#ffffff";
  const y =
    (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  return y > 140 ? "#1d1d1f" : "#ffffff";
}
