import { Scroll, Text, View, signal } from "nsh";
import { CARD_RADIUS, colorAlpha } from "./chrome";
import { BodyMap } from "./body-map";
import { EngineBanner } from "./engine-banner";
import { SectionTitle } from "./kit";
import type { ThemeColors } from "./themes";
import type { Workout } from "./trainings-model";
import {
  durationSeries,
  exerciseVolumes,
  formatDistance,
  formatDuration,
  formatVolume,
  muscleGroupVolumes,
  volumeSeries,
  workoutSetCount,
  workoutVolume,
} from "./trainings-model";

const PAGE_WIDTH = 860;
const CHART_HEIGHT = 180;
const CARD = {
  borderWidth: 1,
  borderRadius: CARD_RADIUS,
  padding: 16,
  gap: 10,
};

/// Which sub-page of the trainings section is showing. The sidebar lists
/// these; the rail picks the section, the sidebar picks the page within it.
export type TrainingsView = "list" | "stats" | "muscles";

/// The active trainings sub-page. The sidebar sets this; the page reads it.
export const trainingsView = signal<TrainingsView>("list");

/// The sub-pages of the trainings section, for the sidebar to list.
export const TRAININGS_SUBPAGES: { id: TrainingsView; label: string; icon: string }[] = [
  { id: "list", label: "Список", icon: "note" },
  { id: "stats", label: "Статистика", icon: "week" },
  { id: "muscles", label: "Группы мышц", icon: "sliders" },
];

// ---------------------------------------------------------------------------
// Shared chart primitives
// ---------------------------------------------------------------------------

function ChartBar(props: {
  label: string;
  value: number;
  max: number;
  colors: ThemeColors;
  height: number;
}) {
  const ratio = props.max > 0 ? props.value / props.max : 0;
  const barHeight = Math.max(2, Math.round(ratio * (props.height - 30)));
  return (
    <View class="flex-1 items-center justify-end" style={{ gap: 4 }}>
      <Text class="text-[10px]" style={{ color: props.colors.muted }}>
        {props.value > 0 ? formatVolume(props.value) : ""}
      </Text>
      <View
        style={{
          width: "70%",
          height: barHeight,
          borderRadius: 4,
          backgroundColor: colorAlpha(props.colors.accent, 0.75),
        }}
      />
      <Text
        class="text-[10px]"
        style={{ color: props.colors.muted, width: 40, overflow: "hidden" }}
      >
        {props.label}
      </Text>
    </View>
  );
}

function BarChart(props: {
  data: { label: string; value: number }[];
  colors: ThemeColors;
  height: number;
}) {
  const max = props.data.reduce((m, d) => Math.max(m, d.value), 0);
  return (
    <View class="flex-row items-end" style={{ height: props.height, gap: 4 }}>
      {props.data.map((d) => (
        <ChartBar
          label={d.label}
          value={d.value}
          max={max}
          colors={props.colors}
          height={props.height}
        />
      ))}
    </View>
  );
}

function HBarRow(props: {
  label: string;
  value: number;
  max: number;
  colors: ThemeColors;
}) {
  const ratio = props.max > 0 ? props.value / props.max : 0;
  return (
    <View class="flex-row items-center" style={{ gap: 8, height: 28 }}>
      <Text
        class="text-[12px]"
        style={{ color: props.colors.foreground, width: 140, overflow: "hidden" }}
      >
        {props.label}
      </Text>
      <View
        class="flex-1"
        style={{
          height: 16,
          borderRadius: 4,
          backgroundColor: colorAlpha(props.colors.muted, 0.15),
        }}
      >
        <View
          style={{
            width: `${Math.round(ratio * 100)}%`,
            height: "100%",
            borderRadius: 4,
            backgroundColor: colorAlpha(props.colors.accent, 0.75),
          }}
        />
      </View>
      <Text
        class="text-[11px]"
        style={{ color: props.colors.muted, width: 60, textAlign: "right" }}
      >
        {formatVolume(props.value)}
      </Text>
    </View>
  );
}

