import {
  Storage,
  colorScheme,
  setColorScheme,
  batch,
  effect,
  host,
  mount,
  Scroll,
  signal,
  Text,
  View,
  nativeComponent,
  keymap,
  untracked,
} from "nsh";
import { Input } from "nsh/base";
import type { Point } from "nsh";
import { Menu, Window, windows } from "nsh/desktop";
import {
  bindNativeMenu,
  pickNativeMenuItem,
  popupNativeMenu,
} from "./native-menu";
import { Button } from "./kit";
import navigation from "./navigation.json";
import {
  fallback,
  noteLabel,
  isRoute,
  isSnapshot,
  resolveAppearanceColors,
} from "./state";
import type { Appearance } from "./state";
import { recording, shortcuts } from "./app-shortcuts";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import type {
  JournalEntry,
  JournalVoice,
  NoteBody,
  NoteRow,
  NoteShown,
  Route,
  Snapshot,
} from "./state";
import {
  JournalPage,
  confirmJournalCreate,
  failJournalCreate,
  focusJournalEntry,
  markJournalArriving,
} from "./JournalPage";
import {
  confirmJournalUpdate,
  journalEditConflict,
  refuseJournalUpdate,
} from "./journal-edit";
import {
  changeNotes,
  addNote,
  bindNoteCommands,
  notesLoading,
  noteMenu,
  noteName,
  closeOpenNote,
  confirmNoteExport,
  confirmNoteSave,
  createOpenNote,
  flushNotes,
  hasOpenNote,
  linkSelection,
  notes,
  NotesPage,
  noteUnsaved,
  openNoteById,
  openNoteId,
  openNoteTitle,
  refuseNoteWrite,
  requestNoteTitleFocus,
  setNotes,
  takeFirstNotes,
  takeUnreadNotes,
} from "./notes";
import type { NotesChange } from "./note-row";
import { receiveNoteBody } from "./note-body";
import {
  bindPictureFiles,
  pictureArrived,
  pictureRead,
  pictureStored,
} from "./note-picture-files";
import type { PictureBytes, PictureStored } from "./note-picture-files";
import { retryNotePictures } from "./note-data-pictures";
import type { BodyAnswer } from "./note-body";
import { receiveFound } from "./note-search";
import type { SearchFound } from "./note-search";
import { EngineBanner } from "./engine-banner";
import { SettingsHub } from "./settings-hub";
import { AtlasAppearanceSettings } from "./AtlasAppearanceSettings";
import { ShortcutSettings } from "./shortcut-settings";
import { UpdatesSection } from "./update-settings";
import { nshUpdatePorts } from "./update-nsh";
import { UpdateNotice } from "./update-notice";
import { startUpdateChecks, updateNoticeVisible } from "./update-state";
import { GamesLibrary, livePrograms, openGameDetails } from "./games";
import { SettingsPage as SettingsPageScroll } from "./settings";
import { DevelopersPage } from "./developer-page";
import {
  ReportDialog,
  ReportIssueSection,
  openReport,
  reportComposing,
} from "./report-issue";
import type { ReportResult } from "./report-issue";
import { atlasCrashCheck, atlasReportPorts } from "./report-nsh";
import {
  runBenchmark,
  benchmarkHardware,
  benchmarkFrames,
  benchmarkReady,
  benchmarkRunning,
} from "./benchmark-run";
import type { BenchmarkEvent } from "./benchmark-run";
import type { BenchProgress } from "./benchmark-plan";
import {
  BenchmarkPanel,
  applyDock,
  applyStatus,
  benchError,
  benchPanel,
  closeBenchPanel,
} from "./benchmark-dock";
import { loadRecent } from "./recent";
import { bindJournalMentions } from "./journal-mentions";
import { voiceFailureLine } from "./journal-model";
import type { ProgramUsage } from "./games";
import {
  TrainingsActivityView,
  TrainingsChartsView,
  TrainingsPageHeader,
  TRAININGS_PAGE_WIDTH,
  trainingsView,
  TRAININGS_SUBPAGES,
} from "./trainings";
import type { TrainingsView } from "./trainings";
import type { Workout } from "./trainings-model";
import { NavigationRail, RAIL_WIDTH } from "./navigation-rail";
import type { RailItem } from "./navigation-rail";
import {
  CARD_GAP,
  CARD_RADIUS,
  TITLEBAR_HEIGHT,
  TitlebarOverlay,
  TitlebarTabs,
  animateSidebar,
  animateTabs,
  pageNavBand,
  pageTopInset,
  sidebarInset,
  sidebarRestingWidth,
  shellFill,
  SidebarEdge,
  SidebarFootButton,
  SidebarRow,
  colorAlpha,
  tabTileGradient,
} from "./chrome";
import type { TabView, WindowMenuItem } from "./chrome";
import { loadPreview, persistPreview } from "./preview";
import { gameLibrary } from "./game-library";
import { Modal, ModalGhost } from "./modal";
import { applyShellTheme } from "./shell-theme";
import { showSite } from "./note-site";
import type { SitePreview } from "./note-site";
import { openGraphRecord } from "./graph-open";
import { GraphPage } from "./graph-page";
import { PageNav } from "./page-nav";
import { bindSwipe, swipeWheel } from "./page-swipe";
import { overlayOpen } from "./overlay";
import { QuickSearch, type PaletteMode } from "./quick-search";
import { interfaceSize } from "./reading-size";
import { tabsShown, currentLayout, layoutGlide } from "./interface-layout";

/// Horizontal offset the rail adds to the sidebar and page. Zero when the
/// spaces layout is active (no icon rail, spaces live inside the sidebar).
const railOffset = () => (currentLayout() === "rail" ? RAIL_WIDTH : 0);

const initialValue: unknown =
  Reflect.get(globalThis, "__MUNDUS_ATLAS_INITIAL__") ?? host.params.atlas;
const hosted = isSnapshot(initialValue);
const initial = hosted ? initialValue : fallback;
const snapshot = signal(initial);
const appearanceKey = "mundus.atlas.appearance.v1";
const appearanceDefaults = fallback.appearance!;
const inheritedAppearance =
  initial.appearance?.settings ?? appearanceDefaults.settings;
const localAppearance = signal<Appearance>({
  ...appearanceDefaults,
  settings: {
    ...appearanceDefaults.settings,
    mode: inheritedAppearance.mode,
    accent_source:
      inheritedAppearance.accent_source === "custom" ? "custom" : "theme",
    accent_color: inheritedAppearance.accent_color,
    font_size: inheritedAppearance.font_size,
  },
});
let localAppearanceEdited = false;
let importAppearancePending = false;
let importAppearanceTimer: ReturnType<typeof setTimeout> | undefined;
function finishAppearanceImport(legacy?: Appearance) {
  if (!importAppearancePending) return;
  importAppearancePending = false;
  if (importAppearanceTimer !== undefined) clearTimeout(importAppearanceTimer);
  if (localAppearanceEdited) return;
  const current = localAppearance();
  const old = legacy?.settings;
  if (old) {
    localAppearance.set({
      ...current,
      settings: {
        ...current.settings,
        mode: old.mode,
        accent_source: old.accent_source === "custom" ? "custom" : "theme",
        accent_color: old.accent_color,
        font_size: old.font_size,
      },
    });
  }
  void Storage.setItem(
    appearanceKey,
    JSON.stringify(localAppearance().settings),
  );
}
function requestAppearanceImport() {
  if (
    !importAppearancePending ||
    !commandRef ||
    importAppearanceTimer !== undefined
  )
    return;
  importAppearanceTimer = setTimeout(() => finishAppearanceImport(), 2_000);
  askEngine("appearance.import");
}
void Storage.getItem(appearanceKey).then((value) => {
  if (localAppearanceEdited) return;
  if (value) {
    try {
      const settings = JSON.parse(value) as Appearance["settings"];
      if (["light", "dark", "system"].includes(settings.mode)) {
        localAppearance.set({
          ...appearanceDefaults,
          settings: { ...localAppearance().settings, ...settings },
        });
        return;
      }
    } catch {
      /* Use the starting palette for invalid preferences. */
    }
  }
  importAppearancePending = true;
  if (hosted) requestAppearanceImport();
  else finishAppearanceImport();
});
function localColors(appearance: Appearance, themes: Snapshot["themes"]) {
  const settings = appearance.settings;
  return resolveAppearanceColors(
    {
      ...appearance,
      settings: {
        ...settings,
        mode: settings.mode === "system" ? colorScheme() : settings.mode,
      },
    },
    themes,
    fallback.colors,
  );
}
effect(() => {
  const mode = localAppearance().settings.mode;
  setColorScheme(mode === "light" || mode === "dark" ? mode : "system");
});
effect(() => {
  const appearance = localAppearance();
  interfaceSize.set(appearance.settings.font_size);
  const themes = untracked(() => snapshot().themes);
  const colors = localColors(appearance, themes);
  untracked(() =>
    snapshot.set({
      ...snapshot(),
      appearance,
      appearanceEditable: true,
      colors,
    }),
  );
});
const benchmarkNotes = signal<NoteRow[] | null>(null);
let guestKick: (() => void) | undefined;
let guestArmed = false;
effect(() => {
  if (initial.benchRole !== "guest") return;
  const timer = setInterval(() => {
    if (!commandRef || !guestKick || guestArmed) return;
    guestArmed = true;
    const run = guestKick;
    clearInterval(timer);
    run();
  }, 50);
  return () => clearInterval(timer);
});
const route = signal<Route>(initial.route);

/// The space a route belongs to, or null for utility pages that are not
/// spaces of their own (settings, developers). The journal lives inside
/// the Notes space.
function spaceForRoute(r: string): string | null {
  const section = r === "journal" || r === "graph" ? "notes" : r;
  return section === "notes" ||
    section === "tasks" ||
    section === "trainings" ||
    section === "games"
    ? section
    : null;
}

