//! A note as a PDF: its document laid out on A4 pages. Laying out
//! ([`layout`]) decides what stands where; painting here puts it in the file.

mod layout;
mod text;

#[cfg(test)]
mod tests;

use krilla::action::{Action, LinkAction};
use krilla::annotation::{Annotation, LinkAnnotation, Target};
use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point, Rect, Size, Transform};
use krilla::metadata::Metadata;
use krilla::page::PageSettings;
use krilla::paint::{Fill, Stroke};
use krilla::surface::Surface;
use krilla::Document;
use serde_json::Value;

use layout::{Layout, Mark, PAGE_HEIGHT, PAGE_WIDTH};

/// How far an italic leans: the bundled faces have no italics of their own.
const SLANT: f32 = 0.2;

pub fn render(title: &str, doc: &Value) -> Result<Vec<u8>, String> {
    let mut layout = Layout::new();
    layout.title(title);
    layout.blocks(doc);

    let settings = PageSettings::from_wh(PAGE_WIDTH, PAGE_HEIGHT).ok_or("bad page size")?;
    let mut document = Document::new();
    document.set_metadata(
        Metadata::new()
            .title(title.to_owned())
            .creator(crate::brand::FOLDER.to_owned()),
    );
    for marks in layout.finish() {
        let mut page = document.start_page_with(settings.clone());
        let mut surface = page.surface();
        for mark in &marks {
            paint(&mut surface, mark);
        }
        surface.finish();
        for mark in marks {
            if let Mark::Link { area, url } = mark {
                let target = Target::Action(Action::Link(LinkAction::new(url)));
                page.add_annotation(Annotation::new_link(
                    LinkAnnotation::new(area, target),
                    None,
                ));
            }
        }
        page.finish();
    }
    document.finish().map_err(|error| format!("{error:?}"))
}

fn paint(surface: &mut Surface<'_>, mark: &Mark) {
    match mark {
        Mark::Box {
            area,
            color,
            outline,
        } => {
            paint_with(surface, *color, *outline);
            draw(surface, |path| path.push_rect(*area));
        }
        Mark::Check { area, color } => {
            paint_with(surface, *color, Some(1.4));
            draw(surface, |path| check(path, *area));
        }
        Mark::Glyphs(run) => {
            paint_with(surface, run.color, None);
            if run.slanted {
                surface.push_transform(&Transform::from_row(
                    1.0,
                    0.0,
                    -SLANT,
                    1.0,
                    SLANT * run.y,
                    0.0,
                ));
            }
            surface.draw_glyphs(
                Point::from_xy(run.x, run.y),
                &run.glyphs,
                run.font.clone(),
                &run.text,
                run.size,
                false,
            );
            if run.slanted {
                surface.pop();
            }
        }
        Mark::Image { area, image } => {
            if let Some(size) = Size::from_wh(area.width(), area.height()) {
                surface.push_transform(&Transform::from_translate(area.left(), area.top()));
                surface.draw_image(image.clone(), size);
                surface.pop();
            }
        }
        Mark::Link { .. } => {}
    }
}

fn check(path: &mut PathBuilder, area: Rect) {
    let at = |x: f32, y: f32| {
        (
            area.left() + area.width() * x,
            area.top() + area.height() * y,
        )
    };
    let (x, y) = at(0.22, 0.52);
    path.move_to(x, y);
    let (x, y) = at(0.43, 0.73);
    path.line_to(x, y);
    let (x, y) = at(0.79, 0.29);
    path.line_to(x, y);
}

fn draw(surface: &mut Surface<'_>, shape: impl FnOnce(&mut PathBuilder)) {
    let mut path = PathBuilder::new();
    shape(&mut path);
    if let Some(path) = path.finish() {
        surface.draw_path(&path);
    }
}

fn paint_with(surface: &mut Surface<'_>, color: u32, outline: Option<f32>) {
    let [_, red, green, blue] = color.to_be_bytes();
    let paint = rgb::Color::new(red, green, blue).into();
    match outline {
        Some(width) => {
            surface.set_fill(None);
            surface.set_stroke(Some(Stroke {
                paint,
                width,
                ..Stroke::default()
            }));
        }
        None => {
            surface.set_stroke(None);
            surface.set_fill(Some(Fill {
                paint,
                ..Fill::default()
            }));
        }
    }
}
