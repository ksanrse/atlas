//! The trainings screen's read: one listing of `core.workout` objects on its
//! own thread, so a slow Engine never holds the window up. Answers
//! `trainings.load` on the `trainings` event. Read-only — the Hevy connector
//! writes these objects, Atlas never does.

use nsh_platform_gpui::ComponentContext;
use serde_json::json;
use std::thread;

use crate::store::workouts::{Workout, WorkoutExercise, WorkoutSet};
use crate::store::Engine;

/// Answers `trainings.load` on the `trainings` event. A demo run shows the
/// seed below: a few weeks of strength training and one run, the shape the
/// Hevy connector writes into a real Engine.
pub(super) fn load(context: ComponentContext, demo: bool) {
    thread::spawn(move || {
        let workouts = if demo {
            demo_workouts()
        } else {
            match Engine::default().workouts_list() {
                Ok(list) => {
                    super::emit_storage(&context, "trainings", None);
                    list
                }
                Err(error) => {
                    eprintln!("[atlas-trainings] list failed: {error}");
                    super::emit_storage(&context, "trainings", Some(&error));
                    Vec::new()
                }
            }
        };
        context.emit("trainings", json!(workouts));
    });
}

/// One set of an exercise in the demo data.
fn set(weight_kg: f64, reps: u32) -> WorkoutSet {
    WorkoutSet {
        weight_kg: Some(weight_kg),
        reps: Some(reps),
    }
}

/// One exercise with its sets.
fn exercise(name: &str, sets: Vec<WorkoutSet>) -> WorkoutExercise {
    WorkoutExercise {
        name: name.to_owned(),
        sets,
    }
}

/// A demo workout. `days_ago` places it in the past so the charts have a
/// timeline; `start_hour` and `start_min` set the time of day.
fn workout(
    id: &str,
    title: &str,
    days_ago: i64,
    start_hour: u32,
    start_min: u32,
    duration_sec: u64,
    exercises: Vec<WorkoutExercise>,
) -> Workout {
    let date = chrono::Local::now() - chrono::Duration::days(days_ago);
    let started = date
        .date_naive()
        .and_hms_opt(start_hour, start_min, 0)
        .unwrap()
        .and_local_timezone(chrono::Local)
        .unwrap()
        .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    Workout {
        id: id.to_owned(),
        title: title.to_owned(),
        activity: "strength".to_owned(),
        started_at: started.clone(),
        duration_sec,
        distance_m: None,
        avg_heart_rate: None,
        calories: None,
        exercises,
        source: Some("hevy".to_owned()),
        source_id: Some(format!("hevy:demo-{id}")),
        created_at: started.clone(),
        updated_at: started,
    }
}

/// A demo run: distance instead of weights.
fn run_workout(id: &str, title: &str, days_ago: i64, distance_m: f64, duration_sec: u64) -> Workout {
    let date = chrono::Local::now() - chrono::Duration::days(days_ago);
    let started = date
        .date_naive()
        .and_hms_opt(7, 30, 0)
        .unwrap()
        .and_local_timezone(chrono::Local)
        .unwrap()
        .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    Workout {
        id: id.to_owned(),
        title: title.to_owned(),
        activity: "cardio".to_owned(),
        started_at: started.clone(),
        duration_sec,
        distance_m: Some(distance_m),
        avg_heart_rate: Some(145),
        calories: Some(320),
        exercises: vec![exercise(
            "Treadmill",
            vec![WorkoutSet {
                weight_kg: None,
                reps: None,
            }],
        )],
        source: Some("hevy".to_owned()),
        source_id: Some(format!("hevy:demo-{id}")),
        created_at: started.clone(),
        updated_at: started,
    }
}