function HistoryRow(props: { workout: Workout; colors: ThemeColors }) {
  const w = props.workout;
  const date = w.startedAt.slice(0, 10);
  const volume = workoutVolume(w);
  const sets = workoutSetCount(w);
  const parts = [
    formatDuration(w.durationSec),
    w.distanceM != null ? formatDistance(w.distanceM) : null,
    `${w.exercises.length} упр.`,
    `${sets} подходов`,
    volume > 0 ? `${formatVolume(volume)} кг` : null,
  ].filter(Boolean);
  return (
    <View
      class="flex-row items-center border-b px-3"
      style={{ height: 44, borderColor: props.colors.border, gap: 12 }}
    >
      <Text class="text-[12px]" style={{ color: props.colors.muted, width: 80 }}>
        {date.slice(5)}
      </Text>
      <Text
        class="text-[13px] flex-1"
        style={{ color: props.colors.foreground, overflow: "hidden" }}
      >
        {w.title}
      </Text>
      <Text
        class="text-[12px]"
        style={{ color: props.colors.muted, overflow: "hidden" }}
      >
        {parts.join(" · ")}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Sub-page: Список (history list)
// ---------------------------------------------------------------------------

function TrainingsListView(props: {
  colors: ThemeColors;
  workouts: Workout[];
}) {
  const colors = props.colors;
  const history = [...props.workouts].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  );
  return (
    <View
      style={{
        ...CARD,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: 0,
        gap: 0,
      }}
    >
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <SectionTitle colors={colors}>История тренировок</SectionTitle>
      </View>
      {history.map((w) => (
        <HistoryRow workout={w} colors={colors} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Sub-page: Статистика (charts)
// ---------------------------------------------------------------------------

function TrainingsStatsView(props: {
  colors: ThemeColors;
  workouts: Workout[];
}) {
  const colors = props.colors;
  const volume = volumeSeries(props.workouts);
  const duration = durationSeries(props.workouts);
  const exercises = exerciseVolumes(props.workouts).slice(0, 10);
  const maxExerciseVolume = exercises.reduce((m, e) => Math.max(m, e.volume), 0);

  const volumeBars = volume.map((v) => ({
    label: v.date.slice(5),
    value: v.volume,
  }));
  const durationBars = duration.map((d) => ({
    label: d.date.slice(5),
    value: d.minutes,
  }));

  return (
    <>
      <View
        style={{
          ...CARD,
          borderColor: colors.border,
          backgroundColor: colors.card,
        }}
      >
        <SectionTitle colors={colors}>Объём тренировок</SectionTitle>
        <Text class="text-[12px]" style={{ color: colors.muted }}>
          Суммарный вес × повторения за каждую тренировку, кг.
        </Text>
        <BarChart data={volumeBars} colors={colors} height={CHART_HEIGHT} />
      </View>

      <View
        style={{
          ...CARD,
          borderColor: colors.border,
          backgroundColor: colors.card,
        }}
      >
        <SectionTitle colors={colors}>Длительность</SectionTitle>
        <Text class="text-[12px]" style={{ color: colors.muted }}>
          Минуты за каждую тренировку.
        </Text>
        <BarChart data={durationBars} colors={colors} height={CHART_HEIGHT} />
      </View>

      {exercises.length > 0 && (
        <View
          style={{
            ...CARD,
            borderColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <SectionTitle colors={colors}>Упражнения по объёму</SectionTitle>
          <Text class="text-[12px]" style={{ color: colors.muted }}>
            Топ-10 упражнений по суммарному весу × повторения, кг.
          </Text>
          <View style={{ gap: 2 }}>
            {exercises.map((e) => (
              <HBarRow
                label={e.name}
                value={e.volume}
                max={maxExerciseVolume}
                colors={colors}
              />
            ))}
          </View>
        </View>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Sub-page: Группы мышц (body map)
// ---------------------------------------------------------------------------

function TrainingsMusclesView(props: {
  colors: ThemeColors;
  workouts: Workout[];
}) {
  const colors = props.colors;
  const muscleGroups = muscleGroupVolumes(props.workouts);
  const maxMuscleVolume = muscleGroups.reduce((m, g) => Math.max(m, g.volume), 0);

  if (muscleGroups.length === 0) return null;

  return (
    <View
      style={{
        ...CARD,
        borderColor: colors.border,
        backgroundColor: colors.card,
      }}
    >
      <SectionTitle colors={colors}>Группы мышц</SectionTitle>
      <Text class="text-[12px]" style={{ color: colors.muted }}>
        Насколько прокачаны части тела. Чем темнее область, тем больше объём.
      </Text>
      <View
        class="flex-row items-start"
        style={{ gap: 24, alignItems: "center" }}
      >
        <BodyMap groups={muscleGroups} colors={colors} width={180} />
        <View style={{ flex: 1, gap: 2 }}>
          {muscleGroups.map((g) => (
            <HBarRow
              label={g.group}
              value={g.volume}
              max={maxMuscleVolume}
              colors={colors}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main page: renders the active sub-view
// ---------------------------------------------------------------------------

export function TrainingsPage(props: {
  colors: ThemeColors;
  workouts: () => Workout[];
  error: () => string | null;
  onRetry: () => void;
}) {
  const colors = props.colors;
  const workouts = props.workouts();
  const hasData = workouts.length > 0;
  const view = trainingsView();

  return (
    <Scroll
      class="min-h-0 flex-1 px-7 pt-4 pb-8"
      style={{ backgroundColor: colors.background }}
    >
      <EngineBanner
        message={props.error}
        onRetry={props.onRetry}
        colors={colors}
        retryLabel="Повторить загрузку тренировок"
      />
      <View class="mx-auto w-full" style={{ maxWidth: PAGE_WIDTH, gap: 18 }}>
        <View style={{ gap: 4 }}>
          <Text
            class="text-[26px] font-semibold"
            style={{ color: colors.foreground }}
          >
            Тренировки
          </Text>
          <Text class="text-[13px]" style={{ color: colors.muted }}>
            {hasData
              ? `${workouts.length} тренировок из Hevy`
              : "Данные появятся здесь после импорта из Hevy"}
          </Text>
        </View>

        {!hasData && !props.error() && (
          <View
            style={{
              ...CARD,
              borderColor: colors.border,
              backgroundColor: colors.card,
            }}
          >
            <Text class="text-[13px]" style={{ color: colors.muted }}>
              Пока пусто. Импортируйте тренировки коннектором Hevy — они
              появятся здесь.
            </Text>
          </View>
        )}

        {hasData && view === "list" && (
          <TrainingsListView colors={colors} workouts={workouts} />
        )}
        {hasData && view === "stats" && (
          <TrainingsStatsView colors={colors} workouts={workouts} />
        )}
        {hasData && view === "muscles" && (
          <TrainingsMusclesView colors={colors} workouts={workouts} />
        )}
      </View>
    </Scroll>
  );
}
