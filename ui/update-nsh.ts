import { openUrl } from "nsh";
import { Application } from "nsh/desktop";
import {
  checkForUpdate,
  downloadUpdate,
  installOnQuit,
  shellInfo,
} from "nsh/updater";
import { channelArguments } from "./update-model";
import type { UpdatePorts } from "./update-settings";

/// The real ports: `nsh/updater` finds, downloads and stages the release, and
/// the host ends the run. The app's own version comes from `nsh-updater.json`,
/// which the release lays beside the executable.
export function nshUpdatePorts(source?: {
  commit: () => string | null;
  commitTime: () => string | null;
}): UpdatePorts {
  return {
    version: () => shellInfo().version ?? null,
    build: () => shellInfo().build ?? null,
    commit: source?.commit ?? (() => null),
    commitTime: source?.commitTime ?? (() => null),
    check: async (channel) => {
      // The default source takes no options at all: an options object without a
      // channel reaches the module as a channel named nothing.
      const update =
        channel === "beta"
          ? await checkForUpdate(channelArguments(channel))
          : await checkForUpdate();
      if (!update) return null;
      return {
        version: update.version,
        notes: update.notes ?? null,
        url: update.url,
        canInstall: update.canInstall,
      };
    },
    download: (onProgress) =>
      downloadUpdate((progress) =>
        onProgress(progress.received, progress.total ?? null),
      ),
    installOnQuit: () => installOnQuit(),
    quit: (relaunch) => {
      if (relaunch) Application.restart();
      else Application.quit();
    },
    open: (url) => {
      void openUrl(url);
    },
  };
}
