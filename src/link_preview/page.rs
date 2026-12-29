//! What a page says about itself: its name and its icons. Only the tokens of
//! the markup are read, no tree is built: the few tags that matter carry
//! everything in themselves.

use std::cmp::Reverse;

use encoding_rs::{Encoding, UTF_8, WINDOWS_1251, WINDOWS_1252};
use html5ever::{
    tendril::StrTendril,
    tokenizer::{
        states::{Rawtext, Rcdata, ScriptData},
        BufferQueue, Tag, TagKind, Token, TokenSink, TokenSinkResult, Tokenizer,
    },
};
use url::Url;

/// A name longer than this is cut: it stands in a line of text.
const TITLE_CHARS: usize = 200;
/// Where a page declares its encoding, as browsers look for it (they read the
/// first 1024 bytes; real pages are later than that).
const CHARSET_BYTES: usize = 4096;
/// The side an icon is wanted at: 20 pt on a dense screen, with some to spare.
const WANTED: u32 = 48;

#[derive(Default)]
pub(super) struct Page {
    og_title: Option<String>,
    title: Option<String>,
    charset: Option<String>,
    base: Option<String>,
    links: Vec<Link>,
    /// Past `</head>` or into `<body>`: the names and icons have been said.
    pub head_ended: bool,
    in_title: bool,
    /// Inside an `<svg>`, whose `<title>` names the drawing.
    svg_depth: usize,
}

struct Link {
    href: String,
    /// The smaller, the better the icon suits.
    rank: u32,
}

/// Reads the markup in `bytes`, which may end anywhere.
pub(super) fn read(bytes: &[u8], charset: Option<&str>) -> Page {
    parse(&encoding(bytes, charset).decode(bytes).0)
}

/// A byte order mark wins over this in `decode`. Then the header, the page's
/// own word, and the bytes themselves; a page of neither is most likely an old
/// Russian one.
fn encoding(bytes: &[u8], charset: Option<&str>) -> &'static Encoding {
    let named = |name: &str| Encoding::for_label(name.trim().as_bytes());
    if let Some(encoding) = charset.and_then(named) {
        return encoding;
    }
    let head = &bytes[..bytes.len().min(CHARSET_BYTES)];
    let declared = parse(&WINDOWS_1252.decode_without_bom_handling(head).0).charset;
    if let Some(encoding) = declared.as_deref().and_then(named) {
        // A page that can be read this far is not UTF-16, whatever it says.
        return encoding.output_encoding();
    }
    match std::str::from_utf8(bytes) {
        Err(error) if error.error_len().is_some() => WINDOWS_1251,
        _ => UTF_8,
    }
}

fn parse(text: &str) -> Page {
    let mut input = BufferQueue::default();
    input.push_back(StrTendril::from(text));
    let mut tokenizer = Tokenizer::new(Page::default(), Default::default());
    let _ = tokenizer.feed(&mut input);
    tokenizer.end();
    tokenizer.sink
}

impl TokenSink for Page {
    type Handle = ();

    fn process_token(&mut self, token: Token, _line: u64) -> TokenSinkResult<()> {
        match token {
            Token::TagToken(tag) => return self.tag(&tag),
            Token::CharacterTokens(text) if self.in_title => {
                self.title.get_or_insert_default().push_str(&text);
            }
            _ => {}
        }
        TokenSinkResult::Continue
    }
}

impl Page {
    fn tag(&mut self, tag: &Tag) -> TokenSinkResult<()> {
        let start = tag.kind == TagKind::StartTag;
        match (&*tag.name, start) {
            ("svg", true) if !tag.self_closing => self.svg_depth += 1,
            ("svg", false) => self.svg_depth = self.svg_depth.saturating_sub(1),
            _ if self.svg_depth > 0 => {}
            ("title", true) => {
                self.in_title = self.title.is_none();
                return TokenSinkResult::RawData(Rcdata);
            }
            ("title", false) => self.in_title = false,
            ("textarea", true) => return TokenSinkResult::RawData(Rcdata),
            ("script", true) => return TokenSinkResult::RawData(ScriptData),
            ("style" | "xmp" | "iframe" | "noembed" | "noframes", true) => {
                return TokenSinkResult::RawData(Rawtext);
            }
            ("head", false) | ("body", true) => self.head_ended = true,
            ("base", true) if self.base.is_none() => self.base = attribute(tag, "href"),
            ("meta", true) => self.meta(tag),
            ("link", true) => self.links.extend(link(tag)),
            _ => {}
        }
        TokenSinkResult::Continue
    }

