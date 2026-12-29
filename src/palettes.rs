//! Atlas's theme table: the shared palettes in `palettes/shared.rs` (zeron
//! oklch→sRGB, maintained by hand, KOS-132) with the scheme Atlas wears by
//! default in front.

mod rune;
mod shared;

use std::sync::LazyLock;

use self::shared::{Palette, ThemeDef, THEMES as SHARED_THEMES};
use serde_json::{json, Value};

/// MonoAtlas: forged steel greys lit by a cobalt arc — the scheme
/// the shared table ships — with a warm brown dark set: the window's ground
/// darkest, the page a step above it, a card a step above that, and a tan
/// amber accent instead of the arc, the one the reference paints its check and
/// its button with. That palette carries no `accent_dim`, so the one here is
/// derived from the accent.
const MONOATLAS: ThemeDef = ThemeDef {
    key: "monoatlas",
    name: "MonoAtlas",
    light: Palette {
        bg: 0xf7f8fa,
        fg: 0x111820,
        muted_fg: 0x5f6a7a,
        border: 0xdde2ea,
        accent: 0x96631a,
        accent_fg: 0xffffff,
        accent_dim: 0xe8ddcd,
        secondary: 0xeef1f6,
        card: 0xffffff,
        popover: 0xffffff,
        sidebar_bg: 0xeff1f5,
        sidebar_divider: 0xdde2ea,
        destructive: 0xd5373c,
    },
    dark: Palette {
        bg: 0x222118,
        fg: 0xffffff,
        muted_fg: 0x8f8a80,
        border: 0x423b2d,
        accent: 0xcc9630,
        accent_fg: 0x1c1a14,
        accent_dim: 0x4e4228,
        secondary: 0x38332a,
        card: 0x363226,
        popover: 0x3a352c,
        sidebar_bg: 0x1b1a14,
        sidebar_divider: 0x262519,
        destructive: 0xe67b71,
    },
};

/// The tones of a page meant for paper (a note's PDF): white whatever theme the
/// window wears, with the inks of the default scheme's light set.
pub struct Paper {
    pub ink: u32,
    pub muted: u32,
    pub border: u32,
    pub accent: u32,
    pub wash: u32,
}

pub const PAPER: Paper = Paper {
    ink: MONOATLAS.light.fg,
    muted: MONOATLAS.light.muted_fg,
    border: MONOATLAS.light.border,
    accent: MONOATLAS.light.accent,
    wash: MONOATLAS.light.secondary,
};

/// Mundus: the scheme the Mundus Manager wears today — Yorha grey, a
/// neutral graphite ground with one near-white accent (`manager/ui/nsh-ui/palettes.ts`
/// `cobaltFoundry`/`cobaltFoundryLight`). `accent_dim` is derived from the accent.
const NU_PROSTO_MUNDUS: ThemeDef = ThemeDef {
    key: "nu-prosto-mundus",
    name: "Mundus",
    light: Palette {
        bg: 0xececeb,
        fg: 0x1c1d1e,
        muted_fg: 0x65686a,
        border: 0xcbcecd,
        accent: 0x43464a,
        accent_fg: 0xf7f7f6,
        accent_dim: 0x97999a,
        secondary: 0xe2e3e2,
        card: 0xf7f7f6,
        popover: 0xe6e7e6,
        sidebar_bg: 0xe2e3e2,
        sidebar_divider: 0xcbcecd,
        destructive: 0xa25b52,
    },
    dark: Palette {
        bg: 0x17181a,
        fg: 0xe6e7e8,
        muted_fg: 0x9a9d9f,
        border: 0x34383c,
        accent: 0xd7d9da,
        accent_fg: 0x17181a,
        accent_dim: 0x77787a,
        secondary: 0x121315,
        card: 0x1f2124,
        popover: 0x282a2e,
        sidebar_bg: 0x121315,
        sidebar_divider: 0x34383c,
        destructive: 0xc07a72,
    },
};

/// MonoAtlas first: `THEMES[0]` is the default scheme, then Mundus, then
/// the shared palettes and the OpenCode Rune table.
pub static THEMES: LazyLock<Vec<&'static ThemeDef>> = LazyLock::new(|| {
    [&MONOATLAS, &NU_PROSTO_MUNDUS]
        .into_iter()
        .chain(SHARED_THEMES)
        // Rune ships a `vercel` of its own; the shared table's wins, so a
        // stored theme key always resolves to exactly one palette.
        .chain(
            rune::RUNE_THEMES
                .iter()
                .filter(|t| !SHARED_THEMES.iter().any(|s| s.key == t.key)),
        )
        .collect()
});

/// Theme palettes sent to TSX so settings previews and optimistic updates use
/// the same colors as the native host.
pub fn choices_json() -> Vec<Value> {
    THEMES
        .iter()
        .map(|theme| {
            json!({
                "key": theme.key,
                "name": theme.name,
                "light": palette_json(&theme.light),
                "dark": palette_json(&theme.dark),
            })
        })
        .collect()
}

