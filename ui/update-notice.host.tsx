import { host, mount, signal, Text, View } from "nsh";
import { previewThemes } from "./themes";
import { UpdateNotice } from "./update-notice";
import { startUpdateChecks, updateNoticeVisible } from "./update-state";
import type { FoundUpdate, UpdatePorts } from "./update-settings";

/// The corner notice with answers on rails: a test opens this file to see what
/// a start offers, what the capsule's action does to the host, and what the
/// close button leaves behind. The calls land in one line the test reads back;
/// `host.params.update` says whether the start finds anything, `host.params.
/// canInstall` whether this run could replace the app, and `open`'s `storage`
/// seeds the channel the check asks about.
const available: FoundUpdate = {
  version: "0.0.5",
  notes: "Голосовые заметки и общий поиск.",
  url: "https://example.invalid/atlas-0.0.5",
  canInstall: true,
};

const actions = signal<string[]>([]);
const notify = (line: string) => actions.set([...actions(), line]);

const ports: UpdatePorts = {
  version: () => "0.0.4",
  build: () => 4000,
  check: async (channel) => {
    notify(`check:${channel}`);
    if (host.params.update === false) return null;
    return {
      ...available,
      canInstall: host.params.canInstall !== false,
    };
  },
  download: async (onProgress) => {
    notify("download");
    onProgress(512 * 1024, 1024 * 1024);
    onProgress(1024 * 1024, 1024 * 1024);
  },
  installOnQuit: async () => {
    notify("install");
  },
  quit: (relaunch) => {
    notify(`quit:${relaunch}`);
  },
  open: (url) => {
    notify(`open:${url}`);
  },
};

// The start's own check, once: opening this host is the app starting.
startUpdateChecks(ports);

mount(() => {
  const colors = previewThemes[0].dark;
  return (
    <View class="h-full w-full" style={{ padding: 12 }}>
      {updateNoticeVisible() && <UpdateNotice colors={colors} ports={ports} />}
      <Text>Actions: {actions().join(",")}</Text>
    </View>
  );
});
