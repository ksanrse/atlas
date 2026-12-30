use std::sync::Arc;

use serde_json::json;

use super::super::graph_data::{GAME, JOURNAL, NOTE, PROJECT, TASK, TRAINING};
use super::super::graph_feed::{Feed, Item};
use super::super::graph_look::floor_radius;
use super::super::graph_model::Camera;
use super::super::graph_paint::{captioned, fit, on_screen};
use super::super::graph_widget::input::{parse, Heard, Input};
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

/// The graph on a 400 by 400 view, its nodes a line 60 points apart with
/// node 0 at (50, 200), and the camera not following the layout.
fn scene() -> GraphState {
    let data = GraphData::view(feed().library(), 0);
    let mut state = GraphState::default();
    let n = data.len();
    state.model.data = data;
    state.model.positions = (0..n).map(|i| [(i as f32 - 2.5) * 60.0, 0.0]).collect();
    state.model.radius = vec![6 * 256; n];
    state.model.extent = ([-150.0, 0.0], [150.0, 0.0]);
    state.model.camera = Camera {
        zoom: 1.0,
        pan: (0.0, 0.0),
        follows: false,
        closest: None,
    };
    state.size = (400.0, 400.0);
    state.floor = floor_radius(state.size, n);
    state
}

fn at_node(state: &GraphState, i: usize) -> (f32, f32) {
    on_screen(&state.model, state.size, state.model.positions[i])
}

fn hear(state: &mut GraphState, event: serde_json::Value) -> Heard {
    state.hear(parse(&event).expect("the event is read"))
}

fn close(a: (f32, f32), b: (f32, f32)) -> bool {
    (a.0 - b.0).abs() < 1e-3 && (a.1 - b.1).abs() < 1e-3
}

