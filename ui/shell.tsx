import process from "process";
import {
  Storage,
  colorScheme,
  setColorScheme,
  batch,
  effect,
  Scroll,
  signal,
  Text,
  View,
  keymap,
  untracked,
} from "nsh";
import { Input } from "nsh/base";
import type { Point } from "nsh";
import { Application, Menu, Window, focusedWindow } from "nsh/desktop";
import type { WindowRef } from "nsh/desktop";
import { popupNativeMenu } from "./native-menu";
import "./fonts";
import { atlasCommand, startAtlas } from "./AtlasBridge";
import type { Core } from "./core";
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
import { apple, recording, shortcuts } from "./app-shortcuts";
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
import { restoreAppIcon } from "./app-icon-model";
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
  hostOs,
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
import type { GraphSurfaceComponent } from "./graph-view";
import { PageNav } from "./page-nav";
import { bindSwipe, swipeWheel } from "./page-swipe";
import { overlayOpen } from "./overlay";
import { QuickSearch, type PaletteMode } from "./quick-search";
import { interfaceSize } from "./reading-size";
import { tabsShown, currentLayout, layoutGlide } from "./interface-layout";

/// Horizontal offset the rail adds to the sidebar and page. Zero when the
/// spaces layout is active (no icon rail, spaces live inside the sidebar).
const railOffset = () => (currentLayout() === "rail" ? RAIL_WIDTH : 0);

const snapshot = signal(fallback);
let hosted = false;
const appearanceKey = "mundus.atlas.appearance.v1";
const appearanceDefaults = fallback.appearance!;
const inheritedAppearance = fallback.appearance!.settings;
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
let localAppearanceStored = false;
let bridgeSettled = false;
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
        localAppearanceStored = true;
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
  else if (bridgeSettled) finishAppearanceImport();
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
const route = signal<Route>(fallback.route);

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
const railSection = signal<string>(spaceForRoute(fallback.route) ?? "notes");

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
/// Where its button was pressed; none when a key opened it.
let searchFrom: Point | undefined;
const openSearch = (mode: PaletteMode, from?: Point) => {
  searchFrom = from;
  searchOpen.set(mode);
  // The palette lives in the main window. Opened by a shortcut while the
  // settings window has the keyboard, the main window has to take it back:
  // each window keeps its own focus, and the finding field is in this one.
  mainWindowRef()?.focus();
};
/// Its key closes what it opened; the other one's key turns to that list.
const toggleSearch = (mode: PaletteMode) =>
  searchOpen() === mode ? searchOpen.set(null) : openSearch(mode);
effect(() => {
  // Opened from its button, the palette takes Escape itself to go back there.
  if (searchOpen() && !searchFrom)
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
void loadPreview().then((saved) => {
  if (!saved || hosted) return;
  snapshot.set({
    ...snapshot(),
    journalEntries: saved.journalEntries,
    todos: saved.todos,
  });
});

function persistPreviewSnapshot() {
  if (hosted) return;
  persistPreview({
    journalEntries: snapshot().journalEntries,
    todos: snapshot().todos,
  });
}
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
let mainWindow: WindowRef | null = null;
const shown = signal(true);
let reopenPending = false;
type LeaveQuestion = {
  way: "app" | "window" | "session";
  title: string;
  detail: string;
  stay: string;
  leave: string;
};
const leaveQuestion = signal<LeaveQuestion | null>(null);

function envValue(name: string): string | undefined {
  try {
    return process.env?.[name];
  } catch {
    return undefined;
  }
}

const atlasWindowPlacement: {
  size: { width: number; height: number };
  position: { x: number; y: number } | "center";
} = (() => {
  const raw = envValue("ATLAS_WINDOW");
  if (raw !== undefined) {
    const parts = raw
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((value) => Number.isFinite(value));
    if (parts.length === 4 && parts[2] >= 1 && parts[3] >= 1)
      return {
        size: { width: parts[2], height: parts[3] },
        position: { x: parts[0], y: parts[1] },
      };
  }
  return { size: { width: 1440, height: 900 }, position: "center" };
})();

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
    /* Preview host has no Rust side. */
  }
}

