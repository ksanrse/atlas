import theme from "./theme.json";

/// One colour a kind of record: the graph's nodes and whatever else names a
/// kind. The host sends the same (`src/palettes.rs`).
export type TypeColors = {
  note: string;
  journal: string;
  task: string;
  project: string;
  game: string;
  training: string;
};

const KINDS_ON_LIGHT = {
  journal: "#0f7b8a",
  task: "#2563c9",
  project: "#7c3aad",
  game: "#2e7d32",
  training: "#c2334d",
};

const KINDS_ON_DARK = {
  journal: "#4cc3d3",
  task: "#6ea8ff",
  project: "#c08bf0",
  game: "#6fcf6f",
  training: "#ff7a8a",
};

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
  types: TypeColors;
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
function painted(
  kinds: typeof KINDS_ON_LIGHT,
  tokens: {
    background: string;
    foreground: string;
    muted: string;
    border: string;
    card: string;
    sidebar: string;
    primary: string;
    "muted-foreground": string;
  },
): ThemeColors {
  return {
    types: { note: tokens["muted-foreground"], ...kinds },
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
// rather than copied beside it. Then Mundus, the scheme the Mundus
// Manager wears today (Yorha grey).
export const previewThemes: PreviewTheme[] = [
  {
    key: "monoatlas",
    name: "MonoAtlas",
    light: painted(KINDS_ON_LIGHT, theme.cssVars.light),
    dark: painted(KINDS_ON_DARK, theme.cssVars.dark),
  },
  {
    key: "nu-prosto-mundus",
    name: "Mundus",
    light: {
      background: "#ececeb",
      foreground: "#1c1d1e",
      muted: "#65686a",
      border: "#cbcecd",
      accent: "#43464a",
      card: "#f7f7f6",
      sidebar: "#e2e3e2",
      types: { note: "#65686a", ...KINDS_ON_LIGHT },
    },
    dark: {
      background: "#17181a",
      foreground: "#e6e7e8",
      muted: "#9a9d9f",
      border: "#34383c",
      accent: "#d7d9da",
      card: "#1f2124",
      sidebar: "#121315",
      types: { note: "#9a9d9f", ...KINDS_ON_DARK },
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
