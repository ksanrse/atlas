import { mount, signal, Text, View } from "nsh";
import {
  ReportDialog,
  ReportIssueSection,
  reportComposing,
} from "./report-issue";
import type { ReportPorts, ReportResult } from "./report-issue";
import { previewThemes } from "./themes";

/// The report rows and the dialog with answers on rails: a test opens this file
/// to see what the screen sends, what it shows for a filed ticket, and what it
/// does when the ingest refuses. The calls the dialog makes land in one line the
/// test reads back.
const actions = signal<string[]>([]);
const failing = signal(false);
const answer = signal<ReportResult | null>(null);
const crashReports = signal(true);

const ports: ReportPorts = {
  logFile: () => "/tmp/atlas/logs/app.log",
  submit: (request) => {
    actions.set([
      ...actions(),
      `submit:${request.kind}:${request.window}:${request.title}:${request.description}`,
      `log:${request.logFile}`,
    ]);
    answer.set(
      failing()
        ? {
            requestId: request.requestId,
            ok: false,
            error:
              "сервер ответил 429: слишком много отчётов, попробуйте через час",
          }
        : {
            requestId: request.requestId,
            ok: true,
            deduplicated: false,
            identifier: "ATL-42",
            url: "https://linear.app/mundus/issue/ATL-42",
          },
    );
  },
  result: () => answer(),
  open: (url) => actions.set([...actions(), `open:${url}`]),
  crashReports: () => crashReports(),
  setCrashReports: (on) => {
    crashReports.set(on);
    actions.set([...actions(), `auto:${on}`]);
  },
};

mount(() => {
  const colors = previewThemes[0].dark;
  return (
    <View class="h-full w-full" style={{ padding: 12 }}>
      <View
        role="button"
        accessibilityLabel="Режим: сбой"
        onPress={() => failing.set(!failing())}
        style={{ height: 24, width: 200 }}
      >
        <Text>Режим: сбой</Text>
      </View>
      <ReportIssueSection colors={colors} ports={ports} />
      {reportComposing() && (
        <ReportDialog colors={colors} ports={ports} kind={reportComposing()!} />
      )}
      <Text>Сбои: {crashReports() ? "вкл" : "выкл"}</Text>
      <Text>Actions: {actions().join("|")}</Text>
    </View>
  );
});
