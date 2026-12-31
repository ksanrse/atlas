import { signal, Storage, Text, View } from "nsh";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import { mobileColors, mobileHairline, mobileSubtleFill } from "./mobile-theme";
import { mobileInstallHint, mobileUpdatePorts } from "./mobile-update-nsh";
import { accentMark } from "./themes";
import { Toggle } from "./toggle";
import {
  channelFromStored,
  downloadPercent,
  formatBytes,
  notesHeadline,
  notesText,
  storedChannel,
  UPDATE_CHANNEL_KEY,
  versionLine,
} from "./update-model";
import {
  canCheckUpdates,
  checkForUpdates,
  dismissUpdateNotice,
  foundUpdate,
  lastCheckedAt,
  lastCheckedLabel,
  noticeModel,
  runUpdateAction,
  statusText,
  updateNoticeVisible,
  updatePhase,
} from "./update-state";

function UpdateDivider() {
  return (
    <View
      style={{
        height: 1,
        marginLeft: 14,
        backgroundColor: mobileHairline(),
      }}
    />
  );
}

function phaseDotColor(): string {
  const phase = updatePhase();
  if (phase.kind === "ready") return mobileColors().types.game;
  if (phase.kind === "available" || phase.kind === "downloading") {
    return mobileColors().accent;
  }
  if (phase.kind === "failed") return mobileColors().types.task;
  return mobileColors().muted;
}

function mobileHeadline(): string {
  const ports = mobileUpdatePorts();
  const phase = updatePhase();
  if (phase.kind === "ready") {
    return `Версия ${phase.update.version} готова к установке`;
  }
  if (phase.kind === "downloading") {
    const percent = downloadPercent(phase.received, phase.total);
    if (percent === null) return "Скачиваем обновление…";
    if (phase.total === null) return `Скачано ${formatBytes(phase.received)}`;
    return `Скачиваем… ${percent}% (${formatBytes(phase.received)} / ${formatBytes(phase.total)})`;
  }
  if (phase.kind !== "idle") return statusText();
  if (!ports.version()) return "Демо-сборка Atlas";
  if (lastCheckedAt() !== null) return "Установлена последняя версия";
  return versionLine(ports.version(), ports.build());
}

function mobileSubtitle(): string {
  const hint = mobileInstallHint();
  if (hint) return hint;
  const ports = mobileUpdatePorts();
  if (!ports.version()) {
    return "Автообновление работает в официальной сборке APK из GitHub Releases.";
  }
  const notes = notesHeadline(foundUpdate()?.notes);
  if (notes) return notes;
  return lastCheckedLabel(lastCheckedAt());
}

function actionInfo(): {
  label: string;
  disabled: boolean;
  primary: boolean;
} {
  const ports = mobileUpdatePorts();
  const phase = updatePhase();
  switch (phase.kind) {
    case "checking":
      return { label: "Проверяем…", disabled: true, primary: false };
    case "downloading": {
      const percent = downloadPercent(phase.received, phase.total);
      return {
        label: percent === null ? "Скачиваем…" : `Скачиваем… ${percent}%`,
        disabled: true,
        primary: false,
      };
    }
    case "available":
      return {
        label: phase.update.canInstall
          ? `Скачать ${phase.update.version}`
          : "Открыть страницу релиза",
        disabled: false,
        primary: true,
      };
    case "ready":
      return {
        label: "Установить обновление",
        disabled: false,
        primary: true,
      };
    default:
      return {
        label: "Проверить обновления",
        disabled: !canCheckUpdates(ports),
        primary: false,
      };
  }
}

