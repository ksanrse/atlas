//! Blocks of a note on pages: what goes where, and where a page ends.

use base64::Engine as _;
use krilla::geom::Rect;
use krilla::image::Image;
use serde_json::Value;

use super::text::{attr, children, kind, spans, Line, Look, Run, Shaper, Span};
use crate::palettes::PAPER;

/// A4 in points.
pub(super) const PAGE_WIDTH: f32 = 595.0;
pub(super) const PAGE_HEIGHT: f32 = 842.0;
const MARGIN: f32 = 60.0;
const BOTTOM: f32 = PAGE_HEIGHT - MARGIN;
const COLUMN: f32 = PAGE_WIDTH - 2.0 * MARGIN;

const BODY: Look = Look {
    size: 11.0,
    leading: 1.55,
    weight: 400,
    mono: false,
    color: PAPER.ink,
};
const CODE: Look = Look {
    size: 9.5,
    mono: true,
    ..BODY
};
const TITLE: Look = Look {
    size: 24.0,
    leading: 1.25,
    weight: 700,
    ..BODY
};
/// The air after a block, and the narrower one between a list's items.
const GAP: f32 = 8.0;
const ITEM_GAP: f32 = 3.0;
const INDENT: f32 = 20.0;
const CELL_PAD: f32 = 6.0;
const CODE_PAD: f32 = 10.0;
const CHECKBOX: f32 = 10.0;

pub(super) enum Mark {
    Box {
        area: Rect,
        color: u32,
        /// The line's width, or a filled box without one.
        outline: Option<f32>,
    },
    Check {
        area: Rect,
        color: u32,
    },
    Glyphs(Run),
    Image {
        area: Rect,
        image: Image,
    },
    Link {
        area: Rect,
        url: String,
    },
}

/// A place in the document: the page, and how far down it.
#[derive(Clone, Copy, PartialEq, PartialOrd)]
struct Place {
    page: usize,
    y: f32,
}

#[derive(Default)]
struct Page {
    /// Grounds behind the text, known only once the text over them is laid out.
    under: Vec<Mark>,
    over: Vec<Mark>,
}

pub(super) struct Layout {
    shaper: Shaper,
    pages: Vec<Page>,
    at: Place,
}

impl Layout {
    pub(super) fn new() -> Self {
        Self {
            shaper: Shaper::new(),
            pages: vec![Page::default()],
            at: Place { page: 0, y: MARGIN },
        }
    }

    pub(super) fn finish(self) -> impl Iterator<Item = Vec<Mark>> {
        self.pages.into_iter().map(|page| {
            let mut marks = page.under;
            marks.extend(page.over);
            marks
        })
    }

    pub(super) fn title(&mut self, title: &str) {
        let span = Span {
            text: title.to_owned(),
            ..Span::default()
        };
        self.text(&[span], TITLE, MARGIN, COLUMN);
        self.at.y += 14.0;
    }

    pub(super) fn blocks(&mut self, doc: &Value) {
        self.stack(children(doc), MARGIN, COLUMN, GAP);
    }

    /// Blocks one under another, with `gap` between them and none at the end.
    fn stack(&mut self, blocks: &[Value], x: f32, width: f32, gap: f32) {
        for (index, block) in blocks.iter().enumerate() {
            if index > 0 {
                self.at.y += gap;
            }
            self.block(block, x, width);
        }
    }

    fn block(&mut self, node: &Value, x: f32, width: f32) {
        match kind(node) {
            "heading" => self.heading(node, x, width),
            "bulletList" | "orderedList" | "taskList" => self.list(node, x, width),
            "blockquote" => self.quote(node, x, width),
            "codeBlock" => self.code(node, x, width),
            "table" => self.table(node, x, width),
            "horizontalRule" => {
                self.room(2.0 * GAP);
                self.over(x, self.at.y + GAP, width, 0.75, PAPER.border, None);
                self.at.y += 2.0 * GAP;
            }
            "paragraph" => self.prose(node, BODY, x, width),
            // A block this version does not know still has its text.
            _ if children(node)
                .iter()
                .any(|child| child.get("text").is_some()) =>
            {
                self.prose(node, BODY, x, width);
            }
            _ => self.stack(children(node), x, width, GAP),
        }
    }

    fn heading(&mut self, node: &Value, x: f32, width: f32) {
        let size = match attr(node, "level").and_then(Value::as_u64) {
            Some(1) => 18.0,
            Some(2) => 15.0,
            _ => 12.5,
        };
        // A heading keeps two lines of what it heads on its own page.
        self.room(size * 2.0 + BODY.size * BODY.leading * 2.0);
        if self.at.y > MARGIN {
            self.at.y += size * 0.4;
        }
        let look = Look {
            size,
            leading: 1.3,
            weight: 650,
            ..BODY
        };
        self.prose(node, look, x, width);
    }

