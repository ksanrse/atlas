//! What a note holds, for a list that has no words of it to show. A note is
//! called empty only when nothing at all is found in it: a block nobody here
//! knows counts as something.

use serde_json::Value;

use super::note_row::is_space;
use super::Note;

#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum NoteContent {
    /// Blank paragraphs and nothing else.
    Empty,
    Table,
    Picture,
    Voice,
    /// Words, anything else, or several of these at once.
    Other,
}

impl NoteContent {
    pub(super) fn of(note: &Note) -> Self {
        if note.unreadable {
            return Self::Other;
        }
        let mut found = Self::Empty;
        if note.voice {
            found = found.with(Self::Voice);
        }
        found = blocks(&note.doc["content"], found);
        // A text the document does not carry is still a text.
        if found == Self::Empty && !blank(&note.text) {
            return Self::Other;
        }
        found
    }

    fn with(self, more: Self) -> Self {
        match (self, more) {
            (Self::Empty, one) | (one, Self::Empty) => one,
            (one, other) if one == other => one,
            _ => Self::Other,
        }
    }
}

fn blocks(content: &Value, found: NoteContent) -> NoteContent {
    match content {
        Value::Null => found,
        Value::Array(nodes) => nodes.iter().fold(found, |all, node| all.with(one(node))),
        _ => NoteContent::Other,
    }
}

fn one(node: &Value) -> NoteContent {
    match node["type"].as_str() {
        Some("paragraph") => blocks(&node["content"], NoteContent::Empty),
        Some("hardBreak") => NoteContent::Empty,
        Some("text") if node["text"].as_str().is_some_and(blank) => NoteContent::Empty,
        Some("table") => NoteContent::Table,
        Some("image") => NoteContent::Picture,
        _ => NoteContent::Other,
    }
}

fn blank(text: &str) -> bool {
    text.chars().all(is_space)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn note(content: Value) -> Note {
        Note::demo_doc("a", "", &json!({"type": "doc", "content": content}), "")
    }

    fn of(content: Value) -> NoteContent {
        NoteContent::of(&note(content))
    }

    // What the screen can work out too is in `fixtures/notes/rows.json`.
    #[test]
    fn a_voice_note_is_not_empty() {
        let mut clip = note(json!([{"type": "paragraph"}]));
        clip.voice = true;
        assert_eq!(NoteContent::of(&clip), NoteContent::Voice);
        clip.doc = json!({"type": "doc", "content": [{"type": "image"}]});
        assert_eq!(NoteContent::of(&clip), NoteContent::Other);
    }

    #[test]
    fn what_cannot_be_read_is_not_empty() {
        let mut note = note(json!([]));
        note.unreadable = true;
        assert_eq!(NoteContent::of(&note), NoteContent::Other);
        assert_eq!(of(json!("слова")), NoteContent::Other);
        assert_eq!(of(json!([null])), NoteContent::Other);
        assert_eq!(
            of(json!([{"type": "paragraph", "content": {"text": "слова"}}])),
            NoteContent::Other
        );
    }

    #[test]
    fn a_text_the_document_does_not_carry_is_a_text() {
        let mut note = note(json!([{"type": "paragraph"}]));
        note.text = "слова".into();
        assert_eq!(NoteContent::of(&note), NoteContent::Other);
    }
}
