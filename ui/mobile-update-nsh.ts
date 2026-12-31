import { openUrl, signal, Storage } from "nsh";
import {
  checkForUpdate,
  downloadUpdate,
  installAndRestart,
  shellInfo,
} from "nsh/updater";
import {
  channelArguments,
  storedChannel,
  UPDATE_CHANNEL_KEY,
} from "./update-model";
import type { UpdatePorts } from "./update-settings";
import { startUpdateChecks } from "./update-state";

/// Hint shown while keeping the downloaded APK ready for a second tap after
/// Android's "Install unknown apps" permission screen returns.
export const mobileInstallHint = signal<string | null>(null);

function isPermissionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /ERR_NSH_UPDATE_PERMISSION_REQUIRED|permission/i.test(message);
}

let cachedPorts: UpdatePorts | null = null;

/// Mobile ports for `ui/update-state.ts`: shares the desktop update state
/// machine while routing installation through Android's `installAndRestart`
/// package installer instead of desktop `Application.restart`.
export function mobileUpdatePorts(): UpdatePorts {
  if (cachedPorts) return cachedPorts;
  cachedPorts = {
    version: () => shellInfo().version ?? null,
    build: () => shellInfo().build ?? null,
    check: async (channel) => {
      mobileInstallHint.set(null);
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
    download: (onProgress) => {
      mobileInstallHint.set(null);
      return downloadUpdate((progress) =>
        onProgress(progress.received, progress.total ?? null),
      );
    },
    installOnQuit: async () => {
      mobileInstallHint.set(null);
      try {
        await installAndRestart();
      } catch (error) {
        if (isPermissionError(error)) {
          mobileInstallHint.set(
            "Разрешите установку приложений и нажмите «Установить» ещё раз.",
          );
          return;
        }
        throw error;
      }
    },
    quit: () => {
      // On Android `installAndRestart` already hands off to the system package
      // installer; no process exit is needed or supported.
    },
    open: (url) => {
      void openUrl(url);
    },
  };
  return cachedPorts;
}

/// Starts launch and periodic update checks on mobile. A freshly installed
/// nightly APK defaults to the `beta` (nightly) channel until the user picks
/// otherwise in Settings.
export function initMobileUpdates(): void {
  const ports = mobileUpdatePorts();
  const version = ports.version();
  void Storage.getItem(UPDATE_CHANNEL_KEY).then((stored) => {
    if (
      stored === null &&
      typeof version === "string" &&
      version.includes("-nightly.")
    ) {
      void Storage.setItem(UPDATE_CHANNEL_KEY, storedChannel("beta")).then(
        () => {
          startUpdateChecks(ports);
        },
      );
      return;
    }
    startUpdateChecks(ports);
  });
}
