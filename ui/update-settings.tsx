import { Text, View, signal, Storage } from "nsh";
import { Button } from "./kit";
import { interfaceSize } from "./reading-size";
import { SettingsRow, SettingsSection, Toggle } from "./settings";
import type { ThemeColors } from "./themes";
import {
  UPDATE_CHANNEL_KEY,
  canCheck,
  channelArguments,
  channelFromStored,
  downloadPercent,
  failureText,
  formatBytes,
  idleText,
  notesText,
  storedChannel,
  versionLine,
} from "./update-model";
import type { UpdateChannel } from "./update-model";

/// What a newer release says about itself, as `nsh/updater` hands it over.
export interface FoundUpdate {
  version: string;
  notes?: string | null;
  url: string;
  canInstall: boolean;
}

/// Everything the screen does outside itself. The shipped app fills these with
/// `nsh/updater`; a test fills them with whatever it needs to see.
export interface UpdatePorts {
  version: () => string | null;
  build: () => number | null;
  /// The commit this build came from, and when it was made: printed beside the
  /// version, so a locally built app is not taken for a release.
  commit?: () => string | null;
  commitTime?: () => string | null;
  check: (channel: UpdateChannel) => Promise<FoundUpdate | null>;
  download: (
    onProgress: (received: number, total: number | null) => void,
  ) => Promise<void>;
  installOnQuit: () => Promise<void>;
  /// Ends the app; a restart starts it again from the standing update.
  quit: (relaunch: boolean) => void;
  open: (url: string) => void;
}

type Phase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "current" }
  | { kind: "found"; update: FoundUpdate }
  | {
      kind: "downloading";
      update: FoundUpdate;
      received: number;
      total: number | null;
    }
  | { kind: "ready"; update: FoundUpdate }
  | { kind: "failed"; message: string };

/// The updates section: the running version, which source to ask, and the one
/// button that checks, downloads and stands the new version ready.
export function UpdatesSection(props: {
  colors: ThemeColors;
  ports: UpdatePorts;
}) {
  const colors = () => props.colors;
  const ports = props.ports;
  const phase = signal<Phase>({ kind: "idle" });
  const beta = signal(channelFromStored(null) === "beta");
  const channel = (): UpdateChannel => (beta() ? "beta" : "stable");
  const installable = () =>
    canCheck(ports.version()) && ports.version() !== null;

  void Storage.getItem(UPDATE_CHANNEL_KEY).then((value) => {
    beta.set(channelFromStored(value) === "beta");
  });

  const check = () => {
    if (phase().kind === "checking" || phase().kind === "downloading") return;
    phase.set({ kind: "checking" });
    void ports
      .check(channel())
      .then((update) => {
        phase.set(update ? { kind: "found", update } : { kind: "current" });
      })
      .catch((error: unknown) => {
        phase.set({ kind: "failed", message: failureText(error) });
      });
  };

  const download = (update: FoundUpdate) => {
    phase.set({ kind: "downloading", update, received: 0, total: null });
    void ports
      .download((received, total) => {
        phase.set({ kind: "downloading", update, received, total });
      })
      .then(() => {
        phase.set({ kind: "ready", update });
      })
      .catch((error: unknown) => {
        phase.set({ kind: "failed", message: failureText(error) });
      });
  };

  const status = (): string => {
    const state = phase();
    switch (state.kind) {
      case "checking":
        return "Ищем обновление…";
      case "current":
        return "Установлена последняя версия.";
      case "found":
        return `Доступна версия ${state.update.version}.`;
      case "downloading": {
        const percent = downloadPercent(state.received, state.total);
        if (percent === null) return "Скачиваем обновление…";
        if (state.total === null)
          return `Скачано ${formatBytes(state.received)}.`;
        return `Скачано ${percent}% (${formatBytes(state.received)} из ${formatBytes(
          state.total,
        )}).`;
      }
      case "ready":
        return `Версия ${state.update.version} скачана и ждёт перезапуска.`;
      case "failed":
        return state.message;
      default:
        return idleText(false, false);
    }
  };

  // The standing update moves into place as this run ends, and then the app
  // starts again: the swap and the start belong to the host, so the screen only
  // asks for them.
  const restart = () => {
    void ports
      .installOnQuit()
      .then(() => {
        ports.quit(true);
      })
      .catch((error: unknown) => {
        phase.set({ kind: "failed", message: failureText(error) });
      });
  };

  const found = (): FoundUpdate | null => {
    const state = phase();
    if (state.kind === "found" || state.kind === "downloading")
      return state.update;
    if (state.kind === "ready") return state.update;
    return null;
  };

  return (
    <SettingsSection
      colors={colors()}
      title="Версия и канал"
      note="Atlas ставит новую версию сам: скачивает, проверяет подпись и заменяет приложение при выходе."
    >
      <SettingsRow
        colors={colors()}
        title="Установленная версия"
        description={ports.version() ? undefined : "Демо или сборка без пакета"}
        first
      >
        <Text style={{ color: colors().muted, fontSize: interfaceSize() - 1 }}>
          {versionLine(
            ports.version(),
            ports.build(),
            ports.commit?.(),
            ports.commitTime?.(),
          )}
        </Text>
      </SettingsRow>
      <SettingsRow
        colors={colors()}
        title="Пробные версии"
        description="Ночные сборки: новые возможности раньше, но ошибки возможны."
      >
        <Toggle
          colors={colors()}
          label="Пробные версии"
          on={beta()}
          disabled={!installable()}
          onPress={() => {
            const next = !beta();
            beta.set(next);
            void Storage.setItem(
              UPDATE_CHANNEL_KEY,
              storedChannel(next ? "beta" : "stable"),
            );
          }}
        />
      </SettingsRow>
      <SettingsRow
        colors={colors()}
        title="Проверка обновлений"
        description={status()}
      >
        <View class="flex-row items-center" style={{ gap: 8 }}>
          {found() && found()!.canInstall ? (
            <Button
              colors={colors()}
              label={phase().kind === "ready" ? "Перезапустить" : "Скачать"}
              selected
              onPress={() => {
                if (phase().kind === "ready") {
                  restart();
                  return;
                }
                const update = found();
                if (update) download(update);
              }}
            />
          ) : null}
          {found() && !found()!.canInstall ? (
            <Button
              colors={colors()}
              label="Открыть страницу"
              selected
              onPress={() => ports.open(found()!.url)}
            />
          ) : null}
          <Button
            colors={colors()}
            label="Проверить"
            disabled={!installable() || phase().kind === "downloading"}
            onPress={check}
          />
        </View>
      </SettingsRow>
      {found() ? (
        <View
          style={{
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 11,
            paddingBottom: 12,
            borderTopWidth: 1,
            borderColor: colors().border,
          }}
        >
          <Text
            style={{
              marginBottom: 4,
              color: colors().foreground,
              fontSize: interfaceSize() - 1,
              fontWeight: 600,
            }}
          >
            Что нового в версии {found()!.version}
          </Text>
          <Text
            style={{
              color: colors().muted,
              fontSize: interfaceSize() - 1,
              lineHeight: interfaceSize() + 4,
            }}
          >
            {notesText(found()!.notes)}
          </Text>
        </View>
      ) : null}
    </SettingsSection>
  );
}