    /// A block's text. The editor keeps a picture among the words: on paper it
    /// takes a line of its own between them.
    fn prose(&mut self, node: &Value, look: Look, x: f32, width: f32) {
        let picture = |node: &Value| kind(node) == "image";
        let inline = children(node);
        if inline.is_empty() {
            return self.text(&[], look, x, width);
        }
        for (index, part) in inline
            .chunk_by(|one, next| !picture(one) && !picture(next))
            .enumerate()
        {
            if index > 0 {
                self.at.y += ITEM_GAP;
            }
            match part {
                [only] if picture(only) => self.image(only, x, width),
                words => self.text(&spans(words), look, x, width),
            }
        }
    }

    fn list(&mut self, node: &Value, x: f32, width: f32) {
        let tasks = kind(node) == "taskList";
        let first = attr(node, "start").and_then(Value::as_u64).unwrap_or(1);
        for (index, item) in children(node).iter().enumerate() {
            if index > 0 {
                self.at.y += ITEM_GAP;
            }
            let line = BODY.size * BODY.leading;
            self.room(line);
            if tasks {
                let checked = attr(item, "checked").and_then(Value::as_bool) == Some(true);
                self.checkbox(x, self.at.y + (line - CHECKBOX) / 2.0, checked);
            } else {
                let marker = Span {
                    text: if kind(node) == "orderedList" {
                        format!("{}.", first + index as u64)
                    } else {
                        "•".to_owned()
                    },
                    ..Span::default()
                };
                let look = Look {
                    color: PAPER.muted,
                    ..BODY
                };
                let top = self.at;
                // Wider than the indent: a long number runs on, never wraps.
                self.text(&[marker], look, x, width);
                self.at = top;
            }
            // Three digits and a dot need more room than a bullet.
            let digits = (first + children(node).len() as u64).to_string().len();
            let indent = INDENT + 7.0 * digits.saturating_sub(2) as f32;
            self.stack(children(item), x + indent, width - indent, ITEM_GAP);
        }
    }

    fn checkbox(&mut self, x: f32, y: f32, checked: bool) {
        let color = if checked { PAPER.accent } else { PAPER.muted };
        self.over(x + 0.5, y, CHECKBOX, CHECKBOX, color, Some(1.0));
        if let (true, Some(area)) = (checked, Rect::from_xywh(x + 0.5, y, CHECKBOX, CHECKBOX)) {
            self.mark(Mark::Check { area, color });
        }
    }

    fn quote(&mut self, node: &Value, x: f32, width: f32) {
        self.room(BODY.size * BODY.leading);
        let top = self.at;
        self.stack(children(node), x + 14.0, width - 14.0, GAP);
        self.ground(top, x, 2.5, PAPER.border, None);
    }

    fn code(&mut self, node: &Value, x: f32, width: f32) {
        self.room(CODE.size * CODE.leading + 2.0 * CODE_PAD);
        let top = self.at;
        self.at.y += CODE_PAD;
        self.text(
            &spans(children(node)),
            CODE,
            x + CODE_PAD,
            width - 2.0 * CODE_PAD,
        );
        self.at.y += CODE_PAD;
        self.ground(top, x, width, PAPER.wash, None);
    }

    fn table(&mut self, node: &Value, x: f32, width: f32) {
        let span = |cell: &Value| {
            attr(cell, "colspan")
                .and_then(Value::as_u64)
                .unwrap_or(1)
                .max(1) as f32
        };
        let columns = children(node)
            .iter()
            .map(|row| children(row).iter().map(span).sum::<f32>())
            .fold(1.0, f32::max);
        let column = width / columns;
        for row in children(node) {
            let kept: Vec<_> = self
                .pages
                .iter()
                .map(|page| (page.under.len(), page.over.len()))
                .collect();
            let top = self.at;
            self.row(row, x, column, &span);
            // A row that did not fit moves whole, unless a page is too short
            // for it anyway.
            if self.at.page > top.page && top.y > MARGIN {
                self.pages.truncate(kept.len());
                for (page, (under, over)) in self.pages.iter_mut().zip(kept) {
                    page.under.truncate(under);
                    page.over.truncate(over);
                }
                self.at = top;
                self.next_page();
                self.row(row, x, column, &span);
            }
        }
    }

    fn row(&mut self, row: &Value, x: f32, column: f32, span: &dyn Fn(&Value) -> f32) {
        let top = self.at;
        let mut end = Place {
            y: top.y + BODY.size * BODY.leading + 2.0 * CELL_PAD,
            ..top
        };
        let mut left = x;
        for cell in children(row) {
            let width = column * span(cell);
            self.at = top;
            self.at.y += CELL_PAD;
            self.stack(
                children(cell),
                left + CELL_PAD,
                width - 2.0 * CELL_PAD,
                ITEM_GAP,
            );
            self.at.y += CELL_PAD;
            if self.at > end {
                end = self.at;
            }
            left += width;
        }
        self.at = end;
        let mut left = x;
        for cell in children(row) {
            let width = column * span(cell);
            if kind(cell) == "tableHeader" {
                self.ground(top, left, width, PAPER.wash, None);
            }
            self.ground(top, left, width, PAPER.border, Some(0.75));
            left += width;
        }
    }

