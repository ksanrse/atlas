import { Scroll, Storage, Text, View, signal } from "nsh";
import { Modal, ModalGhost, ModalPrimary } from "./modal";
import type { ThemeColors } from "./themes";
import {
  UPDATE_CHANNEL_KEY,
  canCheck,
  channelFromStored,
  downloadPercent,
  failureText,
  notesText,
} from "./update-model";
import type { FoundUpdate, UpdatePorts } from "./update-settings";

/// The launch's own question: «Доступна версия X» with «Обновить сейчас» and
/// «Пропустить». The check runs once, by itself, on the channel the settings
/// keep; nothing installs without one of the two answers.
///
/// The dialog is mounted where the app draws its other modals (App.tsx), not in
/// the settings card, so the dimmed page covers the whole window.

/// The notes of a real release are longer than a window is tall. They get their
/// own frame with a ceiling, so the card stays inside the window and
/// «Пропустить» / «Обновить сейчас» stay where a person can reach them; past
/// the ceiling the notes scroll instead of pushing the card off the screen.
const NOTES_MAX_HEIGHT = 240;

/// The version the start offers, `null` while there is none: the app reads it
/// once, the way a person reads the window when it opens.
const offered = signal<FoundUpdate | null>(null);

/// The version a launch found, `null` when this run opened without one.
export function updatePrompt(): FoundUpdate | null {
  return offered();
}

/// Asks for a newer Atlas once, as the window opens: on the channel the
/// settings wrote (`mundus.atlas.updates.channel.v1`), and silently — an app
/// that is current, a development run without a package, or a site that cannot
/// be reached all open the window the same way. The settings screen is where a
/// person checks on purpose and hears about it.
export function offerLaunchUpdate(ports: UpdatePorts) {
  if (!canCheck(ports.version())) return;
  void Storage.getItem(UPDATE_CHANNEL_KEY)
    .then((value) => ports.check(channelFromStored(value)))
    .then((update) => {
      if (update) offered.set(update);
    })
    .catch(() => {});
}

type Phase =
  | { kind: "asking" }
  | { kind: "downloading"; received: number; total: number | null }
  | { kind: "failed"; message: string };

export function UpdatePromptDialog(props: {
  colors: ThemeColors;
  ports: UpdatePorts;
}) {
  const colors = () => props.colors;
  const ports = props.ports;
  const phase = signal<Phase>({ kind: "asking" });

  const close = () => offered.set(null);

  // «Пропустить»: nothing installs now. The file arrives on its own and stands
  // ready (`installOnQuit`), so it moves into place as this run ends and the
  // next start opens the new version; a failure leaves the app as it was, and
  // the following start offers the version again.
  const defer = () => {
    if (phase().kind === "downloading") return;
    close();
    void ports
      .download(() => {})
      .then(() => ports.installOnQuit())
      .catch(() => {});
  };

  // «Обновить сейчас»: the download, the swap and the restart belong to the
  // host, so the dialog only asks for them, as the settings section does.
  const install = () => {
    if (phase().kind === "downloading") return;
    phase.set({ kind: "downloading", received: 0, total: null });
    void ports
      .download((received, total) => {
        phase.set({ kind: "downloading", received, total });
      })
      .then(() => ports.installOnQuit())
      .then(() => ports.quit(true))
      .catch((error: unknown) => {
        phase.set({ kind: "failed", message: failureText(error) });
      });
  };

  const line = (): string => {
    const state = phase();
    if (state.kind === "failed") return state.message;
    if (state.kind === "downloading") {
      const percent = downloadPercent(state.received, state.total);
      return percent === null
        ? "Скачиваем обновление…"
        : `Скачиваем обновление… ${percent}%`;
    }
    return offered()?.canInstall
      ? "Atlas скачает её, проверит подпись и перезапустится."
      : "Эту версию можно скачать только с сайта.";
  };

  return (
    <Modal
      title={`Доступна версия ${offered()?.version ?? ""}`}
      colors={colors()}
      onDismiss={defer}
      width={460}
      footer={
        <View class="flex-row items-center justify-between" style={{ gap: 8 }}>
          <ModalGhost label="Пропустить" colors={colors()} onPress={defer} />
          {offered()?.canInstall ? (
            <ModalPrimary
              label={
                phase().kind === "downloading"
                  ? "Скачиваем…"
                  : "Обновить сейчас"
              }
              colors={colors()}
              onPress={install}
            />
          ) : (
            <ModalPrimary
              label="Открыть страницу"
              colors={colors()}
              onPress={() => ports.open(offered()!.url)}
            />
          )}
        </View>
      }
    >
      <View style={{ gap: 8 }}>
        <Text
          class="text-[13px] leading-[19px]"
          style={{ color: colors().foreground }}
        >
          {line()}
        </Text>
        <Scroll style={{ maxHeight: NOTES_MAX_HEIGHT }}>
          <Text
            class="text-[12px] leading-[18px]"
            style={{ color: colors().muted }}
          >
            {notesText(offered()?.notes)}
          </Text>
        </Scroll>
      </View>
    </Modal>
  );
}
