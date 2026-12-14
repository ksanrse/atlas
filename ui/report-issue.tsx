import { Text, View, signal } from "nsh";
import { Input } from "nsh/base";
import { mixHex } from "./chrome";
import { Modal, ModalGhost, ModalPrimary } from "./modal";
import { interfaceSize } from "./reading-size";
import { SelectRow, SettingsRow, SettingsSection, Toggle } from "./settings";
import type { ThemeColors } from "./themes";

/// «Сообщить об ошибке»: one row of the settings page, the bug icon at the foot
/// of the bar, one dialog, and the answer the host brings back as a Linear
/// ticket. A bug and an idea are the same door: the person writes what happened,
/// the tracker files it, and nothing asks them to label it first. The dialog is
/// mounted where the app draws its other modals (App.tsx), not inside the
/// settings card, so the dimmed page covers the whole window.

export type ReportWindow = "1h" | "3h" | "24h";

/// What a report carries, exactly as the bridge's `report.submit` takes it.
/// `requestId` comes back with the answer, so the dialog ignores one meant for
/// an earlier attempt.
export interface ReportRequest {
  requestId: string;
  /// The one kind the screen files: a bug and an idea took the same door, and
  /// the door wears a bug.
  kind: "bug";
  title: string;
  description: string;
  window: ReportWindow;
  logFile: string | null;
}

/// The ingest's answer as the host relays it: the ticket it filed, or why there
/// is none.
export interface ReportResult {
  requestId: string | null;
  ok: boolean;
  deduplicated?: boolean;
  identifier?: string;
  url?: string;
  error?: string;
}

/// Everything the dialog does outside itself. The shipped app fills these from
/// the bridge; a test fills them with whatever it needs to see.
export interface ReportPorts {
  /// The file the app's log lines go to (`process.logFile`), `null` when the
  /// host keeps them nowhere: the report then goes without logs.
  logFile: () => string | null;
  submit: (request: ReportRequest) => void;
  /// The last answer of the host, `null` before the first report.
  result: () => ReportResult | null;
  open: (url: string) => void;
  /// «Автоматически отправлять отчёты о сбоях»: the host keeps the switch and
  /// reads it at the start, the screen only draws it and says what was pressed.
  crashReports: () => boolean;
  setCrashReports: (on: boolean) => void;
}

const windows: { value: ReportWindow; label: string }[] = [
  { value: "1h", label: "1 час" },
  { value: "3h", label: "3 часа" },
  { value: "24h", label: "24 часа" },
];

/// The ticket's title, since the person is asked one question and not two: the
/// first line of what they wrote stands in for it, cut where a ticket list
/// stops being readable.
export function issueTitle(text: string) {
  const line =
    text
      .split("\n")
      .map((part) => part.trim())
      .find((part) => part.length > 0) ?? "";
  return line.length > 80 ? `${line.slice(0, 79)}…` : line;
}

/// Whether the dialog is open: the row below and the bar's bug icon open it,
/// and App.tsx draws the dialog while it is open. It lives here, beside the two
/// ways in, the way the settings page keeps its own open drop-down.
const composing = signal(false);

/// A dialog's attempt gets an id of its own: an answer to a previous report
/// must not read as this one's.
let nextReport = 0;

export function reportComposing() {
  return composing();
}

export function openReport() {
  composing.set(true);
}

export function closeReport() {
  composing.set(false);
}

export function ReportIssueSection(props: {
  colors: ThemeColors;
  ports: ReportPorts;
}) {
  const colors = props.colors;
  return (
    <SettingsSection colors={colors}>
      <SettingsRow
        colors={colors}
        first
        title="Сообщить об ошибке"

        onPress={openReport}
      />
      <SettingsRow
        colors={colors}
        title="Автоматически отправлять отчёты о сбоях"
        description="Если Atlas закрылся с ошибкой при запуске: заголовок сбоя и журнал за последний час уходят сами. Пути и адреса вырезаны, как и в ручном отчёте."
      >
        <Toggle
          colors={colors}
          label="Автоматически отправлять отчёты о сбоях"
          on={props.ports.crashReports()}
          onPress={() =>
            props.ports.setCrashReports(!props.ports.crashReports())
          }
        />
      </SettingsRow>
    </SettingsSection>
  );
}

