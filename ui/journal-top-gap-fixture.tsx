// A journal with more days than the window holds, so the feed can be scrolled
// to its very top: what sits there is the first day's date and the gap above it.
import { mount, View } from "nsh";
import { fallback } from "./state";
import { JournalPage } from "./JournalPage";
import { topGapEntries } from "./journal-top-gap-entries";

mount(() => (
  <View
    class="h-full w-full flex-col"
    style={{ backgroundColor: fallback.colors.background }}
  >
    <JournalPage
      entries={() => topGapEntries}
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
      dark={true}
    />
  </View>
));
