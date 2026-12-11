//! The home screen's activity: one number per day, counted from the stamps the
//! Engine already keeps on every object. No new table and no new Engine
//! operation — the same `objects.list` the journal and the notes read, over the
//! three kinds of object Atlas writes: a journal entry, a note and a task.
use super::{journal, mapping, ops, types, Engine, EngineError, ErrorKind};
use serde::Serialize;
use serde_json::json;
use std::collections::{BTreeMap, BTreeSet};

/// The objects the heatmap counts. Journal entries and notes share `core.note`
/// (a journal entry is a note with `kind = "journal"`), so one listing covers
/// both; the legacy ids are the pre-move leftovers `migrate` rewrites.
const ACTIVITY_TYPES: [&str; 4] = [
    types::NOTE_TYPE,
    journal::LEGACY_NOTE_TYPE,
    mapping::TASK_TYPE,
    mapping::LEGACY_TASK_TYPE,
];

/// One day of the heatmap: a local day key and how many objects were created or
/// last written on it.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ActivityDay {
    pub date: String,
    pub count: u32,
}

/// Per-day counts from each object's `(createdAt, updatedAt)`. An object counts
/// once a day, even when it was created and changed on the same one; a day with
/// nothing on it is absent instead of zero.
pub fn activity_days<I, C, U>(stamps: I) -> Vec<ActivityDay>
where
    I: IntoIterator<Item = (C, U)>,
    C: AsRef<str>,
    U: AsRef<str>,
{
    let offset = *chrono::Local::now().offset();
    let mut counts: BTreeMap<String, u32> = BTreeMap::new();
    for (created, updated) in stamps {
        let mut days = BTreeSet::new();
        for stamp in [created.as_ref(), updated.as_ref()] {
            if let Some(day) = crate::model::stamp_day_in(stamp, offset) {
                days.insert(day);
            }
        }
        for day in days {
            *counts.entry(day).or_default() += 1;
        }
    }
    counts
        .into_iter()
        .map(|(date, count)| ActivityDay { date, count })
        .collect()
}

impl Engine {
    /// The heatmap over every journal entry, note and task: the day each one was
    /// created and the day it was last written. Aggregation stays here, so the
    /// Engine needs no query of its own.
    pub fn activity_days(&self) -> Result<Vec<ActivityDay>, EngineError> {
        let mut stamps: Vec<(String, String)> = Vec::new();
        for type_id in ACTIVITY_TYPES {
            let listed = self.rpc(ops::OBJECTS_LIST, json!({ "typeId": type_id }))?;
            let listed = listed.as_array().ok_or_else(|| {
                EngineError::local(
                    ErrorKind::InvalidRequest,
                    "objects.list did not return an array",
                )
            })?;
            stamps.extend(
                listed
                    .iter()
                    .filter(|object| object["deletedAt"].is_null())
                    .map(|object| {
                        (
                            object["createdAt"].as_str().unwrap_or_default().to_owned(),
                            object["updatedAt"].as_str().unwrap_or_default().to_owned(),
                        )
                    }),
            );
        }
        Ok(activity_days(stamps))
    }
}