/// Which top-level section the navigation rail has active. The rail picks
/// the type; the sidebar beside it lists the pages within that type.
/// Only the four spaces drive it: utility pages (settings, developers)
/// leave the current space untouched, so opening them does not reshuffle
/// the sidebar into the full page list.
const railSection = signal<string>(spaceForRoute(initial.route) ?? "notes");

/// Rail items: top-level sections as icons. Footer items sit at the bottom.
const railItems: RailItem[] = [
  { id: "notes", icon: "note", label: "Заметки" },
  { id: "tasks", icon: "check", label: "Задачи" },
  { id: "trainings", icon: "dumbbell", label: "Тренировки" },
  { id: "games", icon: "gamepad", label: "Игры" },
];
const journalItem: RailItem = {
  id: "journal",
  icon: "journal",
  label: "Дневник",
};
/// The rail's foot: the page only a dev build has on top, the door to the
/// tracker in the middle, and settings always at the very bottom. `report` is
/// not a route: it opens the dialog over whatever page is shown.
const railFooterItems: RailItem[] = [
  { id: "developers", icon: "code", label: "Для разработчиков" },
  { id: "report", icon: "bug", label: "Сообщить об ошибке" },
  { id: "settings", icon: "settings", label: "Настройки" },
];

/// Chunk space tiles into rows for the Circles switcher: at most two per
/// row while there are four or fewer spaces, at most three beyond that,
/// spread as evenly as possible (2 -> [2], 3 -> [2,1], 4 -> [2,2],
/// 5 -> [3,2], 6 -> [3,3], 7 -> [3,2,2]). Each row is rendered as its own
/// flex-row whose tiles share the width, so a row with fewer tiles gives
/// each tile a proportionally larger share — the pair in a 3:2 layout is
/// one and a half times as wide as the triple above it.
function chunkSpaceRows<T>(items: T[]): T[][] {
  const n = items.length;
  if (n === 0) return [];
  const maxPerRow = n <= 4 ? 2 : 3;
  const rowCount = Math.ceil(n / maxPerRow);
  const base = Math.floor(n / rowCount);
  const extra = n % rowCount;
  const rows: T[][] = [];
  let at = 0;
  for (let r = 0; r < rowCount; r++) {
    const size = base + (r < extra ? 1 : 0);
    rows.push(items.slice(at, at + size));
    at += size;
  }
  return rows;
}

/// The ten most recently touched notes for the Notes space sidebar: quiet
/// rows without icons, newest first. Read during render so the list follows
/// the notes signal.
const recentNotes = () =>
  [...notes()]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 10);

/// Keep the rail in sync with the route: navigating to a space activates
/// it. Utility pages don't change the rail — only the top-level route does.
effect(() => {
  const section = spaceForRoute(route());
  if (section !== null && railSection() !== section) railSection.set(section);
});

/// A page this build does not offer must not stay open either: `ATLAS_ROUTE`
/// can name a dev screen, and a snapshot that says `devPages: false` hides it
/// from the sidebar. The journal is what such a build does offer.
const offersRoute = (target: string) => {
  // The graph is a page of the notes, not an entry of the navigation.
  if (target === "graph") return true;
  const page = navigation.find((item) => item.id === target);
  return page !== undefined && (snapshot().devPages !== false || !page.devOnly);
};
if (!offersRoute(route())) route.set("journal");
/// The note a demo run was asked to open, done once, after the first list.
let startNoteOpened = false;
/// The host's first snapshot carries the route the window opens on; after it
/// the page is the UI's, and an echoed route would only undo a click.
let routeReady = false;
const addTaskOpen = signal(false);
/// The palette over the window, and which of its two lists it shows.
const searchOpen = signal<PaletteMode | null>(null);
effect(() => {
  if (searchOpen())
    return keymap.bind("escape", () => searchOpen.set(null), {
      when: "always",
      overFocused: true,
    });
});
const newTaskTitle = signal("");
const sidebarVisible = signal(true);
// Voice notes: the recorder runs in the host, the UI only draws it.
const voiceRecording = signal(false);
const voiceLevel = signal(0);
const voiceElapsed = signal(0);
const voicePlaying = signal<string | null>(null);
// Why the last take never became a clip: the composer says it, so a tap that
// recorded nothing is not a pill that just closes.
const voiceError = signal<string | null>(null);
let voiceStartedAt = 0;
const pickedExes = signal<string[]>([]);
const pickSource = signal("manual");
/// Engine failures the journal and the notes bridges report. The tasks list
/// reads its own from the snapshot (`storage`), which the app shell owns.
const journalError = signal<string | null>(null);
const notesError = signal<string | null>(null);
/// The trainings screen's data and its Engine failure, from its own bridge.
const trainingsData = signal<Workout[]>([]);
const trainingsError = signal<string | null>(null);
/// The ingest's answer to the last report, as the host relays it: the dialog in
/// the settings page shows it and nothing else reads it.
const reportResult = signal<ReportResult | null>(null);

/// Every banner's retry: the same command reloads the tasks, the journal and
/// the notes, each from its own Engine client.
function retryEngine() {
  journalError.set(null);
  notesError.set(null);
  trainingsError.set(null);
  askEngine("reload");
  askEngine("trainings.load");
}
/// The sidebar's page list. A component body runs once, so the list a
/// setting hides lives in a signal the effect below keeps current.
/// The pages a person can open. A screen the list marks `devOnly` is one Atlas
/// is not ready to ship: it stays out of the sidebar unless the build asked for
/// it, and the Rust side is what knows (`ATLAS_DEV_PAGES=1`, or a debug build).
/// A snapshot that says nothing keeps them, which is the preview and the tests.
function visibleNavigation(footer: boolean) {
  const dev = snapshot().devPages !== false;
  return navigation.filter(
    (item) => item.footer === footer && (dev || !item.devOnly),
  );
}
loadRecent();
if (!hosted) {
  void loadPreview().then((saved) => {
    if (!saved) return;
    snapshot.set({
      ...snapshot(),
      journalEntries: saved.journalEntries,
      todos: saved.todos,
    });
  });
}

function persistPreviewSnapshot() {
  if (hosted) return;
  persistPreview({
    journalEntries: snapshot().journalEntries,
    todos: snapshot().todos,
  });
}
const Bridge = nativeComponent<
  { route: Route },
  {
    state: Snapshot;
    navigate: { route: Route };
    journal: JournalEntry[];
    journalCreated: { requestId: string | null; entry: JournalEntry };
    journalUpdated: { id: string; text: string; version: string };
    journalConflict: { id: string; version: string; message: string };
    notes: NoteRow[];
    notesFirst: NoteRow[];
    notesUnread: NoteRow[];
    notesChanged: NotesChange;
    notesCreated: NoteBody;
    noteSaved: {
      id: string;
      version: string;
      shown: NoteShown | null;
    };
    noteRefused: Parameters<typeof refuseNoteWrite>[0];
    noteBody: BodyAnswer;
    notesFound: SearchFound;
    leaveRequested: Record<string, never>;
    noteExported: { error?: string | null };
    linkPreview: SitePreview;
    pictureStored: PictureStored;
    pictureRead: PictureBytes;
    pictureArrived: { sha256: string };
    menuPicked: { index: number };
    storage: { scope: string; message: string | null };
    voiceLevel: { level: number };
    voiceRecorded: JournalVoice & Record<string, unknown>;
    voicePlayed: Record<string, never>;
    voiceFailed: { reason: string };
    usage: ProgramUsage[];
    picked: string[];
    games: unknown;
    discovered: unknown;
    imported: unknown;
    launched: unknown;
    metadata: unknown;
    benchmark: BenchmarkEvent;
    benchmarkFrames: BenchmarkEvent;
    benchmarkReady: BenchmarkEvent;
    benchmarkDock: { ok?: boolean; error?: string };
    benchmarkStatus: import("./benchmark-plan").BenchStatus;
    appearanceImported: Appearance | null;
    report: ReportResult;
    trainings: Workout[];
  }
>("atlas.bridge", {
  props: ["route"],
  events: [
    "state",
    "navigate",
    "journal",
    "journalCreated",
    "journalConflict",
    "journalUpdated",
    "notes",
    "notesFirst",
    "notesUnread",
    "notesChanged",
    "notesCreated",
    "noteSaved",
    "noteRefused",
    "noteBody",
    "notesFound",
    "leaveRequested",
    "noteExported",
    "linkPreview",
    "pictureStored",
    "pictureRead",
    "pictureArrived",
    "menuPicked",
    "storage",
    "voiceLevel",
    "voiceRecorded",
    "voicePlayed",
    "voiceFailed",
    "usage",
    "picked",
    "games",
    "discovered",
    "imported",
    "launched",
    "metadata",
    "benchmark",
    "benchmarkFrames",
    "benchmarkReady",
    "benchmarkDock",
    "benchmarkStatus",
    "appearanceImported",
    "report",
    "trainings",
  ],
});

function iconForNavigation(id: string): GlyphName {
  switch (id) {
    case "journal":
      return "journal";
    case "notes":
      return "note";
    case "tasks":
      return "check";
    case "games":
      return "gamepad";
    case "trainings":
      return "dumbbell";
    // The developer pages are not the settings: an icon of their own, or the
    // foot of the bar would show the same gear twice.
    case "developers":
      return "code";
    default:
      return "settings";
  }
}

function TaskRows() {
  return (
    <Each of={snapshot().todos}>
      {(todo) => (
        <View
          class="flex-row items-center border-b px-3"
          style={{
            height:
              (40 * (snapshot().appearance?.settings.font_size ?? 15)) / 15,
            borderColor: snapshot().colors.border,
          }}
        >
          <View
            onPress={() => completeTodo(todo().id)}
            role="checkbox"
            accessibilityLabel={todo().title}
            accessibilityState={{ checked: todo().is_completed }}
            class="mr-3 h-[14px] w-[14px] items-center justify-center rounded-full border"
            style={{
              borderColor: todo().is_completed
                ? snapshot().colors.accent
                : snapshot().colors.muted,
              backgroundColor: todo().is_completed
                ? snapshot().colors.accent
                : "transparent",
            }}
          >
            {todo().is_completed && (
              <Glyph
                name="check"
                size={10}
                color={snapshot().colors.background}
              />
            )}
          </View>
          <Text
            class={todo().is_completed ? "line-through" : ""}
            style={{
              fontSize: snapshot().appearance?.settings.font_size ?? 15,
              color: todo().is_completed
                ? snapshot().colors.muted
                : snapshot().colors.foreground,
            }}
          >
            {todo().title}
          </Text>
        </View>
      )}
    </Each>
  );
}