export function ReportDialog(props: {
  colors: ThemeColors;
  ports: ReportPorts;
}) {
  const colors = props.colors;
  const ports = props.ports;
  const description = signal("");
  const span = signal<ReportWindow>("1h");
  const sent = signal(false);
  const requestId = signal<string | null>(null);

  /// The answer to this dialog's own attempt, not one left over from before.
  const answer = () => {
    const value = ports.result();
    return value && value.requestId === requestId() ? value : null;
  };

  const send = () => {
    if (sent() || description().trim().length === 0) return;
    const id = `report-${nextReport++}`;
    requestId.set(id);
    sent.set(true);
    ports.submit({
      requestId: id,
      kind: "bug",
      title: issueTitle(description()),
      description: description().trim(),
      window: span(),
      logFile: ports.logFile(),
    });
  };

  const openTicket = () => {
    const url = answer()?.url;
    closeReport();
    if (url) ports.open(url);
  };

  return (
    <Modal
      title="Сообщить об ошибке"
      colors={colors}
      onDismiss={closeReport}
      width={460}
      // The footer's own «Закрыть» is the one way out of this dialog: a second
      // cross over the title only repeated it.
      closeIcon={false}
      footer={
        <View
          class="flex-1 flex-row items-center justify-between"
          style={{ gap: 12 }}
        >
          <ModalGhost
            label="Закрыть"
            colors={colors}
            className="items-center justify-center"
            onPress={closeReport}
          />
          {answer() ? (
            answer()!.ok ? (
              <ModalPrimary
                label="Открыть тикет"
                colors={colors}
                className="min-w-[112px]"
                onPress={openTicket}
              />
            ) : (
              <ModalPrimary
                label="Повторить"
                colors={colors}
                className="min-w-[112px]"
                onPress={() => {
                  sent.set(false);
                  send();
                }}
              />
            )
          ) : (
            <ModalPrimary
              label={sent() ? "Отправляем…" : "Отправить"}
              colors={colors}
              className="min-w-[112px]"
              onPress={send}
            />
          )}
        </View>
      }
    >
      {answer() ? (
        <View>
          <Text
            style={{
              color: colors.foreground,
              fontSize: interfaceSize(),
              lineHeight: interfaceSize() + 6,
            }}
          >
            {answer()!.ok
              ? answer()!.deduplicated
                ? `Этот отчёт уже отправляли: тикет ${answer()!.identifier}.`
                : `Готово: тикет ${answer()!.identifier}.`
              : answer()!.error}
          </Text>
          {answer()!.ok && answer()!.url ? (
            <Text
              style={{
                marginTop: 8,
                color: colors.muted,
                fontSize: interfaceSize() - 1,
              }}
            >
              {answer()!.url}
            </Text>
          ) : null}
        </View>
      ) : (
        <View>
          <Input
            multiline
            value={description()}
            onChange={(event) => description.set(event.value)}
            placeholder="Что случилось и что вы делали перед этим"
            accessibilityLabel="Описание"
            class="mb-3 min-h-[92px] rounded-[10px] px-3 py-2"
            style={{
              backgroundColor: mixHex(colors.card, colors.foreground, 0.1),
              color: colors.foreground,
              fontSize: interfaceSize(),
            }}
          />
          <SelectRow
            first
            flush
            id="report-span"
            title="Журнал за период"
            label="Выбрать период"
            colors={colors}
            options={windows}
            value={span()}
            onSelect={(value) => span.set(value as ReportWindow)}
          />
          {ports.logFile() ? null : (
            <Text
              style={{
                marginTop: 12,
                color: colors.muted,
                fontSize: interfaceSize() - 1,
              }}
            >
              Журнала на этой сборке нет: уйдёт только текст.
            </Text>
          )}
          {sent() ? (
            <Text
              style={{
                marginTop: 8,
                color: colors.muted,
                fontSize: interfaceSize() - 1,
              }}
            >
              Отправляем отчёт…
            </Text>
          ) : null}
        </View>
      )}
    </Modal>
  );
}
