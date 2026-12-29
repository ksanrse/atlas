import { mount, View } from "nsh";
import { GraphPage } from "./graph-page";
import { TestGraphSurface } from "./test-graph-surface";
import { fallback } from "./state";
import { UpdateNotice } from "./update-notice";
import type { UpdatePorts } from "./update-settings";
import { startUpdateChecks, updateNoticeVisible } from "./update-state";

/// The graph under the update card: a start that finds a release.
const ports: UpdatePorts = {
  version: () => "0.0.4",
  build: () => 4000,
  check: async () => ({
    version: "0.0.5",
    notes: "",
    url: "https://example.invalid/atlas-0.0.5",
    canInstall: false,
  }),
  download: async () => {},
  installOnQuit: async () => {},
  quit: () => {},
  open: () => {},
};

startUpdateChecks(ports);

mount(() => (
  <View class="h-full w-full">
    <GraphPage
      colors={fallback.colors}
      titleOf={() => ""}
      graphInput={() => {}}
      surface={TestGraphSurface}
      onOpen={() => {}}
    />
    {updateNoticeVisible() && (
      <UpdateNotice colors={fallback.colors} ports={ports} />
    )}
  </View>
));
