//! A note as the library shows it: all of it but the document and the text as
//! it was written. The document is read once, when the note comes in, for the line of the list and for the
//! notes it names; the graph page and «Где упоминается» take both from here.
//!
//! The rules are those of `ui/note-row.ts`, which a screen with no host behind
//! it works by; `fixtures/notes/rows.json` holds the two to one answer. Lengths
//! are counted as the screen counts them, in UTF-16 units.

use std::sync::Arc;

use serde_json::Value;

use super::{Note, NoteContent, Words};

const ADDRESS: &str = "atlas://note/";
/// The blocks looked at for the line of the list.
const BLOCKS: usize = 14;
/// How much of the line stands on each side of a name.
const BEFORE: usize = 40;
const AFTER: usize = 60;

#[derive(Clone, Debug, PartialEq)]
pub struct NoteRow {
    pub id: String,
    pub title: String,
    /// What it is searched by.
    pub words: Words,
    /// The first line of the note; empty when there is nothing to show.
    pub preview: String,
    /// What it holds, for a note with no first line to show.
    pub content: NoteContent,
    pub links: Vec<NoteLink>,
    pub created_at: String,
    pub updated_at: String,
    pub version: String,
    pub unreadable: bool,
}

/// A note named by another, with the words of the first line that names it.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct NoteLink {
    pub id: String,
    pub before: String,
    pub after: String,
}

impl NoteRow {
    /// What the list says in place of a first line; `None` when it has one.
    pub fn wordless(&self) -> Option<NoteContent> {
        self.preview.is_empty().then_some(self.content)
    }
}

impl From<Note> for NoteRow {
    fn from(note: Note) -> Self {
        Self {
            preview: preview(&note.doc),
            content: NoteContent::of(&note),
            links: links(&note.doc),
            words: Words::new(&note.title, &note.text),
            id: note.id,
            title: note.title,
            created_at: note.created_at,
            updated_at: note.updated_at,
            version: note.version,
            unreadable: note.unreadable,
        }
    }
}

impl From<Note> for Arc<NoteRow> {
    fn from(note: Note) -> Self {
        Self::new(note.into())
    }
}

fn children(node: &Value) -> &[Value] {
    node["content"].as_array().map_or(&[], Vec::as_slice)
}

/// What a script takes for a space.
pub(super) fn is_space(c: char) -> bool {
    c == '\u{feff}' || (c.is_whitespace() && c != '\u{85}')
}

/// The longest beginning of `text` that fits in `units`, whole characters only.
fn head(text: &str, units: usize) -> &str {
    let mut left = units;
    let end = text
        .char_indices()
        .find(|(_, c)| match left.checked_sub(c.len_utf16()) {
            Some(rest) => {
                left = rest;
                false
            }
            None => true,
        })
        .map_or(text.len(), |(at, _)| at);
    &text[..end]
}

/// The longest end of `text` that fits in `units`.
fn tail(text: &str, units: usize) -> &str {
    let mut left = units;
    let mut start = text.len();
    for (at, c) in text.char_indices().rev() {
        match left.checked_sub(c.len_utf16()) {
            Some(rest) => left = rest,
            None => break,
        }
        start = at;
    }
    &text[start..]
}

fn longer_than(text: &str, units: usize) -> bool {
    text.len() > units && text.encode_utf16().count() > units
}

/// The first blocks with words in them, for the line of the list.
#[derive(Default)]
struct Blocks {
    seen: usize,
    /// The first words of a paragraph, and of a heading or code before it.
    readable: Option<String>,
    other: Option<String>,
}

impl Blocks {
    fn done(&self) -> bool {
        self.seen >= BLOCKS || self.readable.is_some()
    }

    fn put(&mut self, text: String, readable: bool) {
        if text.is_empty() {
            return;
        }
        self.seen += 1;
        let line = text.trim_matches(is_space);
        let place = if readable {
            &mut self.readable
        } else {
            &mut self.other
        };
        if !line.is_empty() && place.is_none() {
            *place = Some(line.to_owned());
        }
    }

