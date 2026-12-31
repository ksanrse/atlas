/// The update screen's decisions, kept away from the view so that a test can
/// make them without a network: which source to ask, what a byte count reads
/// like, and what to say when a check fails.

export type UpdateChannel = "stable" | "beta";

/// Where the person's choice of source waits between runs.
export const UPDATE_CHANNEL_KEY = "mundus.atlas.updates.channel.v1";

/// The channel a stored value names: anything unknown reads as the released one,
/// so a typo never sends a person to the trial builds.
export function channelFromStored(value: string | null): UpdateChannel {
  return value === "beta" ? "beta" : "stable";
}

export function storedChannel(channel: UpdateChannel): string {
  return channel;
}

/// What the update module takes for this channel: the trial one is a channel the
/// package declares, and the released source has no name of its own — it is
/// whatever the package names first, so nothing is passed for it.
export function channelArguments(channel: UpdateChannel): {
  channel?: string;
} {
  return channel === "beta" ? { channel: "beta" } : {};
}

/// Whether the app can update itself at all: a packaged release says which
/// version it is, a development run and a demo do not.
export function canCheck(version: string | null | undefined): boolean {
  return typeof version === "string" && version.length > 0;
}

/// "Версия 0.0.4" or, with a build number, "Версия 0.0.4, сборка 91".
export function versionLine(
  version: string | null | undefined,
  build: number | null | undefined,
  commit?: string | null,
  commitTime?: string | null,
): string {
  if (!canCheck(version)) return "Версия не указана";
  const named =
    typeof build !== "number" || build <= 0
      ? `Версия ${version}`
      : `Версия ${version}, сборка ${build}`;
  return `${named}${commitLine(commit, commitTime)}`;
}

/// The commit a build came from, and when that commit was made: two builds that
/// carry one version number are told apart by it.
function commitLine(
  commit: string | null | undefined,
  commitTime: string | null | undefined,
): string {
  if (!commit) return "";
  return `, коммит ${commit}${commitTime ? ` · ${commitTime}` : ""}`;
}

function round1(value: number): string {
  return value.toFixed(1).replace(".", ",");
}

/// A size in the units a person reads: "512 КБ", "12,4 МБ".
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 КБ";
  if (bytes < 1024) return `${Math.round(bytes)} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} КБ`;
  const mb = kb / 1024;
  if (mb < 1024) return `${round1(mb)} МБ`;
  return `${round1(mb / 1024)} ГБ`;
}

/// How much of the file arrived: `null` while the size is unknown.
export function downloadPercent(
  received: number,
  total: number | null | undefined,
): number | null {
  if (typeof total !== "number" || total <= 0) return null;
  const share = Math.round((received / total) * 100);
  return Math.max(0, Math.min(100, share));
}

/// The manifest's notes as the screen shows them: trimmed, and never empty.
export function notesText(notes: string | null | undefined): string {
  const text = (notes ?? "").trim();
  return text.length > 0 ? text : "Описание изменений не указано.";
}

/// The notes' first line, as the settings card shows it beside the status:
/// the first non-empty line, without its markdown heading marks. Empty when
/// the release carries no notes at all.
export function notesHeadline(notes: string | null | undefined): string {
  const line = (notes ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!line) return "";
  return line.replace(/^#+\s*/, "");
}

/// What a failed check or download says. The module rejects with messages in
/// English (HTTP statuses, signatures, redirects), so the screen says what it
/// can about them and keeps the rest for the log.
export function failureText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/HTTP 404|not found/i.test(message)) return "Сайт выпуска не отвечает.";
  if (/HTTP 5\d\d/i.test(message)) return "Сервер выпуска временно недоступен.";
  if (
    /network|connection|timed out|timeout|dns|proxy|tls|offline|socket/i.test(
      message,
    )
  )
    return "Нет связи с сайтом выпуска. Проверьте подключение.";
  if (/ERR_NSH_UPDATE_PERMISSION_REQUIRED|permission/i.test(message))
    return "Разрешите установку из неизвестных источников и повторите.";
  if (/signature/i.test(message))
    return "Подпись обновления не подходит. Скачайте выпуск с сайта вручную.";
  if (/no such channel|declares no channel/i.test(message))
    return "В этой сборке нет пробного канала обновлений.";
  if (/version|manifest/i.test(message))
    return "Файл обновления не подходит к этой версии.";
  return "Не удалось проверить обновления.";
}

/// What the screen says while nothing is being done: whether a check happened.
export function idleText(checked: boolean, found: boolean): string {
  if (!checked) return "Проверка ещё не выполнялась.";
  return found ? "" : "Установлена последняя версия.";
}
