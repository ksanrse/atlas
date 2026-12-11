import { Scroll, Storage, Text, View, effect, signal } from "nsh";
import { Input } from "nsh/base";
import { CARD_RADIUS, SolidButton, colorAlpha } from "./chrome";
import { EngineBanner } from "./engine-banner";
import { SectionTitle } from "./kit";
import type { ActivityDay } from "./home-model";
import {
  HOME_NAME_KEY,
  activityWeeks,
  greetingLine,
  tasksTodayLabel,
} from "./home-model";
import type { ThemeColors } from "./themes";

const CELL = 11;
const CELL_GAP = 3;
/// Half a year, the span GitHub's own grid shows.
const WEEKS = 26;
const PAGE_WIDTH = 660;
const CARD = {
  borderWidth: 1,
  borderRadius: CARD_RADIUS,
  padding: 16,
  gap: 10,
};

/// The landing screen: a greeting by name and hour, the day's tasks, a line that
/// writes to the journal, and one activity heatmap over what Atlas holds.
///
/// Meetings come from Google Calendar through the Engine and nowhere else — the
/// app neither knows the OS nor talks to Google — and an Engine that cannot
/// reach the calendar says so here instead of the app reaching for it.
export function HomePage(props: {
  colors: ThemeColors;
  /// How many tasks are waiting today: the host counts them in Rust, so the
  /// one filter lives there (`crate::model::is_today_open`).
  today: () => number;
  /// The heatmap's days; empty until the host's own read answers.
  activity: () => ActivityDay[];
  /// Journal entries the host has confirmed. The line below clears only when
  /// this grows, so the words of a write that failed stay where they were.
  saved: () => number;
  error: () => string | null;
  onRetry: () => void;
  onCreate: (text: string) => void;
}) {
  const colors = props.colors;
  const draft = signal("");
  const name = signal("");
  /// The words of the create still on its way to the Engine, and the count of
  /// confirmed entries when it went out.
  let sent = "";
  let seen = props.saved();
  void Storage.getItem(HOME_NAME_KEY).then((value) => name.set(value ?? ""));
  const today = new Date();
  const hour = today.getHours();
  const grid = () => activityWeeks(props.activity(), today, WEEKS);
  const shade = (level: number) =>
    level === 0
      ? colorAlpha(colors.muted, 0.18)
      : colorAlpha(colors.accent, [0, 0.3, 0.5, 0.72, 1][level]);
  const send = () => {
    const text = draft().trim();
    if (!text) return;
    sent = text;
    props.onCreate(text);
  };
  effect(() => {
    const confirmed = props.saved();
    if (confirmed === seen) return;
    seen = confirmed;
    // Another writer's entry leaves the line alone: only the words this screen
    // sent are cleared.
    if (!sent || draft() !== sent) return;
    draft.set("");
    sent = "";
  });
  return (
    <Scroll
      class="min-h-0 flex-1 px-7 pt-4 pb-8"
      style={{ backgroundColor: colors.background }}
    >
      <EngineBanner
        message={props.error}
        onRetry={props.onRetry}
        colors={colors}
        retryLabel="Повторить загрузку активности"
      />
      <View class="mx-auto w-full" style={{ maxWidth: PAGE_WIDTH, gap: 18 }}>
        <View style={{ gap: 4 }}>
          <Text
            class="text-[26px] font-semibold"
            style={{ color: colors.foreground }}
          >
            {greetingLine(hour, name())}
          </Text>
          <Text class="text-[13px]" style={{ color: colors.muted }}>
            {tasksTodayLabel(props.today())}
          </Text>
        </View>
        <View
          class="flex-row items-center"
          style={{
            ...CARD,
            gap: 8,
            borderColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <Input
            value={draft()}
            placeholder="Записать что угодно…"
            accessibilityLabel="Запись в дневник с главной"
            onChange={(event) => draft.set(event.value)}
            onSubmit={send}
            submitBehavior="submit"
            class="min-w-0 flex-1 text-[14px]"
            style={{ color: colors.foreground, placeholderColor: colors.muted }}
          />
          <SolidButton
            label="Записать"
            background={colors.accent}
            foreground={colors.background}
            onPress={send}
          />
        </View>
        <View
          style={{
            ...CARD,
            borderColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <SectionTitle colors={colors}>Google Календарь</SectionTitle>
          <Text
            class="text-[13px]"
            style={{ color: colors.muted, lineHeight: 19 }}
          >
            Встречи на сегодня появятся здесь, когда Engine получит доступ к
            Google Календарю. Atlas спрашивает календарь только у Engine и сам в
            Google не ходит.
          </Text>
        </View>
        <View
          style={{
            ...CARD,
            borderColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <SectionTitle colors={colors}>Активность</SectionTitle>
          <Text class="text-[12px]" style={{ color: colors.muted }}>
            Записи дневника, заметки и задачи: каждый день, когда в Atlas что-то
            появлялось.
          </Text>
          <View
            accessibilityLabel="Активность по дням"
            class="flex-row"
            style={{ gap: CELL_GAP }}
          >
            {grid().map((week) => (
              <View style={{ gap: CELL_GAP }}>
                {week.map((cell) => (
                  <View
                    testID={`home-activity-${cell.level}`}
                    style={{
                      width: CELL,
                      height: CELL,
                      borderRadius: 3,
                      backgroundColor: shade(cell.level),
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
          {props.activity().length === 0 && (
            <Text class="text-[12px]" style={{ color: colors.muted }}>
              Пока пусто.
            </Text>
          )}
        </View>
      </View>
    </Scroll>
  );
}