#[test]
fn the_same_id_in_different_kinds_stays_apart_and_opens_as_itself() {
    let data = GraphData::view(feed().library(), 0);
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
fn a_hidden_kind_takes_its_links_with_it() {
    let library = feed().library();
    let data = GraphData::view(library.clone(), hidden_bits(&json!(["journal", "game"])));
    // Records without a link stay.
    assert_eq!(kinds(&data), [NOTE, TASK, PROJECT, TRAINING]);
    assert_eq!(data.links().len(), 1);
    let mut linked = data.links()[0].map(|end| data.records()[end as usize].kind());
    linked.sort_unstable();
    assert_eq!(linked, [TASK, PROJECT]);
    assert_eq!(data.title(3), Some("зал"));
    // The legend counts the hidden kinds too.
    let told = shown(&data, &library.counts());
    assert_eq!(
        told["kinds"],
        json!({"note": 1, "journal": 1, "task": 1, "project": 1, "game": 1, "training": 1})
    );
}

#[test]
fn what_is_said_again_changes_nothing() {
    let feed = feed();
    let version = feed.version();
    feed.set(GAME, vec![item("x", "игра", &[])]);
    assert_eq!(feed.version(), version);
    feed.set(GAME, Vec::new());
    assert_eq!(feed.version(), version + 1);
    assert_eq!(feed.library().counts()[usize::from(GAME)], 0);
}

#[test]
fn pointing_names_the_record_and_its_kind() {
    let data = GraphData::view(feed().library(), 0);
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

#[test]
fn moving_over_a_node_aims_the_caption_and_leaving_forgets_it() {
    let mut state = scene();
    let i = (0..state.model.data.len())
        .find(|&i| state.model.data.records()[i].kind() != NOTE)
        .unwrap();
    let (x, y) = at_node(&state, i);
    let heard = hear(&mut state, json!({"type": "move", "x": x, "y": y}));
    assert_eq!(heard, Heard::default());
    assert_eq!(state.focus(), Some(i));
    let (shown, title) = state.caption().unwrap();
    assert_eq!(shown, i);
    assert_eq!(
        captioned(title, state.model.data.records()[i].kind()),
        format!(
            "{} · {}",
            title,
            super::super::graph_data::KIND_NAMES[state.model.data.records()[i].kind() as usize]
        )
    );
    // A note is named by the screen once it hears `pointed`.
    let note = (0..state.model.data.len())
        .find(|&i| state.model.data.records()[i].kind() == NOTE)
        .unwrap();
    let (x, y) = at_node(&state, note);
    hear(&mut state, json!({"type": "move", "x": x, "y": y}));
    assert_eq!(state.focus_note(), Some(("x", 0)));
    assert_eq!(state.caption(), None);
    state.named = Some(("x".into(), "Идея".into()));
    assert_eq!(state.caption(), Some((note, "Идея")));
    // Another note's name is not this one's.
    state.named = Some(("другая".into(), "Чужое".into()));
    assert_eq!(state.caption(), None);
    hear(&mut state, json!({"type": "leave"}));
    assert_eq!(state.focus(), None);
    assert_eq!(state.caption(), None);
}

#[test]
fn a_wheel_zooms_around_the_pointer() {
    let mut state = scene();
    let cursor = (120.0, 210.0);
    let before = state.place(cursor);
    let heard = hear(
        &mut state,
        json!({"type": "wheel", "x": cursor.0, "y": cursor.1, "dy": 100.0}),
    );
    assert_eq!(heard, Heard::default());
    assert!(state.model.camera.zoom > 1.0);
    assert!(!state.model.camera.follows);
    assert!(close(state.place(cursor), before));
    // Scrolling back takes the zoom back.
    hear(
        &mut state,
        json!({"type": "wheel", "x": cursor.0, "y": cursor.1, "dy": -100.0}),
    );
    assert!((state.model.camera.zoom - 1.0).abs() < 1e-4);
}

#[test]
fn a_pinch_zooms_around_its_middle_and_stops_at_the_limits() {
    let mut state = scene();
    let cursor = (220.0, 180.0);
    let before = state.place(cursor);
    hear(
        &mut state,
        json!({"type": "pinch", "x": cursor.0, "y": cursor.1, "scale": 0.5}),
    );
    assert!((state.model.camera.zoom - 1.5).abs() < 1e-4);
    assert!(close(state.place(cursor), before));
    for _ in 0..10 {
        hear(
            &mut state,
            json!({"type": "pinch", "x": cursor.0, "y": cursor.1, "scale": 10.0}),
        );
    }
    assert_eq!(state.model.camera.zoom, 6.0);
    // A pinch that only starts moves nothing.
    let zoom = state.model.camera.zoom;
    hear(
        &mut state,
        json!({"type": "pinch", "x": cursor.0, "y": cursor.1, "scale": 0.0}),
    );
    assert_eq!(state.model.camera.zoom, zoom);
}

#[test]
fn a_double_click_opens_the_node_and_keeps_no_drag() {
    let mut state = scene();
    let i = 2;
    let (x, y) = at_node(&state, i);
    let heard = hear(
        &mut state,
        json!({"type": "down", "x": x, "y": y, "button": "left", "clicks": 2}),
    );
    assert!(heard.pressed);
    assert_eq!(heard.open, Some(i));
    assert!(!state.dragging());
    // Empty space opens nothing.
    let heard = hear(
        &mut state,
        json!({"type": "down", "x": 20.0, "y": 20.0, "button": "left", "clicks": 2}),
    );
    assert!(heard.pressed);
    assert_eq!(heard.open, None);
}

#[test]
fn a_click_selects_and_enter_opens_the_selected_node() {
    let mut state = scene();
    let i = 3;
    let (x, y) = at_node(&state, i);
    let heard = hear(&mut state, json!({"type": "down", "x": x, "y": y}));
    assert!(heard.pressed);
    assert_eq!(heard.open, None);
    let heard = hear(&mut state, json!({"type": "up", "x": x, "y": y}));
    assert_eq!(heard.open, None);
    assert_eq!(state.selected, Some(i));
    let heard = hear(&mut state, json!({"type": "key", "key": "Enter"}));
    assert_eq!(heard.open, Some(i));
    assert!(!heard.pressed);
    // With a modifier the screen keeps the key.
    let heard = hear(
        &mut state,
        json!({"type": "key", "key": "Enter", "meta": true}),
    );
    assert_eq!(heard.open, None);
    let heard = hear(
        &mut state,
        json!({"type": "key", "key": "Enter", "control": true}),
    );
    assert_eq!(heard.open, None);
    // Escape lets go of the selection.
    hear(&mut state, json!({"type": "key", "key": "Escape"}));
    assert_eq!(state.selected, None);
    let heard = hear(&mut state, json!({"type": "key", "key": "enter"}));
    assert_eq!(heard.open, None);
}

#[test]
fn dragging_the_view_moves_the_camera_and_a_click_clears_the_choice() {
    let mut state = scene();
    let i = 1;
    let (x, y) = at_node(&state, i);
    hear(&mut state, json!({"type": "down", "x": x, "y": y}));
    hear(&mut state, json!({"type": "up", "x": x, "y": y}));
    assert_eq!(state.selected, Some(i));
    // A press on empty space, moved, drags the view.
    hear(&mut state, json!({"type": "down", "x": 20.0, "y": 20.0}));
    hear(&mut state, json!({"type": "move", "x": 50.0, "y": 70.0}));
    assert_eq!(state.model.camera.pan, (30.0, 50.0));
    assert!(!state.model.camera.follows);
    hear(&mut state, json!({"type": "up", "x": 50.0, "y": 70.0}));
    assert_eq!(state.selected, Some(i));
    // A press and release in the same place clears the choice.
    hear(&mut state, json!({"type": "down", "x": 20.0, "y": 20.0}));
    hear(&mut state, json!({"type": "up", "x": 20.0, "y": 20.0}));
    assert_eq!(state.selected, None);
}

#[test]
fn dragging_a_node_pins_it_and_release_does_not_select_it() {
    let mut state = scene();
    let i = 4;
    let (x, y) = at_node(&state, i);
    hear(&mut state, json!({"type": "down", "x": x, "y": y}));
    // A small shake stays a click.
    hear(
        &mut state,
        json!({"type": "move", "x": x + 2.0, "y": y + 1.0}),
    );
    assert!(!state.model.camera.follows);
    hear(
        &mut state,
        json!({"type": "up", "x": x + 2.0, "y": y + 1.0}),
    );
    assert_eq!(state.selected, Some(i));
    // A real drag keeps the view still and does not select.
    let mut state = scene();
    state.model.camera.follows = true;
    hear(&mut state, json!({"type": "down", "x": x, "y": y}));
    hear(
        &mut state,
        json!({"type": "move", "x": x + 30.0, "y": y + 10.0}),
    );
    assert!(!state.model.camera.follows);
    assert!(state.dragging());
    hear(
        &mut state,
        json!({"type": "up", "x": x + 30.0, "y": y + 10.0}),
    );
    assert!(!state.dragging());
    assert_eq!(state.selected, None);
}

#[test]
fn keys_zoom_pan_and_send_the_view_back_to_the_whole_graph() {
    let mut state = scene();
    // The camera starts not following; the keys keep it where they put it.
    state.model.camera.zoom = 1.0;
    state.model.camera.pan = (0.0, 0.0);
    hear(&mut state, json!({"type": "key", "key": "="}));
    assert!((state.model.camera.zoom - 1.3).abs() < 1e-4);
    assert_eq!(state.model.camera.pan, (0.0, 0.0));
    hear(&mut state, json!({"type": "key", "key": "-"}));
    assert!((state.model.camera.zoom - 1.0).abs() < 1e-4);
    for (key, pan) in [
        ("ArrowLeft", (40.0, 0.0)),
        ("ArrowRight", (0.0, 0.0)),
        ("ArrowUp", (0.0, 40.0)),
        ("ArrowDown", (0.0, 0.0)),
    ] {
        hear(&mut state, json!({"type": "key", "key": key}));
        assert_eq!(state.model.camera.pan, pan);
        assert!(!state.model.camera.follows);
    }
    hear(&mut state, json!({"type": "key", "key": "0"}));
    assert!(state.model.camera.follows);
    // A modified key is the screen's.
    let zoom = state.model.camera.zoom;
    let pan = state.model.camera.pan;
    hear(&mut state, json!({"type": "key", "key": "=", "meta": true}));
    assert_eq!(
        (state.model.camera.zoom, state.model.camera.pan),
        (zoom, pan)
    );
}

#[test]
fn input_reads_what_the_screen_sends_and_ignores_the_rest() {
    assert_eq!(
        parse(&json!({"type": "down", "x": 1.0, "y": 2.0, "clicks": 2})),
        Some(Input::Down {
            x: 1.0,
            y: 2.0,
            clicks: 2
        })
    );
    assert_eq!(
        parse(&json!({"type": "down", "x": 1.0, "y": 2.0, "button": "right"})),
        None
    );
    assert_eq!(
        parse(&json!({"type": "up", "x": 1.0, "y": 2.0, "button": "middle"})),
        None
    );
    assert_eq!(
        parse(&json!({"type": "up", "x": 1.0, "y": 2.0})),
        Some(Input::Up { x: 1.0, y: 2.0 })
    );
    assert_eq!(
        parse(&json!({"type": "move", "x": 3.0, "y": 4.0})),
        Some(Input::Move { x: 3.0, y: 4.0 })
    );
    assert_eq!(parse(&json!({"type": "move", "x": 3.0})), None);
    assert_eq!(parse(&json!({"type": "leave"})), Some(Input::Leave));
    assert_eq!(
        parse(&json!({"type": "wheel", "x": 1.0, "y": 2.0, "dy": 16.0, "precise": false})),
        Some(Input::Wheel {
            x: 1.0,
            y: 2.0,
            dy: 16.0
        })
    );
    assert_eq!(
        parse(&json!({"type": "pinch", "x": 1.0, "y": 2.0, "scale": 0.25})),
        Some(Input::Pinch {
            x: 1.0,
            y: 2.0,
            scale: 0.25
        })
    );
    assert_eq!(
        parse(&json!({"type": "key", "key": "ArrowLeft", "shift": true})),
        Some(Input::Key {
            key: "left".into(),
            meta: false
        })
    );
    assert_eq!(
        parse(&json!({"type": "key", "key": "+", "meta": true})),
        Some(Input::Key {
            key: "+".into(),
            meta: true
        })
    );
    assert_eq!(parse(&json!({"type": "key"})), None);
    assert_eq!(parse(&json!({"type": "tap", "x": 1.0, "y": 2.0})), None);
    assert_eq!(parse(&json!({"x": 1.0, "y": 2.0})), None);
}

/// A graph the new forces made smaller is seen smaller; one that outgrew the
/// view is framed whole, and the way back shows it as it was.
#[test]
fn new_forces_are_seen_and_not_zoomed_away() {
    let mut state = scene();
    let zoomed = |state: &mut GraphState, half: f32| {
        state.model.extent = ([-half, 0.0], [half, 0.0]);
        fit(&mut state.model, (400.0, 400.0));
        state.model.camera.zoom
    };
    state.model.camera.follows = true;
    let before = zoomed(&mut state, 150.0);
    let forces = |repel: f32| Params::tuned(None, Some(repel), None, None);
    // The first forces told are those the graph was left with.
    state.model.tune(forces(400.0), false);
    assert_eq!(state.model.camera.closest, None);
    state.model.tune(forces(100.0), true);
    assert_eq!(zoomed(&mut state, 75.0), before);
    assert!(zoomed(&mut state, 300.0) < before);
    assert_eq!(zoomed(&mut state, 150.0), before);
    hear(&mut state, json!({"type": "key", "key": "0"}));
    assert!(zoomed(&mut state, 75.0) > before);
}
