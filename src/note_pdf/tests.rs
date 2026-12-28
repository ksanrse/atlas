use serde_json::{json, Value};

use super::layout::{Layout, Mark};
use super::render;

const PIXEL: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

fn text(text: &str) -> Value {
    json!({"type": "text", "text": text})
}

fn marked(value: &str, mark: Value) -> Value {
    json!({"type": "text", "text": value, "marks": [mark]})
}

fn block(kind: &str, content: Vec<Value>) -> Value {
    json!({"type": kind, "content": content})
}

fn paragraph(value: &str) -> Value {
    block("paragraph", vec![text(value)])
}

/// Every kind of block the editor makes, once.
fn sampler() -> Value {
    block(
        "doc",
        vec![
            json!({"type": "heading", "attrs": {"level": 1}, "content": [text("Раздел")]}),
            block(
                "paragraph",
                vec![
                    text("Обычный, "),
                    marked("жирный", json!({"type": "bold"})),
                    text(", "),
                    marked("курсив", json!({"type": "italic"})),
                    text(", "),
                    marked("зачёркнутый", json!({"type": "strike"})),
                    text(", "),
                    marked("код", json!({"type": "code"})),
                    text(" и "),
                    marked(
                        "ссылка",
                        json!({"type": "link", "attrs": {"href": "https://example.com"}}),
                    ),
                    text(". Довольно длинная строка, чтобы она перенеслась на следующую, 你好 🙂"),
                ],
            ),
            block(
                "bulletList",
                vec![
                    block("listItem", vec![paragraph("Первый")]),
                    block(
                        "listItem",
                        vec![
                            paragraph("Второй"),
                            block(
                                "orderedList",
                                vec![block("listItem", vec![paragraph("Вложенный")])],
                            ),
                        ],
                    ),
                ],
            ),
            block(
                "taskList",
                vec![
                    json!({"type": "taskItem", "attrs": {"checked": true}, "content": [paragraph("Готово")]}),
                    json!({"type": "taskItem", "attrs": {"checked": false}, "content": [paragraph("Не готово")]}),
                ],
            ),
            block("blockquote", vec![paragraph("Цитата")]),
            block(
                "codeBlock",
                vec![text("fn main() {\n    println!(\"привет\");\n}")],
            ),
            block(
                "table",
                vec![
                    block(
                        "tableRow",
                        vec![
                            block("tableHeader", vec![paragraph("Имя")]),
                            block("tableHeader", vec![paragraph("Число")]),
                        ],
                    ),
                    block(
                        "tableRow",
                        vec![
                            block("tableCell", vec![paragraph("Альфа")]),
                            block("tableCell", vec![paragraph("12")]),
                        ],
                    ),
                ],
            ),
            json!({"type": "horizontalRule"}),
            block(
                "paragraph",
                vec![
                    text("До картинки"),
                    json!({"type": "image", "attrs": {"src": PIXEL, "width": 80}}),
                    text("после неё"),
                    json!({"type": "image", "attrs": {"src": "https://example.com/a.png", "alt": "схема"}}),
                ],
            ),
        ],
    )
}

fn pages(doc: &Value) -> Vec<Vec<Mark>> {
    let mut layout = Layout::new();
    layout.blocks(doc);
    layout.finish().collect()
}

/// What a page says, its lines' runs one after another.
fn words(page: &[Mark]) -> String {
    let mut words = String::new();
    for mark in page {
        if let Mark::Glyphs(run) = mark {
            for glyph in &run.glyphs {
                words.push_str(&run.text[glyph.text_range.clone()]);
            }
        }
    }
    words
}

#[test]
fn every_block_reaches_the_file() {
    let page = pages(&sampler()).remove(0);
    let words = words(&page);
    for expected in [
        "Раздел",
        "жирный",
        "ссылка",
        "Вложенный",
        "1.",
        "Не готово",
        "Цитата",
        "println",
        "Альфа",
        "До картинки",
        "после неё",
        "[схема]",
    ] {
        assert!(words.contains(expected), "{expected} is not in {words}");
    }
    let count = |wanted: fn(&Mark) -> bool| page.iter().filter(|mark| wanted(mark)).count();
    assert_eq!(count(|mark| matches!(mark, Mark::Check { .. })), 1);
    assert_eq!(count(|mark| matches!(mark, Mark::Image { .. })), 1);
    assert_eq!(count(|mark| matches!(mark, Mark::Link { .. })), 1);

    let file = render("Проба", &sampler()).expect("the note renders");
    assert!(file.starts_with(b"%PDF-"));
    if let Some(path) = std::env::var_os("ATLAS_NOTE_PDF") {
        std::fs::write(path, file).expect("the sample is written");
    }
}

#[test]
fn a_long_note_takes_several_pages_and_loses_no_line() {
    let lines = (0..120).map(|line| paragraph(&format!("строка-{line};")));
    let pages = pages(&block("doc", lines.collect()));
    assert!(pages.len() > 2);
    let all: String = pages.iter().map(|page| words(page)).collect();
    for line in 0..120 {
        assert!(all.contains(&format!("строка-{line};")));
    }
}

#[test]
fn a_table_row_is_not_cut_by_the_page() {
    let rows = (0..60).map(|row| {
        let cell = |side: &str| {
            block(
                "tableCell",
                vec![
                    paragraph(&format!("{side}{row};")),
                    paragraph(&format!("{side}{row};")),
                ],
            )
        };
        block("tableRow", vec![cell("а"), cell("б")])
    });
    let pages = pages(&block("doc", vec![block("table", rows.collect())]));
    assert!(pages.len() > 1);
    for row in 0..60 {
        let whole = pages.iter().filter(|page| {
            let words = words(page);
            words.matches(&format!("а{row};")).count() == 2
                && words.matches(&format!("б{row};")).count() == 2
        });
        assert_eq!(whole.count(), 1, "row {row}");
    }
}

#[test]
fn an_empty_or_foreign_document_is_still_a_file() {
    for doc in [Value::Null, json!({"type": "doc"}), json!([1, 2])] {
        assert!(render("", &doc).is_ok());
    }
}
