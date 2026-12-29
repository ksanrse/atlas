// The journal while an entry is removed elsewhere: the list arrives without it
// although its editor is open.
import { mount, signal, View } from "nsh";
import { fallback } from "./state";
import { JournalPage } from "./JournalPage";

const entries = signal([
  { id: "a", text: "старый текст", createdAt: "2026-01-01T12:00:00.000Z" },
]);

mount(() => (
  <View
    class="h-full w-full flex-col"
    style={{ backgroundColor: fallback.colors.background }}
  >
    <View
      onPress={() => entries.set([])}
      role="button"
      accessibilityLabel="Убрать запись"
      style={{ width: 40, height: 40 }}
    />
    <JournalPage
      entries={entries}
      colors={fallback.colors}
      error={() => null}
      onRetry={() => {}}
      onCreate={() => {}}
      onUpdate={() => {}}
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
