// «Сегодня» with an Engine that answers: the greeting, the day's tasks, the line
// that writes to the journal, the calendar the Engine cannot reach yet, and the
// heatmap. The screen's own numbers come from `Storage`, so a test gives each
// case its data with `open(…, { storage })`.
import { mount, signal, View, Storage } from "nsh";
import { fallback } from "./state";
import { HomePage } from "./HomePage";
import type { ActivityDay } from "./home-model";

const today = signal(0);
const activity = signal<ActivityDay[]>([]);
const saved = signal(0);
const error = signal<string | null>(null);
/// «home-fixture.fail»: the host confirms nothing and reports a failure, as an
/// Engine that is down does.
let failing = false;

void Storage.getItem("home-fixture.today").then((value) =>
  today.set(Number(value ?? 0)),
);
void Storage.getItem("home-fixture.activity").then((value) => {
  activity.set(value ? (JSON.parse(value) as ActivityDay[]) : []);
});
void Storage.getItem("home-fixture.fail").then((value) => {
  failing = value === "1";
  if (failing) error.set("Engine не отвечает.");
});

function Home() {
  return (
    <View
      class="h-full w-full flex-col"
      style={{ backgroundColor: fallback.colors.background }}
    >
      <HomePage
        colors={fallback.colors}
        today={today}
        activity={activity}
        saved={saved}
        error={error}
        onRetry={() => error.set(null)}
        onCreate={(text) => {
          // What the screen asked the host to write, for the test to read.
          void Storage.setItem("home-fixture.created", text);
          if (failing) return;
          saved.set(saved() + 1);
        }}
      />
    </View>
  );
}

mount(Home);
