import type { ThemeColors } from "./themes";
import { previewThemes } from "./themes";

/// The appearance the settings hold: the mode and palette choice the host
/// saves, the policy it reports, and what the platform can do about it.
export type Appearance = {
  settings: {
    mode: string;
    light_theme: string;
    dark_theme: string;
    accent_source: string;
    accent_color?: string;
    material: string;
    font_size: number;
    font_family: string;
  };
  policy: { following: boolean };
  capabilities: { materials: string[]; wallpaper_accent: boolean };
};

export type Route =
  | "journal"
  | "notes"
  | "tasks"
  | "games"
  | "trainings"
  | "settings"
  | "developers"
  | "graph";
export type Todo = {
  id: string;
  title: string;
  is_completed: boolean;
  scheduled_date?: string;
  notes?: string;
};
/** A note: Markdown text of a `core.note` object, owned by the host. */
export type Note = {
  id: string;
  title: string;
  doc: unknown;
  text: string;
  createdAt: string;
  updatedAt: string;
  /// What the note was read from; a save and a delete name it. Missing where
  /// nobody else can write, as in a demo.
  version?: string;
  /// There is a text, and no document to draw it from.
  unreadable?: boolean;
};
/** A note named by another, with the words on both sides of the name. */
export type NoteLink = { id: string; before: string; after: string };
/** What there is in a note: `empty` is nothing at all, `other` is anything the
 * rest do not name, or several of them at once. */
export type NoteContent = "empty" | "table" | "picture" | "voice" | "other";
/** A note as the library shows it: all of it but the document and
 * the text, which the host keeps for the search. */
export type NoteRow = Omit<Note, "doc" | "text"> & {
  /// The first line of the text; empty when there is nothing to show.
  preview: string;
  /// What the note holds when it has no first line; missing when it has one.
  wordless?: NoteContent | null;
  /// The notes it names; missing when it names none.
  links?: NoteLink[];
};
/** What the host says of a text it has just stored. */
export type NoteShown = Pick<NoteRow, "preview" | "wordless" | "links">;
/** A note in full, as the host answers for one. */
export type NoteBody = NoteRow & Pick<Note, "doc" | "text">;
/** What a note without a name is called. */
export const NOTE_UNTITLED = "Без названия";

/**
 * A note's name as it is shown: a note with no name keeps one that reads, so a
 * tab, a row or a card never stands blank because the name is an empty string.
 */
export function noteLabel(title: unknown): string {
  return String(title ?? "").trim() || NOTE_UNTITLED;
}

/** A voice note: Opus in base64, plus what the bubble draws. */
export type JournalVoice = {
  durationMs: number;
  peaks: number[];
  data: string;
};
export type JournalEntry = {
  id: string;
  text: string;
  createdAt: string;
  voice?: JournalVoice;
  /** Opaque: which stored object this is. An edit sends back the one it opened. */
  version?: string;
  /** Kept in memory only: the Engine refused the write. */
  unsaved?: boolean;
};
export type AtlasTheme = {
  key: string;
  name: string;
  light: ThemeColors;
  dark: ThemeColors;
};
export type Snapshot = {
  route: Route;
  title: string;
  todos: Todo[];
  journalEntries: JournalEntry[];
  version: string;
  /// The commit this build came from, and when that commit was made. The build
  /// stamps both; older builds say nothing at all.
  commit?: string;
  commitTime?: string;
  /// Whether screens marked `devOnly` may be opened. Absent means yes: the
  /// preview and the screens' tests keep them, and a shipped app says no.
  devPages?: boolean;
  appearance?: Appearance;
  appearanceEditable: boolean;
  themes: AtlasTheme[];
  colors: ThemeColors;
  /// The same palette as NSH's own tokens (shadcn's shape, both appearances):
  /// what NSH draws for itself reads them (`ui/shell-theme.ts`).
  nshTheme?: unknown;
  sidebarVisible: boolean;
  /// What the screens draw about the Engine: the Russian text `Atlas` holds,
  /// and `loading` until the first load answers, so an empty list is never
  /// shown as a healthy account.
  storage?: {
    state: "ok" | "loading" | "error";
    message: string | null;
  };
  /// «Автоматически отправлять отчёты о сбоях»: the host keeps the switch
  /// (`src/nsh_bridge/report_crash.rs`), and a host that says nothing means on.
  report?: { crashReports: boolean };
  chrome: "native" | "tsx";
  demo?: boolean;
  /// Set on the guest window that runs the benchmark away from the user's data.
  benchRole?: "guest";
};