let commandRef: ((name: string, args?: unknown) => void) | undefined;
effect(() => {
  const settings = localAppearance().settings;
  askEngine("appearance.set", settings);
});

function setAppearance(patch: Record<string, unknown>) {
  localAppearanceEdited = true;
  const appearance = localAppearance();
  const settings = { ...appearance.settings, ...patch };
  localAppearance.set({ ...appearance, settings });
  void Storage.setItem(appearanceKey, JSON.stringify(settings));
}

/// The Engine failure the app shell owns: `Atlas.storage_error` written by a
/// failed load, an unreachable Engine or a refused save.
function taskEngineError(): string | null {
  return snapshot().storage?.state === "error"
    ? (snapshot().storage?.message ?? null)
    : null;
}

function TaskPage() {
  return (
    <View class="min-h-0 flex-1 flex-col">
      <EngineBanner
        message={taskEngineError}
        onRetry={retryEngine}
        colors={snapshot().colors}
        retryLabel="Повторить загрузку задач"
      />
      <Scroll
        class="min-h-0 flex-1 px-7 pb-5"
        style={{
          paddingTop: snapshot().chrome === "tsx" ? 0 : TITLEBAR_HEIGHT,
        }}
      >
        <View class="mx-auto w-full max-w-[640px]">
          {snapshot().todos.length === 0 ? (
            // An unreadable list is not an empty one: the banner above says what
            // happened, and "no tasks yet" would read as a healthy account.
            taskEngineError() ? null : (
              <View class="items-center py-12">
                <Text
                  class="text-[15px]"
                  style={{ color: snapshot().colors.muted }}
                >
                  Задач пока нет
                </Text>
              </View>
            )
          ) : (
            <TaskRows />
          )}
        </View>
      </Scroll>
    </View>
  );
}

function toggleSidebar() {
  const open = !sidebarVisible();
  sidebarVisible.set(open);
  animateSidebar(open);
  askEngine("toggle-sidebar");
}

/// The seam dragged past the narrowest width: the bar hides the way the toggle
/// hides it, and the width it opens at next is the one before the pull.
function collapseSidebar() {
  if (sidebarVisible()) toggleSidebar();
}

/// A dialog holding the window: the seam between the bar and the page lies over
/// the page's own border, so under a dim it would take a drag meant for nothing.
function dialogOpen() {
  return (
    searchOpen() !== null ||
    addTaskOpen() ||
    gameLibrary.addOpen() ||
    pickedExes().length > 1 ||
    reportComposing()
  );
}

function askEngine(name: string, args?: unknown) {
  try {
    commandRef?.(name, args);
  } catch {
    /* Preview host has no atlas.bridge. */
  }
}

/// «Автоматически отправлять отчёты о сбоях»: the switch flips at once, and the
/// host keeps the value (`report.auto`) for the next start. Before the first
/// press the host's own answer is what the row draws, on when it says nothing.
const crashReports = signal<boolean | null>(null);

function crashReportsOn(): boolean {
  return crashReports() ?? snapshot().report?.crashReports !== false;
}

/// The report dialog's door to Rust: the log path the host keeps, the bridge
/// command, and the answer the bridge sends back as `report`.
const reportPorts = atlasReportPorts(
  askEngine,
  reportResult,
  crashReportsOn,
  (on) => {
    crashReports.set(on);
    askEngine("report.auto", { enabled: on });
  },
);

function createJournal(text: string, id: string) {
  // In the window the bridge answers `journalCreated`: no entry is added here,
  // so the list shows only what the Engine stored, and the composer keeps its
  // text until that answer arrives.
  if (hosted) {
    askEngine("journal.create", { text, requestId: id });
    return;
  }
  // The preview has no Engine and nothing to store: the draft is the store, and
  // the composer clears as it always did. The entry is the one that was just
  // typed, so it can play its arrival like a stored one.
  markJournalArriving(id);
  snapshot.set({
    ...snapshot(),
    journalEntries: [
      ...snapshot().journalEntries,
      { id, text, createdAt: new Date().toISOString() },
    ],
  });
  confirmJournalCreate(id, id);
  persistPreviewSnapshot();
}

function createVoiceJournal(voice: JournalVoice, id: string) {
  markJournalArriving(id);
  askEngine("journal.createVoice", { text: "", voice, requestId: id });
  snapshot.set({
    ...snapshot(),
    journalEntries: [
      ...snapshot().journalEntries,
      { id, text: "", createdAt: new Date().toISOString(), voice },
    ],
  });
  persistPreviewSnapshot();
}

function startRecording() {
  if (voiceRecording()) return;
  voicePlaying.set(null);
  voiceError.set(null);
  voiceLevel.set(0);
  voiceElapsed.set(0);
  voiceStartedAt = Date.now();
  voiceRecording.set(true);
  askEngine("voice.start");
  // Fifty frames a second: the live bars follow the dictation pill's wobble.
  const timer = setInterval(() => {
    if (!voiceRecording()) return;
    voiceElapsed.set(Date.now() - voiceStartedAt);
  }, 50);
  stopVoiceTicker = () => clearInterval(timer);
}

let stopVoiceTicker: (() => void) | null = null;

function stopRecording() {
  if (!voiceRecording()) return;
  // The host answers with `voiceRecorded`; the recorder keeps running until then.
  askEngine("voice.stop");
}

function playVoice(entry: JournalEntry) {
  if (!entry.voice) return;
  if (voicePlaying() === entry.id) {
    askEngine("voice.pause");
    voicePlaying.set(null);
    return;
  }
  voicePlaying.set(entry.id);
  askEngine("voice.play", { data: entry.voice.data });
}

function updateJournal(id: string, text: string, version?: string) {
  // In the window the bridge answers `journalUpdated`, and until then the
  // editor keeps the text: a failed write must not eat it.
  if (hosted) {
    askEngine("journal.update", { id, text, version });
    return;
  }
  snapshot.set({
    ...snapshot(),
    journalEntries: snapshot().journalEntries.map((entry) =>
      entry.id === id ? { ...entry, text } : entry,
    ),
  });
  confirmJournalUpdate(id, text);
  persistPreviewSnapshot();
}

function retryJournal(id: string) {
  askEngine("journal.retry", { id });
}

function deleteJournal(id: string, version?: string) {
  askEngine("journal.delete", { id, version });
  snapshot.set({
    ...snapshot(),
    journalEntries: snapshot().journalEntries.filter(
      (entry) => entry.id !== id,
    ),
  });
  persistPreviewSnapshot();
}

function createTodo(title: string) {
  const value = title.trim();
  if (!value) return;
  askEngine("create", { title: value });
  snapshot.set({
    ...snapshot(),
    todos: [
      ...snapshot().todos,
      { id: `local-${Date.now()}`, title: value, is_completed: false },
    ],
  });
  persistPreviewSnapshot();
}

function completeTodo(id: string) {
  askEngine("complete", { id });
  snapshot.set({
    ...snapshot(),
    todos: snapshot().todos.map((todo) =>
      todo.id === id ? { ...todo, is_completed: true } : todo,
    ),
  });
  persistPreviewSnapshot();
}

effect(() => {
  if (recording()) return;
  const active = shortcuts();
  const unbind = [
    // The sidebar's own key is the shifted one: plain mod+b is the note
    // editor's bold, and a binding the focused editor makes wins over the
    // app's, so the unshifted key would look dead while a note is open.
    keymap.bind(active.sidebar, () => toggleSidebar(), { repeat: true }),
    keymap.bind(
      active.create,
      () => {
        newTaskTitle.set("");
        addTaskOpen.set(true);
      },
      { when: "notEditing" },
    ),
    keymap.bind(active.reload, () => commandRef?.("reload"), {
      when: "notEditing",
    }),
    keymap.bind(
      active.search,
      () => {
        // Over selected words of a note the same key gives them a link.
        if (route() !== "notes" || !linkSelection()) searchOpen.set("search");
      },
      { overFocused: true },
    ),
    keymap.bind(active.commands, () => searchOpen.set("commands"), {
      overFocused: true,
    }),
    keymap.bind(
      active.note,
      () => {
        route.set("notes");
        createOpenNote();
      },
      // Once per press: a held key must not leave a stack of empty notes.
      { repeat: false },
    ),
  ];
  return () => unbind.forEach((remove) => remove());
});

function SettingsPage(props: { onBack?: () => void }) {
  return (
    <SettingsHub
      colors={() => snapshot().colors}
      onBack={props.onBack}
      appearance={() => (
        <AtlasAppearanceSettings
          appearance={() => snapshot().appearance}
          editable={() => snapshot().appearanceEditable}
          colors={() => snapshot().colors}
          themes={() => snapshot().themes}
          onPatch={setAppearance}
        />
      )}
      shortcuts={() => <ShortcutSettings colors={() => snapshot().colors} />}
      updates={() => (
        <UpdatesSection
          colors={snapshot().colors}
          ports={nshUpdatePorts(askEngine, {
            commit: () => snapshot().commit ?? null,
            commitTime: () => snapshot().commitTime ?? null,
          })}
        />
      )}
      feedback={() => (
        <ReportIssueSection colors={snapshot().colors} ports={reportPorts} />
      )}
    />
  );
}

