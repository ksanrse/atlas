//! The trainings screen's read: one listing of `core.workout` objects on its
//! own thread, so a slow Engine never holds the window up. Answers
//! `trainings.load` on the `trainings` event. Read-only — the Hevy connector
//! writes these objects, Atlas never does.

use nsh_platform_gpui::ComponentContext;
use serde_json::json;
use std::thread;

use super::graph_data::TRAINING;
use super::graph_feed::Feed;
use super::graph_sources;
use crate::store::workouts::{Workout, WorkoutExercise, WorkoutSet};
use crate::store::Engine;

/// Answers `trainings.load` on the `trainings` event. A demo run shows the
/// seed below: eight weeks of strength and cardio training, the shape the
/// Hevy connector writes into a real Engine.
pub(super) fn load(context: ComponentContext, feed: Feed, demo: bool) {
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
        feed.set(TRAINING, graph_sources::trainings(&workouts));
        context.emit("trainings", json!(workouts));
    });
}

fn set(weight_kg: f64, reps: u32) -> WorkoutSet {
    WorkoutSet {
        weight_kg: Some(weight_kg),
        reps: Some(reps),
    }
}

fn exercise(name: &str, sets: Vec<WorkoutSet>) -> WorkoutExercise {
    WorkoutExercise {
        name: name.to_owned(),
        sets,
    }
}

fn workout(
    id: String,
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
    let source_id = format!("hevy:demo-{id}");
    Workout {
        id,
        title: title.to_owned(),
        activity: "strength".to_owned(),
        started_at: started.clone(),
        duration_sec,
        distance_m: None,
        avg_heart_rate: None,
        calories: None,
        exercises,
        source: Some("hevy".to_owned()),
        source_id: Some(source_id),
        created_at: started.clone(),
        updated_at: started,
    }
}

struct CardioSpec<'a> {
    id: String,
    title: &'a str,
    exercise_name: &'a str,
    days_ago: i64,
    distance_m: f64,
    duration_sec: u64,
    avg_hr: u32,
    calories: u32,
}

fn cardio_workout(spec: CardioSpec<'_>) -> Workout {
    let date = chrono::Local::now() - chrono::Duration::days(spec.days_ago);
    let started = date
        .date_naive()
        .and_hms_opt(7, 30, 0)
        .unwrap()
        .and_local_timezone(chrono::Local)
        .unwrap()
        .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    let source_id = format!("hevy:demo-{}", spec.id);
    Workout {
        id: spec.id,
        title: spec.title.to_owned(),
        activity: "cardio".to_owned(),
        started_at: started.clone(),
        duration_sec: spec.duration_sec,
        distance_m: Some(spec.distance_m),
        avg_heart_rate: Some(spec.avg_hr),
        calories: Some(spec.calories),
        exercises: vec![exercise(
            spec.exercise_name,
            vec![WorkoutSet {
                weight_kg: None,
                reps: None,
            }],
        )],
        source: Some("hevy".to_owned()),
        source_id: Some(source_id),
        created_at: started.clone(),
        updated_at: started,
    }
}

