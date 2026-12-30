// The journal page with an Engine that does not answer: the banner, its retry,
// and a composer that keeps the text of a create that was never confirmed.
import { mount, signal, View } from "nsh";
import { fallback } from "./state";
import { JournalPage } from "./JournalPage";

const failures = signal(0);
const message = signal(
  "Engine не отвечает: запустите Mundus и повторите загрузку.",
);

function Journal() {
  return (
    <View
      class="h-full w-full flex-col"
      style={{ backgroundColor: fallback.colors.background }}
    >
      <JournalPage
        entries={() => []}
        colors={fallback.colors}
        error={() => (failures() > 0 ? null : message())}
        onRetry={() => failures.set(failures() + 1)}
        onCreate={() => {
          // Nothing confirms the write: this is the Engine that is down.
        }}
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
        dark={true}
      />
    </View>
  );
}

mount(Journal);