export function MobileUpdateSection() {
  const ports = mobileUpdatePorts();
  const beta = signal(
    typeof ports.version() === "string" &&
      (ports.version() ?? "").includes("-nightly."),
  );

  void Storage.getItem(UPDATE_CHANNEL_KEY).then((value) => {
    if (value !== null) {
      beta.set(channelFromStored(value) === "beta");
    }
  });

  const onAction = () => {
    if (actionInfo().disabled) return;
    Haptics.impact("light");
    const kind = updatePhase().kind;
    if (kind === "available" || kind === "ready") {
      void runUpdateAction(ports);
      return;
    }
    void checkForUpdates(ports);
  };

  const toggleChannel = () => {
    Haptics.selection();
    const next = !beta();
    beta.set(next);
    void Storage.setItem(
      UPDATE_CHANNEL_KEY,
      storedChannel(next ? "beta" : "stable"),
    ).then(() => {
      if (canCheckUpdates(ports)) {
        void checkForUpdates(ports);
      }
    });
  };

  const progressShare = () => {
    const phase = updatePhase();
    if (phase.kind !== "downloading") return null;
    return downloadPercent(phase.received, phase.total);
  };

  return (
    <View>
      <Text
        role="header"
        style={{
          fontFamily: MONO,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: 0.7,
          color: colorAlpha(mobileColors().muted, 0.85),
          paddingLeft: 4,
          paddingTop: 18,
          paddingBottom: 7,
        }}
      >
        ОБНОВЛЕНИЯ
      </Text>

      <View
        class="overflow-hidden"
        style={{
          backgroundColor: mobileColors().card,
          borderRadius: 12,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: mobileHairline(),
        }}
      >
        <View style={{ padding: 14, gap: 10 }}>
          <View class="flex-row items-center" style={{ gap: 10 }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: phaseDotColor(),
              }}
            />
            <View class="min-w-0 flex-1" style={{ gap: 2 }}>
              <Text
                class="text-[14.5px] font-medium"
                style={{ color: mobileColors().foreground }}
              >
                {mobileHeadline()}
              </Text>
              <Text
                class="text-[12.5px]"
                style={{ color: mobileColors().muted, lineHeight: 17 }}
              >
                {mobileSubtitle()}
              </Text>
            </View>
          </View>

          {progressShare() !== null && (
            <View
              class="overflow-hidden"
              style={{
                height: 4,
                borderRadius: 2,
                backgroundColor: mobileSubtleFill(),
              }}
            >
              <View
                style={{
                  height: 4,
                  width: `${progressShare() ?? 0}%`,
                  borderRadius: 2,
                  backgroundColor: mobileColors().accent,
                }}
              />
            </View>
          )}

          {foundUpdate()?.notes && (
            <View
              style={{
                padding: 10,
                borderRadius: 8,
                backgroundColor: mobileSubtleFill(),
              }}
            >
              <Text
                class="text-[12.5px]"
                style={{ color: mobileColors().muted, lineHeight: 18 }}
              >
                {notesText(foundUpdate()?.notes)}
              </Text>
            </View>
          )}

          <View
            onPress={onAction}
            role="button"
            accessibilityLabel={actionInfo().label}
            class="items-center justify-center"
            activeStyle={{ opacity: 0.85 }}
            style={{
              height: 38,
              borderRadius: 9,
              opacity: actionInfo().disabled ? 0.5 : 1,
              backgroundColor: actionInfo().primary
                ? mobileColors().accent
                : mobileSubtleFill(),
              cursor: actionInfo().disabled ? "default" : "pointer",
            }}
          >
            <Text
              class="text-[13.5px] font-semibold"
              style={{
                color: actionInfo().primary
                  ? accentMark(mobileColors().accent)
                  : mobileColors().foreground,
              }}
            >
              {actionInfo().label}
            </Text>
          </View>
        </View>

        <UpdateDivider />

        <View
          class="flex-row items-center"
          style={{
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 11,
            paddingBottom: 11,
            gap: 10,
          }}
        >
          <View class="min-w-0 flex-1" style={{ gap: 2 }}>
            <Text
              class="text-[14.5px] font-medium"
              style={{ color: mobileColors().foreground }}
            >
              Пробные версии
            </Text>
            <Text class="text-[12px]" style={{ color: mobileColors().muted }}>
              Получать nightly-сборки до релиза
            </Text>
          </View>
          <Toggle
            colors={mobileColors()}
            label="Пробные версии"
            on={beta()}
            onPress={toggleChannel}
          />
        </View>
      </View>
    </View>
  );
}

/// Compact top banner surfaced when an update is available, downloading, or
/// ready to install from any mobile screen.
export function MobileUpdateBanner() {
  const ports = mobileUpdatePorts();
  const model = () => noticeModel();
  const bannerAction = () => {
    const m = model();
    if (!m) return null;
    if (m.ready) return "Установить";
    return m.action;
  };

  return (
    <View>
      {updateNoticeVisible() && model() && (
        <View
          class="flex-row items-center"
          style={{
            marginLeft: 12,
            marginRight: 12,
            marginTop: 8,
            marginBottom: 4,
            paddingLeft: 12,
            paddingRight: 8,
            paddingTop: 8,
            paddingBottom: 8,
            gap: 8,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: mobileHairline(),
            backgroundColor: mobileColors().card,
          }}
        >
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: phaseDotColor(),
            }}
          />
          <Text
            class="min-w-0 flex-1 text-[13px] font-medium"
            style={{ color: mobileColors().foreground }}
          >
            {model()?.text ?? ""}
          </Text>
          {bannerAction() && (
            <View
              onPress={() => {
                Haptics.impact("light");
                void runUpdateAction(ports);
              }}
              role="button"
              accessibilityLabel={bannerAction() ?? "Обновить"}
              activeStyle={{ opacity: 0.85 }}
              style={{
                paddingLeft: 10,
                paddingRight: 10,
                paddingTop: 5,
                paddingBottom: 5,
                borderRadius: 7,
                backgroundColor: mobileColors().accent,
                cursor: "pointer",
              }}
            >
              <Text
                class="text-[12px] font-semibold"
                style={{ color: accentMark(mobileColors().accent) }}
              >
                {bannerAction()}
              </Text>
            </View>
          )}
          <View
            onPress={() => {
              Haptics.selection();
              dismissUpdateNotice();
            }}
            role="button"
            accessibilityLabel="Скрыть уведомление об обновлении"
            class="items-center justify-center"
            style={{
              width: 26,
              height: 26,
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            <Glyph name="close" size={14} color={mobileColors().muted} />
          </View>
        </View>
      )}
    </View>
  );
}
