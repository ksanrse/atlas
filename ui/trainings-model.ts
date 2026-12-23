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

/// A row of the table: one workout flattened for DataTable.
export type WorkoutRow = {
  id: string;
  date: string;
  title: string;
  activity: string;
  duration: string;
  distance: string;
  exercises: number;
  sets: number;
  volume: string;
};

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

/// Flatten workouts into table rows, newest first.
export function workoutRows(workouts: readonly Workout[]): WorkoutRow[] {
  return [...workouts]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((w) => ({
      id: w.id,
      date: w.startedAt.slice(0, 10),
      title: w.title,
      activity: w.activity,
      duration: formatDuration(w.durationSec),
      distance: formatDistance(w.distanceM),
      exercises: w.exercises.length,
      sets: workoutSetCount(w),
      volume: formatVolume(workoutVolume(w)),
    }));
}
