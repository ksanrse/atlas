//! What each bridge's own records are to the graph: an id, a title, and the
//! records they name. Deleted and hidden ones stay out.

use serde_json::Value;

use super::graph_data::{NOTE, PROJECT};
use super::graph_feed::Item;
use crate::model::{Project, Todo};
use crate::store::workouts::Workout;
use crate::store::JournalEntry;

/// The most characters of a title the graph holds.
const TITLE: usize = 80;
/// The address a text names a note by.
const NOTE_ADDRESS: &str = "atlas://note/";

fn item(id: &str, title: &str, to: Vec<(u8, String)>) -> Item {
    Item {
        id: id.to_owned(),
        title: title.chars().take(TITLE).collect(),
        to,
    }
}

/// A task names its project.
pub(crate) fn tasks(todos: &[Todo]) -> Vec<Item> {
    todos
        .iter()
        .filter(|todo| !todo.is_trashed)
        .map(|todo| {
            let project = todo.project_id.iter().map(|id| (PROJECT, id.clone()));
            item(&todo.id, &todo.title, project.collect())
        })
        .collect()
}

pub(crate) fn projects(projects: &[Project]) -> Vec<Item> {
    projects
        .iter()
        .map(|project| item(&project.id, &project.title, Vec::new()))
        .collect()
}

/// An entry names the notes its text holds addresses of.
pub(crate) fn journal(entries: &[JournalEntry]) -> Vec<Item> {
    entries
        .iter()
        .map(|entry| {
            let first = entry.text.lines().map(str::trim).find(|l| !l.is_empty());
            let title = match first {
                Some(line) => line.to_owned(),
                None => entry.created_at.chars().take(10).collect(),
            };
            item(&entry.id, &title, named_notes(&entry.text))
        })
        .collect()
}

fn named_notes(text: &str) -> Vec<(u8, String)> {
    let mut named: Vec<(u8, String)> = Vec::new();
    for rest in text.split(NOTE_ADDRESS).skip(1) {
        let end = rest
            .find(|c: char| c.is_whitespace() || "()[]<>\"'«»,;".contains(c))
            .unwrap_or(rest.len());
        // A full stop after an address ends the sentence, not the id.
        let id = rest[..end].trim_end_matches(['.', '!', '?']);
        let id = percent_decoded(id);
        if !id.is_empty() && !named.iter().any(|(_, known)| *known == id) {
            named.push((NOTE, id));
        }
    }
    named
}

fn percent_decoded(text: &str) -> String {
    let mut bytes = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let [first, tail @ ..] = rest {
        let escaped = (*first == b'%')
            .then(|| tail.get(..2))
            .flatten()
            .and_then(|hex| std::str::from_utf8(hex).ok())
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        match escaped {
            Some(byte) => {
                bytes.push(byte);
                rest = &tail[2..];
            }
            None => {
                bytes.push(*first);
                rest = tail;
            }
        }
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

/// The cards the games page is sent; a hidden game is not on that page.
pub(crate) fn games(cards: &[Value]) -> Vec<Item> {
    cards
        .iter()
        .filter(|card| card["hidden"].as_bool() != Some(true))
        .filter_map(|card| {
            let (id, title) = (card["id"].as_str()?, card["title"].as_str()?);
            Some(item(id, title, Vec::new()))
        })
        .collect()
}

pub(crate) fn trainings(workouts: &[Workout]) -> Vec<Item> {
    workouts
        .iter()
        .map(|workout| {
            let day: String = workout.started_at.chars().take(10).collect();
            let title = format!("{} {day}", workout.title);
            item(&workout.id, title.trim(), Vec::new())
        })
        .collect()
}

#[cfg(test)]
#[path = "graph_sources_tests.rs"]
mod tests;
