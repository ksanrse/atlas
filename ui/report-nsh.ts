import { openUrl } from "nsh";
import type { ReportPorts, ReportResult } from "./report-issue";

/// The real ports of the report dialog: the log path the host keeps for the app
/// (`process.logFile`, `null` on a host that logs to the platform only), the
/// bridge's `report.submit`, and the answer the host emits back as `report`.
export function atlasReportPorts(
  command: (name: string, args?: unknown) => void,
  result: () => ReportResult | null,
): ReportPorts {
  return {
    logFile: () => process.logFile,
    submit: (request) => command("report.submit", request),
    result,
    open: (url) => {
      void openUrl(url);
    },
  };
}