/// Three weeks of training: push/pull/legs rotation plus a Sunday run. The
/// weights progress week over week so the volume chart trends upward.
fn demo_workouts() -> Vec<Workout> {
    vec![
        // Week 3 (this week)
        workout(
            "demo:w3-push",
            "Push",
            1,
            18,
            30,
            52 * 60,
            vec![
                exercise(
                    "Bench Press",
                    vec![set(60.0, 10), set(80.0, 8), set(85.0, 6), set(85.0, 5)],
                ),
                exercise(
                    "Overhead Press",
                    vec![set(40.0, 10), set(45.0, 8), set(45.0, 8)],
                ),
                exercise(
                    "Tricep Pushdown",
                    vec![set(25.0, 12), set(30.0, 10), set(30.0, 10)],
                ),
            ],
        ),
        workout(
            "demo:w3-pull",
            "Pull",
            2,
            18,
            0,
            48 * 60,
            vec![
                exercise(
                    "Deadlift",
                    vec![set(100.0, 5), set(120.0, 5), set(140.0, 3)],
                ),
                exercise(
                    "Barbell Row",
                    vec![set(60.0, 10), set(70.0, 8), set(70.0, 8)],
                ),
                exercise(
                    "Bicep Curl",
                    vec![set(15.0, 12), set(17.5, 10), set(17.5, 10)],
                ),
            ],
        ),
        run_workout("demo:w3-run", "Morning Run", 3, 5200.0, 28 * 60),
        // Week 2
        workout(
            "demo:w2-push",
            "Push",
            8,
            18,
            30,
            50 * 60,
            vec![
                exercise(
                    "Bench Press",
                    vec![set(60.0, 10), set(77.5, 8), set(82.5, 6), set(82.5, 5)],
                ),
                exercise(
                    "Overhead Press",
                    vec![set(40.0, 10), set(42.5, 8), set(42.5, 8)],
                ),
                exercise(
                    "Tricep Pushdown",
                    vec![set(25.0, 12), set(27.5, 10), set(27.5, 10)],
                ),
            ],
        ),
        workout(
            "demo:w2-pull",
            "Pull",
            9,
            18,
            0,
            47 * 60,
            vec![
                exercise(
                    "Deadlift",
                    vec![set(100.0, 5), set(117.5, 5), set(135.0, 3)],
                ),
                exercise(
                    "Barbell Row",
                    vec![set(57.5, 10), set(65.0, 8), set(65.0, 8)],
                ),
                exercise(
                    "Bicep Curl",
                    vec![set(15.0, 12), set(15.0, 10), set(15.0, 10)],
                ),
            ],
        ),
        workout(
            "demo:w2-legs",
            "Legs",
            10,
            17,
            30,
            55 * 60,
            vec![
                exercise(
                    "Squat",
                    vec![set(60.0, 10), set(80.0, 8), set(90.0, 6), set(90.0, 5)],
                ),
                exercise(
                    "Romanian Deadlift",
                    vec![set(60.0, 10), set(70.0, 8), set(70.0, 8)],
                ),
                exercise(
                    "Leg Press",
                    vec![set(120.0, 12), set(140.0, 10), set(140.0, 10)],
                ),
            ],
        ),
        run_workout("demo:w2-run", "Morning Run", 11, 5000.0, 27 * 60),
        // Week 1
        workout(
            "demo:w1-push",
            "Push",
            15,
            18,
            30,
            48 * 60,
            vec![
                exercise(
                    "Bench Press",
                    vec![set(55.0, 10), set(75.0, 8), set(80.0, 6), set(80.0, 5)],
                ),
                exercise(
                    "Overhead Press",
                    vec![set(35.0, 10), set(40.0, 8), set(40.0, 8)],
                ),
                exercise(
                    "Tricep Pushdown",
                    vec![set(20.0, 12), set(25.0, 10), set(25.0, 10)],
                ),
            ],
        ),
        workout(
            "demo:w1-pull",
            "Pull",
            16,
            18,
            0,
            45 * 60,
            vec![
                exercise(
                    "Deadlift",
                    vec![set(90.0, 5), set(110.0, 5), set(130.0, 3)],
                ),
                exercise(
                    "Barbell Row",
                    vec![set(55.0, 10), set(60.0, 8), set(60.0, 8)],
                ),
                exercise(
                    "Bicep Curl",
                    vec![set(12.5, 12), set(15.0, 10), set(15.0, 10)],
                ),
            ],
        ),
        workout(
            "demo:w1-legs",
            "Legs",
            17,
            17,
            30,
            52 * 60,
            vec![
                exercise(
                    "Squat",
                    vec![set(50.0, 10), set(75.0, 8), set(85.0, 6), set(85.0, 5)],
                ),
                exercise(
                    "Romanian Deadlift",
                    vec![set(55.0, 10), set(65.0, 8), set(65.0, 8)],
                ),
                exercise(
                    "Leg Press",
                    vec![set(100.0, 12), set(120.0, 10), set(120.0, 10)],
                ),
            ],
        ),
        run_workout("demo:w1-run", "Morning Run", 18, 4800.0, 26 * 60),
    ]
}
