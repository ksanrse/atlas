import { openUrl } from "nsh";
import type { ReportPorts, ReportResult } from "./report-issue";

/// The real ports of the report dialog: the log path the host keeps for the app
/// (`process.logFile`, `null` on a host that logs to the platform only), the
/// bridge's `report.submit`, and the answer the host emits back as `report`.
export function atlasReportPorts(
  command: (name: string, args?: unknown) => void,
  result: () => ReportResult | null,
  crashReports: () => boolean,
  onCrashReports: (on: boolean) => void,
): ReportPorts {
  return {
    logFile: () => process.logFile,
    submit: (request) => command("report.submit", request),
    result,
    open: (url) => {
      void openUrl(url);
    },
    crashReports,
    setCrashReports: (on) => onCrashReports(on),
  };
}

/// The crash the run before left behind: the host reads its own marker, and the
/// log path the screen hands it here, and sends the report by itself. Once per
/// window, so a crash is one report and not one per screen.
export function atlasCrashCheck(
  command: (name: string, args?: unknown) => void,
) {
  command("report.check", { logFile: logPath() });
}

/// The log file the host keeps, `null` on a host that keeps none — and on one
/// that has no `process` at all, which is the preview.
function logPath(): string | null {
  try {
    return typeof process === "undefined" ? null : process.logFile;
  } catch {
    return null;
  }
}