/// Eight weeks of training (32 workouts): Push, Pull, Legs and a weekend cardio
/// session each week. Weights progress week over week and exercises cover all
/// seven tracked muscle groups (chest, back, legs, shoulders, arms, core, cardio).
fn demo_workouts() -> Vec<Workout> {
    let mut list = Vec::with_capacity(32);
    for week in (1..=8).rev() {
        let weeks_ago = (8 - week) as i64;
        let base_day = weeks_ago * 7;
        let step = (week - 1) as f64;
        let bench = 72.5 + step * 2.5;
        let ohp = 35.0 + step * 1.25;
        let deadlift = 115.0 + step * 5.0;
        let row = 55.0 + step * 2.5;
        let squat = 77.5 + step * 2.5;
        let rdl = 60.0 + step * 2.5;

        list.push(workout(
            format!("demo:w{week}-push"),
            "Push",
            base_day + 1,
            18,
            30,
            (46 + week as u64) * 60,
            vec![
                exercise(
                    "Bench Press",
                    vec![
                        set(bench - 20.0, 10),
                        set(bench - 5.0, 8),
                        set(bench, 6),
                        set(bench, 5),
                    ],
                ),
                exercise(
                    "Incline Bench Press",
                    vec![
                        set(bench - 15.0, 10),
                        set(bench - 10.0, 8),
                        set(bench - 10.0, 8),
                    ],
                ),
                exercise(
                    "Overhead Press",
                    vec![set(ohp - 5.0, 10), set(ohp, 8), set(ohp, 8)],
                ),
                exercise(
                    "Lateral Raise",
                    vec![set(10.0, 15), set(12.5, 12), set(12.5, 12)],
                ),
                exercise(
                    "Tricep Pushdown",
                    vec![
                        set(22.5 + step * 1.25, 12),
                        set(25.0 + step * 1.25, 10),
                        set(25.0 + step * 1.25, 10),
                    ],
                ),
            ],
        ));

        list.push(workout(
            format!("demo:w{week}-pull"),
            "Pull",
            base_day + 3,
            18,
            0,
            (45 + week as u64) * 60,
            vec![
                exercise(
                    "Deadlift",
                    vec![
                        set(deadlift - 30.0, 5),
                        set(deadlift - 15.0, 5),
                        set(deadlift, 3),
                    ],
                ),
                exercise(
                    "Barbell Row",
                    vec![set(row - 7.5, 10), set(row, 8), set(row, 8)],
                ),
                exercise(
                    "Lat Pulldown",
                    vec![
                        set(50.0 + step * 2.5, 12),
                        set(55.0 + step * 2.5, 10),
                        set(55.0 + step * 2.5, 10),
                    ],
                ),
                exercise(
                    "Bicep Curl",
                    vec![
                        set(15.0, 12),
                        set(15.0 + (step / 2.0).floor() * 2.5, 10),
                        set(15.0, 10),
                    ],
                ),
                exercise(
                    "Cable Crunch",
                    vec![
                        set(35.0 + step * 2.5, 15),
                        set(40.0 + step * 2.5, 12),
                        set(40.0 + step * 2.5, 12),
                    ],
                ),
            ],
        ));

        list.push(workout(
            format!("demo:w{week}-legs"),
            "Legs",
            base_day + 5,
            17,
            30,
            (52 + week as u64) * 60,
            vec![
                exercise(
                    "Squat",
                    vec![
                        set(squat - 25.0, 10),
                        set(squat - 10.0, 8),
                        set(squat, 6),
                        set(squat, 5),
                    ],
                ),
                exercise(
                    "Romanian Deadlift",
                    vec![set(rdl - 10.0, 10), set(rdl, 8), set(rdl, 8)],
                ),
                exercise(
                    "Leg Press",
                    vec![
                        set(110.0 + step * 5.0, 12),
                        set(130.0 + step * 5.0, 10),
                        set(130.0 + step * 5.0, 10),
                    ],
                ),
                exercise(
                    "Calf Raise",
                    vec![
                        set(50.0 + step * 2.5, 15),
                        set(55.0 + step * 2.5, 15),
                        set(55.0 + step * 2.5, 12),
                    ],
                ),
            ],
        ));

        let (title, ex_name, dist, dur, hr, kcal) = if week % 2 == 0 {
            (
                "Morning Run",
                "Treadmill",
                4600.0 + step * 250.0,
                (25 + week as u64) * 60,
                144 + week as u32,
                310 + week as u32 * 15,
            )
        } else {
            (
                "Easy Cycling",
                "Cycling",
                12000.0 + step * 600.0,
                (32 + week as u64) * 60,
                136 + week as u32,
                340 + week as u32 * 12,
            )
        };
        list.push(cardio_workout(CardioSpec {
            id: format!("demo:w{week}-cardio"),
            title,
            exercise_name: ex_name,
            days_ago: base_day + 6,
            distance_m: dist,
            duration_sec: dur,
            avg_hr: hr,
            calories: kcal,
        }));
    }
    list
}
