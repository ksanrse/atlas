// The journal's composer after a take that never became a clip: the line that
// says why is the only thing the person gets instead of a pill closing.
import { mount, View } from "nsh";
import { fallback } from "./state";
import { JournalPage } from "./JournalPage";
import { voiceFailureLine } from "./journal-model";

mount(() => (
  <View
    class="h-full w-full flex-col"
    style={{ backgroundColor: fallback.colors.background }}
  >
    <JournalPage
      entries={() => []}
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
      voiceError={() => voiceFailureLine("empty")}
      onStartRecording={() => {}}
      onStopRecording={() => {}}
      onPlayVoice={() => {}}
      titlebarInset={0}
      dark={false}
    />
  </View>
));