let sentRoute: Route | null = null;

/// The core learns the page the way the old bridge prop did: on every move.
function sendRoute() {
  if (!hosted || !commandRef) return;
  const page = route();
  if (page === sentRoute) return;
  sentRoute = page;
  askEngine("route", { route: page });
}

function mainWindowRef(): WindowRef | null {
  return Window.get("main") ?? mainWindow;
}

function minimizeWindow() {
  mainWindowRef()?.minimize();
}

function toggleWindowZoom() {
  const win = mainWindowRef();
  if (!win) return;
  win.setMode(win.state()?.mode === "maximized" ? "normal" : "maximized");
}

function closeMainWindow() {
  shown.set(false);
}

const LEAVE_TITLE = "Заметка не сохранена";
const LEAVE_DETAIL =
  "Последние правки не попали в хранилище. Если выйти сейчас, они пропадут.";
const LEAVE_STAY = "Остаться";
const LEAVE_QUIT = "Выйти без сохранения";
const LEAVE_CLOSE = "Закрыть без сохранения";
const LEAVE_PATIENCE_MS = 3500;
const LEAVE_ANSWER_MS = 1000;

/// True once the app has decided to leave: a repeated quit request must not
/// start the question again (the "leave without saving" loop).
let quitting = false;
let leavePending = false;
let leaveLocal = false;
let leaveWay: LeaveQuestion["way"] = "app";
let leaveTimer: ReturnType<typeof setTimeout> | undefined;

function clearLeaveTimer() {
  if (leaveTimer !== undefined) {
    clearTimeout(leaveTimer);
    leaveTimer = undefined;
  }
}

function leaveWayOf(value: unknown): LeaveQuestion["way"] {
  return value === "window" || value === "session" ? value : "app";
}

function localLeaveQuestion(way: LeaveQuestion["way"]): LeaveQuestion {
  return {
    way,
    title: LEAVE_TITLE,
    detail: LEAVE_DETAIL,
    stay: LEAVE_STAY,
    leave: way === "window" ? LEAVE_CLOSE : LEAVE_QUIT,
  };
}

/// The core did not answer (not started, gone, or stuck): ask on the screen
/// itself, so the person can still leave without losing the way out.
function showLocalLeave(way: LeaveQuestion["way"]) {
  clearLeaveTimer();
  leaveLocal = true;
  leavePending = true;
  leaveWay = way;
  leaveQuestion.set(localLeaveQuestion(way));
}

function finishLeave(way: string | undefined) {
  clearLeaveTimer();
  leavePending = false;
  leaveLocal = false;
  leaveQuestion.set(null);
  if (way === "window") {
    closeMainWindow();
    return;
  }
  quitting = true;
  Application.quit();
}

/// Asks the core whether the way out may happen now. With no core to ask,
/// or no answer in time, the screen puts the question itself.
function askLeave(way: LeaveQuestion["way"]) {
  leavePending = true;
  leaveWay = way;
  if (!hosted || !commandRef) {
    showLocalLeave(way);
    return;
  }
  askEngine("leave.ask", { way });
  clearLeaveTimer();
  leaveTimer = setTimeout(() => {
    leaveTimer = undefined;
    if (leavePending && !leaveQuestion()) showLocalLeave(leaveWay);
  }, LEAVE_PATIENCE_MS);
}

function requestQuit() {
  if (quitting) {
    Application.quit();
    return;
  }
  // Nothing unsaved: no reason to wait for the core, which may not be there.
  if (!noteUnsaved()) {
    finishLeave("app");
    return;
  }
  Application.cancelQuitRequest();
  if (leavePending && leaveWay === "app") return;
  askLeave("app");
}

function requestWindowClose() {
  if (quitting) return;
  if (!noteUnsaved()) {
    finishLeave("window");
    return;
  }
  if (leavePending && leaveWay === "window") return;
  askLeave("window");
}