    fn meta(&mut self, tag: &Tag) {
        let content = attribute(tag, "content");
        if self.charset.is_none() {
            let in_content = || {
                let content = content.as_deref()?.to_ascii_lowercase();
                let (_, name) = content.split_once("charset=")?;
                Some(name.split(';').next()?.trim().to_owned())
            };
            self.charset = attribute(tag, "charset").or_else(in_content);
        }
        let property = attribute(tag, "property").or_else(|| attribute(tag, "name"));
        if self.og_title.is_none()
            && property.is_some_and(|name| name.trim().eq_ignore_ascii_case("og:title"))
        {
            self.og_title = content;
        }
    }

    pub(super) fn title(&self) -> Option<String> {
        let said = |text: &Option<String>| text.as_deref().and_then(tidy);
        said(&self.og_title).or_else(|| said(&self.title))
    }

    /// The icons as whole addresses, the best first. `page` is where the page
    /// was found.
    pub(super) fn icons(&self, page: &Url) -> Vec<Url> {
        let base = self
            .base
            .as_deref()
            .and_then(|base| page.join(base).ok())
            .unwrap_or_else(|| page.clone());
        let mut links: Vec<&Link> = self.links.iter().collect();
        links.sort_by_key(|link| link.rank);
        let mut urls = Vec::new();
        for link in links {
            match base.join(link.href.trim()) {
                Ok(url) if !urls.contains(&url) => urls.push(url),
                _ => {}
            }
        }
        urls
    }
}

fn attribute(tag: &Tag, name: &str) -> Option<String> {
    tag.attrs
        .iter()
        .find(|attribute| &*attribute.name.local == name)
        .map(|attribute| attribute.value.to_string())
}

fn link(tag: &Tag) -> Option<Link> {
    let rel = attribute(tag, "rel")?.to_ascii_lowercase();
    let href = attribute(tag, "href").filter(|href| !href.trim().is_empty())?;
    let has = |wanted: &str| rel.split_ascii_whitespace().any(|word| word == wanted);
    let touch = has("apple-touch-icon") || has("apple-touch-icon-precomposed");
    if !touch && !has("icon") {
        return None;
    }
    let kind = attribute(tag, "type").unwrap_or_default();
    let path = href.split(['?', '#']).next().unwrap_or_default();
    let drawing = kind.contains("svg") || path.to_ascii_lowercase().ends_with(".svg");
    let sizes = attribute(tag, "sizes").unwrap_or_default();
    let side = best_side(&sizes);
    let mut rank = match side {
        _ if drawing => 0,
        Some(side) if side >= WANTED => 1 + side - WANTED,
        // Any icon that has to be stretched comes after those that do not.
        Some(side) => 1000 + (WANTED - side),
        // A touch icon is 180 px by custom, a bare icon can be anything.
        None if touch => 180 - WANTED,
        None => 900,
    };
    if touch {
        // Drawn for a home screen: a filled tile with wide margins.
        rank += 500;
    }
    let media = attribute(tag, "media").unwrap_or_default();
    if media.contains("dark") {
        // Made for a dark browser only, and usually white.
        rank += 2000;
    }
    Some(Link { href, rank })
}

/// The side of `sizes` (`"16x16 48x48"`) that suits best.
fn best_side(sizes: &str) -> Option<u32> {
    sizes
        .split_ascii_whitespace()
        .filter_map(|size| size.split(['x', 'X']).next()?.parse::<u32>().ok())
        .map(|side| side.min(4096))
        .min_by_key(|side| (*side < WANTED, side.abs_diff(WANTED), Reverse(*side)))
}

/// One line of plain text: no breaks, no invisible marks that would turn the
/// line around it, no more than fits. `None` when nothing is left.
fn tidy(text: &str) -> Option<String> {
    let plain: String = text
        .chars()
        .map(|letter| if letter.is_control() { ' ' } else { letter })
        .filter(|letter| {
            !matches!(letter,
                '\u{200b}' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}'
                | '\u{2060}' | '\u{2066}'..='\u{2069}' | '\u{feff}')
        })
        .collect();
    let line = plain.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.is_empty() {
        return None;
    }
    if line.chars().count() <= TITLE_CHARS {
        return Some(line);
    }
    let cut: String = line.chars().take(TITLE_CHARS - 1).collect();
    Some(format!("{}…", cut.trim_end()))
}

#[cfg(test)]
#[path = "page_tests.rs"]
mod tests;
