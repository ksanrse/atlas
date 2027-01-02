import { effect, lifecycle, nativeModule, signal } from "nsh";
import process from "process";

/// Thin, zero-duplication bridge to the Android-only `atlas-mobile` NSH native
/// module (`mobile-engine/`). Calls straight through to Mundus Core RPC ops
/// (`sync.*`, `objects.*`), and falls back cleanly when running a JS-only demo
/// build where `atlas-mobile` is not linked.

export interface EngineReply<T = unknown> {
  ok: boolean;
  data: T;
  error: string | null;
}

export interface SyncPeer {
  device_id?: string;
  device_name?: string;
  platform?: string;
  connected?: boolean;
}

export interface IncomingPairingRequest {
  device_id: string;
  device_name?: string;
  platform?: string;
  app_version?: string;
}

export interface SyncSnapshot {
  running: boolean;
  transport?: string;
  pairing_available?: boolean;
  own_pairing_code_available?: boolean;
  peers?: SyncPeer[];
  incoming_pairing_requests?: IncomingPairingRequest[];
  outgoing_pairing?: {
    status?: string;
    detail?: string;
  } | null;
}

export interface AtlasMobileApi {
  open(dataDir: string): Promise<EngineReply<{ deviceId: string }>>;
  call(op: string, params: Record<string, unknown>): Promise<EngineReply>;
  nextEvents(): Promise<Array<Record<string, unknown>>>;
  shutdown(): EngineReply;
}

export interface MobileEngineStartOptions {
  native?: AtlasMobileApi | null;
  dataDir?: string;
}

let api: AtlasMobileApi | null = null;
let deviceId: string | null = null;
let initialized = false;
let pumpRunning = false;
let startInFlight: Promise<boolean> | null = null;

export const engineAvailable = signal(false);
export const engineReady = signal(false);
export const syncSnapshot = signal<SyncSnapshot | null>(null);
export const ownPairingCode = signal<string | null>(null);
export const syncBusy = signal(false);
export const syncError = signal<string | null>(null);
export const syncNotice = signal<string | null>(null);

function resolveNative(): AtlasMobileApi | null {
  try {
    const mod = nativeModule<{ AtlasMobile?: AtlasMobileApi }>("atlas-mobile");
    const candidate = mod?.AtlasMobile;
    if (
      candidate &&
      typeof candidate.open === "function" &&
      typeof candidate.call === "function"
    ) {
      return candidate;
    }
  } catch {
    // Plain JS demo APK without the embedded Rust crate.
  }
  return null;
}

export function isEngineActive(): boolean {
  return api !== null && engineReady();
}

