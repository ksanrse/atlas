/// The update state of the whole app, kept in one module so that every view
/// that shows it agrees: the corner notice and the settings card read the same
/// phase, the way Nex keeps one update state behind its notice and its
/// settings card. The views only draw; the checks, the download and the
/// restart are driven from here through the ports a caller hands in.

import { Storage, signal } from "nsh";
import {
  UPDATE_CHANNEL_KEY,
  canCheck,
  channelFromStored,
  downloadPercent,
  failureText,
  formatBytes,
} from "./update-model";
import type { UpdateChannel } from "./update-model";
import type { FoundUpdate, UpdatePorts } from "./update-settings";

export type UpdatePhase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "current" }
  | { kind: "available"; update: FoundUpdate }
  | {
      kind: "downloading";
      update: FoundUpdate;
      received: number;
      total: number | null;
    }
  | { kind: "ready"; update: FoundUpdate }
  | { kind: "failed"; message: string };

export const updatePhase = signal<UpdatePhase>({ kind: "idle" });

/// Whether the corner notice shows. A check that finds a version raises it,
/// the close button lowers it, and a download that finishes raises it again
/// even over a closed notice.
const telling = signal(false);

/// When the last check finished, kept between runs for the settings card.
export const LAST_CHECK_KEY = "mundus.atlas.updates.last-check.v1";
const lastChecked = signal<number | null>(null);
void Storage.getItem(LAST_CHECK_KEY).then((value) => {
  const at = Number(value);
  if (Number.isFinite(at) && at > 0) lastChecked.set(at);
});

export function lastCheckedAt(): number | null {
  return lastChecked();
}

/// Dev runs have no package version, so the real updater never checks and the
/// update UI could not be exercised at all. The dev demo replaces the ports
/// with a fake release while it is on: the capsule and the card run end to
/// end, and nothing installs or restarts — the fake quit resets the
/// simulation instead, so the flow can be tried again.
export const DEV_DEMO_KEY = "mundus.atlas.updates.dev-demo.v1";
export const devUpdateDemo = signal(false);
void Storage.getItem(DEV_DEMO_KEY).then((value) => {
  devUpdateDemo.set(value === "1");
});

const DEV_RELEASE: FoundUpdate = {
  version: "99.0.0-dev",
  notes:
    "Демонстрационная версия для dev-сборки: капсула, прогресс и перезапуск проверяются без настоящего обновления.",
  url: "https://example.invalid/atlas-dev-demo",
  canInstall: true,
};

function devFakePorts(): UpdatePorts {
  return {
    version: () => "0.0.4-dev",
    build: () => null,
    check: async () => DEV_RELEASE,
    download: async (onProgress) => {
      const steps = 5;
      for (let step = 1; step <= steps; step += 1) {
        await new Promise((resolve) => setTimeout(resolve, 120));
        onProgress((step / steps) * 1024 * 1024, 1024 * 1024);
      }
    },
    installOnQuit: async () => {},
    quit: () => {
      // Nothing installs and nothing restarts in the demo: the simulation
      // resets, so the flow can be tried again from the card.
      updatePhase.set({ kind: "idle" });
      telling.set(false);
    },
    open: () => {},
  };
}

/// The ports the update machinery actually uses: the fake release while the
/// dev demo is on in a run that has no package version of its own. A packaged
/// build never takes the fake, even if the flag was left on.
function effectivePorts(ports: UpdatePorts): UpdatePorts {
  return devUpdateDemo() && !canCheck(ports.version()) ? devFakePorts() : ports;
}

/// Whether this run can check for updates at all: the master switch is on,
/// and a packaged build always can, a dev run only while the dev demo is on.
export function canCheckUpdates(ports: UpdatePorts): boolean {
  if (!updatesEnabled()) return false;
  return canCheck(effectivePorts(ports).version());
}

export function setDevUpdateDemo(on: boolean): void {
  devUpdateDemo.set(on);
  void Storage.setItem(DEV_DEMO_KEY, on ? "1" : "0");
  if (!on) {
    // Leaving the demo puts the simulation away: no half-downloaded fake
    // release stays on the screen.
    updatePhase.set({ kind: "idle" });
    telling.set(false);
  }
}

