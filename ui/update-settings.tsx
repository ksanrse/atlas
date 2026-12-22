import { Image, Text, View, signal, Storage } from "nsh";
import { appIcon } from "./app-icon";
import { Button } from "./kit";
import { interfaceSize } from "./reading-size";
import { SettingsRow, SettingsSection, Toggle } from "./settings";
import type { ThemeColors } from "./themes";
import {
  UPDATE_CHANNEL_KEY,
  channelFromStored,
  notesHeadline,
  notesText,
  storedChannel,
  versionLine,
} from "./update-model";
import type { UpdateChannel } from "./update-model";
import {
  canCheckUpdates,
  checkForUpdates,
  foundUpdate,
  lastCheckedAt,
  lastCheckedLabel,
  runUpdateAction,
  statusText,
  updatePhase,
} from "./update-state";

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

/// The one action the card offers, by the phase the whole app shares: the
/// same phase the corner notice reads, so the two never disagree. Called from
/// JSX expressions, which nsh re-evaluates when the phase changes.
function actionOf(ports: UpdatePorts): {
  label: string;
  disabled: boolean;
  selected: boolean;
} {
  const phase = updatePhase();
  switch (phase.kind) {
    case "checking":
      return { label: "Проверяем…", disabled: true, selected: false };
    case "downloading":
      return { label: "Скачиваем…", disabled: true, selected: false };
    case "available":
      return {
        label: phase.update.canInstall ? "Скачать" : "Открыть страницу",
        disabled: false,
        selected: true,
      };
    case "ready":
      return { label: "Перезапустить", disabled: false, selected: true };
    default:
      return {
        label: "Проверить",
        disabled: !canCheckUpdates(ports),
        selected: false,
      };
  }
}

/// The updates section: the update card with the app's own icon, the running
/// version, and which source to ask. The card and the corner notice read one
/// shared phase, so a check from either one shows in both.
///
/// Every read of the shared phase sits in a JSX expression: nsh re-evaluates
/// those when the signals they touch change, while a component body runs once
/// per mount. The press handler reads the phase at press time, so it is never
/// stale either.
export function UpdatesSection(props: {
  colors: ThemeColors;
  ports: UpdatePorts;
}) {
  const colors = () => props.colors;
  const ports = props.ports;
  const beta = signal(channelFromStored(null) === "beta");
  const installable = () => canCheckUpdates(ports);
  const action = () => actionOf(ports);

  void Storage.getItem(UPDATE_CHANNEL_KEY).then((value) => {
    beta.set(channelFromStored(value) === "beta");
  });

  return (
    <SettingsSection
      colors={colors()}
      title="Версия и канал"
      note="Atlas ставит новую версию сам: скачивает, проверяет подпись и заменяет приложение при выходе."
    >
      {/* The update card: the app's own icon, the status of the shared phase,
          the release's first line and the one action that fits it. */}
      <View
        style={{
          paddingLeft: 14,
          paddingRight: 14,
          paddingTop: 12,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderColor: colors().border,
          gap: 8,
        }}
      >
        <View class="flex-row items-center" style={{ gap: 12 }}>
          <Image
            src={appIcon}
            style={{ width: 40, height: 40, borderRadius: 10 }}
          />
          <View class="flex-1" style={{ gap: 2 }}>
            <Text
              style={{
                color: colors().foreground,
                fontSize: interfaceSize(),
                fontWeight: 600,
              }}
            >
              {statusText()}
            </Text>
            {notesHeadline(foundUpdate()?.notes) ? (
              <Text
                style={{
                  color: colors().muted,
                  fontSize: interfaceSize() - 1,
                }}
              >
                {notesHeadline(foundUpdate()?.notes)}
              </Text>
            ) : null}
          </View>
          <Button
            colors={colors()}
            label={action().label}
            disabled={action().disabled}
            selected={action().selected}
            onPress={() => {
              const kind = updatePhase().kind;
              if (kind === "available" || kind === "ready")
                void runUpdateAction(ports);
              else if (kind !== "checking" && kind !== "downloading")
                void checkForUpdates(ports);
            }}
          />
        </View>
        <Text
          style={{
            color: colors().muted,
            fontSize: interfaceSize() - 2,
          }}
        >
          {lastCheckedLabel(lastCheckedAt())}
        </Text>
      </View>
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
      {foundUpdate() ? (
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
            Что нового в версии {foundUpdate()?.version}
          </Text>
          <Text
            style={{
              color: colors().muted,
              fontSize: interfaceSize() - 1,
              lineHeight: interfaceSize() + 4,
            }}
          >
            {notesText(foundUpdate()?.notes)}
          </Text>
        </View>
      ) : null}
    </SettingsSection>
  );
}
