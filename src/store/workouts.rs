//! Workouts are `core.workout` objects written by the Hevy connector. Atlas
//! only reads them: the screen lists every workout and charts how the numbers
//! move over time. No write path here — the connector owns the data.
//!
//! The props shape is what `core/crates/domain/src/type/definitions/workout.json`
//! declares: `activity`, `startedAt`, `durationSec`, `distanceM`, `avgHeartRate`,
//! `calories`, `exercises[]` (each with `name` and `sets[]` of `weightKg`/`reps`),
//! `source`, `sourceId`. The raw Hevy export rides in `contentJson.hevy` and is
//! not mapped here — the screen works from the props alone.

use super::{ops, types, Engine, EngineError, ErrorKind};
use serde::Serialize;
use serde_json::{json, Value};

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutSet {
    pub weight_kg: Option<f64>,
    pub reps: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutExercise {
    pub name: String,
    pub sets: Vec<WorkoutSet>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Workout {
    pub id: String,
    pub title: String,
    pub activity: String,
    pub started_at: String,
    pub duration_sec: u64,
    pub distance_m: Option<f64>,
    pub avg_heart_rate: Option<u32>,
    pub calories: Option<u32>,
    pub exercises: Vec<WorkoutExercise>,
    pub source: Option<String>,
    pub source_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl Engine {
    /// Every `core.workout` object the Engine holds, newest first. Read-only:
    /// the Hevy connector writes these, Atlas never does.
    pub fn workouts_list(&self) -> Result<Vec<Workout>, EngineError> {
        let objects = self
            .rpc(ops::OBJECTS_LIST, json!({"typeId": types::WORKOUT_TYPE}))?;
        let objects = objects.as_array().ok_or_else(|| {
            EngineError::local(
                ErrorKind::InvalidRequest,
                "objects.list did not return an array",
            )
        })?;
        let mut workouts = Vec::new();
        for object in objects {
            if object["typeId"] != types::WORKOUT_TYPE
                || !object.get("deletedAt").is_none_or(Value::is_null)
            {
                continue;
            }
            if let Some(workout) = workout_from(object) {
                workouts.push(workout);
            }
        }
        workouts.sort_by(|a, b| b.started_at.cmp(&a.started_at).then(a.id.cmp(&b.id)));
        Ok(workouts)
    }
}

fn workout_from(object: &Value) -> Option<Workout> {
    let id = object["id"].as_str()?;
    let props = &object["propsJson"];
    let exercises = props["exercises"]
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    let name = item["name"].as_str()?;
                    let sets = item["sets"]
                        .as_array()
                        .map(|sets| {
                            sets.iter()
                                .map(|set| WorkoutSet {
                                    weight_kg: set["weightKg"].as_f64(),
                                    reps: set["reps"].as_u64().map(|v| v as u32),
                                })
                                .collect()
                        })
                        .unwrap_or_default();
                    Some(WorkoutExercise {
                        name: name.to_owned(),
                        sets,
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    Some(Workout {
        id: id.to_owned(),
        title: object["title"].as_str().unwrap_or_default().to_owned(),
        activity: props["activity"].as_str().unwrap_or_default().to_owned(),
        started_at: props["startedAt"].as_str().unwrap_or_default().to_owned(),
        duration_sec: props["durationSec"].as_u64().unwrap_or(0),
        distance_m: props["distanceM"].as_f64(),
        avg_heart_rate: props["avgHeartRate"].as_u64().map(|v| v as u32),
        calories: props["calories"].as_u64().map(|v| v as u32),
        exercises,
        source: props["source"].as_str().map(str::to_owned),
        source_id: props["sourceId"].as_str().map(str::to_owned),
        created_at: object["createdAt"].as_str().unwrap_or_default().to_owned(),
        updated_at: object["updatedAt"].as_str().unwrap_or_default().to_owned(),
    })
}
