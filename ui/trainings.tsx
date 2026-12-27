import { Text, View, signal } from "nsh";
import { CARD_RADIUS, colorAlpha } from "./chrome";
import { BodyMap } from "./body-map";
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
export type TrainingsView = "activity" | "charts";

/// The active trainings sub-page. The sidebar sets this; the page reads it.
export const trainingsView = signal<TrainingsView>("activity");

/// The sub-pages of the trainings section, for the sidebar to list.
export const TRAININGS_SUBPAGES: {
  id: TrainingsView;
  label: string;
  icon: string;
}[] = [
  { id: "activity", label: "Активность", icon: "clock" },
  { id: "charts", label: "Графики", icon: "week" },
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
        style={{
          color: props.colors.foreground,
          width: 140,
          overflow: "hidden",
        }}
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

// ---------------------------------------------------------------------------
// Sub-page: Активность (grid of workout squares)
// ---------------------------------------------------------------------------

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "мая",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

function WorkoutSquare(props: {
  workout: Workout;
  colors: ThemeColors;
  maxVolume: number;
}) {
  const w = props.workout;
  const volume = workoutVolume(w);
  const sets = workoutSetCount(w);
  const intensity = props.maxVolume > 0 ? volume / props.maxVolume : 0;
  const bgAlpha = 0.06 + intensity * 0.18;

  const infoParts = [
    formatDuration(w.durationSec),
    w.distanceM != null ? formatDistance(w.distanceM) : null,
    `${w.exercises.length} упр.`,
    volume > 0 ? `${formatVolume(volume)} кг` : null,
  ].filter(Boolean);

  return (
    <View
      style={{
        width: 150,
        height: 150,
        borderRadius: CARD_RADIUS,
        borderWidth: 1,
        borderColor: props.colors.border,
        backgroundColor: colorAlpha(props.colors.accent, bgAlpha),
        padding: 12,
        gap: 6,
        justifyContent: "space-between",
      }}
    >
      <View style={{ gap: 2 }}>
        <Text
          class="text-[11px] font-medium"
          style={{ color: props.colors.muted }}
        >
          {formatShortDate(w.startedAt)}
        </Text>
        <Text
          class="text-[13px] font-semibold"
          style={{ color: props.colors.foreground, overflow: "hidden" }}
        >
          {w.title}
        </Text>
      </View>
      <View style={{ gap: 2 }}>
        {infoParts.map((part) => (
          <Text
            class="text-[11px]"
            style={{ color: props.colors.muted, overflow: "hidden" }}
          >
            {part}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function TrainingsActivityView(props: {
  colors: ThemeColors;
  workouts: Workout[];
}) {
  const colors = props.colors;
  const history = [...props.workouts].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  );
  const maxVolume = history.reduce((m, w) => Math.max(m, workoutVolume(w)), 0);

  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          ...CARD,
          borderColor: colors.border,
          backgroundColor: colors.card,
        }}
      >
        <SectionTitle colors={colors}>Последние тренировки</SectionTitle>
        <Text class="text-[12px]" style={{ color: colors.muted }}>
          Чем темнее карточка, тем больше объём тренировки.
        </Text>
      </View>
      <View class="flex-row flex-wrap" style={{ gap: 10 }}>
        {history.map((w) => (
          <WorkoutSquare workout={w} colors={colors} maxVolume={maxVolume} />
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Sub-page: Графики (charts)
// ---------------------------------------------------------------------------

export function TrainingsChartsView(props: {
  colors: ThemeColors;
  workouts: Workout[];
}) {
  const colors = props.colors;
  const volume = volumeSeries(props.workouts);
  const duration = durationSeries(props.workouts);
  const exercises = exerciseVolumes(props.workouts).slice(0, 10);
  const maxExerciseVolume = exercises.reduce(
    (m, e) => Math.max(m, e.volume),
    0,
  );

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

      <TrainingsMusclesCard colors={colors} workouts={props.workouts} />
    </>
  );
}

/// The body map card: which muscle groups the training volume actually
/// lands on. Restored as a card on the Charts page after the muscles
/// sub-page was dropped in the two-sub-page restructure.
function TrainingsMusclesCard(props: {
  colors: ThemeColors;
  workouts: Workout[];
}) {
  const colors = props.colors;
  const muscleGroups = muscleGroupVolumes(props.workouts);
  const maxMuscleVolume = muscleGroups.reduce(
    (m, g) => Math.max(m, g.volume),
    0,
  );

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
        Спереди и сзади. Чем темнее область, тем больше объём.
      </Text>
      <View
        class="flex-row items-start"
        style={{ gap: 24, alignItems: "center" }}
      >
        <BodyMap groups={muscleGroups} colors={colors} width={320} />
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
// Page header: title, subtitle, empty state. The sub-view below is rendered
// by the caller (App.tsx) so the trainingsView() signal is read in the
// rendering component's JSX — NSH only tracks signals read there.
// ---------------------------------------------------------------------------

export const TRAININGS_PAGE_WIDTH = PAGE_WIDTH;

export function TrainingsPageHeader(props: {
  colors: ThemeColors;
  workouts: Workout[];
  error: () => string | null;
}) {
  const colors = props.colors;
  const hasData = props.workouts.length > 0;

  return (
    <>
      <View style={{ gap: 4 }}>
        <Text
          class="text-[26px] font-semibold"
          style={{ color: colors.foreground }}
        >
          Тренировки
        </Text>
        <Text class="text-[13px]" style={{ color: colors.muted }}>
          {hasData
            ? `${props.workouts.length} тренировок из Hevy`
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
            Пока пусто. Импортируйте тренировки коннектором Hevy — они появятся
            здесь.
          </Text>
        </View>
      )}
    </>
  );
}