export const fallback: Snapshot = {
  route: "journal",
  title: "Дневник",
  todos: [],
  journalEntries: [],
  version: "",
  devPages: true,
  appearance: {
    settings: {
      mode: "dark",
      light_theme: "monoatlas",
      dark_theme: "monoatlas",
      accent_source: "theme",
      material: "default",
      font_size: 15,
      font_family: "Inter",
    },
    policy: { following: false },
    capabilities: {
      materials: ["default", "frosted", "mica"],
      wallpaper_accent: false,
    },
  },
  appearanceEditable: false,
  themes: previewThemes,
  colors: previewThemes[0].dark,
  sidebarVisible: true,
  chrome: "tsx",
};

export function resolveAppearanceColors(
  appearance: Appearance,
  themes: AtlasTheme[],
  fallbackColors: ThemeColors,
): ThemeColors {
  const settings = appearance.settings;
  const dark = settings.mode !== "light";
  // The palette the settings name, when the app ships it: Atlas has one, so a
  // name from elsewhere falls back to it instead of painting nothing.
  const theme =
    themes.find(
      (item) =>
        item.key === (dark ? settings.dark_theme : settings.light_theme),
    ) ?? themes[0];
  // The accent is the palette's, whatever Engine's settings still hold: Atlas
  // has no accent picker, so a `custom` or `wallpaper` accent left there by an
  // older build is read and ignored rather than painted over the theme.
  return theme?.[dark ? "dark" : "light"] ?? fallbackColors;
}

export function isSnapshot(value: unknown): value is Snapshot {
  if (
    typeof value !== "object" ||
    value === null ||
    !("route" in value) ||
    !isRoute(value.route)
  )
    return false;
  if (
    !("title" in value) ||
    typeof value.title !== "string" ||
    !("todos" in value) ||
    !Array.isArray(value.todos)
  )
    return false;
  if (
    !value.todos.every(isTodo) ||
    !("journalEntries" in value) ||
    !Array.isArray(value.journalEntries) ||
    !value.journalEntries.every(isJournalEntry)
  )
    return false;
  return (
    "version" in value &&
    typeof value.version === "string" &&
    "appearanceEditable" in value &&
    typeof value.appearanceEditable === "boolean" &&
    "themes" in value &&
    Array.isArray(value.themes) &&
    "colors" in value &&
    isColors(value.colors) &&
    "sidebarVisible" in value &&
    typeof value.sidebarVisible === "boolean" &&
    "chrome" in value &&
    (value.chrome === "native" || value.chrome === "tsx")
  );
}

export function isRoute(value: unknown): value is Route {
  return (
    value === "graph" ||
    value === "journal" ||
    value === "notes" ||
    value === "tasks" ||
    value === "games" ||
    value === "trainings" ||
    value === "settings" ||
    value === "developers"
  );
}

function isTodo(value: unknown): value is Todo {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "is_completed" in value &&
    typeof value.is_completed === "boolean"
  );
}

function isJournalEntry(value: unknown): value is JournalEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "text" in value &&
    typeof value.text === "string" &&
    "createdAt" in value &&
    typeof value.createdAt === "string" &&
    (!("voice" in value) ||
      value.voice === undefined ||
      isJournalVoice(value.voice))
  );
}

export function isJournalVoice(value: unknown): value is JournalVoice {
  return (
    typeof value === "object" &&
    value !== null &&
    "durationMs" in value &&
    typeof value.durationMs === "number" &&
    "data" in value &&
    typeof value.data === "string" &&
    "peaks" in value &&
    Array.isArray(value.peaks) &&
    value.peaks.every((peak) => typeof peak === "number")
  );
}

function isColors(value: unknown): value is ThemeColors {
  if (typeof value !== "object" || value === null) return false;
  return (
    "background" in value &&
    typeof value.background === "string" &&
    "foreground" in value &&
    typeof value.foreground === "string" &&
    "muted" in value &&
    typeof value.muted === "string" &&
    "border" in value &&
    typeof value.border === "string" &&
    "accent" in value &&
    typeof value.accent === "string" &&
    "card" in value &&
    typeof value.card === "string" &&
    "sidebar" in value &&
    typeof value.sidebar === "string"
  );
}
