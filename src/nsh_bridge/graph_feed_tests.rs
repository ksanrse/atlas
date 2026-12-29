use super::super::graph_data::GraphData;
use super::*;
use crate::store::Note;
use serde_json::{json, Value};

fn note(id: &str, to: &[&str], stamp: &str) -> Arc<NoteRow> {
    let links: Vec<Value> = to
        .iter()
        .map(|to| {
            json!({"type": "text", "text": "см.", "marks": [
                {"type": "link", "attrs": {"href": format!("atlas://note/{to}")}}
            ]})
        })
        .collect();
    let doc = json!({"type": "doc", "content": [{"type": "paragraph", "content": links}]});
    Note::demo_doc(id, id, &doc, stamp).into()
}

#[test]
fn one_edge_per_linked_pair_and_none_to_a_missing_note_or_itself() {
    let feed = Feed::default();
    assert_eq!(feed.version(), 0);
    feed.publish(&[
        note("c", &[], "1"),
        note("a:1", &["b", "b", "gone", "a%3A1"], "1"),
        note("b", &[], "1"),
    ]);
    let data = GraphData::new(feed.library());
    let ids: Vec<_> = (0..data.len()).filter_map(|i| data.id(i)).collect();
    assert_eq!(ids, ["c", "a:1", "b"]);
    assert_eq!(**data.links(), [[1, 2]]);
    assert_eq!(
        data.records(),
        [0, 1, 2].map(|number| Record::new(number, NOTE))
    );
}

#[test]
fn the_links_are_those_the_notes_have_now() {
    let feed = Feed::default();
    feed.publish(&[note("a", &["b"], "1"), note("b", &[], "1")]);
    assert_eq!(feed.library().links.len(), 1);
    // The date does not have to tell of a change.
    feed.publish(&[note("a", &[], "1"), note("b", &[], "1")]);
    assert!(feed.library().links.is_empty());
    assert_eq!(feed.version(), 2);
}
