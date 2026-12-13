//! The theme table Atlas inherited: seven palettes, each with a light and a
//! dark set of seventeen tokens (zeron `themes.css`, oklch→sRGB, maintained by
//! hand). `palettes.rs` puts the app's own Cobalt Foundry in front of them.

/// One appearance of a palette: thirteen `#rrggbb` tokens.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Palette {
    pub(crate) bg: u32,
    pub(crate) fg: u32,
    pub(crate) muted_fg: u32,
    pub(crate) border: u32,
    pub(crate) accent: u32,
    pub(crate) accent_fg: u32,
    pub(crate) accent_dim: u32,
    pub(crate) secondary: u32,
    pub(crate) card: u32,
    pub(crate) popover: u32,
    pub(crate) sidebar_bg: u32,
    pub(crate) sidebar_divider: u32,
    pub(crate) destructive: u32,
}

/// A named theme: the two appearances it gives.
#[derive(Debug)]
pub(crate) struct ThemeDef {
    pub(crate) key: &'static str,
    pub(crate) name: &'static str,
    pub(crate) light: Palette,
    pub(crate) dark: Palette,
}

pub(crate) const fn p(v: [u32; 13]) -> Palette {
    Palette {
        bg: v[0],
        fg: v[1],
        muted_fg: v[2],
        border: v[3],
        accent: v[4],
        accent_fg: v[5],
        accent_dim: v[6],
        secondary: v[7],
        card: v[8],
        popover: v[9],
        sidebar_bg: v[10],
        sidebar_divider: v[11],
        destructive: v[12],
    }
}

#[rustfmt::skip]
pub const THEMES: &[ThemeDef] = &[
    ThemeDef { key: "default", name: "Default", light: p([0xf8f7f9, 0x222027, 0x615f67, 0xdedde0, 0x7239ca, 0xf9f9fa, 0x986ed7, 0xebebed, 0xf3f2f4, 0xfafafb, 0xf3f2f4, 0xe2e1e4, 0xce222c]),
        dark: p([0x0d0c10, 0xe7e5ea, 0x8d8a94, 0x27262a, 0xaf94f9, 0x0c0a0f, 0x826eb8, 0x1c1b20, 0x131216, 0x18161c, 0x09080c, 0x1b1a1e, 0xfa686a]),
    },
    ThemeDef { key: "t3-chat", name: "T3 Chat", light: p([0xfaf5fa, 0x501854, 0x834588, 0xe6dae6, 0xa84370, 0xffffff, 0xbf7597, 0xf1c4e6, 0xfaf5fa, 0xffffff, 0xf3e4f6, 0xe6d4e9, 0xab4347]),
        dark: p([0x221d27, 0xd2c4de, 0xc2b6cf, 0x37313d, 0xa3004c, 0xefc0d8, 0x7f0842, 0x362d3d, 0x2c2632, 0x100a0e, 0x181117, 0x271f27, 0x301015]),
    },
    ThemeDef { key: "claymorphism", name: "Claymorphism", light: p([0xe7e5e4, 0x1e293b, 0x6b7280, 0xcfced0, 0x6366f1, 0xffffff, 0x888aed, 0xd6d3d1, 0xf5f5f4, 0xf5f5f4, 0xd6d3d1, 0xc7c5c5, 0xef4444]),
        dark: p([0x1e1b18, 0xe2e8f0, 0x9ca3af, 0x363432, 0x818cf8, 0x1e1b18, 0x656cb9, 0x3a3633, 0x2c2825, 0x2c2825, 0x3a3633, 0x474442, 0xef4444]),
    },
    ThemeDef { key: "claude", name: "Claude", light: p([0xfaf9f5, 0x3d3929, 0x83827d, 0xe3e2dd, 0xc96442, 0xffffff, 0xd78e74, 0xe9e6dc, 0xfaf9f5, 0xffffff, 0xf5f4ee, 0xe6e5de, 0x141413]),
        dark: p([0x262624, 0xc3c0b6, 0xb7b5a9, 0x393836, 0xd97757, 0xffffff, 0xa76049, 0xfaf9f5, 0x262624, 0x30302e, 0x1f1e1d, 0x2c2b29, 0xef4444]),
    },
    ThemeDef { key: "graphite", name: "Graphite", light: p([0xf0f0f0, 0x333333, 0x666666, 0xd9d9d9, 0x606060, 0xffffff, 0x888888, 0xe0e0e0, 0xf5f5f5, 0xf5f5f5, 0xeaeaea, 0xdbdbdb, 0xcc3333]),
        dark: p([0x1a1a1a, 0xd9d9d9, 0x808080, 0x313131, 0xa0a0a0, 0x1a1a1a, 0x7a7a7a, 0x303030, 0x202020, 0x202020, 0x1f1f1f, 0x2e2e2e, 0xe06666]),
    },
    ThemeDef { key: "amethyst-haze", name: "Amethyst Haze", light: p([0xf8f7fa, 0x3d3c4f, 0x6b6880, 0xe2e1e5, 0x8a79ab, 0xf8f7fa, 0xa99cc1, 0xdfd9ec, 0xffffff, 0xffffff, 0xf1eff5, 0xe3e1e8, 0xd95c5c]),
        dark: p([0x1a1823, 0xe0ddef, 0xa09aad, 0x32303b, 0xa995c9, 0x1a1823, 0x81729b, 0x5a5370, 0x232030, 0x232030, 0x16141e, 0x26242f, 0xe57373]),
    },
    ThemeDef { key: "vercel", name: "Vercel", light: p([0xfcfcfc, 0x000000, 0x525252, 0xdedede, 0x000000, 0xffffff, 0x474747, 0xebebeb, 0xffffff, 0xfcfcfc, 0xfcfcfc, 0xe8e8e8, 0xe54b4f]),
        dark: p([0x000000, 0xffffff, 0xa4a4a4, 0x1f1f1f, 0xffffff, 0x000000, 0xb8b8b8, 0x222222, 0x090909, 0x121212, 0x121212, 0x252525, 0xff5b5b]),
    },
];