/// The colour of each kind of record besides notes, for a light page and for a
/// dark one. `ui/themes.ts` carries the same two sets.
const KINDS_ON_LIGHT: [(&str, u32); 5] = [
    ("journal", 0x0f7b8a),
    ("task", 0x2563c9),
    ("project", 0x7c3aad),
    ("game", 0x2e7d32),
    ("training", 0xc2334d),
];
const KINDS_ON_DARK: [(&str, u32); 5] = [
    ("journal", 0x4cc3d3),
    ("task", 0x6ea8ff),
    ("project", 0xc08bf0),
    ("game", 0x6fcf6f),
    ("training", 0xff7a8a),
];

/// One colour a kind; notes keep the colour their nodes always had.
fn kind_colors(palette: &Palette) -> Value {
    let light = [16, 8, 0]
        .map(|shift| (palette.bg >> shift) & 255)
        .iter()
        .sum::<u32>()
        > 3 * 127;
    let set = if light { KINDS_ON_LIGHT } else { KINDS_ON_DARK };
    let colors = [("note", palette.muted_fg)].into_iter().chain(set);
    Value::Object(
        colors
            .map(|(kind, value)| (kind.to_owned(), json!(format!("#{value:06x}"))))
            .collect(),
    )
}

pub(crate) fn palette_json(palette: &Palette) -> Value {
    let color = |value: u32| format!("#{value:06x}");
    json!({
        "background": color(palette.bg),
        "foreground": color(palette.fg),
        "muted": color(palette.muted_fg),
        "border": color(palette.border),
        "accent": color(palette.accent),
        "card": color(palette.card),
        // The ground the page lies on: the shell and the sidebar wear it, as a
        // colour of the palette rather than a mix the screens work out.
        "sidebar": color(palette.sidebar_bg),
        "types": kind_colors(palette),
    })
}

