import { Scroll, Text, View } from "nsh";
import { DataTable } from "nsh/base";
import type { DataTableColumn } from "nsh/base";
import { Plot, Line, Bar, PlotAxis, Grid } from "nsh/base/plot";
import { CARD_RADIUS, colorAlpha } from "./chrome";
import { EngineBanner } from "./engine-banner";
import { SectionTitle } from "./kit";
import type { ThemeColors } from "./themes";
import type { Workout } from "./trainings-model";
import {
  durationSeries,
  exerciseVolumes,
  volumeSeries,
  workoutRows,
} from "./trainings-model";

const PAGE_WIDTH = 860;
const CHART_HEIGHT = 200;
const CARD = {
  borderWidth: 1,
  borderRadius: CARD_RADIUS,
  padding: 16,
  gap: 10,
};

const columns: DataTableColumn[] = [
  { key: "date", title: "Дата", width: 100 },
  { key: "title", title: "Название", width: 200, grow: 1 },
  { key: "activity", title: "Тип", width: 100 },
  { key: "duration", title: "Длительность", width: 110, align: "end" },
  { key: "distance", title: "Дистанция", width: 100, align: "end" },
  { key: "exercises", title: "Упражнения", width: 100, align: "end" },
  { key: "sets", title: "Подходы", width: 80, align: "end" },
  { key: "volume", title: "Объём, кг", width: 110, align: "end" },
];

/// The trainings screen: a table of every `core.workout` the Engine holds,
/// and charts of how the numbers move over time. Read-only — the Hevy
/// connector writes these objects, Atlas only lists them.
export function TrainingsPage(props: {
  colors: ThemeColors;
  workouts: () => Workout[];
  error: () => string | null;
  onRetry: () => void;
}) {
  const colors = props.colors;
  const workouts = props.workouts();
  const rows = workoutRows(workouts);
  const volume = volumeSeries(workouts);
  const duration = durationSeries(workouts);
  const exercises = exerciseVolumes(workouts).slice(0, 10);
  const hasData = workouts.length > 0;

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

        {hasData && (
          <>
            {/* Volume over time: a line chart of total kg per workout. */}
            <View
              style={{
                ...CARD,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <SectionTitle colors={colors}>Объём тренировок</SectionTitle>
              <Text class="text-[12px]" style={{ color: colors.muted }}>
                Суммарный вес × повторения за каждую тренировку.
              </Text>
              <View style={{ height: CHART_HEIGHT }}>
                <Plot
                  data={volume}
                  x="date"
                  y="volume"
                  xScale={{ type: "band" }}
                  accessibilityLabel="Объём тренировок по дням"
                  style={{ stroke: colors.accent, fill: colors.accent }}
                >
                  <Grid />
                  <Line
                    y="volume"
                    curve="natural"
                    dot
                    style={{ strokeWidth: 2 }}
                    dotClass="rounded-full"
                    dotStyle={{
                      backgroundColor: colors.accent,
                      width: 6,
                      height: 6,
                    }}
                  />
                  <PlotAxis
                    placement="bottom"
                    labelStyle={{ color: colors.muted, fontSize: 10 }}
                    format={(value: number) => {
                      const point = volume[value];
                      return point ? point.date.slice(5) : "";
                    }}
                  />
                  <PlotAxis
                    placement="left"
                    labelStyle={{ color: colors.muted, fontSize: 10 }}
                  />
                </Plot>
              </View>
            </View>

            {/* Duration per workout: a bar chart of minutes. */}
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
              <View style={{ height: CHART_HEIGHT }}>
                <Plot
                  data={duration}
                  x="date"
                  y="minutes"
                  xScale={{ type: "band" }}
                  accessibilityLabel="Длительность тренировок по дням"
                  style={{ fill: colorAlpha(colors.accent, 0.7) }}
                >
                  <Grid />
                  <Bar value="minutes" cornerRadii={4} />
                  <PlotAxis
                    placement="bottom"
                    labelStyle={{ color: colors.muted, fontSize: 10 }}
                    format={(value: number) => {
                      const point = duration[value];
                      return point ? point.date.slice(5) : "";
                    }}
                  />
                  <PlotAxis
                    placement="left"
                    labelStyle={{ color: colors.muted, fontSize: 10 }}
                  />
                </Plot>
              </View>
            </View>

            {/* Top exercises by volume: a horizontal bar chart. */}
            {exercises.length > 0 && (
              <View
                style={{
                  ...CARD,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                }}
              >
                <SectionTitle colors={colors}>
                  Упражнения по объёму
                </SectionTitle>
                <Text class="text-[12px]" style={{ color: colors.muted }}>
                  Топ-10 упражнений по суммарному весу × повторения.
                </Text>
                <View
                  style={{ height: Math.max(120, exercises.length * 28) }}
                >
                  <Plot
                    data={exercises}
                    y="name"
                    x="volume"
                    yScale={{ type: "band" }}
                    accessibilityLabel="Упражнения по объёму"
                    style={{ fill: colorAlpha(colors.accent, 0.7) }}
                  >
                    <Grid />
                    <Bar value="volume" cornerRadii={4} />
                    <PlotAxis
                      placement="left"
                      labelStyle={{ color: colors.muted, fontSize: 10 }}
                    />
                    <PlotAxis
                      placement="bottom"
                      labelStyle={{ color: colors.muted, fontSize: 10 }}
                    />
                  </Plot>
                </View>
              </View>
            )}

            {/* The full table of every workout. */}
            <View
              style={{
                ...CARD,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <SectionTitle colors={colors}>Все тренировки</SectionTitle>
              <View style={{ height: Math.min(400, rows.length * 36 + 40) }}>
                <DataTable
                  columns={columns}
                  data={rows}
                  rowHeight={36}
                  stripe
                  accessibilityLabel="Таблица тренировок"
                  empty={
                    <Text
                      class="text-[13px]"
                      style={{ color: colors.muted, padding: 16 }}
                    >
                      Нет данных
                    </Text>
                  }
                />
              </View>
            </View>
          </>
        )}
      </View>
    </Scroll>
  );
}
