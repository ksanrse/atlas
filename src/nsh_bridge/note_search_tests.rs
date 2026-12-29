use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::Duration;

use super::*;
use crate::nsh_bridge::note_write::Kept;
use crate::store::{Clock, Note, NoteShelf};

fn rows(texts: &[(&str, &str)]) -> Vec<Arc<NoteRow>> {
    let doc = |text| {
        json!({"type": "doc", "content": [
            {"type": "paragraph", "content": [{"type": "text", "text": text}]}
        ]})
    };
    (texts.iter())
        .map(|(id, text)| Note::demo_doc(id, "", &doc(text), "").into())
        .collect()
}

fn searcher() -> (Searcher, Receiver<Value>) {
    let (tell, told) = channel();
    let searcher = Searcher::answering(move |found| drop(tell.send(found)));
    (searcher, told)
}

const WAIT: Duration = Duration::from_secs(5);

#[test]
fn an_answer_names_its_question() {
    let (search, told) = searcher();
    let notes = rows(&[("a", "Молоко"), ("b", "хлеб"), ("c", "вода")]);
    search.shown.publish(&notes);
    search.ask(&json!({"request": 7.0, "needle": "олок"}));
    assert_eq!(
        told.recv_timeout(WAIT).unwrap(),
        json!({"request": 7, "ids": ["a"], "except": false})
    );
    search.ask(&json!({"request": 8, "needle": "о", "limit": 1.0}));
    assert_eq!(told.recv_timeout(WAIT).unwrap()["ids"], json!(["a"]));
}

/// The search sees a change as soon as it is published, and one already under
/// way goes through the list it began with.
#[test]
fn a_search_goes_through_one_list_whole() {
    let (search, told) = searcher();
    search.shown.publish(&rows(&[("a", "старое"), ("b", "")]));
    let began = search.shown.rows();
    search.shown.publish(&rows(&[("a", "новое"), ("b", "")]));
    let old = Search::Library.run(&began, "старое", || false).unwrap();
    assert_eq!(old.ids, ["a"]);
    search.ask(&json!({"request": 1, "needle": "новое"}));
    assert_eq!(told.recv_timeout(WAIT).unwrap()["ids"], json!(["a"]));
}

/// The screen asks again on hearing of a write, so the search has it by then.
#[test]
fn what_is_written_here_is_found_at_once() {
    let (search, told) = searcher();
    let mut kept = Kept {
        shelf: NoteShelf::new(Clock::default()),
        shown: search.shown.clone(),
    };
    let doc = json!({"type": "doc", "content": []});
    kept.put(Note::demo_doc("a", "Молоко", &doc, ""));
    search.ask(&json!({"request": 1, "needle": "молоко", "limit": 20}));
    assert_eq!(told.recv_timeout(WAIT).unwrap()["ids"], json!(["a"]));
    kept.remove("a");
    search.ask(&json!({"request": 2, "needle": "молоко", "limit": 20}));
    assert_eq!(told.recv_timeout(WAIT).unwrap()["ids"], json!([]));
}

/// A question overtaken by another of the same asker has no answer, and the
/// other asker's still has.
#[test]
fn only_the_last_question_of_each_asker_is_answered() {
    let (go, held) = channel::<()>();
    let (tell, told) = channel();
    let search = Searcher::answering(move |found| {
        let _ = tell.send(found["request"].clone());
        let _ = held.recv();
    });
    search.shown.publish(&rows(&[("a", "слово")]));
    // The first answer holds the thread while the others are asked.
    search.ask(&json!({"request": 1, "needle": "с"}));
    assert_eq!(told.recv_timeout(WAIT).unwrap(), 1);
    search.ask(&json!({"request": 2, "needle": "сл", "limit": 20}));
    search.ask(&json!({"request": 3, "needle": "сл"}));
    search.ask(&json!({"request": 4, "needle": "сло"}));
    drop(go);
    assert_eq!(told.recv_timeout(WAIT).unwrap(), 2);
    assert_eq!(told.recv_timeout(WAIT).unwrap(), 4);
    let more = told.recv_timeout(Duration::from_millis(50));
    assert_eq!(more, Err(RecvTimeoutError::Timeout));
}