/// A palette as the component theme NSH draws itself with (`setTheme`): shadcn's
/// tokens, both appearances in one file. A table's grips, a selection, a scroll
/// bar and a menu read these, so the accent chosen here reaches them — the
/// shared theme's violet stays out of it.
pub fn nsh_theme(light: &Palette, dark: &Palette, accent: Option<u32>) -> Value {
    fn tokens(palette: &Palette, accent: u32) -> Value {
        let color = |value: u32| format!("#{value:06x}");
        json!({
            "background": color(palette.bg),
            "foreground": color(palette.fg),
            "card": color(palette.card),
            "card-foreground": color(palette.fg),
            "popover": color(palette.popover),
            "popover-foreground": color(palette.fg),
            "primary": color(accent),
            "primary-foreground": color(palette.accent_fg),
            "secondary": color(palette.secondary),
            "secondary-foreground": color(palette.fg),
            "muted": color(palette.secondary),
            "muted-foreground": color(palette.muted_fg),
            "accent": color(palette.accent_dim),
            "accent-foreground": color(palette.fg),
            "destructive": color(palette.destructive),
            "border": color(palette.border),
            "input": color(palette.border),
            "ring": color(accent),
            // What a selection is drawn with: the accent, as a wash.
            "selection": format!("#{accent:06x}38"),
            "sidebar": color(palette.sidebar_bg),
            "sidebar-foreground": color(palette.fg),
            "sidebar-border": color(palette.sidebar_divider),
        })
    }
    json!({
        "cssVars": {
            // Atlas's own typography and corners: NSH components read these
            // instead of borrowing another app's theme.
            "theme": {
                "font-sans": "Inter",
                "font-mono": "Geist Mono",
                "radius": "0.75rem",
                "radius-control": "0.5rem",
            },
            "light": tokens(light, accent.unwrap_or(light.accent)),
            "dark": tokens(dark, accent.unwrap_or(dark.accent)),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_kind_has_its_own_colour_and_notes_keep_theirs() {
        let themes = include_str!("../ui/themes.ts");
        for palette in [&THEMES[0].light, &THEMES[0].dark] {
            let types = palette_json(palette)["types"].clone();
            assert_eq!(types["note"], palette_json(palette)["muted"]);
            let types = types.as_object().unwrap();
            let colors: std::collections::HashSet<_> =
                types.values().map(|v| v.as_str().unwrap()).collect();
            assert_eq!((types.len(), colors.len()), (6, 6));
        }
        // The preview's copy says the same.
        for (kind, value) in KINDS_ON_LIGHT.iter().chain(&KINDS_ON_DARK) {
            let line = format!("{kind}: \"#{value:06x}\"");
            assert!(themes.contains(&line), "{line} is not in ui/themes.ts");
        }
    }

    #[test]
    fn palette_json_carries_every_color_the_ui_guard_requires() {
        // `isSnapshot` in ui/state.ts rejects a snapshot whose `colors` lack
        // any of these — including `sidebar`, which a hand-rolled colors
        // object once omitted, and the app then fell back to «Сегодня».
        for palette in [&THEMES[0].light, &THEMES[0].dark] {
            let json = palette_json(palette);
            for key in [
                "background",
                "foreground",
                "muted",
                "border",
                "accent",
                "card",
                "sidebar",
            ] {
                assert!(
                    json.get(key)
                        .is_some_and(|v| v.as_str().is_some_and(|s| s.len() == 7)),
                    "colors.{key} missing from palette_json"
                );
            }
        }
    }

    #[test]
    fn the_component_theme_wears_the_palette() {
        let theme = nsh_theme(&MONOATLAS.light, &MONOATLAS.dark, Some(0x123456));
        let css = &theme["cssVars"];
        // The accent is the app's, in both appearances — the shared violet is
        // nowhere in what NSH draws itself with.
        assert_eq!(css["light"]["primary"], "#123456");
        assert_eq!(css["dark"]["primary"], "#123456");
        assert_eq!(css["dark"]["ring"], "#123456");
        assert_eq!(css["dark"]["selection"], "#12345638");
        // Surfaces come from the palette, each appearance its own.
        assert_eq!(css["light"]["background"], "#f7f8fa");
        assert_eq!(css["dark"]["background"], "#222118");
        // The sidebar is the dark set's own ground, a step below the page.
        assert_eq!(css["dark"]["sidebar"], "#1b1a14");
        // Without an accent of its own, the palette keeps the one it has.
        let own = nsh_theme(&MONOATLAS.light, &MONOATLAS.dark, None);
        assert_eq!(own["cssVars"]["dark"]["primary"], "#cc9630");
        assert_eq!(own["cssVars"]["light"]["primary"], "#96631a");
    }

    #[test]
    fn the_table_is_monoatlas_then_mundus_then_shared_then_rune() {
        // MonoAtlas (the app's own) first, then Mundus, the seven
        // shared palettes, then the 47 OpenCode Rune themes minus the one key
        // they share (`vercel`) — the picker in the settings lists exactly
        // this table.
        assert_eq!(THEMES.len(), 1 + 1 + 7 + 47 - 1);
        assert_eq!(THEMES[0].key, "monoatlas");
        assert_eq!(THEMES[1].key, "nu-prosto-mundus");
        assert_eq!(THEMES[1].name, "Mundus");
        assert!(THEMES.iter().any(|t| t.key == "dracula"));
        assert!(THEMES.iter().any(|t| t.key == "tokyonight"));
        // Keys stay unique: a stored `light_theme` must resolve to one theme.
        let mut keys: Vec<_> = THEMES.iter().map(|t| t.key).collect();
        keys.sort_unstable();
        keys.dedup();
        assert_eq!(keys.len(), THEMES.len());
    }

    #[test]
    fn every_border_is_a_hairline_on_its_page() {
        // The Rune table once blended its borders the wrong way round, and
        // every card and rule was drawn nearly black on light, white on dark.
        fn luminance(color: u32) -> f64 {
            let channel = |shift: u32| {
                let c = f64::from((color >> shift) & 0xff) / 255.0;
                if c <= 0.03928 {
                    c / 12.92
                } else {
                    ((c + 0.055) / 1.055).powf(2.4)
                }
            };
            0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
        }
        fn contrast(a: u32, b: u32) -> f64 {
            let (a, b) = (luminance(a), luminance(b));
            (a.max(b) + 0.05) / (a.min(b) + 0.05)
        }
        for theme in THEMES.iter() {
            for palette in [&theme.light, &theme.dark] {
                for border in [palette.border, palette.sidebar_divider] {
                    let ratio = contrast(palette.bg, border);
                    assert!(
                        ratio < 3.0,
                        "{}: border {border:06x} at {ratio:.1}",
                        theme.key
                    );
                }
            }
        }
    }

    /// The theme the app opens with is Atlas's own file, `ui/theme.json`, and it
    /// is generated from the palette the app defaults to: the first frame
    /// already wears the scheme `setTheme` then keeps in sync, and nothing is
    /// borrowed from another app's theme.
    #[test]
    fn the_theme_file_is_generated_from_the_palette() {
        let expected = format!(
            "{}\n",
            serde_json::to_string_pretty(&nsh_theme(&MONOATLAS.light, &MONOATLAS.dark, None,))
                .unwrap()
        );
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/ui/theme.json");
        if std::env::var_os("ATLAS_THEME_WRITE").is_some() {
            std::fs::write(path, &expected).unwrap();
        }
        // A Windows checkout can hold the file with CRLF; the generated text is
        // LF-only, so line endings are normalised before the compare.
        let actual = std::fs::read_to_string(path)
            .unwrap_or_default()
            .replace("\r\n", "\n");
        assert_eq!(
            actual, expected,
            "ui/theme.json is stale: regenerate it with `ATLAS_THEME_WRITE=1 cargo test --bin atlas -- theme`"
        );
    }
}
