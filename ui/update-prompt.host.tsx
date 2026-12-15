import { host, mount, signal, Text, View } from "nsh";
import { previewThemes } from "./themes";
import {
  UpdatePromptDialog,
  offerLaunchUpdate,
  updatePrompt,
} from "./update-prompt";
import type { FoundUpdate, UpdatePorts } from "./update-settings";

/// The release notes of a real release: longer than a window is tall, the way
/// the shipped manifest's are (`host.params.longNotes` asks for them).
const longNotes = Array.from(
  { length: 40 },
  (_, index) => `Строка ${index + 1}: голосовые заметки, общий поиск, заметки.`,
).join("\n");

/// The launch's dialog with answers on rails: a test opens this file to see what
/// a start offers, what «Обновить сейчас» does to the host, and what
/// «Пропустить» leaves behind. The calls the dialog makes land in one line the
/// test reads back; `host.params.update` says whether the start finds anything,
/// `host.params.longNotes` gives the release the notes a release really has, and
/// `open`'s `storage` seeds the channel the check asks about.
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
      notes: host.params.longNotes === true ? longNotes : available.notes,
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
offerLaunchUpdate(ports);

mount(() => {
  const colors = previewThemes[0].dark;
  return (
    <View class="h-full w-full" style={{ padding: 12 }}>
      {updatePrompt() && <UpdatePromptDialog colors={colors} ports={ports} />}
      <Text>Actions: {actions().join(",")}</Text>
      <Text>Окно: {updatePrompt() ? "диалог" : "нет"}</Text>
    </View>
  );
});
