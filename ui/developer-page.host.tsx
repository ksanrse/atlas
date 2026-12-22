import { host, mount, signal, Text, View } from "nsh";
import { DevelopersPage } from "./developer-page";
import { UpdateNotice } from "./update-notice";
import { updateNoticeVisible } from "./update-state";
import type { FoundUpdate, UpdatePorts } from "./update-settings";
import { previewThemes } from "./themes";

/// The developers' page with answers on rails: a test opens this file to see
/// what the screen does when the dev demo is toggled and the whole update flow
/// runs against the fake ports. The calls the screen makes land in one line
/// the test reads back.
const available: FoundUpdate = {
  version: "0.0.5",
  notes: "Голосовые заметки и общий поиск.",
  url: "https://example.invalid/atlas-0.0.5",
  canInstall: true,
};

const actions = signal<string[]>([]);

const ports: UpdatePorts = {
  version: () => (host.params.noVersion === true ? null : "0.0.4"),
  build: () => 4000,
  check: async (channel) => {
    actions.set([...actions(), `check:${channel}`]);
    return available;
  },
  download: async (onProgress) => {
    actions.set([...actions(), "download"]);
    onProgress(512 * 1024, 1024 * 1024);
    onProgress(1024 * 1024, 1024 * 1024);
  },
  installOnQuit: async () => {
    actions.set([...actions(), "install"]);
  },
  quit: (relaunch) => {
    actions.set([...actions(), `quit:${relaunch}`]);
  },
  open: (url) => {
    actions.set([...actions(), `open:${url}`]);
  },
};

mount(() => {
  const colors = previewThemes[0].dark;
  return (
    <View class="h-full w-full" style={{ padding: 12 }}>
      <DevelopersPage
        colors={colors}
        dark={true}
        demo={false}
        size={0}
        run={() => {}}
        stress={() => {}}
        reset={() => {}}
        updatePorts={ports}
      />
      {/* The corner notice reads the same phase as the card: a check from
          either one shows in both. Mounted conditionally: a component that
          returns null at mount never re-renders in nsh. */}
      {updateNoticeVisible() && <UpdateNotice colors={colors} ports={ports} />}
      <Text>Actions: {actions().join(",")}</Text>
    </View>
  );
});