    fn image(&mut self, node: &Value, x: f32, width: f32) {
        let source = attr(node, "src")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let Some(image) = picture(source) else {
            let name = ["alt", "title"]
                .iter()
                .find_map(|name| attr(node, name)?.as_str().filter(|text| !text.is_empty()))
                .unwrap_or("Изображение");
            let span = Span {
                text: format!("[{name}]"),
                ..Span::default()
            };
            let look = Look {
                color: PAPER.muted,
                ..BODY
            };
            return self.text(&[span], look, x, width);
        };
        let (wide, tall) = image.size();
        let (wide, tall) = (wide.max(1) as f32, tall.max(1) as f32);
        // The note's own width for it is in screen points, three quarters of
        // which make a point of paper.
        let asked = attr(node, "width").and_then(Value::as_f64).unwrap_or(0.0) as f32;
        let shown = if asked > 0.0 { asked } else { wide } * 0.75;
        let scale = (shown.min(width) / wide).min((BOTTOM - MARGIN) / tall);
        self.room(tall * scale);
        if let Some(area) = Rect::from_xywh(x, self.at.y, wide * scale, tall * scale) {
            self.mark(Mark::Image { area, image });
        }
        self.at.y += tall * scale;
    }

    fn text(&mut self, spans: &[Span], look: Look, x: f32, width: f32) {
        let lines = self.shaper.lines(spans, look, width);
        if lines.is_empty() {
            self.at.y += look.size * look.leading;
        }
        for line in lines {
            self.room(line.height);
            self.line(line, spans, x);
        }
    }

    fn line(&mut self, line: Line, spans: &[Span], x: f32) {
        let top = self.at.y;
        for mut run in line.runs {
            run.x += x;
            run.y += top;
            let (left, base, width, size) = (run.x, run.y, run.width, run.size);
            let color = run.color;
            if let Some(span) = spans.get(run.span) {
                if span.code {
                    self.over(
                        left - 1.0,
                        base - size,
                        width + 2.0,
                        size * 1.3,
                        PAPER.wash,
                        None,
                    );
                }
                if span.underline || span.link.is_some() {
                    self.over(left, base + size * 0.14, width, 0.6, color, None);
                }
                if span.strike {
                    self.over(left, base - size * 0.3, width, 0.7, color, None);
                }
                if let (Some(url), Some(area)) = (
                    &span.link,
                    Rect::from_xywh(left, base - size, width, size * 1.3),
                ) {
                    let url = url.clone();
                    self.mark(Mark::Link { area, url });
                }
            }
            self.mark(Mark::Glyphs(run));
        }
        self.at.y += line.height;
    }

    /// A box from `top` to where the layout stands now, page by page.
    fn ground(&mut self, top: Place, x: f32, width: f32, color: u32, outline: Option<f32>) {
        for page in top.page..=self.at.page {
            let from = if page == top.page { top.y } else { MARGIN };
            let to = if page == self.at.page {
                self.at.y
            } else {
                BOTTOM
            };
            if let Some(area) = Rect::from_ltrb(x, from, x + width, to) {
                self.pages[page].under.push(Mark::Box {
                    area,
                    color,
                    outline,
                });
            }
        }
    }

    fn over(&mut self, x: f32, y: f32, width: f32, height: f32, color: u32, outline: Option<f32>) {
        if let Some(area) = Rect::from_xywh(x, y, width, height) {
            self.mark(Mark::Box {
                area,
                color,
                outline,
            });
        }
    }

    fn mark(&mut self, mark: Mark) {
        self.pages[self.at.page].over.push(mark);
    }

    /// Starts a new page when `height` does not fit on this one.
    fn room(&mut self, height: f32) {
        if self.at.y + height > BOTTOM && self.at.y > MARGIN {
            self.next_page();
        }
    }

    fn next_page(&mut self) {
        self.at = Place {
            page: self.at.page + 1,
            y: MARGIN,
        };
        // The cells of one row may each walk onto the same next page.
        if self.at.page == self.pages.len() {
            self.pages.push(Page::default());
        }
    }
}

/// A picture kept in the note itself. One behind an address is not fetched.
fn picture(source: &str) -> Option<Image> {
    let (head, body) = source.strip_prefix("data:")?.split_once(',')?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(body)
        .ok()?
        .into();
    match head.split(';').next()? {
        "image/png" => Image::from_png(bytes, true),
        "image/jpeg" | "image/jpg" => Image::from_jpeg(bytes, true),
        "image/gif" => Image::from_gif(bytes, true),
        "image/webp" => Image::from_webp(bytes, true),
        _ => return None,
    }
    .ok()
}
