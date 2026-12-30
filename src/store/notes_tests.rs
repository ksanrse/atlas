//! The note mapping and its helpers: the shapes the editor sends, the text the
//! list shows, and the split between a note and a journal entry.

use super::journal_tests::FakeEngine;
use super::notes::{
    body_doc, document, is_note, note_props, note_text, plain_text, Note, NOTE_TYPE, NOTE_VERSION,
};
use super::{NoteRow, Search};
use serde_json::json;
use std::sync::Arc;

#[test]
fn document_keeps_every_line_as_a_paragraph() {
    let doc = document("# Заголовок\n\nтекст\n| a | b |");
    let content = doc["content"].as_array().expect("paragraphs");
    assert_eq!(content.len(), 3);
    assert_eq!(content[0]["content"][0]["text"], "# Заголовок");
    assert_eq!(content[2]["content"][0]["text"], "| a | b |");
}

#[test]
fn plain_text_returns_the_lines_back() {
    let text = plain_text(&document("первая\nвторая"));
    assert_eq!(text, "первая\nвторая");
}

#[test]
fn note_text_prefers_the_field_the_contract_requires() {
    let object = json!({
        "propsJson": {"description": "Заметка"},
        "contentJson": document("Заметка")
    });
    assert_eq!(note_text(&object), "Заметка");
    let object = json!({
        "propsJson": {},
        "contentJson": document("из документа")
    });
    assert_eq!(note_text(&object), "из документа");
}

/// The kernel rejects anything the schema does not declare, so a note carries
/// `kind` and the clip, and nothing else.
#[test]
fn note_props_hold_what_the_schema_declares() {
    assert_eq!(
        note_props("Текст", None),
        json!({"description": "Текст", "kind": "note"})
    );
    let clip = json!({"durationMs":900,"peaks":[],"data":"AAAA"});
    assert_eq!(
        note_props("Текст", Some(clip.clone())),
        json!({"description": "Текст", "kind": "note", "voice": clip})
    );
}

#[test]
fn a_body_that_is_not_a_document_becomes_an_empty_one() {
    assert_eq!(body_doc(&json!(null)), document(""));
    let doc = json!({"type": "doc", "content": [{"type": "paragraph"}]});
    assert_eq!(body_doc(&doc), doc);
}

#[test]
fn a_demo_note_keeps_the_document_the_screen_sent() {
    let doc = json!({
        "type": "doc",
        "content": [
            {"type": "heading", "attrs": {"level": 1}, "content": [{"type": "text", "text": "Заголовок"}]},
            {"type": "paragraph", "content": [{"type": "text", "text": "текст"}]}
        ]
    });
    let note = Note::demo_doc("demo:one", "Заметка", &doc, "2026-11-09T12:00:00.000Z");
    assert_eq!(note.doc, doc);
    assert!(note.text.contains("Заголовок"));
    assert!(note.text.contains("текст"));
}

#[test]
fn a_new_note_carries_the_closed_props_the_schema_declares() {
    let fake = FakeEngine::start(vec![]);
    let engine = fake.client();
    let note = engine
        .notes_create("Мысль", &document("Мысль"))
        .expect("the note is created");
    let object = fake.object(&note.id);
    assert_eq!(object["typeId"], NOTE_TYPE);
    assert_eq!(object["typeVersion"], NOTE_VERSION);
    assert_eq!(
        object["propsJson"],
        json!({"description": "Мысль", "kind": "note"}),
        "creation writes what saving a note writes: {object}"
    );
    fake.stop();
}

#[test]
fn journal_entries_are_not_notes() {
    let object = json!({
        "id": "n1",
        "typeId": NOTE_TYPE,
        "deletedAt": null,
        "propsJson": {"extensions": {"entry_kind": "journal"}}
    });
    assert!(!is_note(&object));
    let note = json!({"id": "n2", "typeId": NOTE_TYPE, "propsJson": {}});
    assert!(is_note(&note));
    let deleted = json!({"id": "n3", "typeId": NOTE_TYPE, "deletedAt": "2026-01-01"});
    assert!(!is_note(&deleted));
}

/// A note saved by 0.12 keeps its single tildes as text; the list, the
/// preview and the search read that text, never the Markdown escaping (`\~`).
#[test]
fn a_tilde_in_a_note_has_no_backslash_in_the_list_or_search() {
    let doc = json!({
        "type": "doc",
        "content": [{
            "type": "paragraph",
            "content": [{"type": "text", "text": "до ~x~ и ~5 минут"}]
        }]
    });
    let text = plain_text(&doc);
    assert_eq!(text, "до ~x~ и ~5 минут");
    let note = Note::demo_doc("tilde", "Тильда", &doc, "");
    assert_eq!(note.text, text);
    let row = std::sync::Arc::new(NoteRow::from(note));
    assert_eq!(row.preview, "до ~x~ и ~5 минут");
    assert!(!row.preview.contains('\\'));
    let other = |id| {
        Arc::new(NoteRow::from(Note::demo_doc(
            id,
            "Другая",
            &json!({"type": "doc"}),
            "",
        )))
    };
    let notes = [row, other("one"), other("two")];
    let found = Search::Library.run(&notes, "~x~", || false).unwrap();
    assert_eq!(found.ids, ["tilde"]);
    let palette = Search::Palette(20).run(&notes, "~x~", || false).unwrap();
    assert_eq!(palette.ids, ["tilde"]);
    assert!(Search::Library
        .run(&notes, "\\~", || false)
        .unwrap()
        .ids
        .is_empty());
    assert!(Search::Palette(20)
        .run(&notes, "\\~", || false)
        .unwrap()
        .ids
        .is_empty());
}
