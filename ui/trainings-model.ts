/// The trainings screen's own arithmetic: volume per workout, time series for
/// the charts, exercise frequency. The screen draws; these rules are what a
/// test can pin.

/// One set of an exercise: weight in kg and reps, either may be absent.
export type WorkoutSet = {
  weightKg: number | null;
  reps: number | null;
};

/// One exercise in a workout: a name and its sets.
export type WorkoutExercise = {
  name: string;
  sets: WorkoutSet[];
};

/// A `core.workout` object as the bridge sends it. Read-only: the Hevy
/// connector writes these, Atlas only lists them.
export type Workout = {
  id: string;
  title: string;
  activity: string;
  startedAt: string;
  durationSec: number;
  distanceM: number | null;
  avgHeartRate: number | null;
  calories: number | null;
  exercises: WorkoutExercise[];
  source: string | null;
  sourceId: string | null;
  createdAt: string;
  updatedAt: string;
};

/// The total volume of one workout: sum of weightKg × reps over every set.
export function workoutVolume(workout: Workout): number {
  let total = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (set.weightKg != null && set.reps != null) {
        total += set.weightKg * set.reps;
      }
    }
  }
  return total;
}

/// The number of sets in one workout.
export function workoutSetCount(workout: Workout): number {
  return workout.exercises.reduce((n, ex) => n + ex.sets.length, 0);
}

/// A point on the volume-over-time chart: the workout's day and its volume.
export type VolumePoint = {
  date: string;
  volume: number;
  title: string;
};

/// Volume per workout, oldest first, for a line chart over time.
export function volumeSeries(workouts: readonly Workout[]): VolumePoint[] {
  return [...workouts]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((w) => ({
      date: w.startedAt.slice(0, 10),
      volume: Math.round(workoutVolume(w)),
      title: w.title,
    }));
}

/// A point on the duration chart: the workout's day and its minutes.
export type DurationPoint = {
  date: string;
  minutes: number;
  title: string;
};

/// Duration per workout in minutes, oldest first, for a bar chart.
export function durationSeries(workouts: readonly Workout[]): DurationPoint[] {
  return [...workouts]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((w) => ({
      date: w.startedAt.slice(0, 10),
      minutes: Math.round(w.durationSec / 60),
      title: w.title,
    }));
}

/// One row of the exercise-frequency chart: the exercise name and how much
/// volume it accounts for across all workouts.
export type ExerciseVolume = {
  name: string;
  volume: number;
  sets: number;
};

/// Total volume per exercise across all workouts, heaviest first. The bar
/// chart of «what am I actually lifting».
export function exerciseVolumes(
  workouts: readonly Workout[],
): ExerciseVolume[] {
  const byName = new Map<string, { volume: number; sets: number }>();
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      const entry = byName.get(exercise.name) ?? { volume: 0, sets: 0 };
      for (const set of exercise.sets) {
        entry.sets += 1;
        if (set.weightKg != null && set.reps != null) {
          entry.volume += set.weightKg * set.reps;
        }
      }
      byName.set(exercise.name, entry);
    }
  }
  return [...byName.entries()]
    .map(([name, { volume, sets }]) => ({
      name,
      volume: Math.round(volume),
      sets,
    }))
    .sort((a, b) => b.volume - a.volume);
}

/// Format a duration in seconds as «N мин» or «H ч M мин».
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

/// Format a distance in metres as «N км».
export function formatDistance(meters: number | null): string {
  if (meters == null) return "—";
  const km = meters / 1000;
  return `${km.toFixed(1)} км`;
}

/// Format a volume number with thousands separators.
export function formatVolume(volume: number): string {
  return Math.round(volume).toLocaleString("ru-RU");
}

/// Maps an exercise name to its primary muscle group. Hevy does not export
/// muscle group data — only exercise titles — so the group is inferred from
/// the name. Unknown exercises fall back to «Другое».
const MUSCLE_GROUP_PATTERNS: [RegExp, string][] = [
  [/bench|push.?up|chest|fly|pec/i, "Грудь"],
  [/row|pull.?up|pulldown|lat|deadlift|back/i, "Спина"],
  [/squat|leg|lunge|calf|quad|hamstring/i, "Ноги"],
  [/shoulder|overhead|lateral|press|deltoid/i, "Плечи"],
  [/bicep|curl|tricep|pushdown|hammer|arm/i, "Руки"],
  [/plank|crunch|ab|core|leg.?raise/i, "Пресс"],
  [/run|treadmill|cycl|rowing|cardio|jump/i, "Кардио"],
];

/// The muscle group an exercise targets, inferred from its name.
export function muscleGroupForExercise(name: string): string {
  for (const [pattern, group] of MUSCLE_GROUP_PATTERNS) {
    if (pattern.test(name)) return group;
  }
  return "Другое";
}

/// One row of the muscle-group chart: the group name and its total volume.
export type MuscleGroupVolume = {
  group: string;
  volume: number;
  sets: number;
};

/// Total volume per muscle group across all workouts, heaviest first.
/// Answers «what body parts am I actually training».
export function muscleGroupVolumes(
  workouts: readonly Workout[],
): MuscleGroupVolume[] {
  const byGroup = new Map<string, { volume: number; sets: number }>();
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      const group = muscleGroupForExercise(exercise.name);
      const entry = byGroup.get(group) ?? { volume: 0, sets: 0 };
      for (const set of exercise.sets) {
        entry.sets += 1;
        if (set.weightKg != null && set.reps != null) {
          entry.volume += set.weightKg * set.reps;
        }
      }
      byGroup.set(group, entry);
    }
  }
  return [...byGroup.entries()]
    .map(([group, { volume, sets }]) => ({
      group,
      volume: Math.round(volume),
      sets,
    }))
    .sort((a, b) => b.volume - a.volume);
}