/// The master switch for updates, kept on the developers' page. A dev run
/// turns it off so the corner notice never interrupts work; a packaged build
/// leaves it on. When off, no check runs — not the launch one, not the
/// periodic re-checks, not the settings' own button.
export const UPDATES_ENABLED_KEY = "mundus.atlas.updates.enabled.v1";
export const updatesEnabled = signal(true);
void Storage.getItem(UPDATES_ENABLED_KEY).then((value) => {
  if (value === "0") updatesEnabled.set(false);
});

export function setUpdatesEnabled(on: boolean): void {
  updatesEnabled.set(on);
  void Storage.setItem(UPDATES_ENABLED_KEY, on ? "1" : "0");
  if (!on) {
    // Turning updates off puts any pending notice away.
    updatePhase.set({ kind: "idle" });
    telling.set(false);
  }
}

/// What the corner notice says now; null while there is nothing to tell.
export interface UpdateNoticeModel {
  text: string;
  /** Under way: no action to press. */
  busy: boolean;
  /** Downloaded: only the restart is left. */
  ready: boolean;
  canInstall: boolean;
  action: string | null;
}

export function noticeModel(): UpdateNoticeModel | null {
  if (!telling()) return null;
  const phase = updatePhase();
  switch (phase.kind) {
    case "available":
      return {
        text: `Доступна версия ${phase.update.version}`,
        busy: false,
        ready: false,
        canInstall: phase.update.canInstall,
        action: phase.update.canInstall ? "Скачать" : "Открыть страницу",
      };
    case "downloading": {
      const percent = downloadPercent(phase.received, phase.total);
      return {
        text:
          percent === null
            ? "Скачиваем обновление…"
            : `Скачиваем обновление… ${percent}%`,
        busy: true,
        ready: false,
        canInstall: true,
        action: null,
      };
    }
    case "ready":
      return {
        text: `Версия ${phase.update.version} готова`,
        busy: false,
        ready: true,
        canInstall: true,
        action: "Перезапустить",
      };
    default:
      return null;
  }
}

export function updateNoticeVisible(): boolean {
  return noticeModel() !== null;
}

/// The settings card's status line, read off the same phase.
export function statusText(): string {
  const phase = updatePhase();
  switch (phase.kind) {
    case "checking":
      return "Ищем обновление…";
    case "current":
      return "Установлена последняя версия.";
    case "available":
      return `Доступна версия ${phase.update.version}.`;
    case "downloading": {
      const percent = downloadPercent(phase.received, phase.total);
      if (percent === null) return "Скачиваем обновление…";
      if (phase.total === null)
        return `Скачано ${formatBytes(phase.received)}.`;
      return `Скачано ${percent}% (${formatBytes(phase.received)} из ${formatBytes(phase.total)}).`;
    }
    case "ready":
      return `Версия ${phase.update.version} скачана и ждёт перезапуска.`;
    case "failed":
      return phase.message;
    default:
      return "Проверка ещё не выполнялась.";
  }
}

/// The found release, while one is in flight or waiting.
export function foundUpdate(): FoundUpdate | null {
  const phase = updatePhase();
  return phase.kind === "available" ||
    phase.kind === "downloading" ||
    phase.kind === "ready"
    ? phase.update
    : null;
}

let busy = false;

async function storedChannel(): Promise<UpdateChannel> {
  return channelFromStored(await Storage.getItem(UPDATE_CHANNEL_KEY));
}

