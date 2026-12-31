import { mount, Text, View } from "nsh";
import { MobileJournalScreen } from "./mobile-journal";
import { entries } from "./mobile-store";

const initial = Array.from({ length: 25 }, (_, i) => {
  const num = i + 1;
  const day = String(Math.floor(i / 3) + 1).padStart(2, "0");
  const hour = String(9 + (i % 3) * 3).padStart(2, "0");
  const createdAt = `2026-12-${day}T${hour}:15:00.000Z`;
  if (num === 24) {
    return {
      id: `j-${num}`,
      text: "",
      createdAt,
      voice: { durationMs: 36298, peaks: [0.2, 0.7, 0.4], data: "b3B1cw==" },
    };
  }
  return {
    id: `j-${num}`,
    text: `Запись номер ${String(num).padStart(2, "0")}`,
    createdAt,
  };
});

entries.set(initial);

function MobileJournalFixture() {
  return (
    <View class="h-full w-full flex-col">
      <View
        onPress={() => {
          entries.set([
            {
              id: "j-fresh-1",
              text: "Обновлённая первая",
              createdAt: "2026-12-31T08:00:00.000Z",
            },
            {
              id: "j-fresh-2",
              text: "Обновлённая вторая",
              createdAt: "2026-12-31T09:00:00.000Z",
            },
          ]);
        }}
        role="button"
        accessibilityLabel="Заменить записи"
      >
        <Text>Заменить записи</Text>
      </View>
      <MobileJournalScreen />
    </View>
  );
}

mount(MobileJournalFixture);
