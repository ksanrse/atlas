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

#[test]
fn a_hidden_game_stays_out() {
    let cards = [
        json!({"id": "a", "title": "А", "hidden": false}),
        json!({"id": "b", "title": "Б", "hidden": true}),
    ];
    assert_eq!(games(&cards), [item("a", "А", Vec::new())]);
}
