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
    let linked = GraphData::new(feed.library(), false);
    let ids: Vec<_> = (0..linked.len()).filter_map(|i| linked.id(i)).collect();
    assert_eq!(ids, ["a:1", "b"]);
    assert_eq!(**linked.links(), [[0, 1]]);
    // Their numbers are those of the whole list, unlinked notes included.
    assert_eq!(
        linked.records(),
        [Record::new(1, NOTE), Record::new(2, NOTE)]
    );
    assert_eq!(GraphData::new(feed.library(), true).len(), 3);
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
