//! What it costs to hold the notes and to make a graph of them, counted by
//! `footprint`. One size and kind a process:
//! `ATLAS_BENCH_NODES=100000 cargo nextest run --features graph-profile
//! --run-ignored only -E 'test(build_peak)' --no-capture`; `note_memory` also
//! takes `ATLAS_BENCH_NOTE` (`all`, `doc`, `text`, `rest`) and
//! `ATLAS_BENCH_TEXT`, extra characters of text a note.

use std::sync::Arc;
use std::time::Duration;

use serde_json::{json, Value};

use super::graph_data::GraphData;
use super::graph_feed::Feed;
use super::graph_model::Model;
use super::stress_notes::stress_notes;
use crate::store::{Note, NoteRow};

fn number(name: &str, or: usize) -> usize {
    std::env::var(name)
        .ok()
        .and_then(|text| text.parse().ok())
        .unwrap_or(or)
}

/// The process's footprint now and the most it has ever been, in bytes.
fn peak(nodes: usize, when: &str) {
    let pid = std::process::id().to_string();
    if let Ok(said) = std::process::Command::new("footprint")
        .args(["-f", "bytes", &pid])
        .output()
    {
        for line in String::from_utf8_lossy(&said.stdout)
            .lines()
            .filter(|line| line.contains("phys_footprint"))
        {
            println!("BENCH {nodes} peak {when}: {}", line.trim());
        }
    }
}

/// What taking the notes costs on the app's own way: their links read, the
/// graph numbered, the model filled and the layout run to its end.
#[test]
#[ignore = "a measurement, run by hand"]
fn build_peak() {
    let nodes = number("ATLAS_BENCH_NODES", 100_000);
    let notes: Vec<Arc<NoteRow>> = stress_notes(nodes).map(Into::into).collect();
    peak(nodes, "1 the notes themselves");
    let feed = Feed::default();
    feed.publish(&notes);
    peak(nodes, "2 links read and numbered");
    let mut model = Model::default();
    model.set_data(GraphData::new(feed.library(), true));
    peak(nodes, "3 model filled, layout started");
    while model.sync() {
        std::thread::sleep(Duration::from_millis(100));
    }
    std::thread::sleep(Duration::from_secs(3));
    peak(nodes, "4 layout at rest");
    // The same notes again, as after any change of one of them.
    let began = std::time::Instant::now();
    feed.publish(&notes);
    println!("BENCH {nodes} published again in {:?}", began.elapsed());
    peak(nodes, "5 published again");
}

/// What a list of notes takes by itself, whole and part by part. The notes are
/// copies of a thousand of the load test's, each with its own allocations.
#[test]
#[ignore = "a measurement, run by hand"]
fn note_memory() {
    let count = number("ATLAS_BENCH_NODES", 100_000);
    let part = std::env::var("ATLAS_BENCH_NOTE").unwrap_or_else(|_| "all".into());
    let more = "слово ".repeat(number("ATLAS_BENCH_TEXT", 0) / 6);
    let shapes: Vec<Note> = stress_notes(1000)
        .map(|note| {
            let mut doc = note.doc;
            if let Some(content) = doc["content"][0]["content"].as_array_mut() {
                if !more.is_empty() {
                    content.push(json!({"type": "text", "text": more}));
                }
            }
            Note::demo_doc(&note.id, &note.title, &doc, &note.updated_at)
        })
        .collect();
    let mean = |of: fn(&Note) -> usize| shapes.iter().map(of).sum::<usize>() / shapes.len();
    println!(
        "BENCH {count} note shape: struct={} doc_json={} text={} id={} title={} bytes",
        size_of::<Note>(),
        mean(|note| note.doc.to_string().len()),
        mean(|note| note.text.len()),
        mean(|note| note.id.len()),
        mean(|note| note.title.len()),
    );
    peak(count, "before");
    let kept: Vec<Note> = (0..count)
        .map(|i| {
            let shape = &shapes[i % shapes.len()];
            let has = |name: &str| part == "all" || part == name;
            let string = |name: &str, value: &String| match has(name) {
                true => value.clone(),
                false => String::new(),
            };
            Note {
                id: string("rest", &shape.id),
                title: string("rest", &shape.title),
                doc: match has("doc") {
                    true => shape.doc.clone(),
                    false => Value::Null,
                },
                text: string("text", &shape.text),
                created_at: string("rest", &shape.created_at),
                updated_at: string("rest", &shape.updated_at),
                version: string("rest", &shape.version),
                unreadable: shape.unreadable,
                voice: shape.voice,
            }
        })
        .collect();
    peak(count, "after");
    drop(kept);
}