/// Asks for a newer version on the channel the settings keep. `quiet` (the
/// periodic re-checks) does not raise the notice again for a version the
/// person has already seen; the launch check and the settings' own button
/// are not quiet.
export async function checkForUpdates(
  ports: UpdatePorts,
  opts: { quiet?: boolean } = {},
): Promise<void> {
  if (!updatesEnabled()) return;
  if (busy) return;
  const before = updatePhase().kind;
  // A downloaded update stays ready; checking again would only find it again.
  if (before === "ready" || before === "downloading") {
    if (!opts.quiet) telling.set(true);
    return;
  }
  const p = effectivePorts(ports);
  if (!canCheck(p.version())) return;
  busy = true;
  updatePhase.set({ kind: "checking" });
  try {
    const update = await p.check(await storedChannel());
    const at = Date.now();
    lastChecked.set(at);
    void Storage.setItem(LAST_CHECK_KEY, String(at));
    if (!update) {
      updatePhase.set({ kind: "current" });
      return;
    }
    updatePhase.set({ kind: "available", update });
    if (!opts.quiet || before !== "available") telling.set(true);
  } catch (error) {
    updatePhase.set({ kind: "failed", message: failureText(error) });
  } finally {
    busy = false;
  }
}

/// Downloads the found release, showing the progress in the phase; when it
/// lands, the notice comes back even over one the person closed mid-download.
export async function downloadFoundUpdate(
  ports: UpdatePorts,
): Promise<boolean> {
  if (!updatesEnabled()) return false;
  const phase = updatePhase();
  if (phase.kind !== "available" || busy) return false;
  const update = phase.update;
  const p = effectivePorts(ports);
  busy = true;
  telling.set(true);
  updatePhase.set({ kind: "downloading", update, received: 0, total: null });
  try {
    await p.download((received, total) => {
      updatePhase.set({ kind: "downloading", update, received, total });
    });
    updatePhase.set({ kind: "ready", update });
    telling.set(true);
    return true;
  } catch (error) {
    updatePhase.set({ kind: "failed", message: failureText(error) });
    return false;
  } finally {
    busy = false;
  }
}

/// What the notice's and the card's action does: download a found version,
/// restart into a ready one, or open the release page where this run cannot
/// install. The swap and the restart belong to the host, so only asks are made.
export async function runUpdateAction(ports: UpdatePorts): Promise<void> {
  if (!updatesEnabled()) return;
  const p = effectivePorts(ports);
  const phase = updatePhase();
  if (phase.kind === "available") {
    if (!phase.update.canInstall) {
      p.open(phase.update.url);
      return;
    }
    await downloadFoundUpdate(p);
    return;
  }
  if (phase.kind !== "ready") return;
  try {
    await p.installOnQuit();
    p.quit(true);
  } catch (error) {
    updatePhase.set({ kind: "failed", message: failureText(error) });
  }
}

export function dismissUpdateNotice(): void {
  telling.set(false);
}

/// The launch check and the periodic re-checks behind it. A development run
/// and a demo have no version to compare, so they never check.
const INTERVAL = 4 * 60 * 60 * 1000;
let started = false;

export function startUpdateChecks(ports: UpdatePorts): void {
  if (started) return;
  started = true;
  if (!updatesEnabled()) return;
  if (!canCheckUpdates(ports)) return;
  void checkForUpdates(ports);
  setInterval(() => void checkForUpdates(ports, { quiet: true }), INTERVAL);
}

/// Russian plurals: 1 минуту, 2 минуты, 5 минут; 11 минут, 21 минуту.
function plural(n: number, forms: [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

/// "Проверено 5 минут назад", as the settings card says it. Pure: the moment
/// being labelled is an argument, so a test needs no clock.
export function lastCheckedLabel(
  checkedAt: number | null,
  now: number = Date.now(),
): string {
  if (checkedAt === null) return "Проверка ещё не выполнялась.";
  const minutes = Math.max(0, Math.round((now - checkedAt) / 60000));
  if (minutes < 1) return "Проверено только что.";
  if (minutes < 60)
    return `Проверено ${minutes} ${plural(minutes, ["минуту", "минуты", "минут"])} назад.`;
  const hours = Math.round(minutes / 60);
  if (hours < 24)
    return `Проверено ${hours} ${plural(hours, ["час", "часа", "часов"])} назад.`;
  const days = Math.round(hours / 24);
  return `Проверено ${days} ${plural(days, ["день", "дня", "дней"])} назад.`;
}