/// The window controls the screen draws and the burger menu ask for. Drag
/// and titlebar double-click are the platform\'s own now (windowDrag).
function windowAction(action: string) {
  if (action === "window.minimize") return minimizeWindow();
  if (action === "window.zoom") return toggleWindowZoom();
  if (action === "window.close") return requestWindowClose();
  if (action === "app.quit") return requestQuit();
  if (action === "window.drag" || action === "window.titlebar-double-click")
    return;
  askEngine(action);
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
        if (searchOpen() || route() !== "notes" || !linkSelection())
          toggleSearch("search");
      },
      { overFocused: true },
    ),
    keymap.bind(active.commands, () => toggleSearch("commands"), {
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
// The new task's key closes its dialog too, though the field has the keyboard.
effect(() => {
  if (addTaskOpen() && !recording())
    return keymap.bind(shortcuts().create, () => addTaskOpen.set(false), {
      when: "always",
      overFocused: true,
    });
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
          ports={nshUpdatePorts({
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

export function Shell(props: {
  core: Core;
  graphSurface: GraphSurfaceComponent;
}) {
  const core = props.core;
  // The palette is NSH's own theme too: what NSH draws for itself (a table's
  // grips and cell selection, a scroll bar, a menu) wears the app's accent
  // instead of the shared theme's violet, and follows it when it changes.
  effect(() => applyShellTheme(snapshot().nshTheme));
  // The host lets the app go at once when nothing waits to be stored.
  effect(() => askEngine("notes.unsaved", { unsaved: noteUnsaved() }));
  // The core's route follows the page the screens show.
  effect(() => {
    route();
    sendRoute();
  });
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
  const updatePorts = nshUpdatePorts();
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
    windowAction(action);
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
        // The key is the app's, whichever window has it: over the settings it
        // is theirs to close.
        const front = focusedWindow();
        if (front?.id === "settings") return front.close();
        const key = activeTabKey();
        if (tabs().some((tab) => tab.key === key)) closeTab(key);
        else requestWindowClose();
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
          titleBar: {
            style: "hidden",
            height: TITLEBAR_HEIGHT,
            controls: hostOs() === "macos" ? "system" : "app",
          },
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
            controls: hostOs() === "macos" ? "system" : "app",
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
    if (id === "search") openSearch("search");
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
  const applyState = (next: any, first: boolean) => {
    if (!isSnapshot(next)) return;
    hosted = true;
    if (!routeReady) {
      routeReady = true;
      batch(() => {
        route.set(next.route);
        history.set({ entries: [destination()], index: 0 });
      });
    }
    if (!localAppearanceEdited && !localAppearanceStored) {
      const inherited = next.appearance?.settings;
      if (inherited) {
        localAppearance.set({
          ...appearanceDefaults,
          settings: {
            ...appearanceDefaults.settings,
            mode: inherited.mode,
            accent_source:
              inherited.accent_source === "custom" ? "custom" : "theme",
            accent_color: inherited.accent_color,
            font_size: inherited.font_size,
          },
        });
      }
    }
    const appearance = localAppearance();
    snapshot.set({
      ...next,
      appearance,
      appearanceEditable: true,
      journalEntries: first
        ? (next.journalEntries ?? snapshot().journalEntries)
        : snapshot().journalEntries,
      sidebarVisible: sidebarVisible(),
      colors: localColors(appearance, next.themes),
    });
  };

  const applyLeaveReady = (way: string | undefined) => {
    finishLeave(way ?? leaveWay);
  };

  const handleAtlasEvent = (name: string, data: any) => {
    switch (name) {
      case "state":
        applyState(data, false);
        break;
      case "navigate":
        changeRoute(data.route);
        break;
      case "journal":
        snapshot.set({ ...snapshot(), journalEntries: data });
        break;
      case "journalCreated":
        confirmJournalCreate(data.requestId, data.entry.id);
        markJournalArriving(data.entry.id);
        snapshot.set({
          ...snapshot(),
          journalEntries: [
            ...snapshot().journalEntries.filter(
              (entry) => entry.id !== data.entry.id,
            ),
            data.entry,
          ],
        });
        break;
      case "journalUpdated":
        confirmJournalUpdate(data.id, data.text, data.version);
        break;
      case "journalConflict":
        refuseJournalUpdate(data.id, data.version, data.message);
        break;
      case "storage":
        if (data.scope === "journal") {
          journalError.set(data.message);
          if (data.message) failJournalCreate();
        } else if (data.scope === "notes") {
          notesError.set(data.message);
          if (data.message === null) retryNotePictures();
        } else if (data.scope === "trainings") {
          trainingsError.set(data.message);
        }
        break;
      case "noteSaved":
        confirmNoteSave(data.id, data.version, data.shown);
        break;
      case "noteRefused":
        refuseNoteWrite(data);
        break;
      case "noteBody":
        receiveNoteBody(data);
        break;
      case "pictureStored":
        pictureStored(data);
        break;
      case "pictureRead":
        pictureRead(data);
        break;
      case "pictureArrived":
        pictureArrived(data.sha256);
        break;
      case "notesFound":
        receiveFound(data);
        break;
      case "leaveRequested":
        flushNotes();
        break;
      case "leaveAsk":
        clearLeaveTimer();
        leaveLocal = false;
        leavePending = true;
        leaveWay = leaveWayOf(data?.way);
        leaveQuestion.set(data as LeaveQuestion);
        break;
      case "leaveReady":
        applyLeaveReady(data?.way);
        break;
      case "leaveStayed":
        clearLeaveTimer();
        leavePending = false;
        leaveLocal = false;
        leaveQuestion.set(null);
        Application.cancelQuitRequest();
        break;
      case "noteExported":
        confirmNoteExport(data);
        break;
      case "linkPreview":
        showSite(data);
        break;
      case "notes":
        setNotes(data);
        {
          const first = (snapshot() as { openNote?: string | null }).openNote;
          if (first && !startNoteOpened) {
            startNoteOpened = true;
            batch(() => {
              openNoteById(first);
              history.set({ entries: [destination()], index: 0 });
            });
          }
        }
        break;
      case "notesFirst":
        takeFirstNotes(data);
        break;
      case "notesUnread":
        takeUnreadNotes(data);
        break;
      case "notesChanged":
        changeNotes(data);
        break;
      case "notesCreated":
        addNote(data as NoteBody);
        break;
      case "games":
        gameLibrary.receiveLibrary(data);
        break;
      case "discovered":
        gameLibrary.receiveDiscovery(data);
        break;
      case "imported":
        gameLibrary.receiveImport(data);
        break;
      case "launched":
        gameLibrary.receiveLaunch(data);
        break;
      case "metadata":
        gameLibrary.receiveMetadata(data);
        break;
      case "picked":
        pickedExes.set(data);
        break;
      case "usage":
        livePrograms.set(data);
        break;
      case "voiceLevel":
        voiceLevel.set(data.level);
        break;
      case "voiceRecorded":
        voiceRecording.set(false);
        stopVoiceTicker?.();
        stopVoiceTicker = null;
        createVoiceJournal(
          {
            durationMs: data.durationMs,
            peaks: data.peaks,
            data: data.data,
          },
          `local-${Date.now()}`,
        );
        break;
      case "voicePlayed":
        voicePlaying.set(null);
        break;
      case "voiceFailed":
        voiceRecording.set(false);
        voicePlaying.set(null);
        voiceError.set(voiceFailureLine(data.reason));
        stopVoiceTicker?.();
        stopVoiceTicker = null;
        break;
      case "appearanceImported":
        finishAppearanceImport(data ?? undefined);
        break;
      case "report":
        reportResult.set(data);
        break;
      case "trainings":
        trainingsData.set(data);
        break;
      default:
        break;
    }
  };

  effect(() => {
    const stop = startAtlas(
      core,
      (value) => {
        if (!isSnapshot(value)) return;
        applyState(value, true);
        commandRef = (name, args) => atlasCommand(core, name, args);
        sendRoute();
        requestAppearanceImport();
        askEngine("appearance.set", localAppearance().settings);
        atlasCrashCheck(askEngine);
        startUpdateChecks(updatePorts);
        void restoreAppIcon(askEngine);
        gameLibrary.bindCommand((name, args) => atlasCommand(core, name, args));
        askEngine("trainings.load");
        bindPictureFiles({
          store: (request, name, mime, data) =>
            atlasCommand(core, "pictures.store", { request, name, mime, data }),
          read: (sha256) => atlasCommand(core, "pictures.read", { sha256 }),
        });
        bindNoteCommands({
          create: (title, doc) =>
            atlasCommand(core, "notes.create", { title, doc }),
          save: (id, title, doc, version) =>
            atlasCommand(core, "notes.save", { id, title, doc, version }),
          remove: (id, version) =>
            atlasCommand(core, "notes.delete", { id, version }),
          reload: () => atlasCommand(core, "notes.reload"),
          read: (id, request) =>
            atlasCommand(core, "notes.read", { id, request }),
          search: (ask) => atlasCommand(core, "notes.search", ask),
          exportPdf: (title, doc) =>
            atlasCommand(core, "notes.export-pdf", { title, doc }),
          exportMarkdown: (title, text) =>
            atlasCommand(core, "notes.export-markdown", { title, text }),
          linkPreview: (url) => atlasCommand(core, "link.preview", { url }),
        });
      },
      handleAtlasEvent,
      (hadSnapshot) => {
        bridgeSettled = true;
        if (!hadSnapshot) finishAppearanceImport();
      },
    );
    return () => {
      stop();
      commandRef = undefined;
      sentRoute = null;
    };
  });

  effect(() => {
    const stopQuit = Application.on("quitRequest", () => requestQuit());
    Application.setQuitRequestOptions({ system: true });
    const stopReopen = Application.on("reopen", () => {
      if (!shown()) {
        shown.set(true);
        const win = mainWindowRef();
        if (win) win.focus();
        else reopenPending = true;
      } else {
        mainWindowRef()?.focus();
      }
    });
    Menu.setApplicationMenu([
      {
        label: "Atlas",
        submenu: [
          { role: "about", label: "О приложении Atlas" },
          { type: "separator" },
          { role: "quit", label: "Завершить Atlas", shortcut: "mod+q" },
          { type: "separator" },
          { role: "hide", label: "Скрыть Atlas", shortcut: "mod+h" },
          {
            role: "hideOthers",
            label: "Скрыть остальные",
            shortcut: "mod+alt+h",
          },
          { role: "showAll", label: "Показать все" },
        ],
      },
      {
        label: "Правка",
        submenu: [
          { role: "undo", label: "Отменить", shortcut: "mod+z" },
          { role: "redo", label: "Повторить", shortcut: "mod+shift+z" },
          { type: "separator" },
          { role: "cut", label: "Вырезать", shortcut: "mod+x" },
          { role: "copy", label: "Скопировать", shortcut: "mod+c" },
          { role: "paste", label: "Вставить", shortcut: "mod+v" },
          { role: "selectAll", label: "Выбрать всё", shortcut: "mod+a" },
        ],
      },
      {
        label: "Окно",
        submenu: [
          { role: "minimize", label: "Свернуть", shortcut: "mod+m" },
          { role: "zoom", label: "Увеличить" },
          {
            role: "toggleFullScreen",
            label: "Перейти в полноэкранный режим",
            shortcut: apple() ? "ctrl+cmd+f" : undefined,
          },
          { type: "separator" },
          { role: "close", label: "Закрыть", shortcut: "mod+w" },
        ],
      },
    ]);
    return () => {
      stopQuit();
      stopReopen();
      Menu.setApplicationMenu(null);
    };
  });

  const answerLeave = (leave: boolean) => {
    const question = leaveQuestion();
    const local = leaveLocal;
    leaveQuestion.set(null);
    leaveLocal = false;
    clearLeaveTimer();
    if (!question) return;
    if (!leave) {
      leavePending = false;
      Application.cancelQuitRequest();
      if (!local) askEngine("leave.answer", { leave: false });
      return;
    }
    if (local) {
      finishLeave(question.way);
      return;
    }
    // The core answers leaveReady at once; do not hang if it is gone.
    leavePending = true;
    leaveWay = question.way;
    askEngine("leave.answer", { leave: true });
    leaveTimer = setTimeout(() => {
      leaveTimer = undefined;
      if (leavePending) finishLeave(leaveWay);
    }, LEAVE_ANSWER_MS);
  };

  const dismissLeave = () => {
    const local = leaveLocal;
    leaveLocal = false;
    leaveQuestion.set(null);
    clearLeaveTimer();
    if (local) {
      leavePending = false;
      Application.cancelQuitRequest();
      return;
    }
    askEngine("leave.dismiss");
    // The core puts the question again after half a second; if it is gone,
    // the screen has to be able to ask it itself.
    leaveTimer = setTimeout(() => {
      leaveTimer = undefined;
      if (leavePending && !leaveQuestion()) showLocalLeave(leaveWay);
    }, LEAVE_ANSWER_MS);
  };

  return (
    <Window
      id="main"
      open={shown()}
      title="Atlas"
      defaultSize={atlasWindowPlacement.size}
      defaultPosition={atlasWindowPlacement.position}
      minSize={{ width: 800, height: 600 }}
      titleBar={{
        style: "hidden",
        height: TITLEBAR_HEIGHT,
        controlsOffset: { x: 18, y: 18 },
        // Windows and Linux get Atlas's own caption buttons (chrome.tsx);
        // macOS keeps the system's traffic lights.
        controls: hostOs() === "macos" ? "system" : "app",
      }}
      closeOnPress={false}
      ref={(node) => {
        mainWindow = node;
        if (node && reopenPending) {
          reopenPending = false;
          node.focus();
        }
      }}
      onOpenChange={({ open }) => {
        if (!open) shown.set(false);
      }}
      onClosePress={() => requestWindowClose()}
    >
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
            {shell && (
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
                pageBar={
                  route() === "graph" || (route() === "notes" && hasOpenNote())
                }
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
                onSearch={(event) => openSearch("search", event.pagePosition)}
                onAddGame={gameLibrary.openAddDialog}
                onChrome={(command) => windowAction(command)}
              />
            )}
          </View>
          {/* The tabs along the top take the room, and the settings have arrows
            of their own. */}
          {shell && !tabsShown() && !searchOpen() && route() !== "settings" && (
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
          {shell && sidebarInset() > 0 && (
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
                desktop={{ windowDrag: currentLayout() !== "rail" }}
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
                  shell && currentLayout() === "rail" ? sidebarInset() : 0,
              }}
            >
              {route() === "journal" && (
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
              {route() === "graph" && (
                <GraphPage
                  colors={snapshot().colors}
                  titleOf={noteName}
                  graphInput={(event) => core.graphInput(event)}
                  surface={props.graphSurface}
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
              {route() === "notes" && (
                <NotesPage
                  colors={snapshot().colors}
                  dark={dark()}
                  titlebarInset={0}
                  error={notesError}
                  onRetry={retryEngine}
                />
              )}
              {route() === "tasks" && (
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
              {route() === "games" && (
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
              {route() === "trainings" && (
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
              {route() === "settings" && (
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
              {route() === "developers" && (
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
                from={searchFrom}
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
        {leaveQuestion() && (
          <Modal
            title={leaveQuestion()!.title}
            colors={snapshot().colors}
            onDismiss={dismissLeave}
            footer={
              <View
                class="flex-row items-center justify-end"
                style={{ gap: 8 }}
              >
                <ModalGhost
                  label={leaveQuestion()!.stay}
                  colors={snapshot().colors}
                  onPress={() => answerLeave(false)}
                />
                <Button
                  label={leaveQuestion()!.leave}
                  colors={snapshot().colors}
                  onPress={() => answerLeave(true)}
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
            <Text
              class="text-[14px] leading-[19px]"
              style={{ color: snapshot().colors.muted }}
            >
              {leaveQuestion()!.detail}
            </Text>
          </Modal>
        )}
      </View>
    </Window>
  );
}
