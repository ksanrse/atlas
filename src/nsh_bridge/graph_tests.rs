use std::sync::Arc;

use serde_json::json;

use super::super::graph_data::{GAME, JOURNAL, NOTE, PROJECT, TASK, TRAINING};
use super::super::graph_feed::{Feed, Item};
use super::super::graph_paint::captioned;
use super::super::graph_widget::GraphState;
use super::*;
use crate::store::Note;

fn item(id: &str, title: &str, to: &[(u8, &str)]) -> Item {
    Item {
        id: id.into(),
        title: title.into(),
        to: to
            .iter()
            .map(|(kind, id)| (*kind, (*id).to_owned()))
            .collect(),
    }
}

/// One record of every kind, all of them with the id «x».
fn feed() -> Feed {
    let feed = Feed::default();
    let doc = json!({"type": "doc", "content": []});
    feed.publish(&[Arc::new(Note::demo_doc("x", "x", &doc, "1").into())]);
    feed.set(JOURNAL, vec![item("x", "день", &[(NOTE, "x")])]);
    feed.set(TASK, vec![item("x", "дело", &[(PROJECT, "x")])]);
    feed.set(PROJECT, vec![item("x", "проект", &[])]);
    feed.set(GAME, vec![item("x", "игра", &[])]);
    feed.set(TRAINING, vec![item("x", "зал", &[])]);
    feed
}

fn kinds(data: &GraphData) -> Vec<u8> {
    let mut kinds: Vec<u8> = data.records().iter().map(|r| r.kind()).collect();
    kinds.sort_unstable();
    kinds
}

#[test]
fn the_same_id_in_different_kinds_stays_apart_and_opens_as_itself() {
    let data = GraphData::view(feed().library(), 0, true);
    let keys: std::collections::HashSet<_> = (0..data.len()).filter_map(|i| data.id(i)).collect();
    assert_eq!(keys.len(), 6);
    let mut records: Vec<_> = (0..data.len()).filter_map(|i| opened(&data, i)).collect();
    records.sort_by_key(|r| KIND_KEYS.iter().position(|k| r["kind"] == *k));
    let expected: Vec<_> = KIND_KEYS
        .iter()
        .map(|kind| json!({"kind": kind, "id": "x"}))
        .collect();
    assert_eq!(records, expected);
    // A link goes to the record of the kind it names, not to a namesake.
    let pairs: Vec<_> = data
        .links()
        .iter()
        .map(|link| {
            let mut pair = link.map(|end| data.records()[end as usize].kind());
            pair.sort_unstable();
            pair
        })
        .collect();
    assert_eq!(pairs.len(), 2);
    assert!(pairs.contains(&[NOTE, JOURNAL]) && pairs.contains(&[TASK, PROJECT]));
}

#[test]
fn without_unlinked_every_kind_keeps_only_what_is_linked() {
    let data = GraphData::view(feed().library(), 0, false);
    assert_eq!(kinds(&data), [NOTE, JOURNAL, TASK, PROJECT]);
    let library = feed().library();
    let counts = library.counts(false, 0);
    assert_eq!(counts[usize::from(GAME)], (1, 0));
    assert_eq!(counts[usize::from(TRAINING)], (1, 0));
    let told = shown(&data, &counts);
    assert_eq!(
        told["kinds"],
        json!({"note": 1, "journal": 1, "task": 1, "project": 1, "game": 0, "training": 0})
    );
    let all = GraphData::view(library.clone(), 0, true);
    assert_eq!(all.len(), 6);
    assert_eq!(library.counts(true, 0), [(1, 1); KINDS]);
}

#[test]
fn a_hidden_kind_takes_its_links_and_the_order_is_made_anew() {
    let library = feed().library();
    let hidden = hidden_bits(&json!(["journal", "game"]));
    // The note's one link was from the journal: now it stands without one.
    let data = GraphData::view(library.clone(), hidden, false);
    assert_eq!(kinds(&data), [TASK, PROJECT]);
    assert_eq!(data.links().len(), 1);
    assert_eq!(data.links()[0].map(|end| end < 2), [true, true]);
    // The numbers are what each kind would draw once it is on.
    let counts = library.counts(false, hidden);
    assert_eq!(counts[usize::from(NOTE)], (1, 0));
    assert_eq!(counts[usize::from(JOURNAL)], (1, 1));
    let all = GraphData::view(library, hidden, true);
    assert_eq!(kinds(&all), [NOTE, TASK, PROJECT, TRAINING]);
    assert_eq!(all.records()[3].kind(), TRAINING);
    assert_eq!(all.title(3), Some("зал"));
}

#[test]
fn what_is_said_again_changes_nothing() {
    let feed = feed();
    let version = feed.version();
    feed.set(GAME, vec![item("x", "игра", &[])]);
    assert_eq!(feed.version(), version);
    feed.set(GAME, Vec::new());
    assert_eq!(feed.version(), version + 1);
    assert_eq!(feed.library().counts(true, 0)[usize::from(GAME)], (0, 0));
}

#[test]
fn pointing_names_the_record_and_its_kind() {
    let data = GraphData::view(feed().library(), 0, true);
    for i in 0..data.len() {
        let mut state = GraphState::default();
        state.model.data = data.clone();
        state.point_at(i);
        let kind = data.records()[i].kind();
        if kind == NOTE {
            // The screen is asked for a note's title, and only for a note's.
            assert_eq!(state.focus_note(), Some(("x", 0)));
            assert_eq!(state.caption(), None);
            state.named = Some(("x".into(), "Идея".into()));
        } else {
            assert_eq!(state.focus_note(), None);
        }
        let (_, title) = state.caption().unwrap();
        let name = super::super::graph_data::KIND_NAMES[usize::from(kind)];
        assert_eq!(captioned(title, kind), format!("{title} · {name}"));
    }
}

#[test]
fn every_kind_takes_its_colour_from_the_theme() {
    let colors = json!({"types": {"note": "#000001", "game": "#000002"}});
    let kinds = kind_colors(&colors, 9);
    assert_eq!(kinds, [1, 9, 9, 9, 2, 9]);
}
