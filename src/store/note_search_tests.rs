use super::*;
use crate::store::Note;
use serde_json::{json, Value};

fn note(id: &str, title: &str, text: &str) -> Arc<NoteRow> {
    let mut note = Note::demo_doc(id, title, &json!({"type": "doc"}), "");
    note.text = text.into();
    note.into()
}

fn said(found: &Found, notes: &[Arc<NoteRow>]) -> String {
    let all = notes.iter().map(|note| &*note.id);
    let ids: Vec<&str> = if found.except {
        all.filter(|id| !found.ids.contains(id)).collect()
    } else {
        found.ids.clone()
    };
    ids.join(" ")
}

/// The answers are those the screen gave when it searched by itself;
/// `ui/note-search.test.tsx` asks the same of the script.
#[test]
fn the_search_finds_what_the_screen_used_to_find() {
    let cases: Value =
        serde_json::from_str(include_str!("../../fixtures/notes/search.json")).unwrap();
    let of = |value: &Value, key: &str| value[key].as_str().unwrap().to_owned();
    let notes: Vec<_> = (cases["notes"].as_array().unwrap().iter())
        .map(|case| note(&of(case, "id"), &of(case, "title"), &of(case, "text")))
        .collect();
    let asks = cases["asks"].as_array().unwrap();
    assert!(asks.len() > 90);
    for ask in asks {
        let needle = of(ask, "needle");
        for (search, key) in [
            (Search::Library, "library"),
            (Search::Palette(20), "palette"),
        ] {
            let found = search.run(&notes, &needle, || false).unwrap();
            assert_eq!(said(&found, &notes), of(ask, key), "{key} {needle:?}");
        }
    }
}

#[test]
fn a_piece_across_the_name_and_the_text_is_for_the_palette_only() {
    let notes = [note("a", "Конец имени", "начало текста")];
    let ids = |search: Search| search.run(&notes, "ни нач", || false).unwrap().ids.len();
    assert_eq!((ids(Search::Library), ids(Search::Palette(20))), (0, 1));
}

#[test]
fn most_of_the_library_is_told_by_the_rest_of_it() {
    let mut notes: Vec<_> = (0..200)
        .map(|at| note(&at.to_string(), "", "слово"))
        .collect();
    notes.push(note("other", "Имя", ""));
    let found = Search::Library.run(&notes, "слово", || false).unwrap();
    assert_eq!((found.ids, found.except), (vec!["other"], true));
    let few = Search::Palette(3).run(&notes, "слово", || false).unwrap();
    assert_eq!((few.ids, few.except), (vec!["0", "1", "2"], false));
    let none = Search::Library.run(&notes, "нет", || false).unwrap();
    assert_eq!((none.ids.len(), none.except), (0, false));
}

#[test]
fn a_search_nobody_waits_for_stops() {
    let notes: Vec<_> = (0..1000).map(|_| note("a", "", "слово")).collect();
    let looks = std::cell::Cell::new(0);
    let found = Search::Library.run(&notes, "слово", || {
        looks.set(looks.get() + 1);
        looks.get() == 2
    });
    assert_eq!((found, looks.get()), (None, 2));
}

/// U+A7DD is a capital to us and no letter with a pair to the script, which
/// sends it as it is.
#[test]
fn a_capital_the_screen_does_not_know_is_found() {
    let notes = [note("a", "", "\u{a7dd}"), note("b", "", "\u{19b}")];
    let found = |needle| Search::Library.run(&notes, needle, || false).unwrap();
    assert_eq!(found("\u{a7dd}").ids, ["a"]);
}

/// What the screen has put in lower case stays as it is, letter by letter and
/// where the letters around decide: `needle` is the script's own answer.
#[test]
fn lower_case_twice_is_lower_case_once() {
    for letter in '\0'..=char::MAX {
        let once = letter.to_lowercase().to_string();
        assert_eq!(once.to_lowercase(), once, "{letter:?}");
    }
    for (text, needle) in [
        ("ΟΔΟΣ", "οδος"),
        ("ΟΔΟΣ ΑΣΑ", "οδος ασα"),
        ("ΟΔΟΣΑ", "οδοσ"),
        ("İSTANBUL", "i\u{307}stanbul"),
        ("STRAẞE", "straße"),
    ] {
        assert_eq!(needle.to_lowercase(), needle);
        let notes = [note("a", "", text), note("b", "", "другое")];
        let found = Search::Library.run(&notes, needle, || false).unwrap();
        assert_eq!(found.ids, ["a"], "{text}");
    }
}

/// How long a search of a large library takes, by the length of the needle.
#[test]
#[ignore = "a measurement, run by hand"]
fn search_time() {
    let words = [
        "молоко",
        "Проект",
        "встреча",
        "план",
        "хлеб",
        "заметка",
        "ёлка",
    ];
    let count = 100_000;
    let notes: Vec<_> = (0..count)
        .map(|at| {
            let text: Vec<_> = (0..430).map(|n| words[(at * 31 + n * n) % 7]).collect();
            note(&format!("note-{at}"), "Заметка", &text.join(" "))
        })
        .collect();
    let bytes: usize = notes.iter().map(|note| note.words.all.len()).sum();
    println!("BENCH {count} notes, {} MB of words", bytes / 1_000_000);
    for needle in [
        "о",
        "щ",
        "пр",
        "щу",
        "ект",
        "щук",
        "встреча пл",
        "встреча щу",
        "аме",
        "молок план",
    ] {
        let mut times: Vec<_> = (0..7)
            .map(|_| {
                let began = std::time::Instant::now();
                let found = Search::Library.run(&notes, needle, || false).unwrap();
                (began.elapsed(), found.ids.len(), found.except)
            })
            .collect();
        times.sort();
        println!("BENCH {needle:?} {:?}", times[3]);
    }
}