function App() {
  // The palette is NSH's own theme too: what NSH draws for itself (a table's
  // grips and cell selection, a scroll bar, a menu) wears the app's accent
  // instead of the shared theme's violet, and follows it when it changes.
  effect(() => applyShellTheme(snapshot().nshTheme));
  // The host lets the app go at once when nothing waits to be stored.
  effect(() => askEngine("notes.unsaved", { unsaved: noteUnsaved() }));
  // NSH 0.7 asks the window for its title bar: an inline root (a host's
  // window) has none of its own, and then the bar keeps the height it draws.
  effect(() =>
    windows()[0]?.set({
      titleBar: { style: "hidden", height: TITLEBAR_HEIGHT },
    }),
  );
  // The sidebar lists the widgets that are on, in their order.
  const openNewTask = () => {
    newTaskTitle.set("");
    addTaskOpen.set(true);
  };
  // The page's own box, measured from the layout: the bar's row of tabs starts
  // at its left edge and fits into its width, so it never runs over the list
  // and never guesses. Zero until the first layout.
  const pageLeft = signal(0);
  const pageWidth = signal(0);
  const shell = snapshot().chrome === "tsx";
  // The start's check and the dialog it opens ask through one set of ports:
  // both speak to `nsh/updater` the way the settings section does.
  const updatePorts = nshUpdatePorts(askEngine);
  const dark = () =>
    (localAppearance().settings.mode === "system"
      ? colorScheme()
      : localAppearance().settings.mode) === "dark";

  /// What the bar holds: a tab a note opened from the list. Main pages open
  /// no tab of their own — their buttons are enough — so the bar starts empty
  /// and fills only with the content inside the pages. Tabs live for the
  /// session only — a start opens the page the host asked for.
  const pageLabel = (target: string) =>
    navigation.find((item) => item.id === target)?.label ?? target;
  const tabs = signal<TabView[]>([]);
  const activeTabKey = signal(`page:${route()}`);
  type Destination = { route: Route; noteId: string | null };
  const destination = (): Destination => ({
    route: route(),
    noteId: route() === "notes" ? openNoteId() : null,
  });
  const sameDestination = (left: Destination, right: Destination) =>
    left.route === right.route && left.noteId === right.noteId;
  const history = signal({ entries: [destination()], index: 0 });
  effect(() => {
    const next = destination();
    untracked(() => {
      if (benchmarkRunning()) return;
      const { entries, index } = history();
      if (sameDestination(entries[index], next)) return;
      const kept = [...entries.slice(0, index + 1), next].slice(-40);
      history.set({ entries: kept, index: kept.length - 1 });
    });
  });
  const historyTarget = (step: -1 | 1) => {
    const { entries, index } = history();
    for (let at = index + step; at >= 0 && at < entries.length; at += step) {
      const target = entries[at];
      if (
        sameDestination(entries[index], target) ||
        (target.noteId &&
          !notes().some((note) => String(note.id) === target.noteId))
      )
        continue;
      return at;
    }
    return -1;
  };
  const walkHistory = (step: -1 | 1) =>
    batch(() => {
      const index = historyTarget(step);
      if (index < 0) return;
      const { entries } = history();
      const target = entries[index];
      // Move the cursor before restoring the destination, so the observer
      // recognizes it as the current entry and preserves the forward stack.
      history.set({ entries, index });
      if (target.noteId) {
        route.set("notes");
        openNoteById(target.noteId);
      } else {
        changeRoute(target.route);
      }
    });
  bindSwipe((step) => {
    if (!searchOpen() && !overlayOpen()) walkHistory(step);
  });
  /// The tabs as the bar draws them: labels follow the notes as they are now.
  /// A note's name for its tab: the draft while it is being read, the
  /// library's own title otherwise, and the untitled name for a note that has
  /// no name — an empty string is still no name, not a name that reads blank.
  const noteTabLabel = (tab: TabView) => {
    if (tab.noteId === openNoteId()) return noteLabel(openNoteTitle());
    const note = notes().find((item) => String(item.id) === tab.noteId);
    return noteLabel(note?.title);
  };
  const tabViews = () =>
    tabs().map((tab) => ({
      ...tab,
      active: tab.key === activeTabKey(),
      label: tab.noteId ? noteTabLabel(tab) : pageLabel(tab.route),
    }));
  const activateTab = (key: string) =>
    batch(() => {
      const list = tabs();
      const to = list.findIndex((item) => item.key === key);
      if (to < 0) return;
      const tab = list[to];
      activeTabKey.set(key);
      if (tab.route !== route()) route.set(tab.route as Route);
      if (openNoteId() === (tab.noteId ?? null)) return;
      if (tab.noteId) openNoteById(tab.noteId);
      else closeOpenNote();
    });
  const closeTab = (key: string) => {
    const list = tabs();
    const at = list.findIndex((tab) => tab.key === key);
    if (at < 0) return;
    const rest = list.filter((tab) => tab.key !== key);
    animateTabs();
    // The neighbour takes over first, and the tab leaves the bar after it: a
    // bar without the tab while its note is still open brought the tab
    // straight back — a note that is open is a tab of its own.
    if (activeTabKey() === key) {
      if (rest.length > 0) {
        activateTab(rest[Math.min(at, rest.length - 1)].key);
      } else if (list[at].noteId) {
        // The last tab was a note's own: putting the tab away puts the note
        // away with it, and the library it came from shows with no tab
        // active — a main page never needed one.
        closeOpenNote();
      }
    }
    tabs.set(rest);
  };
  // The burger's menu at the bar's left end, drawn in the app like the
  // settings' dropdowns: the app's name, a new note, the page's trail, the
  // edit commands under «Правка», the view, and the window's controls.
  const windowMenuItems = (): WindowMenuItem[] => [
    { type: "header", label: "Atlas" },
    { type: "item", label: "Новая заметка", action: "new-note" },
    { type: "separator" },
    {
      type: "item",
      label: "Назад",
      action: "back",
      shortcut: "Alt+←",
      disabled: historyTarget(-1) < 0,
    },
    {
      type: "item",
      label: "Вперёд",
      action: "forward",
      shortcut: "Alt+→",
      disabled: historyTarget(1) < 0,
    },
    { type: "separator" },
    {
      type: "submenu",
      label: "Правка",
      items: [
        {
          type: "item",
          label: "Отменить",
          action: "role:undo",
          shortcut: "Ctrl+Z",
        },
        {
          type: "item",
          label: "Повторить",
          action: "role:redo",
          shortcut: "Ctrl+Y",
        },
        { type: "separator" },
        {
          type: "item",
          label: "Вырезать",
          action: "role:cut",
          shortcut: "Ctrl+X",
        },
        {
          type: "item",
          label: "Скопировать",
          action: "role:copy",
          shortcut: "Ctrl+C",
        },
        {
          type: "item",
          label: "Вставить",
          action: "role:paste",
          shortcut: "Ctrl+V",
        },
        {
          type: "item",
          label: "Выбрать всё",
          action: "role:selectAll",
          shortcut: "Ctrl+A",
        },
      ],
    },
    { type: "separator" },
    { type: "item", label: "Обновить", action: "reload", shortcut: "Ctrl+R" },
    {
      type: "item",
      label: "Во весь экран",
      action: "role:toggleFullScreen",
      shortcut: "F11",
    },
    {
      type: "item",
      label: "Боковая панель",
      action: "toggle-sidebar",
      checked: sidebarVisible(),
    },
    { type: "separator" },
    { type: "item", label: "Свернуть", action: "window.minimize" },
    { type: "item", label: "Развернуть", action: "window.zoom" },
    { type: "item", label: "Закрыть", action: "window.close" },
    { type: "separator" },
    { type: "item", label: "Завершить Atlas", action: "app.quit" },
  ];
  const runWindowMenuAction = (action: string) => {
    if (action === "new-note") return createOpenNote();
    if (action === "back") return walkHistory(-1);
    if (action === "forward") return walkHistory(1);
    if (action === "toggle-sidebar") return toggleSidebar();
    if (action.startsWith("role:"))
      return Menu.perform(
        action.slice(5) as Parameters<typeof Menu.perform>[0],
      );
    askEngine(action);
  };
  // A tab's own menu, on the secondary button: what the bar offers for this
  // page, where the pointer is. Renaming puts the caret in the note's name,
  // so it is done in place rather than in a dialog.
  const tabMenu = (key: string, at: Point) => {
    const tab = tabs().find((item) => item.key === key);
    if (!tab) return;
    const note = tab.noteId;
    popupNativeMenu(
      [
        ...(note
          ? [
              {
                label: "Переименовать",
                icon: "edit" as const,
                onSelect: () => {
                  activateTab(key);
                  requestNoteTitleFocus();
                },
              },
            ]
          : []),
        {
          label: "Закрыть",
          icon: "close" as const,
          onSelect: () => closeTab(key),
        },
        ...(tabs().length > 1
          ? [
              {
                label: "Закрыть остальные",
                onSelect: () => closeOtherTabs(key),
              },
            ]
          : []),
        ...(note ? [null, ...noteMenu(note, () => closeTab(key))] : []),
      ],
      at,
    );
  };
  // A note deleted from the sidebar takes its tab with it, if it has one.
  const recentNoteMenu = (id: string, at: Point) =>
    popupNativeMenu(
      noteMenu(id, () => {
        const tab = tabs().find((item) => item.noteId === id);
        if (tab) closeTab(tab.key);
      }),
      at,
    );
  const closeOtherTabs = (keep: string) => {
    const rest = tabs().filter((tab) => tab.key !== keep);
    if (rest.length === 0) return;
    animateTabs();
    tabs.set(tabs().filter((tab) => tab.key === keep));
    activateTab(keep);
  };
  /// The next tab (or the one before, with -1), around the ends: what
  /// Control+Tab does in every browser.
  const cycleTab = (step: number) => {
    const list = tabs();
    if (list.length < 2) return;
    const at = list.findIndex((tab) => tab.key === activeTabKey());
    const next =
      list[(((at + step) % list.length) + list.length) % list.length];
    if (next) activateTab(next.key);
  };
  effect(() => {
    if (recording()) return;
    const active = shortcuts();
    const cycle = keymap.bind(
      {
        [active.next]: () => cycleTab(1),
        [active.previous]: () => cycleTab(-1),
      },
      { overFocused: true },
    );
    // ⌘W puts the tab being read away, and takes the key over a note's caret
    // too: a field kept it, no binding of the app's ever saw it, and what
    // closed was the window. On a main page there is no tab to put away — the
    // page is a button's own — so the key closes the window there, as it did
    // when the bar always kept one tab.
    const close = keymap.bind(
      active.close,
      () => {
        const key = activeTabKey();
        if (tabs().some((tab) => tab.key === key)) closeTab(key);
        else askEngine("window.close");
      },
      { repeat: false, overFocused: true },
    );
    return () => {
      cycle();
      close();
    };
  });
  // A note opened anywhere — a card, the sidebar, a new one — becomes its own
  // tab, and putting it away leaves no tab active: the pages are the buttons'
  // own job now.
  effect(() => {
    const id = openNoteId();
    // Only a change to the open note can override the active tab.
    untracked(() => {
      if (!id) {
        if (activeTabKey().startsWith("note:"))
          activeTabKey.set(`page:${route()}`);
        return;
      }
      const key = `note:${id}`;
      if (activeTabKey() === key) return;
      const list = tabs();
      if (!list.some((tab) => tab.key === key)) {
        animateTabs();
        const at = list.findIndex((tab) => tab.key === activeTabKey());
        const tab: TabView = {
          key,
          route: "notes",
          noteId: id,
          label: noteLabel(openNoteTitle()),
          active: true,
        };
        tabs.set([...list.slice(0, at + 1), tab, ...list.slice(at + 1)]);
      }
      activeTabKey.set(key);
    });
  });
  /// Settings live in a window of their own: Window.open renders the page in
  /// a second OS window and focuses it when it is already open, so pressing
  /// the gear again never stacks windows. The window shares this app's
  /// signals, so the theme and every setting follow live in both. Returns
  /// false when the windows capability is not granted (a stale dev server):
  /// the caller then keeps the in-window page as the fallback.
  const openSettingsWindow = (): boolean => {
    try {
      const win = Window.open(
        () => (
          <View
            class="min-h-0 flex-1"
            style={{ backgroundColor: snapshot().colors.background }}
          >
            <SettingsPage />
          </View>
        ),
        {
          id: "settings",
          title: "Настройки",
          defaultSize: { width: 880, height: 640 },
          minSize: { width: 640, height: 480 },
          titleBar: { style: "hidden", height: TITLEBAR_HEIGHT },
          closeOnEscape: true,
          restoreBounds: true,
        },
      );
      setTimeout(() => {
        win.set({
          titleBar: {
            style: "hidden",
            height: TITLEBAR_HEIGHT,
            controlsOffset: { x: 18, y: 18 },
          },
        });
      }, 50);
      return true;
    } catch {
      return false;
    }
  };

  const changeRoute = (target: string) => {
    if (!isRoute(target)) return;
    // Settings are a window of their own now, not a page in this one.
    if (target === "settings" && openSettingsWindow()) return;
    // A main page is the buttons' own job now: the route changes and no tab
    // opens for it — the tabs that remain belong to the content inside the
    // pages, a note of its own. No tab stays active on a main page: the
    // active key names a page tab that no longer exists.
    batch(() => {
      if (hasOpenNote()) closeOpenNote();
      route.set(target as Route);
      activeTabKey.set(`page:${target}`);
    });
  };
  const openJournalEntry = (id: string) => {
    focusJournalEntry(id);
    changeRoute("journal");
  };
  bindJournalMentions({
    entries: () => snapshot().journalEntries,
    open: openJournalEntry,
  });
  /// What the strip along the top offers while the bar is gone: the same pages
  /// the bar lists, in the same order, with the search where it always is.
  const stripPages = () => [
    { id: "search", label: "Поиск" },
    ...[
      ...visibleNavigation(false).filter((item) => item.id === "journal"),
      ...visibleNavigation(false).filter((item) => item.id === "tasks"),
      ...visibleNavigation(false).filter((item) => item.id === "notes"),
      ...visibleNavigation(false).filter((item) => item.id === "games"),
      ...visibleNavigation(false).filter((item) => item.id === "trainings"),
    ],
  ];
  const stripIcon = (id: string): GlyphName =>
    id === "search" ? "search" : iconForNavigation(id);
  const openStripPage = (id: string) => {
    if (id === "search") searchOpen.set("search");
    else selectSidebarPage(id);
  };
  /// The doors the bar keeps along its bottom edge, in the bar's own order: a
  /// screen it lists unticked (the settings), the tracker's door, then the ones
  /// only a dev build has. Along the top they stand at the window's right end.
  const stripFoot = () => [
    ...visibleNavigation(true)
      .filter((item) => !item.devOnly)
      .map((item) => ({
        id: item.id,
        label: item.label,
        icon: iconForNavigation(item.id),
        selected: route() === item.id,
      })),
    {
      id: "report",
      label: "Сообщить об ошибке",
      icon: "bug" as GlyphName,
      selected: false,
    },
    ...visibleNavigation(true)
      .filter((item) => item.devOnly)
      .map((item) => ({
        id: item.id,
        label: item.label,
        icon: iconForNavigation(item.id),
        selected: route() === item.id,
      })),
  ];
  const openStripFoot = (id: string) => {
    if (id === "report") openReport();
    else selectSidebarPage(id);
  };
  const selectSidebarPage = (target: string) => {
    // "Заметки" is the library, not the note last read: a note left open on
    // the way out is put away, so the page always lands on all of them.
    // changeRoute puts any open note away and opens no tab for the page.
    changeRoute(target);
  };

  /// Rail selection: switch to a top-level section. For trainings, reset
  /// to the default sub-page (list). For other sections, navigate to the
  /// section's route directly.
  const selectRailSection = (id: string) => {
    if (id === "report") {
      openReport();
      return;
    }
    if (id === "trainings") {
      trainingsView.set("activity");
    }
    if (id === "developers" && !offersRoute("developers")) return;
    if (id === "tasks" && !offersRoute("tasks")) return;
    if (id === "games" && !offersRoute("games")) return;
    if (id === "trainings" && !offersRoute("trainings")) return;
    selectSidebarPage(id);
  };

  /// Sub-page selection within trainings: set the view signal. The route
  /// stays "trainings"; only the sub-view changes.
  const selectTrainingsView = (view: TrainingsView) => {
    trainingsView.set(view);
  };
  const openRecentEntry = (entry: {
    kind: string;
    id: string;
    title: string;
  }) => {
    if (entry.kind === "game") {
      if (!offersRoute("games")) return;
      const game = gameLibrary
        .cards()
        .find((item) => !item.hidden && item.id === entry.id);
      if (game) {
        changeRoute("games");
        openGameDetails(game);
      }
      return;
    }
    if (entry.kind !== "note") return;
    // The note's own tab is the one that becomes active — the effect that adds
    // it does that. Going through `changeRoute` would activate the list's page
    // tab and put the note away again, which left the new tab inert.
    batch(() => {
      openNoteById(entry.id);
      if (openNoteId() === entry.id) route.set("notes");
    });
  };
  const runLocalBenchmark = (onProgress?: (progress: BenchProgress) => void) =>
    runBenchmark({
      visit: (target) => {
        route.set(target);
      },
      frames: (runId) => askEngine("benchmark.frames", { runId }),
      beginFrames: () => askEngine("benchmark.begin"),
      version: snapshot().version,
      sample: (runId) => {
        if (!hosted || !commandRef) return false;
        askEngine("benchmark.sample", { runId });
        return true;
      },
      fixture: (size) => {
        const text = "Абзац для проверки списка заметок.";
        const date = new Date().toISOString();
        benchmarkNotes.set(
          size
            ? Array.from({ length: size }, (_, index) => ({
                id: `benchmark:${index}`,
                title: `Тестовая заметка ${index + 1}`,
                preview: text,
                createdAt: date,
                updatedAt: date,
              }))
            : null,
        );
      },
      onProgress,
    });
  if (!guestArmed && initial.benchRole === "guest") {
    guestKick = () =>
      void runLocalBenchmark((progress) =>
        askEngine("benchmark.progress", progress),
      );
  }
  const dismissBench = () => {
    askEngine("benchmark.cancel");
    closeBenchPanel();
    sidebarVisible.set(true);
    animateSidebar(true);
  };
  const sidebarSurface = () =>
    currentLayout() === "rail" ? "background" : "sidebar";
  const spaceRows = () =>
    chunkSpaceRows(railItems.filter((item) => offersRoute(item.id)));
  const spaceStripHeight = () => {
    const rows = spaceRows().length;
    if (rows === 0) return 0;
    return rows * 36 + (rows - 1) * 8 + 12 + 1;
  };
  const sidebarBody = () => (
    <View class="h-full flex-col">
      {/* Arc-style spaces: horizontal section switcher at the top
          of the sidebar. Kept mounted inside a clipped height container so
          switching layouts glides smoothly without re-mounting gradient tiles
          or re-rasterising icons on every frame. */}
      <View
        class="overflow-hidden"
        accessibilityElementsHidden={currentLayout() !== "spaces"}
        style={{
          height: currentLayout() === "spaces" ? spaceStripHeight() : 0,
          marginBottom: currentLayout() === "spaces" ? 4 : 0,
          borderBottomWidth: currentLayout() === "spaces" ? 1 : 0,
          borderBottomColor: colorAlpha(snapshot().colors.border, 0.4),
          pointerEvents: currentLayout() === "spaces" ? "auto" : "none",
        }}
      >
        <View
          class="flex-col"
          style={{
            gap: 8,
            paddingBottom: 12,
          }}
        >
          {spaceRows().map((row) => (
            <View class="flex-row" style={{ gap: 8 }}>
              {row.map((item) => {
                const active = () => railSection() === item.id;
                const face = () =>
                  tabTileGradient(item.id, snapshot().colors, dark());
                const ink = () =>
                  dark() ? "#ffffff" : colorAlpha("#ffffff", 0.95);
                return (
                  <View
                    onPress={() => selectRailSection(item.id)}
                    role="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: active() }}
                    desktop={{ windowDrag: false }}
                    class="items-center justify-center"
                    hoverStyle={{
                      opacity: 0.85,
                    }}
                    style={{
                      flex: 1,
                      height: 36,
                      borderRadius: 8,
                      backgroundImage: `linear-gradient(180deg, ${face().top} 0%, ${face().bottom} 100%)`,
                      borderWidth: 2,
                      borderColor: active()
                        ? snapshot().colors.accent
                        : "transparent",
                      cursor: "pointer",
                      opacity: active() ? 1 : 0.55,
                    }}
                  >
                    <Glyph name={item.icon} size={18} color={ink()} />
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>
      {/* Contextual sidebar content: each space shows its own
          set of buttons. Trainings has sub-pages; other spaces
          show their relevant page rows. */}
      {railSection() === "trainings" ? (
        <View style={{ gap: 1 }}>
          {TRAININGS_SUBPAGES.map((sub) => (
            <SidebarRow
              compact
              surface={sidebarSurface()}
              label={sub.label}
              icon={sub.icon as GlyphName}
              selected={trainingsView() === sub.id}
              colors={snapshot().colors}
              dark={dark()}
              onPress={() => selectTrainingsView(sub.id)}
            />
          ))}
        </View>
      ) : railSection() === "notes" ? (
        <View style={{ gap: 1 }}>
          <SidebarRow
            compact
            surface={sidebarSurface()}
            label="Дневник"
            icon="journal"
            selected={route() === "journal"}
            colors={snapshot().colors}
            dark={dark()}
            onPress={() => selectSidebarPage("journal")}
          />
          <SidebarRow
            compact
            surface={sidebarSurface()}
            label="Все заметки"
            icon="note"
            selected={route() === "notes" && !openNoteId()}
            colors={snapshot().colors}
            dark={dark()}
            onPress={() => selectSidebarPage("notes")}
          />
          {recentNotes().length > 0 && (
            <View testID="recent-notes" style={{ gap: 1, marginTop: 10 }}>
              <Text
                class="mb-1 text-[12px] font-medium"
                style={{
                  color: snapshot().colors.muted,
                  paddingLeft: 10,
                }}
              >
                Недавние
              </Text>
              {recentNotes().map((note) => {
                const id = String(note.id);
                return (
                  <SidebarRow
                    compact
                    surface={sidebarSurface()}
                    label={noteLabel(note.title)}
                    icon="note"
                    selected={route() === "notes" && openNoteId() === id}
                    colors={snapshot().colors}
                    dark={dark()}
                    onPress={() =>
                      openRecentEntry({
                        kind: "note",
                        id,
                        title: note.title,
                      })
                    }
                    onMenu={(at) => recentNoteMenu(id, at)}
                  />
                );
              })}
            </View>
          )}
        </View>
      ) : railSection() === "tasks" ? (
        <View style={{ gap: 1 }}>
          <SidebarRow
            compact
            surface={sidebarSurface()}
            label="Все задачи"
            icon="check"
            selected={route() === "tasks"}
            colors={snapshot().colors}
            dark={dark()}
            onPress={() => selectSidebarPage("tasks")}
          />
        </View>
      ) : (
        // The final else: railSection is provably one of the four
        // spaces (see spaceForRoute), so this is the games context.
        <View style={{ gap: 1 }}>
          <SidebarRow
            compact
            surface={sidebarSurface()}
            label="Все игры"
            icon="gamepad"
            selected={route() === "games"}
            colors={snapshot().colors}
            dark={dark()}
            onPress={() => selectSidebarPage("games")}
          />
        </View>
      )}
      {/* The foot of the bar: icons in a row along its bottom edge,
        held to its left edge, the door to the tracker last. A page
        only a dev build has follows them, still on the left: it is
        here for the time of the build, and the right edge of the row
        is where the button for a new version goes when there is
        one. The rail keeps these doors in its own bottom corner, so
        there the bar has no foot at all: a row clipped to nothing
        would still take the keyboard's focus. */}
      {currentLayout() !== "rail" && sidebarFoot()}
    </View>
  );
  const sidebarFoot = () => (
    <View
      class="mt-auto flex-row items-center"
      style={{
        gap: 4,
        paddingLeft: 10,
        paddingBottom: 2,
        pointerEvents: "box-none",
      }}
    >
      {visibleNavigation(true)
        .filter((item) => !item.devOnly)
        .map((item) => (
          <SidebarFootButton
            surface={sidebarSurface()}
            label={item.label}
            icon={iconForNavigation(item.id)}
            selected={route() === item.id}
            dark={dark()}
            colors={snapshot().colors}
            onPress={() => selectSidebarPage(item.id)}
          />
        ))}
      <SidebarFootButton
        surface={sidebarSurface()}
        label="Сообщить об ошибке"
        icon="bug"
        dark={dark()}
        colors={snapshot().colors}
        onPress={openReport}
      />
      {visibleNavigation(true)
        .filter((item) => item.devOnly)
        .map((item) => (
          <SidebarFootButton
            surface={sidebarSurface()}
            label={item.label}
            icon={iconForNavigation(item.id)}
            selected={route() === item.id}
            dark={dark()}
            colors={snapshot().colors}
            onPress={() => selectSidebarPage(item.id)}
          />
        ))}
    </View>
  );
  return (
    <View
      class="relative h-full w-full"
      // The mouse's own back and forward buttons walk the window history, as the
      // bar's arrows do: a desktop's back button is a gesture people already
      // have, and reaching for the title bar for it is what they do not do.
      // Only those two buttons are taken; a click goes where it always went.
      onMouseUp={(event) => {
        if (event.button === "back") walkHistory(-1);
        if (event.button === "forward") walkHistory(1);
      }}
      // Two fingers across the touchpad do the same. Over the graph
      // they zoom it.
      onWheel={route() === "graph" ? undefined : swipeWheel}
      panActivation={{ activeOffsetX: 10 }}
      // The window's own ground: the sidebar's tone, so the page reads as a sheet
      // lying on it rather than as the window's edge.
      style={{
        backgroundColor: shell
          ? shellFill(snapshot().colors)
          : snapshot().colors.background,
      }}
    >
      <Bridge
        testID="atlas-bridge"
        class="absolute left-0 top-0 h-px w-px"
        ref={(node) => {
          commandRef = (name, args) => node.command(name, args);
          requestAppearanceImport();
          askEngine("appearance.set", localAppearance().settings);
          // A crash the run before left behind: the host reads its own marker
          // and the log path the screen hands it, and answers by itself.
          atlasCrashCheck(askEngine);
          // Обновления: проверка при открытии окна и далее каждые несколько
          // часов; найденная версия показывается капсулой в углу, а не
          // диалогом, и ничего не ставится без действия человека.
          startUpdateChecks(updatePorts);
          gameLibrary.bindCommand((name, args) => node.command(name, args));
          askEngine("trainings.load");
          bindPictureFiles({
            store: (request, name, mime, data) =>
              node.command("pictures.store", { request, name, mime, data }),
            read: (sha256) => node.command("pictures.read", { sha256 }),
          });
          bindNoteCommands({
            create: (title, doc) =>
              node.command("notes.create", { title, doc }),
            save: (id, title, doc, version) =>
              node.command("notes.save", { id, title, doc, version }),
            remove: (id, version) =>
              node.command("notes.delete", { id, version }),
            reload: () => node.command("notes.reload"),
            read: (id, request) => node.command("notes.read", { id, request }),
            search: (ask) => node.command("notes.search", ask),
            exportPdf: (title, doc) =>
              node.command("notes.export-pdf", { title, doc }),
            exportMarkdown: (title, text) =>
              node.command("notes.export-markdown", { title, text }),
            linkPreview: (url) => node.command("link.preview", { url }),
          });
        }}
        route={route()}
        onState={(next) => {
          // The page is the UI's own state: the host echoes it back a frame
          // late, and taking the echo would unmount the page it names.
          if (!routeReady) {
            routeReady = true;
            // A host that answered is there to draw the menu; a headless run
            // has the bridge and nobody behind it.
            bindNativeMenu((items, at) =>
              askEngine("menu.show", { items, ...at }),
            );
            batch(() => {
              route.set(next.route);
              history.set({ entries: [destination()], index: 0 });
            });
          }
          const appearance = localAppearance();
          snapshot.set({
            ...next,
            appearance,
            appearanceEditable: true,
            journalEntries: snapshot().journalEntries,
            sidebarVisible: sidebarVisible(),
            colors: localColors(appearance, next.themes),
          });
        }}
        onJournal={(entries) =>
          snapshot.set({ ...snapshot(), journalEntries: entries })
        }
        onJournalCreated={(event) => {
          // The entry the Engine stored, and the confirmation the composer
          // waits for before it lets the text go.
          confirmJournalCreate(event.requestId, event.entry.id);
          // It lands the way a typed one does: without this only the preview
          // and the voice path marked an entry, so a stored one arrived with
          // no entrance at all.
          markJournalArriving(event.entry.id);
          const entries = snapshot().journalEntries.filter(
            (entry) => entry.id !== event.entry.id,
          );
          snapshot.set({
            ...snapshot(),
            journalEntries: [...entries, event.entry],
          });
        }}
        onJournalUpdated={(event) =>
          confirmJournalUpdate(event.id, event.text, event.version)
        }
        onJournalConflict={(event) =>
          refuseJournalUpdate(event.id, event.version, event.message)
        }
        onStorage={(event) => {
          if (event.scope === "journal") {
            journalError.set(event.message);
            if (event.message) failJournalCreate();
          } else if (event.scope === "notes") {
            notesError.set(event.message);
            if (event.message === null) retryNotePictures();
          } else if (event.scope === "trainings") {
            trainingsError.set(event.message);
          }
        }}
        onNoteSaved={(event) =>
          confirmNoteSave(event.id, event.version, event.shown)
        }
        onNoteRefused={refuseNoteWrite}
        onNoteBody={receiveNoteBody}
        onPictureStored={pictureStored}
        onPictureRead={pictureRead}
        onPictureArrived={(event) => pictureArrived(event.sha256)}
        onNotesFound={receiveFound}
        onLeaveRequested={flushNotes}
        onNoteExported={(event) => confirmNoteExport(event)}
        onLinkPreview={showSite}
        onMenuPicked={pickNativeMenuItem}
        onNotes={(next) => {
          setNotes(next);
          // A demo run names the note it opens on: the screen cannot take a
          // click from a script, and a screenshot needs one page.
          const first = (snapshot() as { openNote?: string | null }).openNote;
          if (first && !startNoteOpened) {
            startNoteOpened = true;
            batch(() => {
              openNoteById(first);
              history.set({ entries: [destination()], index: 0 });
            });
          }
        }}
        onNotesFirst={takeFirstNotes}
        onNotesUnread={takeUnreadNotes}
        onNotesChanged={changeNotes}
        onNotesCreated={(note) => addNote(note as NoteBody)}
        // The games bridge answers `games.load`, the scan, an import and a
        // launch on its own thread; without these the page waits on a card
        // that never comes.
        onGames={(value) => gameLibrary.receiveLibrary(value)}
        onDiscovered={(value) => gameLibrary.receiveDiscovery(value)}
        onImported={(value) => gameLibrary.receiveImport(value)}
        onLaunched={(value) => gameLibrary.receiveLaunch(value)}
        onMetadata={(value) => gameLibrary.receiveMetadata(value)}
        onPicked={(paths) => pickedExes.set(paths)}
        onUsage={(programs) => livePrograms.set(programs)}
        onVoiceLevel={(event) => voiceLevel.set(event.level)}
        onVoiceRecorded={(voice) => {
          voiceRecording.set(false);
          stopVoiceTicker?.();
          stopVoiceTicker = null;
          createVoiceJournal(
            {
              durationMs: voice.durationMs,
              peaks: voice.peaks,
              data: voice.data,
            },
            `local-${Date.now()}`,
          );
        }}
        onVoicePlayed={() => voicePlaying.set(null)}
        onVoiceFailed={(event) => {
          voiceRecording.set(false);
          voicePlaying.set(null);
          voiceError.set(voiceFailureLine(event.reason));
          stopVoiceTicker?.();
          stopVoiceTicker = null;
        }}
        onNavigate={(event) => changeRoute(event.route)}
        onBenchmark={benchmarkHardware}
        onBenchmarkFrames={benchmarkFrames}
        onBenchmarkReady={benchmarkReady}
        onBenchmarkDock={(event) => {
          applyDock(event);
          if (event.ok) {
            sidebarVisible.set(false);
            animateSidebar(false);
          }
        }}
        onBenchmarkStatus={applyStatus}
        onAppearanceImported={(appearance) =>
          finishAppearanceImport(appearance ?? undefined)
        }
        onReport={(value) => reportResult.set(value)}
        onTrainings={(list) => trainingsData.set(list)}
      />
      <View class="relative h-full w-full flex-row">
        {/* The navigation layer: the bar and the sidebar, under the sheet. A
            shared element that moves between them is lifted within this layer
            only — NSH raises the moving view and the views it leaves to the top
            of their siblings, and a layer of its own keeps that lift from ever
            putting them over the page. */}
        <View
          class="absolute inset-0"
          style={{ zIndex: 0, pointerEvents: "box-none" }}
        >
          {/* The navigation rail: a narrow icon strip on the far left, kept
              mounted and slid off the left edge when another layout is active
              so switching into or out of rail glides at 60 FPS with zero view
              re-creation or icon texture churn. */}
          {shell && !benchPanel() && (
            <View
              class="absolute top-0 bottom-0"
              accessibilityElementsHidden={currentLayout() !== "rail"}
              style={{
                left: currentLayout() === "rail" ? 0 : -RAIL_WIDTH,
                width: RAIL_WIDTH,
                paddingTop: TITLEBAR_HEIGHT,
                pointerEvents: currentLayout() === "rail" ? "auto" : "none",
              }}
            >
              <NavigationRail
                items={railItems.filter((item) => offersRoute(item.id))}
                footerItems={railFooterItems.filter(
                  (item) => item.id === "report" || offersRoute(item.id),
                )}
                activeId={spaceForRoute(route()) ?? route()}
                colors={snapshot().colors}
                dark={dark()}
                onSelect={selectRailSection}
              />
            </View>
          )}
          {/* The bar draws before the sheet, so a switch between layouts carries
            the row of tabs behind it: they leave and arrive at the sheet's edge
            instead of sliding across what a person is reading. While the tabs
            sit beside the page the bar lifts over it again (`zIndex` below), so
            its own controls stay pressable. */}
          {shell && (
            <TitlebarOverlay
              colors={snapshot().colors}
              dark={dark()}
              showAddGame={route() === "games"}
              noteBar={route() === "notes" && hasOpenNote()}
              pageInset={
                pageLeft() > 0
                  ? pageLeft()
                  : currentLayout() === "rail"
                    ? RAIL_WIDTH
                    : railOffset() + sidebarInset() + CARD_GAP
              }
              railOffset={railOffset()}
              pages={tabsShown() ? stripPages() : []}
              foot={tabsShown() ? stripFoot() : []}
              route={route()}
              icon={stripIcon}
              onPage={openStripPage}
              onFoot={openStripFoot}
              pageWidth={pageWidth()}
              tabs={tabsShown() ? tabViews() : []}
              onSelectTab={activateTab}
              onCloseTab={closeTab}
              onTabMenu={tabMenu}
              windowMenu={windowMenuItems()}
              onWindowMenuAction={runWindowMenuAction}
              onToggleSidebar={toggleSidebar}
              sidebarVisible={sidebarVisible}
              onSearch={() => searchOpen.set("search")}
              onAddGame={gameLibrary.openAddDialog}
              onChrome={(command) => askEngine(command)}
              bare={benchPanel()}
            />
          )}
        </View>
        {/* The tabs along the top take the room, and the settings have arrows
            of their own. */}
        {shell &&
          !benchPanel() &&
          !tabsShown() &&
          !searchOpen() &&
          route() !== "settings" && (
            <PageNav
              colors={snapshot().colors}
              dark={dark()}
              railOffset={railOffset()}
              can={(step) => historyTarget(step) >= 0}
              onWalk={walkHistory}
            />
          )}
        {/* One persistent sidebar across rail, spaces, and palette: switching
            layouts glides the same mounted subtree between the outer shell and
            the unified desktop card without tearing down rows, text, or icons. */}
        {shell && !benchPanel() && sidebarInset() > 0 && (
          <View
            testID={
              currentLayout() === "rail" ? "desktop-sidebar" : "outer-sidebar"
            }
            class="absolute overflow-hidden"
            accessibilityElementsHidden={!sidebarVisible()}
            style={{
              top:
                currentLayout() === "rail"
                  ? TITLEBAR_HEIGHT + 1
                  : TITLEBAR_HEIGHT,
              bottom: currentLayout() === "rail" ? CARD_GAP + 1 : 0,
              left: currentLayout() === "rail" ? RAIL_WIDTH + 1 : 0,
              width:
                currentLayout() === "rail"
                  ? sidebarInset()
                  : sidebarRestingWidth(),
              zIndex:
                currentLayout() === "rail" ||
                (sidebarVisible() && sidebarInset() >= sidebarRestingWidth())
                  ? 11
                  : 1,
              borderTopLeftRadius:
                currentLayout() === "rail" ? CARD_RADIUS - 1 : 0,
              borderBottomLeftRadius:
                currentLayout() === "rail" ? CARD_RADIUS - 1 : 0,
              borderRightWidth: currentLayout() === "rail" ? 1 : 0,
              borderRightColor: snapshot().colors.border,
              pointerEvents: sidebarVisible() ? "auto" : "none",
            }}
          >
            <View
              class="relative box-border h-full"
              // Outside the desktop card, empty sidebar ground drags the window.
              onPressDown={() => {
                if (currentLayout() !== "rail") askEngine("window.drag");
              }}
              style={{
                width:
                  currentLayout() === "rail"
                    ? Math.max(0, sidebarRestingWidth() - 1)
                    : sidebarRestingWidth(),
                paddingTop: CARD_GAP,
                paddingBottom: CARD_GAP,
                paddingLeft: CARD_GAP,
                paddingRight: CARD_GAP,
                backgroundColor:
                  currentLayout() === "rail"
                    ? snapshot().colors.background
                    : shellFill(snapshot().colors),
                transitionProperty: "background-color",
                transitionDuration: `${layoutGlide.duration}ms`,
                transitionTimingFunction: "ease-out",
              }}
            >
              {sidebarBody()}
            </View>
          </View>
        )}
        <View
          testID="page"
          class="relative min-h-0 min-w-0 flex-1 flex-row"
          // Where the page actually starts, measured rather than computed: the
          // bar's row of tabs keeps to it, so it can never run over the list.
          onLayout={(event) => {
            if (!tabsShown()) return;
            pageLeft.set(event.bounds.origin.x);
            pageWidth.set(event.bounds.size.width);
          }}
          // Round the page off from the sidebar and the window's edges: the
          // content is a sheet, the shell's tone shows in the gap around it.
          // In the rail layout the desktop sheet starts below the title bar
          // and spans both the sidebar and the page, separated by a divider.
          style={{
            ...(shell
              ? {
                  marginLeft:
                    currentLayout() === "rail"
                      ? RAIL_WIDTH
                      : railOffset() + sidebarInset() + CARD_GAP,
                  marginRight: CARD_GAP,
                  marginTop: pageTopInset(),
                  marginBottom: CARD_GAP,
                  // The sheet is the surface everything else passes under: the
                  // bar and the sidebar stay below it, and the bar's own
                  // controls, the dialogs and the window's buttons are the few
                  // things lifted over it.
                  zIndex: 10,
                  borderRadius: CARD_RADIUS,
                  borderWidth: 1,
                  borderColor: snapshot().colors.border,
                  backgroundColor: snapshot().colors.background,
                  overflow: "hidden",
                }
              : {}),
          }}
        >
          <View
            class="min-h-0 min-w-0 flex-col"
            style={{
              flex: 1,
              marginLeft:
                shell && !benchPanel() && currentLayout() === "rail"
                  ? sidebarInset()
                  : 0,
            }}
          >
            {benchPanel() && (
              <BenchmarkPanel
                colors={snapshot().colors}
                ask={(name) => askEngine(name)}
                onDismiss={dismissBench}
              />
            )}
            {!benchPanel() && route() === "journal" && (
              <JournalPage
                entries={() => snapshot().journalEntries}
                colors={snapshot().colors}
                error={() => journalError() ?? journalEditConflict()}
                onRetry={retryEngine}
                onCreate={createJournal}
                onUpdate={updateJournal}
                onDelete={deleteJournal}
                onRetrySave={retryJournal}
                onOpenNote={(id) =>
                  openRecentEntry({ kind: "note", id, title: "" })
                }
                recording={voiceRecording}
                level={voiceLevel}
                elapsed={voiceElapsed}
                playing={voicePlaying}
                voiceError={voiceError}
                onStartRecording={startRecording}
                onStopRecording={stopRecording}
                onPlayVoice={playVoice}
                titlebarInset={0}
                dark={dark()}
              />
            )}
            {!benchPanel() && route() === "graph" && (
              <GraphPage
                colors={snapshot().colors}
                titleOf={noteName}
                onOpen={(record) =>
                  openGraphRecord(record, {
                    note: (id) =>
                      openRecentEntry({ kind: "note", id, title: "" }),
                    game: (id) =>
                      openRecentEntry({ kind: "game", id, title: "" }),
                    journal: openJournalEntry,
                    page: (target) => {
                      if (offersRoute(target)) changeRoute(target);
                    },
                  })
                }
              />
            )}
            {!benchPanel() && route() === "notes" && (
              <NotesPage
                colors={snapshot().colors}
                dark={dark()}
                titlebarInset={0}
                benchmarkNotes={benchmarkNotes()}
                error={notesError}
                onRetry={retryEngine}
                onDrag={(clicks) =>
                  askEngine(
                    clicks >= 2
                      ? "window.titlebar-double-click"
                      : "window.drag",
                  )
                }
              />
            )}
            {!benchPanel() && route() === "tasks" && (
              <View
                class="min-h-0 flex-1"
                style={{ paddingTop: shell ? pageNavBand() : 0 }}
              >
                <TaskPage />
                {shell && (
                  <View
                    onPress={openNewTask}
                    role="button"
                    accessibilityLabel="Новая задача"
                    class="absolute items-center justify-center rounded-full"
                    hoverStyle={{ opacity: 0.85 }}
                    style={{
                      right: 16,
                      bottom: 16,
                      width: 32,
                      height: 32,
                      backgroundColor: snapshot().colors.foreground,
                      cursor: "pointer",
                    }}
                  >
                    <Glyph
                      name="plus"
                      size={16}
                      color={snapshot().colors.background}
                    />
                  </View>
                )}
              </View>
            )}
            {!benchPanel() && route() === "games" && (
              <View
                class="min-h-0 flex-1"
                style={{ paddingTop: shell ? pageNavBand() : 0 }}
              >
                <GamesLibrary
                  colors={snapshot().colors}
                  pickedExes={pickedExes()}
                  pickSource={pickSource()}
                  onPick={(path) => askEngine("games.pick", { path })}
                  onBrowse={() => {
                    pickSource.set("manual");
                    askEngine("games.browse");
                  }}
                  onBrowseFolder={() => {
                    pickSource.set("folder");
                    askEngine("games.browse-folder");
                  }}
                  onLaunch={(path) => askEngine("games.launch", { path })}
                  onClearPick={() => {
                    pickedExes.set([]);
                    askEngine("games.clear-pick");
                  }}
                />
              </View>
            )}
            {!benchPanel() && route() === "trainings" && (
              <Scroll
                class="min-h-0 flex-1 px-7 pt-4 pb-8"
                style={{
                  marginTop: shell ? pageNavBand() : 0,
                  backgroundColor: snapshot().colors.background,
                }}
              >
                <EngineBanner
                  message={trainingsError}
                  onRetry={retryEngine}
                  colors={snapshot().colors}
                  retryLabel="Повторить загрузку тренировок"
                />
                <View
                  class="mx-auto w-full"
                  style={{ maxWidth: TRAININGS_PAGE_WIDTH, gap: 18 }}
                >
                  <TrainingsPageHeader
                    colors={snapshot().colors}
                    workouts={trainingsData()}
                    error={trainingsError}
                  />
                  {trainingsData().length > 0 &&
                    trainingsView() === "activity" && (
                      <TrainingsActivityView
                        colors={snapshot().colors}
                        workouts={trainingsData()}
                      />
                    )}
                  {trainingsData().length > 0 &&
                    trainingsView() === "charts" && (
                      <TrainingsChartsView
                        colors={snapshot().colors}
                        workouts={trainingsData()}
                      />
                    )}
                </View>
              </Scroll>
            )}
            {!benchPanel() && route() === "settings" && (
              <View class="min-h-0 flex-1">
                <SettingsPage
                  onBack={() =>
                    historyTarget(-1) >= 0
                      ? walkHistory(-1)
                      : changeRoute("journal")
                  }
                />
              </View>
            )}
            {!benchPanel() && route() === "developers" && (
              <View
                class="min-h-0 flex-1"
                style={{ paddingTop: shell ? pageNavBand() : 0 }}
              >
                <SettingsPageScroll colors={snapshot().colors}>
                  <DevelopersPage
                    colors={snapshot().colors}
                    dark={dark()}
                    demo={Boolean(snapshot().demo)}
                    size={notes().length}
                    separateWindow={hosted && initial.benchRole !== "guest"}
                    notice={benchError()}
                    run={() => {
                      if (hosted && initial.benchRole !== "guest") {
                        askEngine("benchmark.dock");
                        return;
                      }
                      void runLocalBenchmark();
                    }}
                    stress={(count) => askEngine("notes.stress", { count })}
                    reset={() => askEngine("notes.reset")}
                    updatePorts={updatePorts}
                  />
                </SettingsPageScroll>
              </View>
            )}
          </View>
          {searchOpen() && (
            <QuickSearch
              mode={searchOpen() ?? "search"}
              colors={snapshot().colors}
              notes={notes()}
              loading={notesLoading()}
              journal={snapshot().journalEntries}
              spaces={[
                // The journal is a page of the notes, so the rail has no
                // button for it; the list of commands names it too.
                ...(searchOpen() === "commands" ? [journalItem] : []),
                ...railItems.filter((item) => offersRoute(item.id)),
              ].map((item) => ({
                id: item.id,
                label: item.label,
                icon: item.icon,
                select: () => {
                  searchOpen.set(null);
                  selectRailSection(item.id);
                },
              }))}
              commands={[
                {
                  label: "Открыть граф",
                  icon: "command",
                  select: () => {
                    searchOpen.set(null);
                    selectSidebarPage("graph");
                  },
                },
                {
                  label: "Новая заметка",
                  icon: "note",
                  shortcut: shortcuts().note,
                  select: () => {
                    searchOpen.set(null);
                    route.set("notes");
                    createOpenNote();
                  },
                },
                {
                  label: "Новая задача",
                  icon: "check",
                  shortcut: shortcuts().create,
                  select: () => {
                    searchOpen.set(null);
                    openNewTask();
                  },
                },
                {
                  label: "Настройки",
                  icon: "settings",
                  select: () => {
                    searchOpen.set(null);
                    changeRoute("settings");
                  },
                },
              ]}
              onDismiss={() => searchOpen.set(null)}
              onNote={(id) => {
                searchOpen.set(null);
                openRecentEntry({ kind: "note", id, title: "" });
              }}
              onJournal={(entryId) => {
                searchOpen.set(null);
                openJournalEntry(entryId);
              }}
            />
          )}
          {addTaskOpen() && (
            <Modal
              title="Новая задача"
              colors={snapshot().colors}
              onDismiss={() => addTaskOpen.set(false)}
              footer={
                <View
                  class="flex-row items-center justify-end"
                  style={{ gap: 8 }}
                >
                  <ModalGhost
                    label="Отмена"
                    colors={snapshot().colors}
                    onPress={() => addTaskOpen.set(false)}
                  />
                  <Button
                    label="Добавить"
                    colors={snapshot().colors}
                    onPress={() => {
                      createTodo(newTaskTitle());
                      addTaskOpen.set(false);
                    }}
                    selected
                    className="h-9 items-center justify-center px-3 py-0"
                    style={{
                      backgroundColor: snapshot().colors.accent,
                      borderColor: "transparent",
                    }}
                    textColor={snapshot().colors.background}
                  />
                </View>
              }
            >
              <Input
                value={newTaskTitle()}
                onChange={(e) => newTaskTitle.set(e.value)}
                onSubmit={(event) => {
                  createTodo(event.text);
                  addTaskOpen.set(false);
                }}
                placeholder="Название задачи"
                accessibilityLabel="Название задачи"
                class="h-10 rounded-lg px-3 text-[15px]"
                style={{
                  backgroundColor: snapshot().colors.background,
                  color: snapshot().colors.foreground,
                }}
              />
            </Modal>
          )}
          {reportComposing() && (
            <ReportDialog colors={snapshot().colors} ports={reportPorts} />
          )}
          {updateNoticeVisible() && (
            <UpdateNotice colors={snapshot().colors} ports={updatePorts} />
          )}
        </View>
      </View>
      {/* Beside the bar and over the page it borders: the bar's box is rebuilt
          as its width changes, so a drag inside it would hold a view that is
          gone, and a seam under the page would lose every press to its border. */}
      {shell && (
        <SidebarEdge
          dimmed={dialogOpen}
          onCollapse={collapseSidebar}
          offset={railOffset}
        />
      )}
    </View>
  );
}

mount(App);