    fn walk(&mut self, node: &Value) {
        for child in children(node) {
            if self.done() {
                return;
            }
            match child["type"].as_str().unwrap_or_default() {
                "paragraph" => self.put(words(child), true),
                "heading" | "codeBlock" => self.put(words(child), false),
                // A rule and a table are blocks with no words of their own.
                "horizontalRule" | "table" => self.seen += 1,
                _ => self.walk(child),
            }
        }
    }
}

fn words(node: &Value) -> String {
    match node["text"].as_str() {
        Some(text) => text.to_owned(),
        None => children(node).iter().map(words).collect(),
    }
}

fn preview(doc: &Value) -> String {
    let mut blocks = Blocks::default();
    blocks.walk(doc);
    let line = blocks.readable.or(blocks.other).unwrap_or_default();
    if longer_than(&line, 80) {
        format!("{}…", head(&line, 78))
    } else {
        line
    }
}

/// The notes `doc` names, each once, with the first line that names it.
fn links(doc: &Value) -> Vec<NoteLink> {
    let mut found = Vec::new();
    walk_links(doc, &mut found);
    found
}

fn walk_links(node: &Value, found: &mut Vec<NoteLink>) {
    let mut line = String::new();
    let mut spans: Vec<(&str, usize, usize)> = Vec::new();
    for child in children(node) {
        walk_links(child, found);
        let Some(text) = child["text"].as_str() else {
            continue;
        };
        let from = line.len();
        line.push_str(text);
        let Some(address) = address_of(child) else {
            continue;
        };
        match spans.last_mut() {
            // A name of mixed looks is several pieces under one address.
            Some(last) if last.0 == address && last.2 == from => last.2 = line.len(),
            _ => spans.push((address, from, line.len())),
        }
    }
    for (address, from, to) in spans {
        let id = decoded(address);
        if !found.iter().any(|link| link.id == id) {
            found.push(NoteLink {
                id,
                before: before(&line[..from]),
                after: after(&line[to..]),
            });
        }
    }
}

fn address_of(node: &Value) -> Option<&str> {
    let mut marks = node["marks"].as_array()?.iter();
    let link = marks.find(|mark| mark["type"] == "link")?;
    link["attrs"]["href"].as_str()?.strip_prefix(ADDRESS)
}

// Both cuts fall between words: half a word reads as a typo.
fn before(words: &str) -> String {
    if !longer_than(words, BEFORE) {
        return words.to_owned();
    }
    let kept = tail(words, BEFORE);
    let whole = kept
        .find(is_space)
        .map_or(kept, |at| kept[at..].trim_start_matches(is_space));
    format!("…{whole}")
}

fn after(words: &str) -> String {
    if !longer_than(words, AFTER) {
        return words.to_owned();
    }
    let kept = head(words, AFTER);
    let whole = kept
        .rfind(is_space)
        .map_or(kept, |at| kept[..at].trim_end_matches(is_space));
    format!("{whole}…")
}

/// Undoes `encodeURIComponent`; what is not an escape stays as written.
fn decoded(text: &str) -> String {
    let mut out = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let [first, tail @ ..] = rest {
        let escape = (*first == b'%')
            .then(|| tail.get(..2))
            .flatten()
            .and_then(|hex| std::str::from_utf8(hex).ok())
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        match escape {
            Some(byte) => {
                out.push(byte);
                rest = &tail[2..];
            }
            None => {
                out.push(*first);
                rest = tail;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The answers are those the screen's own functions gave before the rows
    /// were made here; `ui/note-row.test.ts` asks the same of the script.
    #[test]
    fn a_row_says_what_the_screen_used_to_work_out() {
        let cases: Vec<Value> =
            serde_json::from_str(include_str!("../../fixtures/notes/rows.json")).unwrap();
        assert!(cases.len() > 20);
        for case in cases {
            let row = NoteRow::from(Note::demo_doc("own", "", &case["doc"], ""));
            assert_eq!(row.preview, case["preview"], "{}", case["name"]);
            assert_eq!(
                serde_json::json!(row.wordless()),
                case["wordless"],
                "{}",
                case["name"]
            );
            assert_eq!(
                serde_json::json!(row.links),
                case["links"],
                "{}",
                case["name"]
            );
        }
    }
}
