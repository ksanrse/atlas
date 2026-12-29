//! Lines of text: the document's inline nodes in, positioned glyphs out.

use std::collections::HashMap;
use std::sync::Arc;

use cosmic_text::fontdb::{Database, Source, ID};
use cosmic_text::{Attrs, Buffer, Family, FontSystem, Metrics, Shaping, Weight, Wrap};
use krilla::text::{Font, GlyphId, KrillaGlyph, Tag};
use serde_json::Value;

use crate::palettes::PAPER;

/// One stretch of text under the same marks.
#[derive(Clone, Default)]
pub(super) struct Span {
    pub text: String,
    pub bold: bool,
    pub italic: bool,
    pub strike: bool,
    pub underline: bool,
    pub code: bool,
    pub link: Option<String>,
}

/// How a block's text looks before its marks.
#[derive(Clone, Copy)]
pub(super) struct Look {
    pub size: f32,
    pub leading: f32,
    pub weight: u16,
    pub mono: bool,
    pub color: u32,
}

/// Glyphs of one font and one span, on one line.
pub(super) struct Run {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub size: f32,
    pub color: u32,
    pub slanted: bool,
    pub font: Font,
    pub glyphs: Vec<KrillaGlyph>,
    pub text: Arc<str>,
    /// Which of the block's spans it draws.
    pub span: usize,
}

pub(super) struct Line {
    pub height: f32,
    /// Placed from the line's own top left corner.
    pub runs: Vec<Run>,
}

/// Inline nodes as text, a hard break as the newline it is.
pub(super) fn spans(inline: &[Value]) -> Vec<Span> {
    let mut spans = Vec::new();
    collect(inline, &mut spans);
    spans
}

fn collect(inline: &[Value], spans: &mut Vec<Span>) {
    for child in inline {
        if kind(child) == "hardBreak" {
            spans.push(Span {
                text: "\n".to_owned(),
                ..Span::default()
            });
        } else if let Some(text) = child.get("text").and_then(Value::as_str) {
            let mut span = Span {
                text: text.to_owned(),
                ..Span::default()
            };
            for mark in list(child, "marks") {
                match kind(mark) {
                    "bold" => span.bold = true,
                    "italic" => span.italic = true,
                    "strike" => span.strike = true,
                    "underline" => span.underline = true,
                    "code" => span.code = true,
                    "link" => {
                        span.link = attr(mark, "href").and_then(Value::as_str).map(Into::into)
                    }
                    _ => {}
                }
            }
            spans.push(span);
        } else {
            collect(children(child), spans);
        }
    }
}

pub(super) fn kind(node: &Value) -> &str {
    node.get("type").and_then(Value::as_str).unwrap_or_default()
}

pub(super) fn attr<'a>(node: &'a Value, name: &str) -> Option<&'a Value> {
    node.get("attrs")?.get(name)
}

pub(super) fn children(node: &Value) -> &[Value] {
    list(node, "content")
}

fn list<'a>(node: &'a Value, name: &str) -> &'a [Value] {
    node.get(name)
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default()
}

/// The fonts of one export.
pub(super) struct Shaper {
    fonts: FontSystem,
    /// The bundled variable face, the one whose weight is set on its axis.
    variable: Vec<ID>,
    embedded: HashMap<(ID, u16), Font>,
}

impl Shaper {
    pub(super) fn new() -> Self {
        let mut database = Database::new();
        let mut variable = Vec::new();
        for (index, bytes) in crate::assets::font_bytes().into_iter().enumerate() {
            let ids = database.load_font_source(Source::Binary(Arc::new(bytes)));
            if index == 0 {
                variable.extend(ids);
            }
        }
        // For the scripts and the emoji the bundled faces do not have.
        database.load_system_fonts();
        Self {
            fonts: FontSystem::new_with_locale_and_db("ru-RU".to_owned(), database),
            variable,
            embedded: HashMap::new(),
        }
    }

    pub(super) fn lines(&mut self, spans: &[Span], look: Look, width: f32) -> Vec<Line> {
        let mut buffer = Buffer::new_empty(Metrics::new(look.size, look.size * look.leading));
        buffer.set_wrap(Wrap::WordOrGlyph);
        buffer.set_size(Some(width.max(1.0)), None);
        let base = Attrs::new().family(Family::Name("Inter"));
        buffer.set_rich_text(
            spans.iter().enumerate().map(|(index, span)| {
                let mono = look.mono || span.code;
                let weight = match (span.bold, mono) {
                    (true, true) => 600,
                    (true, false) => 700,
                    (false, true) => 400,
                    (false, false) => look.weight,
                };
                let attrs = Attrs::new()
                    .family(Family::Name(if mono { "Geist Mono" } else { "Inter" }))
                    .weight(Weight(weight))
                    .metadata(index);
                (span.text.as_str(), attrs)
            }),
            &base,
            Shaping::Advanced,
            None,
        );
        buffer.shape_until_scroll(&mut self.fonts, false);

        let mut lines = Vec::new();
        for laid in buffer.layout_runs() {
            let text: Arc<str> = laid.text.into();
            let baseline = laid.line_y - laid.line_top;
            let mut runs: Vec<Run> = Vec::new();
            let mut open = None;
            for glyph in laid.glyphs {
                let key = (glyph.font_id, glyph.font_weight.0, glyph.metadata);
                if open != Some(key) {
                    let Some(font) = self.font(glyph.font_id, glyph.font_weight.0) else {
                        continue;
                    };
                    let span = spans.get(glyph.metadata);
                    let linked = span.is_some_and(|span| span.link.is_some());
                    open = Some(key);
                    runs.push(Run {
                        x: glyph.x,
                        y: baseline,
                        width: 0.0,
                        size: glyph.font_size,
                        color: if linked { PAPER.accent } else { look.color },
                        slanted: span.is_some_and(|span| span.italic),
                        font,
                        glyphs: Vec::new(),
                        text: text.clone(),
                        span: glyph.metadata,
                    });
                }
                if let Some(run) = runs.last_mut() {
                    run.width += glyph.w;
                    run.glyphs.push(KrillaGlyph::new(
                        GlyphId::new(glyph.glyph_id.into()),
                        glyph.w / glyph.font_size,
                        glyph.x_offset,
                        glyph.y_offset,
                        0.0,
                        glyph.start..glyph.end,
                        None,
                    ));
                }
            }
            lines.push(Line {
                height: laid.line_height,
                runs,
            });
        }
        lines
    }

    fn font(&mut self, id: ID, weight: u16) -> Option<Font> {
        let variable = self.variable.contains(&id);
        let key = (id, if variable { weight } else { 0 });
        if let Some(font) = self.embedded.get(&key) {
            return Some(font.clone());
        }
        let font = self
            .fonts
            .db()
            .with_face_data(id, |bytes, index| {
                let axes = [(Tag::new(b"wght"), f32::from(weight))];
                let axes = if variable { &axes[..] } else { &[] };
                Font::new_variable(bytes.to_vec().into(), index, axes)
            })
            .flatten()?;
        self.embedded.insert(key, font.clone());
        Some(font)
    }
}
