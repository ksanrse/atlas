use serde_json::json;

use super::*;
use crate::model::todo;

#[test]
fn a_task_names_its_project_and_a_trashed_one_stays_out() {
    let mut kept = todo("a", "Дело");
    kept.project_id = Some("p".into());
    let mut trashed = todo("b", "Старое");
    trashed.is_trashed = true;
    let items = tasks(&[kept, trashed]);
    assert_eq!(items, [item("a", "Дело", vec![(PROJECT, "p".into())])]);
}

#[test]
fn an_entry_names_the_notes_whose_addresses_it_holds() {
    let mut entry = crate::model::seed_journal().remove(0);
    entry.text = "\nИтоги (atlas://note/a%3A1), см. atlas://note/b. И снова atlas://note/b".into();
    let [item] = &journal(&[entry])[..] else {
        panic!("one entry");
    };
    assert_eq!(item.to, [(NOTE, "a:1".into()), (NOTE, "b".into())]);
    assert!(item.title.starts_with("Итоги"));
}

/// The link the journal's own field writes (`ui/journal-links.ts`).
#[test]
fn an_entry_is_titled_by_the_names_and_not_by_their_addresses() {
    let mut entry = crate::model::seed_journal().remove(0);
    entry.text = r"Был [План \[1\]](atlas://note/a%3A1%29), см. [Итог](atlas://note/b).".into();
    let [item] = &journal(&[entry])[..] else {
        panic!("one entry");
    };
    assert_eq!(item.title, "Был План [1], см. Итог.");
    assert_eq!(item.to, [(NOTE, "a:1)".into()), (NOTE, "b".into())]);
}

#[test]
fn the_demo_journal_names_a_demo_note() {
    let named: Vec<_> = journal(&crate::model::seed_journal())
        .into_iter()
        .flat_map(|entry| entry.to)
        .collect();
    let notes = crate::nsh_bridge::demo_notes::extra_demo_notes();
    assert_eq!(named.len(), 1);
    assert!(notes.iter().any(|note| note.id == named[0].1));
}

#[test]
fn a_hidden_game_stays_out() {
    let cards = [
        json!({"id": "a", "title": "А", "hidden": false}),
        json!({"id": "b", "title": "Б", "hidden": true}),
    ];
    assert_eq!(games(&cards), [item("a", "А", Vec::new())]);
}

/// The journal is plain text, and the graph takes its title as written:
/// a single tilde stays a tilde, with no Markdown escape (`\~`) to show.
#[test]
fn a_journal_title_keeps_a_single_tilde_without_a_backslash() {
    let mut entry = crate::model::seed_journal().remove(0);
    entry.text = "до ~x~ и ~5 минут".into();
    let [item] = &journal(&[entry])[..] else {
        panic!("one entry");
    };
    assert_eq!(item.title, "до ~x~ и ~5 минут");
    assert!(!item.title.contains('\\'));
}