export async function engineCall<T = unknown>(
  op: string,
  params: Record<string, unknown> = {},
): Promise<EngineReply<T>> {
  if (!api || !engineReady()) {
    return {
      ok: false,
      data: null as T,
      error: "Локальный движок Mundus не подключён в этой сборке",
    };
  }
  try {
    const reply = (await api.call(op, params)) as EngineReply<T>;
    return reply;
  } catch (err) {
    return {
      ok: false,
      data: null as T,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function refreshSyncStatus(): Promise<SyncSnapshot | null> {
  if (!isEngineActive()) return null;
  const reply = await engineCall<SyncSnapshot>("sync.snapshot", {});
  if (reply.ok && reply.data) {
    syncSnapshot.set(reply.data);
    return reply.data;
  }
  return null;
}

export async function ensureSyncStarted(
  refresh: () => Promise<SyncSnapshot | null>,
  start: () => Promise<boolean>,
): Promise<boolean> {
  const existing = await refresh();
  if (existing?.running) return true;
  return start();
}

async function startSyncTransport(): Promise<boolean> {
  if (!isEngineActive() || !deviceId) return false;
  if (startInFlight) return startInFlight;
  const task = (async () => {
    const reply = await engineCall("sync.start", {
      space_id: "mundus-default",
      device_id: deviceId,
      device_name: "Atlas Android",
      port: null,
      seed_addresses: null,
      use_iroh: true,
      discovery_enabled: false,
      bind: "all_interfaces",
      app_version: "atlas-mobile/0.1.0",
    });
    if (!reply.ok) {
      syncError.set(reply.error ?? "Не удалось запустить синхронизацию");
      return false;
    }
    syncError.set(null);
    await refreshSyncStatus();
    return true;
  })();
  startInFlight = task;
  try {
    return await task;
  } finally {
    if (startInFlight === task) startInFlight = null;
  }
}

export async function pairWithCode(rawCode: string): Promise<boolean> {
  const code = rawCode.trim();
  if (!code) {
    syncError.set("Вставьте код пейринга из Mundus Manager");
    return false;
  }
  if (!isEngineActive()) {
    syncError.set("В этой демо-сборке нет встроенного Rust-ядра Mundus");
    return false;
  }
  syncBusy.set(true);
  syncError.set(null);
  syncNotice.set(null);
  try {
    if (!syncSnapshot()?.running) {
      const started = await startSyncTransport();
      if (!started) return false;
    }
    const reply = await engineCall("sync.pair.connect", {
      pairing_code: code,
      bind: "all_interfaces",
    });
    if (!reply.ok) {
      syncError.set(reply.error ?? "Не удалось подключиться по коду");
      return false;
    }
    syncNotice.set(
      "Запрос отправлен — подтвердите устройство в Mundus Manager",
    );
    await refreshSyncStatus();
    return true;
  } finally {
    syncBusy.set(false);
  }
}

export async function requestOwnPairingCode(): Promise<string | null> {
  if (!isEngineActive()) {
    syncError.set("В этой демо-сборке нет встроенного Rust-ядра Mundus");
    return null;
  }
  syncBusy.set(true);
  syncError.set(null);
  syncNotice.set(null);
  try {
    if (!syncSnapshot()?.running) {
      const started = await startSyncTransport();
      if (!started) return null;
    }
    const reply = await engineCall<string | null>("sync.pair.show", {
      bind: "all_interfaces",
    });
    if (!reply.ok || !reply.data) {
      syncError.set(reply.error ?? "Не удалось получить код этого устройства");
      return null;
    }
    ownPairingCode.set(reply.data);
    await refreshSyncStatus();
    return reply.data;
  } finally {
    syncBusy.set(false);
  }
}

export async function respondIncomingPairing(
  targetDeviceId: string,
  accept: boolean,
): Promise<void> {
  if (!isEngineActive() || syncBusy()) return;
  syncBusy.set(true);
  syncError.set(null);
  syncNotice.set(null);
  try {
    const op = accept ? "sync.pair.accept" : "sync.pair.decline";
    const reply = await engineCall(op, { device_id: targetDeviceId });
    if (!reply.ok) {
      syncError.set(reply.error ?? "Не удалось обработать запрос");
    } else {
      syncNotice.set(accept ? "Устройство подключено" : "Запрос отклонён");
    }
    await refreshSyncStatus();
  } finally {
    syncBusy.set(false);
  }
}

async function pumpEvents(onDataChange: () => void) {
  if (pumpRunning || !api) return;
  pumpRunning = true;
  try {
    while (api && engineReady()) {
      const batch = await api.nextEvents();
      if (!Array.isArray(batch) || batch.length === 0) break;
      let dataTouched = false;
      let syncTouched = false;
      for (const event of batch) {
        const kind = String(event?.event ?? event?.type ?? "");
        if (
          kind.includes("object") ||
          kind.includes("entity") ||
          kind.includes("sync_applied")
        ) {
          dataTouched = true;
        }
        if (
          kind.includes("peer") ||
          kind.includes("pair") ||
          kind.includes("sync")
        ) {
          syncTouched = true;
        }
      }
      if (syncTouched) void refreshSyncStatus();
      if (dataTouched) onDataChange();
    }
  } catch {
    // Engine closed or channel dropped during shutdown.
  } finally {
    pumpRunning = false;
  }
}

export function shouldReloadOnResume(
  pumpWasStopped: boolean,
  snap: SyncSnapshot | null,
): boolean {
  return pumpWasStopped && Boolean(snap?.running);
}

export async function initMobileEngine(
  onDataChange: () => void,
  options?: MobileEngineStartOptions,
): Promise<boolean> {
  if (initialized) return engineReady();
  initialized = true;

  api = options?.native !== undefined ? options.native : resolveNative();
  engineAvailable.set(api !== null);
  if (!api) return false;

  const baseDir = options?.dataDir ?? process.dataDir;
  if (!baseDir) {
    syncError.set("Не определена папка данных приложения");
    return false;
  }

  const opened = await api.open(`${baseDir}/mundus`);
  if (!opened.ok || !opened.data?.deviceId) {
    syncError.set(opened.error ?? "Не удалось открыть базу Mundus");
    return false;
  }

  deviceId = opened.data.deviceId;
  engineReady.set(true);
  void pumpEvents(onDataChange);
  void ensureSyncStarted(refreshSyncStatus, startSyncTransport);

  let wasActive = lifecycle() === "active";
  effect(() => {
    const nowActive = lifecycle() === "active";
    if (nowActive && !wasActive && isEngineActive()) {
      const pumpWasStopped = !pumpRunning;
      if (pumpWasStopped) void pumpEvents(onDataChange);
      void refreshSyncStatus().then((snap) => {
        if (!snap?.running) {
          void startSyncTransport();
          return;
        }
        if (shouldReloadOnResume(pumpWasStopped, snap)) {
          onDataChange();
        }
      });
    }
    wasActive = nowActive;
  });

  return true;
}
