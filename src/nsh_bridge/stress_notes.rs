use serde_json::{json, Value};

use crate::store::Note;

/// Every so many notes one is a centre the others like to point at.
const HUB_EVERY: usize = 500;
/// The notes a note finds its neighbours among: links gather into groups.
const NEARBY: usize = 40;

/// Notes for the load tests: a small document each, so a hundred thousand of
/// them stay a list of rows rather than a hundred thousand pages. They link to
/// one another about twice each, so the graph page has something to lay out.
///
/// A note links only to the ones before it: the set is the same on every run,
/// and a smaller set is the beginning of a larger one.
pub(super) fn stress_notes(count: usize) -> Vec<Note> {
    (1..=count)
        .map(|index| {
            // One short line: the number of notes is what is under test, not
            // their size, and they all cross the bridge as one value.
            let mut content =
                vec![json!({"type": "text", "text": format!("Строка нагрузки {index}")})];
            content.extend(links_of(index).into_iter().flat_map(link));
            Note::demo_doc(
                &format!("stress:{index}"),
                &format!("Заметка нагрузки {index}"),
                &json!({"type": "doc", "content": [{"type": "paragraph", "content": content}]}),
                "2026-10-01T00:00:00.000Z",
            )
        })
        .collect()
}

fn link(to: usize) -> [Value; 2] {
    [
        json!({"type": "text", "text": " "}),
        json!({"type": "text", "text": format!("№{to}"), "marks": [
            {"type": "link", "attrs": {"href": format!("atlas://note/stress:{to}")}}
        ]}),
    ]
}

/// One note in five links to nothing and nothing links to it.
fn alone(index: usize) -> bool {
    index % 5 == 3
}

pub(super) fn links_of(index: usize) -> Vec<usize> {
    if alone(index) {
        return Vec::new();
    }
    let mut dice = Dice(index as u64);
    let mut links = Vec::new();
    for _ in 0..1 + dice.below(5) {
        let to = match dice.below(10) {
            // The lower of two throws: the first centres gather the most.
            0..=2 => {
                let hubs = index / HUB_EVERY + 1;
                dice.below(hubs).min(dice.below(hubs)) * HUB_EVERY + 1
            }
            3 => 1 + dice.below(index),
            _ => index.saturating_sub(1 + dice.below(NEARBY)),
        };
        if to > 0 && to < index && !alone(to) && !links.contains(&to) {
            links.push(to);
        }
    }
    links
}

/// SplitMix64, seeded by the note's number: chance that repeats itself.
struct Dice(u64);

impl Dice {
    fn below(&mut self, limit: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut mixed = self.0;
        mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((mixed ^ (mixed >> 31)) % limit as u64) as usize
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The load tests: a hundred thousand notes have to be cheap to make, or
    /// the generator itself becomes the thing under test.
    #[test]
    fn stress_notes_are_cheap_and_numbered() {
        let started = std::time::Instant::now();
        let notes = stress_notes(100_000);
        let spent = started.elapsed();
        assert_eq!(notes.len(), 100_000);
        assert_eq!(notes[0].id, "stress:1");
        assert_eq!(notes[99_999].title, "Заметка нагрузки 100000");
        assert!(spent < std::time::Duration::from_secs(5), "took {spent:?}");
        // The whole library crosses the bridge as one value: keep it small
        // enough to parse. The links take more than half of it.
        let bytes = serde_json::to_vec(&json!(notes
            .iter()
            .map(|note| json!({
                "id": note.id,
                "title": note.title,
                "doc": note.doc,
                "text": note.text,
            }))
            .collect::<Vec<_>>()))
        .unwrap()
        .len();
        println!("{bytes} bytes in {spent:?}");
        assert!(bytes < 52 * 1024 * 1024, "the payload is {bytes} bytes");
    }

    #[test]
    fn stress_notes_link_like_a_library_somebody_keeps() {
        let count = 10_000;
        let mut into = vec![0usize; count + 1];
        let mut out = 0;
        for index in 1..=count {
            for to in links_of(index) {
                assert!(to >= 1 && to < index);
                into[to] += 1;
                out += 1;
            }
        }
        let linked = (1..=count)
            .filter(|index| into[*index] > 0 || !links_of(*index).is_empty())
            .count();
        let hubs = into.iter().filter(|links| **links >= 50).count();
        println!(
            "{out} links, {linked} linked, {hubs} centres, most {:?}",
            into.iter().max()
        );
        assert!((15_000..=25_000).contains(&out), "{out} links");
        assert!((7_000..=9_000).contains(&linked), "{linked} linked");
        assert!((5..=50).contains(&hubs), "{hubs} centres");
    }

    #[test]
    fn a_smaller_stress_set_begins_a_larger_one() {
        let (small, large) = (stress_notes(300), stress_notes(900));
        for (one, other) in small.iter().zip(&large) {
            assert_eq!((&one.id, &one.doc), (&other.id, &other.doc));
        }
        let index = (1..=900)
            .rfind(|index| !links_of(*index).is_empty())
            .unwrap();
        assert_eq!(
            large[index - 1].doc["content"][0]["content"][2]["marks"],
            json!([{"type": "link", "attrs": {
                "href": format!("atlas://note/stress:{}", links_of(index)[0])
            }}])
        );
    }
}
