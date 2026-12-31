import { Clipboard, signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import {
  engineAvailable,
  engineReady,
  ownPairingCode,
  pairWithCode,
  requestOwnPairingCode,
  respondIncomingPairing,
  syncBusy,
  syncError,
  syncNotice,
  syncSnapshot,
  toggleSyncRunning,
} from "./mobile-sync";
import {
  mobileColors,
  mobileDark,
  mobileHairline,
  mobileSubtleFill,
} from "./mobile-theme";
import { accentMark } from "./themes";
import { Toggle } from "./toggle";

const codeDraft = signal("");
const copiedCode = signal(false);

function SyncDivider() {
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

function statusDotColor(): string {
  if (!engineAvailable()) return mobileColors().muted;
  const snap = syncSnapshot();
  const peers = snap?.peers?.length ?? 0;
  if (snap?.running && peers > 0) return mobileColors().types.game;
  if (snap?.running) return mobileColors().accent;
  return mobileColors().muted;
}

function statusTitle(): string {
  if (!engineAvailable()) return "Mundus Engine не встроен";
  if (!engineReady()) return "Запуск Mundus Engine…";
  const snap = syncSnapshot();
  const peers = snap?.peers?.length ?? 0;
  if (snap?.running && peers > 0) {
    return peers === 1
      ? "Подключено 1 устройство"
      : `Подключено устройств: ${peers}`;
  }
  if (snap?.running) return "Синхронизация готова";
  return "Синхронизация на паузе";
}

function statusSubtitle(): string {
  if (!engineAvailable()) {
    return "Демо-сборка на локальном хранилище. Соберите APK с mobile-engine для P2P-синка.";
  }
  const snap = syncSnapshot();
  if (snap?.running) {
    return "P2P через iroh (ark.db). Введите код из Mundus Manager или покажите свой.";
  }
  return "Данные сохраняются в локальную базу ark.db на телефоне.";
}

export function MobileSyncSection() {
  const submitCode = () => {
    Haptics.impact("light");
    void pairWithCode(codeDraft()).then((ok) => {
      if (ok) codeDraft.set("");
    });
  };

  const revealCode = () => {
    Haptics.selection();
    void requestOwnPairingCode();
  };

  const copyOwnCode = () => {
    const code = ownPairingCode();
    if (!code) return;
    Haptics.notification("success");
    void Clipboard.writeText(code);
    copiedCode.set(true);
    setTimeout(() => copiedCode.set(false), 1800);
  };

  return (
    <View>
      <Text
        class="text-[11.5px] font-semibold"
        style={{
          color: mobileColors().muted,
          letterSpacing: 0.6,
          paddingLeft: 14,
          paddingBottom: 6,
          paddingTop: 18,
        }}
      >
        СИНХРОНИЗАЦИЯ MUNDUS
      </Text>

      <View
        style={{
          borderRadius: 12,
          borderWidth: 1,
          borderColor: mobileHairline(),
          backgroundColor: mobileColors().card,
          overflow: "hidden",
        }}
      >
        <View
          class="flex-row items-center"
          style={{
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 12,
            paddingBottom: 12,
            gap: 10,
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: statusDotColor(),
            }}
          />
          <View class="min-w-0 flex-1" style={{ gap: 2 }}>
            <Text
              class="text-[14.5px] font-medium"
              style={{ color: mobileColors().foreground }}
            >
              {statusTitle()}
            </Text>
            <Text
              class="text-[12.5px]"
              style={{ color: mobileColors().muted, lineHeight: 17 }}
            >
              {statusSubtitle()}
            </Text>
          </View>
          {engineAvailable() && (
            <Toggle
              colors={mobileColors()}
              label="Синхронизация Mundus"
              on={Boolean(syncSnapshot()?.running)}
              disabled={syncBusy() || !engineReady()}
              onPress={() => {
                Haptics.selection();
                void toggleSyncRunning();
              }}
            />
          )}
        </View>

        {(syncSnapshot()?.peers?.length ?? 0) > 0 && (
          <View>
            <SyncDivider />
            <View
              style={{
                paddingLeft: 14,
                paddingRight: 14,
                paddingTop: 10,
                paddingBottom: 10,
                gap: 6,
              }}
            >
              <Text
                class="text-[11px] font-semibold"
                style={{ color: mobileColors().muted, letterSpacing: 0.4 }}
              >
                УСТРОЙСТВА В СЕТИ
              </Text>
              {(syncSnapshot()?.peers ?? []).map((peer) => (
                <View
                  key={peer.device_id ?? peer.device_name ?? "peer"}
                  class="flex-row items-center"
                  style={{ gap: 8 }}
                >
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: mobileColors().types.game,
                    }}
                  />
                  <Text
                    class="flex-1 text-[13.5px]"
                    style={{ color: mobileColors().foreground }}
                  >
                    {peer.device_name || peer.device_id || "Устройство Mundus"}
                  </Text>
                  {peer.platform && (
                    <Text
                      style={{
                        fontFamily: MONO,
                        fontSize: 11,
                        color: mobileColors().muted,
                      }}
                    >
                      {peer.platform}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}

        {(syncSnapshot()?.incoming_pairing_requests?.length ?? 0) > 0 && (
          <View>
            <SyncDivider />
            <View
              style={{
                paddingLeft: 14,
                paddingRight: 14,
                paddingTop: 10,
                paddingBottom: 12,
                gap: 8,
              }}
            >
              <Text
                class="text-[11px] font-semibold"
                style={{ color: mobileColors().accent, letterSpacing: 0.4 }}
              >
                ВХОДЯЩИЙ ЗАПРОС ПОДКЛЮЧЕНИЯ
              </Text>
              {(syncSnapshot()?.incoming_pairing_requests ?? []).map((req) => (
                <View
                  key={req.device_id}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: mobileSubtleFill(),
                    gap: 8,
                  }}
                >
                  <Text
                    class="text-[13.5px] font-medium"
                    style={{ color: mobileColors().foreground }}
                  >
                    {req.device_name || req.device_id}
                  </Text>
                  <View class="flex-row" style={{ gap: 8 }}>
                    <View
                      onPress={() => {
                        Haptics.notification("success");
                        void respondIncomingPairing(req.device_id, true);
                      }}
                      role="button"
                      class="flex-1 items-center justify-center"
                      style={{
                        height: 34,
                        borderRadius: 8,
                        backgroundColor: mobileColors().accent,
                        cursor: "pointer",
                      }}
                    >
                      <Text
                        class="text-[13px] font-semibold"
                        style={{ color: accentMark(mobileColors().accent) }}
                      >
                        Принять
                      </Text>
                    </View>
                    <View
                      onPress={() => {
                        Haptics.selection();
                        void respondIncomingPairing(req.device_id, false);
                      }}
                      role="button"
                      class="flex-1 items-center justify-center"
                      style={{
                        height: 34,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: mobileHairline(),
                        cursor: "pointer",
                      }}
                    >
                      <Text
                        class="text-[13px] font-medium"
                        style={{ color: mobileColors().foreground }}
                      >
                        Отклонить
                      </Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        <SyncDivider />
        <View
          style={{
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 12,
            paddingBottom: 12,
            gap: 8,
          }}
        >
          <Text
            class="text-[13px] font-medium"
            style={{ color: mobileColors().foreground }}
          >
            Подключить по коду из Mundus Manager
          </Text>
          <View class="flex-row items-center" style={{ gap: 8 }}>
            <View
              class="min-w-0 flex-1"
              style={{
                borderRadius: 9,
                borderWidth: 1,
                borderColor: mobileHairline(),
                backgroundColor: mobileDark()
                  ? "rgba(255, 255, 255, 0.04)"
                  : "rgba(15, 23, 42, 0.03)",
                paddingLeft: 10,
                paddingRight: 10,
                paddingTop: 7,
                paddingBottom: 7,
              }}
            >
              <Input
                value={codeDraft()}
                placeholder="Вставьте код пейринга…"
                accessibilityLabel="Код пейринга Mundus"
                class="w-full text-[13.5px]"
                style={{
                  color: mobileColors().foreground,
                  placeholderColor: mobileColors().muted,
                  fontFamily: MONO,
                  backgroundColor: "transparent",
                  borderWidth: 0,
                }}
                onChange={(e) => codeDraft.set(e.value)}
                onSubmit={submitCode}
              />
            </View>
            <View
              onPress={submitCode}
              role="button"
              accessibilityLabel="Подключить устройство"
              class="items-center justify-center"
              style={{
                height: 36,
                paddingLeft: 14,
                paddingRight: 14,
                borderRadius: 9,
                backgroundColor:
                  codeDraft().trim().length > 0 && !syncBusy()
                    ? mobileColors().accent
                    : mobileSubtleFill(),
                cursor: "pointer",
              }}
            >
              <Text
                class="text-[13px] font-semibold"
                style={{
                  color:
                    codeDraft().trim().length > 0 && !syncBusy()
                      ? accentMark(mobileColors().accent)
                      : mobileColors().muted,
                }}
              >
                {syncBusy() ? "…" : "Связать"}
              </Text>
            </View>
          </View>

          {syncError() && (
            <Text
              class="text-[12.5px]"
              style={{ color: mobileColors().types.training, lineHeight: 17 }}
            >
              {syncError()}
            </Text>
          )}
          {syncNotice() && (
            <Text
              class="text-[12.5px]"
              style={{ color: mobileColors().types.game, lineHeight: 17 }}
            >
              {syncNotice()}
            </Text>
          )}
        </View>

        <SyncDivider />
        <View
          onPress={ownPairingCode() ? copyOwnCode : revealCode}
          role="button"
          accessibilityLabel="Показать код этого устройства"
          activeStyle={{ backgroundColor: mobileSubtleFill() }}
          class="flex-row items-center"
          style={{
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 12,
            paddingBottom: 12,
            gap: 10,
            cursor: "pointer",
          }}
        >
          <Glyph
            name={copiedCode() ? "check" : ownPairingCode() ? "copy" : "globe"}
            size={15}
            color={mobileColors().accent}
          />
          <View class="min-w-0 flex-1" style={{ gap: 2 }}>
            <Text
              class="text-[14px] font-medium"
              style={{ color: mobileColors().foreground }}
            >
              {ownPairingCode()
                ? copiedCode()
                  ? "Код скопирован"
                  : "Скопировать код этого устройства"
                : "Показать код этого устройства"}
            </Text>
            {ownPairingCode() && (
              <Text
                class="truncate"
                style={{
                  fontFamily: MONO,
                  fontSize: 11.5,
                  color: mobileColors().muted,
                }}
              >
                {ownPairingCode()}
              </Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}
