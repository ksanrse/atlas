//! The heatmap's arithmetic: what one day counts, and what it does not.
use super::*;

/// An object counts once on the day it was created and once on the day it was
/// last written — not once per stamp, so a fresh note is not two days' work.
#[test]
fn counts_an_object_once_a_day() {
    let days = activity_days([
        ("2026-12-10T12:00:00Z", "2026-12-10T13:00:00Z"),
        ("2026-12-10T12:00:00Z", "2026-12-09T12:00:00Z"),
        ("2026-12-09T12:00:00Z", ""),
    ]);
    let counted: Vec<(&str, u32)> = days
        .iter()
        .map(|day| (day.date.as_str(), day.count))
        .collect();
    assert_eq!(counted.len(), 2, "{days:?}");
    assert_eq!(counted[0].1, 2, "{days:?}");
    assert_eq!(counted[1].1, 2, "{days:?}");
    assert!(counted[0].0 < counted[1].0, "{days:?}");
}

/// A stamp that does not parse is one day fewer, not a failure: an object from a
/// client with its own date shape still counts on the side that does parse.
#[test]
fn skips_stamps_it_cannot_read() {
    assert!(activity_days([("", "")]).is_empty());
    assert_eq!(
        activity_days([("not-a-date", "2026-12-10T12:00:00Z")]).len(),
        1
    );
}
