// The journal over a store that checks versions the way the bridge does: a
// write names the version its editor opened, and any other one is refused.
import { mount, signal, View } from "nsh";
import { confirmJournalUpdate } from "./journal-edit";
import { JournalPage } from "./JournalPage";
import { fallback } from "./state";

const createdAt = "2026-01-01T12:00:00.000Z";
const entries = signal([
  { id: "a", text: "старый текст", createdAt, version: "1" },
]);
const error = signal<string | null>(null);
let stored = 1;
let answer = () => {};

function store(text: string) {
  stored += 1;
  entries.set([{ id: "a", text, createdAt, version: String(stored) }]);
}

function save(id: string, text: string, version?: string) {
  answer = () => {
    if (version !== String(stored)) {
      error.set("Запись изменили в другом месте");
      return;
    }
    store(text);
    error.set(null);
    confirmJournalUpdate(id, text, String(stored));
  };
}

function Action(props: { label: string; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      style={{ width: 40, height: 20 }}
    />
  );
}

mount(() => (
  <View
    class="h-full w-full flex-col"
    style={{ backgroundColor: fallback.colors.background }}
  >
    <Action label="Чужая правка" onPress={() => store("чужой текст")} />
    <Action label="Ответ хранилища" onPress={() => answer()} />
    <JournalPage
      entries={entries}
      colors={fallback.colors}
      error={error}
      onRetry={() => {}}
      onCreate={() => {}}
      onUpdate={save}
      onDelete={() => {}}
      onRetrySave={() => {}}
      onOpenNote={() => {}}
      recording={() => false}
      level={() => 0}
      elapsed={() => 0}
      playing={() => null}
      voiceError={() => null}
      onStartRecording={() => {}}
      onStopRecording={() => {}}
      onPlayVoice={() => {}}
      titlebarInset={0}
      dark={false}
    />
  </View>
));
