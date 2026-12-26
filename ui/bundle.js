import * as rt from "nsh:rt";
import { append, bindProp, clone, component, each, element, insert, list, prop, setup, template, text } from "nsh:rt";
import { Canvas, Clipboard, Easing, LayoutAnimation, Path2D, Storage, batch, colorScheme, createMotion, effect, host, keymap, mount, nativeComponent, openUrl, pixelRatio, setColorScheme, setTheme, signal, untracked } from "nsh";
import { Menu, Window, windows } from "nsh/desktop";
import { Popover, RichEditor, RichEditorPlugin, StarterKit, TableKit, chain, command, createRichEditor, deleteRange, insertTable, markdown, selectAll, setNodeAttribute } from "nsh/base";
import { platform } from "os";
import { checkForUpdate, downloadUpdate, installOnQuit, shellInfo } from "nsh/updater";

//#region \0nsh-app
(0, rt.target)?.("0.11.0");
setup(null, "{\n  \"cssVars\": {\n    \"theme\": {\n      \"font-sans\": \"Inter\",\n      \"font-mono\": \"Geist Mono\",\n      \"radius\": \"0.75rem\",\n      \"radius-control\": \"0.5rem\"\n    },\n    \"light\": {\n      \"background\": \"#f7f8fa\",\n      \"foreground\": \"#111820\",\n      \"card\": \"#ffffff\",\n      \"card-foreground\": \"#111820\",\n      \"popover\": \"#ffffff\",\n      \"popover-foreground\": \"#111820\",\n      \"primary\": \"#96631a\",\n      \"primary-foreground\": \"#ffffff\",\n      \"secondary\": \"#eef1f6\",\n      \"secondary-foreground\": \"#111820\",\n      \"muted\": \"#eef1f6\",\n      \"muted-foreground\": \"#5f6a7a\",\n      \"accent\": \"#e8ddcd\",\n      \"accent-foreground\": \"#111820\",\n      \"destructive\": \"#d5373c\",\n      \"border\": \"#dde2ea\",\n      \"input\": \"#dde2ea\",\n      \"ring\": \"#96631a\",\n      \"selection\": \"#96631a38\",\n      \"sidebar\": \"#eff1f5\",\n      \"sidebar-foreground\": \"#111820\",\n      \"sidebar-border\": \"#dde2ea\"\n    },\n    \"dark\": {\n      \"background\": \"#222118\",\n      \"foreground\": \"#ffffff\",\n      \"card\": \"#363226\",\n      \"card-foreground\": \"#ffffff\",\n      \"popover\": \"#3a352c\",\n      \"popover-foreground\": \"#ffffff\",\n      \"primary\": \"#cc9630\",\n      \"primary-foreground\": \"#1c1a14\",\n      \"secondary\": \"#38332a\",\n      \"secondary-foreground\": \"#ffffff\",\n      \"muted\": \"#38332a\",\n      \"muted-foreground\": \"#8f8a80\",\n      \"accent\": \"#4e4228\",\n      \"accent-foreground\": \"#ffffff\",\n      \"destructive\": \"#e67b71\",\n      \"border\": \"#423b2d\",\n      \"input\": \"#423b2d\",\n      \"ring\": \"#cc9630\",\n      \"selection\": \"#cc963038\",\n      \"sidebar\": \"#1b1a14\",\n      \"sidebar-foreground\": \"#ffffff\",\n      \"sidebar-border\": \"#262519\"\n    }\n  }\n}\n", null, null, "{\"id\":\"com.mundus.atlas\",\"name\":\"Atlas\",\"version\":\"0.0.5\",\"build\":15,\"development\":true}");

//#endregion
//#region reading-size.ts
const textSize = signal(16);
const codeSize = signal(15);
const interfaceSize = signal(15);
const secondarySize = () => interfaceSize() - 1;
const contentSize = () => interfaceSize() + 1;
const navSize = contentSize;
const navLine = () => interfaceSize() + 7;
function headingFontSize(level) {
	const t = textSize();
	if (level <= 1) return Math.round(t * 1.75);
	if (level === 2) return Math.round(t * 1.375);
	if (level === 3) return Math.round(t * 1.125);
	if (level === 4) return t;
	if (level === 5) return t - 1;
	return t - 2;
}
function headingLineHeight(level) {
	const base = [
		36,
		30,
		26,
		24,
		22,
		20
	][level - 1] ?? 20;
	return Math.round(base * textSize() / 16);
}
for (const [key, size] of [["text", textSize], ["code", codeSize]]) {
	const storageKey = `mundus.atlas.font.${key}`;
	Storage.getItem(storageKey).then((value) => {
		const px = Number(value);
		if (px >= 12 && px <= 24) size.set(px);
	});
}
function setReadingSize(kind, px) {
	if (!Number.isFinite(px) || px < 12 || px > 24) return;
	(kind === "text" ? textSize : codeSize).set(px);
	Storage.setItem(`mundus.atlas.font.${kind}`, String(px));
}

//#endregion
//#region kit.tsx
function Button(props) {
	return (() => {
		const __nsh_hv0 = element("view");
		bindProp(__nsh_hv0, "onPress", () => props.disabled ? void 0 : props.onPress);
		bindProp(__nsh_hv0, "hoverStyle", () => props.disabled ? void 0 : props.hoverStyle);
		prop(__nsh_hv0, "role", "button");
		bindProp(__nsh_hv0, "accessibilityLabel", () => props.primary ? props.label : void 0);
		bindProp(__nsh_hv0, "accessibilityState", () => ({
			selected: !!props.selected,
			disabled: !!props.disabled
		}));
		bindProp(__nsh_hv0, "class", () => `rounded-md border px-3 py-2 ${props.className ?? ""}`);
		bindProp(__nsh_hv0, "style", () => ({
			backgroundColor: props.selected ? props.colors.card : props.colors.background,
			borderColor: props.selected ? props.colors.accent : props.colors.border,
			opacity: props.disabled ? .5 : 1,
			...props.style
		}));
		const __nsh_hv1 = element("text");
		prop(__nsh_hv1, "class", "text-[15px]");
		bindProp(__nsh_hv1, "style", () => ({
			fontWeight: props.primary ? 600 : 400,
			color: props.textColor ?? (props.selected ? props.colors.foreground : props.colors.muted)
		}));
		insert(__nsh_hv1, () => props.label);
		append(__nsh_hv0, __nsh_hv1);
		return __nsh_hv0;
	})();
}
function SectionTitle(props) {
	return (() => {
		const __nsh_hv5 = element("text");
		bindProp(__nsh_hv5, "style", () => ({
			marginBottom: 12,
			color: props.colors.foreground,
			fontSize: interfaceSize() - 1,
			fontWeight: 600,
			lineHeight: interfaceSize() + 6
		}));
		insert(__nsh_hv5, () => props.children);
		return __nsh_hv5;
	})();
}
function PageScroll(props) {
	return (() => {
		const __nsh_hv6 = element("scroll");
		prop(__nsh_hv6, "scrollbar", false);
		prop(__nsh_hv6, "class", "min-h-0 flex-1 px-7 pt-4 pb-8");
		bindProp(__nsh_hv6, "style", () => ({ backgroundColor: props.colors.background }));
		insert(__nsh_hv6, () => props.children);
		return __nsh_hv6;
	})();
}

//#endregion
//#region navigation.json
var navigation_default = [
	{
		"id": "journal",
		"label": "Дневник",
		"icon": "book.closed",
		"footer": false
	},
	{
		"id": "notes",
		"label": "Заметки",
		"icon": "note.text",
		"footer": false
	},
	{
		"id": "tasks",
		"label": "Задачи",
		"icon": "checklist",
		"footer": false,
		"devOnly": true
	},
	{
		"id": "games",
		"label": "Игры",
		"icon": "folder",
		"footer": false,
		"devOnly": true
	},
	{
		"id": "trainings",
		"label": "Тренировки",
		"icon": "figure.run",
		"footer": false,
		"devOnly": true
	},
	{
		"id": "developers",
		"label": "Для разработчиков",
		"icon": "gearshape",
		"footer": true,
		"devOnly": true
	},
	{
		"id": "settings",
		"label": "Настройки",
		"icon": "gearshape",
		"footer": true
	}
];

//#endregion
//#region theme.json
var cssVars = {
	"theme": {
		"font-sans": "Inter",
		"font-mono": "Geist Mono",
		"radius": "0.75rem",
		"radius-control": "0.5rem"
	},
	"light": {
		"background": "#f7f8fa",
		"foreground": "#111820",
		"card": "#ffffff",
		"card-foreground": "#111820",
		"popover": "#ffffff",
		"popover-foreground": "#111820",
		"primary": "#96631a",
		"primary-foreground": "#ffffff",
		"secondary": "#eef1f6",
		"secondary-foreground": "#111820",
		"muted": "#eef1f6",
		"muted-foreground": "#5f6a7a",
		"accent": "#e8ddcd",
		"accent-foreground": "#111820",
		"destructive": "#d5373c",
		"border": "#dde2ea",
		"input": "#dde2ea",
		"ring": "#96631a",
		"selection": "#96631a38",
		"sidebar": "#eff1f5",
		"sidebar-foreground": "#111820",
		"sidebar-border": "#dde2ea"
	},
	"dark": {
		"background": "#222118",
		"foreground": "#ffffff",
		"card": "#363226",
		"card-foreground": "#ffffff",
		"popover": "#3a352c",
		"popover-foreground": "#ffffff",
		"primary": "#cc9630",
		"primary-foreground": "#1c1a14",
		"secondary": "#38332a",
		"secondary-foreground": "#ffffff",
		"muted": "#38332a",
		"muted-foreground": "#8f8a80",
		"accent": "#4e4228",
		"accent-foreground": "#ffffff",
		"destructive": "#e67b71",
		"border": "#423b2d",
		"input": "#423b2d",
		"ring": "#cc9630",
		"selection": "#cc963038",
		"sidebar": "#1b1a14",
		"sidebar-foreground": "#ffffff",
		"sidebar-border": "#262519"
	}
};

//#endregion
//#region themes.ts
function painted(tokens) {
	return {
		background: tokens.background,
		foreground: tokens.foreground,
		muted: tokens["muted-foreground"],
		border: tokens.border,
		accent: tokens.primary,
		card: tokens.card,
		sidebar: tokens.sidebar
	};
}
const previewThemes = [{
	key: "monoatlas",
	name: "MonoAtlas",
	light: painted(cssVars.light),
	dark: painted(cssVars.dark)
}, {
	key: "nu-prosto-mundus",
	name: "Mundus",
	light: {
		background: "#ececeb",
		foreground: "#1c1d1e",
		muted: "#65686a",
		border: "#cbcecd",
		accent: "#43464a",
		card: "#f7f7f6",
		sidebar: "#e2e3e2"
	},
	dark: {
		background: "#17181a",
		foreground: "#e6e7e8",
		muted: "#9a9d9f",
		border: "#34383c",
		accent: "#d7d9da",
		card: "#1f2124",
		sidebar: "#121315"
	}
}];
function accentMark(hex) {
	const n = Number.parseInt(hex.replace("#", ""), 16);
	if (Number.isNaN(n)) return "#ffffff";
	return ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1e3 > 140 ? "#1d1d1f" : "#ffffff";
}

//#endregion
//#region state.ts
/** What a note without a name is called. */
const NOTE_UNTITLED = "Без названия";
/**
* A note's name as it is shown: a note with no name keeps one that reads, so a
* tab, a row or a card never stands blank because the name is an empty string.
*/
function noteLabel(title) {
	return String(title ?? "").trim() || "Без названия";
}
const fallback = {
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
			font_family: "Inter"
		},
		policy: { following: false },
		capabilities: {
			materials: [
				"default",
				"frosted",
				"mica"
			],
			wallpaper_accent: false
		}
	},
	appearanceEditable: false,
	themes: previewThemes,
	colors: previewThemes[0].dark,
	sidebarVisible: true,
	chrome: "tsx"
};
function resolveAppearanceColors(appearance, themes, fallbackColors) {
	const settings = appearance.settings;
	const dark = settings.mode !== "light";
	return (themes.find((item) => item.key === (dark ? settings.dark_theme : settings.light_theme)) ?? themes[0])?.[dark ? "dark" : "light"] ?? fallbackColors;
}
function isSnapshot(value) {
	if (typeof value !== "object" || value === null || !("route" in value) || !isRoute(value.route)) return false;
	if (!("title" in value) || typeof value.title !== "string" || !("todos" in value) || !Array.isArray(value.todos)) return false;
	if (!value.todos.every(isTodo$1) || !("journalEntries" in value) || !Array.isArray(value.journalEntries) || !value.journalEntries.every(isJournalEntry$1)) return false;
	return "version" in value && typeof value.version === "string" && "appearanceEditable" in value && typeof value.appearanceEditable === "boolean" && "themes" in value && Array.isArray(value.themes) && "colors" in value && isColors(value.colors) && "sidebarVisible" in value && typeof value.sidebarVisible === "boolean" && "chrome" in value && (value.chrome === "native" || value.chrome === "tsx");
}
function isRoute(value) {
	return value === "journal" || value === "notes" || value === "tasks" || value === "games" || value === "trainings" || value === "settings" || value === "developers";
}
function isTodo$1(value) {
	return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && "title" in value && typeof value.title === "string" && "is_completed" in value && typeof value.is_completed === "boolean";
}
function isJournalEntry$1(value) {
	return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && "text" in value && typeof value.text === "string" && "createdAt" in value && typeof value.createdAt === "string" && (!("voice" in value) || value.voice === void 0 || isJournalVoice(value.voice));
}
function isJournalVoice(value) {
	return typeof value === "object" && value !== null && "durationMs" in value && typeof value.durationMs === "number" && "data" in value && typeof value.data === "string" && "peaks" in value && Array.isArray(value.peaks) && value.peaks.every((peak) => typeof peak === "number");
}
function isColors(value) {
	if (typeof value !== "object" || value === null) return false;
	return "background" in value && typeof value.background === "string" && "foreground" in value && typeof value.foreground === "string" && "muted" in value && typeof value.muted === "string" && "border" in value && typeof value.border === "string" && "accent" in value && typeof value.accent === "string" && "card" in value && typeof value.card === "string" && "sidebar" in value && typeof value.sidebar === "string";
}

//#endregion
//#region app-shortcuts.ts
const titles = {
	sidebar: "Боковая панель — открыть/скрыть",
	create: "Новая задача",
	search: "Быстрый поиск",
	note: "Новая заметка",
	next: "Следующая вкладка",
	previous: "Предыдущая вкладка",
	close: "Закрыть вкладку",
	reload: "Обновить данные"
};
const names = Object.keys(titles);
const defaults = {
	sidebar: "mod+shift+b",
	create: "mod+n",
	search: "mod+k",
	note: "mod+t",
	next: "ctrl+tab",
	previous: "ctrl+shift+tab",
	close: "mod+w",
	reload: "mod+r"
};
const storageKey = "mundus.atlas.shortcuts.v1";
const shortcuts = signal(defaults);
const recording = signal(null);
const apple = () => keymap.label("mod+k").includes("⌘");
function heldKeys(before, held) {
	const active = [
		held.control && (apple() ? "ctrl" : "mod"),
		held.alt && "alt",
		held.shift && "shift",
		held.platform && (apple() ? "mod" : "cmd")
	].filter(Boolean);
	return [...before.filter((k) => active.includes(k)), ...active.filter((k) => !before.includes(k))];
}
const symbols = {
	left: "←",
	right: "→",
	up: "↑",
	down: "↓",
	escape: "ESC",
	backspace: "⌫",
	enter: "↵"
};
function keyLabel(key) {
	const mod = apple() ? {
		mod: "⌘",
		ctrl: "⌃",
		alt: "⌥",
		shift: "⇧",
		cmd: "⌘"
	} : {
		mod: "CTRL",
		ctrl: "CTRL",
		alt: "ALT",
		shift: "SHIFT",
		cmd: "WIN"
	};
	return symbols[key] ?? mod[key] ?? key.toUpperCase();
}
function baseKey(raw) {
	const key = raw.toLowerCase().replace(/^arrow/, "");
	if (key === " ") return "space";
	const shifted = "~!@#$%^&*()_+{}|:\"<>?".indexOf(key);
	return shifted >= 0 ? "`1234567890-=[]\\;',./"[shifted] : key;
}
function identity(binding) {
	const parts = binding.split("+");
	const key = parts.pop();
	return [...parts.map((m) => m === "mod" ? apple() ? "cmd" : "ctrl" : m).sort(), key].join("+");
}
function valid(binding) {
	const parts = binding.split("+");
	const key = parts.pop();
	const fn = /^f([1-9]|1\d|2[0-4])$/.test(key);
	if (!fn && !/^(?:[a-z0-9]|enter|space|tab|backspace|delete|insert|up|down|left|right|home|end|pageup|pagedown|[-=\[\]\\;\u0027,./`])$/.test(key)) return false;
	if (!parts.every((m) => [
		"ctrl",
		"alt",
		"shift",
		"mod",
		"cmd"
	].includes(m))) return false;
	const id = identity(binding);
	if (new Set(id.split("+")).size !== parts.length + 1) return false;
	return (fn || parts.some((m) => m !== "shift")) && ![
		"ctrl+q",
		"cmd+q",
		"cmd+h",
		"cmd+m",
		"alt+cmd+h",
		"cmd+ctrl+f",
		"alt+f4",
		"f11",
		"alt+tab",
		"ctrl+b",
		"cmd+b"
	].includes(id);
}
function conflict(name, binding) {
	if (/^shift\+[a-z]$/.test(binding)) return `Shift+${binding.slice(-1).toUpperCase()} вводит букву. Добавьте ${apple() ? "⌘ или ⌥" : "Ctrl или Alt"}`;
	if (!valid(binding)) return "Попробуйте другое сочетание";
	const other = names.find((n) => n !== name && identity(shortcuts()[n]) === identity(binding));
	return other ? "Уже используется: " + titles[other] : null;
}
let edited = false;
Storage.getItem(storageKey).then((value) => {
	if (!value || edited) return;
	try {
		const saved = JSON.parse(value);
		const loaded = { ...defaults };
		for (const name of names) if (typeof saved[name] === "string" && valid(saved[name])) loaded[name] = saved[name];
		if (new Set(names.map((n) => identity(loaded[n]))).size === names.length) shortcuts.set(loaded);
	} catch {}
});
async function saveShortcuts(next = defaults) {
	edited = true;
	await Storage.setItem(storageKey, JSON.stringify(next));
	shortcuts.set(next);
}

//#endregion
//#region icons.ts
const glyphs = {
	search: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M17%2017L21%2021%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M19%2011C19%206.58172%2015.4183%203%2011%203C6.58172%203%203%206.58172%203%2011C3%2015.4183%206.58172%2019%2011%2019C15.4183%2019%2019%2015.4183%2019%2011Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	folder: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M8%207H16.75C18.8567%207%2019.91%207%2020.6667%207.50559C20.9943%207.72447%2021.2755%208.00572%2021.4944%208.33329C22%209.08996%2022%2010.1433%2022%2012.25C22%2015.7612%2022%2017.5167%2021.1573%2018.7779C20.7926%2019.3238%2020.3238%2019.7926%2019.7779%2020.1573C18.5167%2021%2016.7612%2021%2013.25%2021H12C7.28595%2021%204.92893%2021%203.46447%2019.5355C2%2018.0711%202%2015.714%202%2011V7.94427C2%206.1278%202%205.21956%202.38032%204.53806C2.65142%204.05227%203.05227%203.65142%203.53806%203.38032C4.21956%203%205.1278%203%206.94427%203C8.10802%203%208.6899%203%209.19926%203.19101C10.3622%203.62712%2010.8418%204.68358%2011.3666%205.73313L12%207%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	journal: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M16%202V6M8%202V6%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M13%204H11C7.22876%204%205.34315%204%204.17157%205.17157C3%206.34315%203%208.22876%203%2012V14C3%2017.7712%203%2019.6569%204.17157%2020.8284C5.34315%2022%207.22876%2022%2011%2022H13C16.7712%2022%2018.6569%2022%2019.8284%2020.8284C21%2019.6569%2021%2017.7712%2021%2014V12C21%208.22876%2021%206.34315%2019.8284%205.17157C18.6569%204%2016.7712%204%2013%204Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M3%2010H21%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M10%2018.5002L9.99999%2013.8474C9.99999%2013.6557%209.86325%2013.5002%209.69458%2013.5002H9M14%2018.4983L15.4855%2013.8923C15.4951%2013.8626%2015.5%2013.8315%2015.5%2013.8002C15.5%2013.6346%2015.3657%2013.5002%2015.2%2013.5002L13%2013.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	check: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M22%2012C22%206.47715%2017.5228%202%2012%202C6.47715%202%202%206.47715%202%2012C2%2017.5228%206.47715%2022%2012%2022C17.5228%2022%2022%2017.5228%2022%2012Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M8%2012.5L10.5%2015L16%209%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	file: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M8%207L16%207%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M8%2011L12%2011%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M13%2021.5V21C13%2018.1716%2013%2016.7574%2013.8787%2015.8787C14.7574%2015%2016.1716%2015%2019%2015H19.5M20%2013.3431V10C20%206.22876%2020%204.34315%2018.8284%203.17157C17.6569%202%2015.7712%202%2012%202C8.22877%202%206.34315%202%205.17157%203.17157C4%204.34314%204%206.22876%204%2010L4%2014.5442C4%2017.7892%204%2019.4117%204.88607%2020.5107C5.06508%2020.7327%205.26731%2020.9349%205.48933%2021.1139C6.58831%2022%208.21082%2022%2011.4558%2022C12.1614%2022%2012.5141%2022%2012.8372%2021.886C12.9044%2021.8623%2012.9702%2021.835%2013.0345%2021.8043C13.3436%2021.6564%2013.593%2021.407%2014.0919%2020.9081L18.8284%2016.1716C19.4065%2015.5935%2019.6955%2015.3045%2019.8478%2014.9369C20%2014.5694%2020%2014.1606%2020%2013.3431Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	gamepad: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M11%2013H13%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M12%209V3%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M20.1526%2020.9174C22.0143%2020.3289%2022.5597%2016.7547%2021.3708%2012.9344C20.1819%209.11398%2017.709%206.49405%2015.8474%207.08259C14.6972%207.44619%2014.6438%208.86174%2013.6968%209.378C13.473%209.5%2013.1595%209.5%2012.5324%209.5H11.4676C10.8405%209.5%2010.527%209.5%2010.3032%209.378C9.35625%208.86174%209.30278%207.44619%208.15264%207.08259C6.29102%206.49405%203.8181%209.11398%202.62922%2012.9344C1.44035%2016.7547%201.98573%2020.3289%203.84736%2020.9174C5.20631%2021.347%206.891%2020.067%208.16417%2017.8583C9.01333%2016.3851%209.39787%2016%2011.1039%2016H12.8961C14.6021%2016%2014.9867%2016.3851%2015.8358%2017.8583C17.109%2020.067%2018.7937%2021.347%2020.1526%2020.9174Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	settings: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M21.3175%207.14139L20.8239%206.28479C20.4506%205.63696%2020.264%205.31305%2019.9464%205.18388C19.6288%205.05472%2019.2696%205.15664%2018.5513%205.36048L17.3311%205.70418C16.8725%205.80994%2016.3913%205.74994%2015.9726%205.53479L15.6357%205.34042C15.2766%205.11043%2015.0004%204.77133%2014.8475%204.37274L14.5136%203.37536C14.294%202.71534%2014.1842%202.38533%2013.9228%202.19657C13.6615%202.00781%2013.3143%202.00781%2012.6199%202.00781H11.5051C10.8108%202.00781%2010.4636%202.00781%2010.2022%202.19657C9.94085%202.38533%209.83106%202.71534%209.61149%203.37536L9.27753%204.37274C9.12465%204.77133%208.84845%205.11043%208.48937%205.34042L8.15249%205.53479C7.73374%205.74994%207.25259%205.80994%206.79398%205.70418L5.57375%205.36048C4.85541%205.15664%204.49625%205.05472%204.17867%205.18388C3.86109%205.31305%203.67445%205.63696%203.30115%206.28479L2.80757%207.14139C2.45766%207.74864%202.2827%208.05227%202.31666%208.37549C2.35061%208.69871%202.58483%208.95918%203.05326%209.48012L4.0843%2010.6328C4.3363%2010.9518%204.51521%2011.5078%204.51521%2012.0077C4.51521%2012.5078%204.33636%2013.0636%204.08433%2013.3827L3.05326%2014.5354C2.58483%2015.0564%202.35062%2015.3168%202.31666%2015.6401C2.2827%2015.9633%202.45766%2016.2669%202.80757%2016.8741L3.30114%2017.7307C3.67443%2018.3785%203.86109%2018.7025%204.17867%2018.8316C4.49625%2018.9608%204.85542%2018.8589%205.57377%2018.655L6.79394%2018.3113C7.25263%2018.2055%207.73387%2018.2656%208.15267%2018.4808L8.4895%2018.6752C8.84851%2018.9052%209.12464%2019.2442%209.2775%2019.6428L9.61149%2020.6403C9.83106%2021.3003%209.94085%2021.6303%2010.2022%2021.8191C10.4636%2022.0078%2010.8108%2022.0078%2011.5051%2022.0078H12.6199C13.3143%2022.0078%2013.6615%2022.0078%2013.9228%2021.8191C14.1842%2021.6303%2014.294%2021.3003%2014.5136%2020.6403L14.8476%2019.6428C15.0004%2019.2442%2015.2765%2018.9052%2015.6356%2018.6752L15.9724%2018.4808C16.3912%2018.2656%2016.8724%2018.2055%2017.3311%2018.3113L18.5513%2018.655C19.2696%2018.8589%2019.6288%2018.9608%2019.9464%2018.8316C20.264%2018.7025%2020.4506%2018.3785%2020.8239%2017.7307L21.3175%2016.8741C21.6674%2016.2669%2021.8423%2015.9633%2021.8084%2015.6401C21.7744%2015.3168%2021.5402%2015.0564%2021.0718%2014.5354L20.0407%2013.3827C19.7887%2013.0636%2019.6098%2012.5078%2019.6098%2012.0077C19.6098%2011.5078%2019.7888%2010.9518%2020.0407%2010.6328L21.0718%209.48012C21.5402%208.95918%2021.7744%208.69871%2021.8084%208.37549C21.8423%208.05227%2021.6674%207.74864%2021.3175%207.14139Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M15.5195%2012C15.5195%2013.933%2013.9525%2015.5%2012.0195%2015.5C10.0865%2015.5%208.51953%2013.933%208.51953%2012C8.51953%2010.067%2010.0865%208.5%2012.0195%208.5C13.9525%208.5%2015.5195%2010.067%2015.5195%2012Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	plus: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M12%204V20%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M4%2012H20%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	trash: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M19.5%205.5L18.8803%2015.5251C18.7219%2018.0864%2018.6428%2019.3671%2018.0008%2020.2879C17.6833%2020.7431%2017.2747%2021.1273%2016.8007%2021.416C15.8421%2022%2014.559%2022%2011.9927%2022C9.42312%2022%208.1383%2022%207.17905%2021.4149C6.7048%2021.1257%206.296%2020.7408%205.97868%2020.2848C5.33688%2019.3626%205.25945%2018.0801%205.10461%2015.5152L4.5%205.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M3%205.5H21M16.0557%205.5L15.3731%204.09173C14.9196%203.15626%2014.6928%202.68852%2014.3017%202.39681C14.215%202.3321%2014.1231%202.27454%2014.027%202.2247C13.5939%202%2013.0741%202%2012.0345%202C10.9688%202%2010.436%202%209.99568%202.23412C9.8981%202.28601%209.80498%202.3459%209.71729%202.41317C9.32164%202.7167%209.10063%203.20155%208.65861%204.17126L8.05292%205.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M9.5%2016.5L9.5%2010.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M14.5%2016.5L14.5%2010.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	sidebar: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M2%2012C2%208.31087%202%206.4663%202.81382%205.15877C3.1149%204.67502%203.48891%204.25427%203.91891%203.91554C5.08116%203%206.72077%203%2010%203H14C17.2792%203%2018.9188%203%2020.0811%203.91554C20.5111%204.25427%2020.8851%204.67502%2021.1862%205.15877C22%206.4663%2022%208.31087%2022%2012C22%2015.6891%2022%2017.5337%2021.1862%2018.8412C20.8851%2019.325%2020.5111%2019.7457%2020.0811%2020.0845C18.9188%2021%2017.2792%2021%2014%2021H10C6.72077%2021%205.08116%2021%203.91891%2020.0845C3.48891%2019.7457%203.1149%2019.325%202.81382%2018.8412C2%2017.5337%202%2015.6891%202%2012Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M9.5%203L9.5%2021%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M5%207H6M5%2010H6%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	mic: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M17%207V11C17%2013.7614%2014.7614%2016%2012%2016C9.23858%2016%207%2013.7614%207%2011V7C7%204.23858%209.23858%202%2012%202C14.7614%202%2017%204.23858%2017%207Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M17%207H14M17%2011H14%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M20%2011C20%2015.4183%2016.4183%2019%2012%2019M12%2019C7.58172%2019%204%2015.4183%204%2011M12%2019V22M12%2022H15M12%2022H9%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	copy: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M9%2015C9%2012.1716%209%2010.7574%209.87868%209.87868C10.7574%209%2012.1716%209%2015%209L16%209C18.8284%209%2020.2426%209%2021.1213%209.87868C22%2010.7574%2022%2012.1716%2022%2015V16C22%2018.8284%2022%2020.2426%2021.1213%2021.1213C20.2426%2022%2018.8284%2022%2016%2022H15C12.1716%2022%2010.7574%2022%209.87868%2021.1213C9%2020.2426%209%2018.8284%209%2016L9%2015Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M16.9999%209C16.9975%206.04291%2016.9528%204.51121%2016.092%203.46243C15.9258%203.25989%2015.7401%203.07418%2015.5376%202.90796C14.4312%202%2012.7875%202%209.5%202C6.21252%202%204.56878%202%203.46243%202.90796C3.25989%203.07417%203.07418%203.25989%202.90796%203.46243C2%204.56878%202%206.21252%202%209.5C2%2012.7875%202%2014.4312%202.90796%2015.5376C3.07417%2015.7401%203.25989%2015.9258%203.46243%2016.092C4.51121%2016.9528%206.04291%2016.9975%209%2016.9999%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	sliders: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M3.99963%205.00055L9.99963%205.00031%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M12.9996%205.00031L19.9996%205.00031%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M15.9996%209.00031L15.9996%2015.0003%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M9.99963%202.00031L9.99963%208.00031%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M11.9996%2016.0003L11.9996%2022.0003%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M15.9996%2012.0001L19.9996%2012.0003%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M3.99963%2012.0005L12.9996%2012.0003%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M11.9996%2019.0003L19.9996%2019.0003%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M3.99963%2019.0005L8.99963%2019.0003%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	keyboard: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M14.5%207H9.5C6.21252%207%204.56878%207%203.46243%207.90796C3.25989%208.07418%203.07418%208.25989%202.90796%208.46243C2%209.56878%202%2011.2125%202%2014.5C2%2017.7875%202%2019.4312%202.90796%2020.5376C3.07418%2020.7401%203.25989%2020.9258%203.46243%2021.092C4.56878%2022%206.21252%2022%209.5%2022H14.5C17.7875%2022%2019.4312%2022%2020.5376%2021.092C20.7401%2020.9258%2020.9258%2020.7401%2021.092%2020.5376C22%2019.4312%2022%2017.7875%2022%2014.5C22%2011.2125%2022%209.56878%2021.092%208.46243C20.9258%208.25989%2020.7401%208.07418%2020.5376%207.90796C19.4312%207%2017.7875%207%2014.5%207Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M12%207V5C12%204.44772%2012.4477%204%2013%204C13.5523%204%2014%203.55228%2014%203V2%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M7%2012L8%2012%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M11.5%2012L12.5%2012%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M16%2012L17%2012%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M7%2017L17%2017%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	download: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M3.09477%2010.0002C3.03217%2010.4572%202.99976%2010.9247%202.99976%2011.4002C2.99976%2016.7021%207.02919%2021.0002%2011.9998%2021.0002C16.9703%2021.0002%2020.9998%2016.7021%2020.9998%2011.4002C20.9998%2010.9247%2020.9673%2010.4572%2020.9047%2010.0002%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M11.9998%2013.0002L11.9998%203.0002M11.9998%2013.0002C11.2995%2013.0002%209.99129%2011.0059%209.49976%2010.5002M11.9998%2013.0002C12.7%2013.0002%2014.0082%2011.0059%2014.4998%2010.5002%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	bug: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M3.01309%204.99084C2.89323%206.05084%203.55249%208.42285%206.48923%208.42285%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M17.5951%208.38081C18.8357%208.57881%2021.1132%207.49881%2020.9957%205.00281%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M20.9928%2020.9989C21.0528%2019.9429%2020.1777%2017.5549%2017.599%2017.4229%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M6.45163%2017.4708C5.65013%2017.2308%203.01306%2018.3348%203.01306%2020.9988%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M9.3299%206.11884C9.35388%205.09884%209.84533%202.99884%2012.0029%202.99884C13.9208%202.99884%2014.5861%204.61884%2014.676%206.11884M6.26131%209.41884C6.38118%208.63884%207.29216%206.81484%209.36586%206.63484C11.4635%206.55564%2014.3403%206.58684%2014.8797%206.67084C15.5869%206.73377%2017.2951%207.43884%2017.7506%209.41884C17.9124%2010.4388%2017.8285%2011.8788%2017.8524%2012.7188C17.8165%2013.5588%2017.9207%2015.2623%2017.7565%2016.1388C17.6367%2017.0988%2016.9894%2018.4668%2016.1024%2019.3068C14.7838%2020.7228%2011.1639%2022.2108%208.03534%2019.4508C6.41713%2017.8908%206.30925%2016.3788%206.18939%2015.7788C6.15725%2015.4571%206.15875%2013.8763%206.16541%2012.3588C6.14144%2011.046%206.17235%209.78063%206.26131%209.41884Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M3.01306%2012.8988H5.9498%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M20.9929%2012.8988L18.1161%2012.8988%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M12.0033%2016.4988L12.0033%2020.2788%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	close: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M19.0005%204.99988L5.00049%2018.9999M5.00049%204.99988L19.0005%2018.9999%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	week: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M16%202V6M8%202V6%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M13%204H11C7.22876%204%205.34315%204%204.17157%205.17157C3%206.34315%203%208.22876%203%2012V14C3%2017.7712%203%2019.6569%204.17157%2020.8284C5.34315%2022%207.22876%2022%2011%2022H13C16.7712%2022%2018.6569%2022%2019.8284%2020.8284C21%2019.6569%2021%2017.7712%2021%2014V12C21%208.22876%2021%206.34315%2019.8284%205.17157C18.6569%204%2016.7712%204%2013%204Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M3%2010H21%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M11%2014H16M8%2014H8.00898M13%2018H8M16%2018H15.991%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	dumbbell: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M7.73438%2013.7323C7.73438%2013.7323%208.63984%2012.5102%209.23438%2012.2319C11.0292%2011.3915%2011.3943%2011.0263%2012.2344%209.23091C12.5127%208.63618%2013.7344%207.73044%2013.7344%207.73044M10.2344%2016.2331C10.2344%2016.2331%2011.4561%2015.3273%2011.7344%2014.7326C12.5745%2012.9373%2012.9396%2012.5721%2014.7344%2011.7317C15.3289%2011.4533%2016.2344%2010.2312%2016.2344%2010.2312%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M14.4311%202.89207C14.938%202.38343%2015.7611%202.38212%2016.2696%202.88916L21.0814%207.68726C21.5899%208.1943%2021.5912%209.01767%2021.0843%209.52632L19.5557%2011.0603C19.0488%2011.5689%2018.2257%2011.5702%2017.7172%2011.0632L12.9054%206.26507C12.397%205.75803%2012.3957%204.93466%2012.9025%204.42601L14.4311%202.89207Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M4.41377%2012.9022C4.92065%2012.3936%205.74376%2012.3923%206.25225%2012.8993L11.0641%2017.6974C11.5725%2018.2045%2011.5738%2019.0278%2011.067%2019.5365L9.53836%2021.0704C9.03148%2021.5791%208.20837%2021.5804%207.69988%2021.0733L2.88808%2016.2752C2.37959%2015.7682%202.37829%2014.9448%202.88517%2014.4362L4.41377%2012.9022Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M17.9377%203.45254C19.8201%200.985467%2023.14%203.8401%2020.5431%206.02872M3.37811%2017.9773C0.998473%2019.9687%203.99782%2023.1586%206.06742%2020.4657%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	activity: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M2%2012H5L6.5%208L9%2015L10.5%2012H12.5L14.5%207L16.5%2017L19%2012H22%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	clock: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%2210%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M12%208V12L14%2014%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	filter: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M8.85746%2012.5061C6.36901%2010.6456%204.59564%208.59915%203.62734%207.44867C3.3276%207.09253%203.22938%206.8319%203.17033%206.3728C2.96811%204.8008%202.86701%204.0148%203.32795%203.5074C3.7889%203%204.60404%203%206.23433%203H17.7657C19.396%203%2020.2111%203%2020.672%203.5074C21.133%204.0148%2021.0319%204.8008%2020.8297%206.37281C20.7706%206.83191%2020.6724%207.09254%2020.3726%207.44867C19.403%208.60062%2017.6261%2010.6507%2015.1326%2012.5135C14.907%2012.6821%2014.7583%2012.9567%2014.7307%2013.2614C14.4837%2015.992%2014.2559%2017.4876%2014.1141%2018.2442C13.8853%2019.4657%2012.1532%2020.2006%2011.226%2020.8563C10.6741%2021.2466%2010.0043%2020.782%209.93278%2020.1778C9.79643%2019.0261%209.53961%2016.6864%209.25927%2013.2614C9.23409%2012.9539%209.08486%2012.6761%208.85746%2012.5061Z%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	sort: "data:image/svg+xml,%3Csvg%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%0A%3Cpath%20d%3D%22M7%204V20%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M17%2019L17%204%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M10%206.99998C10%206.99998%207.79053%204.00001%206.99998%204C6.20942%203.99999%204%207%204%207%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M20%2017C20%2017%2017.7905%2020%2017%2020C16.2094%2020%2014%2017%2014%2017%22%20stroke%3D%22currentColor%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	note: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%0A%3Cpath%20d%3D%22M9.99219%2011H13.4922M9.99219%207H16.9922%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M12.9922%202H12.4922C8.72096%202%206.83533%202%205.66376%203.17158C4.49219%204.34315%204.49219%206.22877%204.49219%2010V14C4.49219%2017.7712%204.49219%2019.6569%205.66376%2020.8284C6.83533%2022%208.72095%2022%2012.4922%2022H12.9922C16.7634%2022%2018.649%2022%2019.8206%2020.8284C20.9922%2019.6569%2020.9922%2017.7712%2020.9922%2014V10C20.9922%206.22877%2020.9922%204.34315%2019.8206%203.17157C18.649%202%2016.7634%202%2012.9922%202Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M5.99219%206H2.99219M5.99219%2012H2.99219M5.99219%2018H2.99219%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	palette: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%0A%3Cpath%20d%3D%22M21.8205%2010.4127C22.062%2011.8519%2022.1827%2012.5715%2021.2423%2013.9326C21.1459%2014.0722%2020.8966%2014.3713%2020.777%2014.4911C19.6103%2015.6586%2018.4308%2015.6586%2016.0716%2015.6586H14.1392C13.5085%2015.6586%2013.1931%2015.6586%2012.9639%2015.7142C11.9586%2015.9581%2011.3031%2016.9391%2011.453%2017.9755C11.4872%2018.2118%2011.6043%2018.5085%2011.8386%2019.102C11.9345%2019.3449%2011.9824%2019.4664%2012.0136%2019.7304C12.1292%2020.7084%2011.0869%2021.9508%2010.1158%2021.9926C9.85358%2022.0039%209.83681%2022.0002%209.80326%2021.9926C7.66174%2021.51%205.66204%2020.3123%204.18389%2018.4421C0.736789%2014.0808%201.43146%207.71364%205.73548%204.22064C10.0395%200.727643%2016.323%201.43156%2019.7701%205.79289C20.868%207.1819%2021.5457%208.77438%2021.8205%2010.4127Z%22%20stroke%3D%22currentColor%22%20fill-rule%3D%22evenodd%22%20clip-rule%3D%22evenodd%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M7.36719%207.74976H7.24219M7.49219%207.74976C7.49219%207.88783%207.38026%207.99976%207.24219%207.99976C7.10412%207.99976%206.99219%207.88783%206.99219%207.74976C6.99219%207.61169%207.10412%207.49976%207.24219%207.49976C7.38026%207.49976%207.49219%207.61169%207.49219%207.74976Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M7.36719%2015.7498H7.24219M7.49219%2015.7498C7.49219%2015.8878%207.38026%2015.9998%207.24219%2015.9998C7.10412%2015.9998%206.99219%2015.8878%206.99219%2015.7498C6.99219%2015.6117%207.10412%2015.4998%207.24219%2015.4998C7.38026%2015.4998%207.49219%2015.6117%207.49219%2015.7498Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M11.8672%205.74976H11.7422M11.9922%205.74976C11.9922%205.88783%2011.8803%205.99976%2011.7422%205.99976C11.6041%205.99976%2011.4922%205.88783%2011.4922%205.74976C11.4922%205.61169%2011.6041%205.49976%2011.7422%205.49976C11.8803%205.49976%2011.9922%205.61169%2011.9922%205.74976Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M16.3672%207.74976H16.2422M16.4922%207.74976C16.4922%207.88783%2016.3803%207.99976%2016.2422%207.99976C16.1041%207.99976%2015.9922%207.88783%2015.9922%207.74976C15.9922%207.61169%2016.1041%207.49976%2016.2422%207.49976C16.3803%207.49976%2016.4922%207.61169%2016.4922%207.74976Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M18.3672%2011.7498H18.2422M18.4922%2011.7498C18.4922%2011.8878%2018.3803%2011.9998%2018.2422%2011.9998C18.1041%2011.9998%2017.9922%2011.8878%2017.9922%2011.7498C17.9922%2011.6117%2018.1041%2011.4998%2018.2422%2011.4998C18.3803%2011.4998%2018.4922%2011.6117%2018.4922%2011.7498Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3Cpath%20d%3D%22M5.86719%2011.7498H5.74219M5.99219%2011.7498C5.99219%2011.8878%205.88026%2011.9998%205.74219%2011.9998C5.60412%2011.9998%205.49219%2011.8878%205.49219%2011.7498C5.49219%2011.6117%205.60412%2011.4998%205.74219%2011.4998C5.88026%2011.4998%205.99219%2011.6117%205.99219%2011.7498Z%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%0A%3C%2Fsvg%3E%0A",
	code: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M7.5%207L3%2012L7.5%2017%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M13%204L11%2020%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M16.5%207L21%2012L16.5%2017%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	arrowLeft: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M14.5%206L8.5%2012L14.5%2018%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	arrowRight: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M9.5%2018L15.5%2012L9.5%206%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	menu: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%207h16M4%2012h16M4%2017h16%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	home: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4.5%2010.7%2012%204l7.5%206.7M6.5%209.5V19a1%201%200%200%200%201%201h9a1%201%200%200%200%201-1V9.5M10%2020v-5.5h4V20%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	windowMin: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M6%2012h12%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	windowMax: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%3Crect%20x%3D%226.5%22%20y%3D%226.5%22%20width%3D%2211%22%20height%3D%2211%22%20rx%3D%221.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%2F%3E%3C%2Fsvg%3E%0A",
	windowClose: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22m6%206%2012%2012M18%206%206%2018%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%3C%2Fsvg%3E%0A"
};

//#endregion
//#region glyph.tsx
function Glyph(props) {
	return (() => {
		const __nsh_hv0 = element("image");
		bindProp(__nsh_hv0, "src", () => glyphs[props.name]);
		bindProp(__nsh_hv0, "style", () => ({
			width: props.size ?? 16,
			height: props.size ?? 16,
			tintColor: props.color
		}));
		return __nsh_hv0;
	})();
}

//#endregion
//#region interface-layout.ts
const layoutGlide = {
	type: "easeOut",
	duration: 320
};
const key = "mundus.atlas.layout.v1";
const layout = signal("rail");
let chosen = false;
const currentLayout = () => layout();
const tabsShown = () => false;
function chooseLayout(next) {
	chosen = true;
	if (layout() !== next) {
		LayoutAnimation.configureNext({
			duration: layoutGlide.duration,
			create: {
				type: "easeOut",
				duration: 200
			},
			update: layoutGlide,
			delete: void 0
		});
		layout.set(next);
	}
	Storage.setItem(key, next);
}
Storage.getItem(key).then((value) => {
	const saved = value === "rail" || value === "spaces" ? value : "rail";
	if (!chosen) layout.set(saved);
});

//#endregion
//#region chrome.tsx
const TITLEBAR_HEIGHT = 48;
const CARD_GAP = 8;
const TITLEBAR_TOP_PAD = -6;
const SIDEBAR_WIDTH = 240;
const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 420;
const ROW_HEIGHT = 32;
const NAV_ROW_HEIGHT = 40;
const CONTROL_RADIUS = 6;
const ROW_RADIUS = 8;
const NAV_ROW_RADIUS = 10;
const CLUSTER_START_MACOS = 88;
const CLUSTER_START = 16;
const TRAILING_INSET = 16;
const CAPTION_BUTTON_SIZE = 24;
const SIDEBAR_COLLAPSE_BELOW = 150;
const HAIR = 2;
const FOOT_BUTTON_SIZE = 40;
const FOOT_GLYPH_SIZE = 20;
const TOGGLE_SIZE = 24;
const PAGE_GAP = 4;
const closeHovered = signal(false);
function animateTabs() {
	LayoutAnimation.configureNext({
		duration: 160,
		create: {
			type: "easeOut",
			duration: 160
		},
		update: {
			type: "easeOut",
			duration: 160
		},
		delete: {
			type: "easeIn",
			duration: 120
		}
	});
}
function animateSearchLeave() {
	LayoutAnimation.configureNext({
		duration: 120,
		delete: {
			type: "easeIn",
			duration: 100
		}
	});
}
const SIDEBAR_HIDE_MS = 150;
const SIDEBAR_OPEN_MS = 100;
const SIDEBAR_MOTION_MS = 150;
/** How long a toggle runs: hiding is slower than opening by design. */
function sidebarMotionMs(open) {
	return open ? 100 : 150;
}
const sidebarWidth = signal(240);
const sidebarRest = signal(240);
const SIDEBAR_WIDTH_KEY = "mundus.atlas.sidebar-width.v1";
let sidebarTween = null;
let sidebarScheduled = false;
function clampedSidebarWidth(px) {
	if (!Number.isFinite(px)) return 240;
	return Math.min(420, Math.max(200, Math.round(px)));
}
function sidebarRestingWidth() {
	return sidebarRest();
}
function resizeSidebar(px) {
	if (sidebarTween && sidebarTween.to === 0) return;
	const width = clampedSidebarWidth(px);
	sidebarTween = null;
	sidebarRest.set(width);
	sidebarWidth.set(width);
}
function saveSidebarWidth() {
	Storage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarRest()));
}
Storage.getItem(SIDEBAR_WIDTH_KEY).then((value) => {
	const px = Number(value);
	if (!value || !Number.isFinite(px)) return;
	const width = clampedSidebarWidth(px);
	sidebarRest.set(width);
	if (!sidebarTween) sidebarWidth.set(width);
});
function easeOut(t) {
	const x2 = .58;
	let u = t;
	for (let i = 0; i < 6; i++) {
		const x = 3 * (1 - u) * u * u * x2 + u * u * u;
		const slope = 6 * (1 - u) * u * x2 + 3 * u * u * .42000000000000004;
		if (Math.abs(slope) < 1e-6) break;
		u = Math.min(1, Math.max(0, u - (x - t) / slope));
	}
	return 3 * (1 - u) * u * u + u * u * u;
}
function sidebarWidthAt(from, to, elapsed, duration = 150) {
	const t = duration <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / duration));
	return from + (to - from) * easeOut(t);
}
function sidebarFrame(now) {
	const tween = sidebarTween;
	if (!tween) return sidebarWidth();
	if (now - tween.started >= tween.duration) {
		sidebarTween = null;
		sidebarWidth.set(tween.to);
		return tween.to;
	}
	const value = sidebarWidthAt(tween.from, tween.to, now - tween.started, tween.duration);
	sidebarWidth.set(value);
	return value;
}
function scheduleSidebar() {
	if (sidebarScheduled || !sidebarTween) return;
	sidebarScheduled = true;
	requestAnimationFrame(() => {
		sidebarScheduled = false;
		if (!sidebarTween) return;
		sidebarFrame(Date.now());
		scheduleSidebar();
	});
}
function animateSidebar(open, now) {
	const to = open ? sidebarRest() : 0;
	const from = sidebarWidth();
	if (from === to) {
		sidebarTween = null;
		return;
	}
	sidebarTween = {
		from,
		to,
		started: now ?? Date.now(),
		duration: sidebarMotionMs(open)
	};
	if (now === void 0) scheduleSidebar();
}
function sidebarInset() {
	return tabsShown() ? 0 : sidebarWidth();
}
/**
* The seam between the bar and the page: a drag on it sets the bar's width and
* the page follows, the way a pane's divider does. It covers the gap the page
* keeps from the bar, and a hair on either side of it, so the place a hand
* reaches for — the page's own left edge — is the place that answers; it draws
* nothing, and the pointer alone says it is there (`col-resize`).
*
* It belongs beside the bar, not inside it: a drag is the view it started on,
* and the bar's box is rebuilt whenever its width changes, which would leave
* the hand holding a view that is gone. Nothing of its own changes with the
* width but the `left` it keeps to.
*/
function SidebarEdge(props) {
	let grabbed = 0;
	let closed = false;
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "role", "adjustable");
		prop(__nsh_hv0, "accessibilityLabel", "Ширина боковой панели");
		prop(__nsh_hv0, "class", "absolute top-0 bottom-0");
		bindProp(__nsh_hv0, "style", () => ({
			left: sidebarInset() - HAIR,
			zIndex: 15,
			width: 13,
			cursor: "col-resize",
			pointerEvents: sidebarInset() > 0 && !props.dimmed() ? "auto" : "none"
		}));
		prop(__nsh_hv0, "onStartShouldSetResponder", (event) => {
			grabbed = sidebarRestingWidth() - event.pageX;
			closed = false;
			return true;
		});
		prop(__nsh_hv0, "onResponderMove", (event) => {
			if (closed) return;
			const width = event.pageX + grabbed;
			if (width < SIDEBAR_COLLAPSE_BELOW) {
				closed = true;
				props.onCollapse();
				return;
			}
			resizeSidebar(width);
		});
		prop(__nsh_hv0, "onResponderRelease", () => {
			if (!closed) saveSidebarWidth();
		});
		prop(__nsh_hv0, "onResponderTerminate", () => {
			if (!closed) saveSidebarWidth();
		});
		return __nsh_hv0;
	})();
}
function surfaceWash(dark, alpha = .05) {
	return dark ? `rgba(235,235,235,${alpha})` : `rgba(26,26,26,${alpha})`;
}
function hoverWash(dark) {
	return surfaceWash(dark, dark ? .11 : .06);
}
/**
* The window shell: the ground the page lies on, and the sidebar's fill. It is
* the palette's own colour, not a mix worked out here: a ground derived from the
* page kept the page's hue at full strength and read ginger against the
* reference, whose sidebar is a desaturated brown.
*/
function shellFill(colors) {
	return colors.sidebar;
}
/**
* A plate raised over the shell: the row being read, a foot button that is lit.
* A small step, taken from the ground rather than from the page, so a selected
* row reads as a shade of the sidebar and not as a card lying on it.
*/
function raisedFill(colors, dark) {
	return mixHex(colors.sidebar, dark ? "#ffffff" : "#000000", .03);
}
function titlebarControlTop(size) {
	return CLUSTER_START + (TOGGLE_SIZE - size) / 2 + -6 / 2;
}
function pageTopInset() {
	return tabsShown() ? 48 : 8;
}
const TAB_HEIGHT = 32;
const TAB_TILE_WIDTH = 28;
const TAB_TILE_HEIGHT = 22;
const TAB_CLOSE_SIZE = 20;
const TAB_CLOSE_ROOM = 28;
const TAB_WIDTH = 300;
const TAB_TILE_PAD = 5;
const TAB_ICON_ONLY = 38;
const TAB_NAME_FITS = 96;
function tabChipWidth(room, count) {
	if (!(room > 0) || count < 1) return TAB_WIDTH;
	const fit = Math.floor((room - TAB_GAP * (count - 1)) / count);
	return Math.max(TAB_ICON_ONLY, Math.min(TAB_WIDTH, fit));
}
const TAB_FADE = 22;
const TAB_GAP = 2;
const TILE_JOURNAL = {
	top: "#ff8f3d",
	bottom: "#ff6800"
};
const TILE_NOTES = {
	top: "#3f7fd6",
	bottom: "#1f4fa8"
};
const TILE_GAMES = {
	top: "#a02b3c",
	bottom: "#6b1224"
};
const TILE_TASKS = {
	top: "#2d9e5f",
	bottom: "#1a6b3d"
};
const TILE_TRAININGS = {
	top: "#7b5cd6",
	bottom: "#4a2fa8"
};
const TILE_NEUTRAL = {
	top: "#565d69",
	bottom: "#333944"
};
function pageFace(route) {
	if (route === "journal") return TILE_JOURNAL;
	if (route === "notes") return TILE_NOTES;
	if (route === "games") return TILE_GAMES;
	if (route === "tasks") return TILE_TASKS;
	if (route === "trainings") return TILE_TRAININGS;
	return TILE_NEUTRAL;
}
function tabTileGradient(route, colors, dark) {
	const face = pageFace(route);
	if (dark) return face;
	return {
		top: mixHex(face.top, colors.card, .62),
		bottom: mixHex(face.bottom, colors.card, .5)
	};
}
function tabChipPlate(colors, state) {
	return mixHex(shellFill(colors), colors.foreground, state.active ? .1 : state.over ? .07 : .04);
}
function tabGlyph(route) {
	if (route === "journal") return "journal";
	if (route === "games") return "gamepad";
	if (route === "settings") return "settings";
	if (route === "tasks") return "check";
	return "note";
}
function PageTile(props) {
	const face = () => tabTileGradient(props.route, props.colors, props.dark);
	const ink = () => props.dark ? "#ffffff" : accentMark(face().top);
	const sheen = colorAlpha("#ffffff", .16);
	return (() => {
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "relative shrink-0");
		bindProp(__nsh_hv1, "testID", () => props.testID);
		prop(__nsh_hv1, "style", {
			width: TAB_TILE_WIDTH,
			height: TAB_TILE_HEIGHT
		});
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "absolute");
		bindProp(__nsh_hv2, "style", () => ({
			left: 0,
			right: 0,
			top: 1,
			height: TAB_TILE_HEIGHT,
			borderRadius: 5,
			backgroundColor: colorAlpha("#000000", props.dark ? .3 : .1)
		}));
		const __nsh_hv3 = element("view");
		prop(__nsh_hv3, "class", "absolute items-center justify-center overflow-hidden");
		bindProp(__nsh_hv3, "style", () => ({
			left: 0,
			top: 0,
			width: TAB_TILE_WIDTH,
			height: TAB_TILE_HEIGHT,
			borderRadius: 5,
			backgroundImage: `linear-gradient(180deg, ${face().top} 0%, ${face().bottom} 100%)`,
			borderWidth: 1,
			borderColor: colorAlpha("#ffffff", .14)
		}));
		const __nsh_hv4 = element("view");
		prop(__nsh_hv4, "class", "absolute");
		bindProp(__nsh_hv4, "style", () => ({
			left: 0,
			right: 0,
			top: 0,
			bottom: 0,
			borderRadius: 5,
			backgroundImage: `linear-gradient(180deg, ${sheen} 0%, ${colorAlpha("#ffffff", 0)} 100%)`,
			pointerEvents: "none"
		}));
		append(__nsh_hv3, __nsh_hv4);
		insert(__nsh_hv3, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: 14,
			get color() {
				return ink();
			}
		}));
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv3);
		return __nsh_hv1;
	})();
}
function TabChip(props) {
	const over = signal(false);
	const closeOver = signal(false);
	const plate = () => tabChipPlate(props.colors, {
		active: props.tab.active,
		over: over()
	});
	const ink = (t) => mixHex(shellFill(props.colors), props.colors.foreground, t);
	return (() => {
		const __nsh_hv5 = element("view");
		bindProp(__nsh_hv5, "onPress", () => props.onSelect);
		prop(__nsh_hv5, "onContextMenu", (event) => props.onMenu?.(event.pagePosition));
		bindProp(__nsh_hv5, "sharedBounds", () => `tab-${props.tab.key}`);
		prop(__nsh_hv5, "sharedTransition", layoutGlide);
		bindProp(__nsh_hv5, "testID", () => `tab-${props.tab.key}`);
		prop(__nsh_hv5, "role", "button");
		bindProp(__nsh_hv5, "accessibilityLabel", () => props.tab.label);
		bindProp(__nsh_hv5, "accessibilityState", () => ({ selected: props.tab.active }));
		prop(__nsh_hv5, "onMouseEnter", () => over.set(true));
		prop(__nsh_hv5, "onMouseLeave", () => over.set(false));
		prop(__nsh_hv5, "desktop", { windowDrag: false });
		prop(__nsh_hv5, "class", "flex-row items-center");
		bindProp(__nsh_hv5, "style", () => ({
			height: TAB_HEIGHT,
			width: props.width,
			minWidth: TAB_ICON_ONLY,
			flexShrink: 1,
			paddingLeft: TAB_TILE_PAD,
			paddingRight: props.compact ? TAB_TILE_PAD : TAB_CLOSE_ROOM,
			gap: props.compact ? 0 : 8,
			borderRadius: 6,
			backgroundColor: plate(),
			cursor: "pointer"
		}));
		const __nsh_hv6 = element("view");
		prop(__nsh_hv6, "class", "relative whitespace-nowrap");
		prop(__nsh_hv6, "style", {
			flexGrow: 1,
			flexShrink: 1,
			minWidth: 0,
			overflow: "hidden"
		});
		const __nsh_hv7 = element("text");
		bindProp(__nsh_hv7, "style", () => ({
			fontSize: interfaceSize(),
			lineHeight: 20,
			fontWeight: props.tab.active ? 600 : 500,
			color: props.tab.active ? props.colors.foreground : props.colors.muted
		}));
		insert(__nsh_hv7, () => props.tab.label);
		const __nsh_hv8 = element("view");
		prop(__nsh_hv8, "class", "absolute");
		bindProp(__nsh_hv8, "style", () => ({
			right: 0,
			top: 0,
			width: TAB_FADE,
			height: 20,
			backgroundImage: `linear-gradient(90deg, ${colorAlpha(plate(), 0)} 0%, ${plate()} 100%)`
		}));
		append(__nsh_hv6, __nsh_hv7);
		append(__nsh_hv6, __nsh_hv8);
		append(__nsh_hv5, __nsh_hv6);
		insert(__nsh_hv5, component(PageTile, {
			get route() {
				return props.tab.route;
			},
			get icon() {
				return tabGlyph(props.tab.route);
			},
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			}
		}), __nsh_hv6);
		insert(__nsh_hv5, () => !props.compact && (() => {
			const __nsh_hv9 = element("view");
			prop(__nsh_hv9, "onPress", () => props.onClose());
			prop(__nsh_hv9, "role", "button");
			bindProp(__nsh_hv9, "accessibilityLabel", () => `Закрыть ${props.tab.label}`);
			prop(__nsh_hv9, "onMouseEnter", () => closeOver.set(true));
			prop(__nsh_hv9, "onMouseLeave", () => closeOver.set(false));
			prop(__nsh_hv9, "class", "absolute items-center justify-center");
			bindProp(__nsh_hv9, "hoverStyle", () => ({ backgroundColor: ink(.18) }));
			prop(__nsh_hv9, "desktop", { windowDrag: false });
			bindProp(__nsh_hv9, "style", () => ({
				right: 4,
				top: 6,
				width: TAB_CLOSE_SIZE,
				height: TAB_CLOSE_SIZE,
				borderRadius: 6,
				opacity: props.tab.active || over() ? 1 : 0,
				cursor: "pointer"
			}));
			insert(__nsh_hv9, component(Glyph, {
				name: "close",
				size: 12,
				get color() {
					return closeOver() ? props.colors.foreground : props.colors.muted;
				}
			}));
			return __nsh_hv9;
		})());
		return __nsh_hv5;
	})();
}
function channel(hex, shift) {
	const h = hex.trim().replace("#", "");
	if (h.length !== 6) return null;
	const n = Number.parseInt(h, 16);
	if (Number.isNaN(n)) return null;
	return n >> shift & 255;
}
function mixHex(from, to, t) {
	const fr = channel(from, 16);
	const fg = channel(from, 8);
	const fb = channel(from, 0);
	const tr = channel(to, 16);
	const tg = channel(to, 8);
	const tb = channel(to, 0);
	if (fr === null || fg === null || fb === null || tr === null || tg === null || tb === null) return from;
	const mix = (a, b) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
	return `#${mix(fr, tr)}${mix(fg, tg)}${mix(fb, tb)}`;
}
function colorAlpha(hex, alpha) {
	const r = channel(hex, 16);
	const g = channel(hex, 8);
	const b = channel(hex, 0);
	if (r === null || g === null || b === null) return hex;
	return `rgba(${r},${g},${b},${alpha})`;
}
function navInk(_selected, _hot, colors) {
	return mixHex(colors.muted, colors.foreground, .4);
}
function hostOs() {
	const name = platform();
	if (name === "darwin" || name === "macos") return "macos";
	if (name === "win32" || name === "windows") return "windows";
	return name;
}
function drawsCaptionButtons(os, reservedRight) {
	return (os === "windows" || os === "linux") && reservedRight === 0;
}
function drawsWindowMenu(os) {
	return os !== "macos";
}
function WindowMenuRows(props) {
	const wash = hoverWash(props.dark);
	return (() => {
		const __nsh_hv10 = element("view");
		prop(__nsh_hv10, "class", "flex-col");
		insert(__nsh_hv10, () => props.items.map((item) => item.type === "header" ? (() => {
			const __nsh_hv11 = element("text");
			prop(__nsh_hv11, "class", "px-2 pb-1 pt-1 text-[13px] font-medium");
			bindProp(__nsh_hv11, "style", () => ({ color: props.colors.muted }));
			insert(__nsh_hv11, () => item.label);
			return __nsh_hv11;
		})() : item.type === "separator" ? (() => {
			const __nsh_hv12 = element("view");
			prop(__nsh_hv12, "class", "mx-1 my-1");
			bindProp(__nsh_hv12, "style", () => ({
				height: 1,
				backgroundColor: props.colors.border
			}));
			return __nsh_hv12;
		})() : item.type === "submenu" ? component(WindowMenuSubmenu, {
			get label() {
				return item.label;
			},
			get items() {
				return item.items;
			},
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			},
			get onAction() {
				return props.onAction;
			},
			get onCloseAll() {
				return props.onCloseAll;
			}
		}) : (() => {
			const __nsh_hv13 = element("view");
			prop(__nsh_hv13, "onPress", () => {
				if (item.disabled) return;
				props.onCloseAll();
				props.onAction(item.action);
			});
			prop(__nsh_hv13, "role", "menuitem");
			bindProp(__nsh_hv13, "accessibilityLabel", () => item.label);
			bindProp(__nsh_hv13, "accessibilityState", () => ({
				disabled: !!item.disabled,
				checked: !!item.checked
			}));
			prop(__nsh_hv13, "class", "flex-row items-center rounded-md px-2");
			bindProp(__nsh_hv13, "hoverStyle", () => item.disabled ? void 0 : { backgroundColor: wash });
			bindProp(__nsh_hv13, "style", () => ({
				height: interfaceSize() + 15,
				opacity: item.disabled ? .45 : 1,
				cursor: item.disabled ? "default" : "pointer",
				gap: 8
			}));
			const __nsh_hv14 = element("text");
			prop(__nsh_hv14, "class", "flex-1");
			bindProp(__nsh_hv14, "style", () => ({
				color: props.colors.foreground,
				fontSize: interfaceSize()
			}));
			insert(__nsh_hv14, () => item.label);
			append(__nsh_hv13, __nsh_hv14);
			insert(__nsh_hv13, () => item.checked ? component(Glyph, {
				name: "check",
				size: 14,
				get color() {
					return props.colors.foreground;
				}
			}) : item.shortcut ? (() => {
				const __nsh_hv15 = element("text");
				prop(__nsh_hv15, "class", "text-[13px]");
				bindProp(__nsh_hv15, "style", () => ({ color: props.colors.muted }));
				insert(__nsh_hv15, () => item.shortcut);
				return __nsh_hv15;
			})() : null);
			return __nsh_hv13;
		})()));
		return __nsh_hv10;
	})();
}
function WindowMenuSubmenu(props) {
	const open = signal(false);
	const wash = hoverWash(props.dark);
	return component(Popover, {
		get trigger() {
			return (() => {
				const __nsh_hv16 = element("view");
				prop(__nsh_hv16, "onMouseEnter", () => open.set(true));
				prop(__nsh_hv16, "role", "menuitem");
				bindProp(__nsh_hv16, "accessibilityLabel", () => props.label);
				prop(__nsh_hv16, "class", "flex-row items-center rounded-md px-2");
				prop(__nsh_hv16, "hoverStyle", { backgroundColor: wash });
				bindProp(__nsh_hv16, "style", () => ({
					height: interfaceSize() + 15,
					gap: 8,
					cursor: "pointer"
				}));
				const __nsh_hv17 = element("text");
				prop(__nsh_hv17, "class", "flex-1");
				bindProp(__nsh_hv17, "style", () => ({
					color: props.colors.foreground,
					fontSize: interfaceSize()
				}));
				insert(__nsh_hv17, () => props.label);
				append(__nsh_hv16, __nsh_hv17);
				insert(__nsh_hv16, component(Glyph, {
					name: "arrowRight",
					size: 11,
					get color() {
						return props.colors.muted;
					}
				}));
				return __nsh_hv16;
			})();
		},
		get open() {
			return open();
		},
		onOpenChange: ({ open: next }) => open.set(next),
		placement: "right",
		align: "start",
		offset: -4,
		margin: 8,
		popupClass: "rounded-lg border p-1",
		get popupStyle() {
			return {
				width: 220,
				backgroundColor: props.colors.card,
				borderColor: props.colors.border,
				boxShadow: props.dark ? "0 5px 14px rgba(0,0,0,0.42)" : "0 5px 14px rgba(0,0,0,0.14)"
			};
		},
		get children() {
			return component(WindowMenuRows, {
				get items() {
					return props.items;
				},
				get colors() {
					return props.colors;
				},
				get dark() {
					return props.dark;
				},
				get onAction() {
					return props.onAction;
				},
				onCloseAll: () => {
					open.set(false);
					props.onCloseAll();
				}
			});
		}
	});
}
function TitlebarOverlay(props) {
	const controls = windows()[0]?.titleBar() ?? {
		height: 0,
		left: 0,
		right: 0
	};
	const menuOpen = signal(false);
	const os = hostOs();
	const macos = os === "macos";
	const drawsMenu = drawsWindowMenu(os);
	const menuSlot = drawsMenu ? 32 : 0;
	const drawCaptions = drawsCaptionButtons(os, controls.right);
	const captionWidth = drawCaptions ? 72 : controls.right;
	const sidebarLeft = leadingClusterLeft(os, controls.left);
	const addGameRight = captionWidth + TRAILING_INSET;
	const wash = hoverWash(props.dark);
	const barHeight = controls.height || 48;
	const dragLeft = macos ? Math.max(controls.left, 78) : 0;
	const stripRoom = () => tabsShown() && props.pages && props.pages.length > 0 ? tabStripRoom(props.pageInset, props.pageWidth, props.pages.length, props.tabs?.length ?? 0, props.foot?.length ?? 0) : null;
	return (() => {
		const __nsh_hv18 = element("view");
		prop(__nsh_hv18, "class", "absolute left-0 right-0 top-0");
		prop(__nsh_hv18, "style", { height: barHeight });
		prop(__nsh_hv18, "desktop", { windowDrag: true });
		insert(__nsh_hv18, [
			() => !props.bare && props.pages && props.pages.length > 0 && component(TitlebarTabs, {
				get colors() {
					return props.colors;
				},
				get dark() {
					return props.dark;
				},
				get pages() {
					return props.pages;
				},
				get foot() {
					return props.foot;
				},
				get route() {
					return props.route ?? "";
				},
				get icon() {
					return props.icon ?? (() => "note");
				},
				onPage: (id) => props.onPage?.(id),
				onFoot: (id) => props.onFoot?.(id),
				get pageInset() {
					return props.pageInset;
				},
				get pageWidth() {
					return props.pageWidth;
				},
				get tabs() {
					return props.tabs;
				},
				get onSelectTab() {
					return props.onSelectTab;
				},
				get onCloseTab() {
					return props.onCloseTab;
				},
				get onTabMenu() {
					return props.onTabMenu;
				}
			}),
			() => !props.bare && (() => {
				const __nsh_hv19 = element("view");
				prop(__nsh_hv19, "style", {
					position: "fixed",
					zIndex: 25,
					left: 0,
					right: 0,
					top: 0,
					height: barHeight,
					pointerEvents: "box-none"
				});
				const __nsh_hv20 = element("view");
				prop(__nsh_hv20, "onPressDown", (event) => props.onChrome((event?.clickCount ?? 1) >= 2 ? "window.titlebar-double-click" : "window.drag"));
				prop(__nsh_hv20, "class", "absolute top-0 bottom-0");
				bindProp(__nsh_hv20, "style", () => ({
					left: stripRoom() ? stripRoom().end + TAB_GAP : dragLeft,
					right: stripRoom() ? stripRoom().inset : 0
				}));
				append(__nsh_hv19, __nsh_hv20);
				insert(__nsh_hv19, [
					() => drawsMenu && component(Popover, {
						get trigger() {
							return (() => {
								const __nsh_hv21 = element("view");
								prop(__nsh_hv21, "role", "button");
								prop(__nsh_hv21, "accessibilityLabel", "Меню");
								prop(__nsh_hv21, "class", "absolute items-center justify-center");
								prop(__nsh_hv21, "desktop", { windowDrag: false });
								prop(__nsh_hv21, "hoverStyle", { backgroundColor: wash });
								bindProp(__nsh_hv21, "style", () => ({
									top: titlebarControlTop(TOGGLE_SIZE),
									left: sidebarLeft,
									width: TOGGLE_SIZE,
									height: TOGGLE_SIZE,
									borderRadius: TOGGLE_SIZE / 2,
									cursor: "pointer"
								}));
								insert(__nsh_hv21, component(Glyph, {
									name: "menu",
									size: 16,
									get color() {
										return props.colors.muted;
									}
								}));
								return __nsh_hv21;
							})();
						},
						get open() {
							return menuOpen();
						},
						onOpenChange: ({ open }) => menuOpen.set(open),
						placement: "bottom",
						align: "start",
						offset: 4,
						margin: 8,
						popupClass: "rounded-lg border p-1",
						get popupStyle() {
							return {
								width: 248,
								backgroundColor: props.colors.card,
								borderColor: props.colors.border,
								boxShadow: props.dark ? "0 5px 14px rgba(0,0,0,0.42)" : "0 5px 14px rgba(0,0,0,0.14)"
							};
						},
						get children() {
							return component(WindowMenuRows, {
								get items() {
									return props.windowMenu ?? [];
								},
								get colors() {
									return props.colors;
								},
								get dark() {
									return props.dark;
								},
								onAction: (action) => {
									menuOpen.set(false);
									props.onWindowMenuAction?.(action);
								},
								onCloseAll: () => menuOpen.set(false)
							});
						}
					}),
					() => !tabsShown() && (() => {
						const __nsh_hv22 = element("view");
						bindProp(__nsh_hv22, "onPress", () => props.onToggleSidebar);
						prop(__nsh_hv22, "role", "button");
						prop(__nsh_hv22, "accessibilityLabel", "Боковая панель");
						prop(__nsh_hv22, "class", "absolute items-center justify-center");
						prop(__nsh_hv22, "desktop", { windowDrag: false });
						prop(__nsh_hv22, "hoverStyle", { backgroundColor: wash });
						bindProp(__nsh_hv22, "style", () => ({
							top: titlebarControlTop(TOGGLE_SIZE),
							left: sidebarLeft + menuSlot,
							width: TOGGLE_SIZE,
							height: TOGGLE_SIZE,
							borderRadius: TOGGLE_SIZE / 2,
							cursor: "pointer"
						}));
						insert(__nsh_hv22, component(Glyph, {
							name: "sidebar",
							size: 16,
							get color() {
								return props.colors.muted;
							}
						}));
						return __nsh_hv22;
					})(),
					() => !tabsShown() && sidebarInset() > 0 && props.sidebarVisible?.() !== false && props.onSearch && (() => {
						const __nsh_hv23 = element("view");
						bindProp(__nsh_hv23, "onPress", () => props.onSearch);
						prop(__nsh_hv23, "role", "button");
						prop(__nsh_hv23, "accessibilityLabel", "Поиск");
						prop(__nsh_hv23, "class", "absolute items-center justify-center");
						prop(__nsh_hv23, "desktop", { windowDrag: false });
						prop(__nsh_hv23, "hoverStyle", { backgroundColor: wash });
						bindProp(__nsh_hv23, "style", () => ({
							top: titlebarControlTop(TOGGLE_SIZE),
							left: sidebarInset() - TOGGLE_SIZE - 8,
							width: TOGGLE_SIZE,
							height: TOGGLE_SIZE,
							borderRadius: TOGGLE_SIZE / 2,
							cursor: "pointer"
						}));
						insert(__nsh_hv23, component(Glyph, {
							name: "search",
							size: 16,
							get color() {
								return props.colors.muted;
							}
						}));
						return __nsh_hv23;
					})(),
					() => props.showAddGame && (() => {
						const __nsh_hv24 = element("view");
						prop(__nsh_hv24, "onPress", () => props.onAddGame?.());
						prop(__nsh_hv24, "role", "button");
						prop(__nsh_hv24, "accessibilityLabel", "Добавить игру");
						prop(__nsh_hv24, "class", "absolute items-center justify-center");
						prop(__nsh_hv24, "desktop", { windowDrag: false });
						prop(__nsh_hv24, "hoverStyle", { backgroundColor: wash });
						bindProp(__nsh_hv24, "style", () => ({
							top: titlebarControlTop(28),
							right: addGameRight,
							width: 28,
							height: 28,
							borderRadius: CONTROL_RADIUS,
							cursor: "pointer"
						}));
						insert(__nsh_hv24, component(Glyph, {
							name: "plus",
							size: 16,
							get color() {
								return props.colors.muted;
							}
						}));
						return __nsh_hv24;
					})()
				]);
				return __nsh_hv19;
			})(),
			() => drawCaptions && (() => {
				const __nsh_hv25 = element("view");
				prop(__nsh_hv25, "class", "right-0 flex-row");
				prop(__nsh_hv25, "desktop", { windowDrag: false });
				bindProp(__nsh_hv25, "style", () => ({
					position: "fixed",
					zIndex: 40,
					top: titlebarControlTop(CAPTION_BUTTON_SIZE),
					height: CAPTION_BUTTON_SIZE,
					paddingRight: TRAILING_INSET
				}));
				const __nsh_hv26 = element("view");
				prop(__nsh_hv26, "onPress", () => props.onChrome("window.minimize"));
				prop(__nsh_hv26, "role", "button");
				prop(__nsh_hv26, "accessibilityLabel", "Свернуть окно");
				prop(__nsh_hv26, "class", "items-center justify-center");
				prop(__nsh_hv26, "desktop", { windowDrag: false });
				prop(__nsh_hv26, "hoverStyle", { backgroundColor: wash });
				prop(__nsh_hv26, "style", {
					width: CAPTION_BUTTON_SIZE,
					height: CAPTION_BUTTON_SIZE,
					borderRadius: CONTROL_RADIUS,
					cursor: "pointer"
				});
				insert(__nsh_hv26, component(Glyph, {
					name: "windowMin",
					get color() {
						return props.colors.muted;
					},
					size: 14
				}));
				const __nsh_hv27 = element("view");
				prop(__nsh_hv27, "onPress", () => props.onChrome("window.zoom"));
				prop(__nsh_hv27, "role", "button");
				prop(__nsh_hv27, "accessibilityLabel", "Развернуть окно");
				prop(__nsh_hv27, "class", "items-center justify-center");
				prop(__nsh_hv27, "desktop", { windowDrag: false });
				prop(__nsh_hv27, "hoverStyle", { backgroundColor: wash });
				prop(__nsh_hv27, "style", {
					width: CAPTION_BUTTON_SIZE,
					height: CAPTION_BUTTON_SIZE,
					borderRadius: CONTROL_RADIUS,
					cursor: "pointer"
				});
				insert(__nsh_hv27, component(Glyph, {
					name: "windowMax",
					get color() {
						return props.colors.muted;
					},
					size: 14
				}));
				const __nsh_hv28 = element("view");
				prop(__nsh_hv28, "onPress", () => props.onChrome("window.close"));
				prop(__nsh_hv28, "onMouseEnter", () => closeHovered.set(true));
				prop(__nsh_hv28, "onMouseLeave", () => closeHovered.set(false));
				prop(__nsh_hv28, "role", "button");
				prop(__nsh_hv28, "accessibilityLabel", "Закрыть окно");
				prop(__nsh_hv28, "class", "items-center justify-center");
				prop(__nsh_hv28, "desktop", { windowDrag: false });
				prop(__nsh_hv28, "hoverStyle", { backgroundColor: "#e81123" });
				prop(__nsh_hv28, "style", {
					width: CAPTION_BUTTON_SIZE,
					height: CAPTION_BUTTON_SIZE,
					borderRadius: CONTROL_RADIUS,
					cursor: "pointer"
				});
				insert(__nsh_hv28, component(Glyph, {
					name: "windowClose",
					get color() {
						return closeHovered() ? "#ffffff" : props.colors.muted;
					},
					size: 14
				}));
				append(__nsh_hv25, __nsh_hv26);
				append(__nsh_hv25, __nsh_hv27);
				append(__nsh_hv25, __nsh_hv28);
				return __nsh_hv25;
			})()
		]);
		return __nsh_hv18;
	})();
}
function leadingClusterLeft(os, controlsLeft) {
	return os === "macos" ? Math.max(controlsLeft, CLUSTER_START_MACOS) : Math.max(controlsLeft, CLUSTER_START);
}
function leadingPagesLeft(os, controlsLeft) {
	return leadingClusterLeft(os, controlsLeft) + (drawsWindowMenu(os) ? 32 : 0);
}
function barLeft() {
	return windows()[0]?.titleBar()?.left ?? 0;
}
function captionRoom() {
	const right = (windows()[0]?.titleBar())?.right ?? 0;
	return (drawsCaptionButtons(hostOs(), right) ? 72 : right) + TRAILING_INSET;
}
function tabStripRoom(pageInset, pageWidth, pages, tabs, foot = 0) {
	const pagesWidth = pages > 0 ? pages * TOGGLE_SIZE + (pages - 1) * PAGE_GAP : 0;
	const left = Math.max(leadingPagesLeft(hostOs(), barLeft()) + pagesWidth + 8, (pageInset ?? 8) + 8);
	const windowWidth = windows()[0]?.state()?.contentBounds.size.width ?? windows()[0]?.state()?.bounds.size.width ?? 0;
	const inset = captionRoom() + 44 + (foot > 0 ? foot * TOGGLE_SIZE + (foot - 1) * PAGE_GAP + 8 : 0);
	const pageRight = pageWidth && pageWidth > 0 ? (pageInset ?? 8) + pageWidth : windowWidth;
	const chipWidth = tabChipWidth(Math.max(0, pageRight - left - inset), tabs);
	return {
		left,
		inset,
		end: left + (tabs > 0 ? tabs * chipWidth + (tabs - 1) * TAB_GAP : 0),
		chipWidth
	};
}
function TitlebarTabs(props) {
	const barHeight = (windows()[0]?.titleBar() ?? {
		height: 0,
		left: 0,
		right: 0
	}).height || 48;
	const wash = hoverWash(props.dark);
	const room = () => tabStripRoom(props.pageInset, props.pageWidth, props.pages.length, props.tabs?.length ?? 0, props.foot?.length ?? 0);
	const pagesLeft = () => leadingPagesLeft(hostOs(), barLeft());
	return (() => {
		const __nsh_hv29 = element("view");
		prop(__nsh_hv29, "class", "absolute left-0 right-0 top-0");
		prop(__nsh_hv29, "style", {
			height: barHeight,
			pointerEvents: "box-none"
		});
		const __nsh_hv30 = element("view");
		prop(__nsh_hv30, "class", "absolute flex-row items-center");
		prop(__nsh_hv30, "desktop", { windowDrag: false });
		bindProp(__nsh_hv30, "style", () => ({
			left: pagesLeft(),
			top: titlebarControlTop(TOGGLE_SIZE),
			height: TOGGLE_SIZE,
			gap: PAGE_GAP
		}));
		insert(__nsh_hv30, () => props.pages.map((item) => (() => {
			const __nsh_hv31 = element("view");
			bindProp(__nsh_hv31, "key", () => "page:" + item.id);
			bindProp(__nsh_hv31, "sharedBounds", () => "page:" + item.id);
			prop(__nsh_hv31, "sharedTransition", layoutGlide);
			prop(__nsh_hv31, "onPress", () => props.onPage(item.id));
			prop(__nsh_hv31, "role", "button");
			bindProp(__nsh_hv31, "testID", () => "strip-page:" + item.id);
			bindProp(__nsh_hv31, "accessibilityLabel", () => item.label);
			bindProp(__nsh_hv31, "accessibilityState", () => ({ selected: props.route === item.id }));
			prop(__nsh_hv31, "class", "items-center justify-center");
			prop(__nsh_hv31, "hoverStyle", { backgroundColor: wash });
			bindProp(__nsh_hv31, "style", () => ({
				width: TOGGLE_SIZE,
				height: TOGGLE_SIZE,
				borderRadius: CONTROL_RADIUS,
				backgroundColor: props.route === item.id ? wash : "transparent",
				cursor: "pointer"
			}));
			insert(__nsh_hv31, component(Glyph, {
				get name() {
					return props.icon(item.id);
				},
				size: 14,
				get color() {
					return props.route === item.id ? props.colors.foreground : props.colors.muted;
				}
			}));
			return __nsh_hv31;
		})()));
		append(__nsh_hv29, __nsh_hv30);
		insert(__nsh_hv29, [() => props.foot && props.foot.length > 0 && (() => {
			const __nsh_hv32 = element("view");
			prop(__nsh_hv32, "class", "absolute flex-row items-center");
			prop(__nsh_hv32, "desktop", { windowDrag: false });
			bindProp(__nsh_hv32, "style", () => ({
				right: captionRoom() + 8,
				top: titlebarControlTop(TOGGLE_SIZE),
				height: TOGGLE_SIZE,
				gap: PAGE_GAP
			}));
			insert(__nsh_hv32, () => props.foot.map((item) => (() => {
				const __nsh_hv33 = element("view");
				prop(__nsh_hv33, "onPress", () => props.onFoot?.(item.id));
				prop(__nsh_hv33, "role", "button");
				bindProp(__nsh_hv33, "testID", () => "strip-foot:" + item.id);
				bindProp(__nsh_hv33, "accessibilityLabel", () => item.label);
				bindProp(__nsh_hv33, "accessibilityState", () => ({ selected: !!item.selected }));
				prop(__nsh_hv33, "class", "items-center justify-center");
				prop(__nsh_hv33, "hoverStyle", { backgroundColor: wash });
				bindProp(__nsh_hv33, "style", () => ({
					width: TOGGLE_SIZE,
					height: TOGGLE_SIZE,
					borderRadius: CONTROL_RADIUS,
					backgroundColor: item.selected ? wash : "transparent",
					cursor: "pointer"
				}));
				insert(__nsh_hv33, component(Glyph, {
					get name() {
						return item.icon;
					},
					size: 14,
					get color() {
						return item.selected ? props.colors.foreground : props.colors.muted;
					}
				}));
				return __nsh_hv33;
			})()));
			return __nsh_hv32;
		})(), () => props.tabs && props.tabs.length > 0 && (() => {
			const __nsh_hv34 = element("view");
			prop(__nsh_hv34, "class", "absolute flex-row items-center");
			prop(__nsh_hv34, "desktop", { windowDrag: false });
			bindProp(__nsh_hv34, "style", () => ({
				left: room().left,
				right: room().inset,
				top: titlebarControlTop(TAB_HEIGHT),
				height: TAB_HEIGHT,
				gap: TAB_GAP,
				pointerEvents: "box-none"
			}));
			insert(__nsh_hv34, () => props.tabs.map((tab) => component(TabChip, {
				get key() {
					return tab.key;
				},
				tab,
				get colors() {
					return props.colors;
				},
				get dark() {
					return props.dark;
				},
				get width() {
					return room().chipWidth < TAB_NAME_FITS ? TAB_ICON_ONLY : room().chipWidth;
				},
				get compact() {
					return room().chipWidth < TAB_NAME_FITS;
				},
				onSelect: () => props.onSelectTab?.(tab.key),
				onClose: () => props.onCloseTab?.(tab.key),
				onMenu: (at) => props.onTabMenu?.(tab.key, at)
			})));
			return __nsh_hv34;
		})()]);
		return __nsh_hv29;
	})();
}
function RowIconPlate(props) {
	return (() => {
		const __nsh_hv35 = element("view");
		prop(__nsh_hv35, "class", "items-center justify-center");
		bindProp(__nsh_hv35, "style", () => ({
			width: 22,
			height: 22,
			borderRadius: 6,
			backgroundColor: props.dark ? colorAlpha("#ffffff", .1) : colorAlpha("#000000", .05),
			borderWidth: 1,
			borderColor: props.dark ? colorAlpha("#ffffff", .12) : colorAlpha("#000000", .08)
		}));
		insert(__nsh_hv35, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: 13,
			get color() {
				return navInk(props.selected, false, props.colors);
			}
		}));
		return __nsh_hv35;
	})();
}
function SidebarRow(props) {
	const wash = hoverWash(props.dark);
	return (() => {
		const __nsh_hv36 = element("view");
		bindProp(__nsh_hv36, "sharedBounds", () => props.tabKey ? `tab-${props.tabKey}` : props.sharedKey ?? void 0);
		prop(__nsh_hv36, "sharedTransition", layoutGlide);
		bindProp(__nsh_hv36, "onPress", () => props.onPress);
		prop(__nsh_hv36, "role", "button");
		bindProp(__nsh_hv36, "accessibilityLabel", () => props.label);
		bindProp(__nsh_hv36, "accessibilityState", () => ({ selected: props.selected }));
		prop(__nsh_hv36, "desktop", { windowDrag: false });
		prop(__nsh_hv36, "class", "flex-row items-center");
		prop(__nsh_hv36, "hoverStyle", { backgroundColor: wash });
		bindProp(__nsh_hv36, "style", () => ({
			height: props.compact ? 34 : 40,
			gap: 10,
			paddingLeft: 10,
			paddingRight: 10,
			borderRadius: NAV_ROW_RADIUS,
			backgroundColor: props.selected ? raisedFill(props.colors, props.dark) : "transparent",
			cursor: "pointer"
		}));
		const __nsh_hv37 = element("text");
		prop(__nsh_hv37, "class", "min-w-0 flex-1 truncate");
		bindProp(__nsh_hv37, "style", () => ({
			color: navInk(props.selected, false, props.colors),
			fontSize: navSize(),
			fontWeight: 500,
			lineHeight: navLine()
		}));
		insert(__nsh_hv37, () => props.label);
		append(__nsh_hv36, __nsh_hv37);
		insert(__nsh_hv36, component(RowIconPlate, {
			get icon() {
				return props.icon;
			},
			get selected() {
				return props.selected;
			},
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			}
		}), __nsh_hv37);
		return __nsh_hv36;
	})();
}
/**
* The foot of the bar: the screens opened rarely and the door to the tracker,
* as icons in a row. A name would be three names wide and the bar is not; it
* stays in the accessibility tree and comes back as a tooltip under the
* pointer, so a person who does not know the glyph still reads the word.
*/
function SidebarFootButton(props) {
	const ink = navInk(!!props.selected, false, props.colors);
	return (() => {
		const __nsh_hv38 = element("view");
		bindProp(__nsh_hv38, "onPress", () => props.onPress);
		prop(__nsh_hv38, "role", "button");
		bindProp(__nsh_hv38, "accessibilityLabel", () => props.label);
		bindProp(__nsh_hv38, "accessibilityState", () => ({ selected: !!props.selected }));
		prop(__nsh_hv38, "desktop", { windowDrag: false });
		prop(__nsh_hv38, "class", "items-center justify-center");
		bindProp(__nsh_hv38, "hoverStyle", () => ({ backgroundColor: hoverWash(props.dark) }));
		bindProp(__nsh_hv38, "tooltip", () => (() => {
			const __nsh_hv39 = element("view");
			prop(__nsh_hv39, "class", "rounded-md border px-2 py-1");
			bindProp(__nsh_hv39, "style", () => ({
				backgroundColor: props.colors.card,
				borderColor: props.colors.border
			}));
			const __nsh_hv40 = element("text");
			bindProp(__nsh_hv40, "style", () => ({
				color: props.colors.foreground,
				fontSize: interfaceSize() - 1
			}));
			insert(__nsh_hv40, () => props.label);
			append(__nsh_hv39, __nsh_hv40);
			return __nsh_hv39;
		})());
		bindProp(__nsh_hv38, "style", () => ({
			width: FOOT_BUTTON_SIZE,
			height: FOOT_BUTTON_SIZE,
			borderRadius: NAV_ROW_RADIUS,
			backgroundColor: props.selected ? raisedFill(props.colors, props.dark) : "transparent",
			cursor: "pointer"
		}));
		insert(__nsh_hv38, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: FOOT_GLYPH_SIZE,
			color: ink
		}));
		return __nsh_hv38;
	})();
}
function GhostButton(props) {
	return (() => {
		const __nsh_hv41 = element("view");
		bindProp(__nsh_hv41, "onPress", () => props.onPress);
		prop(__nsh_hv41, "role", "button");
		bindProp(__nsh_hv41, "accessibilityLabel", () => props.label);
		prop(__nsh_hv41, "class", "items-center justify-center");
		bindProp(__nsh_hv41, "hoverStyle", () => ({ backgroundColor: props.dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)" }));
		prop(__nsh_hv41, "style", {
			height: 32,
			paddingLeft: 12,
			paddingRight: 12,
			borderRadius: ROW_RADIUS,
			cursor: "pointer"
		});
		const __nsh_hv42 = element("text");
		bindProp(__nsh_hv42, "class", () => `text-[15px] hover:text-[${props.colors.foreground}]`);
		bindProp(__nsh_hv42, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv42, () => props.label);
		append(__nsh_hv41, __nsh_hv42);
		return __nsh_hv41;
	})();
}
function SolidButton(props) {
	return (() => {
		const __nsh_hv43 = element("view");
		bindProp(__nsh_hv43, "onPress", () => props.onPress);
		prop(__nsh_hv43, "role", "button");
		bindProp(__nsh_hv43, "accessibilityLabel", () => props.label);
		prop(__nsh_hv43, "class", "items-center justify-center");
		prop(__nsh_hv43, "hoverStyle", { opacity: .9 });
		bindProp(__nsh_hv43, "style", () => ({
			height: 32,
			paddingLeft: 12,
			paddingRight: 12,
			borderRadius: ROW_RADIUS,
			backgroundColor: props.background,
			cursor: "pointer"
		}));
		const __nsh_hv44 = element("text");
		prop(__nsh_hv44, "class", "text-[15px] font-medium");
		bindProp(__nsh_hv44, "style", () => ({ color: props.foreground }));
		insert(__nsh_hv44, () => props.label);
		append(__nsh_hv43, __nsh_hv44);
		return __nsh_hv43;
	})();
}

//#endregion
//#region engine-banner.tsx
function EngineBanner(props) {
	const colors = props.colors;
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "w-full");
		insert(__nsh_hv0, () => props.message() && (() => {
			const __nsh_hv1 = element("view");
			prop(__nsh_hv1, "class", "mx-7 mt-3 flex-row items-center rounded-[10px] border px-3 py-2");
			bindProp(__nsh_hv1, "style", () => ({
				borderColor: colors.border,
				gap: 10
			}));
			const __nsh_hv2 = element("text");
			prop(__nsh_hv2, "class", "min-w-0 flex-1 text-[14px]");
			bindProp(__nsh_hv2, "style", () => ({ color: colors.muted }));
			insert(__nsh_hv2, () => props.message());
			const __nsh_hv3 = element("view");
			bindProp(__nsh_hv3, "onPress", () => props.onRetry);
			prop(__nsh_hv3, "role", "button");
			bindProp(__nsh_hv3, "accessibilityLabel", () => props.retryLabel ?? "Повторить");
			prop(__nsh_hv3, "class", "h-7 items-center justify-center rounded-[8px] border px-3");
			prop(__nsh_hv3, "hoverStyle", { opacity: .88 });
			bindProp(__nsh_hv3, "style", () => ({
				borderColor: colors.border,
				cursor: "pointer"
			}));
			const __nsh_hv4 = element("text");
			prop(__nsh_hv4, "class", "text-[14px]");
			bindProp(__nsh_hv4, "style", () => ({ color: colors.foreground }));
			const __nsh_hv5 = text("Повторить");
			append(__nsh_hv4, __nsh_hv5);
			append(__nsh_hv3, __nsh_hv4);
			append(__nsh_hv1, __nsh_hv2);
			append(__nsh_hv1, __nsh_hv3);
			return __nsh_hv1;
		})());
		return __nsh_hv0;
	})();
}

//#endregion
//#region voice-line.tsx
/**
* The line follows the `Waveform` component from ElevenLabs' UI kit, drawn with
* views instead of a canvas: bars four points wide with two between them,
* rounded ends, growing out of the middle, quiet ones dimmer than loud ones,
* the newest value on the right and both edges faded out.
*/
const VOICE_LINE_BARS = 110;
/** Bar heights in points, as the reference sets them. */
const VOICE_LINE_GAP = 2;
const VOICE_LINE_RADIUS = 2;
const VOICE_LINE_MIN = 4;
const VOICE_LINE_MAX = 51;
/** Bars lost to the edge fade: about the 24 points the reference fades. */
const VOICE_LINE_FADE_BARS = 4;
/** Quietest value a bar can hold, so silence still draws the resting line. */
const VOICE_LINE_FLOOR = .05;
/**
* The clock of the line.
*
* The host sends one loudness value every 60 ms, and drawing only when it lands
* gives ten jumps a second: the line looks like a low frame rate rather than
* like a wave. So the line keeps its own clock at forty steps a second and
* slides between the samples it has, which is what the reference's
* `requestAnimationFrame` loop does on its canvas. The step divides the 100 ms
* of a bar evenly: an uneven step lands mid-bar and jumps the rest twice.
*/
const STEP_MS = 25;
/** One bar per 100 ms: at five points a bar that is fifty points a second. */
const SAMPLE_MS = 100;
/** Room for the whole line plus the sample the right edge is blending into. */
const CAPACITY = 240;
/**
* Milliseconds since this take started. It is a signal, not a plain number, so
* a style binding that reads it is redrawn on every step; a read hidden inside
* a helper function is not enough to make the drawing follow the clock.
*/
const clock = signal(0);
/** The samples this take holds, by ordinal. */
let ring = new Array(CAPACITY).fill(VOICE_LINE_FLOOR);
let newest = -1;
/** The component hands its getters over once, so the clock can read the take. */
let readLevel = () => 0;
let readActive = () => false;
let spinning = false;
/** Forgets the take: a new recording starts from an empty line. */
function resetVoiceLine() {
	clock.set(0);
	newest = -1;
	ring = new Array(CAPACITY).fill(VOICE_LINE_FLOOR);
}
function wrap(ordinal) {
	return (ordinal % CAPACITY + CAPACITY) % CAPACITY;
}
/**
* One bar's value: the recorder's 0..100 loudness on a 0..1 scale.
*
* The 0.55 curve is the one the recorded bars use, so a quiet word at 20 draws
* half the range instead of hugging the floor. Nothing goes below the floor: a
* value there is what draws the resting line.
*/
function voiceValue(level) {
	const clamped = Math.max(0, Math.min(100, level)) / 100;
	return Math.max(VOICE_LINE_FLOOR, Math.pow(clamped, .55));
}
/** A bar's height in points, and how solid it is: quiet bars stay faint. */
function barHeight(value) {
	return Math.max(4, Math.round(value * 51));
}
/**
* Quiet bars are barely there and loud ones stay short of solid: the line is a
* background for the timer and the stop button, not the loudest thing on screen.
*/
function barAlpha(value) {
	return .3 + value * .45;
}
/**
* The edge fade: the first and last bars dim to nothing, as the reference's
* gradient does over the outer 24 points. Without it the line ends on a hard
* wall and reads as a cut-off picture rather than as a living wave.
*/
function edgeAlpha(index, total = 110) {
	const fromLeft = (index + 1) / 4;
	const fromRight = (total - index) / 4;
	return Math.max(0, Math.min(1, Math.min(fromLeft, fromRight)));
}
/** One step of the clock: a stopped take rests, a running one stores its value. */
function voiceLineStep(level, active) {
	if (!active) {
		if (newest >= 0 || clock() > 0) resetVoiceLine();
		return;
	}
	clock.set(clock() + STEP_MS);
	const ordinal = Math.floor(clock() / SAMPLE_MS);
	while (newest < ordinal) {
		newest += 1;
		ring[wrap(newest)] = voiceValue(level);
	}
}
function sampleAt(ordinal) {
	if (newest < 0) return VOICE_LINE_FLOOR;
	if (ordinal >= newest) return ring[wrap(newest)];
	if (ordinal < newest - CAPACITY + 1) return VOICE_LINE_FLOOR;
	return ring[wrap(ordinal)];
}
/**
* The bar at `index`, left to right, at `at` milliseconds of the take.
*
* A bar stands on the 100 ms grid of the samples, so most of the time it sits
* between two of them: the line slides smoothly instead of jumping a whole bar.
* The caller passes the clock, so the binding that draws the bar reads the
* signal itself and is redrawn with it.
*/
function voiceBarValue(index, at) {
	const position = at / SAMPLE_MS - (109 - index);
	const whole = Math.floor(position);
	const blend = position - whole;
	const before = sampleAt(whole);
	return before + (sampleAt(whole + 1) - before) * blend;
}
function startSpin() {
	if (spinning) return;
	spinning = true;
	setInterval(() => {
		voiceLineStep(readLevel(), readActive());
	}, STEP_MS);
}
/**
* The live microphone: a row of bars that fills the recording compartment and
* travels as the loudness comes in. This replaced a GPU scope whose every frame
* went through a shader; plain views need no shader to compile and no second GPU
* stack to link.
*
* The props are getters, not numbers: a component body runs once, so a value
* handed over as a number would freeze at the first frame. The style bindings
* below re-read the clock on every change, which is how the line moves.
*/
function VoiceLine(props) {
	readLevel = props.level;
	readActive = props.active;
	startSpin();
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "h-full w-full flex-row items-center");
		prop(__nsh_hv0, "style", { gap: 2 });
		insert(__nsh_hv0, () => Array.from({ length: 110 }, (_, index) => (() => {
			const __nsh_hv1 = element("view");
			prop(__nsh_hv1, "class", "flex-1");
			bindProp(__nsh_hv1, "style", () => ({
				height: barHeight(voiceBarValue(index, clock())),
				borderRadius: 2,
				backgroundColor: colorAlpha(props.colors.foreground, barAlpha(voiceBarValue(index, clock())) * edgeAlpha(index))
			}));
			return __nsh_hv1;
		})()));
		return __nsh_hv0;
	})();
}

//#endregion
//#region journal-model.ts
const monthNamesInDate = [
	"января",
	"февраля",
	"марта",
	"апреля",
	"мая",
	"июня",
	"июля",
	"августа",
	"сентября",
	"октября",
	"ноября",
	"декабря"
];
const weekdays = [
	"воскресенье",
	"понедельник",
	"вторник",
	"среда",
	"четверг",
	"пятница",
	"суббота"
];
function localDayKey(date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function buildJournalDays(entries) {
	const groups = /* @__PURE__ */ new Map();
	for (const entry of entries) {
		const date = new Date(entry.createdAt);
		if (Number.isNaN(date.valueOf())) {
			const key = `invalid:${entry.createdAt}`;
			const group = groups.get(key);
			if (group) group.entries.push(entry);
			else groups.set(key, {
				kind: "invalid",
				key,
				label: entry.createdAt,
				entries: [entry]
			});
			continue;
		}
		const key = localDayKey(date);
		const group = groups.get(key);
		if (group) group.entries.push(entry);
		else groups.set(key, {
			kind: "dated",
			key,
			date,
			entries: [entry]
		});
	}
	for (const group of groups.values()) group.entries.sort((a, b) => entryTime(a) - entryTime(b));
	return [...groups.values()].sort((a, b) => groupTime(a) - groupTime(b));
}
function entryTime(entry) {
	const time = new Date(entry.createdAt).valueOf();
	return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}
function groupTime(group) {
	return group.kind === "dated" ? group.date.valueOf() : Number.POSITIVE_INFINITY;
}
function formatJournalDay(group, now = /* @__PURE__ */ new Date()) {
	if (group.kind === "invalid") return group.label;
	const year = group.date.getFullYear() === now.getFullYear() ? "" : ` ${group.date.getFullYear()}`;
	return `${weekdays[group.date.getDay()]}, ${group.date.getDate()} ${monthNamesInDate[group.date.getMonth()]}${year}`;
}
function formatJournalStamp(createdAt, _now = /* @__PURE__ */ new Date()) {
	const date = new Date(createdAt);
	if (Number.isNaN(date.valueOf())) return "";
	return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function voiceFailureLine(reason) {
	if (reason === "empty") return "Запись пустая: скажите несколько слов и нажмите стоп.";
	return `Голос не записался: ${reason}`;
}

//#endregion
//#region JournalPage.tsx
const __nsh_ht0$2 = template(["view", {
	class: "shrink-0 rounded-full",
	style: {
		width: 8,
		height: 8,
		backgroundColor: "#ff453a"
	}
}]);
const __nsh_ht1 = template(["view", { style: {
	width: 10,
	height: 10,
	borderRadius: 2,
	backgroundColor: "#ffffff"
} }]);
const COMPOSER_RADIUS = 25;
const COMPOSER_EXPANDED_RADIUS = 18;
const COMPOSER_COMPACT_HEIGHT = 49;
/** The recording scope sits in its own compartment above the field. */
const SCOPE_HEIGHT = 64;
const SCOPE_RADIUS = 26;
const COMPOSER_SEND = 31;
const COMPOSER_BUTTON_INSET = 8;
const composerFont = () => textSize() - 1;
const composerLine = () => Math.round(composerFont() * 22 / 15);
const COMPOSER_PAD_X = 16;
const COMPOSER_PAD_Y = 12;
const COMPOSER_MAX_WINDOW_SHARE = .7;
const COMPOSER_MAX_HEIGHT_FALLBACK = 168;
/** Matches RichEditor's caret in notes (`nsh-base`: 1.5 pt wide, ~0.85 * asc+desc tall, 530 ms blink). */
const CARET_WIDTH = 1.5;
const caretHeight = () => composerFont() * 1.02;
const CARET_BLINK_MS = 530;
const COMPOSER_BOTTOM_MARGIN = 18;
const COMPOSER_FEED_GAP = 14;
const COMPOSER_FADE = 20;
/** The feed's fading edges, and the breathing room kept above its first
*  message so a scrolled-to-top feed does not glue to the edge. */
const FEED_FADE = 24;
const FEED_TOP_PAD_SHARE = .1;
const BUBBLE_RADIUS = 18;
const FEED_PAD = 16;
const THREAD_WIDTH = 650;
const JOURNAL_DATE_DELAY_MS = 2e3;
const feedBox = signal({
	width: 0,
	height: 0
});
const journalHoverId = signal(null);
const journalDateShown = signal(null);
let journalDateWarm = false;
let journalDateTimer;
function threadSpan() {
	const width = feedBox().width;
	return width > 0 ? Math.min(width, THREAD_WIDTH) : THREAD_WIDTH;
}
function clearJournalDateTimer() {
	if (journalDateTimer !== void 0) {
		clearTimeout(journalDateTimer);
		journalDateTimer = void 0;
	}
}
function journalDateDelay(warm) {
	return warm ? 0 : JOURNAL_DATE_DELAY_MS;
}
function showJournalDate(id) {
	journalHoverId.set(id);
	clearJournalDateTimer();
	const delay = journalDateDelay(journalDateWarm);
	if (delay === 0) {
		journalDateShown.set(id);
		return;
	}
	journalDateShown.set(null);
	journalDateTimer = setTimeout(() => {
		journalDateTimer = void 0;
		if (journalHoverId() !== id) return;
		journalDateWarm = true;
		journalDateShown.set(id);
	}, delay);
}
function hideJournalDate(id) {
	if (journalHoverId() !== id) return;
	clearJournalDateTimer();
	journalHoverId.set(null);
	journalDateShown.set(null);
}
function leaveJournalDates() {
	clearJournalDateTimer();
	journalDateWarm = false;
	journalHoverId.set(null);
	journalDateShown.set(null);
}
function createCaretState(initial) {
	const focused = signal(false);
	const selection = signal({
		start: 0,
		end: 0
	});
	const composing = signal(false);
	const rect = signal(initial);
	const on = signal(true);
	const tick = signal(0);
	const bump = () => {
		on.set(true);
		tick.update((n) => n + 1);
	};
	const place = (bounds) => {
		const height = bounds.size.height;
		if (height <= 0) return;
		rect.set({
			x: bounds.origin.x,
			y: bounds.origin.y,
			height
		});
		bump();
	};
	const active = () => {
		const range = selection();
		return focused() && (windows()[0]?.state()?.focused ?? true) && range.start === range.end && !composing();
	};
	const focus = () => {
		focused.set(true);
		bump();
	};
	const blur = () => {
		focused.set(false);
		selection.set({
			start: 0,
			end: 0
		});
		composing.set(false);
	};
	const reset = () => {
		selection.set({
			start: 0,
			end: 0
		});
		composing.set(false);
		rect.set(initial);
		bump();
	};
	return {
		focused,
		selection,
		composing,
		rect,
		on,
		tick,
		bump,
		place,
		active,
		focus,
		blur,
		reset
	};
}
const journalDraft = signal("");
const journalDraftContentHeight = signal(composerLine());
const composerCaret = createCaretState({
	x: COMPOSER_PAD_X,
	y: COMPOSER_PAD_Y,
	height: composerLine()
});
const editCaret = createCaretState({
	x: 8,
	y: 4,
	height: composerLine()
});
const journalScrollY = signal(0);
const editingJournalId = signal(null);
const editingJournalText = signal("");
const arrivingId = signal(null);
/**
* The create the composer is waiting on. The field keeps its text until the
* bridge confirms the write: a failed create must not eat what the person
* wrote, and an entry that never reached the Engine must not show up as one.
*/
const pendingCreate = signal(null);
const createConfirmation = signal(null);
let confirmSeq = 0;
let handledConfirm = 0;
function confirmJournalCreate(requestId, entryId) {
	confirmSeq += 1;
	createConfirmation.set({
		requestId,
		entryId,
		seq: confirmSeq
	});
}
function failJournalCreate() {
	pendingCreate.set(null);
}
/**
* The recording compartment hands over to the message: the scope plays its
* "done" clear, the block fades, and only then does the field close the gap.
* A plain flag, not a signal, so the effect that drives this subscribes to
* the recording state alone and a fast second take can cancel the exit.
*/
const scopeShown = signal(false);
/** 0 while recording, 0..1 through the exit. */
const scopeExit = signal(0);
const SCOPE_EXIT_MS = 320;
/** Share of the exit spent fading; the height closes in the rest. */
const SCOPE_FADE_SHARE = .7;
let scopeMounted = false;
let scopeExitStep = null;
function stopScopeExit() {
	if (scopeExitStep) {
		clearTimeout(scopeExitStep);
		scopeExitStep = null;
	}
}
function runScopeExit() {
	stopScopeExit();
	const started = Date.now();
	const step = () => {
		const progress = Math.min(1, (Date.now() - started) / SCOPE_EXIT_MS);
		scopeExit.set(progress);
		if (progress < 1) {
			scopeExitStep = setTimeout(step, 16);
			return;
		}
		scopeExitStep = null;
		scopeMounted = false;
		scopeShown.set(false);
		scopeExit.set(0);
	};
	step();
}
function scopeOpacity() {
	const progress = scopeExit();
	if (progress === 0) return 1;
	return Math.max(0, 1 - progress / SCOPE_FADE_SHARE);
}
function scopeHeight() {
	const progress = scopeExit();
	if (progress <= SCOPE_FADE_SHARE) return SCOPE_HEIGHT;
	const closing = (progress - SCOPE_FADE_SHARE) / .30000000000000004;
	return SCOPE_HEIGHT * Math.max(0, 1 - closing);
}
const ARRIVAL_MS = 280;
function markJournalArriving(id) {
	arrivingId.set(id);
	if (arrivingTimer) clearTimeout(arrivingTimer);
	arrivingTimer = setTimeout(() => {
		arrivingTimer = null;
		if (arrivingId() === id) arrivingId.set(null);
	}, 320);
}
let arrivingTimer = null;
let sendSeq = 0;
let composerRef;
let editFocus;
function claimJournalComposer() {
	if (editingJournalId() || composerCaret.focused()) return;
	composerRef?.focus();
}
function animateComposer() {
	LayoutAnimation.configureNext({
		duration: 180,
		update: {
			type: "easeOut",
			duration: 180
		}
	});
}
function composerMaxHeight(windowHeight) {
	if (windowHeight <= 0) return COMPOSER_MAX_HEIGHT_FALLBACK;
	return Math.max(COMPOSER_COMPACT_HEIGHT, Math.round(windowHeight * COMPOSER_MAX_WINDOW_SHARE));
}
function composerMaxContent() {
	return Math.max(composerLine(), composerMaxHeight(feedBox().height) - 24);
}
function clampDraftHeight(height) {
	return Math.round(Math.max(composerLine(), Math.min(composerMaxContent(), height)));
}
function composerContentHeight() {
	return Math.max(composerLine(), journalDraftContentHeight());
}
function composerInputHeight() {
	return composerContentHeight() + 24;
}
function composerViewportHeight() {
	return clampDraftHeight(composerContentHeight()) + 24;
}
function composerPillHeight() {
	return Math.max(COMPOSER_COMPACT_HEIGHT, Math.min(composerMaxHeight(feedBox().height), composerViewportHeight()));
}
function composerMaxScroll() {
	return Math.max(0, composerInputHeight() - composerViewportHeight());
}
function composerBottomInset() {
	return composerPillHeight() + (scopeShown() ? scopeHeight() : 0) + COMPOSER_BOTTOM_MARGIN + COMPOSER_FEED_GAP;
}
function composerFadeEdges(content, viewport, scroll) {
	const max = Math.max(0, content - viewport);
	if (max <= 1) return {
		top: false,
		bottom: false
	};
	return {
		top: scroll > 1,
		bottom: scroll < max - 1
	};
}
function composerFadeTop() {
	return composerFadeEdges(composerInputHeight(), composerViewportHeight(), journalScrollY()).top;
}
function composerFadeBottom() {
	return composerFadeEdges(composerInputHeight(), composerViewportHeight(), journalScrollY()).bottom;
}
function composerExpanded() {
	return journalDraftContentHeight() > composerLine() + 1;
}
function composerCorners(expanded, scoped) {
	const outer = expanded ? COMPOSER_EXPANDED_RADIUS : scoped ? SCOPE_RADIUS : COMPOSER_RADIUS;
	return {
		outer,
		button: Math.min(Math.ceil(COMPOSER_SEND / 2), Math.max(8, outer - COMPOSER_BUTTON_INSET))
	};
}
function composerCaretBox(caret, ratio) {
	const dpr = Math.max(1, ratio);
	const snap = (value) => Math.round(value * dpr) / dpr;
	const width = Math.max(1 / dpr, snap(CARET_WIDTH));
	const height = snap(Math.min(caret.height, caretHeight()));
	const top = snap(caret.y + (caret.height - height) * .5);
	return {
		left: Math.max(0, snap(caret.x - width * .5)),
		top,
		width,
		height
	};
}
function EditorCaret(props) {
	effect(() => {
		if (!props.caret.active()) {
			props.caret.on.set(false);
			return;
		}
		props.caret.tick();
		props.caret.on.set(true);
		let timer = setTimeout(function step() {
			props.caret.on.update((visible) => !visible);
			timer = setTimeout(step, CARET_BLINK_MS);
		}, CARET_BLINK_MS);
		return () => clearTimeout(timer);
	});
	const box = () => composerCaretBox(props.caret.rect(), pixelRatio());
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "absolute");
		bindProp(__nsh_hv0, "style", () => ({
			pointerEvents: "none",
			left: box().left,
			top: box().top,
			width: box().width,
			height: box().height,
			backgroundColor: props.color,
			opacity: props.caret.active() && props.caret.on() ? 1 : 0,
			zIndex: 1
		}));
		return __nsh_hv0;
	})();
}
function animateSend() {
	LayoutAnimation.configureNext({
		duration: 280,
		create: {
			type: "easeOut",
			property: "opacity",
			duration: 220
		},
		update: {
			type: "easeOut",
			duration: 180
		},
		delete: {
			type: "easeOut",
			property: "opacity",
			duration: 160
		}
	});
}
function nextEntryId() {
	sendSeq += 1;
	return `local-${Date.now()}-${sendSeq}`;
}
/** 0:42, the way a voice message shows its length. */
function formatVoiceDuration(ms) {
	const total = Math.max(0, Math.round(ms / 1e3));
	const minutes = Math.floor(total / 60);
	const seconds = total % 60;
	return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}
const VOICE_BAR_MIN = 3;
const VOICE_BAR_MAX = 20;
/**
* One recorded bar's height. Peaks arrive on the recorder's decibel scale
* (0..100), and the 0.55 curve lifts ordinary speech past the floor: a quiet
* word at 20 still draws half the range.
*/
function voiceBarHeight(peak) {
	const level = Math.pow(Math.max(0, Math.min(100, peak)) / 100, .55);
	return VOICE_BAR_MIN + Math.round(level * 17);
}
function VoiceBubble(props) {
	const voice = props.entry.voice;
	return (() => {
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "flex-row items-center");
		prop(__nsh_hv1, "style", {
			gap: 10,
			height: 26
		});
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "onPress", () => props.onPlay(props.entry));
		prop(__nsh_hv2, "role", "button");
		bindProp(__nsh_hv2, "accessibilityLabel", () => props.playing ? "Остановить голосовую запись" : "Прослушать голосовую запись");
		bindProp(__nsh_hv2, "accessibilityState", () => ({ selected: props.playing }));
		prop(__nsh_hv2, "class", "shrink-0 items-center justify-center rounded-full");
		prop(__nsh_hv2, "hoverStyle", { opacity: .8 });
		prop(__nsh_hv2, "activeStyle", { opacity: .6 });
		bindProp(__nsh_hv2, "style", () => ({
			width: 24,
			height: 24,
			backgroundColor: colorAlpha("#ffffff", .24),
			cursor: "pointer"
		}));
		const __nsh_hv3 = element("text");
		prop(__nsh_hv3, "class", "text-[13px]");
		prop(__nsh_hv3, "style", { color: "#ffffff" });
		insert(__nsh_hv3, () => props.playing ? "■" : "▶");
		append(__nsh_hv2, __nsh_hv3);
		const __nsh_hv4 = element("view");
		prop(__nsh_hv4, "class", "flex-row items-center");
		prop(__nsh_hv4, "style", {
			gap: 2,
			height: VOICE_BAR_MAX
		});
		insert(__nsh_hv4, each(() => voice.peaks, (peak) => (() => {
			const __nsh_hv5 = element("view");
			bindProp(__nsh_hv5, "style", () => ({
				width: 2,
				borderRadius: 1,
				backgroundColor: colorAlpha("#ffffff", .78),
				height: voiceBarHeight(peak())
			}));
			return __nsh_hv5;
		})()));
		const __nsh_hv6 = element("text");
		prop(__nsh_hv6, "class", "text-[14px]");
		bindProp(__nsh_hv6, "style", () => ({
			color: colorAlpha("#ffffff", .82),
			fontVariant: "tabular-nums"
		}));
		insert(__nsh_hv6, () => formatVoiceDuration(voice.durationMs));
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv4);
		append(__nsh_hv1, __nsh_hv6);
		return __nsh_hv1;
	})();
}
function JournalBubble(props) {
	const sendMotion = props.arriving ? createMotion({ enter: {
		keyframes: [{
			opacity: 0,
			translateY: 40,
			scale: .96
		}, {
			opacity: 1,
			translateY: 0,
			scale: 1
		}],
		duration: ARRIVAL_MS,
		easing: Easing.bezier(.16, 1, .3, 1)
	} }) : null;
	const bubbleBg = () => props.colors.accent;
	const bubbleInk = () => accentMark(bubbleBg());
	const openEntryMenu = (event) => {
		if (editingJournalId() === props.entry.id) return;
		Menu.popup([
			{
				label: "Копировать",
				onSelect: () => void Clipboard.writeText(props.entry.text)
			},
			{
				label: "Изменить",
				onSelect: () => {
					editingJournalId.set(props.entry.id);
					editingJournalText.set(props.entry.text);
				}
			},
			{
				label: "Удалить",
				onSelect: () => props.onDelete(props.entry.id)
			}
		], event.pagePosition);
	};
	return (() => {
		const __nsh_hv7 = element("view");
		prop(__nsh_hv7, "onMouseEnter", () => showJournalDate(props.entry.id));
		prop(__nsh_hv7, "onMouseLeave", () => hideJournalDate(props.entry.id));
		prop(__nsh_hv7, "class", "mb-1 w-full flex-row items-center justify-end");
		const __nsh_hv9 = element("view");
		prop(__nsh_hv9, "onContextMenu", openEntryMenu);
		prop(__nsh_hv9, "class", "max-w-[75%] px-3 py-2");
		bindProp(__nsh_hv9, "style", () => ({
			backgroundColor: editingJournalId() === props.entry.id ? props.colors.card : bubbleBg(),
			borderRadius: BUBBLE_RADIUS,
			transformOrigin: "bottom right",
			...sendMotion?.style ?? {}
		}));
		insert(__nsh_hv9, () => editingJournalId() === props.entry.id ? (() => {
			const __nsh_hv10 = element("view");
			const __nsh_hv11 = element("view");
			prop(__nsh_hv11, "class", "relative w-full overflow-hidden rounded-lg");
			const __nsh_hv12 = element("input");
			prop(__nsh_hv12, "ref", (node) => {
				editFocus = node;
			});
			prop(__nsh_hv12, "autoFocus", true);
			bindProp(__nsh_hv12, "value", () => editingJournalText());
			prop(__nsh_hv12, "onChange", (e) => {
				editingJournalText.set(e.value);
				editCaret.bump();
			});
			prop(__nsh_hv12, "onCaretMove", (event) => editCaret.place(event.bounds));
			prop(__nsh_hv12, "onSelectionChange", (range) => editCaret.selection.set(range));
			prop(__nsh_hv12, "onCompositionChange", (event) => editCaret.composing.set(event.composing));
			bindProp(__nsh_hv12, "onFocus", () => editCaret.focus);
			bindProp(__nsh_hv12, "onBlur", () => editCaret.blur);
			prop(__nsh_hv12, "multiline", true);
			prop(__nsh_hv12, "submitBehavior", "newline");
			prop(__nsh_hv12, "caret", false);
			prop(__nsh_hv12, "accessibilityLabel", "Текст записи");
			prop(__nsh_hv12, "class", "min-h-[56px] w-full rounded-lg px-2 py-1 text-[16px]");
			bindProp(__nsh_hv12, "style", () => ({
				fontSize: composerFont(),
				lineHeight: composerLine(),
				color: props.colors.foreground,
				backgroundColor: props.colors.background,
				selectionColor: props.colors.accent
			}));
			append(__nsh_hv11, __nsh_hv12);
			insert(__nsh_hv11, component(EditorCaret, {
				caret: editCaret,
				get color() {
					return props.colors.accent;
				}
			}));
			const __nsh_hv13 = element("view");
			prop(__nsh_hv13, "class", "mt-2 flex-row justify-end");
			prop(__nsh_hv13, "style", { gap: 8 });
			insert(__nsh_hv13, [component(GhostButton, {
				label: "Отмена",
				get colors() {
					return props.colors;
				},
				get dark() {
					return props.dark;
				},
				onPress: () => editingJournalId.set(null)
			}), component(SolidButton, {
				label: "Сохранить",
				get background() {
					return props.colors.accent;
				},
				get foreground() {
					return props.colors.background;
				},
				onPress: () => {
					props.onUpdate(props.entry.id, editingJournalText());
					editingJournalId.set(null);
				}
			})]);
			append(__nsh_hv10, __nsh_hv11);
			append(__nsh_hv10, __nsh_hv13);
			return __nsh_hv10;
		})() : props.entry.voice ? component(VoiceBubble, {
			get entry() {
				return props.entry;
			},
			get playing() {
				return props.playing;
			},
			get colors() {
				return props.colors;
			},
			get onPlay() {
				return props.onPlay;
			}
		}) : (() => {
			const __nsh_hv14 = element("text");
			prop(__nsh_hv14, "onContextMenu", openEntryMenu);
			prop(__nsh_hv14, "class", "select-text text-[16px] leading-5");
			bindProp(__nsh_hv14, "style", () => ({
				color: bubbleInk(),
				fontSize: composerFont(),
				lineHeight: composerLine(),
				fontWeight: 500,
				selectionColor: bubbleInk()
			}));
			insert(__nsh_hv14, () => props.entry.text);
			return __nsh_hv14;
		})());
		append(__nsh_hv7, __nsh_hv9);
		insert(__nsh_hv7, () => journalDateShown() === props.entry.id && (() => {
			const __nsh_hv8 = element("text");
			prop(__nsh_hv8, "class", "mr-2 text-[13px]");
			bindProp(__nsh_hv8, "style", () => ({
				color: props.colors.muted,
				pointerEvents: "none"
			}));
			insert(__nsh_hv8, () => formatJournalStamp(props.entry.createdAt));
			return __nsh_hv8;
		})(), __nsh_hv9);
		return __nsh_hv7;
	})();
}
function JournalPage(props) {
	let feedRef;
	let composerScrollRef;
	const revealComposer = (caret) => {
		const viewport = composerViewportHeight();
		const max = composerMaxScroll();
		const top = Math.max(0, caret.y - COMPOSER_PAD_Y);
		const bottom = caret.y + Math.max(caret.height, composerLine()) + COMPOSER_PAD_Y;
		let next = journalScrollY();
		if (top < next) next = top;
		else if (bottom > next + viewport) next = bottom - viewport;
		next = Math.max(0, Math.min(max, next));
		if (Math.abs(next - journalScrollY()) <= 1) return;
		journalScrollY.set(next);
		composerScrollRef?.scrollTo({
			y: next,
			animated: false
		});
	};
	effect(() => {
		const max = composerMaxScroll();
		if (journalScrollY() > max) {
			journalScrollY.set(max);
			composerScrollRef?.scrollTo({
				y: max,
				animated: false
			});
		}
	});
	const groups = () => buildJournalDays(props.entries());
	let feedOpened = false;
	effect(() => {
		if (!props.entries().length) return;
		const opening = !feedOpened;
		feedOpened = true;
		queueMicrotask(() => feedRef?.scrollToEnd({ animated: !opening }));
	});
	let prevEditing = editingJournalId();
	effect(() => {
		const editing = editingJournalId();
		if (editing === prevEditing) return;
		prevEditing = editing;
		queueMicrotask(() => {
			if (editing) editFocus?.focus();
			else composerRef?.focus();
		});
	});
	effect(() => () => {
		composerCaret.blur();
		editCaret.blur();
	});
	effect(() => {
		if (props.recording()) {
			stopScopeExit();
			scopeMounted = true;
			scopeExit.set(0);
			scopeShown.set(true);
			return;
		}
		if (!scopeMounted) return;
		runScopeExit();
	});
	const clearComposer = () => {
		journalDraft.set("");
		journalDraftContentHeight.set(composerLine());
		journalScrollY.set(0);
		composerScrollRef?.scrollTo({
			y: 0,
			animated: false
		});
		composerCaret.reset();
		composerRef?.focus();
	};
	effect(() => {
		const done = createConfirmation();
		if (!done || done.seq <= handledConfirm) return;
		handledConfirm = done.seq;
		const pending = pendingCreate();
		if (!pending) return;
		if (done.requestId && done.requestId !== pending.requestId) return;
		pendingCreate.set(null);
		if (journalDraft().trim() !== pending.text) return;
		clearComposer();
	});
	const send = (text) => {
		const value = text.trim();
		if (!value) return;
		if (pendingCreate()?.text === value) return;
		const id = nextEntryId();
		animateSend();
		pendingCreate.set({
			requestId: id,
			text: value
		});
		props.onCreate(value, id);
	};
	return (() => {
		const __nsh_hv15 = element("view");
		prop(__nsh_hv15, "class", "min-h-0 flex-1 overflow-hidden");
		const __nsh_hv16 = element("view");
		prop(__nsh_hv16, "class", "relative min-h-0 flex-1 flex-col items-center");
		const __nsh_hv17 = element("view");
		prop(__nsh_hv17, "class", "relative min-h-0 w-full flex-1");
		const __nsh_hv18 = element("scroll");
		prop(__nsh_hv18, "ref", (node) => {
			feedRef = node;
		});
		prop(__nsh_hv18, "onLayout", (e) => feedBox.set({
			width: e.bounds.size.width,
			height: e.bounds.size.height
		}));
		prop(__nsh_hv18, "contentStyle", { flexGrow: 1 });
		prop(__nsh_hv18, "class", "min-h-0 w-full flex-1");
		prop(__nsh_hv18, "scrollbar", false);
		prop(__nsh_hv18, "fadingEdgeLength", FEED_FADE);
		const __nsh_hv19 = element("view");
		prop(__nsh_hv19, "onMouseLeave", leaveJournalDates);
		prop(__nsh_hv19, "class", "mx-auto justify-end");
		bindProp(__nsh_hv19, "style", () => ({
			width: threadSpan(),
			minHeight: feedBox().height,
			paddingTop: Math.max(props.titlebarInset, feedBox().height * FEED_TOP_PAD_SHARE),
			paddingBottom: composerBottomInset(),
			paddingLeft: FEED_PAD,
			paddingRight: FEED_PAD
		}));
		insert(__nsh_hv19, [each(() => groups(), (group) => (() => {
			const __nsh_hv20 = element("view");
			prop(__nsh_hv20, "class", "mb-4");
			const __nsh_hv21 = element("text");
			prop(__nsh_hv21, "class", "mb-3 text-center text-[14px]");
			bindProp(__nsh_hv21, "style", () => ({ color: props.colors.muted }));
			insert(__nsh_hv21, () => formatJournalDay(group()));
			append(__nsh_hv20, __nsh_hv21);
			insert(__nsh_hv20, each(() => group().entries, (entry) => component(JournalBubble, {
				get entry() {
					return entry();
				},
				get arriving() {
					return arrivingId() === entry().id;
				},
				get colors() {
					return props.colors;
				},
				get dark() {
					return props.dark;
				},
				get playing() {
					return props.playing() === entry().id;
				},
				get onPlay() {
					return props.onPlayVoice;
				},
				get onUpdate() {
					return props.onUpdate;
				},
				get onDelete() {
					return props.onDelete;
				}
			}), ((entry) => entry.id)));
			return __nsh_hv20;
		})(), ((group) => group.key)), () => groups().length === 0 && !props.error() && (() => {
			const __nsh_hv22 = element("view");
			prop(__nsh_hv22, "class", "flex-1 items-center justify-center py-12");
			const __nsh_hv23 = element("text");
			prop(__nsh_hv23, "class", "text-[15px]");
			bindProp(__nsh_hv23, "style", () => ({ color: props.colors.muted }));
			const __nsh_hv24 = text("Записей пока нет");
			append(__nsh_hv23, __nsh_hv24);
			append(__nsh_hv22, __nsh_hv23);
			return __nsh_hv22;
		})()]);
		append(__nsh_hv18, __nsh_hv19);
		append(__nsh_hv17, __nsh_hv18);
		const __nsh_hv25 = element("view");
		prop(__nsh_hv25, "class", "absolute left-0 right-0 bottom-0 items-center");
		prop(__nsh_hv25, "style", {
			paddingBottom: COMPOSER_BOTTOM_MARGIN,
			pointerEvents: "box-none"
		});
		const __nsh_hv26 = element("view");
		prop(__nsh_hv26, "class", "mx-auto w-full");
		prop(__nsh_hv26, "style", {
			maxWidth: THREAD_WIDTH,
			paddingLeft: FEED_PAD,
			paddingRight: FEED_PAD,
			pointerEvents: "box-none"
		});
		const __nsh_hv27 = element("view");
		prop(__nsh_hv27, "onPress", claimJournalComposer);
		prop(__nsh_hv27, "class", "w-full overflow-hidden");
		bindProp(__nsh_hv27, "style", () => ({
			borderRadius: composerCorners(composerExpanded(), scopeShown()).outer,
			backgroundColor: props.colors.card
		}));
		const __nsh_hv33 = element("view");
		prop(__nsh_hv33, "class", "w-full flex-row");
		bindProp(__nsh_hv33, "style", () => ({
			height: composerPillHeight(),
			alignItems: composerExpanded() ? "flex-end" : "center",
			backgroundColor: "transparent"
		}));
		insert(__nsh_hv33, [
			() => !props.recording() && (() => {
				const __nsh_hv34 = element("view");
				prop(__nsh_hv34, "class", "relative min-w-0 flex-1 overflow-hidden");
				bindProp(__nsh_hv34, "style", () => ({ height: composerViewportHeight() }));
				const __nsh_hv35 = element("scroll");
				prop(__nsh_hv35, "ref", (node) => {
					composerScrollRef = node;
				});
				prop(__nsh_hv35, "scrollbar", false);
				prop(__nsh_hv35, "onScroll", (event) => journalScrollY.set(Math.max(0, Math.min(composerMaxScroll(), event.offset.y))));
				prop(__nsh_hv35, "class", "w-full");
				bindProp(__nsh_hv35, "style", () => ({ height: composerViewportHeight() }));
				const __nsh_hv36 = element("view");
				prop(__nsh_hv36, "class", "relative w-full overflow-hidden");
				bindProp(__nsh_hv36, "style", () => ({ height: composerInputHeight() }));
				const __nsh_hv37 = element("input");
				prop(__nsh_hv37, "ref", (node) => {
					composerRef = node;
				});
				prop(__nsh_hv37, "autoFocus", true);
				bindProp(__nsh_hv37, "value", () => journalDraft());
				prop(__nsh_hv37, "onChange", (e) => {
					journalDraft.set(e.value);
					composerCaret.bump();
				});
				prop(__nsh_hv37, "onContentSizeChange", ({ size }) => {
					const raw = Math.max(composerLine(), Math.round(size.height));
					if (raw === journalDraftContentHeight()) return;
					if (clampDraftHeight(raw) !== clampDraftHeight(journalDraftContentHeight())) animateComposer();
					journalDraftContentHeight.set(raw);
					revealComposer(composerCaret.rect());
				});
				prop(__nsh_hv37, "onCaretMove", (event) => {
					composerCaret.place(event.bounds);
					revealComposer(composerCaret.rect());
				});
				prop(__nsh_hv37, "onSelectionChange", (range) => composerCaret.selection.set(range));
				prop(__nsh_hv37, "onCompositionChange", (event) => composerCaret.composing.set(event.composing));
				bindProp(__nsh_hv37, "onFocus", () => composerCaret.focus);
				bindProp(__nsh_hv37, "onBlur", () => composerCaret.blur);
				prop(__nsh_hv37, "onSubmit", (event) => send(event.text));
				prop(__nsh_hv37, "multiline", true);
				prop(__nsh_hv37, "submitBehavior", "submit");
				prop(__nsh_hv37, "caret", false);
				prop(__nsh_hv37, "placeholder", "Запись в дневник…");
				prop(__nsh_hv37, "accessibilityLabel", "Новая запись в дневник");
				prop(__nsh_hv37, "class", "min-w-0 w-full text-[16px]");
				bindProp(__nsh_hv37, "style", () => ({
					height: composerInputHeight(),
					maxHeight: composerInputHeight(),
					fontSize: composerFont(),
					lineHeight: composerLine(),
					paddingLeft: COMPOSER_PAD_X,
					paddingRight: 8,
					paddingTop: COMPOSER_PAD_Y,
					paddingBottom: COMPOSER_PAD_Y,
					placeholderColor: props.colors.muted,
					selectionColor: props.colors.accent,
					backgroundColor: "transparent",
					color: props.colors.foreground
				}));
				append(__nsh_hv36, __nsh_hv37);
				insert(__nsh_hv36, component(EditorCaret, {
					caret: composerCaret,
					get color() {
						return props.colors.accent;
					}
				}));
				append(__nsh_hv35, __nsh_hv36);
				append(__nsh_hv34, __nsh_hv35);
				insert(__nsh_hv34, [() => composerFadeTop() && (() => {
					const __nsh_hv38 = element("view");
					prop(__nsh_hv38, "class", "absolute left-0 right-0 top-0");
					bindProp(__nsh_hv38, "style", () => ({
						pointerEvents: "none",
						height: COMPOSER_FADE,
						backgroundImage: `linear-gradient(to bottom, ${props.colors.card}, ${colorAlpha(props.colors.card, 0)})`,
						zIndex: 2
					}));
					return __nsh_hv38;
				})(), () => composerFadeBottom() && (() => {
					const __nsh_hv39 = element("view");
					prop(__nsh_hv39, "class", "absolute left-0 right-0 bottom-0");
					bindProp(__nsh_hv39, "style", () => ({
						pointerEvents: "none",
						height: COMPOSER_FADE,
						backgroundImage: `linear-gradient(to bottom, ${colorAlpha(props.colors.card, 0)}, ${props.colors.card})`,
						zIndex: 2
					}));
					return __nsh_hv39;
				})()]);
				return __nsh_hv34;
			})(),
			() => props.recording() && (() => {
				const __nsh_hv40 = element("view");
				prop(__nsh_hv40, "class", "min-w-0 flex-1 flex-row items-center");
				prop(__nsh_hv40, "style", {
					paddingLeft: COMPOSER_PAD_X,
					gap: 8
				});
				const __nsh_hv41 = clone(__nsh_ht0$2);
				const __nsh_hv42 = element("text");
				prop(__nsh_hv42, "class", "text-[15px]");
				bindProp(__nsh_hv42, "style", () => ({
					color: props.colors.foreground,
					fontVariant: "tabular-nums"
				}));
				insert(__nsh_hv42, () => formatVoiceDuration(props.elapsed()));
				append(__nsh_hv40, __nsh_hv41);
				append(__nsh_hv40, __nsh_hv42);
				return __nsh_hv40;
			})(),
			() => journalDraft().trim() ? (() => {
				const __nsh_hv43 = element("view");
				prop(__nsh_hv43, "onPress", () => send(journalDraft()));
				prop(__nsh_hv43, "role", "button");
				prop(__nsh_hv43, "accessibilityLabel", "Отправить запись");
				prop(__nsh_hv43, "class", "shrink-0 items-center justify-center");
				bindProp(__nsh_hv43, "hoverStyle", () => ({ opacity: journalDraft().trim() ? .85 : .35 }));
				bindProp(__nsh_hv43, "activeStyle", () => ({ opacity: journalDraft().trim() ? .7 : .35 }));
				bindProp(__nsh_hv43, "style", () => ({
					width: COMPOSER_SEND,
					height: COMPOSER_SEND,
					borderRadius: composerCorners(composerExpanded(), scopeShown()).button,
					marginRight: COMPOSER_BUTTON_INSET,
					marginBottom: composerExpanded() ? COMPOSER_BUTTON_INSET : 0,
					backgroundColor: props.colors.accent,
					opacity: journalDraft().trim() ? 1 : .35,
					cursor: journalDraft().trim() ? "pointer" : "default"
				}));
				const __nsh_hv44 = element("text");
				prop(__nsh_hv44, "class", "text-[16px] font-semibold");
				bindProp(__nsh_hv44, "style", () => ({ color: accentMark(props.colors.accent) }));
				const __nsh_hv45 = text("↑");
				append(__nsh_hv44, __nsh_hv45);
				append(__nsh_hv43, __nsh_hv44);
				return __nsh_hv43;
			})() : props.recording() ? (() => {
				const __nsh_hv46 = element("view");
				prop(__nsh_hv46, "onPress", () => {
					animateComposer();
					props.onStopRecording();
				});
				prop(__nsh_hv46, "role", "button");
				prop(__nsh_hv46, "accessibilityLabel", "Остановить запись");
				prop(__nsh_hv46, "accessibilityState", { selected: true });
				prop(__nsh_hv46, "class", "shrink-0 items-center justify-center");
				prop(__nsh_hv46, "hoverStyle", { opacity: .85 });
				prop(__nsh_hv46, "activeStyle", { opacity: .7 });
				bindProp(__nsh_hv46, "style", () => ({
					width: COMPOSER_SEND,
					height: COMPOSER_SEND,
					borderRadius: composerCorners(composerExpanded(), scopeShown()).button,
					marginRight: COMPOSER_BUTTON_INSET,
					marginBottom: composerExpanded() ? COMPOSER_BUTTON_INSET : 0,
					backgroundColor: "#ff453a",
					cursor: "pointer"
				}));
				const __nsh_hv47 = clone(__nsh_ht1);
				append(__nsh_hv46, __nsh_hv47);
				return __nsh_hv46;
			})() : (() => {
				const __nsh_hv48 = element("view");
				prop(__nsh_hv48, "onPress", () => {
					animateComposer();
					props.onStartRecording();
				});
				prop(__nsh_hv48, "role", "button");
				prop(__nsh_hv48, "accessibilityLabel", "Записать голос");
				prop(__nsh_hv48, "class", "shrink-0 items-center justify-center");
				prop(__nsh_hv48, "hoverStyle", { opacity: .85 });
				prop(__nsh_hv48, "activeStyle", { opacity: .7 });
				bindProp(__nsh_hv48, "style", () => ({
					width: COMPOSER_SEND,
					height: COMPOSER_SEND,
					borderRadius: composerCorners(composerExpanded(), scopeShown()).button,
					marginRight: COMPOSER_BUTTON_INSET,
					marginBottom: composerExpanded() ? COMPOSER_BUTTON_INSET : 0,
					backgroundColor: props.colors.accent,
					cursor: "pointer"
				}));
				insert(__nsh_hv48, component(Glyph, {
					name: "mic",
					size: 17,
					get color() {
						return accentMark(props.colors.accent);
					}
				}));
				return __nsh_hv48;
			})()
		]);
		append(__nsh_hv27, __nsh_hv33);
		insert(__nsh_hv27, [
			() => scopeShown() && (() => {
				const __nsh_hv28 = element("view");
				prop(__nsh_hv28, "class", "relative w-full overflow-hidden");
				bindProp(__nsh_hv28, "style", () => ({
					height: scopeHeight(),
					opacity: scopeOpacity()
				}));
				const __nsh_hv29 = element("view");
				prop(__nsh_hv29, "class", "absolute left-0 right-0 top-0 bottom-0");
				insert(__nsh_hv29, component(VoiceLine, {
					get level() {
						return props.level;
					},
					get active() {
						return props.recording;
					},
					get colors() {
						return props.colors;
					}
				}));
				append(__nsh_hv28, __nsh_hv29);
				return __nsh_hv28;
			})(),
			() => scopeShown() && (() => {
				const __nsh_hv30 = element("view");
				prop(__nsh_hv30, "class", "w-full");
				bindProp(__nsh_hv30, "style", () => ({
					height: scopeHeight() > .5 ? 1 : 0,
					backgroundColor: props.colors.border
				}));
				return __nsh_hv30;
			})(),
			() => props.voiceError() && (() => {
				const __nsh_hv31 = element("view");
				prop(__nsh_hv31, "class", "w-full");
				prop(__nsh_hv31, "style", {
					paddingLeft: COMPOSER_PAD_X,
					paddingRight: COMPOSER_PAD_X,
					paddingTop: 8
				});
				const __nsh_hv32 = element("text");
				prop(__nsh_hv32, "class", "text-[14px]");
				prop(__nsh_hv32, "style", { color: "#ff453a" });
				insert(__nsh_hv32, () => props.voiceError());
				append(__nsh_hv31, __nsh_hv32);
				return __nsh_hv31;
			})()
		], __nsh_hv33);
		append(__nsh_hv26, __nsh_hv27);
		append(__nsh_hv25, __nsh_hv26);
		append(__nsh_hv16, __nsh_hv17);
		append(__nsh_hv16, __nsh_hv25);
		insert(__nsh_hv16, component(EngineBanner, {
			get message() {
				return props.error;
			},
			get onRetry() {
				return props.onRetry;
			},
			get colors() {
				return props.colors;
			},
			retryLabel: "Повторить загрузку дневника"
		}), __nsh_hv17);
		append(__nsh_hv15, __nsh_hv16);
		return __nsh_hv15;
	})();
}

//#endregion
//#region fonts.ts
const MONO = "Geist Mono";

//#endregion
//#region highlight.ts
const WORDS = {
	rust: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while",
	ts: "abstract as async await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null of private protected public readonly return set static super switch this throw true try type typeof undefined var void while yield",
	js: "async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield",
	python: "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield",
	go: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil",
	sql: "add all alter and as asc between by case cast column create delete desc distinct drop else end exists from group having in index inner insert into is join key left like limit not null off offset on or order outer primary references right select set table then union unique update values when where with",
	bash: "if then else elif fi for while do done case esac function in export local readonly return exit echo cd source set unset",
	json: "true false null",
	css: "important media supports font face keyframes import from to",
	html: "",
	markdown: ""
};
const WORD_SET = {};
function wordsOf(language) {
	if (!WORD_SET[language]) WORD_SET[language] = new Set((WORDS[language] ?? "").split(/\s+/).filter(Boolean));
	return WORD_SET[language];
}
const ALIASES = {
	rs: "rust",
	js: "js",
	javascript: "js",
	jsx: "js",
	mjs: "js",
	tsx: "ts",
	typescript: "ts",
	py: "python",
	python3: "python",
	sh: "bash",
	shell: "bash",
	zsh: "bash",
	console: "bash",
	golang: "go",
	postgres: "sql",
	postgresql: "sql",
	mysql: "sql",
	sqlite: "sql",
	yml: "yaml",
	yaml: "yaml",
	md: "markdown",
	markdown: "markdown",
	text: "",
	plaintext: "",
	htm: "html",
	xml: "html",
	svg: "html",
	scss: "css",
	less: "css"
};
function languageOf(name) {
	const key = (name ?? "").trim().toLowerCase();
	if (!key) return "";
	const mapped = ALIASES[key] ?? key;
	if (!mapped) return "";
	if (mapped === "html" || mapped === "css" || mapped === "markdown" || mapped === "yaml") return mapped;
	return WORDS[mapped] ? mapped : "";
}
const lineComment = {
	rust: ["//"],
	ts: ["//"],
	js: ["//"],
	go: ["//"],
	python: ["#"],
	bash: ["#"],
	sql: ["--"],
	yaml: ["#"],
	css: [],
	html: [],
	markdown: [],
	json: []
};
const quotePairs = {
	rust: ["\"", "'"],
	ts: [
		"\"",
		"'",
		"`"
	],
	js: [
		"\"",
		"'",
		"`"
	],
	python: ["\"", "'"],
	go: [
		"\"",
		"'",
		"`"
	],
	sql: ["'"],
	bash: ["\"", "'"],
	json: ["\""],
	yaml: ["\"", "'"],
	css: ["\"", "'"],
	html: ["\"", "'"],
	markdown: ["\"", "'"]
};
const identifier = /[A-Za-z_$\u0400-\u04FF][A-Za-z0-9_$\u0400-\u04FF]*/y;
const number = /(?:0[xXbBoO][0-9a-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)(?:[a-zA-Z]{0,3})?/y;
function scan(code, language) {
	const lang = languageOf(language);
	const tokens = [];
	if (!lang) return tokens;
	const words = wordsOf(lang);
	const comments = lineComment[lang] ?? [];
	const quotes = quotePairs[lang] ?? ["\""];
	const push = (from, to, kind) => {
		if (to > from) tokens.push({
			from,
			to,
			kind
		});
	};
	let i = 0;
	while (i < code.length) {
		const ch = code[i];
		if (comments.find((mark) => code.startsWith(mark, i))) {
			let end = code.indexOf("\n", i);
			if (end === -1) end = code.length;
			push(i, end, "comment");
			i = end;
			continue;
		}
		if (code.startsWith("/*", i)) {
			const end = code.indexOf("*/", i + 2);
			const stop = end === -1 ? code.length : end + 2;
			push(i, stop, "comment");
			i = stop;
			continue;
		}
		if (lang === "html" && code.startsWith("<!--", i)) {
			const end = code.indexOf("-->", i + 4);
			const stop = end === -1 ? code.length : end + 3;
			push(i, stop, "comment");
			i = stop;
			continue;
		}
		if (lang === "markdown" && (i === 0 || code[i - 1] === "\n")) {
			const fence = /```\w*/.exec(code.slice(i))?.[0];
			if (fence) {
				push(i, i + fence.length, "keyword");
				i += fence.length;
				continue;
			}
			if (/^#{1,6} /.exec(code.slice(i))) {
				let end = code.indexOf("\n", i);
				if (end === -1) end = code.length;
				push(i, end, "function");
				i = end;
				continue;
			}
			if (/^[-*+] /.exec(code.slice(i))) {
				push(i, i + 2, "keyword");
				i += 2;
				continue;
			}
		}
		if (lang === "html") {
			if (ch === "<") {
				const tag = /^<\/?([A-Za-z][\w:-]*)/.exec(code.slice(i));
				if (tag) {
					push(i, i + tag[0].length, "tag");
					i += tag[0].length;
					continue;
				}
				push(i, i + 1, "comment");
				i += 1;
				continue;
			}
			if (ch === ">") {
				push(i, i + 1, "comment");
				i += 1;
				continue;
			}
			const attr = /^([A-Za-z_:][\w:.-]*)(?==)/.exec(code.slice(i));
			if (attr && /[\s"']/.test(code[i - 1] ?? " ")) {
				push(i, i + attr[1].length, "property");
				i += attr[1].length;
				continue;
			}
		}
		if (lang === "css") {
			if (ch === "@") {
				const at = /^@[A-Za-z-]+/.exec(code.slice(i));
				if (at) {
					push(i, i + at[0].length, "keyword");
					i += at[0].length;
					continue;
				}
			}
			if (ch === "." || ch === "#") {
				const selector = /^[.#][A-Za-z_-][\w-]*/.exec(code.slice(i));
				if (selector) {
					push(i, i + selector[0].length, "function");
					i += selector[0].length;
					continue;
				}
			}
			if (/[A-Za-z-]/.test(ch) && code[i + 1] === "-" || ch === "-") {
				const prop = /^-{0,2}[A-Za-z-]+(?=\s*:)/.exec(code.slice(i));
				if (prop) {
					push(i, i + prop[0].length, "property");
					i += prop[0].length;
					continue;
				}
			}
		}
		if (quotes.includes(ch)) {
			const triple = code.startsWith(ch + ch + ch, i);
			const mark = triple ? ch + ch + ch : ch;
			let j = i + mark.length;
			while (j < code.length) {
				if (code[j] === "\\") {
					j += 2;
					continue;
				}
				if (code.startsWith(mark, j)) {
					j += mark.length;
					break;
				}
				if (!triple && code[j] === "\n" && ch !== "`") break;
				j += 1;
			}
			const stop = Math.min(j, code.length);
			const after = code.slice(stop).match(/^\s*:/);
			push(i, stop, (lang === "json" || lang === "yaml") && after ? "property" : "string");
			i = stop;
			continue;
		}
		if (/[0-9]/.test(ch)) {
			number.lastIndex = i;
			const match = number.exec(code);
			if (match && match.index === i) {
				push(i, i + match[0].length, "number");
				i += match[0].length;
				continue;
			}
		}
		if (/[A-Za-z_$\u0400-\u04FF]/.test(ch)) {
			identifier.lastIndex = i;
			const match = identifier.exec(code);
			if (match && match.index === i) {
				const word = match[0];
				const next = code[i + word.length];
				let kind = null;
				const lower = word.toLowerCase();
				if (words.has(word)) kind = lower === "true" || lower === "false" || lower === "null" || lower === "none" ? "literal" : "keyword";
				else if (next === "(") kind = "function";
				else if (next === "!" && code[i + word.length + 1] === "(") kind = "function";
				else if (lang === "json" && next === ":") kind = "property";
				else if (lang === "yaml" && next === ":") kind = "property";
				if (kind) push(i, i + word.length, kind);
				i += word.length;
				continue;
			}
		}
		i += 1;
	}
	return tokens;
}
function tokenColors(dark) {
	return dark ? {
		comment: "#7f8b93",
		string: "#b8dc9a",
		number: "#e3b341",
		keyword: "#c9a2f7",
		literal: "#e39a6b",
		function: "#8ec7f5",
		property: "#f0c674",
		tag: "#f29d92"
	} : {
		comment: "#8a8f98",
		string: "#4a7d2f",
		number: "#9a5b00",
		keyword: "#7a3fb5",
		literal: "#a1451b",
		function: "#1f5f9e",
		property: "#8a6d1f",
		tag: "#a1322c"
	};
}

//#endregion
//#region recent.ts
/** How many entries the list keeps. */
const RECENT_LIMIT = 10;
const STORAGE_KEY = "mundus.atlas.recent.v1";
const items = signal([]);
let staged = null;
let stamp$1 = 0;
function loadRecent() {
	const at = stamp$1;
	Storage.getItem(STORAGE_KEY).then((value) => {
		if (at !== stamp$1) return;
		items.set(readJson$1(value));
	});
}
function rememberRecent(entry) {
	const title = entry.title.trim();
	if (!title) return;
	const next = [{
		...entry,
		title,
		at: Date.now()
	}, ...items().filter((item) => !(item.kind === entry.kind && item.id === entry.id))].slice(0, 10);
	items.set(next);
	stamp$1 += 1;
	Storage.setItem(STORAGE_KEY, JSON.stringify(next));
}
function stageRecent(entry) {
	const title = entry.title.trim();
	if (!title) return;
	staged = {
		kind: entry.kind,
		id: entry.id,
		title
	};
	const list = items();
	const index = list.findIndex((item) => item.kind === entry.kind && item.id === entry.id);
	if (index === -1) {
		const next = [{
			...entry,
			title,
			at: Date.now()
		}, ...list].slice(0, 10);
		items.set(next);
		stamp$1 += 1;
		Storage.setItem(STORAGE_KEY, JSON.stringify(next));
	} else if (list[index].title !== title) {
		const next = list.map((item, i) => i === index ? {
			...item,
			title
		} : item);
		items.set(next);
		stamp$1 += 1;
		Storage.setItem(STORAGE_KEY, JSON.stringify(next));
	}
}
function commitRecent(entry) {
	const pending = staged;
	if (!pending) return;
	if (entry && (entry.kind !== pending.kind || entry.id !== pending.id)) return;
	staged = null;
	const title = entry?.title?.trim() || pending.title;
	rememberRecent({
		kind: pending.kind,
		id: pending.id,
		title
	});
}
function forgetRecent(kind, id) {
	if (staged && staged.kind === kind && staged.id === id) staged = null;
	const next = items().filter((item) => !(item.kind === kind && item.id === id));
	if (next.length === items().length) return;
	items.set(next);
	stamp$1 += 1;
	Storage.setItem(STORAGE_KEY, JSON.stringify(next));
}
function forgetMissingNotes(ids) {
	const before = items();
	const next = before.filter((item) => item.kind !== "note" || ids.has(item.id));
	if (next.length === before.length) return;
	if (staged && staged.kind === "note" && !ids.has(staged.id)) staged = null;
	items.set(next);
	stamp$1 += 1;
	Storage.setItem(STORAGE_KEY, JSON.stringify(next));
}
function readJson$1(value) {
	if (!value) return [];
	try {
		const parsed = JSON.parse(value);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((item) => {
			if (!item || typeof item !== "object") return false;
			const entry = item;
			return (entry.kind === "note" || entry.kind === "game") && typeof entry.id === "string" && typeof entry.title === "string";
		}).slice(0, 10);
	} catch {
		return [];
	}
}

//#endregion
//#region notes-outline.tsx
/** AnyType draws at most fifty marks: a rail longer than the page stops pointing anywhere. */
const OUTLINE_LIMIT = 50;
const OUTLINE_INSET = 14;
const TICK_WIDTHS = [
	20,
	18,
	16,
	14,
	12,
	10
];
const TICK_ACTIVE_WIDTH = 26;
const TICK_ROW_HEIGHT = 6;
const TICK_PAD_TOP = 12;
const POPOVER_ROW_HEIGHT = 36;
const POPOVER_CLOSE_MS = 140;
/** Direct mapping from heading level (H1..H6) to tick width in points: H1 longest, H6 shortest. */
function outlineTickWidth(level) {
	const index = Math.min(6, Math.max(1, Math.round(level))) - 1;
	return TICK_WIDTHS[index];
}
/** Left padding for a row in the outline board, indented by heading hierarchy. */
function outlineRowIndent(level, minLevel = 1) {
	return 12 + Math.max(0, Math.min(6, Math.max(1, Math.round(level))) - Math.min(6, Math.max(1, Math.round(minLevel)))) * 14;
}
/** Scroll-spy selection: last heading at or above the reading threshold, defaulting to the first. */
function activeOutlineIndex(ys, threshold) {
	let active = -1;
	for (let index = 0; index < ys.length; index += 1) {
		const y = ys[index];
		if (y !== null && y <= threshold) active = index;
	}
	return active >= 0 ? active : 0;
}
/** The mark a document position belongs to: the deepest one at or before it,
* and the first for a position before them all. It is the rule the rail reads
* too: its list of marks is capped, so a reader past the cap sits on the
* deepest mark listed — the end of a long note never reads as its start. */
function resolveOutlineActive(marks, pos) {
	if (!marks.length) return 0;
	let active = marks[0].pos;
	for (const mark of marks) if (mark.pos <= pos) active = mark.pos;
	else break;
	return active;
}
function boardShadow(dark) {
	return dark ? "0 4px 12px rgba(0,0,0,0.45), 0 12px 32px rgba(0,0,0,0.42)" : "0 4px 12px rgba(15,23,42,0.08), 0 12px 32px rgba(15,23,42,0.12)";
}
function NotesOutlineRail(props) {
	const open = signal(false);
	let closeTimer = null;
	const cancelClose = () => {
		if (closeTimer) {
			clearTimeout(closeTimer);
			closeTimer = null;
		}
	};
	const openRail = () => {
		cancelClose();
		props.onHoverOpen();
		open.set(true);
	};
	const closeRail = () => {
		cancelClose();
		closeTimer = setTimeout(() => {
			closeTimer = null;
			open.set(false);
		}, POPOVER_CLOSE_MS);
	};
	effect(() => () => cancelClose());
	const rows = () => props.marks();
	const list = () => rows().slice(0, 50);
	const minLevel = () => rows().reduce((min, item) => Math.min(min, item.level), 6);
	const maxBody = () => Math.max(160, props.maxHeight() - 32);
	const boardStart = () => Math.max(0, rows().findIndex((mark) => mark.pos === resolveOutlineActive(rows(), props.activePos()))) * POPOVER_ROW_HEIGHT;
	const renderRows = () => {
		const items = rows();
		const activePos = resolveOutlineActive(items, props.activePos());
		const base = minLevel();
		const rowActiveBg = props.dark ? colorAlpha("#ffffff", .08) : colorAlpha("#000000", .06);
		const rowHoverBg = props.dark ? colorAlpha("#ffffff", .12) : colorAlpha("#000000", .09);
		return (() => {
			const __nsh_hv0 = element("view");
			prop(__nsh_hv0, "style", { gap: 2 });
			insert(__nsh_hv0, () => items.map((mark) => {
				const active = mark.pos === activePos;
				return (() => {
					const __nsh_hv1 = element("view");
					prop(__nsh_hv1, "onPress", () => props.onSelect(mark));
					prop(__nsh_hv1, "role", "button");
					bindProp(__nsh_hv1, "accessibilityLabel", () => mark.text || "Заголовок");
					prop(__nsh_hv1, "accessibilityState", { selected: active });
					prop(__nsh_hv1, "hoverStyle", { backgroundColor: rowHoverBg });
					bindProp(__nsh_hv1, "style", () => ({
						paddingLeft: outlineRowIndent(mark.level, base),
						paddingRight: 12,
						paddingTop: 7,
						paddingBottom: 7,
						borderRadius: 8,
						backgroundColor: active ? rowActiveBg : "transparent",
						cursor: "pointer"
					}));
					const __nsh_hv2 = element("text");
					prop(__nsh_hv2, "class", "truncate");
					bindProp(__nsh_hv2, "style", () => ({
						fontSize: 13.5,
						lineHeight: 20,
						fontWeight: active ? 500 : 400,
						color: active ? props.colors.foreground : colorAlpha(props.colors.foreground, .84)
					}));
					insert(__nsh_hv2, () => mark.text || "Заголовок");
					append(__nsh_hv1, __nsh_hv2);
					return __nsh_hv1;
				})();
			}));
			return __nsh_hv0;
		})();
	};
	const renderTicks = () => {
		const items = list();
		const activePos = resolveOutlineActive(items, props.activePos());
		const tickActive = props.dark ? "#ffffff" : props.colors.foreground;
		const tickIdle = props.dark ? colorAlpha("#ffffff", .26) : colorAlpha("#000000", .22);
		return (() => {
			const __nsh_hv3 = element("view");
			prop(__nsh_hv3, "class", "items-end");
			bindProp(__nsh_hv3, "style", () => ({
				paddingTop: TICK_PAD_TOP,
				paddingBottom: TICK_PAD_TOP,
				paddingLeft: 12,
				paddingRight: 2,
				gap: items.length > 25 ? 5 : 8
			}));
			insert(__nsh_hv3, () => items.map((mark) => {
				const active = mark.pos === activePos;
				return (() => {
					const __nsh_hv4 = element("view");
					prop(__nsh_hv4, "onPress", () => props.onSelect(mark));
					prop(__nsh_hv4, "role", "button");
					bindProp(__nsh_hv4, "accessibilityLabel", () => mark.text || "Заголовок");
					prop(__nsh_hv4, "accessibilityState", { selected: active });
					prop(__nsh_hv4, "class", "items-end justify-center");
					prop(__nsh_hv4, "style", {
						width: 30,
						height: TICK_ROW_HEIGHT,
						cursor: "pointer"
					});
					const __nsh_hv5 = element("view");
					bindProp(__nsh_hv5, "style", () => ({
						width: active ? TICK_ACTIVE_WIDTH : outlineTickWidth(mark.level),
						height: 2,
						borderRadius: 1,
						backgroundColor: active ? tickActive : tickIdle,
						transitionProperty: "background-color",
						transitionTimingFunction: "spring(320, 26)"
					}));
					append(__nsh_hv4, __nsh_hv5);
					return __nsh_hv4;
				})();
			}));
			return __nsh_hv3;
		})();
	};
	const renderBoard = () => {
		const bodyHeight = maxBody();
		const scrollable = rows().length * POPOVER_ROW_HEIGHT > bodyHeight;
		return (() => {
			const __nsh_hv6 = element("view");
			prop(__nsh_hv6, "testID", "notes-outline-board");
			bindProp(__nsh_hv6, "style", () => ({
				width: 256,
				borderRadius: 14,
				borderWidth: 1,
				borderColor: props.dark ? colorAlpha("#ffffff", .1) : props.colors.border,
				backgroundColor: props.colors.card,
				padding: 8,
				boxShadow: boardShadow(props.dark)
			}));
			insert(__nsh_hv6, () => scrollable ? (() => {
				const __nsh_hv7 = element("scroll");
				prop(__nsh_hv7, "scrollbar", false);
				prop(__nsh_hv7, "style", { height: bodyHeight });
				bindProp(__nsh_hv7, "contentOffset", () => ({ y: boardStart() }));
				insert(__nsh_hv7, () => renderRows());
				return __nsh_hv7;
			})() : renderRows());
			return __nsh_hv6;
		})();
	};
	return (() => {
		const __nsh_hv8 = element("view");
		prop(__nsh_hv8, "class", "absolute top-0 bottom-0 justify-center items-end");
		prop(__nsh_hv8, "style", {
			right: 14,
			pointerEvents: "box-none",
			zIndex: 20
		});
		insert(__nsh_hv8, () => list().length >= 2 && (() => {
			const __nsh_hv9 = element("view");
			prop(__nsh_hv9, "testID", "notes-outline-rail");
			prop(__nsh_hv9, "onMouseEnter", openRail);
			prop(__nsh_hv9, "onMouseLeave", closeRail);
			insert(__nsh_hv9, () => open() ? renderBoard() : renderTicks());
			return __nsh_hv9;
		})());
		return __nsh_hv8;
	})();
}

//#endregion
//#region notes.tsx
const __nsh_ht0$1 = template(["view", { class: "h-full" }]);
let commands = {
	create() {},
	save() {},
	remove() {},
	reload() {}
};
let editorRef = null;
let menuAnchor = null;
const outline = signal([]);
const activeOutlinePos = signal(0);
let outlineTimer = null;
let outlineSyncTimer = null;
let outlineSettleTimer = null;
let splitScrollRef;
let splitScrollY = 0;
let pageTopY = 48;
let pinnedOutlinePos = null;
let pinnedScrollY = 0;
let saveTimer = null;
const SAVE_DELAY_MS = 700;
const COMPACT_LIBRARY = 560;
const LIBRARY_BOTTOM = 104;
const LIBRARY_LIST_PAD = 12;
const PAGE_MAX = 720;
const PAGE_PAD = 40;
const PREVIEW_BLOCKS = 14;
const SLASH_MENU_HEIGHT = 320;
const SLASH_ITEMS = [
	{
		id: "text",
		label: "Текст",
		hint: "обычный абзац",
		keys: "text paragraph p",
		make: () => command("setParagraph")
	},
	{
		id: "h1",
		label: "Заголовок 1",
		hint: "крупный раздел",
		keys: "heading h1",
		make: () => command("setHeading", { level: 1 })
	},
	{
		id: "h2",
		label: "Заголовок 2",
		hint: "раздел",
		keys: "heading h2",
		make: () => command("setHeading", { level: 2 })
	},
	{
		id: "h3",
		label: "Заголовок 3",
		hint: "подраздел",
		keys: "heading h3",
		make: () => command("setHeading", { level: 3 })
	},
	{
		id: "bullet",
		label: "Список",
		hint: "маркированный",
		keys: "list bullet ul",
		make: () => command("toggleBulletList")
	},
	{
		id: "ordered",
		label: "Нумерация",
		hint: "нумерованный список",
		keys: "ordered list ol number",
		make: () => command("toggleOrderedList")
	},
	{
		id: "task",
		label: "Чек-лист",
		hint: "задачи с галочками",
		keys: "task todo check",
		make: () => command("toggleTaskList")
	},
	{
		id: "quote",
		label: "Цитата",
		hint: "выделить блок",
		keys: "quote blockquote",
		make: () => command("toggleBlockquote")
	},
	{
		id: "code",
		label: "Код",
		hint: "блок кода",
		keys: "code",
		make: () => command("toggleCodeBlock")
	},
	{
		id: "table",
		label: "Таблица",
		hint: "3 на 3 с заголовком",
		keys: "table",
		make: () => insertTable({
			rows: 3,
			cols: 3,
			withHeaderRow: true
		})
	},
	{
		id: "rule",
		label: "Разделитель",
		hint: "горизонтальная линия",
		keys: "divider rule hr line",
		make: () => command("setHorizontalRule")
	}
];
const notes = signal([]);
const editorVersion = signal(0);
function blockSize(node) {
	const block = node;
	if (!block) return 1;
	if (typeof block.text === "string") return block.text.length;
	if (block.type === "image" || block.type === "hardBreak" || block.type === "horizontalRule") return 1;
	let size = 2;
	for (const child of block.content ?? []) size += blockSize(child);
	return size;
}
function shownLanguage(named) {
	const known = languageOf(named);
	if (known) return known;
	const key = named.trim().toLowerCase();
	if (!key || key === "text" || key === "plaintext" || key === "plain" || key === "txt") return "";
	return named.trim();
}
const codeLanguages = [
	["rust", "Rust"],
	["ts", "TypeScript"],
	["js", "JavaScript"],
	["python", "Python"],
	["json", "JSON"],
	["bash", "Bash"],
	["sql", "SQL"],
	["go", "Go"],
	["html", "HTML"],
	["css", "CSS"],
	["markdown", "Markdown"],
	["", "Простой текст"]
];
function languageLabel(name) {
	const found = codeLanguages.find(([value]) => value === name);
	return found ? found[1] : name || "Простой текст";
}
const PICTURE_LIMIT = 4194304;
const PICTURE_FILE = /\.(png|jpe?g|gif|webp|heic|avif)$/i;
function pictureUri(file) {
	if (file.data.byteLength > PICTURE_LIMIT) {
		console.log("[atlas-notes] picture is larger than 4 MiB:", file.name);
		return null;
	}
	return `data:${file.mime && file.mime.startsWith("image/") ? file.mime : "image/png"};base64,${Buffer.from(file.data).toString("base64")}`;
}
const PICTURE_WIDTH = 520;
function insertPicture(session, src) {
	session.run(command("setImage", { src }));
	try {
		const found = session.findParentNode("image");
		if (typeof found?.pos === "number") session.run(setNodeAttribute(found.pos, "width", PICTURE_WIDTH));
	} catch {}
}
function pictureSources(pasted) {
	const sources = [];
	for (const file of pasted.files) {
		if (!file.mime || !file.mime.startsWith("image/")) continue;
		const src = pictureUri(file);
		if (src) sources.push(src);
	}
	for (const uri of pasted.uris) if (PICTURE_FILE.test(uri)) sources.push(uri);
	return sources;
}
function pastePictures(pasted, session) {
	for (const src of pictureSources(pasted)) insertPicture(session, src);
}
const copiedId = signal(null);
let copiedTimer = null;
function copyBlock(text, id) {
	Clipboard.writeText(text);
	copiedId.set(id);
	if (copiedTimer) clearTimeout(copiedTimer);
	copiedTimer = setTimeout(() => {
		copiedId.set(null);
		copiedTimer = null;
	}, 1400);
}
const highlight = new RichEditorPlugin("highlight");
const proseGutter = new RichEditorPlugin("note-prose-gutter");
const TABLE_BLEED = 8;
const gutterSignature = /* @__PURE__ */ new WeakMap();
function applyProseGutter(session, revisions) {
	const doc = session.getJSON();
	let from = 0;
	const decorations = [];
	for (const block of doc.content ?? []) {
		const to = from + blockSize(block);
		if (block.type !== "table") decorations.push({
			from,
			to,
			kind: "node",
			attrs: { class: "mx-2" }
		});
		from = to;
	}
	const signature = decorations.map(({ from, to }) => `${from}:${to}`).join(",");
	if (gutterSignature.get(session) === signature) return;
	gutterSignature.set(session, signature);
	session.setDecorations(proseGutter.key, decorations);
	revisions.add(session.revision);
}
let paintedDark = true;
const selectedId = signal(null);
const draftTitle = signal("");
const dirty = signal(false);
const slashOpen = signal(false);
const slashQuery = signal("");
const slashIndex = signal(0);
const slashTop = signal(0);
const slashLeft = signal(0);
const gridWidth = signal(0);
function compact() {
	const room = gridWidth() > 0 ? gridWidth() : pageRoom();
	return room > 0 && room < COMPACT_LIBRARY;
}
const loading = signal(true);
const pageRoom = signal(0);
const pageTall = signal(0);
let openingNew = false;
let editor = null;
let slashSeg = null;
let asked = false;
let segments = [];
let segSerial = 0;
let singlePainted = "";
const singlePaintRevs = /* @__PURE__ */ new Set();
let epoch = 0;
let split = false;
const codeLayout = signal(false);
const segmentList = signal([]);
const bodyRev = signal(0);
const singleBodyEmpty = signal(true);
const segRefs = /* @__PURE__ */ new Map();
const segHeights = /* @__PURE__ */ new Map();
const segTops = /* @__PURE__ */ new Map();
const segHeightRev = signal(0);
let wantFocus = null;
let wantCaret = null;
let reshaping = false;
let splitTimer = null;
let reshapeTimer = null;
let reshapeRuns = 0;
function bindNoteCommands(next) {
	commands = next;
	if (asked) commands.reload();
}
function addNote(note) {
	loading.set(false);
	const id = text$1(note.id);
	notes.set([note, ...notes().filter((item) => text$1(item.id) !== id)]);
	if (openingNew) {
		openingNew = false;
		select(note);
	}
}
function setNotes(next) {
	loading.set(false);
	forgetMissingNotes(new Set(next.map((note) => text$1(note.id))));
	const before = new Set(notes().map((note) => text$1(note.id)));
	if (openingNew) {
		notes.set(next);
		const fresh = next.find((note) => !before.has(text$1(note.id)));
		if (fresh) {
			openingNew = false;
			select(fresh);
		}
		return;
	}
	if (sameLibrary(notes(), next)) return;
	notes.set(next);
	const current = selectedId();
	if (current && next.some((note) => text$1(note.id) === current)) return;
	if (current) closeNote();
}
function sameLibrary(left, right) {
	if (left.length !== right.length) return false;
	for (let index = 0; index < left.length; index += 1) {
		if (text$1(left[index].id) !== text$1(right[index].id)) return false;
		if (text$1(left[index].updatedAt) !== text$1(right[index].updatedAt)) return false;
		if (text$1(left[index].title) !== text$1(right[index].title)) return false;
	}
	return true;
}
function text$1(value) {
	return String(value);
}
function paintNodes(nodes, from, palette, out) {
	let at = from;
	for (const node of nodes) {
		const kind = node?.type;
		if (kind === "text") {
			at += String(node.text ?? "").length;
			continue;
		}
		if (kind === "codeBlock") {
			const body = (Array.isArray(node.content) ? node.content : []).map((child) => String(child?.text ?? "")).join("");
			for (const token of scan(body, languageOf(node?.attrs?.language))) out.push({
				from: at + 1 + token.from,
				to: at + 1 + token.to,
				kind: "inline",
				attrs: { class: `text-[${palette[token.kind]}]` }
			});
			at += body.length + 2;
			continue;
		}
		if (Array.isArray(node?.content)) {
			at = paintNodes(node.content, at + 1, palette, out) + 1;
			continue;
		}
		at += 1;
	}
	return at;
}
function paintCode() {
	const palette = tokenColors(paintedDark);
	if (split) {
		for (const seg of segments) {
			if (!seg.paint) continue;
			const doc = seg.session.getJSON();
			const sig = `${paintedDark}|${JSON.stringify(doc)}`;
			if (seg.painted === sig) continue;
			const marks = [];
			paintNodes(doc.content ?? [], 0, palette, marks);
			seg.session.setDecorations(seg.paint.key, marks);
			seg.painted = sig;
			seg.paintRevs.add(seg.session.revision);
		}
		return;
	}
	const live = editor;
	if (!live) return;
	const doc = live.getJSON();
	const sig = `${paintedDark}|${JSON.stringify(doc)}`;
	if (singlePainted === sig) return;
	const marks = [];
	paintNodes(doc.content ?? [], 0, palette, marks);
	live.setDecorations("highlight", marks);
	singlePainted = sig;
	singlePaintRevs.add(live.revision);
}
let paintTimer = null;
function schedulePaint() {
	if (paintTimer) clearTimeout(paintTimer);
	paintTimer = setTimeout(paintCode, 60);
}
function editorExtensions(trailing = true) {
	return [StarterKit.configure({
		heading: { levels: [
			1,
			2,
			3,
			4,
			5,
			6
		] },
		highlight: false,
		subscript: false,
		superscript: false,
		textStyle: false,
		textAlign: false,
		...trailing ? {} : { trailingNode: false }
	}), TableKit.configure({ table: { resizable: false } })];
}
function docOf(nodes) {
	return {
		type: "doc",
		content: nodes.length ? nodes : [{ type: "paragraph" }]
	};
}
function hasCodeBlock(doc) {
	const content = doc?.content;
	return Array.isArray(content) && content.some((node) => node?.type === "codeBlock");
}
function groupsOf(doc) {
	const content = doc?.content;
	const nodes = Array.isArray(content) ? content : [];
	const groups = [];
	let prose = [];
	const flush = () => {
		if (!prose.length) return;
		groups.push({
			kind: "prose",
			nodes: prose
		});
		prose = [];
	};
	for (const node of nodes) if (node?.type === "codeBlock") {
		flush();
		groups.push({
			kind: "code",
			node
		});
	} else prose.push(node);
	flush();
	if (!groups.length) groups.push({
		kind: "prose",
		nodes: [{ type: "paragraph" }]
	});
	return groups;
}
function groupKinds(doc) {
	return groupsOf(doc).map((group) => group.kind).join(",");
}
function currentDoc() {
	if (!split) return editor ? editor.getJSON() : docOf([]);
	const content = [];
	for (const seg of segments) {
		const doc = seg.session.getJSON();
		content.push(...doc.content ?? []);
	}
	return docOf(content);
}
function currentText() {
	if (!split) return editor ? editor.getText() : "";
	return segments.map((seg) => seg.session.getText()).filter((part) => part.length > 0).join("\n");
}
function codeOrdinal(doc, pos) {
	const content = doc.content ?? [];
	let at = 0;
	let ordinal = 0;
	for (const node of content) {
		const size = blockSize(node);
		if (node.type === "codeBlock") {
			if (pos >= at && pos <= at + size) return ordinal;
			ordinal += 1;
		}
		at += size;
	}
	return Math.max(0, ordinal - 1);
}
function shapeDrifted() {
	return groupKinds(currentDoc()) !== segments.map((seg) => seg.kind).join(",");
}
function activeCodeOrdinal() {
	const index = segments.findIndex((seg) => seg.session === editor);
	if (index < 0 || segments[index].kind !== "code") return -1;
	return segments.slice(0, index + 1).filter((seg) => seg.kind === "code").length - 1;
}
function retireSeg(seg) {
	try {
		seg.session.dispose();
	} catch {}
	try {
		seg.paint?.dispose();
	} catch {}
	headingLocsCache.delete(seg.session);
	segRefs.delete(seg.id);
	segHeights.delete(seg.id);
	segTops.delete(seg.id);
}
function bindSeg(session, epochAt) {
	session.on("revision", (event) => {
		if (epoch !== epochAt || reshaping) return;
		const seg = segments.find((item) => item.session === session);
		if (!seg) return;
		if (typeof event?.revision === "number" && seg.paintRevs.delete(event.revision)) return;
		editor = session;
		scheduleSave();
		syncSlash();
		scheduleOutline();
		if (seg.kind === "code" || session.findParentNode("codeBlock")) schedulePaint();
		bodyRev.set(bodyRev() + 1);
		if (split && shapeDrifted()) scheduleReshape();
	});
}
function createSeg(group) {
	const id = ++segSerial;
	const paint = group.kind === "code" ? new RichEditorPlugin(`paint-${id}`) : null;
	const content = group.kind === "code" ? docOf([group.node]) : docOf(group.nodes);
	const epochAt = epoch;
	const make = (body) => {
		const paste = paint ? null : new RichEditorPlugin("note-markdown-paste");
		const session = createRichEditor({
			extensions: editorExtensions(false),
			plugins: paste ? [
				proseGutter,
				markdownPaste(),
				paste
			] : paint ? [paint] : [],
			content: body,
			format: "json"
		});
		if (paste) bindMarkdownPaste(paste, session);
		return session;
	};
	let session;
	try {
		session = make(content);
	} catch {
		session = make(docOf([{ type: "paragraph" }]));
	}
	const paintRevs = /* @__PURE__ */ new Set();
	if (group.kind === "prose") applyProseGutter(session, paintRevs);
	bindSeg(session, epochAt);
	return {
		id,
		kind: group.kind,
		session,
		paint,
		painted: "",
		paintRevs
	};
}
function markdownPaste() {
	return markdown({
		blockRules: false,
		inlineRules: false,
		copyAsMarkdown: false
	});
}
const MARKDOWN_BLOCK = /^ {0,3}(?:#{1,6}[ \t]+|>[ \t]+|[-*+][ \t]+|\d+[.)][ \t]+|`{3,}|~{3,}|---[ \t]*$)/m;
function bindMarkdownPaste(plugin, session) {
	plugin.handlePaste((slice, { text, html }) => {
		if (!html || session.findParentNode("codeBlock")) return false;
		const blocks = slice.content ?? [];
		if (!MARKDOWN_BLOCK.test(text) || !blocks.length || html.includes("data-pm-slice") || !blocks.every((block) => (block.type === "paragraph" || block.type === "codeBlock" && !block.attrs?.language) && (block.content ?? []).every((node) => node.type === "hardBreak" || node.type === "text" && !node.marks?.length))) return false;
		return session.insertContent(text, "markdown");
	});
}
function segSize(seg) {
	const doc = seg.session.getJSON();
	let size = 0;
	for (const node of doc?.content ?? []) size += blockSize(node);
	return size;
}
function caretDocPos() {
	const session = editor;
	if (!session) return null;
	const selection = session.selection;
	const local = selection?.head ?? selection?.anchor;
	if (typeof local !== "number") return null;
	if (!split) return local;
	const index = segments.findIndex((seg) => seg.session === session);
	if (index < 0) return local;
	let offset = 0;
	for (let at = 0; at < index; at += 1) offset += segSize(segments[at]);
	return offset + local;
}
function pieceAt(pos) {
	let offset = 0;
	for (const seg of segments) {
		const size = segSize(seg);
		if (pos <= offset + size) return {
			seg,
			local: Math.max(0, Math.min(pos - offset, size))
		};
		offset += size;
	}
	const last = segments[segments.length - 1];
	return last ? {
		seg: last,
		local: segSize(last)
	} : null;
}
function clampCaret(seg, local) {
	const size = segSize(seg);
	return size > 1 ? Math.max(1, Math.min(local, size - 1)) : 1;
}
function becomeSplit(doc, focusOrdinal) {
	epoch += 1;
	reshaping = true;
	if (splitTimer) {
		clearTimeout(splitTimer);
		splitTimer = null;
	}
	if (reshapeTimer) {
		clearTimeout(reshapeTimer);
		reshapeTimer = null;
	}
	const retiring = segments.slice();
	const retiringSingle = editor && !retiring.some((seg) => seg.session === editor) ? editor : null;
	const caret = focusOrdinal >= 0 ? null : caretDocPos();
	let groups = groupsOf(doc);
	let built = groups.map((group) => createSeg(group));
	const flat = docOf(built.flatMap((seg) => seg.session.getJSON().content ?? []));
	if (groupKinds(flat) !== groups.map((group) => group.kind).join(",")) {
		for (const seg of built) retireSeg(seg);
		groups = groupsOf(flat);
		built = groups.map((group) => createSeg(group));
	}
	segments = built;
	split = true;
	codeLayout.set(true);
	const codes = built.filter((seg) => seg.kind === "code");
	const focus = focusOrdinal >= 0 ? codes[focusOrdinal] ?? null : null;
	const held = focus || caret === null ? null : pieceAt(caret);
	editor = (focus ?? held?.seg ?? built.find((seg) => seg.kind === "prose") ?? built[0] ?? null)?.session ?? null;
	wantFocus = focus?.id ?? held?.seg.id ?? null;
	wantCaret = focus || !held ? null : clampCaret(held.seg, held.local);
	segmentList.set(built.map((seg) => ({
		id: seg.id,
		kind: seg.kind
	})));
	reshaping = false;
	for (const seg of retiring) retireSeg(seg);
	if (retiringSingle) try {
		retiringSingle.dispose();
	} catch {}
	paintCode();
}
function scheduleSplit(ordinal) {
	if (splitTimer || split) return;
	const epochAt = epoch;
	splitTimer = setTimeout(() => {
		splitTimer = null;
		if (epoch !== epochAt || !editor || split) return;
		const doc = editor.getJSON();
		if (!hasCodeBlock(doc)) return;
		becomeSplit(doc, ordinal);
	}, 0);
}
function scheduleReshape() {
	if (reshapeTimer || reshapeRuns > 8) return;
	const epochAt = epoch;
	reshapeTimer = setTimeout(() => {
		reshapeTimer = null;
		if (epoch !== epochAt || !split || reshaping) return;
		if (!shapeDrifted()) return;
		reshapeRuns += 1;
		becomeSplit(currentDoc(), activeCodeOrdinal());
	}, 0);
}
function teardownEditors() {
	epoch += 1;
	reshaping = true;
	if (splitTimer) {
		clearTimeout(splitTimer);
		splitTimer = null;
	}
	if (reshapeTimer) {
		clearTimeout(reshapeTimer);
		reshapeTimer = null;
	}
	if (outlineSyncTimer) {
		clearTimeout(outlineSyncTimer);
		outlineSyncTimer = null;
	}
	if (outlineSettleTimer) {
		clearTimeout(outlineSettleTimer);
		outlineSettleTimer = null;
	}
	reshapeRuns = 0;
	if (paintTimer) {
		clearTimeout(paintTimer);
		paintTimer = null;
	}
	const retiring = segments.slice();
	const single = editor && !retiring.some((seg) => seg.session === editor) ? editor : null;
	segments = [];
	editor = null;
	split = false;
	splitScrollY = 0;
	pinnedOutlinePos = null;
	pinnedScrollY = 0;
	wantFocus = null;
	wantCaret = null;
	singlePainted = "";
	singlePaintRevs.clear();
	segRefs.clear();
	segHeights.clear();
	segTops.clear();
	codeLayout.set(false);
	segmentList.set([]);
	copiedId.set(null);
	for (const seg of retiring) retireSeg(seg);
	if (single) try {
		single.dispose();
	} catch {}
	reshaping = false;
}
function open(note) {
	teardownEditors();
	closeSlash();
	slashIndex.set(0);
	if (note) {
		const doc = documentOf(note.doc);
		if (hasCodeBlock(doc)) becomeSplit(doc, -1);
		else mountSingle(doc);
		buildTitleEditor(text$1(note.title));
		savedBody = JSON.stringify(currentDoc());
		savedTitle = text$1(note.title);
		const marks = headingsOf(doc);
		outline.set(marks);
		activeOutlinePos.set(marks[0]?.pos ?? 0);
		paintCode();
	} else {
		buildTitleEditor("");
		outline.set([]);
		activeOutlinePos.set(0);
	}
	editorVersion.set(editorVersion() + 1);
}
function mountSingle(doc) {
	const epochAt = epoch;
	const paste = new RichEditorPlugin("note-markdown-paste");
	const made = makeEditor(doc, paste);
	singleBodyEmpty.set(made.getText().length === 0);
	bindMarkdownPaste(paste, made);
	applyProseGutter(made, singlePaintRevs);
	made.on("revision", (event) => {
		if (epoch !== epochAt || editor !== made) return;
		if (typeof event?.revision === "number" && singlePaintRevs.delete(event.revision)) return;
		scheduleSave();
		syncSlash();
		scheduleOutline();
		if (made.findParentNode("codeBlock")) schedulePaint();
		if (hasCodeBlock(made.getJSON())) {
			const parent = made.findParentNode("codeBlock");
			scheduleSplit(codeOrdinal(made.getJSON(), parent?.pos ?? 0));
		}
	});
	editor = made;
}
const TASK_CLASSES = { taskCheckbox: "w-4 h-4 rounded-[4px] border-[1.5px] border-border checked:border-primary checked:bg-primary" };
function makeEditor(doc, paste) {
	const options = (content) => ({
		extensions: editorExtensions(),
		plugins: paste ? [
			highlight,
			proseGutter,
			markdownPaste(),
			paste
		] : [],
		content,
		format: "json"
	});
	try {
		return createRichEditor(options(doc));
	} catch {
		return createRichEditor(options(documentOf(null)));
	}
}
function documentOf(doc) {
	if (!doc) return {
		type: "doc",
		content: [{ type: "paragraph" }]
	};
	try {
		return JSON.parse(JSON.stringify(doc));
	} catch {
		return {
			type: "doc",
			content: [{ type: "paragraph" }]
		};
	}
}
function headingsOf(doc) {
	const root = doc;
	if (!root || !Array.isArray(root.content)) return [];
	const marks = [];
	let pos = 1;
	for (const node of root.content) {
		const block = node;
		if (block.type === "heading" && Array.isArray(block.content)) {
			const text = block.content.map((child) => child?.text ?? "").join("").trim();
			marks.push({
				level: Math.min(6, Math.max(1, block.attrs?.level ?? 1)),
				text,
				pos: pos + 1
			});
		}
		pos += nodeSize(node);
	}
	return marks;
}
function nodeSize(node) {
	const block = node;
	if (!block) return 1;
	if (typeof block.text === "string") return block.text.length;
	if (!Array.isArray(block.content)) return 1;
	let size = 1;
	for (const child of block.content) size += nodeSize(child);
	return size;
}
function scheduleOutline() {
	if (outlineTimer) clearTimeout(outlineTimer);
	outlineTimer = setTimeout(() => {
		outlineTimer = null;
		if (!editor && !split) return;
		const next = headingsOf(currentDoc());
		const current = outline();
		if (!(next.length === current.length && next.every((mark, index) => {
			const old = current[index];
			return mark.pos === old.pos && mark.text === old.text && mark.level === old.level;
		}))) {
			outline.set(next);
			if (!next.some((mark) => mark.pos === activeOutlinePos())) activeOutlinePos.set(next[0]?.pos ?? 0);
		}
	}, 320);
}
function headingPmLocations(doc) {
	const root = doc;
	if (!root || !Array.isArray(root.content)) return [];
	const out = [];
	let pos = 0;
	for (const node of root.content) {
		const block = node;
		if (block.type === "heading" && Array.isArray(block.content)) out.push({
			nodePos: pos,
			textPos: pos + 1
		});
		pos += blockSize(node);
	}
	return out;
}
function cachedByRev(cache, key, rev, make) {
	const hit = cache.get(key);
	if (hit && hit.rev === rev) return hit.value;
	const value = make();
	cache.set(key, {
		rev,
		value
	});
	return value;
}
const headingLocsCache = /* @__PURE__ */ new Map();
function headingLocsOf(session) {
	return cachedByRev(headingLocsCache, session, bodyRev(), () => headingPmLocations(session.getJSON()));
}
function splitHeadingLocations() {
	const out = [];
	for (const seg of segments) {
		if (seg.kind !== "prose") continue;
		for (const loc of headingLocsOf(seg.session)) out.push({
			segId: seg.id,
			session: seg.session,
			nodePos: loc.nodePos,
			textPos: loc.textPos
		});
	}
	return out;
}
function outlineThreshold() {
	return Math.max(96, Math.round(pageTall() * .36));
}
function syncOutlineFromCaret(segId, localPos) {
	const marks = outline();
	if (marks.length < 2) return;
	if (split && segId !== null) {
		const segOrder = segments.findIndex((seg) => seg.id === segId);
		if (segOrder < 0) return;
		const locs = splitHeadingLocations();
		const count = Math.min(marks.length, locs.length);
		if (!count) return;
		let active = 0;
		for (let index = 0; index < count; index += 1) {
			const locOrder = segments.findIndex((seg) => seg.id === locs[index].segId);
			if (locOrder < segOrder || locOrder === segOrder && locs[index].nodePos <= localPos) active = index;
			else break;
		}
		if (activeOutlinePos() !== marks[active].pos) activeOutlinePos.set(marks[active].pos);
		return;
	}
	if (!editor) return;
	const locs = headingLocsOf(editor);
	const count = Math.min(marks.length, locs.length);
	if (!count) return;
	const active = activeOutlineIndex(locs.slice(0, count).map((loc) => loc.nodePos), localPos);
	if (activeOutlinePos() !== marks[active].pos) activeOutlinePos.set(marks[active].pos);
}
function syncOutlineFromViewport() {
	if (pinnedOutlinePos !== null) return;
	const marks = outline();
	if (marks.length < 2) return;
	const threshold = outlineThreshold();
	if (split) {
		const locs = splitHeadingLocations();
		const count = Math.min(marks.length, locs.length);
		if (!count) return;
		const ys = [];
		for (let index = 0; index < count; index += 1) {
			const loc = locs[index];
			const segTop = segTops.get(loc.segId);
			if (typeof segTop !== "number") {
				ys.push(null);
				continue;
			}
			let localY = 0;
			try {
				const rect = loc.session.nodeRect(loc.nodePos) ?? loc.session.coordsAtPos(loc.textPos);
				if (rect && typeof rect.y === "number") localY = rect.y;
			} catch {}
			ys.push(segTop + localY);
		}
		if (!ys.some((y) => y !== null)) return;
		const active = activeOutlineIndex(ys, splitScrollY + threshold);
		if (activeOutlinePos() !== marks[active].pos) activeOutlinePos.set(marks[active].pos);
		return;
	}
	if (!editor) return;
	const locs = headingLocsOf(editor);
	const count = Math.min(marks.length, locs.length);
	if (!count) return;
	const ys = [];
	for (let index = 0; index < count; index += 1) {
		const loc = locs[index];
		let y = null;
		try {
			const rect = editor.pageNodeRect(loc.nodePos) ?? editor.pageCoordsAtPos(loc.textPos);
			if (rect && typeof rect.y === "number") y = rect.y;
		} catch {}
		ys.push(y);
	}
	if (!ys.some((y) => y !== null)) return;
	const active = activeOutlineIndex(ys, pageTopY + threshold);
	if (activeOutlinePos() !== marks[active].pos) activeOutlinePos.set(marks[active].pos);
}
let caretSyncTimer = null;
let caretSyncAt = null;
function scheduleCaretOutline(segId, pos) {
	caretSyncAt = {
		segId,
		pos
	};
	if (caretSyncTimer) return;
	caretSyncTimer = setTimeout(() => {
		caretSyncTimer = null;
		const at = caretSyncAt;
		caretSyncAt = null;
		if (at) syncOutlineFromCaret(at.segId, at.pos);
	}, 60);
}
function scheduleOutlineSync() {
	if (outlineSyncTimer) return;
	outlineSyncTimer = setTimeout(() => {
		outlineSyncTimer = null;
		syncOutlineFromViewport();
	}, 60);
}
function onSplitScroll(y) {
	splitScrollY = y;
	if (pinnedOutlinePos !== null && !outlineSettleTimer && Math.abs(y - pinnedScrollY) > 24) pinnedOutlinePos = null;
	scheduleOutlineSync();
}
function onSingleWheel() {
	if (split || outline().length < 2) return;
	pinnedOutlinePos = null;
	syncOutlineFromViewport();
	scheduleOutlineSync();
	if (outlineSettleTimer) clearTimeout(outlineSettleTimer);
	outlineSettleTimer = setTimeout(() => {
		outlineSettleTimer = null;
		syncOutlineFromViewport();
	}, 220);
}
function jumpToOutline(mark) {
	const index = outline().findIndex((item) => item.pos === mark.pos);
	if (index < 0) return;
	activeOutlinePos.set(mark.pos);
	pinnedOutlinePos = mark.pos;
	pinnedScrollY = splitScrollY;
	if (outlineSettleTimer) clearTimeout(outlineSettleTimer);
	outlineSettleTimer = setTimeout(() => {
		outlineSettleTimer = null;
		pinnedScrollY = splitScrollY;
	}, 450);
	if (split) {
		const loc = splitHeadingLocations()[index];
		if (!loc) return;
		const segTop = segTops.get(loc.segId);
		if (typeof segTop === "number" && splitScrollRef) {
			let localY = 0;
			try {
				const rect = loc.session.nodeRect(loc.nodePos) ?? loc.session.coordsAtPos(loc.textPos);
				if (rect && typeof rect.y === "number") localY = rect.y;
			} catch {}
			const targetY = Math.max(0, Math.round(segTop + localY - Math.max(40, pageTall() * .14)));
			pinnedScrollY = targetY;
			splitScrollRef.scrollTo({
				y: targetY,
				animated: true
			});
		}
		const ref = segRefs.get(loc.segId);
		if (ref) {
			editor = loc.session;
			ref.focus();
			ref.setSelection(loc.textPos, loc.textPos);
		}
		return;
	}
	if (!editor || !editorRef) return;
	const loc = headingLocsOf(editor)[index];
	const targetPos = loc ? loc.textPos : mark.pos;
	editorRef.focus();
	editorRef.setSelection(targetPos, targetPos);
}
function caretToEnd() {
	if (split && segments.length) {
		const last = segments[segments.length - 1];
		const ref = segRefs.get(last.id);
		if (!ref) return;
		editor = last.session;
		ref.focus();
		ref.setSelection(headingsEnd(last.session.getJSON()), headingsEnd(last.session.getJSON()));
		return;
	}
	if (!editor || !editorRef) return;
	const end = headingsEnd(editor.getJSON());
	editorRef.focus();
	editorRef.setSelection(end, end);
}
function headingsEnd(doc) {
	const root = doc;
	if (!root || !Array.isArray(root.content) || root.content.length === 0) return 1;
	let pos = 1;
	for (const node of root.content) pos += nodeSize(node);
	return Math.max(1, pos - 1);
}
const US_OF_RU = {
	й: "q",
	ц: "w",
	у: "e",
	к: "r",
	е: "t",
	н: "y",
	г: "u",
	ш: "i",
	щ: "o",
	з: "p",
	х: "[",
	ъ: "]",
	ф: "a",
	ы: "s",
	в: "d",
	а: "f",
	п: "g",
	р: "h",
	о: "j",
	л: "k",
	д: "l",
	ж: ";",
	э: "'",
	я: "z",
	ч: "x",
	с: "c",
	м: "v",
	и: "b",
	т: "n",
	ь: "m",
	б: ",",
	ю: ".",
	ё: "`"
};
function usForm(text) {
	return Array.from(text.toLowerCase()).map((letter) => US_OF_RU[letter] ?? letter).join("");
}
let slashRange = null;
function slashMatch() {
	const live = editor;
	if (!live || live.findParentNode("codeBlock")) return null;
	const selection = live.selection;
	const at = selection?.anchor;
	const head = selection?.head ?? at;
	if (selection?.type !== "text" || typeof at !== "number" || at !== head) return null;
	const before = live.textBetween(0, at, "\n");
	const found = /(?:^|\s)\/([^\s/]*)$/.exec(before);
	if (!found) return null;
	const query = found[1] ?? "";
	return {
		from: at - (query.length + 1),
		to: at,
		query
	};
}
function placeSlash(pos) {
	const live = editor;
	const anchor = menuAnchor;
	if (!live || !anchor) return;
	const seg = slashSeg !== null ? segRefs.get(slashSeg) : null;
	const segBox = seg ? seg.node.measure() : Promise.resolve(null);
	const page = live.pageCoordsAtPos(pos);
	if (!page && !seg) return;
	Promise.all([anchor.measure(), segBox]).then(([box, piece]) => {
		if (!box) return;
		const x = piece ? piece.pagePosition.x - box.pagePosition.x : page.x - box.pagePosition.x;
		const y = piece ? piece.pagePosition.y - box.pagePosition.y + 30 : page.y - box.pagePosition.y;
		const below = y + 24;
		const above = y - SLASH_MENU_HEIGHT - 8;
		slashLeft.set(Math.max(0, x));
		slashTop.set(below + SLASH_MENU_HEIGHT <= box.bounds.size.height ? below : Math.max(0, above));
	});
}
function syncSlash() {
	if (slashOpen() && slashSession && editor !== slashSession) return;
	const match = slashMatch();
	if (!match) {
		if (slashOpen()) closeSlash();
		return;
	}
	slashRange = match;
	if (!slashOpen()) {
		slashQuery.set(usForm(match.query));
		slashIndex.set(0);
		slashSession = editor;
		slashSeg = segmentAt(match.from)?.id ?? null;
		slashOpen.set(true);
		bindSlashKeys();
		placeSlash(match.from);
	}
	const count = filtered(slashQuery()).length;
	if (slashIndex() > count - 1) slashIndex.set(0);
}
function filtered(query) {
	if (!query) return SLASH_ITEMS;
	return SLASH_ITEMS.filter((item) => usForm(item.label).includes(query) || item.keys.includes(query));
}
function onSlashKey(key) {
	if (!slashOpen()) return;
	if (key === "Escape") {
		closeSlash(true);
		return;
	}
	if (key === "Enter" || key === "Tab") {
		pick();
		return;
	}
	const count = filtered(slashQuery()).length;
	if (count === 0) return;
	if (key === "ArrowDown") slashIndex.set((slashIndex() + 1) % count);
	if (key === "ArrowUp") slashIndex.set((slashIndex() + count - 1) % count);
}
function pick() {
	const item = filtered(slashQuery())[slashIndex()];
	const range = slashRange;
	closeSlash();
	if (!item || !editor || !range) return;
	editor.run(chain([deleteRange({
		from: range.from,
		to: range.to
	}), item.make()]));
	setTimeout(focusCaret, 0);
}
function closeSlash(discard = false) {
	const range = slashRange;
	const live = editor;
	slashRange = null;
	slashSeg = null;
	slashSession = null;
	const wasOpen = slashOpen();
	if (wasOpen) slashOpen.set(false);
	unbindSlashKeysNow();
	if (wasOpen) focusCaret();
	if (discard && wasOpen && range && live) live.run(deleteRange({
		from: range.from,
		to: range.to
	}));
}
function focusCaret() {
	if (split) {
		const seg = segments.find((item) => item.session === editor);
		if (seg) segRefs.get(seg.id)?.focus();
		return;
	}
	editorRef?.focus();
}
const SLASH_TYPE_KEYS = [
	"a",
	"b",
	"c",
	"d",
	"e",
	"f",
	"g",
	"h",
	"i",
	"j",
	"k",
	"l",
	"m",
	"n",
	"o",
	"p",
	"q",
	"r",
	"s",
	"t",
	"u",
	"v",
	"w",
	"x",
	"y",
	"z",
	"0",
	"1",
	"2",
	"3",
	"4",
	"5",
	"6",
	"7",
	"8",
	"9",
	"minus"
];
let unbindSlashKeys = null;
let slashFocus = null;
let slashSession = null;
let slashHold = false;
function bindSlashKeys() {
	if (unbindSlashKeys) return;
	slashHold = true;
	editorRef?.blur();
	for (const ref of segRefs.values()) ref.blur();
	slashFocus?.focus();
	const bindings = {
		up: () => onSlashKey("ArrowUp"),
		down: () => onSlashKey("ArrowDown"),
		enter: () => onSlashKey("Enter"),
		tab: () => onSlashKey("Tab"),
		escape: () => onSlashKey("Escape"),
		backspace: () => {
			slashQuery.set(slashQuery().slice(0, -1));
			slashIndex.set(0);
		}
	};
	for (const key of SLASH_TYPE_KEYS) bindings[key] = () => {
		slashQuery.set(slashQuery() + (key === "minus" ? "-" : key));
		slashIndex.set(0);
	};
	unbindSlashKeys = keymap.bind(bindings);
}
function unbindSlashKeysNow() {
	if (unbindSlashKeys) {
		unbindSlashKeys();
		unbindSlashKeys = null;
	}
}
function currentRecentEntry() {
	const id = selectedId();
	if (!id) return null;
	return {
		kind: "note",
		id,
		title: noteLabel(draftTitle() || text$1(selected()?.title ?? ""))
	};
}
function select(note) {
	const id = note ? text$1(note.id) : null;
	if (id && id === selectedId() && editor) return;
	flushSave();
	applyPreview();
	const leaving = currentRecentEntry();
	if (leaving && leaving.id !== id) commitRecent(leaving);
	draftTitle.set(note ? text$1(note.title) : "");
	dirty.set(false);
	open(note);
	selectedId.set(id);
	if (note) stageRecent({
		kind: "note",
		id: text$1(note.id),
		title: noteLabel(note.title)
	});
}
const openNoteTitle = () => selectedId() ? draftTitle().replace(/\s+/g, " ").trim() : "";
const openNoteId = () => selectedId();
const hasOpenNote = () => selectedId() !== null;
const closeOpenNote = () => closeNote();
const removeOpenNote = () => removeNote();
function createOpenNote() {
	if (openNoteIsBlank()) return;
	createNote();
}
function openNoteIsBlank() {
	if (selectedId() === null) return false;
	if (openNoteTitle() !== "") return false;
	return isBlankDoc(currentDoc());
}
function isBlankDoc(node) {
	if (!node || typeof node !== "object") return true;
	const block = node;
	if (typeof block.text === "string" && block.text.trim() !== "") return false;
	if (Array.isArray(block.content)) return block.content.every(isBlankDoc);
	return true;
}
function leaveOpenNote() {
	flushSave();
	applyPreview();
	const current = currentRecentEntry();
	if (current) commitRecent(current);
}
function openNoteById(id) {
	const note = notes().find((item) => text$1(item.id) === id);
	if (note) select(note);
}
function selected() {
	const id = selectedId();
	if (!id) return null;
	return notes().find((note) => text$1(note.id) === id) ?? null;
}
function editTitle(value) {
	draftTitle.set(value);
	scheduleSave();
}
function scheduleSave() {
	dirty.set(true);
	if (saveTimer) clearTimeout(saveTimer);
	saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}
let pendingPreview = null;
let savedBody = "";
let savedTitle = "";
let pendingSave = null;
function flushSave() {
	if (saveTimer) {
		clearTimeout(saveTimer);
		saveTimer = null;
	}
	if (!dirty() || pendingSave) return;
	const note = selected();
	if (!note || !editor && !split) return;
	const title = noteLabel(draftTitle());
	const doc = currentDoc();
	const body = currentText();
	const serialized = JSON.stringify(doc);
	if (serialized === savedBody && title === savedTitle) {
		dirty.set(false);
		return;
	}
	pendingSave = {
		id: text$1(note.id),
		body: serialized,
		title,
		text: body
	};
	commands.save(text$1(note.id), title, doc);
}
function confirmNoteSave(id) {
	const pending = pendingSave;
	if (!pending || pending.id !== id) return;
	pendingSave = null;
	savedBody = pending.body;
	savedTitle = pending.title;
	pendingPreview = {
		id: pending.id,
		title: pending.title,
		text: pending.text
	};
	if (selected() !== null && JSON.stringify(currentDoc()) === savedBody && noteLabel(draftTitle()) === savedTitle) dirty.set(false);
	else scheduleSave();
}
function failNoteSave(id) {
	if (!pendingSave || id && pendingSave.id !== id) return;
	pendingSave = null;
	dirty.set(true);
}
function retryNoteSave() {
	flushSave();
}
function applyPreview() {
	if (!pendingPreview) return;
	const { id, title, text: body } = pendingPreview;
	pendingPreview = null;
	notes.set(notes().map((item) => text$1(item.id) === id ? {
		...item,
		title,
		text: body
	} : item));
}
function createNote() {
	flushSave();
	applyPreview();
	openingNew = true;
	commands.create("", null);
}
function closeNote() {
	leaveOpenNote();
	selectedId.set(null);
	draftTitle.set("");
	open(null);
}
function requestNoteTitleFocus() {
	const tryFocus = (tries) => {
		const session = titleSession;
		if (session) {
			try {
				session.focus();
				session.run(selectAll());
			} catch {}
			return;
		}
		if (tries > 0) setTimeout(() => tryFocus(tries - 1), 16);
	};
	tryFocus(8);
}
function deleteNote(note) {
	const id = text$1(note.id);
	if (selectedId() === id) {
		if (saveTimer) {
			clearTimeout(saveTimer);
			saveTimer = null;
		}
		dirty.set(false);
		closeNote();
	}
	notes.set(notes().filter((item) => text$1(item.id) !== id));
	forgetRecent("note", id);
	commands.remove(id);
}
function removeNote() {
	const note = selected();
	if (note) deleteNote(note);
}
function NotesPage(props) {
	if (!asked) {
		asked = true;
		loading.set(true);
		commands.reload();
	}
	const engineError = () => props.error?.() ?? null;
	const retry = () => {
		retryNoteSave();
		props.onRetry?.();
	};
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "min-h-0 flex-1 flex-col");
		bindProp(__nsh_hv0, "style", () => ({ paddingTop: props.titlebarInset }));
		insert(__nsh_hv0, [() => props.error && component(EngineBanner, {
			message: engineError,
			onRetry: retry,
			get colors() {
				return props.colors;
			},
			retryLabel: "Повторить сохранение заметки"
		}), () => selected() ? each(() => [{ id: selectedId() ?? "" }], (row) => component(NoteView, {
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			}
		}), ((row) => row.id)) : component(LibraryView, {
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			},
			get onBack() {
				return props.onBack;
			},
			get benchmarkNotes() {
				return props.benchmarkNotes;
			},
			get engineError() {
				return props.error;
			}
		})]);
		return __nsh_hv0;
	})();
}
const libraryQuery = signal("");
const librarySearchOpen = signal(false);
const librarySort = signal("updated-desc");
const libraryFilter = signal("all");
const RECENT_MS = 6048e5;
function libraryItems(source) {
	let out = source.slice();
	const filter = libraryFilter();
	if (filter === "recent") {
		const cutoff = Date.now() - RECENT_MS;
		out = out.filter((note) => Date.parse(note.updatedAt) >= cutoff);
	} else if (filter === "empty") out = out.filter((note) => listLine(note) === "Пустая заметка");
	const query = libraryQuery().trim().toLowerCase();
	if (query) out = out.filter((note) => noteLabel(note.title).toLowerCase().includes(query) || note.text.toLowerCase().includes(query));
	const sort = librarySort();
	if (sort === "updated-asc") out.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
	else if (sort === "updated-desc") out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
	else if (sort === "title-asc") out.sort((a, b) => noteLabel(a.title).localeCompare(noteLabel(b.title), "ru"));
	else out.sort((a, b) => noteLabel(b.title).localeCompare(noteLabel(a.title), "ru"));
	return out;
}
function openSortMenu(event) {
	const choose = (sort) => () => librarySort.set(sort);
	const items = [
		{
			label: "Сначала изменённые",
			checked: librarySort() === "updated-desc",
			onSelect: choose("updated-desc")
		},
		{
			label: "Сначала старые",
			checked: librarySort() === "updated-asc",
			onSelect: choose("updated-asc")
		},
		{ type: "separator" },
		{
			label: "По названию А–Я",
			checked: librarySort() === "title-asc",
			onSelect: choose("title-asc")
		},
		{
			label: "По названию Я–А",
			checked: librarySort() === "title-desc",
			onSelect: choose("title-desc")
		}
	];
	Menu.popup(items, event.pagePosition);
}
function openFilterMenu(event) {
	const choose = (filter) => () => libraryFilter.set(filter);
	const items = [
		{
			label: "Все заметки",
			checked: libraryFilter() === "all",
			onSelect: choose("all")
		},
		{
			label: "Недавние (7 дней)",
			checked: libraryFilter() === "recent",
			onSelect: choose("recent")
		},
		{
			label: "Пустые",
			checked: libraryFilter() === "empty",
			onSelect: choose("empty")
		}
	];
	Menu.popup(items, event.pagePosition);
}
function LibraryToolButton(props) {
	return (() => {
		const __nsh_hv1 = element("view");
		bindProp(__nsh_hv1, "onPress", () => props.onPress);
		prop(__nsh_hv1, "role", "button");
		bindProp(__nsh_hv1, "accessibilityLabel", () => props.label);
		prop(__nsh_hv1, "class", "items-center justify-center");
		bindProp(__nsh_hv1, "hoverStyle", () => ({ backgroundColor: hoverWash(props.dark) }));
		prop(__nsh_hv1, "style", {
			width: 28,
			height: 28,
			borderRadius: 6,
			cursor: "pointer"
		});
		insert(__nsh_hv1, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: 14,
			get color() {
				return props.active() ? props.colors.accent : props.colors.muted;
			}
		}));
		return __nsh_hv1;
	})();
}
function EmptySearch(props) {
	const colors = props.colors;
	return (() => {
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "items-center");
		prop(__nsh_hv2, "style", {
			paddingTop: 96,
			gap: 10
		});
		const __nsh_hv3 = element("text");
		prop(__nsh_hv3, "class", "text-[16px]");
		bindProp(__nsh_hv3, "style", () => ({ color: colors.foreground }));
		const __nsh_hv4 = text("Ничего не найдено");
		append(__nsh_hv3, __nsh_hv4);
		const __nsh_hv5 = element("text");
		prop(__nsh_hv5, "class", "text-[14px]");
		bindProp(__nsh_hv5, "style", () => ({ color: colors.muted }));
		const __nsh_hv6 = text("Измените запрос или сбросьте фильтры.");
		append(__nsh_hv5, __nsh_hv6);
		const __nsh_hv7 = element("view");
		prop(__nsh_hv7, "onPress", () => {
			libraryQuery.set("");
			libraryFilter.set("all");
			librarySearchOpen.set(false);
		});
		prop(__nsh_hv7, "role", "button");
		prop(__nsh_hv7, "accessibilityLabel", "Сбросить фильтры");
		prop(__nsh_hv7, "class", "mt-1 rounded-md px-3 py-1.5");
		bindProp(__nsh_hv7, "hoverStyle", () => ({ backgroundColor: hoverWash(props.dark) }));
		prop(__nsh_hv7, "style", { cursor: "pointer" });
		const __nsh_hv8 = element("text");
		prop(__nsh_hv8, "class", "text-[14px] font-medium");
		bindProp(__nsh_hv8, "style", () => ({ color: colors.accent }));
		const __nsh_hv9 = text("Сбросить");
		append(__nsh_hv8, __nsh_hv9);
		append(__nsh_hv7, __nsh_hv8);
		append(__nsh_hv2, __nsh_hv3);
		append(__nsh_hv2, __nsh_hv5);
		append(__nsh_hv2, __nsh_hv7);
		return __nsh_hv2;
	})();
}
function LibraryView(props) {
	const colors = props.colors;
	const items = () => props.benchmarkNotes ?? libraryItems(notes());
	return (() => {
		const __nsh_hv10 = element("view");
		prop(__nsh_hv10, "class", "relative min-h-0 flex-1 flex-col");
		bindProp(__nsh_hv10, "style", () => ({ paddingTop: Math.max(0, 48 - pageTopInset()) }));
		const __nsh_hv15 = element("view");
		prop(__nsh_hv15, "class", "items-center");
		prop(__nsh_hv15, "style", {
			paddingTop: 10,
			paddingBottom: 6
		});
		const __nsh_hv16 = element("text");
		bindProp(__nsh_hv16, "style", () => ({
			color: colors.foreground,
			fontSize: 20,
			fontWeight: 600
		}));
		const __nsh_hv17 = text("Заметки");
		append(__nsh_hv16, __nsh_hv17);
		append(__nsh_hv15, __nsh_hv16);
		const __nsh_hv18 = element("view");
		prop(__nsh_hv18, "class", "flex-row items-center");
		prop(__nsh_hv18, "style", {
			height: 36,
			paddingLeft: 16,
			paddingRight: 16,
			gap: 4,
			justifyContent: "flex-end"
		});
		insert(__nsh_hv18, [
			component(LibraryToolButton, {
				icon: "search",
				label: "Поиск",
				active: () => librarySearchOpen(),
				onPress: () => librarySearchOpen.set(!librarySearchOpen()),
				colors,
				get dark() {
					return props.dark;
				}
			}),
			component(LibraryToolButton, {
				icon: "sort",
				label: "Сортировка",
				active: () => librarySort() !== "updated-desc",
				onPress: openSortMenu,
				colors,
				get dark() {
					return props.dark;
				}
			}),
			component(LibraryToolButton, {
				icon: "filter",
				label: "Фильтр",
				active: () => libraryFilter() !== "all",
				onPress: openFilterMenu,
				colors,
				get dark() {
					return props.dark;
				}
			})
		]);
		const __nsh_hv22 = element("view");
		prop(__nsh_hv22, "class", "min-h-0 flex-1");
		bindProp(__nsh_hv22, "style", () => ({ pointerEvents: props.benchmarkNotes ? "none" : "auto" }));
		prop(__nsh_hv22, "onLayout", (event) => gridWidth.set(event.bounds.size.width));
		insert(__nsh_hv22, () => loading() && !props.benchmarkNotes ? skeletonLibrary(colors, props.dark) : items().length === 0 ? props.engineError?.() ? null : libraryQuery() || libraryFilter() !== "all" ? component(EmptySearch, {
			colors,
			get dark() {
				return props.dark;
			}
		}) : component(EmptyLibrary, { colors }) : compact() ? libraryList(items(), colors, props.dark, Boolean(props.benchmarkNotes)) : libraryTable(items(), colors, props.dark, Boolean(props.benchmarkNotes)));
		const __nsh_hv23 = element("view");
		prop(__nsh_hv23, "onPress", () => {
			if (!props.benchmarkNotes) createNote();
		});
		prop(__nsh_hv23, "role", "button");
		prop(__nsh_hv23, "accessibilityLabel", "Новая заметка");
		prop(__nsh_hv23, "class", "absolute flex-row items-center justify-center");
		bindProp(__nsh_hv23, "hoverStyle", () => ({ backgroundColor: filledHover(colors.accent) }));
		bindProp(__nsh_hv23, "activeStyle", () => ({ backgroundColor: filledPressed(colors.accent) }));
		bindProp(__nsh_hv23, "style", () => ({
			left: "50%",
			marginLeft: -92,
			bottom: 24,
			width: 184,
			height: 40,
			gap: 8,
			borderRadius: 20,
			backgroundColor: colors.accent,
			cursor: "pointer",
			boxShadow: cardShadow(props.dark)
		}));
		const __nsh_hv24 = element("text");
		prop(__nsh_hv24, "class", "text-[15px] font-medium");
		bindProp(__nsh_hv24, "style", () => ({ color: accentMark(colors.accent) }));
		const __nsh_hv25 = text("Новая заметка");
		append(__nsh_hv24, __nsh_hv25);
		append(__nsh_hv23, __nsh_hv24);
		insert(__nsh_hv23, component(Glyph, {
			name: "plus",
			size: 15,
			get color() {
				return accentMark(colors.accent);
			}
		}), __nsh_hv24);
		append(__nsh_hv10, __nsh_hv15);
		append(__nsh_hv10, __nsh_hv18);
		append(__nsh_hv10, __nsh_hv22);
		append(__nsh_hv10, __nsh_hv23);
		insert(__nsh_hv10, () => compact() && props.onBack ? (() => {
			const __nsh_hv11 = element("view");
			prop(__nsh_hv11, "class", "flex-row items-center");
			prop(__nsh_hv11, "style", {
				height: 44,
				paddingLeft: 12,
				gap: 10
			});
			const __nsh_hv12 = element("view");
			bindProp(__nsh_hv12, "onPress", () => props.onBack);
			prop(__nsh_hv12, "role", "button");
			prop(__nsh_hv12, "accessibilityLabel", "Назад");
			prop(__nsh_hv12, "class", "items-center justify-center");
			prop(__nsh_hv12, "style", {
				width: 24,
				height: 28,
				cursor: "pointer"
			});
			const __nsh_hv13 = element("text");
			prop(__nsh_hv13, "class", "text-[20px]");
			bindProp(__nsh_hv13, "style", () => ({ color: colors.accent }));
			const __nsh_hv14 = text("‹");
			append(__nsh_hv13, __nsh_hv14);
			append(__nsh_hv12, __nsh_hv13);
			append(__nsh_hv11, __nsh_hv12);
			return __nsh_hv11;
		})() : null, __nsh_hv15);
		insert(__nsh_hv10, () => librarySearchOpen() ? (() => {
			const __nsh_hv19 = element("view");
			prop(__nsh_hv19, "class", "flex-row items-center");
			bindProp(__nsh_hv19, "style", () => ({
				marginLeft: 16,
				marginRight: 16,
				marginBottom: 8,
				height: 34,
				gap: 8,
				paddingHorizontal: 10,
				borderRadius: 8,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.card
			}));
			const __nsh_hv20 = element("input");
			prop(__nsh_hv20, "autoFocus", true);
			bindProp(__nsh_hv20, "value", () => libraryQuery());
			prop(__nsh_hv20, "accessibilityLabel", "Поиск по заметкам");
			prop(__nsh_hv20, "placeholder", "Название или текст");
			prop(__nsh_hv20, "onChange", (event) => libraryQuery.set(event.value));
			bindProp(__nsh_hv20, "style", () => ({
				flex: 1,
				height: 24,
				backgroundColor: "transparent",
				borderWidth: 0,
				color: colors.foreground,
				placeholderColor: colors.muted
			}));
			append(__nsh_hv19, __nsh_hv20);
			insert(__nsh_hv19, component(Glyph, {
				name: "search",
				size: 14,
				get color() {
					return colors.muted;
				}
			}), __nsh_hv20);
			insert(__nsh_hv19, () => libraryQuery() ? (() => {
				const __nsh_hv21 = element("view");
				prop(__nsh_hv21, "onPress", () => libraryQuery.set(""));
				prop(__nsh_hv21, "role", "button");
				prop(__nsh_hv21, "accessibilityLabel", "Очистить поиск");
				prop(__nsh_hv21, "class", "h-6 w-6 items-center justify-center rounded-md");
				bindProp(__nsh_hv21, "hoverStyle", () => ({ backgroundColor: hoverWash(props.dark) }));
				insert(__nsh_hv21, component(Glyph, {
					name: "close",
					size: 12,
					get color() {
						return colors.muted;
					}
				}));
				return __nsh_hv21;
			})() : null);
			return __nsh_hv19;
		})() : null, __nsh_hv22);
		return __nsh_hv10;
	})();
}
const TABLE_DATE_W = 118;
const TABLE_ROW_H = 40;
const TABLE_GAP = 10;
const TABLE_PAD_X = 16;
function openNoteMenu(note, event) {
	Menu.popup([{
		label: "Переименовать",
		onSelect: () => {
			select(note);
			requestNoteTitleFocus();
		}
	}, {
		label: "Удалить",
		onSelect: () => deleteNote(note)
	}], event.pagePosition);
}
let benchmarkList = null;
function jumpBenchmarkLibrary(fraction) {
	if (!benchmarkList) return false;
	const { ref, count } = benchmarkList;
	ref.scrollToIndex({
		index: Math.floor((count - 1) * fraction),
		animated: false
	});
	return true;
}
function libraryTable(items, colors, dark, benchmark = false) {
	const wash = surfaceWash(dark, .07);
	const headerCell = (label, width) => (() => {
		const __nsh_hv26 = element("text");
		prop(__nsh_hv26, "class", width ? "shrink-0 truncate" : "min-w-0 flex-1 truncate");
		bindProp(__nsh_hv26, "style", () => ({
			width,
			color: colors.muted,
			fontSize: contentSize(),
			fontWeight: 500
		}));
		insert(__nsh_hv26, label);
		return __nsh_hv26;
	})();
	const dateCell = (value) => (() => {
		const __nsh_hv27 = element("text");
		prop(__nsh_hv27, "class", "shrink-0");
		bindProp(__nsh_hv27, "style", () => ({
			width: TABLE_DATE_W,
			color: colors.muted,
			fontSize: secondarySize()
		}));
		insert(__nsh_hv27, () => stamp(value));
		return __nsh_hv27;
	})();
	return (() => {
		const __nsh_hv28 = element("view");
		prop(__nsh_hv28, "class", "min-h-0 flex-1 flex-col");
		const __nsh_hv29 = element("view");
		prop(__nsh_hv29, "class", "flex-row items-center");
		bindProp(__nsh_hv29, "style", () => ({
			height: 32,
			gap: TABLE_GAP,
			paddingLeft: TABLE_PAD_X,
			paddingRight: LIBRARY_LIST_PAD,
			borderBottomWidth: 1,
			borderColor: colors.border
		}));
		insert(__nsh_hv29, [
			() => headerCell("Название"),
			() => headerCell("Изменена", TABLE_DATE_W),
			() => headerCell("Создана", TABLE_DATE_W)
		]);
		append(__nsh_hv28, __nsh_hv29);
		insert(__nsh_hv28, component(list, {
			ref: benchmark ? (ref) => {
				benchmarkList = ref ? {
					ref,
					count: items.length
				} : null;
			} : void 0,
			each: items,
			keyExtractor: (note) => "note:" + text$1(note.id),
			estimatedItemSize: TABLE_ROW_H,
			testID: "notes-table",
			class: "min-h-0 flex-1",
			contentStyle: { paddingBottom: LIBRARY_BOTTOM },
			get children() {
				return (note) => {
					const item = note();
					const title = noteLabel(item.title);
					return (() => {
						const __nsh_hv30 = element("view");
						prop(__nsh_hv30, "onPress", () => select(item));
						prop(__nsh_hv30, "onContextMenu", (event) => openNoteMenu(item, event));
						prop(__nsh_hv30, "role", "button");
						prop(__nsh_hv30, "accessibilityLabel", title);
						prop(__nsh_hv30, "hoverStyle", { backgroundColor: wash });
						prop(__nsh_hv30, "class", "flex-row items-center");
						bindProp(__nsh_hv30, "style", () => ({
							height: TABLE_ROW_H,
							gap: TABLE_GAP,
							paddingLeft: TABLE_PAD_X,
							paddingRight: LIBRARY_LIST_PAD,
							borderBottomWidth: 1,
							borderColor: colors.border,
							cursor: "pointer"
						}));
						const __nsh_hv31 = element("text");
						prop(__nsh_hv31, "class", "min-w-0 flex-1 truncate");
						bindProp(__nsh_hv31, "style", () => ({
							color: colors.foreground,
							fontWeight: 500,
							fontSize: contentSize()
						}));
						insert(__nsh_hv31, title);
						append(__nsh_hv30, __nsh_hv31);
						insert(__nsh_hv30, [() => dateCell(item.updatedAt), () => dateCell(item.createdAt)]);
						return __nsh_hv30;
					})();
				};
			}
		}));
		return __nsh_hv28;
	})();
}
function skeletonLibrary(colors, dark) {
	const fill = surfaceWash(dark, .06);
	const line = (width) => (() => {
		const __nsh_hv32 = element("view");
		prop(__nsh_hv32, "style", {
			width,
			height: 5,
			borderRadius: 3,
			backgroundColor: fill
		});
		return __nsh_hv32;
	})();
	const widths = [
		.5,
		.72,
		.64,
		.8,
		.58,
		.7,
		.66,
		.74
	];
	return (() => {
		const __nsh_hv33 = element("view");
		prop(__nsh_hv33, "class", "min-h-0 flex-1 flex-col");
		const __nsh_hv34 = element("view");
		prop(__nsh_hv34, "class", "justify-center");
		bindProp(__nsh_hv34, "style", () => ({
			height: 32,
			paddingLeft: TABLE_PAD_X,
			borderBottomWidth: 1,
			borderColor: colors.border
		}));
		insert(__nsh_hv34, () => line(72));
		append(__nsh_hv33, __nsh_hv34);
		insert(__nsh_hv33, () => widths.map((fraction, index) => (() => {
			const __nsh_hv35 = element("view");
			prop(__nsh_hv35, "key", index);
			prop(__nsh_hv35, "class", "justify-center");
			bindProp(__nsh_hv35, "style", () => ({
				height: TABLE_ROW_H,
				paddingLeft: TABLE_PAD_X,
				borderBottomWidth: 1,
				borderColor: colors.border
			}));
			insert(__nsh_hv35, () => line(Math.round(300 * fraction)));
			return __nsh_hv35;
		})()));
		return __nsh_hv33;
	})();
}
function libraryList(items, colors, dark, benchmark = false) {
	const wash = surfaceWash(dark, .07);
	return component(list, {
		ref: benchmark ? (ref) => {
			benchmarkList = ref ? {
				ref,
				count: items.length
			} : null;
		} : void 0,
		each: items,
		keyExtractor: (note) => "note:" + text$1(note.id),
		estimatedItemSize: 78,
		class: "min-h-0 flex-1",
		contentStyle: {
			paddingLeft: LIBRARY_LIST_PAD,
			paddingRight: LIBRARY_LIST_PAD,
			paddingTop: LIBRARY_LIST_PAD,
			paddingBottom: LIBRARY_BOTTOM
		},
		get children() {
			return (note) => {
				const item = note();
				const title = noteLabel(item.title);
				return (() => {
					const __nsh_hv36 = element("view");
					prop(__nsh_hv36, "onPress", () => select(item));
					prop(__nsh_hv36, "role", "button");
					prop(__nsh_hv36, "accessibilityLabel", title);
					prop(__nsh_hv36, "hoverStyle", { backgroundColor: wash });
					prop(__nsh_hv36, "style", {
						paddingLeft: 12,
						paddingRight: 12,
						paddingTop: 12,
						paddingBottom: 12,
						gap: 3,
						borderRadius: 14,
						cursor: "pointer"
					});
					const __nsh_hv37 = element("text");
					prop(__nsh_hv37, "class", "text-[16px] font-semibold");
					bindProp(__nsh_hv37, "style", () => ({ color: colors.foreground }));
					insert(__nsh_hv37, title);
					const __nsh_hv38 = element("text");
					prop(__nsh_hv38, "class", "text-[15px]");
					bindProp(__nsh_hv38, "style", () => ({ color: colors.muted }));
					insert(__nsh_hv38, () => listLine(item));
					const __nsh_hv39 = element("text");
					prop(__nsh_hv39, "class", "text-[13px]");
					bindProp(__nsh_hv39, "style", () => ({ color: colors.muted }));
					insert(__nsh_hv39, () => stamp(item.updatedAt));
					append(__nsh_hv36, __nsh_hv37);
					append(__nsh_hv36, __nsh_hv38);
					append(__nsh_hv36, __nsh_hv39);
					return __nsh_hv36;
				})();
			};
		}
	});
}
function listLine(note) {
	const blocks = previewOf(note.doc);
	const line = text$1((blocks.filter((block) => block.text.trim() && (block.kind === "text" || block.kind === "item" || block.kind === "quote"))[0] ?? blocks.find((block) => block.text.trim()))?.text).trim();
	if (!line) return "Пустая заметка";
	return line.length > 80 ? `${line.slice(0, 78)}…` : line;
}
function EmptyLibrary(props) {
	const colors = props.colors;
	return (() => {
		const __nsh_hv40 = element("view");
		prop(__nsh_hv40, "class", "items-center");
		prop(__nsh_hv40, "style", {
			paddingTop: 96,
			gap: 10
		});
		const __nsh_hv41 = element("text");
		prop(__nsh_hv41, "class", "text-[16px]");
		bindProp(__nsh_hv41, "style", () => ({ color: colors.foreground }));
		const __nsh_hv42 = text("Заметок пока нет");
		append(__nsh_hv41, __nsh_hv42);
		const __nsh_hv43 = element("text");
		prop(__nsh_hv43, "class", "text-[14px]");
		bindProp(__nsh_hv43, "style", () => ({ color: colors.muted }));
		const __nsh_hv44 = text("Первая заметка — как чистый лист.");
		append(__nsh_hv43, __nsh_hv44);
		const __nsh_hv45 = element("view");
		prop(__nsh_hv45, "onPress", createNote);
		prop(__nsh_hv45, "role", "button");
		prop(__nsh_hv45, "accessibilityLabel", "Создать заметку");
		prop(__nsh_hv45, "class", "flex-row items-center");
		bindProp(__nsh_hv45, "hoverStyle", () => ({ backgroundColor: surfaceWash(false, .07) }));
		bindProp(__nsh_hv45, "style", () => ({
			marginTop: 6,
			height: 30,
			paddingLeft: 12,
			paddingRight: 14,
			gap: 6,
			borderRadius: 10,
			borderWidth: 1,
			borderColor: colors.border,
			backgroundColor: colors.card,
			cursor: "pointer"
		}));
		const __nsh_hv46 = element("text");
		prop(__nsh_hv46, "class", "text-[15px]");
		bindProp(__nsh_hv46, "style", () => ({ color: colors.foreground }));
		const __nsh_hv47 = text("Создать заметку");
		append(__nsh_hv46, __nsh_hv47);
		append(__nsh_hv45, __nsh_hv46);
		insert(__nsh_hv45, component(Glyph, {
			name: "plus",
			size: 13,
			get color() {
				return colors.foreground;
			}
		}), __nsh_hv46);
		append(__nsh_hv40, __nsh_hv41);
		append(__nsh_hv40, __nsh_hv43);
		append(__nsh_hv40, __nsh_hv45);
		return __nsh_hv40;
	})();
}
function codeFields(id, rev) {
	const content = (segments.find((item) => item.id === id)?.session.getJSON())?.content ?? [];
	const block = content.find((node) => node?.type === "codeBlock") ?? content[0];
	const named = typeof block?.attrs?.language === "string" ? block.attrs.language : "";
	const text = (block?.content ?? []).map((child) => child?.text ?? "").join("");
	return {
		language: shownLanguage(named),
		text
	};
}
function setCodeLanguage(id, language) {
	const seg = segments.find((item) => item.id === id && item.kind === "code");
	if (!seg) return;
	const content = seg.session.getJSON().content ?? [];
	let pos = 0;
	for (const node of content) {
		if (node?.type === "codeBlock") break;
		pos += blockSize(node);
	}
	seg.session.run(setNodeAttribute(pos, "language", language));
	paintCode();
}
function codeLanguageMenu(id, at) {
	Menu.popup(codeLanguages.map(([value, label]) => ({
		label,
		onSelect: () => setCodeLanguage(id, value)
	})), at);
}
function attachRef(id, ref) {
	if (!ref) {
		segRefs.delete(id);
		return;
	}
	segRefs.set(id, ref);
	if (wantFocus !== id) return;
	wantFocus = null;
	const caret = wantCaret;
	wantCaret = null;
	try {
		ref.focus();
		if (typeof caret === "number") ref.setSelection(caret, caret);
		else if (!codeFields(id).text) ref.setSelection(1, 1);
	} catch {}
}
const TEXT_BLOCKS = /* @__PURE__ */ new Set([
	"paragraph",
	"heading",
	"listItem",
	"bulletList",
	"orderedList",
	"blockquote",
	"codeBlock",
	"table",
	"tableRow",
	"taskList",
	"taskItem"
]);
function plainOf(node) {
	const block = node;
	if (!block) return "";
	if (typeof block.text === "string") return block.text;
	if (!Array.isArray(block.content)) return "";
	const blocky = block.content.some((child) => TEXT_BLOCKS.has(String(child?.type ?? "")));
	return block.content.map(plainOf).filter((part) => part.length > 0).join(blocky ? "\n" : "");
}
function wrappedLines(text, width, font) {
	const per = Math.max(8, Math.floor(Math.max(40, width) / (font * .62)));
	let lines = 0;
	for (const line of (text || " ").split("\n")) lines += Math.max(1, Math.ceil(line.length / per));
	return lines;
}
function pieceWidth(room) {
	const pad = room > 0 ? room < COMPACT_LIBRARY ? 16 : Math.max((room - PAGE_MAX) / 2, PAGE_PAD / 2) : PAGE_PAD;
	return Math.max(220, (room > 0 ? room : 720) - pad * 2);
}
function updateSegHeight(id, height) {
	const rounded = Math.max(24, Math.ceil(height));
	if (segHeights.get(id) === rounded) return;
	segHeights.set(id, rounded);
	segHeightRev.update((n) => n + 1);
}
function measuredSegHeight(id, fallbackHeight) {
	segHeightRev();
	return segHeights.get(id) ?? fallbackHeight;
}
function proseBoxHeight(id, room, rev) {
	const seg = segments.find((item) => item.id === id);
	if (!seg) return 32;
	const width = pieceWidth(room);
	const content = seg.session.getJSON().content ?? [];
	let height = 0;
	for (const node of content) {
		const type = node?.type;
		const level = node?.attrs?.level ?? 1;
		if (type === "heading") {
			const line = level === 1 ? 36 : level === 2 ? 30 : level === 3 ? 26 : level === 4 ? 24 : level === 5 ? 22 : 20;
			const above = level === 1 ? 32 : level === 2 ? 26 : level === 3 ? 20 : level === 4 ? 16 : level === 5 ? 14 : 12;
			const below = level === 1 ? 8 : level === 2 ? 6 : level <= 4 ? 4 : 2;
			height += above + wrappedLines(plainOf(node), width, line > 26 ? 26 : 18) * line + below;
		} else if (type === "horizontalRule") height += 38;
		else if (type === "table") height += 40 * Math.max(1, (node.content ?? []).length) + 12;
		else if (type === "bulletList" || type === "orderedList" || type === "blockquote") height += 10 + wrappedLines(plainOf(node), width - 32, 16) * 24;
		else height += 8 + wrappedLines(plainOf(node), width, 16) * 24;
	}
	return Math.max(28, Math.ceil(height));
}
const CODE_BLEED = 20;
const CODE_EDGE = 8;
function codeBleedFor(pad) {
	return Math.max(0, Math.min(CODE_BLEED, pad - CODE_EDGE));
}
function codeBleed() {
	return codeBleedFor(pagePad());
}
function codeBoxHeight(text, room) {
	const per = Math.max(8, Math.floor(Math.max(80, pieceWidth(room)) / (codeSize() * .6)));
	return 26 + (text.length ? text : " ").split("\n").reduce((count, line) => count + Math.max(1, Math.ceil(line.length / per)), 0) * Math.round(codeSize() * 1.57);
}
function CodeCard(props) {
	const seg = segments.find((item) => item.id === props.id);
	if (!seg) return (() => {
		return element("view");
	})();
	const bleed = codeBleed();
	return (() => {
		const __nsh_hv49 = element("view");
		prop(__nsh_hv49, "testID", "note-code-card");
		bindProp(__nsh_hv49, "style", () => ({
			marginTop: 4,
			marginBottom: 8,
			marginLeft: -bleed,
			marginRight: -bleed,
			borderRadius: 10,
			borderWidth: 1,
			borderColor: props.colors.border,
			backgroundColor: surfaceWash(props.dark, .06),
			overflow: "hidden"
		}));
		const __nsh_hv50 = element("view");
		prop(__nsh_hv50, "class", "flex-row items-center justify-between");
		bindProp(__nsh_hv50, "style", () => ({
			height: 36,
			paddingLeft: Math.max(0, bleed - 8),
			paddingRight: bleed + 4,
			borderBottomWidth: 1,
			borderColor: props.colors.border
		}));
		const __nsh_hv51 = element("view");
		prop(__nsh_hv51, "onPress", (event) => codeLanguageMenu(props.id, event.pagePosition));
		prop(__nsh_hv51, "role", "button");
		bindProp(__nsh_hv51, "accessibilityLabel", () => languageLabel(codeFields(props.id, bodyRev()).language));
		bindProp(__nsh_hv51, "hoverStyle", () => ({ backgroundColor: props.wash }));
		prop(__nsh_hv51, "style", {
			height: 26,
			paddingLeft: 8,
			paddingRight: 8,
			borderRadius: 6,
			cursor: "pointer",
			justifyContent: "center"
		});
		const __nsh_hv52 = element("text");
		prop(__nsh_hv52, "class", "text-[14px] font-medium");
		bindProp(__nsh_hv52, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv52, () => languageLabel(codeFields(props.id, bodyRev()).language));
		append(__nsh_hv51, __nsh_hv52);
		const __nsh_hv53 = element("view");
		prop(__nsh_hv53, "onPress", () => copyBlock(codeFields(props.id).text, props.id));
		prop(__nsh_hv53, "role", "button");
		prop(__nsh_hv53, "accessibilityLabel", "Скопировать");
		prop(__nsh_hv53, "class", "items-center justify-center");
		bindProp(__nsh_hv53, "hoverStyle", () => ({ backgroundColor: props.wash }));
		prop(__nsh_hv53, "style", {
			width: 28,
			height: 28,
			borderRadius: 6,
			cursor: "pointer"
		});
		insert(__nsh_hv53, () => copiedId() === props.id ? component(Glyph, {
			name: "check",
			size: 14,
			get color() {
				return props.colors.foreground;
			}
		}) : component(Glyph, {
			name: "copy",
			size: 14,
			get color() {
				return props.colors.muted;
			}
		}));
		append(__nsh_hv50, __nsh_hv51);
		append(__nsh_hv50, __nsh_hv53);
		append(__nsh_hv49, __nsh_hv50);
		insert(__nsh_hv49, component(RichEditor, {
			get editor() {
				return seg.session;
			},
			ref: (ref) => attachRef(props.id, ref),
			accessibilityLabel: "Код",
			onContentSizeChange: ({ contentSize }) => updateSegHeight(props.id, Math.max(40, contentSize.height)),
			onSelectionChange: ({ selection }) => syncOutlineFromCaret(props.id, selection.from),
			get style() {
				return { height: measuredSegHeight(props.id, codeBoxHeight(codeFields(props.id, bodyRev()).text, pageRoom())) };
			},
			get styles() {
				return codeStyles(props.colors, props.dark, bleed - 1);
			}
		}));
		return __nsh_hv49;
	})();
}
function ProsePiece(props) {
	const seg = segments.find((item) => item.id === props.id);
	if (!seg) return (() => {
		return element("view");
	})();
	return component(RichEditor, {
		get editor() {
			return seg.session;
		},
		ref: (ref) => attachRef(props.id, ref),
		classes: TASK_CLASSES,
		accessibilityLabel: "Текст заметки",
		get placeholder() {
			return segmentList()[0]?.id === props.id ? NOTE_PLACEHOLDER : void 0;
		},
		onContentSizeChange: ({ contentSize }) => updateSegHeight(props.id, contentSize.height),
		onChange: () => applyProseGutter(seg.session, seg.paintRevs),
		onSelectionChange: ({ selection }) => scheduleCaretOutline(props.id, selection.from),
		onPasteFiles: (event) => {
			pastePictures(event.paste, seg.session);
		},
		onBlur: () => {
			if (!slashOpen()) return;
			if (slashHold) {
				slashHold = false;
				return;
			}
			if (seg.session !== slashSession) return;
			closeSlash();
		},
		get style() {
			return {
				marginLeft: -8,
				marginRight: -8,
				height: measuredSegHeight(props.id, proseBoxHeight(props.id, pageRoom(), bodyRev()))
			};
		},
		get styles() {
			return noteStyles(props.colors, props.dark, 0, true);
		}
	});
}
function SplitNote(props) {
	return (() => {
		const __nsh_hv55 = element("view");
		prop(__nsh_hv55, "class", "relative min-h-0 flex-1");
		prop(__nsh_hv55, "ref", (node) => {
			menuAnchor = node;
		});
		const __nsh_hv56 = element("scroll");
		prop(__nsh_hv56, "ref", (node) => {
			splitScrollRef = node;
		});
		prop(__nsh_hv56, "onScroll", (event) => onSplitScroll(event.offset.y));
		prop(__nsh_hv56, "smoothWheel", true);
		prop(__nsh_hv56, "wheelLineHeight", 40);
		prop(__nsh_hv56, "scrollbar", false);
		prop(__nsh_hv56, "class", "min-h-0 flex-1");
		bindProp(__nsh_hv56, "contentStyle", () => ({
			paddingTop: noteTopPad(),
			paddingBottom: 0,
			paddingLeft: pagePad(),
			paddingRight: pagePad()
		}));
		const __nsh_hv58 = element("view");
		prop(__nsh_hv58, "onPress", caretToEnd);
		prop(__nsh_hv58, "testID", "split-note-tail");
		prop(__nsh_hv58, "style", { height: 120 });
		append(__nsh_hv56, __nsh_hv58);
		insert(__nsh_hv56, [component(NoteTitle, { get colors() {
			return props.colors;
		} }), each(() => segmentList(), (row) => {
			const item = row();
			return (() => {
				const __nsh_hv57 = element("view");
				prop(__nsh_hv57, "onLayout", (event) => {
					segTops.set(item.id, event.bounds.origin.y);
				});
				insert(__nsh_hv57, () => item.kind === "code" ? component(CodeCard, {
					get id() {
						return item.id;
					},
					get colors() {
						return props.colors;
					},
					get dark() {
						return props.dark;
					},
					get wash() {
						return props.wash;
					}
				}) : component(ProsePiece, {
					get id() {
						return item.id;
					},
					get colors() {
						return props.colors;
					},
					get dark() {
						return props.dark;
					}
				}));
				return __nsh_hv57;
			})();
		}, ((row) => String(row.id)))], __nsh_hv58);
		append(__nsh_hv55, __nsh_hv56);
		return __nsh_hv55;
	})();
}
function slashKeyboard() {
	return (() => {
		const __nsh_hv59 = element("view");
		prop(__nsh_hv59, "ref", (node) => {
			slashFocus = node;
		});
		prop(__nsh_hv59, "focusable", true);
		prop(__nsh_hv59, "style", {
			position: "absolute",
			width: 1,
			height: 1,
			opacity: 0
		});
		return __nsh_hv59;
	})();
}
function slashMenu(colors, wash) {
	return (() => {
		const __nsh_hv60 = element("view");
		prop(__nsh_hv60, "class", "absolute rounded-lg border");
		bindProp(__nsh_hv60, "style", () => ({
			left: slashLeft(),
			top: slashTop(),
			width: 264,
			backgroundColor: colors.card,
			borderColor: colors.border,
			paddingTop: 4,
			paddingBottom: 4
		}));
		insert(__nsh_hv60, () => filtered(slashQuery()).map((item, index) => (() => {
			const __nsh_hv61 = element("view");
			prop(__nsh_hv61, "onPress", () => {
				slashIndex.set(index);
				pick();
			});
			prop(__nsh_hv61, "role", "button");
			bindProp(__nsh_hv61, "accessibilityLabel", () => item.label);
			prop(__nsh_hv61, "class", "flex-row items-center");
			prop(__nsh_hv61, "hoverStyle", { backgroundColor: wash });
			bindProp(__nsh_hv61, "style", () => ({
				height: 28,
				paddingLeft: 10,
				paddingRight: 10,
				gap: 8,
				cursor: "pointer",
				backgroundColor: index === slashIndex() ? wash : "transparent"
			}));
			const __nsh_hv62 = element("text");
			prop(__nsh_hv62, "class", "text-[15px] flex-1");
			bindProp(__nsh_hv62, "style", () => ({ color: colors.foreground }));
			insert(__nsh_hv62, () => item.label);
			const __nsh_hv63 = element("text");
			prop(__nsh_hv63, "class", "text-[13px]");
			bindProp(__nsh_hv63, "style", () => ({ color: colors.muted }));
			insert(__nsh_hv63, () => item.hint);
			append(__nsh_hv61, __nsh_hv62);
			append(__nsh_hv61, __nsh_hv63);
			return __nsh_hv61;
		})()));
		return __nsh_hv60;
	})();
}
function onPageSpacePress() {
	if (slashOpen()) {
		closeSlash();
		return;
	}
	if (split) return;
	caretToEnd();
}
function NoteView(props) {
	const colors = props.colors;
	const wash = surfaceWash(props.dark, .07);
	const id = selectedId() ?? "";
	if (id && !editor) {
		const note = notes().find((item) => text$1(item.id) === id);
		if (note) open(note);
	}
	if (paintedDark !== props.dark) {
		paintedDark = props.dark;
		queueMicrotask(paintCode);
	}
	return (() => {
		const __nsh_hv64 = element("view");
		prop(__nsh_hv64, "class", "min-h-0 flex-1 flex-col");
		const __nsh_hv65 = element("view");
		prop(__nsh_hv65, "class", "relative min-h-0 flex-1");
		prop(__nsh_hv65, "onLayout", (event) => {
			pageRoom.set(event.bounds.size.width);
			pageTall.set(event.bounds.size.height);
			menuAnchor?.measure().then((box) => {
				if (box) pageTopY = box.pagePosition.y;
			});
		});
		const __nsh_hv66 = element("view");
		prop(__nsh_hv66, "class", "min-h-0 flex-col");
		bindProp(__nsh_hv66, "style", () => ({ height: pageTall() > 0 ? pageTall() : void 0 }));
		const __nsh_hv67 = element("view");
		prop(__nsh_hv67, "class", "relative min-h-0 flex-1");
		prop(__nsh_hv67, "ref", (node) => {
			menuAnchor = node;
		});
		prop(__nsh_hv67, "onPress", onPageSpacePress);
		prop(__nsh_hv67, "onWheel", onSingleWheel);
		prop(__nsh_hv67, "testID", "note-page-space");
		insert(__nsh_hv67, [
			() => codeLayout() ? component(SplitNote, {
				colors,
				get dark() {
					return props.dark;
				},
				wash
			}) : each(() => [{ stamp: editorVersion() }], (row) => editor ? component(RichEditor, {
				editor,
				ref: (ref) => {
					editorRef = ref;
				},
				class: "min-h-0 flex-1",
				classes: TASK_CLASSES,
				onChange: () => {
					if (editor && !split) {
						singleBodyEmpty.set(editor.getText().length === 0);
						applyProseGutter(editor, singlePaintRevs);
					}
				},
				get contentLayer() {
					return (() => {
						const __nsh_hv68 = element("view");
						prop(__nsh_hv68, "class", "absolute left-0 right-0");
						bindProp(__nsh_hv68, "style", () => ({
							top: noteTopPad(),
							pointerEvents: "box-none"
						}));
						insert(__nsh_hv68, component(NoteTitle, {
							colors,
							pad: true
						}));
						return __nsh_hv68;
					})();
				},
				placeholder: NOTE_PLACEHOLDER,
				accessibilityLabel: "Текст заметки",
				onSelectionChange: ({ selection }) => scheduleCaretOutline(null, selection.from),
				onPasteFiles: (event) => {
					pastePictures(event.paste, editor);
				},
				onBlur: () => {
					if (!slashOpen()) return;
					if (slashHold) {
						slashHold = false;
						return;
					}
					if (editor !== slashSession) return;
					closeSlash();
				},
				get styles() {
					return noteStyles(colors, props.dark, pagePad() - TABLE_BLEED, false, noteTopPad() + titleHeight() + 20 + NOTE_TOP_PAD, singleBodyEmpty());
				}
			}) : clone(__nsh_ht0$1), ((row) => row.stamp)),
			() => slashOpen() && slashKeyboard(),
			() => slashOpen() && slashMenu(colors, wash)
		]);
		append(__nsh_hv66, __nsh_hv67);
		append(__nsh_hv65, __nsh_hv66);
		insert(__nsh_hv65, component(NotesOutlineRail, {
			marks: outline,
			activePos: activeOutlinePos,
			colors,
			get dark() {
				return props.dark;
			},
			maxHeight: () => pageTall(),
			onHoverOpen: syncOutlineFromViewport,
			onSelect: jumpToOutline
		}));
		append(__nsh_hv64, __nsh_hv65);
		return __nsh_hv64;
	})();
}
function NoteTitle(props) {
	const editor = titleEditor();
	if (!editor) return (() => {
		return element("view");
	})();
	return (() => {
		const __nsh_hv70 = element("view");
		prop(__nsh_hv70, "class", "shrink-0 flex-col justify-end");
		bindProp(__nsh_hv70, "onLayout", () => props.pad ? (event) => titleHeight.set(event.bounds.size.height) : void 0);
		bindProp(__nsh_hv70, "style", () => ({
			minHeight: 80,
			marginLeft: props.pad ? pagePad() : 0,
			marginRight: props.pad ? pagePad() : 0,
			marginBottom: 20
		}));
		insert(__nsh_hv70, component(RichEditor, {
			editor,
			placeholder: NOTE_TITLE_HINT,
			accessibilityLabel: "Название заметки",
			get styles() {
				return titleStyles(props.colors, draftTitle().length === 0);
			},
			class: "shrink-0"
		}));
		return __nsh_hv70;
	})();
}
let titleSession = null;
function titleEditor() {
	return titleSession;
}
function buildTitleEditor(title) {
	titleHeight.set(80);
	const previous = titleSession;
	titleSession = null;
	if (previous) try {
		previous.dispose();
	} catch {}
	const made = makeEditor({
		type: "doc",
		content: [{
			type: "paragraph",
			content: title ? [{
				type: "text",
				text: title
			}] : []
		}]
	});
	made.on("revision", () => editTitle(titleTextOf(made)));
	titleSession = made;
}
function titleTextOf(session) {
	const doc = session.getJSON();
	return (Array.isArray(doc?.content) ? doc.content : []).map((block) => (Array.isArray(block.content) ? block.content : []).map((leaf) => leaf.text ?? "").join("")).join("\n");
}
let titleStylesCache = null;
function titleStyles(colors, empty) {
	const foreground = empty ? colors.muted : colors.foreground;
	const key = `${foreground}|${colors.muted}|${colors.accent}`;
	if (titleStylesCache?.key !== key) titleStylesCache = {
		key,
		styles: {
			content: {
				color: foreground,
				backgroundColor: "transparent",
				paddingTop: 0,
				paddingBottom: 0,
				paddingLeft: 0,
				paddingRight: 0,
				minHeight: 0
			},
			placeholder: { color: colors.muted },
			caret: { backgroundColor: colors.accent },
			nodes: { paragraph: {
				fontSize: 32,
				fontWeight: 600,
				lineHeight: 40,
				marginTop: 0,
				marginBottom: 0,
				textAlign: "center"
			} }
		}
	};
	return titleStylesCache.styles;
}
function pagePad() {
	const room = pageRoom();
	if (!(room > 0)) return PAGE_PAD;
	if (compact()) return 16;
	return Math.max((room - PAGE_MAX) / 2, PAGE_PAD / 2);
}
const NOTE_TITLE_GAP = 20;
const NOTE_TOP_PAD = 4;
const NOTE_TITLE_LINE = 40;
const NOTE_TITLE_BLOCK = 80;
const titleHeight = signal(80);
const NOTE_TOP_SHARE = .2;
function pageVisibleTall() {
	if (pageTall() > 0) return pageTall();
	const bounds = windows()[0]?.state()?.contentBounds;
	const tall = Number(bounds?.size?.height ?? 0);
	return tall > 0 ? tall - 48 : 0;
}
function noteTopPadFor(tall) {
	if (!(tall > 0)) return NOTE_TOP_PAD;
	return Math.max(0, Math.round(tall * NOTE_TOP_SHARE) - NOTE_TITLE_LINE);
}
function noteTopPad() {
	return noteTopPadFor(pageVisibleTall());
}
const emptyHint = (text) => `\u200B${text}`;
const NOTE_PLACEHOLDER = emptyHint("Пишите. Слэш открывает блоки: заголовок, список, таблица…");
const NOTE_TITLE_HINT = emptyHint("Без названия");
let documentStylesCache = null;
function segmentAt(markPos) {
	let pos = 1;
	for (let index = 0; index < segments.length; index += 1) {
		const seg = segments[index];
		const start = pos;
		const doc = seg.session.getJSON();
		for (const node of doc.content ?? []) pos += nodeSize(node);
		if (markPos < pos || index === segments.length - 1) return {
			id: seg.id,
			local: markPos - (start - 1)
		};
	}
	return null;
}
function noteStyles(colors, dark, pad, piece = false, topPad = 2, empty = false) {
	const key = `${piece}|${dark}|${pad}|${topPad}|${empty}|${textSize()}|${codeSize()}|${colors.background}|${colors.foreground}|${colors.muted}|${colors.border}`;
	if (documentStylesCache?.key !== key) documentStylesCache = {
		key,
		styles: documentStyles(colors, dark, pad, piece, topPad, empty)
	};
	return documentStylesCache.styles;
}
let codeStylesCache = null;
function codeStyles(colors, dark, pad) {
	const key = `${dark}|${colors.foreground}|${colors.accent}|${colors.muted}|${pad}|${codeSize()}`;
	if (codeStylesCache?.key !== key) codeStylesCache = {
		key,
		styles: {
			content: {
				color: colors.foreground,
				backgroundColor: "transparent",
				paddingTop: 0,
				paddingBottom: 0,
				paddingLeft: 0,
				paddingRight: 0,
				minHeight: 0
			},
			placeholder: { color: colors.muted },
			caret: { backgroundColor: colors.accent },
			nodes: {
				codeBlock: {
					fontFamily: MONO,
					fontSize: codeSize(),
					fontWeight: 500,
					lineHeight: Math.round(codeSize() * 1.57),
					paddingTop: 12,
					paddingBottom: 14,
					paddingLeft: pad,
					paddingRight: pad,
					marginTop: 0,
					marginBottom: 0,
					backgroundColor: "transparent"
				},
				paragraph: {
					fontFamily: MONO,
					fontSize: codeSize(),
					fontWeight: 500,
					lineHeight: Math.round(codeSize() * 1.57),
					marginTop: 0,
					marginBottom: 0
				}
			},
			marks: {}
		}
	};
	return codeStylesCache.styles;
}
function documentStyles(colors, dark, pad, piece = false, topPad = 2, empty = false) {
	return {
		content: {
			color: empty ? colors.muted : colors.foreground,
			backgroundColor: "transparent",
			paddingTop: piece ? 0 : topPad,
			paddingBottom: piece ? 0 : 120,
			paddingLeft: piece ? 0 : pad,
			paddingRight: piece ? 0 : pad,
			minHeight: 0
		},
		placeholder: { color: colors.muted },
		caret: { backgroundColor: colors.accent },
		taskCheckbox: {
			marginRight: 8,
			marginTop: 3
		},
		nodes: {
			paragraph: {
				fontSize: textSize(),
				fontWeight: 500,
				lineHeight: Math.round(textSize() * 1.5),
				marginTop: 2,
				marginBottom: 4
			},
			"heading[level=1]": {
				fontSize: headingFontSize(1),
				lineHeight: headingLineHeight(1),
				fontWeight: "bold",
				marginTop: 32,
				marginBottom: 8
			},
			"heading[level=2]": {
				fontSize: headingFontSize(2),
				lineHeight: headingLineHeight(2),
				fontWeight: "bold",
				marginTop: 26,
				marginBottom: 6
			},
			"heading[level=3]": {
				fontSize: headingFontSize(3),
				lineHeight: headingLineHeight(3),
				fontWeight: "bold",
				marginTop: 20,
				marginBottom: 4
			},
			"heading[level=4]": {
				fontSize: headingFontSize(4),
				lineHeight: headingLineHeight(4),
				fontWeight: "bold",
				marginTop: 16,
				marginBottom: 4
			},
			"heading[level=5]": {
				fontSize: headingFontSize(5),
				lineHeight: headingLineHeight(5),
				fontWeight: "bold",
				marginTop: 14,
				marginBottom: 2
			},
			"heading[level=6]": {
				fontSize: headingFontSize(6),
				lineHeight: headingLineHeight(6),
				fontWeight: "bold",
				marginTop: 12,
				marginBottom: 2
			},
			blockquote: {
				paddingLeft: 28,
				marginTop: 6,
				marginBottom: 6,
				borderLeftWidth: 2,
				borderColor: colors.border
			},
			bulletList: {
				marginTop: 2,
				marginBottom: 4,
				paddingLeft: 24
			},
			orderedList: {
				marginTop: 2,
				marginBottom: 4,
				paddingLeft: 38
			},
			listItem: {
				fontSize: textSize(),
				fontWeight: 500,
				lineHeight: Math.round(textSize() * 1.5)
			},
			taskList: {
				marginTop: 2,
				marginBottom: 4,
				paddingLeft: piece ? 24 : 6
			},
			taskItem: {
				fontSize: textSize(),
				fontWeight: 500,
				lineHeight: Math.round(textSize() * 1.5)
			},
			codeBlock: {
				fontFamily: MONO,
				fontSize: codeSize(),
				fontWeight: 500,
				lineHeight: Math.round(codeSize() * 1.57),
				paddingTop: 12,
				paddingBottom: 12,
				paddingLeft: 14,
				paddingRight: 14,
				marginTop: piece ? 0 : 6,
				marginBottom: piece ? 0 : 6,
				borderRadius: piece ? 0 : 8,
				backgroundColor: piece ? "transparent" : surfaceWash(dark, .08)
			},
			horizontalRule: {
				marginTop: 18,
				marginBottom: 18,
				borderColor: colors.border
			},
			table: {
				marginTop: 6,
				marginBottom: 6
			},
			tableCell: {
				fontSize: 16,
				lineHeight: 22,
				padding: 8,
				borderColor: colors.border
			},
			tableHeader: {
				fontSize: 16,
				lineHeight: 22,
				padding: 8,
				fontWeight: "bold",
				backgroundColor: surfaceWash(dark, .05)
			}
		},
		marks: {
			bold: { fontWeight: "bold" },
			italic: { fontStyle: "italic" },
			strike: { textDecorationLine: "line-through" },
			underline: { textDecorationLine: "underline" },
			code: {
				fontFamily: MONO,
				fontSize: codeSize(),
				fontWeight: 500,
				color: colors.foreground,
				backgroundColor: surfaceWash(dark, .08)
			},
			link: {
				color: colors.accent,
				textDecorationLine: "underline"
			}
		}
	};
}
function previewOf(doc) {
	const body = documentOf(doc);
	Array.isArray(body.content) && body.content;
	const out = [];
	const push = (block) => {
		if (out.length < PREVIEW_BLOCKS && (block.text || block.kind === "rule")) out.push(block);
	};
	const walk = (node, depth) => {
		if (out.length >= PREVIEW_BLOCKS || !node || typeof node !== "object") return;
		const value = node;
		const nodes = Array.isArray(value.content) ? value.content : [];
		for (const child of nodes) {
			if (out.length >= PREVIEW_BLOCKS) return;
			const type = String(child?.type ?? "");
			const text = inlineText(child);
			if (type === "heading") push({
				kind: "heading",
				text,
				level: Number(child.attrs?.level ?? 1)
			});
			else if (type === "paragraph") push({
				kind: depth > 0 ? "item" : "text",
				text,
				level: 0
			});
			else if (type === "codeBlock") push({
				kind: "code",
				text,
				level: 0
			});
			else if (type === "blockquote") walk(child, depth + 1);
			else if (type === "bulletList" || type === "orderedList") walk(child, depth + 1);
			else if (type === "listItem") walk(child, depth);
			else if (type === "horizontalRule") push({
				kind: "rule",
				text: "",
				level: 0
			});
			else if (type === "table") push({
				kind: "rule",
				text: "",
				level: 0
			});
			else if (Array.isArray(child.content)) walk(child, depth);
		}
	};
	walk(body, 0);
	return out;
}
function inlineText(node) {
	const value = node;
	if (typeof value?.text === "string") return value.text;
	if (!Array.isArray(value?.content)) return "";
	return value.content.map((child) => inlineText(child)).join("");
}
function cardShadow(dark) {
	return dark ? "0 1px 2px rgba(0,0,0,0.45), 0 8px 24px rgba(0,0,0,0.35)" : "0 1px 2px rgba(15,23,42,0.06), 0 10px 26px rgba(15,23,42,0.09)";
}
const filledHover = (accent) => mixHex(accent, accentMark(accent), .12);
const filledPressed = (accent) => mixHex(accent, accentMark(accent), .22);
const MONTHS_SHORT$1 = [
	"янв",
	"фев",
	"мар",
	"апр",
	"мая",
	"июн",
	"июл",
	"авг",
	"сен",
	"окт",
	"ноя",
	"дек"
];
function stamp(value) {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.valueOf())) return "";
	return `${date.getDate()} ${MONTHS_SHORT$1[date.getMonth()]} ${date.getFullYear()}`;
}

//#endregion
//#region app-icon.ts
const appIcon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAi50lEQVR42uWbeZCl11nef+ecb7377b179hmNNBqNLBtZsjDGkilTBDBJwIzA7ElIUZWQCimSCpWqZKRK/sxGICSVolyEOIBncAiWYxsLY41NDDY2lmXNjDWLNNM908v0cvdvPUv++K7Gi2TJhJCkilvVXbe6763vnPe8512e53nhL/lL/Lm+7Zxw07dPPPGE+L+9+CeeeMIJAXBnGX+xL+ecOOuc+sQnPuE558T/L6fonBNnzpzxTp89q+DPti7vm30AIIUQBjB3/nH6+eDH37TR9JULvVB4upSi2ZBisjMUygtcqY3zfOtSgBSIwZSFUDpwGRn1ZsuRwkQXwteFKL3AQYb0fBdoJSCj8HxHlmE9JZqNmpjsjEQWgUy1TlWYf/TTk5EQIgP0nWWdPavOPf64Bdyf+wo456QQwgKc/uXnGz/1bXPvrFF+py/dA9hiGWzbEyIwznpSSDEaj/E9TzjrsOCcsyAETltnnRUWB8Y5B5RFjgWU8sFZYazFOuusMdXChMA5h3XOWYtIkokIg0AY40BYXRpblJpBmttbvUn57GYvefpX/2TyNB/6mQTgzJkz8sknn7T/2wY4e9apxx8X5pF/9en4X7/rxM/N1uTfbtfVkdl2nSwdk4zHTNdZuZPns7a6yvzCHL4fYowjScbEtRrOgXAWh8MYEFLS7w+QEqIowmiDsRZtDEZrJskET3lY63BOkEzGpHlKLQpRyiMvSsqyQEiFEIrCCnb7Kau3h1evbgx/5X0vzv57zj1enD59Wp07d878mQ1w1jn1uBDmqWc3Tt27VP/1Q4vNN9k8ZWNj3bQ7XTcYjESWZSIMAyGEQFvLoN+n1WwyGo1ZXl5hPBlTFjlBGJAmGVmWkWUFRVGAEJS6QDiBc6B1iZQS5fsEvo+1FmMsSinKUpNMRkjlURQpYRiSJDnWWSTCaV06z/edQAg/8NXO2PAnl2595vKG/fFP/trPXTl9+qw6d+7xVzWC+kZuf0oI+7tfXHvk/pXmx44uNI+mk5FOkhSpPJXnuVTKk0WRC6WkUJ4v0jQVjXpd1OsNkee58H1PDAcDsbfXE6PhUBRFKZRSIgxDUavVRbPZEmBFFMei1WwJ5SmhlBLWWpEkiej3+2I0HApPKSEEwvd9MZlMhKek0FoLY4zwlBJaa6E8T2qtpXHIsihstx7oQwudg5Px3unuib/y8afe99MbZ86ckefPn3ev6wHOOQm4D/zpxsG3HOl8NtLjhdu3b+swCr12p0vge0wmCc5ZxuMxYRiitSHPElrtDlJKVldXGY/HtNttwjCiXq8jXr7P1uGcI89ztLGMhiOCwKNeb1BqjbEWZy2j0Yg8zciynNFkiLGWOIqpxdH0eTnKq84vSVOcc/h+AEgmowFh5GuhAu8Pn1u7eXkzfPiT7/sHm+KJJwRfFxPkq94LASfno1/d340XAP3S1S94H//AL3Pluc/ihGQ0HrDX6xEEAUJInHMoL2B17Sa3bt2kVqvR6XRpt9t0ux2UUhhjKHXl1nlRkqY5T31ol7NPjbl+4yaFLrHWURQFWZphjSGu12i0mgRBgDWWfr8/jRsSpCDLMoqyJI5joijC8zwoB4xunGfzpWe9VrOpHzqxtH+5PvgPQgh35lX2Kr/u9JUQwp7/cu+vHlrsvnPY72nlB57LR+R7q2RZ9fCy0HeCnu/7WKfZ2NggiiKOHr2Lffv2YYwhyzKUUjjnEFLeiexgGQxyNjcd/UmL8dgxGQ/xPK9akKAKiFozHAyQUlFvNJiZmSFNM9Y3thDSo9Xu4JwjyzIEDiEEt1avMNq9yb6lOUqtvVYt0McPtP/aO3/qn3zXk08+aU+fPqteqw5wAN2g+Pki6bnbt7dFo9Hk5IPvZPHgvQS1NrfWVqnV62it8T2Pja0NBv0ei0tLLK+ssLV5G2s1S0uLbG1uoY1BCHEnU1TBrcQYy/33zjO/uI/haIM8zzHGYJ2rThgYjcYUZUEc1UiyBM/3CaMYrTU727eJ44hGvUGWZ9OsMKY1fxA/aqJah8nSFAHi8HLXXVvb/ofA7508ecG9qge8nO9/+3O3TrRj/1sDz2N+YV4ZUxJEMXedeIB2q8vW1m0G/QGddofVtTXytGB5ZT/dbof1m7foNOt0Wm3iOEb5HuPJCCEEOFBSVqcsJc4JZuohS90axmmEkFNvAa0tSvkURYExZhqsJEVR4Ps+UkKz2WA4GtHv96hFMWmSAJJme5aZxSMkmcZag7FOep6kU1dvf+T0L9z15JNP2jNnzshXGOCZZ56RAHPKvn15fsZLs8zs7uxQlpoyL9jYuMVoPGJ5eRljDJcuXaLdbrOybwVjDVlWMDc7y7UdzV5iwRmazRbj4ZgwDJBSUpQFvd4eW1vb4BxSeARKYY3h5s2b7O3uokuDwIEzaF3i+z5JkiCANE1JkgREVUd0OzMIAb1Bj2arWaXWvMRag+8prLE4jIjC2K4szgWxSt9R7fUr+35FKSxM9sbxsM/u3h7PP3+RJJnw5oceQnk+vhK0Ox3yvCDPM5xzeIFH2S+px3WCwCctJjTiEGeh3W4z6PfZ2NgkSRKsdSjlEYchk1IhqOKCdJIojDDGsLO7R56lIBxhEBPHNUbjEWWZ43kBnuehlCBLM5T0qiAsLKPxCE/5FGWOH8Uo6eFcicMhlXSdRkxD6jd+wyD42GOPWQCdZ0eccywuLInNzU0uXbpEGAbEcY0gCLh8+TLWao7ddZSNzQ0mowm+8nHOUWrLAwfr7OtGaOvY3NigyHPKsmRlZYXllWXmFxbodLsgFBaJsQ4hBTOzM8zOzTE7O0en00GXmqLM6fV38ZRCSb+KIUZjjcP3AtI8wVgLTjIZJxRFQRRFYCx5niMQKKEoSyvCIMST4nC1V+yrZQEHYKyZaTQqqwspaLaalEWB73kkaUqr1aLZrNPr9Tl+13GuXr0GwuF5Cq01Qvrs7e2xtrZKFIXcdfz4NAY4nLUYozHW4JzDWYGdFiNlqcnzAl0U6FJTq9Vp1JvgYHdvl1KXSCHQpcEaS6EzsizFOnenHjFlibUWpSROOEqj0cZQFhlSCYSwMwBPPPmke4UBpKh6aoeLB/0+1loxHA7Z3d2lVquTpRlJliJkFaS0Mezs7nDvvSfY3evR6/ep12Nurd8kSVKOHj1Ct1ulKakUw/GYIAyQQgAOKwxOCpwA46Y9QKmx1pLnBdZCkiZ4QUCz2STNJqRJgpSS4WiI1pp2p4uSHu12ByEEfhCQ5TkIkFJUMIFweEEgrC4JfS+eZln39TFATD1AWKNVEIZI5fF973oXk8kEgDTLwDniOKbZaCKERAiBsZojRw6xs73LpUsv0O40abfbWOsAiTGamZkum1tbdDodrHVoY3FOYaTCTL3DmsoIWmucoAqaRYl1Dqzh6OHD9Pp9drb3UEGAEIqyKAkCH+cgCMLKC8uSIs8RQlbBUig8T1Kv15BCqK9stXojv8b/OSNKY4Tv+QghqNVqNBoN+oMBe/1danFMu1UFwSDwUUqipKRRryE9iXVw88WSj3/4EtdefIm8zJBSEMURnlRkSVJVddaBExgEGkmuNfn05IqiQEl5Z0XCOlb27efybsD1YQNbXVMQAilUVWMAAkFZlnieR1EUCFX93/d8iqygKDW+khL+mXyNQuiicPa7xNraGru9HjjHwsI86XjE/pX91Gs1BoMhjWYdYwzGaDzPZ3tnjzzP8ETM00+9wFy8gB1orF3l2NFjhCqg0WyyenONRr3FeDLCuga5g9wKtDZs374NSIaDPq12B6MNUkiWVpZ4blvwqatjRFLyzuMthnsbRLPzVW9hqgrQ9z3yQpPlOUp5YB1RFJIVBVqXOGvxff+1S2G4LbBOdme6iGnVNhwOybOcwA9Is5x2u4mn5LRV9UjTlNFoxMH9h7h6/SL3n1ziDQcPs6QOs3cl4tqL19je2abf61OWhk63w/79KyAlpRXk04UtLy9TrzdwQK/XI8tT9u9b4aW0Rs+b575T9/DtD8yzuXaNZrNNmRd3qssKXnHEcR3P86jVaxhjGAz7pOkEqRT1eh2cex0DPPoYRZEzHI5otVrcd99JrANjLC+99BLj0Yjt7Z3q/svqLm1vbzM3O0etFrO0uMRG9ie09luO3bNAiwOsfsnj4sULLCzMc/jQQdI0AQRGG1InyBxY58iLCifotLu0W20O7FvhYl9yS7Q5eHCWb9lnWfv8U+zs7lKvVTVHqUukVFWfIasq0lMeg16fNE0ptaHVatNpt/B8j1fDC7/WAOefwVpNvV5jfn4erTWekuxbWWHfvn0Mh0PW19e5fv1GhdpMEsIwpF6vMRwOeejND3Lq1Ek+c/NDDOgzs9ihJo+S9w+ysXWLMIoYJ9md8jZHkAtZGSCrAJMgCDh8cD+raY01N0Nrts2hes4XP/p+bu/scPK++6rr5vt4nkIqgTGGyWRCmkxAwMzsLLVaAzdtkAIvxGiL1vb1rgAIpGg06kwmIzY2N0nSFGsttVrMgYMHOHz4MLVaxPrGBtdXVwkCH2sNYRgyGg55x2OPcuLE3XzsC79Bv9xh5WAXTx3j6uWYra11lPSq0lZKjAVtHUp6TCYTpJQsLMxyYUdxkyXmFmY5GqV84jffy62NTR577DGUqk7cAUIqijJHCPA9n3arQ73RQHkenW6X2W4Xo0tu79xmOBqiPAFnnnhtAyCF6/f7TCYputR02i2azUYFY+GoN2Nm52ZZWlwkDgP6/R6XL19me3sb5ftMkgkPP/QQtWbEZ1/4bbTsMb/cZlIe54vPR5R5wmDQxzpJ7qAESmdJ05RjRw/yhXXBhcksUbfNiXbBFz74X7lw4QJvecsj+KqK6mVZMh6PUBKiMGKm26XRaGKsoSwKrLVYq/F8n7heZ2Z2lpm5WbzAhydfxwBWV51Zd2YGIQRhGFOUJcYajDbkaY4uNdvbtyuvOHCQpaUlkjTlxRdfZH19k8uXL/Mjj/8Qd91zlD96/v2MJtvML7fpmeM8f7lBHPiEkU+BYJBr5heXOHH3XXzpluSFyQJht8uxRsqzH/wN1tbX+d53vYssTcnyvPLGeo3uzAy1WgOBQ5uSMPTxQx/P8wh8D9/3CYKAyWQMOHypCJR6PV7gHoFDRFHMZDK5k1eNMThrcUhAoHXJeDxhbm6ONM2mUXwJow0bG5vs7Ozg+R5vefhhkiThyy/+dw4efTdLy/M8e/Ew0eotWvUCJxS5tpQ64mbe5I/3ZumsdHlgLuXy7/0mV65c4bF3vANrLVmaEsc1Go0aQlSpE8D3Apx1qEDdAfiM1ggEUnp4UlUZDYe1TsIzEr7SC7yiG3QCrDGUepo/p7m2Kkyqyr3IC4q8QEkPYyzOVrW87/lEUcyRI0eJoohrV69x9113Mxp+jq2b/wNq7+Tue/fx+auO/nDEwr6Qdi3iD66usFcoFg7NcHdnwNonz/HCC5d55K3fikAy2+3SbjZwQqI8HykkvlelPxdU1y4Iw6nrmypOiKo8kkpVuGWpcUbAo8D512SGJBZDkedYa3CuKk+lklhnq67PFET1ECs01gLO4pzF2IKimNBoNvF9x8FDS2Rpxv333cv2ziZzs1t87rrk7ntWeGmjSVyDUjgWjx3EjUrunt3jlL3ER27d4NG3PsThQ/uRSiEQ5KWrjCxg2rbgqIKoMAZT5F/hKIwBpaosIQVKSjQOqYR4XWpMAJ7yAYnvBzgEaZKzeyshGxiUUyjlIVWN6y8laOsojcAKhRUWJ+sU1pCVI3LjsAi0aeCH93JlY8LGuGRfw3LPIUWGIxWadtuxsj/i5obl7DXF/MM/xnWTc31HI4RDCQg8DyUcFBrhDEoYFOCcAS/GjnOUsPhSUI4S8t4O99xzvEKglCIIApDWffXpv6oBrNZsbW5ye2e3cnVTsH1Nc/lTPQ51F2nXaygvwHo+xglKK8mFT4KgVD6FUKRGMDIw1oKJFaTGkmuH9AO6HVW1xFQtq/IceILclrjOMhfLWYzVhL4lUBbfc0QeNAJo+SWxbwmEIfIMobL4WJQ1SFvilwXSagb9AWmvx5cvfZnuXIUt+L6PUgpYcK9hgGVngSCMiOOYOIro9/fY2N5isXOE4weW6S41sJ7AIrAWSgEFggxFgaAwkGhHaiHFkVsHKEaTktFkxPyBWURNUjqL8EF6AqcEhXDsa2r8dMAot9Rjn9AH3wNfWAJpaPiOSFkkJQqLcpbAaSQGITROlCgF9VaNnTzFr/k06g0CL8AP/GlcuC1ewwAbwgkn4lpMPa+TTCYcO3acz37+T7mmL3F9vY6+aSlNSVmUSKHwfFXdU6HQxmE1eH5AEIRIWZ32YDjk7nuO8tY3388fXh4S1+8GYaskPAUvVKgoezf4dnOVL335Il/+8gvUGzHGaHBgja1wRMmUX3w54Al85eFw6LKgyEuyvGBpcYFHvue7KUtNFEVYYzHavY4HnOwJnBXWaIzWJElCp9Ph3d//A1y5eo3BYIAxlsl4zPb2Dvv3r0yZHii1xhrL7s4uUeTTajeYTCaMxylF2cOUAzb2DBvDmMW2Y2bOJxEGIcHzJdKDntfh2W3Idm8xP99mfqZLt9OlVqtxe2eHIs+Z6c5gnQUHWhscjtFwQKvdxrmqVZZCsH//foIgJEtTECEV84zk0ZPidbKAmlrXVsxLUaCt4djRYxWs5QAs29s7zMzOUhYlWpspFKUYj0b0BwOElKRpShjF3HP8EFdvGJ5+toVrzLHob+ONR2wHB5mpKRb0TS5tW+KlI1yon+LEPYZvW7J0ZucZD4fU63WOHDtCp9MmDGKyrOonrHXkWc7m1gbz8/NVJjIWYy1lkVHkGcY4PM/HaodA8OB4Q3z+NYOgNXeaFTfF6qxz5OmowvSsw/d9sixld2enAjaswWhLXqZkacZgOKbVahGFMUsLs7xwLeP5m0s02osstwbsD7/E1lAyKRdRns/i6Cpz21usGslD9x3ky1ccuxf/gO++13D3yfu5cf0G2ztbWK2J4pgoqlWtrTMk6XgKlhqsNSBkVc1O1++UQMlpkST06zRDxZKwthSVAQS+H5BmGc4aitLSzyqKS+sSIQVZlmOMZTAY0OvvkWU59VqDudk5rLEszHfY2lZcXp2nFi/zrXdbovxj/It//k8Z9AdIAZmRXLh6nd967y/CZ8+S7Wxx7NgC4v538KkXR1x47ovMzc9x8t576XQ79Ho9rl9/ieFwQBQF+L5Ht9tGeR5KeYyGI5Ty8IMAsHfK3wozECJNe+JVDOC+ygMQLwsVPClJkhSsY1w6NmwT6wSF1mhjWV+/Ra+/h/IUzWaLMIzI8oI0nbCw0CFLW6yvz9OtLXJiRTPe/jC///RTvO3bHkNKMEVJ5CnybMIPnP4h9HCTtd/9j4SjXe4/uoy79218+sU9Ll+6SKfTIQxDjhw5woED+yjLgtW1NXp7PeqNOo1GHQd86cIFEBCGAULKCi02Fckika+DB+ybEc4a4aYGsA76vT55qWmFguP1hOGoz8bm5pTWDgjDkCAIybOcPMsYT8bMzs3gzBxrL7XoxkscX3bsbj7FB37nN3nTAw/yhgdOEYQRtrREElrNOivLy3z/D/4gs2HJ+kd+Hdu7zfFDi8T3v41LtxO+9NxzeL5PWRTEUczhI0doNJsoX9Hr9bi9uYkxJY+85SGiyGc8mZAkCcYaJuNxxRF4Cu47+TrdIE5kRc54VHVR1mrG4wmDwYDVl64x7A+oxzU6nQ7dbpfRcEiWpmhryPOC5eV5hJnnxoUGNZY4uM+x3f8YH/293+GRh9/KzNwsSnpVZSZAItBFSRAGFEXOj/z4TyKzPV740K/hJz3uObKIuPtb+ORzL3Hxi89Tb1RAR17kDEcj9u3bz8ryPlqdFnt7u4yGA/Z6fYyu8Mo4qtHqtAnjGCdfBxI7BBjjyNOMsiwpihKpFP1BBTG1Wl06rS5KVrIVISUWS384IEtzlpcXaEQrbF2u03CL7FsouXn7Y/zOU+/noQcfZmFhljAMUZ6H1iVKgJJgjCH0Q+IoYnP9Bt/zru8l273FCx/5Ley4z5EDS8QnHuLzV25y5fJloiiit7tDo1Yj8P0qUIuApZX9rOyvrsfG+gbJJCEKI4IgoCgyBMhitCe+oQFMPhS4ilZKs5RJOgHhmEzG+F6ALjR5kd/hBfMspxbXKfMcbTJ0EfLF84ZYz3PoLlgdP837/9t/4Y0PvJlGo85oNECXJVleCSCmigGkUkzGY0bDITdW11BK8Xd+9u+R7m7w2bPvww2HvOG+o7TvexOf+dPnub25RZrmzMzOYo1BCceztzSJjbE6Y2l+nk6ng5CCK1df4Nq1KwgcvlLAlW/sAfsP7KcsS7Iso16LmenM0Kg1cMayvX0baw1ZNiHPM9LJ5A5O0O50yLKEW+sbbN3StBcsG8V5PviRD/Dgmx5mpttFCEmnM0MYBJRleaf1FsLhjKU/6OP5AYtL+wjDEGtKfvg976Hsb/LcR87SdBn3nzyG8CTXrl1ldnYOiagqQGt48EiTpl8ihE+a5XiBz6GDhzlw4ABRGNLrDbHGcRfHv3EzdHPtJrgFWq02g/6QJJlQFAULi4vs7u5irEZrU8nThEQ5D2cdQkga9RZf/OJnILzEhz+Xsdu/xYNvepBWuzOF0yAwIXGtRhz57I5BCu5oh1rtNs1WCzkes337NguLi3gC/ubf+inO/tY5zv27f0m702Z38xYPv+E9hFFIUVQcgFIBvigZ6gyER2/QZ3l5mTxNUUqxsrKCEB5XXlyTl9LnvvEVuAmglAjCgCCKsM4hKhCIVqtFkmV4nl/14UaTJgl5njOZjJhMJhw/foLBZJXhZItTp95ApzuD0RoEFWE5zcdGl1U5i50KISEvCvK8IAxDsiwnnaQ4B0oJfuwnf4y7jx1huHObt7/9UXZ390jTFKU8kiSlLAuSNMMYy97eLu1Wi7IokEpQlgWj8ZgsS3HWsbyw8GrN0PRvO9paY00ySRhPJlMiU2KNwfN9ijxHIgjCgDwvkK4SLRRlSaPZQgrF29/+HYyGA4rSTBdRCRWCIKgQnOmGrRUV58C0KaJifjWWIIoYjIZ0ZlpoU7FG995zD4899nbCsML5Lly8yPLSMn7go8uSwPcrhRmOMIoQ0z35AfhCkE4SnHMurJ103zgNXt3UZalzYw2+51V6Hm1Is4y8yKq0Nx5R5CWBV/XXclpsOGtwzpJOhQvWOoajEWma4CsPT3mVQadEKDislGhX3WPnLNY5jHW0Wi0QMBwMWVtdI89zFhYXKsI0L5BSsbS4xPr6TdIkwfMqYcRwMKDdaRNFIWVZ0uv32NvbI88yZrozyMAvzl9/Rr9aDHBV7XzOFOV3JohKjyOEwPM9HIY0y/GVR71RZ9gf0Gq1yLKcMPApta50P8bidKUNbtZrlGVAoQtKozFJgu8HBL5DBhW2XwCZrZ7uqYpfSCZjUgmj0ZA8y1hZXiKq1bC2arikkCTphEa9xv6Vfdxa36A7M8Nef492u12Jq4YjRsMRs/NzxFGN1bUbSCGRSg04f167CjlzX+MBP3j2tAIYJemGEJIoDJ01Bl1WFg+DsCoulEe9Xmdvb4+4FqGNQfk+AlEJJJREO3BI4lpEu90ijmIQjizP6A8HJFOeP3eCzDq0NuztbNPb61UepCQLC4tTqqsSSzk7jRc4lKg6zVqjwfLKEjduXK+e4Rxbt7dJkpRmo4knKy9eWFhwpdZ4sAFw7uzZV4qkTl44KQC2tofP9fsjJ4RzSkmyLGPQH97prvK8YmK6nTZbm5uV+1qLLjUIgdUlWfcorruC0wVMZSr1WoNut8vC/HxFtJQl2jm0rGjyWr3O/PwcS0tLxHENb0qADEejCogtSwSyKrnzjFqtRpKk7O7uceLECUajIbUoZrbbJQx8tNH0+j3ysqDRaDjfDzCOZwEuXLggXmGAixfvcwA3tyfPXLu+LpSUUhuDkJIojtHWYW2F/kZxjEXQbneYjCYkkwRj7B0hZKfcpVaOGCcZ49GYnanaTFYxFWchSXNKXKVQkKpii0tNnqeUhcZoS7vVYTgaTWFuxWAwZDQa0m536PX6DAcDGo06fuBz6tQpev0ezkG7O8vC4iKNZoN+b4/xeCRv396mNObjAPfdd98rFCKcO/e4BcSlYv5TixcvX7/n6NIhgbBSSlmmQ7bWXkDGc+w7dJTxeFLdKSnpzs4yHA4ZTYY0Gg2iKMLlI3IEQRhR6pK8zPF8bwpxS7ROsU5QGkfgSZwvcbbSGzhX0e5Ga+JajUk6YXdnD2MMcRzTbndYW7sJTjA7N0+v3yNNcuK4xr79B9i4eZ1Ln79Ec/YAJ9/4EL7n2/FoKHqD8WVPH/pj55x4ef7hFSKpRx89o26e+/n0xvbwF5+9cFX4nrDGOMx4Fde7RM0rcU4hrMNYW/UC1lKv16nVahRFwWQyxiHRxoAUBH7Agf378X1vKpsB6wTZYItOZNnfMkRMQEyRqGpAAicEUlbJrN/v0+l0SNOUzY1Nms0m3ZluVV9IhRCwu7NLs9Ul66/zpU9/kNsvPYvvBfh+YC1SCOn9myeffLx44okn1Ff3/19Dlt24cd5x5ow8kn7fF1avPP39B5dnlmZnZ82F5y/I9twiB44/SJJUQYppMYSrmhk/8KnFNRyC4XCEnqI3YRBgqdLfywZrttqsXn+B0ZU/ZP3zv08x3OXkffdXoIUQSCkJfI+iKMnzjN3dXfI8r/RJzQZQwVzj8QQH1XNdpVQbThJ2t3c5dPcbmVs+rLMs8W5t7n6hU3/g7548Oe++foLkFWzhmcceE//5F/9G6S29+dObt176iUMr3fDUt7zF+I1lmWbl1E2nBY2xWFf9KCGRCHwvQHoKPwgoi4JSl1hjpgv0pqpuxdGjx9hZv0Ey2OVt3/4ojXqzKoutIU1SkmTMcDiY6owFc3NzxFFEqTVRFJOmKePxmCgMqdVirHPosmR+cYVTb36UqNHVazeue4VmaP3mu3743Y9sPvbMM+L8V0nkXtUA58+fd6dPn1af+vD7Nlzjri/cvLX6A4szraDTbutSa2GNEVpXOCFT2vFlstJRqUmkEkRRhFIVOalLTZHnd7S/RVGJJ1utNivL+xBCMB6PyIt8CniWBEFIFEZ0u13q9QbDYaU5LsuSIAjI0hTf92k3m4zGI6RU+L6HktJZbUySJl5auuEodX/9Jx//ns+ePXtW/eypU/abmhi5ePGiO336tPqfv//bl/PasU9cev7i28tsMr8w2xb1esN4StmXJXIOhyerYkhJDycqXaAxDmMrpXgcRdTqdWr1+tQD/CrQGY2UHlFcI4pj6rUGjUaLdruNA4q8wPc94rjGeFwhUMYY4qiS1Y5HI+r1OlYIpzxlQt93u7s78uKly3K7N/m8lsG7f+Yn3v1HZ8+eVY8//uojM689NXb6tOLcOXP0nf+4Xax/+h8tz9R/+v5771o8euQAnXYTKSWep6alr0VKhXMWISoJrJRTNbCo4CilFJ5SeH6A50msqbQInh9gbXU4SoD0fNI0JQpDfL+aSUjShDzPmOl2kUKSZhnaaLIkJarXuXL1Guu31tnZG6zG9e6vSD37b3/pl/5+/lqb/+YmR8+ckS+PmSw/+J65Nr3vnZuJvmNxtvmGRq2+GIZBy/f8QAiUdRYlFdZOMVgnBLJqKSvtHwIEUgpXDThIXPUhnLM4h6PS9Uz5X+GEwE2/U6lOpRCVjrg0xpgyL/Sg1xvcGk+y51Dy6ZmVN3303H/6hcH/kbG5r/7c6dOn5deOnwl+9Ed/tqUaXjNPdZTnSeB7nii1dlIqRxBMofbiazFHTwmpzTQQBVjPCAAplePOR4s7vz3Pt1/HW4iqefEKoV1OLR198L3vHX3tuN9Z9fg3OTj5Z541fvTRR73Tp0+r/9+GoE+fPq2m6/ozjc7+eed/xZkzZ/6fzRBXw9OCv4iT/kvz+l8oD6052fG8iQAAAABJRU5ErkJggg==";

//#endregion
//#region layout-picker.tsx
const choices = [["rail", "Rail"], ["spaces", "Circles"]];
const fade = {
	transitionProperty: "opacity",
	transitionDuration: "120ms",
	transitionTimingFunction: "ease"
};
function LayoutCard(props) {
	const c = props.colors;
	const active = () => currentLayout() === props.mode;
	const ink = (amount) => mixHex(c.background, c.foreground, amount);
	const marker = () => active() ? colorAlpha(c.accent, .44) : ink(.16);
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "role", "radio");
		bindProp(__nsh_hv0, "accessibilityLabel", () => props.label);
		bindProp(__nsh_hv0, "accessibilityState", () => ({
			checked: active(),
			selected: active()
		}));
		prop(__nsh_hv0, "onPress", () => chooseLayout(props.mode));
		prop(__nsh_hv0, "class", "relative items-center rounded-lg border");
		bindProp(__nsh_hv0, "hoverStyle", () => ({ borderColor: c.muted }));
		bindProp(__nsh_hv0, "style", () => ({
			width: 128,
			flexShrink: 0,
			backgroundColor: c.background,
			borderColor: c.border,
			cursor: "pointer",
			paddingBottom: 8
		}));
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "accessibilityElementsHidden", true);
		prop(__nsh_hv1, "class", "w-full");
		prop(__nsh_hv1, "style", {
			height: 51,
			pointerEvents: "none"
		});
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "absolute overflow-hidden rounded-md border");
		bindProp(__nsh_hv2, "style", () => ({
			...fade,
			left: 9,
			right: 9,
			top: 9,
			height: 56,
			backgroundColor: ink(.035),
			borderColor: ink(.1),
			opacity: active() ? 1 : .45
		}));
		insert(__nsh_hv2, () => props.mode === "rail" ? (() => {
			const __nsh_hv3 = element("view");
			prop(__nsh_hv3, "class", "h-full flex-row");
			const __nsh_hv4 = element("view");
			prop(__nsh_hv4, "class", "h-full items-center border-r");
			bindProp(__nsh_hv4, "style", () => ({
				width: 18,
				padding: 3,
				gap: 3,
				borderColor: ink(.1)
			}));
			insert(__nsh_hv4, () => [
				0,
				1,
				2,
				3
			].map((i) => (() => {
				const __nsh_hv5 = element("view");
				bindProp(__nsh_hv5, "style", () => ({
					width: 10,
					height: 10,
					borderRadius: 3,
					backgroundColor: i === 0 ? marker() : ink(.15)
				}));
				return __nsh_hv5;
			})()));
			const __nsh_hv6 = element("view");
			prop(__nsh_hv6, "class", "h-full border-r");
			bindProp(__nsh_hv6, "style", () => ({
				width: "38%",
				padding: 4,
				gap: 3,
				borderColor: ink(.1)
			}));
			insert(__nsh_hv6, () => [
				1,
				2,
				3
			].map((i) => (() => {
				const __nsh_hv7 = element("view");
				prop(__nsh_hv7, "class", "flex-row items-center rounded-sm");
				bindProp(__nsh_hv7, "style", () => ({
					height: 8,
					gap: 3,
					paddingLeft: 2,
					backgroundColor: i === 1 ? marker() : "transparent"
				}));
				const __nsh_hv8 = element("view");
				bindProp(__nsh_hv8, "style", () => ({
					width: 4,
					height: 4,
					borderRadius: 1,
					backgroundColor: ink(.23)
				}));
				const __nsh_hv9 = element("view");
				bindProp(__nsh_hv9, "style", () => ({
					width: i % 2 ? "55%" : "70%",
					height: 2,
					backgroundColor: ink(.2)
				}));
				append(__nsh_hv7, __nsh_hv8);
				append(__nsh_hv7, __nsh_hv9);
				return __nsh_hv7;
			})()));
			append(__nsh_hv3, __nsh_hv4);
			append(__nsh_hv3, __nsh_hv6);
			return __nsh_hv3;
		})() : (() => {
			const __nsh_hv10 = element("view");
			prop(__nsh_hv10, "class", "h-full");
			const __nsh_hv11 = element("view");
			prop(__nsh_hv11, "class", "flex-row border-b");
			bindProp(__nsh_hv11, "style", () => ({
				gap: 4,
				padding: 4,
				borderColor: ink(.1)
			}));
			insert(__nsh_hv11, () => [
				0,
				1,
				2
			].map((i) => (() => {
				const __nsh_hv12 = element("view");
				bindProp(__nsh_hv12, "style", () => ({
					width: 12,
					height: 12,
					borderRadius: 6,
					backgroundColor: i === 0 ? marker() : ink(.15),
					borderWidth: i === 0 ? 1.5 : 0,
					borderColor: marker()
				}));
				return __nsh_hv12;
			})()));
			const __nsh_hv13 = element("view");
			prop(__nsh_hv13, "class", "h-full border-r");
			bindProp(__nsh_hv13, "style", () => ({
				width: "43%",
				padding: 4,
				gap: 3,
				borderColor: ink(.1)
			}));
			insert(__nsh_hv13, () => [
				1,
				2,
				3
			].map((i) => (() => {
				const __nsh_hv14 = element("view");
				prop(__nsh_hv14, "class", "flex-row items-center rounded-sm");
				bindProp(__nsh_hv14, "style", () => ({
					height: 8,
					gap: 3,
					paddingLeft: 2,
					backgroundColor: i === 1 ? marker() : "transparent"
				}));
				const __nsh_hv15 = element("view");
				bindProp(__nsh_hv15, "style", () => ({
					width: 4,
					height: 4,
					borderRadius: 1,
					backgroundColor: ink(.23)
				}));
				const __nsh_hv16 = element("view");
				bindProp(__nsh_hv16, "style", () => ({
					width: i % 2 ? "55%" : "70%",
					height: 2,
					backgroundColor: ink(.2)
				}));
				append(__nsh_hv14, __nsh_hv15);
				append(__nsh_hv14, __nsh_hv16);
				return __nsh_hv14;
			})()));
			append(__nsh_hv10, __nsh_hv11);
			append(__nsh_hv10, __nsh_hv13);
			return __nsh_hv10;
		})());
		const __nsh_hv17 = element("view");
		prop(__nsh_hv17, "class", "absolute left-0 right-0");
		bindProp(__nsh_hv17, "style", () => ({
			top: 28,
			height: 38,
			backgroundImage: `linear-gradient(180deg, ${colorAlpha(c.background, 0)} 0%, ${c.background} 65%)`
		}));
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv17);
		const __nsh_hv18 = element("text");
		bindProp(__nsh_hv18, "style", () => ({
			fontSize: 14,
			lineHeight: 16,
			fontWeight: 500,
			textAlign: "center",
			color: active() ? c.foreground : c.muted
		}));
		insert(__nsh_hv18, () => props.label);
		const __nsh_hv19 = element("view");
		prop(__nsh_hv19, "class", "absolute rounded-lg");
		bindProp(__nsh_hv19, "style", () => ({
			...fade,
			top: -1,
			left: -1,
			right: -1,
			bottom: -1,
			borderWidth: 2,
			borderColor: ink(.28),
			opacity: active() ? 1 : 0,
			pointerEvents: "none"
		}));
		const __nsh_hv20 = element("view");
		prop(__nsh_hv20, "class", "absolute items-center justify-center");
		bindProp(__nsh_hv20, "style", () => ({
			...fade,
			top: 3,
			right: 3,
			width: 20,
			height: 20,
			borderRadius: 10,
			borderWidth: 2,
			borderColor: c.background,
			backgroundColor: c.accent,
			opacity: active() ? 1 : 0,
			pointerEvents: "none"
		}));
		insert(__nsh_hv20, component(Glyph, {
			name: "check",
			size: 12,
			get color() {
				return accentMark(c.accent);
			}
		}));
		append(__nsh_hv0, __nsh_hv1);
		append(__nsh_hv0, __nsh_hv18);
		append(__nsh_hv0, __nsh_hv19);
		append(__nsh_hv0, __nsh_hv20);
		return __nsh_hv0;
	})();
}
function LayoutPicker(props) {
	const narrow = signal(false);
	return (() => {
		const __nsh_hv21 = element("view");
		prop(__nsh_hv21, "onLayout", (e) => narrow.set(e.bounds.size.width < 620));
		bindProp(__nsh_hv21, "style", () => ({
			padding: 18,
			gap: 16,
			flexDirection: narrow() ? "column" : "row"
		}));
		const __nsh_hv22 = element("view");
		prop(__nsh_hv22, "class", "min-w-0");
		bindProp(__nsh_hv22, "style", () => ({
			flexGrow: 1,
			flexBasis: narrow() ? "auto" : 0
		}));
		const __nsh_hv23 = element("text");
		bindProp(__nsh_hv23, "style", () => ({
			color: props.colors.foreground,
			fontSize: interfaceSize(),
			fontWeight: 500
		}));
		const __nsh_hv24 = text("Макет интерфейса");
		append(__nsh_hv23, __nsh_hv24);
		append(__nsh_hv22, __nsh_hv23);
		const __nsh_hv25 = element("view");
		prop(__nsh_hv25, "class", "flex-row flex-wrap");
		bindProp(__nsh_hv25, "style", () => ({
			gap: 10,
			width: narrow() ? "100%" : 280
		}));
		insert(__nsh_hv25, () => choices.map(([mode, label]) => component(LayoutCard, {
			mode,
			label,
			get colors() {
				return props.colors;
			}
		})));
		append(__nsh_hv21, __nsh_hv22);
		append(__nsh_hv21, __nsh_hv25);
		return __nsh_hv21;
	})();
}

//#endregion
//#region settings.tsx
const openSelect = signal(null);
const NativeToggle = nativeComponent("atlas.toggle", {
	props: [
		"checked",
		"disabled",
		"label",
		"accent",
		"foreground",
		"surface"
	],
	events: ["change"]
});
/** Whether the palette paints on a dark background, for the hover wash. */
function darkColors(colors) {
	const n = Number.parseInt(colors.background.replace("#", ""), 16);
	if (Number.isNaN(n)) return true;
	return ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1e3 < 128;
}
/** The scrolling page every settings screen opens with: one column, centered. */
function SettingsPage$1(props) {
	return component(PageScroll, {
		get colors() {
			return props.colors;
		},
		get children() {
			return (() => {
				const __nsh_hv0 = element("view");
				prop(__nsh_hv0, "class", "mx-auto w-full max-w-[660px]");
				insert(__nsh_hv0, () => props.children);
				return __nsh_hv0;
			})();
		}
	});
}
/** A titled group of rows: the rounded card a settings page is built from. */
function SettingsSection(props) {
	return (() => {
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "style", { marginBottom: 22 });
		const __nsh_hv3 = element("view");
		prop(__nsh_hv3, "class", "rounded-xl border overflow-hidden");
		bindProp(__nsh_hv3, "style", () => ({
			backgroundColor: props.colors.card,
			borderColor: props.colors.border
		}));
		insert(__nsh_hv3, () => props.children);
		append(__nsh_hv1, __nsh_hv3);
		insert(__nsh_hv1, [() => props.title && component(SectionTitle, {
			get colors() {
				return props.colors;
			},
			get children() {
				return props.title;
			}
		}), () => props.note ? (() => {
			const __nsh_hv2 = element("text");
			bindProp(__nsh_hv2, "style", () => ({
				marginBottom: 8,
				color: props.colors.muted,
				fontSize: interfaceSize() - 1,
				lineHeight: interfaceSize() + 4
			}));
			insert(__nsh_hv2, () => props.note);
			return __nsh_hv2;
		})() : null], __nsh_hv3);
		return __nsh_hv1;
	})();
}
/**
* One line of a group: a label, an optional description, and the control on
* the right. `first` drops the divider the row above would draw.
*/
function SettingsRow(props) {
	const colors = props.colors;
	const body = (() => {
		const __nsh_hv4 = element("view");
		prop(__nsh_hv4, "class", "flex-row items-center");
		bindProp(__nsh_hv4, "style", () => ({
			gap: 16,
			paddingHorizontal: props.flush ? 0 : 16,
			paddingTop: 13,
			paddingBottom: 13,
			borderTopWidth: props.first ? 0 : 1,
			borderColor: colors.border
		}));
		const __nsh_hv5 = element("view");
		prop(__nsh_hv5, "class", "min-w-0 flex-1");
		const __nsh_hv6 = element("text");
		bindProp(__nsh_hv6, "style", () => ({
			color: colors.foreground,
			fontSize: interfaceSize(),
			fontWeight: 500,
			lineHeight: interfaceSize() + 7
		}));
		insert(__nsh_hv6, () => props.title);
		append(__nsh_hv5, __nsh_hv6);
		insert(__nsh_hv5, () => props.description ? (() => {
			const __nsh_hv7 = element("text");
			bindProp(__nsh_hv7, "style", () => ({
				color: colors.muted,
				fontSize: interfaceSize() - 1,
				lineHeight: interfaceSize() + 4,
				marginTop: 3
			}));
			insert(__nsh_hv7, () => props.description);
			return __nsh_hv7;
		})() : null);
		append(__nsh_hv4, __nsh_hv5);
		insert(__nsh_hv4, () => props.leading, __nsh_hv5);
		insert(__nsh_hv4, () => props.children);
		return __nsh_hv4;
	})();
	if (!props.onPress) return body;
	return (() => {
		const __nsh_hv8 = element("view");
		bindProp(__nsh_hv8, "onPress", () => props.onPress);
		prop(__nsh_hv8, "role", "button");
		bindProp(__nsh_hv8, "accessibilityLabel", () => props.accessibilityLabel ?? props.title);
		bindProp(__nsh_hv8, "hoverStyle", () => ({ backgroundColor: hoverWash(darkColors(colors)) }));
		prop(__nsh_hv8, "style", {
			cursor: "pointer",
			borderRadius: 10
		});
		insert(__nsh_hv8, body);
		return __nsh_hv8;
	})();
}
/** A switch: the host's `Toggle`, so the press ticks and the look matches. */
function Toggle(props) {
	const colors = props.colors;
	return (() => {
		const __nsh_hv9 = element("view");
		prop(__nsh_hv9, "class", "shrink-0 items-center justify-center");
		prop(__nsh_hv9, "style", {
			width: 45,
			height: 29
		});
		insert(__nsh_hv9, component(NativeToggle, {
			style: {
				width: 44.8,
				height: 28.8
			},
			get checked() {
				return props.on;
			},
			get disabled() {
				return !!props.disabled;
			},
			get label() {
				return props.label;
			},
			get accent() {
				return colors.accent;
			},
			get foreground() {
				return colors.foreground;
			},
			get surface() {
				return colors.card;
			},
			onChange: () => props.onPress()
		}));
		return __nsh_hv9;
	})();
}
/** The palette strip: the same swatches on the closed row and in the open list. */
function SwatchStrip(props) {
	return (() => {
		const __nsh_hv10 = element("view");
		prop(__nsh_hv10, "class", "flex-row overflow-hidden rounded-sm");
		bindProp(__nsh_hv10, "style", () => ({
			width: 92,
			height: 10,
			borderWidth: 1,
			borderColor: props.colors.border
		}));
		insert(__nsh_hv10, () => props.swatches.map((swatch) => (() => {
			const __nsh_hv11 = element("view");
			prop(__nsh_hv11, "class", "flex-1");
			prop(__nsh_hv11, "style", { backgroundColor: swatch });
			return __nsh_hv11;
		})()));
		return __nsh_hv10;
	})();
}
function SelectRow(props) {
	const colors = props.colors;
	let anchor = null;
	const expanded = () => openSelect() === props.id;
	const wash = hoverWash(darkColors(colors));
	const current = props.options.find((option) => option.value === props.value);
	const row = (() => {
		const __nsh_hv12 = element("view");
		prop(__nsh_hv12, "role", "button");
		bindProp(__nsh_hv12, "accessibilityLabel", () => props.title);
		bindProp(__nsh_hv12, "accessibilityState", () => ({ disabled: !!props.disabled }));
		bindProp(__nsh_hv12, "style", () => ({ cursor: props.disabled ? "default" : "pointer" }));
		insert(__nsh_hv12, component(SettingsRow, {
			colors,
			get title() {
				return props.title;
			},
			get description() {
				return props.description;
			},
			get first() {
				return props.first;
			},
			get flush() {
				return props.flush;
			},
			get children() {
				return (() => {
					const __nsh_hv13 = element("view");
					prop(__nsh_hv13, "ref", (node) => {
						anchor = node;
					});
					bindProp(__nsh_hv13, "accessibilityLabel", () => props.label);
					prop(__nsh_hv13, "class", "flex-row items-center rounded-md");
					bindProp(__nsh_hv13, "hoverStyle", () => props.disabled ? void 0 : { backgroundColor: wash });
					bindProp(__nsh_hv13, "style", () => ({
						gap: 8,
						paddingHorizontal: 8,
						marginRight: props.flush ? -8 : 0,
						height: interfaceSize() + 12,
						opacity: props.disabled ? .6 : 1,
						backgroundColor: expanded() ? wash : "transparent"
					}));
					const __nsh_hv14 = element("text");
					bindProp(__nsh_hv14, "style", () => ({
						color: colors.foreground,
						fontWeight: 500,
						fontSize: interfaceSize()
					}));
					insert(__nsh_hv14, () => current?.label ?? props.value);
					const __nsh_hv15 = element("view");
					bindProp(__nsh_hv15, "style", () => ({ transform: [{ rotate: expanded() ? "-90deg" : "90deg" }] }));
					insert(__nsh_hv15, component(Glyph, {
						name: "arrowRight",
						size: 11,
						get color() {
							return colors.muted;
						}
					}));
					append(__nsh_hv13, __nsh_hv14);
					append(__nsh_hv13, __nsh_hv15);
					insert(__nsh_hv13, () => current?.swatches ? component(SwatchStrip, {
						get swatches() {
							return current.swatches;
						},
						colors
					}) : null, __nsh_hv14);
					return __nsh_hv13;
				})();
			}
		}));
		return __nsh_hv12;
	})();
	if (props.disabled) return row;
	return component(Popover, {
		trigger: row,
		get anchor() {
			return expanded() ? anchor : void 0;
		},
		get open() {
			return expanded();
		},
		onOpenChange: ({ open }) => {
			if (open || expanded()) openSelect.set(open ? props.id : null);
		},
		placement: "bottom",
		align: "end",
		offset: 4,
		margin: 8,
		popupClass: "rounded-lg border p-1",
		get popupStyle() {
			return {
				width: props.options.some((option) => option.swatches) ? 248 : 164,
				backgroundColor: colors.card,
				borderColor: colors.border,
				boxShadow: darkColors(colors) ? "0 5px 14px rgba(0,0,0,0.42)" : "0 5px 14px rgba(0,0,0,0.14)"
			};
		},
		get children() {
			return (() => {
				const __nsh_hv16 = element("view");
				prop(__nsh_hv16, "accessibilityLabel", "Варианты выбора");
				prop(__nsh_hv16, "class", "flex-col");
				insert(__nsh_hv16, () => props.options.map((option) => (() => {
					const __nsh_hv17 = element("view");
					prop(__nsh_hv17, "onPress", () => {
						openSelect.set(null);
						props.onSelect(option.value);
					});
					prop(__nsh_hv17, "role", "option");
					bindProp(__nsh_hv17, "accessibilityState", () => ({ selected: option.value === props.value }));
					prop(__nsh_hv17, "class", "flex-row items-center gap-2 rounded-md px-2");
					prop(__nsh_hv17, "hoverStyle", { backgroundColor: wash });
					bindProp(__nsh_hv17, "style", () => ({
						backgroundColor: option.value === props.value ? wash : "transparent",
						height: interfaceSize() + 15,
						cursor: "pointer"
					}));
					const __nsh_hv18 = element("text");
					prop(__nsh_hv18, "class", "flex-1");
					bindProp(__nsh_hv18, "style", () => ({
						color: colors.foreground,
						fontSize: interfaceSize()
					}));
					insert(__nsh_hv18, () => option.label);
					append(__nsh_hv17, __nsh_hv18);
					insert(__nsh_hv17, () => option.swatches ? component(SwatchStrip, {
						get swatches() {
							return option.swatches;
						},
						colors
					}) : null, __nsh_hv18);
					insert(__nsh_hv17, () => option.value === props.value ? component(Glyph, {
						name: "check",
						size: 14,
						get color() {
							return colors.foreground;
						}
					}) : null);
					return __nsh_hv17;
				})()));
				return __nsh_hv16;
			})();
		}
	});
}

//#endregion
//#region settings-hub.tsx
const atlasSection = {
	id: "updates",
	label: "Atlas",
	icon: "download",
	hint: "",
	keywords: "обновления версия пробные ночные сборки atlas"
};
const sections = [
	{
		id: "preferences",
		label: "Предпочтения",
		icon: "sliders",
		hint: "Выберите расположение вкладок и содержимое боковой панели.",
		keywords: "макет интерфейса вкладки сверху сбоку входящие"
	},
	{
		id: "appearance",
		label: "Внешний вид",
		icon: "palette",
		hint: "Настройте тему и размер текста.",
		keywords: "цветовая схема тема шрифт размер текста код интерфейс дневник заметки"
	},
	{
		id: "shortcuts",
		label: "Горячие клавиши",
		icon: "keyboard",
		hint: "Настройте сочетания для частых действий.",
		keywords: "сочетания клавиатура быстрый поиск новая задача боковая панель"
	},
	{
		id: "feedback",
		label: "Обратная связь",
		icon: "bug",
		hint: "Сообщите об ошибке или предложите идею.",
		keywords: "отчёт ошибка сбои идея"
	}
];
function SettingsHub(props) {
	let content;
	const selected = signal(sections[0]);
	const history = signal([sections[0]]);
	const historyIndex = signal(0);
	const query = signal("");
	const width = signal(960);
	const rail = () => width() < 505;
	const compact = () => width() < 800;
	const standalone = !props.onBack;
	const colors = props.colors;
	const ink = (amount) => mixHex(colors().background, colors().foreground, amount);
	const matchesItem = (item) => [
		item.label,
		item.hint,
		item.keywords
	].join(" ").toLowerCase().replaceAll("ё", "е").includes(query().trim().toLowerCase().replaceAll("ё", "е"));
	const matches = () => rail() ? sections : sections.filter(matchesItem);
	const showAtlasCard = () => rail() || matchesItem(atlasSection);
	const select = (item) => {
		content?.scrollTo({
			y: 0,
			animated: false
		});
		if (selected().id !== item.id) {
			const next = [...history().slice(0, historyIndex() + 1), item];
			history.set(next);
			historyIndex.set(next.length - 1);
		}
		selected.set(item);
		query.set("");
	};
	const canBack = () => historyIndex() > 0;
	const canForward = () => historyIndex() < history().length - 1;
	const stepHistory = (delta) => {
		const next = historyIndex() + delta;
		if (next < 0 || next >= history().length) return;
		historyIndex.set(next);
		content?.scrollTo({
			y: 0,
			animated: false
		});
		selected.set(history()[next]);
	};
	const size = () => compact() ? 13 : interfaceSize();
	const sidebarItems = () => [
		() => props.onBack && (() => {
			const __nsh_hv0 = element("view");
			prop(__nsh_hv0, "role", "button");
			prop(__nsh_hv0, "accessibilityLabel", "Назад в приложение");
			bindProp(__nsh_hv0, "onPress", () => props.onBack);
			prop(__nsh_hv0, "class", "flex-row items-center rounded-md");
			bindProp(__nsh_hv0, "hoverStyle", () => ({ backgroundColor: ink(.06) }));
			prop(__nsh_hv0, "style", {
				height: 32,
				paddingHorizontal: 8,
				gap: 7,
				cursor: "pointer"
			});
			insert(__nsh_hv0, [component(Glyph, {
				name: "arrowLeft",
				size: 14,
				get color() {
					return colors().muted;
				}
			}), () => !rail() && (() => {
				const __nsh_hv1 = element("text");
				prop(__nsh_hv1, "class", "flex-1");
				bindProp(__nsh_hv1, "style", () => ({
					fontSize: size(),
					color: colors().muted
				}));
				insert(__nsh_hv1, () => compact() ? "Назад" : "Назад в приложение");
				return __nsh_hv1;
			})()]);
			return __nsh_hv0;
		})(),
		() => !rail() && (() => {
			const __nsh_hv2 = element("view");
			prop(__nsh_hv2, "class", "flex-row items-center");
			bindProp(__nsh_hv2, "style", () => standalone ? {
				marginBottom: 14,
				gap: 7,
				paddingHorizontal: 12,
				height: 32,
				borderRadius: 999,
				backgroundColor: ink(.06)
			} : {
				marginTop: 30,
				marginBottom: 12,
				gap: 7,
				paddingHorizontal: 8
			});
			const __nsh_hv3 = element("input");
			prop(__nsh_hv3, "class", "min-w-0 flex-1 h-8");
			bindProp(__nsh_hv3, "style", () => ({
				fontSize: size(),
				color: colors().foreground,
				placeholderColor: colors().muted
			}));
			prop(__nsh_hv3, "accessibilityLabel", "Поиск по настройкам");
			prop(__nsh_hv3, "placeholder", "Поиск");
			bindProp(__nsh_hv3, "value", () => query());
			prop(__nsh_hv3, "onChange", (event) => query.set(event.value));
			prop(__nsh_hv3, "onSubmit", () => {
				const first = showAtlasCard() ? atlasSection : matches()[0];
				if (first) select(first);
			});
			append(__nsh_hv2, __nsh_hv3);
			insert(__nsh_hv2, component(Glyph, {
				name: "search",
				size: 15,
				get color() {
					return colors().muted;
				}
			}), __nsh_hv3);
			return __nsh_hv2;
		})(),
		() => showAtlasCard() && (() => {
			const __nsh_hv4 = element("view");
			prop(__nsh_hv4, "role", "button");
			prop(__nsh_hv4, "accessibilityLabel", "Atlas");
			bindProp(__nsh_hv4, "accessibilityState", () => ({ selected: selected().id === "updates" }));
			prop(__nsh_hv4, "onPress", () => select(atlasSection));
			prop(__nsh_hv4, "class", "flex-row items-center");
			bindProp(__nsh_hv4, "hoverStyle", () => ({ backgroundColor: ink(.09) }));
			bindProp(__nsh_hv4, "style", () => ({
				borderRadius: 10,
				paddingHorizontal: rail() ? 4 : 10,
				paddingVertical: rail() ? 4 : 8,
				gap: 10,
				marginBottom: 14,
				cursor: "pointer",
				backgroundColor: selected().id === "updates" ? ink(.13) : standalone ? ink(.04) : "transparent"
			}));
			const __nsh_hv5 = element("image");
			prop(__nsh_hv5, "src", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAi50lEQVR42uWbeZCl11nef+ecb7377b179hmNNBqNLBtZsjDGkilTBDBJwIzA7ElIUZWQCimSCpWqZKRK/sxGICSVolyEOIBncAiWYxsLY41NDDY2lmXNjDWLNNM908v0cvdvPUv++K7Gi2TJhJCkilvVXbe6763vnPe8512e53nhL/lL/Lm+7Zxw07dPPPGE+L+9+CeeeMIJAXBnGX+xL+ecOOuc+sQnPuE558T/L6fonBNnzpzxTp89q+DPti7vm30AIIUQBjB3/nH6+eDH37TR9JULvVB4upSi2ZBisjMUygtcqY3zfOtSgBSIwZSFUDpwGRn1ZsuRwkQXwteFKL3AQYb0fBdoJSCj8HxHlmE9JZqNmpjsjEQWgUy1TlWYf/TTk5EQIgP0nWWdPavOPf64Bdyf+wo456QQwgKc/uXnGz/1bXPvrFF+py/dA9hiGWzbEyIwznpSSDEaj/E9TzjrsOCcsyAETltnnRUWB8Y5B5RFjgWU8sFZYazFOuusMdXChMA5h3XOWYtIkokIg0AY40BYXRpblJpBmttbvUn57GYvefpX/2TyNB/6mQTgzJkz8sknn7T/2wY4e9apxx8X5pF/9en4X7/rxM/N1uTfbtfVkdl2nSwdk4zHTNdZuZPns7a6yvzCHL4fYowjScbEtRrOgXAWh8MYEFLS7w+QEqIowmiDsRZtDEZrJskET3lY63BOkEzGpHlKLQpRyiMvSsqyQEiFEIrCCnb7Kau3h1evbgx/5X0vzv57zj1enD59Wp07d878mQ1w1jn1uBDmqWc3Tt27VP/1Q4vNN9k8ZWNj3bQ7XTcYjESWZSIMAyGEQFvLoN+n1WwyGo1ZXl5hPBlTFjlBGJAmGVmWkWUFRVGAEJS6QDiBc6B1iZQS5fsEvo+1FmMsSinKUpNMRkjlURQpYRiSJDnWWSTCaV06z/edQAg/8NXO2PAnl2595vKG/fFP/trPXTl9+qw6d+7xVzWC+kZuf0oI+7tfXHvk/pXmx44uNI+mk5FOkhSpPJXnuVTKk0WRC6WkUJ4v0jQVjXpd1OsNkee58H1PDAcDsbfXE6PhUBRFKZRSIgxDUavVRbPZEmBFFMei1WwJ5SmhlBLWWpEkiej3+2I0HApPKSEEwvd9MZlMhKek0FoLY4zwlBJaa6E8T2qtpXHIsihstx7oQwudg5Px3unuib/y8afe99MbZ86ckefPn3ev6wHOOQm4D/zpxsG3HOl8NtLjhdu3b+swCr12p0vge0wmCc5ZxuMxYRiitSHPElrtDlJKVldXGY/HtNttwjCiXq8jXr7P1uGcI89ztLGMhiOCwKNeb1BqjbEWZy2j0Yg8zciynNFkiLGWOIqpxdH0eTnKq84vSVOcc/h+AEgmowFh5GuhAu8Pn1u7eXkzfPiT7/sHm+KJJwRfFxPkq94LASfno1/d340XAP3S1S94H//AL3Pluc/ihGQ0HrDX6xEEAUJInHMoL2B17Sa3bt2kVqvR6XRpt9t0ux2UUhhjKHXl1nlRkqY5T31ol7NPjbl+4yaFLrHWURQFWZphjSGu12i0mgRBgDWWfr8/jRsSpCDLMoqyJI5joijC8zwoB4xunGfzpWe9VrOpHzqxtH+5PvgPQgh35lX2Kr/u9JUQwp7/cu+vHlrsvnPY72nlB57LR+R7q2RZ9fCy0HeCnu/7WKfZ2NggiiKOHr2Lffv2YYwhyzKUUjjnEFLeiexgGQxyNjcd/UmL8dgxGQ/xPK9akKAKiFozHAyQUlFvNJiZmSFNM9Y3thDSo9Xu4JwjyzIEDiEEt1avMNq9yb6lOUqtvVYt0McPtP/aO3/qn3zXk08+aU+fPqteqw5wAN2g+Pki6bnbt7dFo9Hk5IPvZPHgvQS1NrfWVqnV62it8T2Pja0NBv0ei0tLLK+ssLV5G2s1S0uLbG1uoY1BCHEnU1TBrcQYy/33zjO/uI/haIM8zzHGYJ2rThgYjcYUZUEc1UiyBM/3CaMYrTU727eJ44hGvUGWZ9OsMKY1fxA/aqJah8nSFAHi8HLXXVvb/ofA7508ecG9qge8nO9/+3O3TrRj/1sDz2N+YV4ZUxJEMXedeIB2q8vW1m0G/QGddofVtTXytGB5ZT/dbof1m7foNOt0Wm3iOEb5HuPJCCEEOFBSVqcsJc4JZuohS90axmmEkFNvAa0tSvkURYExZhqsJEVR4Ps+UkKz2WA4GtHv96hFMWmSAJJme5aZxSMkmcZag7FOep6kU1dvf+T0L9z15JNP2jNnzshXGOCZZ56RAHPKvn15fsZLs8zs7uxQlpoyL9jYuMVoPGJ5eRljDJcuXaLdbrOybwVjDVlWMDc7y7UdzV5iwRmazRbj4ZgwDJBSUpQFvd4eW1vb4BxSeARKYY3h5s2b7O3uokuDwIEzaF3i+z5JkiCANE1JkgREVUd0OzMIAb1Bj2arWaXWvMRag+8prLE4jIjC2K4szgWxSt9R7fUr+35FKSxM9sbxsM/u3h7PP3+RJJnw5oceQnk+vhK0Ox3yvCDPM5xzeIFH2S+px3WCwCctJjTiEGeh3W4z6PfZ2NgkSRKsdSjlEYchk1IhqOKCdJIojDDGsLO7R56lIBxhEBPHNUbjEWWZ43kBnuehlCBLM5T0qiAsLKPxCE/5FGWOH8Uo6eFcicMhlXSdRkxD6jd+wyD42GOPWQCdZ0eccywuLInNzU0uXbpEGAbEcY0gCLh8+TLWao7ddZSNzQ0mowm+8nHOUWrLAwfr7OtGaOvY3NigyHPKsmRlZYXllWXmFxbodLsgFBaJsQ4hBTOzM8zOzTE7O0en00GXmqLM6fV38ZRCSb+KIUZjjcP3AtI8wVgLTjIZJxRFQRRFYCx5niMQKKEoSyvCIMST4nC1V+yrZQEHYKyZaTQqqwspaLaalEWB73kkaUqr1aLZrNPr9Tl+13GuXr0GwuF5Cq01Qvrs7e2xtrZKFIXcdfz4NAY4nLUYozHW4JzDWYGdFiNlqcnzAl0U6FJTq9Vp1JvgYHdvl1KXSCHQpcEaS6EzsizFOnenHjFlibUWpSROOEqj0cZQFhlSCYSwMwBPPPmke4UBpKh6aoeLB/0+1loxHA7Z3d2lVquTpRlJliJkFaS0Mezs7nDvvSfY3evR6/ep12Nurd8kSVKOHj1Ct1ulKakUw/GYIAyQQgAOKwxOCpwA46Y9QKmx1pLnBdZCkiZ4QUCz2STNJqRJgpSS4WiI1pp2p4uSHu12ByEEfhCQ5TkIkFJUMIFweEEgrC4JfS+eZln39TFATD1AWKNVEIZI5fF973oXk8kEgDTLwDniOKbZaCKERAiBsZojRw6xs73LpUsv0O40abfbWOsAiTGamZkum1tbdDodrHVoY3FOYaTCTL3DmsoIWmucoAqaRYl1Dqzh6OHD9Pp9drb3UEGAEIqyKAkCH+cgCMLKC8uSIs8RQlbBUig8T1Kv15BCqK9stXojv8b/OSNKY4Tv+QghqNVqNBoN+oMBe/1danFMu1UFwSDwUUqipKRRryE9iXVw88WSj3/4EtdefIm8zJBSEMURnlRkSVJVddaBExgEGkmuNfn05IqiQEl5Z0XCOlb27efybsD1YQNbXVMQAilUVWMAAkFZlnieR1EUCFX93/d8iqygKDW+khL+mXyNQuiicPa7xNraGru9HjjHwsI86XjE/pX91Gs1BoMhjWYdYwzGaDzPZ3tnjzzP8ETM00+9wFy8gB1orF3l2NFjhCqg0WyyenONRr3FeDLCuga5g9wKtDZs374NSIaDPq12B6MNUkiWVpZ4blvwqatjRFLyzuMthnsbRLPzVW9hqgrQ9z3yQpPlOUp5YB1RFJIVBVqXOGvxff+1S2G4LbBOdme6iGnVNhwOybOcwA9Is5x2u4mn5LRV9UjTlNFoxMH9h7h6/SL3n1ziDQcPs6QOs3cl4tqL19je2abf61OWhk63w/79KyAlpRXk04UtLy9TrzdwQK/XI8tT9u9b4aW0Rs+b575T9/DtD8yzuXaNZrNNmRd3qssKXnHEcR3P86jVaxhjGAz7pOkEqRT1eh2cex0DPPoYRZEzHI5otVrcd99JrANjLC+99BLj0Yjt7Z3q/svqLm1vbzM3O0etFrO0uMRG9ie09luO3bNAiwOsfsnj4sULLCzMc/jQQdI0AQRGG1InyBxY58iLCifotLu0W20O7FvhYl9yS7Q5eHCWb9lnWfv8U+zs7lKvVTVHqUukVFWfIasq0lMeg16fNE0ptaHVatNpt/B8j1fDC7/WAOefwVpNvV5jfn4erTWekuxbWWHfvn0Mh0PW19e5fv1GhdpMEsIwpF6vMRwOeejND3Lq1Ek+c/NDDOgzs9ihJo+S9w+ysXWLMIoYJ9md8jZHkAtZGSCrAJMgCDh8cD+raY01N0Nrts2hes4XP/p+bu/scPK++6rr5vt4nkIqgTGGyWRCmkxAwMzsLLVaAzdtkAIvxGiL1vb1rgAIpGg06kwmIzY2N0nSFGsttVrMgYMHOHz4MLVaxPrGBtdXVwkCH2sNYRgyGg55x2OPcuLE3XzsC79Bv9xh5WAXTx3j6uWYra11lPSq0lZKjAVtHUp6TCYTpJQsLMxyYUdxkyXmFmY5GqV84jffy62NTR577DGUqk7cAUIqijJHCPA9n3arQ73RQHkenW6X2W4Xo0tu79xmOBqiPAFnnnhtAyCF6/f7TCYputR02i2azUYFY+GoN2Nm52ZZWlwkDgP6/R6XL19me3sb5ftMkgkPP/QQtWbEZ1/4bbTsMb/cZlIe54vPR5R5wmDQxzpJ7qAESmdJ05RjRw/yhXXBhcksUbfNiXbBFz74X7lw4QJvecsj+KqK6mVZMh6PUBKiMGKm26XRaGKsoSwKrLVYq/F8n7heZ2Z2lpm5WbzAhydfxwBWV51Zd2YGIQRhGFOUJcYajDbkaY4uNdvbtyuvOHCQpaUlkjTlxRdfZH19k8uXL/Mjj/8Qd91zlD96/v2MJtvML7fpmeM8f7lBHPiEkU+BYJBr5heXOHH3XXzpluSFyQJht8uxRsqzH/wN1tbX+d53vYssTcnyvPLGeo3uzAy1WgOBQ5uSMPTxQx/P8wh8D9/3CYKAyWQMOHypCJR6PV7gHoFDRFHMZDK5k1eNMThrcUhAoHXJeDxhbm6ONM2mUXwJow0bG5vs7Ozg+R5vefhhkiThyy/+dw4efTdLy/M8e/Ew0eotWvUCJxS5tpQ64mbe5I/3ZumsdHlgLuXy7/0mV65c4bF3vANrLVmaEsc1Go0aQlSpE8D3Apx1qEDdAfiM1ggEUnp4UlUZDYe1TsIzEr7SC7yiG3QCrDGUepo/p7m2Kkyqyr3IC4q8QEkPYyzOVrW87/lEUcyRI0eJoohrV69x9113Mxp+jq2b/wNq7+Tue/fx+auO/nDEwr6Qdi3iD66usFcoFg7NcHdnwNonz/HCC5d55K3fikAy2+3SbjZwQqI8HykkvlelPxdU1y4Iw6nrmypOiKo8kkpVuGWpcUbAo8D512SGJBZDkedYa3CuKk+lklhnq67PFET1ECs01gLO4pzF2IKimNBoNvF9x8FDS2Rpxv333cv2ziZzs1t87rrk7ntWeGmjSVyDUjgWjx3EjUrunt3jlL3ER27d4NG3PsThQ/uRSiEQ5KWrjCxg2rbgqIKoMAZT5F/hKIwBpaosIQVKSjQOqYR4XWpMAJ7yAYnvBzgEaZKzeyshGxiUUyjlIVWN6y8laOsojcAKhRUWJ+sU1pCVI3LjsAi0aeCH93JlY8LGuGRfw3LPIUWGIxWadtuxsj/i5obl7DXF/MM/xnWTc31HI4RDCQg8DyUcFBrhDEoYFOCcAS/GjnOUsPhSUI4S8t4O99xzvEKglCIIApDWffXpv6oBrNZsbW5ye2e3cnVTsH1Nc/lTPQ51F2nXaygvwHo+xglKK8mFT4KgVD6FUKRGMDIw1oKJFaTGkmuH9AO6HVW1xFQtq/IceILclrjOMhfLWYzVhL4lUBbfc0QeNAJo+SWxbwmEIfIMobL4WJQ1SFvilwXSagb9AWmvx5cvfZnuXIUt+L6PUgpYcK9hgGVngSCMiOOYOIro9/fY2N5isXOE4weW6S41sJ7AIrAWSgEFggxFgaAwkGhHaiHFkVsHKEaTktFkxPyBWURNUjqL8EF6AqcEhXDsa2r8dMAot9Rjn9AH3wNfWAJpaPiOSFkkJQqLcpbAaSQGITROlCgF9VaNnTzFr/k06g0CL8AP/GlcuC1ewwAbwgkn4lpMPa+TTCYcO3acz37+T7mmL3F9vY6+aSlNSVmUSKHwfFXdU6HQxmE1eH5AEIRIWZ32YDjk7nuO8tY3388fXh4S1+8GYaskPAUvVKgoezf4dnOVL335Il/+8gvUGzHGaHBgja1wRMmUX3w54Al85eFw6LKgyEuyvGBpcYFHvue7KUtNFEVYYzHavY4HnOwJnBXWaIzWJElCp9Ph3d//A1y5eo3BYIAxlsl4zPb2Dvv3r0yZHii1xhrL7s4uUeTTajeYTCaMxylF2cOUAzb2DBvDmMW2Y2bOJxEGIcHzJdKDntfh2W3Idm8xP99mfqZLt9OlVqtxe2eHIs+Z6c5gnQUHWhscjtFwQKvdxrmqVZZCsH//foIgJEtTECEV84zk0ZPidbKAmlrXVsxLUaCt4djRYxWs5QAs29s7zMzOUhYlWpspFKUYj0b0BwOElKRpShjF3HP8EFdvGJ5+toVrzLHob+ONR2wHB5mpKRb0TS5tW+KlI1yon+LEPYZvW7J0ZucZD4fU63WOHDtCp9MmDGKyrOonrHXkWc7m1gbz8/NVJjIWYy1lkVHkGcY4PM/HaodA8OB4Q3z+NYOgNXeaFTfF6qxz5OmowvSsw/d9sixld2enAjaswWhLXqZkacZgOKbVahGFMUsLs7xwLeP5m0s02osstwbsD7/E1lAyKRdRns/i6Cpz21usGslD9x3ky1ccuxf/gO++13D3yfu5cf0G2ztbWK2J4pgoqlWtrTMk6XgKlhqsNSBkVc1O1++UQMlpkST06zRDxZKwthSVAQS+H5BmGc4aitLSzyqKS+sSIQVZlmOMZTAY0OvvkWU59VqDudk5rLEszHfY2lZcXp2nFi/zrXdbovxj/It//k8Z9AdIAZmRXLh6nd967y/CZ8+S7Wxx7NgC4v538KkXR1x47ovMzc9x8t576XQ79Ho9rl9/ieFwQBQF+L5Ht9tGeR5KeYyGI5Ty8IMAsHfK3wozECJNe+JVDOC+ygMQLwsVPClJkhSsY1w6NmwT6wSF1mhjWV+/Ra+/h/IUzWaLMIzI8oI0nbCw0CFLW6yvz9OtLXJiRTPe/jC///RTvO3bHkNKMEVJ5CnybMIPnP4h9HCTtd/9j4SjXe4/uoy79218+sU9Ll+6SKfTIQxDjhw5woED+yjLgtW1NXp7PeqNOo1GHQd86cIFEBCGAULKCi02Fckika+DB+ybEc4a4aYGsA76vT55qWmFguP1hOGoz8bm5pTWDgjDkCAIybOcPMsYT8bMzs3gzBxrL7XoxkscX3bsbj7FB37nN3nTAw/yhgdOEYQRtrREElrNOivLy3z/D/4gs2HJ+kd+Hdu7zfFDi8T3v41LtxO+9NxzeL5PWRTEUczhI0doNJsoX9Hr9bi9uYkxJY+85SGiyGc8mZAkCcYaJuNxxRF4Cu47+TrdIE5kRc54VHVR1mrG4wmDwYDVl64x7A+oxzU6nQ7dbpfRcEiWpmhryPOC5eV5hJnnxoUGNZY4uM+x3f8YH/293+GRh9/KzNwsSnpVZSZAItBFSRAGFEXOj/z4TyKzPV740K/hJz3uObKIuPtb+ORzL3Hxi89Tb1RAR17kDEcj9u3bz8ryPlqdFnt7u4yGA/Z6fYyu8Mo4qtHqtAnjGCdfBxI7BBjjyNOMsiwpihKpFP1BBTG1Wl06rS5KVrIVISUWS384IEtzlpcXaEQrbF2u03CL7FsouXn7Y/zOU+/noQcfZmFhljAMUZ6H1iVKgJJgjCH0Q+IoYnP9Bt/zru8l273FCx/5Ley4z5EDS8QnHuLzV25y5fJloiiit7tDo1Yj8P0qUIuApZX9rOyvrsfG+gbJJCEKI4IgoCgyBMhitCe+oQFMPhS4ilZKs5RJOgHhmEzG+F6ALjR5kd/hBfMspxbXKfMcbTJ0EfLF84ZYz3PoLlgdP837/9t/4Y0PvJlGo85oNECXJVleCSCmigGkUkzGY0bDITdW11BK8Xd+9u+R7m7w2bPvww2HvOG+o7TvexOf+dPnub25RZrmzMzOYo1BCceztzSJjbE6Y2l+nk6ng5CCK1df4Nq1KwgcvlLAlW/sAfsP7KcsS7Iso16LmenM0Kg1cMayvX0baw1ZNiHPM9LJ5A5O0O50yLKEW+sbbN3StBcsG8V5PviRD/Dgmx5mpttFCEmnM0MYBJRleaf1FsLhjKU/6OP5AYtL+wjDEGtKfvg976Hsb/LcR87SdBn3nzyG8CTXrl1ldnYOiagqQGt48EiTpl8ihE+a5XiBz6GDhzlw4ABRGNLrDbHGcRfHv3EzdHPtJrgFWq02g/6QJJlQFAULi4vs7u5irEZrU8nThEQ5D2cdQkga9RZf/OJnILzEhz+Xsdu/xYNvepBWuzOF0yAwIXGtRhz57I5BCu5oh1rtNs1WCzkes337NguLi3gC/ubf+inO/tY5zv27f0m702Z38xYPv+E9hFFIUVQcgFIBvigZ6gyER2/QZ3l5mTxNUUqxsrKCEB5XXlyTl9LnvvEVuAmglAjCgCCKsM4hKhCIVqtFkmV4nl/14UaTJgl5njOZjJhMJhw/foLBZJXhZItTp95ApzuD0RoEFWE5zcdGl1U5i50KISEvCvK8IAxDsiwnnaQ4B0oJfuwnf4y7jx1huHObt7/9UXZ390jTFKU8kiSlLAuSNMMYy97eLu1Wi7IokEpQlgWj8ZgsS3HWsbyw8GrN0PRvO9paY00ySRhPJlMiU2KNwfN9ijxHIgjCgDwvkK4SLRRlSaPZQgrF29/+HYyGA4rSTBdRCRWCIKgQnOmGrRUV58C0KaJifjWWIIoYjIZ0ZlpoU7FG995zD4899nbCsML5Lly8yPLSMn7go8uSwPcrhRmOMIoQ0z35AfhCkE4SnHMurJ103zgNXt3UZalzYw2+51V6Hm1Is4y8yKq0Nx5R5CWBV/XXclpsOGtwzpJOhQvWOoajEWma4CsPT3mVQadEKDislGhX3WPnLNY5jHW0Wi0QMBwMWVtdI89zFhYXKsI0L5BSsbS4xPr6TdIkwfMqYcRwMKDdaRNFIWVZ0uv32NvbI88yZrozyMAvzl9/Rr9aDHBV7XzOFOV3JohKjyOEwPM9HIY0y/GVR71RZ9gf0Gq1yLKcMPApta50P8bidKUNbtZrlGVAoQtKozFJgu8HBL5DBhW2XwCZrZ7uqYpfSCZjUgmj0ZA8y1hZXiKq1bC2arikkCTphEa9xv6Vfdxa36A7M8Nef492u12Jq4YjRsMRs/NzxFGN1bUbSCGRSg04f167CjlzX+MBP3j2tAIYJemGEJIoDJ01Bl1WFg+DsCoulEe9Xmdvb4+4FqGNQfk+AlEJJJREO3BI4lpEu90ijmIQjizP6A8HJFOeP3eCzDq0NuztbNPb61UepCQLC4tTqqsSSzk7jRc4lKg6zVqjwfLKEjduXK+e4Rxbt7dJkpRmo4knKy9eWFhwpdZ4sAFw7uzZV4qkTl44KQC2tofP9fsjJ4RzSkmyLGPQH97prvK8YmK6nTZbm5uV+1qLLjUIgdUlWfcorruC0wVMZSr1WoNut8vC/HxFtJQl2jm0rGjyWr3O/PwcS0tLxHENb0qADEejCogtSwSyKrnzjFqtRpKk7O7uceLECUajIbUoZrbbJQx8tNH0+j3ysqDRaDjfDzCOZwEuXLggXmGAixfvcwA3tyfPXLu+LpSUUhuDkJIojtHWYW2F/kZxjEXQbneYjCYkkwRj7B0hZKfcpVaOGCcZ49GYnanaTFYxFWchSXNKXKVQkKpii0tNnqeUhcZoS7vVYTgaTWFuxWAwZDQa0m536PX6DAcDGo06fuBz6tQpev0ezkG7O8vC4iKNZoN+b4/xeCRv396mNObjAPfdd98rFCKcO/e4BcSlYv5TixcvX7/n6NIhgbBSSlmmQ7bWXkDGc+w7dJTxeFLdKSnpzs4yHA4ZTYY0Gg2iKMLlI3IEQRhR6pK8zPF8bwpxS7ROsU5QGkfgSZwvcbbSGzhX0e5Ga+JajUk6YXdnD2MMcRzTbndYW7sJTjA7N0+v3yNNcuK4xr79B9i4eZ1Ln79Ec/YAJ9/4EL7n2/FoKHqD8WVPH/pj55x4ef7hFSKpRx89o26e+/n0xvbwF5+9cFX4nrDGOMx4Fde7RM0rcU4hrMNYW/UC1lKv16nVahRFwWQyxiHRxoAUBH7Agf378X1vKpsB6wTZYItOZNnfMkRMQEyRqGpAAicEUlbJrN/v0+l0SNOUzY1Nms0m3ZluVV9IhRCwu7NLs9Ul66/zpU9/kNsvPYvvBfh+YC1SCOn9myeffLx44okn1Ff3/19Dlt24cd5x5ow8kn7fF1avPP39B5dnlmZnZ82F5y/I9twiB44/SJJUQYppMYSrmhk/8KnFNRyC4XCEnqI3YRBgqdLfywZrttqsXn+B0ZU/ZP3zv08x3OXkffdXoIUQSCkJfI+iKMnzjN3dXfI8r/RJzQZQwVzj8QQH1XNdpVQbThJ2t3c5dPcbmVs+rLMs8W5t7n6hU3/g7548Oe++foLkFWzhmcceE//5F/9G6S29+dObt176iUMr3fDUt7zF+I1lmWbl1E2nBY2xWFf9KCGRCHwvQHoKPwgoi4JSl1hjpgv0pqpuxdGjx9hZv0Ey2OVt3/4ojXqzKoutIU1SkmTMcDiY6owFc3NzxFFEqTVRFJOmKePxmCgMqdVirHPosmR+cYVTb36UqNHVazeue4VmaP3mu3743Y9sPvbMM+L8V0nkXtUA58+fd6dPn1af+vD7Nlzjri/cvLX6A4szraDTbutSa2GNEVpXOCFT2vFlstJRqUmkEkRRhFIVOalLTZHnd7S/RVGJJ1utNivL+xBCMB6PyIt8CniWBEFIFEZ0u13q9QbDYaU5LsuSIAjI0hTf92k3m4zGI6RU+L6HktJZbUySJl5auuEodX/9Jx//ns+ePXtW/eypU/abmhi5ePGiO336tPqfv//bl/PasU9cev7i28tsMr8w2xb1esN4StmXJXIOhyerYkhJDycqXaAxDmMrpXgcRdTqdWr1+tQD/CrQGY2UHlFcI4pj6rUGjUaLdruNA4q8wPc94rjGeFwhUMYY4qiS1Y5HI+r1OlYIpzxlQt93u7s78uKly3K7N/m8lsG7f+Yn3v1HZ8+eVY8//uojM689NXb6tOLcOXP0nf+4Xax/+h8tz9R/+v5771o8euQAnXYTKSWep6alr0VKhXMWISoJrJRTNbCo4CilFJ5SeH6A50msqbQInh9gbXU4SoD0fNI0JQpDfL+aSUjShDzPmOl2kUKSZhnaaLIkJarXuXL1Guu31tnZG6zG9e6vSD37b3/pl/5+/lqb/+YmR8+ckS+PmSw/+J65Nr3vnZuJvmNxtvmGRq2+GIZBy/f8QAiUdRYlFdZOMVgnBLJqKSvtHwIEUgpXDThIXPUhnLM4h6PS9Uz5X+GEwE2/U6lOpRCVjrg0xpgyL/Sg1xvcGk+y51Dy6ZmVN3303H/6hcH/kbG5r/7c6dOn5deOnwl+9Ed/tqUaXjNPdZTnSeB7nii1dlIqRxBMofbiazFHTwmpzTQQBVjPCAAplePOR4s7vz3Pt1/HW4iqefEKoV1OLR198L3vHX3tuN9Z9fg3OTj5Z541fvTRR73Tp0+r/9+GoE+fPq2m6/ozjc7+eed/xZkzZ/6fzRBXw9OCv4iT/kvz+l8oD6052fG8iQAAAABJRU5ErkJggg==");
			bindProp(__nsh_hv5, "style", () => ({
				width: rail() ? 26 : 34,
				height: rail() ? 26 : 34,
				borderRadius: rail() ? 6 : 8
			}));
			append(__nsh_hv4, __nsh_hv5);
			insert(__nsh_hv4, () => !rail() && (() => {
				const __nsh_hv6 = element("view");
				prop(__nsh_hv6, "class", "min-w-0 flex-1");
				prop(__nsh_hv6, "style", { gap: 1 });
				const __nsh_hv7 = element("text");
				bindProp(__nsh_hv7, "style", () => ({
					fontSize: size(),
					fontWeight: 600,
					color: colors().foreground
				}));
				const __nsh_hv8 = text("Atlas");
				append(__nsh_hv7, __nsh_hv8);
				const __nsh_hv9 = element("text");
				bindProp(__nsh_hv9, "style", () => ({
					fontSize: size() - 2,
					color: colors().muted
				}));
				insert(__nsh_hv9, () => props.atlasStatus?.() ?? "Обновления");
				append(__nsh_hv6, __nsh_hv7);
				append(__nsh_hv6, __nsh_hv9);
				return __nsh_hv6;
			})());
			return __nsh_hv4;
		})(),
		(() => {
			const __nsh_hv10 = element("view");
			prop(__nsh_hv10, "style", { gap: 3 });
			insert(__nsh_hv10, [() => matches().map((item) => (() => {
				const __nsh_hv11 = element("view");
				prop(__nsh_hv11, "role", "button");
				bindProp(__nsh_hv11, "accessibilityLabel", () => item.label);
				bindProp(__nsh_hv11, "accessibilityState", () => ({ selected: selected().id === item.id }));
				prop(__nsh_hv11, "onPress", () => select(item));
				prop(__nsh_hv11, "class", "flex-row items-center rounded-md");
				bindProp(__nsh_hv11, "hoverStyle", () => ({ backgroundColor: ink(.08) }));
				bindProp(__nsh_hv11, "style", () => ({
					paddingHorizontal: 8,
					paddingVertical: 7,
					gap: 7,
					cursor: "pointer",
					backgroundColor: selected().id === item.id ? ink(.13) : "transparent"
				}));
				insert(__nsh_hv11, [component(Glyph, {
					get name() {
						return item.icon;
					},
					size: 15,
					get color() {
						return selected().id === item.id ? colors().foreground : colors().muted;
					}
				}), () => !rail() && (() => {
					const __nsh_hv12 = element("text");
					prop(__nsh_hv12, "class", "min-w-0 flex-1");
					bindProp(__nsh_hv12, "style", () => ({
						fontSize: size(),
						fontWeight: 500,
						color: selected().id === item.id ? colors().foreground : colors().muted
					}));
					insert(__nsh_hv12, () => item.label);
					return __nsh_hv12;
				})()]);
				return __nsh_hv11;
			})()), () => matches().length === 0 && !showAtlasCard() && (() => {
				const __nsh_hv13 = element("text");
				bindProp(__nsh_hv13, "style", () => ({
					fontSize: size(),
					color: colors().muted
				}));
				const __nsh_hv14 = text("Ничего не найдено");
				append(__nsh_hv13, __nsh_hv14);
				return __nsh_hv13;
			})()]);
			return __nsh_hv10;
		})()
	];
	const sectionBody = () => [
		() => selected().id === "preferences" && component(SettingsSection, {
			get colors() {
				return colors();
			},
			title: "Основные",
			get children() {
				return component(LayoutPicker, { get colors() {
					return colors();
				} });
			}
		}),
		() => selected().id === "appearance" && props.appearance(),
		() => selected().id === "shortcuts" && props.shortcuts(),
		() => selected().id === "updates" && props.updates(),
		() => selected().id === "feedback" && props.feedback()
	];
	const sectionContent = () => [
		(() => {
			const __nsh_hv15 = element("text");
			bindProp(__nsh_hv15, "style", () => ({
				color: colors().foreground,
				fontWeight: 600,
				fontSize: interfaceSize() + 3,
				lineHeight: 26
			}));
			insert(__nsh_hv15, () => selected().label);
			return __nsh_hv15;
		})(),
		(() => {
			const __nsh_hv16 = element("text");
			bindProp(__nsh_hv16, "style", () => ({
				color: colors().muted,
				fontSize: interfaceSize() - 1,
				lineHeight: 21,
				marginTop: 6,
				marginBottom: 30
			}));
			insert(__nsh_hv16, () => selected().hint);
			return __nsh_hv16;
		})(),
		() => sectionBody()
	];
	if (standalone) return (() => {
		const __nsh_hv17 = element("view");
		prop(__nsh_hv17, "class", "min-h-0 flex-1 flex-row");
		prop(__nsh_hv17, "onLayout", (e) => width.set(e.bounds.size.width));
		const __nsh_hv18 = element("scroll");
		prop(__nsh_hv18, "scrollbar", false);
		bindProp(__nsh_hv18, "style", () => ({
			width: rail() ? 54 : compact() ? 196 : 236,
			flexShrink: 0,
			backgroundColor: ink(.03),
			borderRightWidth: 1,
			borderColor: colors().border,
			paddingTop: 48 + 6,
			paddingHorizontal: rail() ? 10 : 14,
			paddingBottom: 20
		}));
		const __nsh_hv19 = element("view");
		prop(__nsh_hv19, "desktop", { windowDrag: true });
		prop(__nsh_hv19, "style", {
			position: "absolute",
			top: 0,
			left: 0,
			right: 0,
			height: 48
		});
		append(__nsh_hv18, __nsh_hv19);
		insert(__nsh_hv18, () => sidebarItems());
		const __nsh_hv20 = element("view");
		prop(__nsh_hv20, "class", "min-w-0 min-h-0 flex-1");
		const __nsh_hv21 = element("view");
		prop(__nsh_hv21, "desktop", { windowDrag: true });
		prop(__nsh_hv21, "class", "flex-row items-center");
		bindProp(__nsh_hv21, "style", () => ({
			height: 48,
			flexShrink: 0,
			paddingHorizontal: compact() ? 24 : 36,
			gap: 12
		}));
		const __nsh_hv22 = element("view");
		prop(__nsh_hv22, "desktop", { windowDrag: false });
		prop(__nsh_hv22, "class", "flex-row items-center");
		bindProp(__nsh_hv22, "style", () => ({
			height: 28,
			borderRadius: 999,
			backgroundColor: ink(.06),
			borderWidth: 1,
			borderColor: colors().border,
			paddingHorizontal: 2
		}));
		const __nsh_hv23 = element("view");
		prop(__nsh_hv23, "role", "button");
		prop(__nsh_hv23, "accessibilityLabel", "Назад");
		bindProp(__nsh_hv23, "accessibilityState", () => ({ disabled: !canBack() }));
		prop(__nsh_hv23, "onPress", () => stepHistory(-1));
		prop(__nsh_hv23, "class", "items-center justify-center");
		bindProp(__nsh_hv23, "hoverStyle", () => canBack() ? { backgroundColor: ink(.08) } : {});
		bindProp(__nsh_hv23, "style", () => ({
			width: 26,
			height: 24,
			borderRadius: 999,
			cursor: canBack() ? "pointer" : "default",
			opacity: canBack() ? 1 : .35
		}));
		insert(__nsh_hv23, component(Glyph, {
			name: "arrowLeft",
			size: 13,
			get color() {
				return colors().foreground;
			}
		}));
		const __nsh_hv24 = element("view");
		bindProp(__nsh_hv24, "style", () => ({
			width: 1,
			height: 14,
			backgroundColor: colors().border
		}));
		const __nsh_hv25 = element("view");
		prop(__nsh_hv25, "role", "button");
		prop(__nsh_hv25, "accessibilityLabel", "Вперёд");
		bindProp(__nsh_hv25, "accessibilityState", () => ({ disabled: !canForward() }));
		prop(__nsh_hv25, "onPress", () => stepHistory(1));
		prop(__nsh_hv25, "class", "items-center justify-center");
		bindProp(__nsh_hv25, "hoverStyle", () => canForward() ? { backgroundColor: ink(.08) } : {});
		bindProp(__nsh_hv25, "style", () => ({
			width: 26,
			height: 24,
			borderRadius: 999,
			cursor: canForward() ? "pointer" : "default",
			opacity: canForward() ? 1 : .35
		}));
		insert(__nsh_hv25, component(Glyph, {
			name: "arrowRight",
			size: 13,
			get color() {
				return colors().foreground;
			}
		}));
		append(__nsh_hv22, __nsh_hv23);
		append(__nsh_hv22, __nsh_hv24);
		append(__nsh_hv22, __nsh_hv25);
		const __nsh_hv26 = element("text");
		bindProp(__nsh_hv26, "style", () => ({
			color: colors().foreground,
			fontWeight: 600,
			fontSize: interfaceSize() + 1
		}));
		insert(__nsh_hv26, () => selected().label);
		append(__nsh_hv21, __nsh_hv22);
		append(__nsh_hv21, __nsh_hv26);
		const __nsh_hv27 = element("scroll");
		prop(__nsh_hv27, "ref", (node) => {
			content = node;
		});
		prop(__nsh_hv27, "class", "min-w-0 min-h-0 flex-1");
		prop(__nsh_hv27, "scrollbar", false);
		bindProp(__nsh_hv27, "style", () => ({
			paddingTop: 10,
			paddingHorizontal: compact() ? 24 : 36,
			paddingBottom: 36
		}));
		const __nsh_hv28 = element("view");
		prop(__nsh_hv28, "class", "mx-auto w-full");
		prop(__nsh_hv28, "style", { maxWidth: 660 });
		insert(__nsh_hv28, () => sectionBody());
		append(__nsh_hv27, __nsh_hv28);
		append(__nsh_hv20, __nsh_hv21);
		append(__nsh_hv20, __nsh_hv27);
		append(__nsh_hv17, __nsh_hv18);
		append(__nsh_hv17, __nsh_hv20);
		return __nsh_hv17;
	})();
	return (() => {
		const __nsh_hv29 = element("view");
		prop(__nsh_hv29, "class", "min-h-0 flex-1 items-center");
		prop(__nsh_hv29, "onLayout", (e) => width.set(e.bounds.size.width));
		const __nsh_hv30 = element("view");
		prop(__nsh_hv30, "class", "min-h-0 w-full flex-1 flex-row");
		bindProp(__nsh_hv30, "style", () => ({
			maxWidth: 1040,
			paddingHorizontal: rail() ? 6 : compact() ? 12 : 26,
			paddingTop: compact() ? 22 : 44,
			gap: rail() ? 6 : compact() ? 14 : 36
		}));
		const __nsh_hv31 = element("scroll");
		prop(__nsh_hv31, "scrollbar", false);
		bindProp(__nsh_hv31, "style", () => ({
			width: rail() ? 34 : compact() ? 158 : width() < 960 ? 192 : 230,
			flexShrink: 0
		}));
		insert(__nsh_hv31, () => sidebarItems());
		const __nsh_hv32 = element("scroll");
		prop(__nsh_hv32, "ref", (node) => {
			content = node;
		});
		prop(__nsh_hv32, "class", "min-w-0 flex-1 pb-8");
		prop(__nsh_hv32, "scrollbar", false);
		insert(__nsh_hv32, () => sectionContent());
		append(__nsh_hv30, __nsh_hv31);
		append(__nsh_hv30, __nsh_hv32);
		append(__nsh_hv29, __nsh_hv30);
		return __nsh_hv29;
	})();
}

//#endregion
//#region AtlasAppearanceSettings.tsx
const themeModes = [
	{
		value: "system",
		label: "Система"
	},
	{
		value: "light",
		label: "Светлая"
	},
	{
		value: "dark",
		label: "Тёмная"
	}
];
const fontSizes = [
	13,
	14,
	15,
	16,
	17,
	18
];
function AtlasAppearanceSettings(props) {
	const appearance = () => props.appearance();
	const settings = () => appearance()?.settings;
	const colors = () => props.colors();
	const canEdit = () => props.editable() || !appearance()?.policy.following;
	const patch = (values) => {
		if (canEdit() && appearance()) props.onPatch(values);
	};
	if (!settings() || !appearance()) return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "px-7 pt-4");
		const __nsh_hv1 = element("text");
		bindProp(__nsh_hv1, "style", () => ({
			color: colors().muted,
			fontSize: interfaceSize()
		}));
		const __nsh_hv2 = text("Загружаем настройки внешнего вида…");
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv0, __nsh_hv1);
		return __nsh_hv0;
	})();
	const current = () => settings();
	return (() => {
		const __nsh_hv3 = element("view");
		insert(__nsh_hv3, [component(SettingsSection, {
			get colors() {
				return colors();
			},
			title: "Цветовая схема",
			get children() {
				return [() => SelectRow({
					id: "theme-mode",
					colors: colors(),
					title: "Тема",
					label: "Выбрать тему",
					first: true,
					disabled: !canEdit(),
					value: current().mode,
					options: themeModes,
					onSelect: (mode) => patch({ mode })
				}), () => SelectRow({
					id: "theme-palette",
					colors: colors(),
					title: "Оформление",
					label: "Выбрать оформление",
					disabled: !canEdit(),
					value: (() => {
						const key = current().mode === "light" ? current().light_theme : current().dark_theme;
						return props.themes().some((theme) => theme.key === key) ? key : "monoatlas";
					})(),
					options: props.themes().map((theme) => {
						const palette = current().mode === "light" ? theme.light : theme.dark;
						return {
							value: theme.key,
							label: theme.name,
							swatches: [
								palette.background,
								palette.sidebar,
								palette.card,
								palette.accent,
								palette.foreground
							]
						};
					}),
					onSelect: (key) => patch({
						light_theme: key,
						dark_theme: key
					})
				})];
			}
		}), component(SettingsSection, {
			get colors() {
				return colors();
			},
			title: "Размер текста",
			get children() {
				return [() => SelectRow({
					id: "font-size",
					colors: colors(),
					title: "Интерфейс",
					first: true,
					label: "Выбрать размер текста",
					disabled: !canEdit(),
					value: String(current().font_size),
					options: [.../* @__PURE__ */ new Set([...fontSizes, current().font_size])].sort((a, b) => a - b).map((size) => ({
						value: String(size),
						label: `${size} px`
					})),
					onSelect: (value) => patch({ font_size: Number(value) })
				}), () => [[
					"text",
					"Текст заметок и дневника",
					textSize
				], [
					"code",
					"Код в заметках",
					codeSize
				]].map(([kind, label, size]) => SelectRow({
					id: `reading-${kind}`,
					colors: colors(),
					title: label,
					label,
					value: String(size()),
					options: [
						12,
						14,
						16,
						18,
						20,
						22,
						24
					].map((px) => ({
						value: String(px),
						label: `${px} px`
					})),
					onSelect: (value) => setReadingSize(kind, Number(value))
				}))];
			}
		})]);
		return __nsh_hv3;
	})();
}

//#endregion
//#region shortcut-recorder.tsx
const Listener = nativeComponent("atlas.shortcut", {
	props: [],
	events: ["held", "stroke"]
});
function Keycaps(props) {
	const c = props.colors;
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "flex-row items-center justify-center");
		bindProp(__nsh_hv0, "style", () => ({ gap: props.large ? 5 : 3 }));
		insert(__nsh_hv0, () => props.keys.map((key) => (() => {
			const __nsh_hv1 = element("view");
			prop(__nsh_hv1, "class", "items-center justify-center");
			bindProp(__nsh_hv1, "style", () => ({
				backgroundColor: mixHex(c.card, props.lit ? c.accent : c.foreground, props.lit ? .16 : .09),
				borderRadius: props.large ? 7 : 4,
				height: props.large ? 32 : 19,
				minWidth: props.large ? 32 : 18,
				paddingHorizontal: props.large ? 8 : 5
			}));
			const __nsh_hv2 = element("text");
			bindProp(__nsh_hv2, "style", () => ({
				color: props.lit ? c.accent : c.muted,
				fontWeight: 600,
				fontSize: props.large ? 14 : 11
			}));
			insert(__nsh_hv2, () => keyLabel(key));
			append(__nsh_hv1, __nsh_hv2);
			return __nsh_hv1;
		})()));
		return __nsh_hv0;
	})();
}
function ShortcutRow(props) {
	const c = props.colors;
	const name = props.name;
	const active = () => recording() === name;
	const keys = signal([]);
	const error = signal("");
	const saved = signal(false);
	const pending = signal(false);
	const below = signal(false);
	let focus = null;
	let trigger = null;
	let timer;
	let generation = 0;
	function close() {
		generation++;
		clearTimeout(timer);
		if (active()) {
			trigger?.focus();
			recording.set(null);
		}
	}
	effect(() => () => close());
	function open() {
		generation++;
		clearTimeout(timer);
		saved.set(false);
		pending.set(false);
		keys.set([]);
		error.set("");
		recording.set(name);
	}
	function held(m) {
		if (!active() || pending() || saved()) return;
		const next = heldKeys(keys(), m);
		if (next.length > keys().length || next.some((key) => !keys().includes(key))) error.set("");
		keys.set(next);
	}
	async function stroke(e) {
		if (!active() || e.repeat) return;
		const key = baseKey(e.key);
		if (key === "escape") {
			close();
			return;
		}
		if (saved() || pending()) return;
		const parts = heldKeys(keys(), e.modifiers);
		if ([
			"control",
			"shift",
			"alt",
			"meta",
			"platform"
		].includes(key)) {
			keys.set(parts);
			return;
		}
		const next = [...parts, key];
		keys.set(next);
		const binding = next.join("+");
		const warning = conflict(name, binding);
		error.set(warning ?? "");
		if (warning) return;
		pending.set(true);
		const id = generation;
		try {
			await saveShortcuts({
				...shortcuts(),
				[name]: binding
			});
			if (id !== generation || !active()) return;
			saved.set(true);
			timer = setTimeout(close, 850);
		} catch {
			if (id === generation) error.set("Не удалось сохранить");
		} finally {
			if (id === generation) pending.set(false);
		}
	}
	const wash = mixHex(c.card, c.foreground, .055);
	return (() => {
		const __nsh_hv3 = element("view");
		prop(__nsh_hv3, "class", "flex-row items-center");
		bindProp(__nsh_hv3, "style", () => ({
			gap: 8,
			paddingLeft: 15,
			paddingRight: 10,
			paddingVertical: 12,
			borderTopWidth: props.first ? 0 : 1,
			borderColor: c.border
		}));
		const __nsh_hv4 = element("text");
		prop(__nsh_hv4, "class", "min-w-0 flex-1");
		bindProp(__nsh_hv4, "style", () => ({
			color: c.foreground,
			fontSize: interfaceSize(),
			fontWeight: 500
		}));
		insert(__nsh_hv4, () => titles[name]);
		append(__nsh_hv3, __nsh_hv4);
		insert(__nsh_hv3, component(Popover, {
			get open() {
				return active();
			},
			placement: "top",
			align: "end",
			margin: 10,
			offset: 6,
			onOpenChange: ({ open: show }) => show ? open() : close(),
			onOpen: () => focus?.focus(),
			onPosition: ({ placement }) => below.set(placement === "bottom"),
			popupClass: "rounded-2xl border",
			get popupStyle() {
				return {
					width: 310,
					backgroundColor: c.card,
					borderColor: mixHex(c.card, c.foreground, .23),
					boxShadow: "0 8px 26px rgba(0,0,0,0.28)"
				};
			},
			get trigger() {
				return (() => {
					const __nsh_hv5 = element("view");
					prop(__nsh_hv5, "focusable", true);
					prop(__nsh_hv5, "ref", (node) => {
						trigger = node;
					});
					prop(__nsh_hv5, "role", "button");
					bindProp(__nsh_hv5, "accessibilityLabel", () => `Изменить сочетание: ${titles[name]}`);
					prop(__nsh_hv5, "class", "flex-row items-center");
					prop(__nsh_hv5, "hoverStyle", { backgroundColor: wash });
					bindProp(__nsh_hv5, "style", () => ({
						borderRadius: 6,
						padding: 5,
						cursor: "pointer",
						backgroundColor: active() ? wash : "transparent"
					}));
					insert(__nsh_hv5, component(Keycaps, {
						get keys() {
							return shortcuts()[name].split("+");
						},
						colors: c
					}));
					return __nsh_hv5;
				})();
			},
			get children() {
				return (() => {
					const __nsh_hv6 = element("view");
					prop(__nsh_hv6, "focusable", true);
					prop(__nsh_hv6, "captureKeys", "all");
					prop(__nsh_hv6, "ref", (node) => {
						focus = node;
					});
					prop(__nsh_hv6, "onKeyDown", stroke);
					prop(__nsh_hv6, "class", "items-center");
					prop(__nsh_hv6, "style", { paddingTop: 30 });
					const __nsh_hv7 = element("view");
					prop(__nsh_hv7, "class", "absolute");
					bindProp(__nsh_hv7, "style", () => ({
						right: 42,
						top: below() ? -6 : void 0,
						bottom: below() ? void 0 : -6,
						width: 12,
						height: 12,
						backgroundColor: c.card,
						transform: [{ rotate: "45deg" }],
						pointerEvents: "none"
					}));
					const __nsh_hv8 = element("view");
					prop(__nsh_hv8, "role", "button");
					prop(__nsh_hv8, "accessibilityLabel", "Отменить запись");
					prop(__nsh_hv8, "onPress", close);
					prop(__nsh_hv8, "class", "absolute items-center justify-center rounded-md");
					prop(__nsh_hv8, "hoverStyle", { backgroundColor: wash });
					prop(__nsh_hv8, "style", {
						right: 6,
						top: 6,
						width: 23,
						height: 23,
						cursor: "pointer"
					});
					insert(__nsh_hv8, component(Glyph, {
						name: "close",
						size: 13,
						get color() {
							return c.muted;
						}
					}));
					const __nsh_hv9 = element("view");
					bindProp(__nsh_hv9, "style", () => ({ opacity: keys().length ? 1 : .52 }));
					insert(__nsh_hv9, component(Keycaps, {
						colors: c,
						get keys() {
							return keys().length ? keys() : [
								"mod",
								"shift",
								"space"
							];
						},
						large: true,
						get lit() {
							return keys().length > 0;
						}
					}));
					const __nsh_hv10 = element("text");
					bindProp(__nsh_hv10, "style", () => ({
						marginTop: 12,
						marginBottom: 20,
						fontSize: error() ? 13 : 16,
						fontWeight: 500,
						color: error() || saved() ? c.accent : c.foreground,
						textAlign: "center"
					}));
					insert(__nsh_hv10, () => error() || (saved() ? "Сочетание сохранено" : keys().length ? "Запись…" : "Нажмите сочетание"));
					const __nsh_hv11 = element("view");
					prop(__nsh_hv11, "class", "w-full flex-row items-center");
					bindProp(__nsh_hv11, "style", () => ({
						padding: 13,
						gap: 8,
						borderTopWidth: 1,
						borderColor: c.border
					}));
					const __nsh_hv12 = element("text");
					prop(__nsh_hv12, "class", "flex-1 truncate");
					bindProp(__nsh_hv12, "style", () => ({
						color: c.foreground,
						fontSize: 14
					}));
					insert(__nsh_hv12, () => name === "sidebar" ? "Боковая панель" : titles[name]);
					append(__nsh_hv11, __nsh_hv12);
					insert(__nsh_hv11, component(Glyph, {
						name: "keyboard",
						size: 16,
						get color() {
							return c.accent;
						}
					}), __nsh_hv12);
					insert(__nsh_hv11, () => saved() ? component(Glyph, {
						name: "check",
						size: 16,
						get color() {
							return c.accent;
						}
					}) : (() => {
						const __nsh_hv13 = element("text");
						bindProp(__nsh_hv13, "style", () => ({
							fontSize: 13,
							color: c.muted
						}));
						const __nsh_hv14 = text("Esc · Отмена");
						append(__nsh_hv13, __nsh_hv14);
						return __nsh_hv13;
					})());
					append(__nsh_hv6, __nsh_hv7);
					append(__nsh_hv6, __nsh_hv8);
					append(__nsh_hv6, __nsh_hv9);
					append(__nsh_hv6, __nsh_hv10);
					append(__nsh_hv6, __nsh_hv11);
					insert(__nsh_hv6, () => active() && component(Listener, {
						style: {
							position: "absolute",
							width: 1,
							height: 1
						},
						onHeld: held,
						onStroke: stroke
					}), __nsh_hv7);
					return __nsh_hv6;
				})();
			}
		}));
		return __nsh_hv3;
	})();
}

//#endregion
//#region shortcut-settings.tsx
function ShortcutSettings(props) {
	const query = signal("");
	const failed = signal(false);
	const matches = (label, keys) => [label, ...keys.split("+").map(keyLabel)].join(" ").toLowerCase().includes(query().toLowerCase().replaceAll("+", " ").trim());
	const filtered = () => !query() ? names : names.filter((name) => matches(titles[name], shortcuts()[name]));
	const escape = () => matches("Закрыть поиск", "escape");
	return (() => {
		const __nsh_hv0 = element("view");
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "flex-row items-center rounded-lg");
		bindProp(__nsh_hv1, "style", () => ({
			backgroundColor: props.colors().card,
			gap: 9,
			paddingHorizontal: 12
		}));
		const __nsh_hv2 = element("input");
		prop(__nsh_hv2, "accessibilityLabel", "Поиск горячих клавиш");
		prop(__nsh_hv2, "placeholder", "Поиск горячих клавиш");
		bindProp(__nsh_hv2, "value", () => query());
		prop(__nsh_hv2, "onChange", (e) => query.set(e.value));
		prop(__nsh_hv2, "class", "min-w-0 flex-1 h-10");
		bindProp(__nsh_hv2, "style", () => ({
			color: props.colors().foreground,
			placeholderColor: props.colors().muted
		}));
		append(__nsh_hv1, __nsh_hv2);
		insert(__nsh_hv1, component(Glyph, {
			name: "search",
			size: 15,
			get color() {
				return props.colors().muted;
			}
		}), __nsh_hv2);
		const __nsh_hv3 = element("view");
		prop(__nsh_hv3, "class", "flex-row justify-end");
		prop(__nsh_hv3, "style", { marginVertical: 12 });
		const __nsh_hv4 = element("view");
		prop(__nsh_hv4, "role", "button");
		prop(__nsh_hv4, "onPress", () => {
			failed.set(false);
			saveShortcuts().catch(() => failed.set(true));
		});
		prop(__nsh_hv4, "hoverStyle", { opacity: .75 });
		prop(__nsh_hv4, "style", {
			cursor: "pointer",
			paddingVertical: 4
		});
		const __nsh_hv5 = element("text");
		bindProp(__nsh_hv5, "style", () => ({
			fontSize: 15,
			color: props.colors().muted
		}));
		const __nsh_hv6 = text("Восстановить по умолчанию");
		append(__nsh_hv5, __nsh_hv6);
		append(__nsh_hv4, __nsh_hv5);
		append(__nsh_hv3, __nsh_hv4);
		append(__nsh_hv0, __nsh_hv1);
		append(__nsh_hv0, __nsh_hv3);
		insert(__nsh_hv0, [() => failed() && (() => {
			const __nsh_hv7 = element("text");
			bindProp(__nsh_hv7, "style", () => ({ color: props.colors().accent }));
			const __nsh_hv8 = text("Не удалось восстановить сочетания");
			append(__nsh_hv7, __nsh_hv8);
			return __nsh_hv7;
		})(), component(SettingsSection, {
			get colors() {
				return props.colors();
			},
			title: "Основные",
			get children() {
				return [
					() => filtered().map((name, index) => component(ShortcutRow, {
						name,
						get colors() {
							return props.colors();
						},
						first: index === 0
					})),
					() => escape() && (() => {
						const __nsh_hv9 = element("view");
						prop(__nsh_hv9, "class", "flex-row items-center");
						bindProp(__nsh_hv9, "style", () => ({
							paddingHorizontal: 15,
							paddingVertical: 17,
							borderTopWidth: filtered().length ? 1 : 0,
							borderColor: props.colors().border
						}));
						const __nsh_hv10 = element("text");
						prop(__nsh_hv10, "class", "flex-1");
						bindProp(__nsh_hv10, "style", () => ({
							color: props.colors().muted,
							fontSize: interfaceSize()
						}));
						const __nsh_hv11 = text("Закрыть поиск");
						append(__nsh_hv10, __nsh_hv11);
						append(__nsh_hv9, __nsh_hv10);
						insert(__nsh_hv9, component(Keycaps, {
							get colors() {
								return props.colors();
							},
							keys: ["escape"]
						}));
						return __nsh_hv9;
					})(),
					() => filtered().length === 0 && !escape() && (() => {
						const __nsh_hv12 = element("text");
						prop(__nsh_hv12, "class", "p-4");
						bindProp(__nsh_hv12, "style", () => ({ color: props.colors().muted }));
						const __nsh_hv13 = text("Ничего не найдено");
						append(__nsh_hv12, __nsh_hv13);
						return __nsh_hv12;
					})()
				];
			}
		})]);
		return __nsh_hv0;
	})();
}

//#endregion
//#region update-model.ts
const UPDATE_CHANNEL_KEY = "mundus.atlas.updates.channel.v1";
function channelFromStored(value) {
	return value === "beta" ? "beta" : "stable";
}
function storedChannel$1(channel) {
	return channel;
}
function channelArguments(channel) {
	return channel === "beta" ? { channel: "beta" } : {};
}
function canCheck(version) {
	return typeof version === "string" && version.length > 0;
}
function versionLine(version, build, commit, commitTime) {
	if (!canCheck(version)) return "Версия не указана";
	return `${typeof build !== "number" || build <= 0 ? `Версия ${version}` : `Версия ${version}, сборка ${build}`}${commitLine(commit, commitTime)}`;
}
function commitLine(commit, commitTime) {
	if (!commit) return "";
	return `, коммит ${commit}${commitTime ? ` · ${commitTime}` : ""}`;
}
function round1(value) {
	return value.toFixed(1).replace(".", ",");
}
function formatBytes$1(bytes) {
	if (!Number.isFinite(bytes) || bytes < 0) return "0 КБ";
	if (bytes < 1024) return `${Math.round(bytes)} Б`;
	const kb = bytes / 1024;
	if (kb < 1024) return `${Math.round(kb)} КБ`;
	const mb = kb / 1024;
	if (mb < 1024) return `${round1(mb)} МБ`;
	return `${round1(mb / 1024)} ГБ`;
}
function downloadPercent(received, total) {
	if (typeof total !== "number" || total <= 0) return null;
	const share = Math.round(received / total * 100);
	return Math.max(0, Math.min(100, share));
}
function notesText(notes) {
	const text = (notes ?? "").trim();
	return text.length > 0 ? text : "Описание изменений не указано.";
}
function notesHeadline(notes) {
	const line = (notes ?? "").split("\n").map((l) => l.trim()).find((l) => l.length > 0);
	if (!line) return "";
	return line.replace(/^#+\s*/, "");
}
function failureText(error) {
	const message = error instanceof Error ? error.message : String(error ?? "");
	if (/HTTP 404|not found/i.test(message)) return "Сайт выпуска не отвечает.";
	if (/HTTP 5\d\d/i.test(message)) return "Сервер выпуска временно недоступен.";
	if (/network|connection|timed out|timeout|dns|proxy|tls|offline|socket/i.test(message)) return "Нет связи с сайтом выпуска. Проверьте подключение.";
	if (/signature/i.test(message)) return "Подпись обновления не подходит. Скачайте выпуск с сайта вручную.";
	if (/no such channel|declares no channel/i.test(message)) return "В этой сборке нет пробного канала обновлений.";
	if (/version|manifest/i.test(message)) return "Файл обновления не подходит к этой версии.";
	return "Не удалось проверить обновления.";
}

//#endregion
//#region update-state.ts
const updatePhase = signal({ kind: "idle" });
const telling = signal(false);
const LAST_CHECK_KEY = "mundus.atlas.updates.last-check.v1";
const lastChecked = signal(null);
Storage.getItem(LAST_CHECK_KEY).then((value) => {
	const at = Number(value);
	if (Number.isFinite(at) && at > 0) lastChecked.set(at);
});
function lastCheckedAt() {
	return lastChecked();
}
const DEV_DEMO_KEY = "mundus.atlas.updates.dev-demo.v1";
const devUpdateDemo = signal(false);
Storage.getItem(DEV_DEMO_KEY).then((value) => {
	devUpdateDemo.set(value === "1");
});
const DEV_RELEASE = {
	version: "99.0.0-dev",
	notes: "Демонстрационная версия для dev-сборки: капсула, прогресс и перезапуск проверяются без настоящего обновления.",
	url: "https://example.invalid/atlas-dev-demo",
	canInstall: true
};
function devFakePorts() {
	return {
		version: () => "0.0.4-dev",
		build: () => null,
		check: async () => DEV_RELEASE,
		download: async (onProgress) => {
			const steps = 5;
			for (let step = 1; step <= steps; step += 1) {
				await new Promise((resolve) => setTimeout(resolve, 120));
				onProgress(step / steps * 1024 * 1024, 1048576);
			}
		},
		installOnQuit: async () => {},
		quit: () => {
			updatePhase.set({ kind: "idle" });
			telling.set(false);
		},
		open: () => {}
	};
}
function effectivePorts(ports) {
	return devUpdateDemo() && !canCheck(ports.version()) ? devFakePorts() : ports;
}
function canCheckUpdates(ports) {
	if (!updatesEnabled()) return false;
	return canCheck(effectivePorts(ports).version());
}
function setDevUpdateDemo(on) {
	devUpdateDemo.set(on);
	Storage.setItem(DEV_DEMO_KEY, on ? "1" : "0");
	if (!on) {
		updatePhase.set({ kind: "idle" });
		telling.set(false);
	}
}
const UPDATES_ENABLED_KEY = "mundus.atlas.updates.enabled.v1";
const updatesEnabled = signal(true);
Storage.getItem(UPDATES_ENABLED_KEY).then((value) => {
	if (value === "0") updatesEnabled.set(false);
});
function setUpdatesEnabled(on) {
	updatesEnabled.set(on);
	Storage.setItem(UPDATES_ENABLED_KEY, on ? "1" : "0");
	if (!on) {
		updatePhase.set({ kind: "idle" });
		telling.set(false);
	}
}
function noticeModel() {
	if (!telling()) return null;
	const phase = updatePhase();
	switch (phase.kind) {
		case "available": return {
			text: `Доступна версия ${phase.update.version}`,
			busy: false,
			ready: false,
			canInstall: phase.update.canInstall,
			action: phase.update.canInstall ? "Скачать" : "Открыть страницу"
		};
		case "downloading": {
			const percent = downloadPercent(phase.received, phase.total);
			return {
				text: percent === null ? "Скачиваем обновление…" : `Скачиваем обновление… ${percent}%`,
				busy: true,
				ready: false,
				canInstall: true,
				action: null
			};
		}
		case "ready": return {
			text: `Версия ${phase.update.version} готова`,
			busy: false,
			ready: true,
			canInstall: true,
			action: "Перезапустить"
		};
		default: return null;
	}
}
function updateNoticeVisible() {
	return noticeModel() !== null;
}
function statusText() {
	const phase = updatePhase();
	switch (phase.kind) {
		case "checking": return "Ищем обновление…";
		case "current": return "Установлена последняя версия.";
		case "available": return `Доступна версия ${phase.update.version}.`;
		case "downloading": {
			const percent = downloadPercent(phase.received, phase.total);
			if (percent === null) return "Скачиваем обновление…";
			if (phase.total === null) return `Скачано ${formatBytes$1(phase.received)}.`;
			return `Скачано ${percent}% (${formatBytes$1(phase.received)} из ${formatBytes$1(phase.total)}).`;
		}
		case "ready": return `Версия ${phase.update.version} скачана и ждёт перезапуска.`;
		case "failed": return phase.message;
		default: return "Проверка ещё не выполнялась.";
	}
}
function foundUpdate() {
	const phase = updatePhase();
	return phase.kind === "available" || phase.kind === "downloading" || phase.kind === "ready" ? phase.update : null;
}
let busy = false;
async function storedChannel() {
	return channelFromStored(await Storage.getItem(UPDATE_CHANNEL_KEY));
}
async function checkForUpdates(ports, opts = {}) {
	if (!updatesEnabled()) return;
	if (busy) return;
	const before = updatePhase().kind;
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
		Storage.setItem(LAST_CHECK_KEY, String(at));
		if (!update) {
			updatePhase.set({ kind: "current" });
			return;
		}
		updatePhase.set({
			kind: "available",
			update
		});
		if (!opts.quiet || before !== "available") telling.set(true);
	} catch (error) {
		updatePhase.set({
			kind: "failed",
			message: failureText(error)
		});
	} finally {
		busy = false;
	}
}
async function downloadFoundUpdate(ports) {
	if (!updatesEnabled()) return false;
	const phase = updatePhase();
	if (phase.kind !== "available" || busy) return false;
	const update = phase.update;
	const p = effectivePorts(ports);
	busy = true;
	telling.set(true);
	updatePhase.set({
		kind: "downloading",
		update,
		received: 0,
		total: null
	});
	try {
		await p.download((received, total) => {
			updatePhase.set({
				kind: "downloading",
				update,
				received,
				total
			});
		});
		updatePhase.set({
			kind: "ready",
			update
		});
		telling.set(true);
		return true;
	} catch (error) {
		updatePhase.set({
			kind: "failed",
			message: failureText(error)
		});
		return false;
	} finally {
		busy = false;
	}
}
async function runUpdateAction(ports) {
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
		updatePhase.set({
			kind: "failed",
			message: failureText(error)
		});
	}
}
function dismissUpdateNotice() {
	telling.set(false);
}
const INTERVAL = 144e5;
let started = false;
function startUpdateChecks(ports) {
	if (started) return;
	started = true;
	if (!updatesEnabled()) return;
	if (!canCheckUpdates(ports)) return;
	checkForUpdates(ports);
	setInterval(() => void checkForUpdates(ports, { quiet: true }), INTERVAL);
}
function plural(n, forms) {
	const mod10 = n % 10;
	const mod100 = n % 100;
	if (mod10 === 1 && mod100 !== 11) return forms[0];
	if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
	return forms[2];
}
function lastCheckedLabel(checkedAt, now = Date.now()) {
	if (checkedAt === null) return "Проверка ещё не выполнялась.";
	const minutes = Math.max(0, Math.round((now - checkedAt) / 6e4));
	if (minutes < 1) return "Проверено только что.";
	if (minutes < 60) return `Проверено ${minutes} ${plural(minutes, [
		"минуту",
		"минуты",
		"минут"
	])} назад.`;
	const hours = Math.round(minutes / 60);
	if (hours < 24) return `Проверено ${hours} ${plural(hours, [
		"час",
		"часа",
		"часов"
	])} назад.`;
	const days = Math.round(hours / 24);
	return `Проверено ${days} ${plural(days, [
		"день",
		"дня",
		"дней"
	])} назад.`;
}

//#endregion
//#region update-settings.tsx
function actionOf(ports) {
	const phase = updatePhase();
	switch (phase.kind) {
		case "checking": return {
			label: "Проверяем…",
			disabled: true,
			selected: false
		};
		case "downloading": return {
			label: "Скачиваем…",
			disabled: true,
			selected: false
		};
		case "available": return {
			label: phase.update.canInstall ? "Скачать" : "Открыть страницу",
			disabled: false,
			selected: true
		};
		case "ready": return {
			label: "Перезапустить",
			disabled: false,
			selected: true
		};
		default: return {
			label: "Проверить",
			disabled: !canCheckUpdates(ports),
			selected: false
		};
	}
}
function UpdatesSection(props) {
	const colors = () => props.colors;
	const ports = props.ports;
	const beta = signal(channelFromStored(null) === "beta");
	const installable = () => canCheckUpdates(ports);
	const action = () => actionOf(ports);
	Storage.getItem(UPDATE_CHANNEL_KEY).then((value) => {
		beta.set(channelFromStored(value) === "beta");
	});
	return component(SettingsSection, {
		get colors() {
			return colors();
		},
		title: "Версия и канал",
		get children() {
			return [
				(() => {
					const __nsh_hv0 = element("view");
					bindProp(__nsh_hv0, "style", () => ({
						paddingLeft: 14,
						paddingRight: 14,
						paddingTop: 12,
						paddingBottom: 12,
						borderBottomWidth: 1,
						borderColor: colors().border,
						gap: 8
					}));
					const __nsh_hv1 = element("view");
					prop(__nsh_hv1, "class", "flex-row items-center");
					prop(__nsh_hv1, "style", { gap: 12 });
					const __nsh_hv2 = element("image");
					prop(__nsh_hv2, "src", appIcon);
					prop(__nsh_hv2, "style", {
						width: 40,
						height: 40,
						borderRadius: 10
					});
					const __nsh_hv3 = element("view");
					prop(__nsh_hv3, "class", "flex-1");
					prop(__nsh_hv3, "style", { gap: 2 });
					const __nsh_hv4 = element("text");
					bindProp(__nsh_hv4, "style", () => ({
						color: colors().foreground,
						fontSize: interfaceSize(),
						fontWeight: 600
					}));
					insert(__nsh_hv4, () => statusText());
					append(__nsh_hv3, __nsh_hv4);
					insert(__nsh_hv3, () => notesHeadline(foundUpdate()?.notes) ? (() => {
						const __nsh_hv5 = element("text");
						bindProp(__nsh_hv5, "style", () => ({
							color: colors().muted,
							fontSize: interfaceSize() - 1
						}));
						insert(__nsh_hv5, () => notesHeadline(foundUpdate()?.notes));
						return __nsh_hv5;
					})() : null);
					append(__nsh_hv1, __nsh_hv2);
					append(__nsh_hv1, __nsh_hv3);
					insert(__nsh_hv1, component(Button, {
						get colors() {
							return colors();
						},
						get label() {
							return action().label;
						},
						get disabled() {
							return action().disabled;
						},
						get selected() {
							return action().selected;
						},
						onPress: () => {
							const kind = updatePhase().kind;
							if (kind === "available" || kind === "ready") runUpdateAction(ports);
							else if (kind !== "checking" && kind !== "downloading") checkForUpdates(ports);
						}
					}));
					const __nsh_hv6 = element("text");
					bindProp(__nsh_hv6, "style", () => ({
						color: colors().muted,
						fontSize: interfaceSize() - 2
					}));
					insert(__nsh_hv6, () => lastCheckedLabel(lastCheckedAt()));
					append(__nsh_hv0, __nsh_hv1);
					append(__nsh_hv0, __nsh_hv6);
					return __nsh_hv0;
				})(),
				component(SettingsRow, {
					get colors() {
						return colors();
					},
					title: "Установленная версия",
					get description() {
						return ports.version() ? void 0 : "Демо или сборка без пакета";
					},
					first: true,
					get children() {
						return (() => {
							const __nsh_hv7 = element("text");
							bindProp(__nsh_hv7, "style", () => ({
								color: colors().muted,
								fontSize: interfaceSize() - 1
							}));
							insert(__nsh_hv7, () => versionLine(ports.version(), ports.build(), ports.commit?.(), ports.commitTime?.()));
							return __nsh_hv7;
						})();
					}
				}),
				component(SettingsRow, {
					get colors() {
						return colors();
					},
					title: "Пробные версии",
					get children() {
						return component(Toggle, {
							get colors() {
								return colors();
							},
							label: "Пробные версии",
							get on() {
								return beta();
							},
							get disabled() {
								return !installable();
							},
							onPress: () => {
								const next = !beta();
								beta.set(next);
								Storage.setItem(UPDATE_CHANNEL_KEY, storedChannel$1(next ? "beta" : "stable"));
							}
						});
					}
				}),
				() => foundUpdate() ? (() => {
					const __nsh_hv8 = element("view");
					bindProp(__nsh_hv8, "style", () => ({
						paddingLeft: 14,
						paddingRight: 14,
						paddingTop: 11,
						paddingBottom: 12,
						borderTopWidth: 1,
						borderColor: colors().border
					}));
					const __nsh_hv9 = element("text");
					bindProp(__nsh_hv9, "style", () => ({
						marginBottom: 4,
						color: colors().foreground,
						fontSize: interfaceSize() - 1,
						fontWeight: 600
					}));
					const __nsh_hv10 = text("Что нового в версии ");
					append(__nsh_hv9, __nsh_hv10);
					insert(__nsh_hv9, () => foundUpdate()?.version);
					const __nsh_hv11 = element("text");
					bindProp(__nsh_hv11, "style", () => ({
						color: colors().muted,
						fontSize: interfaceSize() - 1,
						lineHeight: interfaceSize() + 4
					}));
					insert(__nsh_hv11, () => notesText(foundUpdate()?.notes));
					append(__nsh_hv8, __nsh_hv9);
					append(__nsh_hv8, __nsh_hv11);
					return __nsh_hv8;
				})() : null
			];
		}
	});
}

//#endregion
//#region update-nsh.ts
function nshUpdatePorts(command, source) {
	return {
		version: () => shellInfo().version ?? null,
		build: () => shellInfo().build ?? null,
		commit: source?.commit ?? (() => null),
		commitTime: source?.commitTime ?? (() => null),
		check: async (channel) => {
			const update = channel === "beta" ? await checkForUpdate(channelArguments(channel)) : await checkForUpdate();
			if (!update) return null;
			return {
				version: update.version,
				notes: update.notes ?? null,
				url: update.url,
				canInstall: update.canInstall
			};
		},
		download: (onProgress) => downloadUpdate((progress) => onProgress(progress.received, progress.total ?? null)),
		installOnQuit: () => installOnQuit(),
		quit: (relaunch) => command("app.quit", { relaunch }),
		open: (url) => {
			openUrl(url);
		}
	};
}

//#endregion
//#region update-notice.tsx
function UpdateNotice(props) {
	const colors = props.colors;
	const model = () => noticeModel();
	if (!model()) return null;
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "testID", "update-notice");
		prop(__nsh_hv0, "accessibilityLiveRegion", "polite");
		prop(__nsh_hv0, "class", "absolute");
		bindProp(__nsh_hv0, "style", () => ({
			right: 8 + 8,
			bottom: 8 + 8,
			width: 340,
			zIndex: 30,
			borderRadius: 14,
			borderWidth: 1,
			borderColor: colors.border,
			backgroundColor: colors.card,
			paddingLeft: 12,
			paddingRight: 6,
			paddingTop: 8,
			paddingBottom: 8
		}));
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "flex-row items-center");
		prop(__nsh_hv1, "style", { gap: 8 });
		const __nsh_hv2 = element("text");
		prop(__nsh_hv2, "class", "flex-1");
		bindProp(__nsh_hv2, "style", () => ({
			color: model()?.busy ? colors.muted : colors.foreground,
			fontSize: interfaceSize() - 1,
			fontWeight: 500
		}));
		insert(__nsh_hv2, () => model()?.text);
		const __nsh_hv5 = element("view");
		prop(__nsh_hv5, "role", "button");
		prop(__nsh_hv5, "accessibilityLabel", "Скрыть уведомление");
		prop(__nsh_hv5, "onPress", dismissUpdateNotice);
		bindProp(__nsh_hv5, "hoverStyle", () => ({ backgroundColor: colorAlpha(colors.foreground, .08) }));
		prop(__nsh_hv5, "style", {
			padding: 5,
			borderRadius: 6,
			cursor: "pointer"
		});
		insert(__nsh_hv5, component(Glyph, {
			name: "close",
			size: 12,
			get color() {
				return colors.muted;
			}
		}));
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv5);
		insert(__nsh_hv1, component(Glyph, {
			get name() {
				return model()?.ready ? "check" : "download";
			},
			size: 16,
			get color() {
				return model()?.busy ? colors.muted : colors.accent;
			}
		}), __nsh_hv2);
		insert(__nsh_hv1, () => model()?.action ? (() => {
			const __nsh_hv3 = element("view");
			prop(__nsh_hv3, "role", "button");
			bindProp(__nsh_hv3, "accessibilityLabel", () => model()?.action ?? "");
			prop(__nsh_hv3, "onPress", () => void runUpdateAction(props.ports));
			bindProp(__nsh_hv3, "hoverStyle", () => ({ backgroundColor: colorAlpha(colors.accent, .18) }));
			bindProp(__nsh_hv3, "style", () => ({
				paddingHorizontal: 10,
				paddingVertical: 5,
				borderRadius: 8,
				backgroundColor: colorAlpha(colors.accent, .12),
				cursor: "pointer"
			}));
			const __nsh_hv4 = element("text");
			bindProp(__nsh_hv4, "style", () => ({
				color: colors.accent,
				fontSize: interfaceSize() - 1,
				fontWeight: 600
			}));
			insert(__nsh_hv4, () => model()?.action);
			append(__nsh_hv3, __nsh_hv4);
			return __nsh_hv3;
		})() : null, __nsh_hv5);
		append(__nsh_hv0, __nsh_hv1);
		return __nsh_hv0;
	})();
}

//#endregion
//#region game-library-utils.ts
function visibleGameCards(cards, query) {
	const search = query.trim().toLocaleLowerCase();
	return cards.filter((card) => !card.hidden && (!search || card.title.toLocaleLowerCase().includes(search) || card.exePath.toLocaleLowerCase().includes(search)));
}
function pathKey(path) {
	return path.replaceAll("/", "\\").toLocaleLowerCase();
}
function guessTitle(path) {
	return (path.split(/[\\/]/).pop() ?? path).replace(/\.(exe|lnk)$/i, "").replaceAll(/[._-]+/g, " ").trim();
}
function isGameCard(value) {
	if (!value || typeof value !== "object") return false;
	const card = value;
	return typeof card.id === "string" && typeof card.title === "string" && typeof card.exePath === "string" && !!card.exePath;
}
function isCandidate(value) {
	if (!value || typeof value !== "object") return false;
	const game = value;
	return typeof game.title === "string" && typeof game.exePath === "string" && !!game.exePath && typeof game.source === "string";
}
function isScanProgress(value) {
	if (!value || typeof value !== "object") return false;
	const progress = value;
	return [
		"steam",
		"epic",
		"gog"
	].includes(progress.provider ?? "") && [
		"scanning",
		"complete",
		"error"
	].includes(progress.phase ?? "") && typeof progress.completed === "number" && typeof progress.total === "number" && typeof progress.found === "number";
}
function providerLabel(provider) {
	if (provider === "steam") return "Steam";
	if (provider === "epic") return "Epic Games";
	if (provider === "gog") return "GOG";
	if (provider === "Engine") return "Engine";
	return "Источник";
}

//#endregion
//#region game-library-metadata.ts
const metadataChoices = signal(null);
function receiveMetadata(value, cards) {
	if (!value || typeof value !== "object") return;
	const event = value;
	if (typeof event.exePath !== "string" || !event.result || typeof event.result !== "object") return;
	const exePath = event.exePath;
	const result = event.result;
	if (result.status !== "ambiguous" || !Array.isArray(result.candidates)) {
		if (metadataChoices()?.exePath === exePath) metadataChoices.set(null);
		return;
	}
	const item = cards.find((card) => card.exePath.toLowerCase() === exePath.toLowerCase());
	const candidates = result.candidates.filter((entry) => !!entry && typeof entry === "object" && typeof entry.provider === "string" && typeof entry.providerId === "string" && typeof entry.name === "string");
	metadataChoices.set({
		exePath,
		title: item?.title ?? guessTitle(exePath),
		candidates
	});
}
function chooseMetadata(choice, sendCommand) {
	const pending = metadataChoices();
	if (!pending) return;
	sendCommand?.("games.metadata.choose", {
		exePath: pending.exePath,
		title: pending.title,
		provider: choice.provider,
		providerId: choice.providerId
	});
	metadataChoices.set(null);
}
function setImage(exePath, source, sendCommand) {
	sendCommand?.("games.metadata.set-image", {
		exePath,
		source
	});
}

//#endregion
//#region game-library.ts
const legacyCardsKey = "mundus.atlas.games.v1";
const cards = signal([]);
const candidates = signal([]);
const libraryState = signal("loading");
const scanState = signal("idle");
const scanProgress = signal(null);
const scanError = signal("");
const scanWarning = signal("");
const importError = signal("");
const error = signal("");
const addOpen = signal(false);
const deck = signal([]);
const deckTotal = signal(0);
const deckAdded = signal(0);
const deckSkipped = signal(0);
const reviewDone = signal(false);
let sendCommand;
let loadRequested = false;
let migrationRequested = false;
const LIBRARY_TIMEOUT_MS = 8e3;
let libraryTimer;
function stopLibraryTimer() {
	if (libraryTimer === void 0) return;
	clearTimeout(libraryTimer);
	libraryTimer = void 0;
}
function askLibrary() {
	if (!sendCommand) return;
	sendCommand("games.load");
	stopLibraryTimer();
	libraryTimer = setTimeout(() => {
		libraryTimer = void 0;
		if (libraryState() !== "loading") return;
		libraryState.set("error");
		error.set("Engine не ответил на запрос библиотеки игр");
	}, LIBRARY_TIMEOUT_MS);
}
function readJson(raw, fallback) {
	if (!raw) return fallback;
	try {
		return JSON.parse(raw);
	} catch {
		return fallback;
	}
}
function migrateLegacyCards() {
	if (migrationRequested) return;
	migrationRequested = true;
	Storage.getItem(legacyCardsKey).then((raw) => {
		const legacy = readJson(raw, []).filter(isGameCard);
		if (legacy.length) sendCommand?.("games.import-legacy", { candidates: legacy });
	});
}
function bindCommand(command) {
	sendCommand = command;
	if (!loadRequested) {
		loadRequested = true;
		askLibrary();
	}
}
function reloadLibrary() {
	error.set("");
	libraryState.set("loading");
	askLibrary();
}
function startDiscovery() {
	candidates.set([]);
	deck.set([]);
	deckTotal.set(0);
	deckAdded.set(0);
	deckSkipped.set(0);
	reviewDone.set(false);
	scanError.set("");
	scanWarning.set("");
	importError.set("");
	if (!sendCommand) {
		scanState.set("error");
		scanError.set("Engine недоступен");
		reviewDone.set(true);
		return;
	}
	scanProgress.set({
		provider: "steam",
		phase: "scanning",
		completed: 0,
		total: 3,
		found: 0
	});
	scanState.set("scanning");
	sendCommand("games.discover");
}
function openAddDialog() {
	addOpen.set(true);
	if (!deck().length) {
		deckTotal.set(0);
		reviewDone.set(false);
	}
}
function startDeck() {
	const items = availableCandidates();
	deck.set(items);
	deckTotal.set(items.length);
	deckAdded.set(0);
	deckSkipped.set(0);
}
function decideDeck(accept) {
	const card = deck()[0];
	if (!card) return;
	deck.set(deck().slice(1));
	if (accept) {
		deckAdded.set(deckAdded() + 1);
		importGames([card]);
	} else deckSkipped.set(deckSkipped() + 1);
}
function beginManualAdd() {
	importError.set("");
}
function importGames(selected) {
	if (!selected.length) return;
	if (!sendCommand) {
		importError.set("Engine недоступен");
		return;
	}
	importError.set("");
	sendCommand("games.import", { candidates: selected });
}
function availableCandidates() {
	const known = new Set(cards().map((card) => pathKey(card.exePath)));
	return candidates().filter((candidate) => !known.has(pathKey(candidate.exePath)));
}
const pendingAdd = signal(null);
const launchError = signal("");
let confirmFromPicker = false;
function beginConfirm(path, source = "manual", fromPicker = true) {
	importError.set("");
	confirmFromPicker = fromPicker;
	addOpen.set(false);
	pendingAdd.set({
		path,
		title: guessTitle(path),
		source
	});
}
function editPendingTitle(title) {
	const pending = pendingAdd();
	if (pending) pendingAdd.set({
		...pending,
		title
	});
}
function cancelConfirm() {
	pendingAdd.set(null);
	if (confirmFromPicker) addOpen.set(true);
}
function confirmAdd() {
	const pending = pendingAdd();
	if (!pending) return;
	pendingAdd.set(null);
	importGames([{
		title: pending.title.trim() || guessTitle(pending.path),
		exePath: pending.path,
		installDir: "",
		source: pending.source
	}]);
}
function receiveLaunch(value) {
	const result = value && typeof value === "object" ? value : {};
	launchError.set(result.ok === true ? "" : String(result.error ?? "Не удалось запустить игру"));
}
function readableError(raw) {
	if (raw.includes("unknown variant `canonical.game")) return "Engine не поддерживает библиотеку игр: в нём нет операций canonical.game.*";
	return raw.length <= 160 ? raw : `${raw.slice(0, 157)}…`;
}
function receiveLibrary(value) {
	stopLibraryTimer();
	if (!Array.isArray(value)) {
		const message = value && typeof value === "object" ? String(value.error ?? "Не удалось загрузить библиотеку игр") : "Не удалось загрузить библиотеку игр";
		libraryState.set("error");
		error.set(readableError(message));
		return;
	}
	cards.set(value.filter(isGameCard));
	libraryState.set("ready");
	error.set("");
	migrateLegacyCards();
}
function receiveDiscovery(value) {
	if (value && typeof value === "object" && "progress" in value) {
		const progress = value.progress;
		if (isScanProgress(progress)) {
			LayoutAnimation.configureNext({
				duration: 500,
				update: {
					type: "easeOut",
					duration: 500
				}
			});
			scanProgress.set(progress);
		}
		return;
	}
	const response = value && typeof value === "object" ? value : {};
	const items = Array.isArray(value) ? value : Array.isArray(response.candidates) ? response.candidates : null;
	if (!items) {
		scanState.set("error");
		scanError.set(String(response.error ?? "Не удалось проверить библиотеки игр"));
		reviewDone.set(true);
		return;
	}
	const found = items.filter(isCandidate);
	LayoutAnimation.configureNext({
		duration: 500,
		create: {
			type: "easeOut",
			property: "opacity",
			duration: 500
		},
		update: {
			type: "easeOut",
			duration: 500
		},
		delete: {
			type: "easeOut",
			property: "opacity",
			duration: 500
		}
	});
	const failures = Array.isArray(response.errors) ? response.errors.map((entry) => {
		const failure = entry && typeof entry === "object" ? entry : {};
		return `${providerLabel(failure.provider)}: ${String(failure.message ?? "ошибка")}`;
	}) : [];
	candidates.set(found);
	scanProgress.set({
		provider: "gog",
		phase: "complete",
		completed: 3,
		total: 3,
		found: found.length
	});
	if ((response.fatal === true || failures.length === 3) && found.length === 0) {
		scanState.set("error");
		scanError.set(failures.join(" · "));
		scanWarning.set("");
	} else {
		scanState.set("ready");
		scanError.set("");
		scanWarning.set(failures.length ? `Не все библиотеки проверены: ${failures.join(" · ")}` : "");
		startDeck();
	}
	reviewDone.set(true);
}
function receiveImport(value) {
	const result = value && typeof value === "object" ? value : {};
	if (result.ok === true) {
		importError.set("");
		if (result.legacy === true) Storage.setItem(legacyCardsKey, "[]");
		else if (!deckTotal()) addOpen.set(false);
	} else {
		importError.set(String(result.error ?? "Не удалось добавить игру в Engine"));
		if (!result.legacy && !deckTotal()) addOpen.set(true);
	}
}
const gameLibrary = {
	cards,
	candidates,
	libraryState,
	scanState,
	scanProgress,
	scanError,
	scanWarning,
	importError,
	error,
	addOpen,
	metadataChoices,
	receiveMetadata: (value) => receiveMetadata(value, cards()),
	chooseMetadata: (choice) => chooseMetadata(choice, sendCommand),
	setImage: (exePath, source) => setImage(exePath, source, sendCommand),
	deck,
	deckTotal,
	deckAdded,
	deckSkipped,
	reviewDone,
	bindCommand,
	openAddDialog,
	scanAutomatically: startDiscovery,
	beginManualAdd,
	closeAddDialog: () => addOpen.set(false),
	decideDeck,
	importGames,
	receiveLaunch,
	pendingAdd,
	launchError,
	beginConfirm,
	editPendingTitle,
	cancelConfirm,
	confirmAdd,
	receiveLibrary,
	reloadLibrary,
	receiveDiscovery,
	receiveImport
};

//#endregion
//#region modal.tsx
function Modal(props) {
	const closeIcon = props.closeIcon ?? true;
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "inset-0 items-center justify-center px-6");
		prop(__nsh_hv0, "style", {
			position: "fixed",
			zIndex: 30
		});
		const __nsh_hv1 = element("view");
		bindProp(__nsh_hv1, "onPress", () => props.onDismiss);
		prop(__nsh_hv1, "accessibilityLabel", "Закрыть диалог");
		prop(__nsh_hv1, "role", "button");
		prop(__nsh_hv1, "class", "absolute inset-0");
		bindProp(__nsh_hv1, "style", () => ({ backgroundColor: props.colors.background + "F0" }));
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "z-10 flex-col rounded-[16px] border");
		bindProp(__nsh_hv2, "style", () => ({
			width: props.width ?? 420,
			borderColor: props.colors.border,
			backgroundColor: props.colors.card,
			boxShadow: "0 12px 32px rgba(0,0,0,0.28)"
		}));
		prop(__nsh_hv2, "role", "none");
		const __nsh_hv11 = element("view");
		prop(__nsh_hv11, "class", "w-full px-5 pb-5");
		insert(__nsh_hv11, () => props.children);
		append(__nsh_hv2, __nsh_hv11);
		insert(__nsh_hv2, () => (props.title || props.onBack) && (() => {
			const __nsh_hv3 = element("view");
			prop(__nsh_hv3, "class", "w-full flex-row items-center px-5 pb-3 pt-5");
			prop(__nsh_hv3, "style", { gap: 6 });
			insert(__nsh_hv3, [
				() => closeIcon && (() => {
					const __nsh_hv4 = element("view");
					bindProp(__nsh_hv4, "onPress", () => props.onDismiss);
					prop(__nsh_hv4, "role", "button");
					prop(__nsh_hv4, "accessibilityLabel", "Закрыть карточку");
					prop(__nsh_hv4, "class", "h-6 w-6 items-center justify-center rounded-md");
					prop(__nsh_hv4, "style", { marginLeft: -6 });
					bindProp(__nsh_hv4, "hoverStyle", () => ({ backgroundColor: props.colors.background }));
					const __nsh_hv5 = element("text");
					prop(__nsh_hv5, "class", "text-[15px]");
					bindProp(__nsh_hv5, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv6 = text("✕");
					append(__nsh_hv5, __nsh_hv6);
					append(__nsh_hv4, __nsh_hv5);
					return __nsh_hv4;
				})(),
				() => props.onBack && (() => {
					const __nsh_hv7 = element("view");
					bindProp(__nsh_hv7, "onPress", () => props.onBack);
					prop(__nsh_hv7, "role", "button");
					prop(__nsh_hv7, "accessibilityLabel", "Шаг назад");
					prop(__nsh_hv7, "class", "h-6 w-6 items-center justify-center rounded-md");
					bindProp(__nsh_hv7, "hoverStyle", () => ({ backgroundColor: props.colors.background }));
					const __nsh_hv8 = element("text");
					prop(__nsh_hv8, "class", "text-[16px]");
					bindProp(__nsh_hv8, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv9 = text("←");
					append(__nsh_hv8, __nsh_hv9);
					append(__nsh_hv7, __nsh_hv8);
					return __nsh_hv7;
				})(),
				() => !!props.title && (() => {
					const __nsh_hv10 = element("text");
					prop(__nsh_hv10, "class", "flex-1 text-[16px] font-semibold");
					bindProp(__nsh_hv10, "style", () => ({ color: props.colors.foreground }));
					insert(__nsh_hv10, () => props.title);
					return __nsh_hv10;
				})()
			]);
			return __nsh_hv3;
		})(), __nsh_hv11);
		insert(__nsh_hv2, () => props.footer && (() => {
			const __nsh_hv12 = element("view");
			prop(__nsh_hv12, "class", "flex-row items-center justify-between border-t px-5 py-3");
			bindProp(__nsh_hv12, "style", () => ({
				borderColor: props.colors.border,
				gap: 12
			}));
			insert(__nsh_hv12, () => props.footer);
			return __nsh_hv12;
		})());
		append(__nsh_hv0, __nsh_hv1);
		append(__nsh_hv0, __nsh_hv2);
		return __nsh_hv0;
	})();
}
function ModalGhost(props) {
	return component(Button, {
		get label() {
			return props.label;
		},
		get colors() {
			return props.colors;
		},
		get onPress() {
			return props.onPress;
		},
		get className() {
			return `border-0 px-0 py-0 ${props.className ?? ""}`;
		},
		style: {
			backgroundColor: "transparent",
			borderColor: "transparent"
		},
		get hoverStyle() {
			return { backgroundColor: props.colors.background };
		}
	});
}
function ModalPrimary(props) {
	return component(Button, {
		get label() {
			return props.label;
		},
		get colors() {
			return props.colors;
		},
		get onPress() {
			return props.onPress;
		},
		selected: true,
		primary: true,
		get className() {
			return `h-9 items-center justify-center px-3 py-0 ${props.className ?? ""}`;
		},
		get style() {
			return {
				backgroundColor: props.colors.accent,
				borderColor: "transparent"
			};
		},
		hoverStyle: { opacity: .88 },
		get textColor() {
			return props.colors.background;
		}
	});
}

//#endregion
//#region games-add.tsx
const DIALOG_WIDTH = 460;
function runAfterPress(run) {
	setTimeout(run, 0);
}
function providerName(provider) {
	return provider === "steam" ? "Steam" : provider === "epic" ? "Epic Games" : "GOG";
}
function scanStage() {
	const progress = gameLibrary.scanProgress();
	if (!progress) return "Подключаемся к Engine…";
	if (progress.aggregate) return `Проверены все библиотеки · найдено ${progress.found}`;
	const provider = providerName(progress.provider);
	if (progress.phase === "complete") return `${provider}: найдено ${progress.providerFound ?? 0}`;
	if (progress.phase === "error") return `${provider}: не удалось проверить`;
	return `Проверяем ${provider} (${Math.min(progress.completed + 1, progress.total)} из ${progress.total})…`;
}
function scanPercent() {
	const progress = gameLibrary.scanProgress();
	return progress ? Math.max(7, Math.round(progress.completed / progress.total * 100)) : 7;
}
function Action(props) {
	return (() => {
		const __nsh_hv0 = element("view");
		bindProp(__nsh_hv0, "onPress", () => props.onPress);
		prop(__nsh_hv0, "role", "button");
		bindProp(__nsh_hv0, "accessibilityLabel", () => props.title);
		prop(__nsh_hv0, "class", "flex-row items-center rounded-[10px] px-2 py-2");
		prop(__nsh_hv0, "style", { gap: 12 });
		bindProp(__nsh_hv0, "hoverStyle", () => ({ backgroundColor: props.colors.background }));
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "h-9 w-9 shrink-0 items-center justify-center rounded-[10px]");
		bindProp(__nsh_hv1, "style", () => ({ backgroundColor: props.colors.background }));
		insert(__nsh_hv1, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: 18,
			get color() {
				return props.colors.foreground;
			}
		}));
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "min-w-0 flex-1");
		const __nsh_hv3 = element("text");
		prop(__nsh_hv3, "class", "text-[15px]");
		bindProp(__nsh_hv3, "style", () => ({ color: props.colors.foreground }));
		insert(__nsh_hv3, () => props.title);
		const __nsh_hv4 = element("text");
		prop(__nsh_hv4, "class", "text-[13px]");
		bindProp(__nsh_hv4, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv4, () => props.hint);
		append(__nsh_hv2, __nsh_hv3);
		append(__nsh_hv2, __nsh_hv4);
		append(__nsh_hv0, __nsh_hv1);
		append(__nsh_hv0, __nsh_hv2);
		return __nsh_hv0;
	})();
}
let decisionPending = false;
function decide(accept) {
	if (decisionPending) return;
	decisionPending = true;
	LayoutAnimation.configureNext({
		duration: 500,
		create: {
			type: "easeOut",
			property: "opacity",
			duration: 500
		},
		update: {
			type: "easeOut",
			duration: 500
		},
		delete: {
			type: "easeOut",
			property: "opacity",
			duration: 500
		}
	});
	gameLibrary.decideDeck(accept);
	setTimeout(() => {
		decisionPending = false;
	}, 500);
}
function ReviewCard(props) {
	const initial = () => (gameLibrary.deck()[0]?.title ?? "?").trim().charAt(0).toLocaleUpperCase();
	return (() => {
		const __nsh_hv5 = element("view");
		prop(__nsh_hv5, "class", "w-full");
		const __nsh_hv6 = element("view");
		prop(__nsh_hv6, "testID", "game-review-card");
		prop(__nsh_hv6, "class", "w-full overflow-hidden rounded-[14px] border");
		bindProp(__nsh_hv6, "style", () => ({
			borderColor: props.colors.border,
			backgroundColor: props.colors.background
		}));
		const __nsh_hv7 = element("view");
		prop(__nsh_hv7, "class", "h-[190px] items-center justify-center overflow-hidden px-7");
		bindProp(__nsh_hv7, "style", () => ({ backgroundColor: props.colors.card }));
		const __nsh_hv8 = element("text");
		prop(__nsh_hv8, "class", "absolute text-[160px] font-semibold");
		bindProp(__nsh_hv8, "style", () => ({
			color: props.colors.foreground,
			opacity: .05,
			left: 6,
			top: -22
		}));
		insert(__nsh_hv8, () => initial());
		const __nsh_hv9 = element("text");
		prop(__nsh_hv9, "class", "text-center text-[20px] font-semibold");
		bindProp(__nsh_hv9, "style", () => ({ color: props.colors.foreground }));
		insert(__nsh_hv9, () => gameLibrary.deck()[0]?.title);
		append(__nsh_hv7, __nsh_hv8);
		append(__nsh_hv7, __nsh_hv9);
		const __nsh_hv10 = element("view");
		prop(__nsh_hv10, "class", "flex-row items-center border-t px-4 py-3");
		bindProp(__nsh_hv10, "style", () => ({
			borderColor: props.colors.border,
			gap: 10
		}));
		const __nsh_hv11 = element("text");
		prop(__nsh_hv11, "class", "min-w-0 flex-1 text-[13px]");
		bindProp(__nsh_hv11, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv11, () => gameLibrary.deck()[0]?.exePath);
		const __nsh_hv12 = element("text");
		prop(__nsh_hv12, "class", "shrink-0 text-[13px]");
		bindProp(__nsh_hv12, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv12, () => `${gameLibrary.deckTotal() - gameLibrary.deck().length + 1} из ${gameLibrary.deckTotal()}`);
		append(__nsh_hv10, __nsh_hv11);
		append(__nsh_hv10, __nsh_hv12);
		append(__nsh_hv6, __nsh_hv7);
		append(__nsh_hv6, __nsh_hv10);
		const __nsh_hv13 = element("view");
		prop(__nsh_hv13, "class", "mt-3 flex-row");
		prop(__nsh_hv13, "style", { gap: 10 });
		const __nsh_hv14 = element("view");
		prop(__nsh_hv14, "onPress", () => decide(false));
		prop(__nsh_hv14, "role", "button");
		prop(__nsh_hv14, "accessibilityLabel", "Пропустить игру");
		prop(__nsh_hv14, "class", "h-10 flex-1 flex-row items-center justify-center rounded-[10px] border");
		bindProp(__nsh_hv14, "style", () => ({
			gap: 8,
			backgroundColor: props.colors.background,
			borderColor: props.colors.border
		}));
		prop(__nsh_hv14, "hoverStyle", { opacity: .88 });
		const __nsh_hv15 = element("text");
		prop(__nsh_hv15, "class", "text-[15px]");
		bindProp(__nsh_hv15, "style", () => ({ color: props.colors.foreground }));
		const __nsh_hv16 = text("Пропустить");
		append(__nsh_hv15, __nsh_hv16);
		append(__nsh_hv14, __nsh_hv15);
		insert(__nsh_hv14, component(Glyph, {
			name: "close",
			size: 15,
			get color() {
				return props.colors.muted;
			}
		}), __nsh_hv15);
		const __nsh_hv17 = element("view");
		prop(__nsh_hv17, "onPress", () => decide(true));
		prop(__nsh_hv17, "role", "button");
		prop(__nsh_hv17, "accessibilityLabel", "Добавить игру в библиотеку");
		prop(__nsh_hv17, "class", "h-10 flex-1 flex-row items-center justify-center rounded-[10px]");
		bindProp(__nsh_hv17, "style", () => ({
			gap: 8,
			backgroundColor: props.colors.accent
		}));
		prop(__nsh_hv17, "hoverStyle", { opacity: .88 });
		const __nsh_hv18 = element("text");
		prop(__nsh_hv18, "class", "text-[15px]");
		bindProp(__nsh_hv18, "style", () => ({ color: props.colors.background }));
		const __nsh_hv19 = text("Добавить");
		append(__nsh_hv18, __nsh_hv19);
		append(__nsh_hv17, __nsh_hv18);
		insert(__nsh_hv17, component(Glyph, {
			name: "check",
			size: 15,
			get color() {
				return props.colors.background;
			}
		}), __nsh_hv18);
		append(__nsh_hv13, __nsh_hv14);
		append(__nsh_hv13, __nsh_hv17);
		append(__nsh_hv5, __nsh_hv6);
		append(__nsh_hv5, __nsh_hv13);
		return __nsh_hv5;
	})();
}
function ReviewSummary(props) {
	const reviewed = () => gameLibrary.deckTotal() > 0;
	const failed = () => !reviewed() && gameLibrary.scanState() === "error";
	const headline = () => reviewed() ? `Добавлено ${gameLibrary.deckAdded()} · пропущено ${gameLibrary.deckSkipped()}` : failed() ? "Не удалось проверить библиотеки" : gameLibrary.candidates().length ? "Новых игр нет" : "Ничего не нашлось";
	const detail = () => {
		if (reviewed()) return gameLibrary.importError() || gameLibrary.scanWarning() || "Игры из списка можно запустить в любой момент";
		if (failed()) return gameLibrary.scanError();
		if (gameLibrary.candidates().length) return `Все ${gameLibrary.candidates().length} найденных игр уже в библиотеке`;
		return "Автоматический поиск не нашёл игр";
	};
	return (() => {
		const __nsh_hv20 = element("view");
		prop(__nsh_hv20, "class", "w-full items-center py-2");
		const __nsh_hv21 = element("view");
		prop(__nsh_hv21, "class", "h-11 w-11 items-center justify-center rounded-full");
		bindProp(__nsh_hv21, "style", () => ({ backgroundColor: props.colors.background }));
		insert(__nsh_hv21, component(Glyph, {
			get name() {
				return failed() ? "close" : "check";
			},
			size: 20,
			get color() {
				return failed() ? props.colors.muted : props.colors.accent;
			}
		}));
		const __nsh_hv22 = element("text");
		prop(__nsh_hv22, "class", "mt-3 text-center text-[16px]");
		bindProp(__nsh_hv22, "style", () => ({ color: props.colors.foreground }));
		insert(__nsh_hv22, () => headline());
		const __nsh_hv23 = element("text");
		prop(__nsh_hv23, "class", "mt-1 text-center text-[14px]");
		bindProp(__nsh_hv23, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv23, () => detail());
		const __nsh_hv24 = element("view");
		prop(__nsh_hv24, "class", "mt-4 flex-row self-stretch");
		prop(__nsh_hv24, "style", { gap: 10 });
		const __nsh_hv28 = element("view");
		bindProp(__nsh_hv28, "onPress", () => gameLibrary.closeAddDialog);
		prop(__nsh_hv28, "role", "button");
		prop(__nsh_hv28, "accessibilityLabel", "Готово");
		prop(__nsh_hv28, "class", "h-9 flex-1 items-center justify-center rounded-[10px]");
		bindProp(__nsh_hv28, "style", () => ({ backgroundColor: props.colors.accent }));
		prop(__nsh_hv28, "hoverStyle", { opacity: .88 });
		const __nsh_hv29 = element("text");
		prop(__nsh_hv29, "class", "text-[15px]");
		bindProp(__nsh_hv29, "style", () => ({ color: props.colors.background }));
		const __nsh_hv30 = text("Готово");
		append(__nsh_hv29, __nsh_hv30);
		append(__nsh_hv28, __nsh_hv29);
		append(__nsh_hv24, __nsh_hv28);
		insert(__nsh_hv24, () => failed() && (() => {
			const __nsh_hv25 = element("view");
			bindProp(__nsh_hv25, "onPress", () => gameLibrary.scanAutomatically);
			prop(__nsh_hv25, "role", "button");
			prop(__nsh_hv25, "accessibilityLabel", "Повторить поиск");
			prop(__nsh_hv25, "class", "h-9 flex-1 items-center justify-center rounded-[10px] border");
			bindProp(__nsh_hv25, "style", () => ({
				backgroundColor: props.colors.background,
				borderColor: props.colors.border
			}));
			prop(__nsh_hv25, "hoverStyle", { opacity: .88 });
			const __nsh_hv26 = element("text");
			prop(__nsh_hv26, "class", "text-[15px]");
			bindProp(__nsh_hv26, "style", () => ({ color: props.colors.foreground }));
			const __nsh_hv27 = text("Повторить");
			append(__nsh_hv26, __nsh_hv27);
			append(__nsh_hv25, __nsh_hv26);
			return __nsh_hv25;
		})(), __nsh_hv28);
		append(__nsh_hv20, __nsh_hv21);
		append(__nsh_hv20, __nsh_hv22);
		append(__nsh_hv20, __nsh_hv23);
		append(__nsh_hv20, __nsh_hv24);
		return __nsh_hv20;
	})();
}
function ScanPanel(props) {
	return (() => {
		const __nsh_hv31 = element("view");
		prop(__nsh_hv31, "class", "w-full rounded-[12px] p-4");
		bindProp(__nsh_hv31, "style", () => ({ backgroundColor: props.colors.background }));
		const __nsh_hv32 = element("view");
		prop(__nsh_hv32, "class", "flex-row items-center justify-between");
		const __nsh_hv33 = element("text");
		prop(__nsh_hv33, "class", "text-[15px]");
		bindProp(__nsh_hv33, "style", () => ({ color: props.colors.foreground }));
		insert(__nsh_hv33, () => scanStage());
		const __nsh_hv34 = element("text");
		prop(__nsh_hv34, "class", "text-[13px]");
		bindProp(__nsh_hv34, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv34, () => `${gameLibrary.scanProgress()?.found ?? 0} игр`);
		append(__nsh_hv32, __nsh_hv33);
		append(__nsh_hv32, __nsh_hv34);
		const __nsh_hv35 = element("view");
		prop(__nsh_hv35, "class", "mt-3 h-1 overflow-hidden rounded");
		bindProp(__nsh_hv35, "style", () => ({ backgroundColor: props.colors.border }));
		const __nsh_hv36 = element("view");
		prop(__nsh_hv36, "class", "h-full rounded");
		bindProp(__nsh_hv36, "style", () => ({
			width: `${scanPercent()}%`,
			backgroundColor: props.colors.accent
		}));
		append(__nsh_hv35, __nsh_hv36);
		const __nsh_hv37 = element("text");
		prop(__nsh_hv37, "class", "mt-3 text-[13px]");
		bindProp(__nsh_hv37, "style", () => ({ color: props.colors.muted }));
		const __nsh_hv38 = text("Дальше покажем найденное по одной игре — добавить или пропустить");
		append(__nsh_hv37, __nsh_hv38);
		append(__nsh_hv31, __nsh_hv32);
		append(__nsh_hv31, __nsh_hv35);
		append(__nsh_hv31, __nsh_hv37);
		return __nsh_hv31;
	})();
}
function reviewing() {
	return gameLibrary.scanState() !== "scanning" && gameLibrary.deck().length > 0;
}
function settled() {
	return gameLibrary.reviewDone() && gameLibrary.deck().length === 0;
}
function menuHint() {
	if (gameLibrary.scanState() === "error") return gameLibrary.scanError();
	return gameLibrary.importError();
}
function AddGamesDialog(props) {
	return component(Modal, {
		title: "Добавить игры",
		get colors() {
			return props.colors;
		},
		get onDismiss() {
			return gameLibrary.closeAddDialog;
		},
		width: DIALOG_WIDTH,
		get children() {
			return gameLibrary.scanState() === "scanning" ? component(ScanPanel, { get colors() {
				return props.colors;
			} }) : reviewing() ? component(ReviewCard, { get colors() {
				return props.colors;
			} }) : settled() ? component(ReviewSummary, { get colors() {
				return props.colors;
			} }) : (() => {
				const __nsh_hv39 = element("view");
				prop(__nsh_hv39, "class", "w-full");
				insert(__nsh_hv39, [
					component(Action, {
						get colors() {
							return props.colors;
						},
						icon: "search",
						title: "Найти автоматически",
						hint: "Поиск установленных игр",
						get onPress() {
							return gameLibrary.scanAutomatically;
						}
					}),
					component(Action, {
						get colors() {
							return props.colors;
						},
						icon: "folder",
						title: "Просканировать папку",
						hint: "Выбрать exe из папки игры",
						onPress: () => {
							gameLibrary.beginManualAdd();
							runAfterPress(props.onBrowseFolder);
						}
					}),
					component(Action, {
						get colors() {
							return props.colors;
						},
						icon: "file",
						title: "Выбрать exe",
						hint: "Один файл",
						onPress: () => {
							gameLibrary.beginManualAdd();
							runAfterPress(props.onBrowse);
						}
					}),
					() => menuHint() ? (() => {
						const __nsh_hv40 = element("text");
						prop(__nsh_hv40, "class", "mt-2 px-2 text-[13px]");
						bindProp(__nsh_hv40, "style", () => ({ color: props.colors.muted }));
						insert(__nsh_hv40, () => menuHint());
						return __nsh_hv40;
					})() : null
				]);
				return __nsh_hv39;
			})();
		}
	});
}

//#endregion
//#region game-confirm.tsx
function sourceLabel(source) {
	if (source === "steam") return "Steam";
	if (source === "epic") return "Epic Games";
	if (source === "gog") return "GOG";
	if (source === "folder") return "Папка игры";
	return "Выбрано вручную";
}
function ConfirmGameDialog(props) {
	const pending = gameLibrary.pendingAdd();
	if (!pending) return (() => {
		return element("view");
	})();
	const footer = (() => {
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "flex-row items-center justify-between");
		prop(__nsh_hv1, "style", { gap: 8 });
		insert(__nsh_hv1, [component(Button, {
			label: "Назад",
			get colors() {
				return props.colors;
			},
			get onPress() {
				return gameLibrary.cancelConfirm;
			},
			className: "border-0 px-0 py-0",
			style: {
				backgroundColor: "transparent",
				borderColor: "transparent"
			}
		}), component(Button, {
			label: "Добавить",
			get colors() {
				return props.colors;
			},
			get onPress() {
				return gameLibrary.confirmAdd;
			},
			selected: true,
			className: "h-9 items-center justify-center px-3 py-0",
			get style() {
				return {
					backgroundColor: props.colors.accent,
					borderColor: "transparent"
				};
			},
			get textColor() {
				return props.colors.background;
			}
		})]);
		return __nsh_hv1;
	})();
	return component(Modal, {
		title: "Добавить игру",
		get colors() {
			return props.colors;
		},
		get onDismiss() {
			return gameLibrary.cancelConfirm;
		},
		get onBack() {
			return gameLibrary.cancelConfirm;
		},
		width: 460,
		footer,
		get children() {
			return [
				(() => {
					const __nsh_hv2 = element("text");
					prop(__nsh_hv2, "class", "mb-2 text-[14px]");
					bindProp(__nsh_hv2, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv3 = text("Поправь название, если угадалось неверно.");
					append(__nsh_hv2, __nsh_hv3);
					return __nsh_hv2;
				})(),
				(() => {
					const __nsh_hv4 = element("input");
					bindProp(__nsh_hv4, "value", () => pending.title);
					prop(__nsh_hv4, "onChange", (e) => gameLibrary.editPendingTitle(e.value));
					prop(__nsh_hv4, "accessibilityLabel", "Название игры");
					prop(__nsh_hv4, "class", "h-10 rounded-[10px] px-3 text-[15px]");
					bindProp(__nsh_hv4, "style", () => ({
						backgroundColor: props.colors.background,
						color: props.colors.foreground
					}));
					return __nsh_hv4;
				})(),
				(() => {
					const __nsh_hv5 = element("view");
					prop(__nsh_hv5, "class", "mt-3 rounded-[10px] p-3");
					bindProp(__nsh_hv5, "style", () => ({ backgroundColor: props.colors.background }));
					const __nsh_hv6 = element("text");
					prop(__nsh_hv6, "class", "text-[13px]");
					bindProp(__nsh_hv6, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv7 = text("Запускается");
					append(__nsh_hv6, __nsh_hv7);
					const __nsh_hv8 = element("text");
					prop(__nsh_hv8, "class", "mt-1 text-[14px]");
					bindProp(__nsh_hv8, "style", () => ({ color: props.colors.foreground }));
					insert(__nsh_hv8, () => pending.path);
					const __nsh_hv9 = element("text");
					prop(__nsh_hv9, "class", "mt-2 text-[13px]");
					bindProp(__nsh_hv9, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv10 = text("Источник · ");
					append(__nsh_hv9, __nsh_hv10);
					insert(__nsh_hv9, () => sourceLabel(pending.source));
					append(__nsh_hv5, __nsh_hv6);
					append(__nsh_hv5, __nsh_hv8);
					append(__nsh_hv5, __nsh_hv9);
					return __nsh_hv5;
				})(),
				(() => {
					const __nsh_hv11 = element("text");
					prop(__nsh_hv11, "class", "mt-3 text-[13px] leading-[17px]");
					bindProp(__nsh_hv11, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv12 = text("После добавления игра появится сразу; метаданные и горизонтальная обложка загрузятся в фоне. Если источники не найдут игру, её можно дополнить вручную.");
					append(__nsh_hv11, __nsh_hv12);
					return __nsh_hv11;
				})()
			];
		}
	});
}

//#endregion
//#region game-details.tsx
const imageSource = signal("");
function xml(text) {
	return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;");
}
function placeholder(title) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="430" viewBox="0 0 920 430"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#18212f"/><stop offset=".55" stop-color="#493a70"/><stop offset="1" stop-color="#a65951"/></linearGradient></defs><rect width="920" height="430" fill="url(#g)"/><circle cx="780" cy="80" r="240" fill="#fff" opacity=".06"/><text x="46" y="350" fill="#fff" font-family="sans-serif" font-size="42" font-weight="600">${xml(title.trim().slice(0, 42) || "Игра")}</text></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
function Artwork(props) {
	const height = props.height ?? 215;
	return (() => {
		const __nsh_hv0 = element("image");
		bindProp(__nsh_hv0, "src", () => props.path || placeholder(props.title));
		prop(__nsh_hv0, "style", {
			width: "100%",
			height
		});
		return __nsh_hv0;
	})();
}
function metadataStatus(card) {
	if (card.metadataStatus === "loading") return "Метаданные загружаются…";
	if (card.metadataStatus === "not-found") return "Источник не нашёл метаданные — можно добавить картинку вручную";
	if (card.metadataStatus === "error") return "Не удалось загрузить метаданные";
	return "";
}
function GameDetailsDialog(props) {
	const genres = props.card.genres?.join(" · ") || "Жанры неизвестны";
	const developers = props.card.developers?.join(" · ") || "неизвестен";
	const publishers = props.card.publishers?.join(" · ") || "неизвестен";
	const footer = (() => {
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "flex-row items-center justify-between");
		prop(__nsh_hv1, "style", { gap: 10 });
		const __nsh_hv2 = element("input");
		bindProp(__nsh_hv2, "value", () => imageSource());
		prop(__nsh_hv2, "onChange", (e) => imageSource.set(e.value));
		prop(__nsh_hv2, "placeholder", "URL или путь к картинке");
		prop(__nsh_hv2, "accessibilityLabel", "URL или путь к своей картинке");
		prop(__nsh_hv2, "class", "h-9 min-w-0 flex-1 rounded-lg px-3 text-[14px]");
		bindProp(__nsh_hv2, "style", () => ({
			backgroundColor: props.colors.background,
			color: props.colors.foreground
		}));
		append(__nsh_hv1, __nsh_hv2);
		insert(__nsh_hv1, component(Button, {
			label: "Сохранить",
			get colors() {
				return props.colors;
			},
			onPress: () => {
				const source = imageSource().trim();
				if (source) props.onSetImage(source);
			},
			className: "h-9 items-center justify-center px-3 py-0"
		}));
		return __nsh_hv1;
	})();
	return component(Modal, {
		get title() {
			return props.card.title;
		},
		get colors() {
			return props.colors;
		},
		get onDismiss() {
			return props.onClose;
		},
		width: 520,
		footer,
		get children() {
			return [
				component(Artwork, {
					get title() {
						return props.card.title;
					},
					get path() {
						return props.card.headerImagePath;
					}
				}),
				(() => {
					const __nsh_hv3 = element("text");
					prop(__nsh_hv3, "class", "mt-3 text-[14px]");
					bindProp(__nsh_hv3, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv4 = text("Разработчик: ");
					const __nsh_hv5 = text(" · издатель: ");
					append(__nsh_hv3, __nsh_hv4);
					append(__nsh_hv3, __nsh_hv5);
					insert(__nsh_hv3, developers, __nsh_hv5);
					insert(__nsh_hv3, publishers);
					return __nsh_hv3;
				})(),
				() => metadataStatus(props.card) && (() => {
					const __nsh_hv6 = element("text");
					prop(__nsh_hv6, "class", "mt-1 text-[13px]");
					bindProp(__nsh_hv6, "style", () => ({ color: props.colors.muted }));
					insert(__nsh_hv6, () => metadataStatus(props.card));
					return __nsh_hv6;
				})(),
				(() => {
					const __nsh_hv7 = element("text");
					prop(__nsh_hv7, "class", "mt-2 text-[14px]");
					bindProp(__nsh_hv7, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv8 = text(" ·");
					append(__nsh_hv7, __nsh_hv8);
					insert(__nsh_hv7, genres, __nsh_hv8);
					insert(__nsh_hv7, [" ", () => props.card.releaseDateText || props.card.released || "дата выхода неизвестна"]);
					return __nsh_hv7;
				})(),
				() => props.card.description && (() => {
					const __nsh_hv9 = element("text");
					prop(__nsh_hv9, "class", "mt-3 text-[14px] leading-[18px]");
					bindProp(__nsh_hv9, "style", () => ({ color: props.colors.foreground }));
					insert(__nsh_hv9, () => props.card.description);
					return __nsh_hv9;
				})(),
				(() => {
					const __nsh_hv10 = element("text");
					prop(__nsh_hv10, "class", "mt-3 text-[13px]");
					bindProp(__nsh_hv10, "style", () => ({ color: props.colors.muted }));
					const __nsh_hv11 = text("Можно вставить URL изображения или путь к локальному файлу.");
					append(__nsh_hv10, __nsh_hv11);
					return __nsh_hv10;
				})()
			];
		}
	});
}
function MetadataChoicesDialog(props) {
	return component(Modal, {
		get title() {
			return `Выбери версию игры: ${props.choices.title}`;
		},
		get colors() {
			return props.colors;
		},
		get onDismiss() {
			return props.onClose;
		},
		width: 520,
		get children() {
			return [(() => {
				const __nsh_hv12 = element("text");
				prop(__nsh_hv12, "class", "mb-3 text-[14px]");
				bindProp(__nsh_hv12, "style", () => ({ color: props.colors.muted }));
				const __nsh_hv13 = text("Нашлось несколько похожих игр. Выбор привяжет подходящие метаданные.");
				append(__nsh_hv12, __nsh_hv13);
				return __nsh_hv12;
			})(), (() => {
				const __nsh_hv14 = element("view");
				prop(__nsh_hv14, "class", "flex-col");
				prop(__nsh_hv14, "style", { gap: 8 });
				insert(__nsh_hv14, () => props.choices.candidates.slice(0, 5).map((candidate) => (() => {
					const __nsh_hv15 = element("view");
					prop(__nsh_hv15, "onPress", () => props.onChoose(candidate));
					prop(__nsh_hv15, "role", "button");
					bindProp(__nsh_hv15, "accessibilityLabel", () => `Выбрать ${candidate.name}`);
					prop(__nsh_hv15, "class", "h-[76px] flex-row items-center overflow-hidden rounded-[10px] border px-2");
					bindProp(__nsh_hv15, "style", () => ({
						gap: 10,
						borderColor: props.colors.border,
						backgroundColor: props.colors.background
					}));
					const __nsh_hv16 = element("image");
					bindProp(__nsh_hv16, "src", () => candidate.headerImagePath || placeholder(candidate.name));
					prop(__nsh_hv16, "style", {
						width: 132,
						height: 62
					});
					const __nsh_hv17 = element("text");
					prop(__nsh_hv17, "class", "min-w-0 flex-1 text-[15px]");
					bindProp(__nsh_hv17, "style", () => ({ color: props.colors.foreground }));
					insert(__nsh_hv17, () => candidate.name);
					append(__nsh_hv15, __nsh_hv16);
					append(__nsh_hv15, __nsh_hv17);
					return __nsh_hv15;
				})()));
				return __nsh_hv14;
			})()];
		}
	});
}

//#endregion
//#region games.tsx
const livePrograms = signal([]);
const searchQuery = signal("");
const fromDrop = signal(false);
const selectedGameId = signal(null);
function openGameDetails(item) {
	selectedGameId.set(item.id);
	rememberRecent({
		kind: "game",
		id: item.id,
		title: item.title
	});
}
function pathFromDrop(uri) {
	return decodeURIComponent(uri).replace(/^file:\/*(?=[A-Za-z]:)/, "").replace(/^file:\/\//, "").replaceAll("/", "\\");
}
function usageFor(path, programs) {
	const key = path.replaceAll("/", "\\").toLowerCase();
	const file = key.split("\\").pop() ?? "";
	const stem = file.replace(/\.exe$/i, "").replace(/\.lnk$/i, "");
	return programs.find((program) => {
		const process = program.process.toLowerCase();
		return program.path.replaceAll("/", "\\").toLowerCase() === key || process === file || process === stem || process === `${stem}.exe`;
	});
}
function visibleCards() {
	return visibleGameCards(gameLibrary.cards(), searchQuery());
}
function libraryCount() {
	return visibleGameCards(gameLibrary.cards(), "").length;
}
function emptyTitle() {
	if (searchQuery().trim()) return "Игры не найдены";
	if (gameLibrary.libraryState() === "loading") return "Загружаем библиотеку игр…";
	if (gameLibrary.libraryState() === "error") return "Не удалось загрузить библиотеку";
	return "Игр нет";
}
function showEmptyAdd() {
	return !searchQuery().trim() && gameLibrary.libraryState() === "ready" && libraryCount() === 0;
}
function formatTime(ms) {
	const minutes = Math.floor(ms / 6e4);
	if (minutes < 1) return "меньше минуты";
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return hours < 1 ? `${rest} мин` : rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}
function GamesLibrary(props) {
	effect(() => {
		const picked = props.pickedExes;
		if (!picked.length) return;
		gameLibrary.closeAddDialog();
		if (picked.length !== 1) return;
		gameLibrary.beginConfirm(picked[0], props.pickSource, !fromDrop());
		fromDrop.set(false);
		props.onClearPick();
	});
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "flex-1");
		prop(__nsh_hv0, "onFileDrop", (event) => {
			const path = pathFromDrop(event.uris[0] ?? "");
			if (path) {
				fromDrop.set(true);
				props.onPick(path);
			}
		});
		insert(__nsh_hv0, [
			() => libraryCount() > 0 && (() => {
				const __nsh_hv1 = element("view");
				prop(__nsh_hv1, "class", "flex-row items-center px-7 pt-3");
				const __nsh_hv2 = element("input");
				bindProp(__nsh_hv2, "value", () => searchQuery());
				prop(__nsh_hv2, "onChange", (e) => searchQuery.set(e.value));
				prop(__nsh_hv2, "placeholder", "Поиск игр");
				prop(__nsh_hv2, "accessibilityLabel", "Поиск игр");
				prop(__nsh_hv2, "class", "h-9 min-w-0 flex-1 rounded-lg px-3 text-[15px]");
				bindProp(__nsh_hv2, "style", () => ({
					backgroundColor: props.colors.card,
					color: props.colors.foreground,
					placeholderColor: props.colors.muted
				}));
				append(__nsh_hv1, __nsh_hv2);
				return __nsh_hv1;
			})(),
			() => gameLibrary.launchError() && (() => {
				const __nsh_hv3 = element("text");
				prop(__nsh_hv3, "class", "px-7 pt-2 text-[13px]");
				bindProp(__nsh_hv3, "style", () => ({ color: props.colors.muted }));
				insert(__nsh_hv3, () => gameLibrary.launchError());
				return __nsh_hv3;
			})(),
			() => visibleCards().length === 0 && (() => {
				const __nsh_hv4 = element("view");
				prop(__nsh_hv4, "class", "flex-1 items-center justify-center px-7");
				const __nsh_hv5 = element("text");
				prop(__nsh_hv5, "class", "text-[16px]");
				bindProp(__nsh_hv5, "style", () => ({ color: props.colors.foreground }));
				insert(__nsh_hv5, () => emptyTitle());
				append(__nsh_hv4, __nsh_hv5);
				insert(__nsh_hv4, [
					() => gameLibrary.libraryState() === "error" && gameLibrary.error() ? (() => {
						const __nsh_hv6 = element("text");
						prop(__nsh_hv6, "class", "mt-2 text-center text-[14px]");
						bindProp(__nsh_hv6, "style", () => ({ color: props.colors.muted }));
						insert(__nsh_hv6, () => gameLibrary.error());
						return __nsh_hv6;
					})() : null,
					() => gameLibrary.libraryState() === "error" && (() => {
						const __nsh_hv7 = element("view");
						prop(__nsh_hv7, "onPress", () => gameLibrary.reloadLibrary());
						prop(__nsh_hv7, "role", "button");
						prop(__nsh_hv7, "accessibilityLabel", "Повторить загрузку игр");
						prop(__nsh_hv7, "class", "mt-4 h-9 items-center justify-center rounded-[10px] px-4");
						prop(__nsh_hv7, "hoverStyle", { opacity: .88 });
						bindProp(__nsh_hv7, "style", () => ({
							borderWidth: 1,
							borderColor: props.colors.border,
							cursor: "pointer"
						}));
						const __nsh_hv8 = element("text");
						prop(__nsh_hv8, "class", "text-[15px]");
						bindProp(__nsh_hv8, "style", () => ({ color: props.colors.foreground }));
						const __nsh_hv9 = text("Повторить");
						append(__nsh_hv8, __nsh_hv9);
						append(__nsh_hv7, __nsh_hv8);
						return __nsh_hv7;
					})(),
					() => showEmptyAdd() && (() => {
						const __nsh_hv10 = element("view");
						prop(__nsh_hv10, "onPress", () => gameLibrary.openAddDialog());
						prop(__nsh_hv10, "role", "button");
						prop(__nsh_hv10, "accessibilityLabel", "Добавить игру");
						prop(__nsh_hv10, "class", "mt-4 h-9 items-center justify-center rounded-[10px] px-4");
						bindProp(__nsh_hv10, "style", () => ({
							backgroundColor: props.colors.foreground,
							cursor: "pointer"
						}));
						prop(__nsh_hv10, "hoverStyle", { opacity: .88 });
						const __nsh_hv11 = element("text");
						prop(__nsh_hv11, "class", "text-[15px]");
						bindProp(__nsh_hv11, "style", () => ({ color: props.colors.background }));
						const __nsh_hv12 = text("Добавить игру");
						append(__nsh_hv11, __nsh_hv12);
						append(__nsh_hv10, __nsh_hv11);
						return __nsh_hv10;
					})()
				]);
				return __nsh_hv4;
			})(),
			each(() => visibleCards(), (card) => {
				const item = card();
				const usage = usageFor(item.exePath, livePrograms());
				const byline = item.metadataStatus === "loading" ? "Загружаем метаданные…" : item.developers?.join(" · ") || item.genres?.slice(0, 2).join(" · ");
				return (() => {
					const __nsh_hv13 = element("view");
					prop(__nsh_hv13, "class", "mx-7 h-14 flex-row items-center border-b");
					bindProp(__nsh_hv13, "style", () => ({ borderColor: props.colors.border }));
					const __nsh_hv14 = element("view");
					prop(__nsh_hv14, "onPress", () => openGameDetails(item));
					prop(__nsh_hv14, "role", "button");
					bindProp(__nsh_hv14, "accessibilityLabel", () => `Подробнее: ${item.title}`);
					prop(__nsh_hv14, "class", "min-w-0 flex-1");
					const __nsh_hv15 = element("text");
					prop(__nsh_hv15, "class", "text-[16px]");
					bindProp(__nsh_hv15, "style", () => ({ color: props.colors.foreground }));
					insert(__nsh_hv15, () => item.title);
					const __nsh_hv16 = element("text");
					prop(__nsh_hv16, "class", "text-[14px]");
					bindProp(__nsh_hv16, "style", () => ({ color: props.colors.muted }));
					insert(__nsh_hv16, () => byline || (usage ? `${formatTime(usage.foregroundMs)} · ${usage.sessions} сесс.` : "Время ещё не посчитано"));
					append(__nsh_hv14, __nsh_hv15);
					append(__nsh_hv14, __nsh_hv16);
					append(__nsh_hv13, __nsh_hv14);
					insert(__nsh_hv13, component(Button, {
						label: "Запустить",
						get colors() {
							return props.colors;
						},
						onPress: () => props.onLaunch(item.exePath),
						className: "border-0 px-0 py-0",
						style: {
							backgroundColor: "transparent",
							borderColor: "transparent"
						}
					}));
					return __nsh_hv13;
				})();
			}),
			() => gameLibrary.pendingAdd() ? component(ConfirmGameDialog, { get colors() {
				return props.colors;
			} }) : gameLibrary.addOpen() && component(AddGamesDialog, {
				get colors() {
					return props.colors;
				},
				get onBrowse() {
					return props.onBrowse;
				},
				get onBrowseFolder() {
					return props.onBrowseFolder;
				}
			}),
			() => props.pickedExes.length > 1 && component(Modal, {
				title: "Какой файл запускать",
				get colors() {
					return props.colors;
				},
				get onDismiss() {
					return props.onClearPick;
				},
				get children() {
					return [() => props.pickedExes.map((path) => component(Button, {
						get label() {
							return guessTitle(path);
						},
						get colors() {
							return props.colors;
						},
						onPress: () => {
							gameLibrary.beginConfirm(path, props.pickSource, true);
							props.onClearPick();
						},
						className: "border-0 px-0 py-0",
						style: {
							backgroundColor: "transparent",
							borderColor: "transparent"
						}
					})), component(Button, {
						label: "Отмена",
						get colors() {
							return props.colors;
						},
						get onPress() {
							return props.onClearPick;
						},
						className: "mt-3 border-0 px-0 py-0",
						style: {
							backgroundColor: "transparent",
							borderColor: "transparent"
						}
					})];
				}
			}),
			() => selectedGameId() && gameLibrary.cards().find((card) => card.id === selectedGameId()) && component(GameDetailsDialog, {
				get card() {
					return gameLibrary.cards().find((card) => card.id === selectedGameId());
				},
				get colors() {
					return props.colors;
				},
				onClose: () => selectedGameId.set(null),
				onSetImage: (source) => {
					const card = gameLibrary.cards().find((item) => item.id === selectedGameId());
					if (card) gameLibrary.setImage(card.exePath, source);
				}
			}),
			() => !selectedGameId() && gameLibrary.metadataChoices() && component(MetadataChoicesDialog, {
				get choices() {
					return gameLibrary.metadataChoices();
				},
				get colors() {
					return props.colors;
				},
				get onChoose() {
					return gameLibrary.chooseMetadata;
				},
				onClose: () => gameLibrary.metadataChoices.set(null)
			})
		]);
		return __nsh_hv0;
	})();
}

//#endregion
//#region dev-settings.tsx
function DevelopersSection(props) {
	const colors = props.colors;
	return component(SettingsSection, {
		get colors() {
			return props.colors;
		},
		title: "Для разработчиков",
		note: "Проверка нагрузки на заметках",
		get children() {
			return [component(SettingsRow, {
				get colors() {
					return props.colors;
				},
				title: "Заметки",
				get description() {
					return props.size > 0 ? `Сейчас в библиотеке: ${props.size}` : "Библиотека пуста";
				},
				first: true,
				get children() {
					return (() => {
						const __nsh_hv0 = element("view");
						prop(__nsh_hv0, "class", "flex-row");
						prop(__nsh_hv0, "style", { gap: 8 });
						insert(__nsh_hv0, [
							component(DevButton, {
								colors,
								get dark() {
									return props.dark;
								},
								label: "10 000",
								onPress: () => props.onStress(1e4)
							}),
							component(DevButton, {
								colors,
								get dark() {
									return props.dark;
								},
								label: "100 000",
								onPress: () => props.onStress(1e5)
							}),
							component(DevButton, {
								colors,
								get dark() {
									return props.dark;
								},
								label: "Сбросить",
								get onPress() {
									return props.onReset;
								}
							})
						]);
						return __nsh_hv0;
					})();
				}
			}), component(SettingsRow, {
				get colors() {
					return props.colors;
				},
				title: "Как это работает",
				description: "Генератор живёт в демо-хранилище и заменяет библиотеку. Настоящие заметки он не трогает."
			})];
		}
	});
}
function DevButton(props) {
	return (() => {
		const __nsh_hv1 = element("view");
		bindProp(__nsh_hv1, "onPress", () => props.onPress);
		prop(__nsh_hv1, "role", "button");
		bindProp(__nsh_hv1, "accessibilityLabel", () => props.label);
		prop(__nsh_hv1, "class", "flex-row items-center justify-center");
		bindProp(__nsh_hv1, "hoverStyle", () => ({ backgroundColor: surfaceWash(props.dark, .09) }));
		bindProp(__nsh_hv1, "style", () => ({
			height: 28,
			paddingLeft: 10,
			paddingRight: 10,
			gap: 6,
			borderRadius: 9,
			borderWidth: 1,
			borderColor: props.colors.border,
			backgroundColor: props.colors.card,
			cursor: "pointer"
		}));
		const __nsh_hv2 = element("text");
		bindProp(__nsh_hv2, "style", () => ({
			color: props.colors.foreground,
			fontSize: interfaceSize() - 1
		}));
		insert(__nsh_hv2, () => props.label);
		append(__nsh_hv1, __nsh_hv2);
		return __nsh_hv1;
	})();
}

//#endregion
//#region benchmark-load.ts
function within(list, window) {
	return (list ?? []).filter((sample) => sample.at >= window.start && sample.at < window.end);
}
function peak(values) {
	const known = values.filter((value) => typeof value === "number");
	return known.length ? Math.max(...known) : null;
}
function lowest(values) {
	const known = values.filter((value) => typeof value === "number");
	return known.length ? Math.min(...known) : null;
}
function mean(values) {
	const known = values.filter((value) => typeof value === "number");
	return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
}
const gpuUtilization = (sample) => sample.gpuEngines.reduce((sum, engine) => sum + (engine.utilizationPercent ?? 0), 0);
const gpuMemory = (sample) => sample.gpuMemory.reduce((sum, entry) => sum + (entry.dedicatedBytes ?? 0), 0);
function stageLoad(resources, window) {
	const process = within(resources.samples, window);
	const io = within(resources.processIoSamples, window);
	return {
		samples: process.length,
		cpuPeakPercentOfMachine: peak(process.map((sample) => sample.cpuPercentOfMachine)),
		cpuMeanPercentOfMachine: mean(process.map((sample) => sample.cpuPercentOfMachine)),
		residentPeakBytes: peak(process.map((sample) => sample.residentBytes)),
		residentMeanBytes: mean(process.map((sample) => sample.residentBytes)),
		privatePeakBytes: peak(process.map((sample) => sample.privateBytes)),
		threadsPeak: peak(process.map((sample) => sample.threadCount)),
		handlesPeak: peak(process.map((sample) => sample.handleCount)),
		ioReadPeakBytesPerSecond: peak(io.map((sample) => sample.readBytesPerSecond)),
		ioWritePeakBytesPerSecond: peak(io.map((sample) => sample.writeBytesPerSecond))
	};
}
function runProbes(resources, window) {
	const system = within(resources.systemSamples, window);
	return {
		samples: system.length,
		gpuCountersAvailable: system.some((sample) => sample.gpuCountersAvailable),
		gpuUtilizationPeakPercent: peak(system.map(gpuUtilization)),
		gpuMemoryDedicatedPeakBytes: peak(system.map(gpuMemory)),
		systemCpuPeakPercent: peak(system.map((sample) => sample.systemCpuPercent)),
		systemFreeRamMinBytes: lowest(system.map((sample) => sample.systemFreeRamBytes)),
		diskBusyPeakPercent: peak(system.map((sample) => sample.diskBusyPercent)),
		diskReadPeakBytesPerSecond: peak(system.map((sample) => sample.diskReadBytesPerSecond)),
		diskWritePeakBytesPerSecond: peak(system.map((sample) => sample.diskWriteBytesPerSecond))
	};
}
function formatBytes(bytes) {
	if (bytes === null) return "—";
	const megabytes = bytes / 1048576;
	if (megabytes < 1) return `${Math.round(bytes / 1024)} КБ`;
	if (megabytes < 1024) return `${Math.round(megabytes)} МБ`;
	return `${(megabytes / 1024).toFixed(1)} ГБ`;
}
function formatPercent(value) {
	if (value === null) return "—";
	return `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;
}

//#endregion
//#region benchmark-plan.ts
const PAGE_TITLE = {
	journal: "Дневник",
	notes: "Заметки",
	tasks: "Задачи",
	games: "Игры",
	trainings: "Тренировки",
	settings: "Настройки",
	developers: "Для разработчиков"
};
const PAGES = [
	"journal",
	"notes",
	"tasks",
	"games",
	"settings"
];
function stagePlan() {
	const plan = [];
	for (const round of [1, 2]) for (const route of PAGES) plan.push({
		id: `${round}:${route}`,
		label: `${PAGE_TITLE[route]} · проход ${round}`,
		kind: "page",
		route,
		round
	});
	for (const notes of [1e4, 1e5]) {
		const label = notes.toLocaleString("ru-RU");
		plan.push({
			id: `notes:${notes}`,
			label: `Библиотека · ${label} заметок`,
			kind: "library",
			notes
		});
	}
	return plan;
}
function stageView(item, stage) {
	return {
		id: item.id,
		label: item.label,
		firstFrameCallbackMs: stage.firstFrameCallbackMs,
		callbackFps: stage.callbackFps,
		generatedMs: stage.generatedMs,
		scrollJumps: stage.scrollJumps,
		cpuPeakPercentOfMachine: stage.load?.cpuPeakPercentOfMachine ?? null,
		residentPeakBytes: stage.load?.residentPeakBytes ?? null
	};
}

//#endregion
//#region benchmark-run.ts
const benchmarkRunning = signal(false);
const report = signal("");
const summary = signal("");
let hardwareReply;
let framesReply;
let readyReply;
let activeRun = 0;
const events = {
	ready: null,
	hardware: null,
	frames: null
};
function benchmarkHardware(event) {
	if (event.runId !== activeRun) return;
	events.hardware = Date.now();
	readyReply?.();
	hardwareReply?.(event.data);
}
function benchmarkReady(event) {
	if (event.runId !== activeRun) return;
	events.ready = Date.now();
	readyReply?.();
}
function benchmarkFrames(event) {
	if (event.runId !== activeRun) return;
	events.frames = Date.now();
	framesReply?.(event.data);
}
function frame() {
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => reject(/* @__PURE__ */ new Error("No animation frame")), 3e3);
		requestAnimationFrame((time) => {
			clearTimeout(timeout);
			resolve(time);
		});
	});
}
async function withDeadline(promise, milliseconds, fallback) {
	let timer;
	try {
		return await Promise.race([promise, new Promise((resolve) => {
			timer = setTimeout(() => resolve(fallback), milliseconds);
		})]);
	} finally {
		if (timer !== void 0) clearTimeout(timer);
	}
}
async function runBenchmark(options) {
	if (benchmarkRunning()) return;
	benchmarkRunning.set(true);
	report.set("");
	summary.set("");
	const runId = ++activeRun;
	events.ready = null;
	events.hardware = null;
	events.frames = null;
	const ready = new Promise((resolve) => {
		readyReply = resolve;
	});
	let startedAt = Date.now();
	let native = false;
	const hardware = new Promise((resolve) => {
		hardwareReply = resolve;
		native = options.sample(runId);
		if (!native) resolve({ unavailable: "native host unavailable" });
	});
	const stages = [];
	const plan = stagePlan();
	const views = [];
	const publish = (progress) => {
		try {
			options.onProgress?.(progress);
		} catch {}
	};
	try {
		if (native) {
			await withDeadline(ready, 8e3, void 0);
			options.beginFrames();
		}
		startedAt = Date.now();
		for (const item of plan) {
			publish({
				status: "running",
				current: item.id,
				stages: views.slice()
			});
			if (item.kind === "page") {
				const start = Date.now();
				options.visit(item.route);
				const first = await frame();
				const firstFrameCallbackMs = Date.now() - start;
				const frameIntervalsMs = [];
				let last = first;
				while (last - first < 350) {
					const next = await frame();
					frameIntervalsMs.push(next - last);
					last = next;
				}
				const stage = {
					route: item.route,
					round: item.round,
					startedAt: start,
					firstFrameCallbackMs,
					frameIntervalsMs,
					callbackFps: frameIntervalsMs.length * 1e3 / (last - first)
				};
				stages.push(stage);
				views.push(stageView(item, stage));
			} else {
				options.visit("settings");
				await frame();
				const start = Date.now();
				options.fixture(item.notes);
				const generatedMs = Date.now() - start;
				options.visit("notes");
				const layoutStart = Date.now();
				await frame();
				const firstFrameCallbackMs = Date.now() - layoutStart;
				const scrollJumps = [];
				for (const fraction of [
					.25,
					.5,
					.95,
					0
				]) {
					const jumpStart = Date.now();
					if (jumpBenchmarkLibrary(fraction)) {
						await frame();
						scrollJumps.push({
							fraction,
							frameCallbackMs: Date.now() - jumpStart
						});
					}
				}
				const stage = {
					route: "notes",
					syntheticNotes: item.notes,
					startedAt: start,
					generatedMs,
					firstFrameCallbackMs,
					scrollJumps
				};
				stages.push(stage);
				views.push(stageView(item, stage));
			}
		}
		const endedAt = Date.now();
		const frames = new Promise((resolve) => {
			framesReply = resolve;
			if (native) options.frames(runId);
			else resolve({ unavailable: "native host unavailable" });
		});
		options.visit("developers");
		const [samples, presentedFrames] = await Promise.all([withDeadline(hardware, 3e4, { unavailable: "sampler timed out" }), withDeadline(frames, 8e3, { unavailable: "frame profiler timed out" })]);
		const resources = samples;
		const load = !!resources.samples?.length ? {
			baseline: stageLoad(resources, {
				start: resources.samples[0].at,
				end: stages[0]?.startedAt ?? endedAt
			}),
			run: runProbes(resources, {
				start: resources.samples[0].at,
				end: endedAt
			}),
			cadenceMilliseconds: resources.cadenceMilliseconds ?? null,
			peaks: {
				cpuPercentOfMachine: 0,
				residentBytes: 0
			}
		} : null;
		if (load) {
			stages.forEach((stage, index) => {
				const end = stages[index + 1]?.startedAt ?? endedAt;
				stage.load = stageLoad(resources, {
					start: stage.startedAt,
					end
				});
			});
			load.peaks.cpuPercentOfMachine = Math.max(...stages.map((stage) => stage.load?.cpuPeakPercentOfMachine ?? 0));
			load.peaks.residentBytes = Math.max(...stages.map((stage) => stage.load?.residentPeakBytes ?? 0));
		}
		views.splice(0, views.length, ...stages.map((stage, index) => stageView(plan[index], stage)));
		report.set(JSON.stringify({
			schema: 2,
			atlasVersion: options.version,
			startedAt,
			endedAt,
			timing: "Stage timings use animation callbacks. Presented frames are reported separately by GPUI. Resource timestamps are Unix milliseconds: CPU and memory come from 100 ms process samples (per stage), GPU, disk and free RAM from 3 s CIM probes (run-level; nativeMeasurements.resources.cadenceMilliseconds).",
			stages,
			load,
			nativeMeasurements: {
				resources,
				presentedFrames,
				events: { ...events }
			}
		}, null, 2));
		const seconds = ((endedAt - startedAt) / 1e3).toFixed(1);
		const lost = resources.unavailable ?? "нет сэмплов";
		const line = load ? `${stages.length} этапов · ${seconds} с · CPU до ${formatPercent(load.peaks.cpuPercentOfMachine)} · RAM до ${formatBytes(load.peaks.residentBytes)}` : `${stages.length} этапов · ${seconds} с · нагрузку не измерили: ${lost}`;
		summary.set(line);
		publish({
			status: "done",
			current: null,
			stages: views.slice(),
			summary: line,
			report: JSON.parse(report())
		});
	} catch (error) {
		const line = String(error);
		report.set(JSON.stringify({
			startedAt,
			stages,
			error: line
		}, null, 2));
		publish({
			status: "error",
			current: null,
			stages: views.slice(),
			summary: line,
			error: line,
			report: {
				startedAt,
				stages,
				error: line
			}
		});
	} finally {
		hardwareReply = void 0;
		framesReply = void 0;
		readyReply = void 0;
		options.fixture(0);
		options.visit("developers");
		benchmarkRunning.set(false);
	}
}

//#endregion
//#region developer-page.tsx
const supported = [
	{
		title: "Дневник",
		icon: "journal",
		status: "Готово",
		operation: "objects.list",
		params: { typeId: "core.note" },
		example: [{
			id: "example",
			typeId: "core.note",
			title: "Запись"
		}]
	},
	{
		title: "Заметки",
		icon: "note",
		status: "Готово",
		operation: "objects.list",
		params: { typeId: "core.note" },
		example: [{
			id: "example",
			typeId: "core.note",
			title: "Заметка"
		}]
	},
	{
		title: "Задачи",
		icon: "check",
		status: "Готово",
		operation: "objects.list",
		params: { typeId: "core.task" },
		example: [{
			id: "example",
			typeId: "core.task",
			title: "Задача"
		}]
	},
	{
		title: "Проекты",
		icon: "folder",
		status: "Готово",
		operation: "objects.list",
		params: { typeId: "core.project" },
		example: [{
			id: "example",
			typeId: "core.project",
			title: "Проект"
		}]
	}
];
function typeCode(item) {
	return `${item.operation} ${JSON.stringify(item.params, null, 2)}\n\n${JSON.stringify(item.example, null, 2)}`;
}
function SupportedType(props) {
	const colors = props.colors;
	return (() => {
		const __nsh_hv0 = element("view");
		bindProp(__nsh_hv0, "onPress", () => props.onPress);
		prop(__nsh_hv0, "role", "button");
		bindProp(__nsh_hv0, "accessibilityLabel", () => `Тип ${props.title}`);
		bindProp(__nsh_hv0, "accessibilityState", () => ({ expanded: props.open }));
		bindProp(__nsh_hv0, "hoverStyle", () => ({ backgroundColor: hoverWash(props.dark) }));
		bindProp(__nsh_hv0, "style", () => ({
			borderTopWidth: props.first ? 0 : 1,
			borderColor: colors.border,
			cursor: "pointer"
		}));
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "flex-row");
		bindProp(__nsh_hv1, "style", () => ({
			alignItems: "flex-start",
			gap: 12,
			paddingLeft: 14,
			paddingRight: 14,
			paddingTop: 11,
			paddingBottom: props.open ? 8 : 11
		}));
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "shrink-0");
		insert(__nsh_hv2, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: 16,
			get color() {
				return colors.muted;
			}
		}));
		const __nsh_hv3 = element("text");
		prop(__nsh_hv3, "class", "min-w-0 flex-1");
		bindProp(__nsh_hv3, "style", () => ({
			color: colors.foreground,
			fontSize: interfaceSize()
		}));
		insert(__nsh_hv3, () => props.title);
		const __nsh_hv4 = element("text");
		prop(__nsh_hv4, "class", "shrink-0 rounded-md border px-2 py-1 text-[14px]");
		bindProp(__nsh_hv4, "style", () => ({
			color: colors.muted,
			borderColor: colors.border
		}));
		insert(__nsh_hv4, () => props.status);
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv3);
		append(__nsh_hv1, __nsh_hv4);
		append(__nsh_hv0, __nsh_hv1);
		insert(__nsh_hv0, () => props.open && (() => {
			const __nsh_hv5 = element("view");
			bindProp(__nsh_hv5, "style", () => ({
				marginLeft: 14,
				marginRight: 14,
				marginBottom: 12,
				borderRadius: 10,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: surfaceWash(props.dark, .06),
				paddingTop: 12,
				paddingBottom: 14,
				paddingLeft: 12,
				paddingRight: 12
			}));
			const __nsh_hv6 = element("text");
			bindProp(__nsh_hv6, "style", () => ({
				fontFamily: "Geist Mono",
				fontSize: codeSize(),
				fontWeight: 500,
				lineHeight: Math.round(codeSize() * 1.57),
				color: colors.foreground
			}));
			insert(__nsh_hv6, () => props.code);
			append(__nsh_hv5, __nsh_hv6);
			return __nsh_hv5;
		})());
		return __nsh_hv0;
	})();
}
function DevelopersPage(props) {
	const expanded = signal("");
	return (() => {
		const __nsh_hv7 = element("view");
		insert(__nsh_hv7, [
			component(SettingsSection, {
				get colors() {
					return props.colors;
				},
				title: "Производительность",
				get children() {
					return [component(SettingsRow, {
						get colors() {
							return props.colors;
						},
						first: true,
						get title() {
							return benchmarkRunning() ? "Проверка идёт…" : "Запустить полный тест";
						},
						get description() {
							return props.notice || (props.separateWindow ? "Отдельное окно на временных данных. Здесь остаётся чеклист этапов" : "Переходы между разделами и открытие библиотек из 10 000 и 100 000 тестовых заметок");
						},
						get onPress() {
							return props.run;
						}
					}), () => Boolean(report()) && component(SettingsRow, {
						get colors() {
							return props.colors;
						},
						title: "Скопировать отчёт JSON",
						get description() {
							return summary();
						},
						onPress: () => void Clipboard.writeText(report())
					})];
				}
			}),
			() => props.demo && component(DevelopersSection, {
				get colors() {
					return props.colors;
				},
				get dark() {
					return props.dark;
				},
				get size() {
					return props.size;
				},
				get onStress() {
					return props.stress;
				},
				get onReset() {
					return props.reset;
				}
			}),
			component(SettingsSection, {
				get colors() {
					return props.colors;
				},
				title: "Обновления",
				get children() {
					return [component(SettingsRow, {
						get colors() {
							return props.colors;
						},
						first: true,
						title: "Проверять обновления",
						description: "Выключи, чтобы плашка об обновлении не появлялась. На dev-сборке по умолчанию мешает работе.",
						get children() {
							return component(Toggle, {
								get colors() {
									return props.colors;
								},
								label: "Проверять обновления",
								get on() {
									return updatesEnabled();
								},
								onPress: () => setUpdatesEnabled(!updatesEnabled())
							});
						}
					}), () => !canCheck(props.updatePorts.version()) ? component(SettingsRow, {
						get colors() {
							return props.colors;
						},
						title: "Демо обновления",
						description: "Только в dev-сборке: проверка находит вымышленную версию 99.0.0-dev, скачивание имитируется, перезапуск ничего не делает.",
						get children() {
							return component(Button, {
								get colors() {
									return props.colors;
								},
								get label() {
									return devUpdateDemo() ? "Выключить демо" : "Включить демо";
								},
								get selected() {
									return devUpdateDemo();
								},
								onPress: () => {
									const next = !devUpdateDemo();
									setDevUpdateDemo(next);
									if (next) checkForUpdates(props.updatePorts);
								}
							});
						}
					}) : null];
				}
			}),
			component(SettingsSection, {
				get colors() {
					return props.colors;
				},
				title: "Поддерживаемые типы",
				get children() {
					return supported.map((item, index) => component(SupportedType, {
						get colors() {
							return props.colors;
						},
						get dark() {
							return props.dark;
						},
						first: index === 0,
						get open() {
							return expanded() === item.title;
						},
						get title() {
							return item.title;
						},
						get icon() {
							return item.icon;
						},
						get status() {
							return item.status;
						},
						get code() {
							return typeCode(item);
						},
						onPress: () => expanded.set(expanded() === item.title ? "" : item.title)
					}));
				}
			})
		]);
		return __nsh_hv7;
	})();
}

//#endregion
//#region report-issue.tsx
const windows$1 = [
	{
		value: "1h",
		label: "1 час"
	},
	{
		value: "3h",
		label: "3 часа"
	},
	{
		value: "24h",
		label: "24 часа"
	}
];
function issueTitle(text) {
	const line = text.split("\n").map((part) => part.trim()).find((part) => part.length > 0) ?? "";
	return line.length > 80 ? `${line.slice(0, 79)}…` : line;
}
const composing = signal(false);
let nextReport = 0;
function reportComposing() {
	return composing();
}
function openReport() {
	composing.set(true);
}
function closeReport() {
	composing.set(false);
}
function ReportIssueSection(props) {
	const colors = props.colors;
	return component(SettingsSection, {
		colors,
		get children() {
			return [component(SettingsRow, {
				colors,
				first: true,
				title: "Сообщить об ошибке",
				onPress: openReport
			}), component(SettingsRow, {
				colors,
				title: "Автоматически отправлять отчёты о сбоях",
				description: "Заголовок сбоя и журнал без путей и адресов",
				get children() {
					return component(Toggle, {
						colors,
						label: "Автоматически отправлять отчёты о сбоях",
						get on() {
							return props.ports.crashReports();
						},
						onPress: () => props.ports.setCrashReports(!props.ports.crashReports())
					});
				}
			})];
		}
	});
}
function ReportDialog(props) {
	const colors = props.colors;
	const ports = props.ports;
	const description = signal("");
	const span = signal("1h");
	const sent = signal(false);
	const requestId = signal(null);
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
			logFile: ports.logFile()
		});
	};
	const openTicket = () => {
		const url = answer()?.url;
		closeReport();
		if (url) ports.open(url);
	};
	return component(Modal, {
		title: "Сообщить об ошибке",
		colors,
		onDismiss: closeReport,
		width: 460,
		closeIcon: false,
		get footer() {
			return (() => {
				const __nsh_hv0 = element("view");
				prop(__nsh_hv0, "class", "flex-1 flex-row items-center justify-between");
				prop(__nsh_hv0, "style", { gap: 12 });
				insert(__nsh_hv0, [component(ModalGhost, {
					label: "Закрыть",
					colors,
					className: "items-center justify-center",
					onPress: closeReport
				}), () => answer() ? answer().ok ? component(ModalPrimary, {
					label: "Открыть тикет",
					colors,
					className: "min-w-[112px]",
					onPress: openTicket
				}) : component(ModalPrimary, {
					label: "Повторить",
					colors,
					className: "min-w-[112px]",
					onPress: () => {
						sent.set(false);
						send();
					}
				}) : component(ModalPrimary, {
					get label() {
						return sent() ? "Отправляем…" : "Отправить";
					},
					colors,
					className: "min-w-[112px]",
					onPress: send
				})]);
				return __nsh_hv0;
			})();
		},
		get children() {
			return answer() ? (() => {
				const __nsh_hv1 = element("view");
				const __nsh_hv2 = element("text");
				bindProp(__nsh_hv2, "style", () => ({
					color: colors.foreground,
					fontSize: interfaceSize(),
					lineHeight: interfaceSize() + 6
				}));
				insert(__nsh_hv2, () => answer().ok ? answer().deduplicated ? `Этот отчёт уже отправляли: тикет ${answer().identifier}.` : `Готово: тикет ${answer().identifier}.` : answer().error);
				append(__nsh_hv1, __nsh_hv2);
				insert(__nsh_hv1, () => answer().ok && answer().url ? (() => {
					const __nsh_hv3 = element("text");
					bindProp(__nsh_hv3, "style", () => ({
						marginTop: 8,
						color: colors.muted,
						fontSize: interfaceSize() - 1
					}));
					insert(__nsh_hv3, () => answer().url);
					return __nsh_hv3;
				})() : null);
				return __nsh_hv1;
			})() : (() => {
				const __nsh_hv4 = element("view");
				const __nsh_hv5 = element("input");
				prop(__nsh_hv5, "multiline", true);
				bindProp(__nsh_hv5, "value", () => description());
				prop(__nsh_hv5, "onChange", (event) => description.set(event.value));
				prop(__nsh_hv5, "placeholder", "Что случилось и что вы делали перед этим");
				prop(__nsh_hv5, "accessibilityLabel", "Описание");
				prop(__nsh_hv5, "class", "mb-3 min-h-[92px] rounded-[10px] px-3 py-2");
				bindProp(__nsh_hv5, "style", () => ({
					backgroundColor: mixHex(colors.card, colors.foreground, .1),
					color: colors.foreground,
					fontSize: interfaceSize()
				}));
				append(__nsh_hv4, __nsh_hv5);
				insert(__nsh_hv4, [
					component(SelectRow, {
						first: true,
						flush: true,
						id: "report-span",
						title: "Журнал за период",
						label: "Выбрать период",
						colors,
						options: windows$1,
						get value() {
							return span();
						},
						onSelect: (value) => span.set(value)
					}),
					() => ports.logFile() ? null : (() => {
						const __nsh_hv6 = element("text");
						bindProp(__nsh_hv6, "style", () => ({
							marginTop: 12,
							color: colors.muted,
							fontSize: interfaceSize() - 1
						}));
						const __nsh_hv7 = text("Журнала на этой сборке нет: уйдёт только текст.");
						append(__nsh_hv6, __nsh_hv7);
						return __nsh_hv6;
					})(),
					() => sent() ? (() => {
						const __nsh_hv8 = element("text");
						bindProp(__nsh_hv8, "style", () => ({
							marginTop: 8,
							color: colors.muted,
							fontSize: interfaceSize() - 1
						}));
						const __nsh_hv9 = text("Отправляем отчёт…");
						append(__nsh_hv8, __nsh_hv9);
						return __nsh_hv8;
					})() : null
				]);
				return __nsh_hv4;
			})();
		}
	});
}

//#endregion
//#region report-nsh.ts
function atlasReportPorts(command, result, crashReports, onCrashReports) {
	return {
		logFile: () => process.logFile,
		submit: (request) => command("report.submit", request),
		result,
		open: (url) => {
			openUrl(url);
		},
		crashReports,
		setCrashReports: (on) => onCrashReports(on)
	};
}
function atlasCrashCheck(command) {
	command("report.check", { logFile: logPath() });
}
function logPath() {
	try {
		return typeof process === "undefined" ? null : process.logFile;
	} catch {
		return null;
	}
}

//#endregion
//#region benchmark-dock.tsx
const benchPanel = signal(false);
const benchStatus = signal(null);
const benchReport = signal("");
const benchError = signal("");
const spin = signal(0);
const expanded = signal("");
const frames = [
	"◐",
	"◓",
	"◑",
	"◒"
];
function applyDock(event) {
	if (!event.ok) {
		benchError.set(event.error || "Не удалось открыть окно проверки");
		return;
	}
	benchError.set("");
	benchReport.set("");
	benchStatus.set({
		status: "running",
		stages: []
	});
	benchPanel.set(true);
}
function applyStatus(event) {
	if (event.reportText) benchReport.set(event.reportText);
	benchStatus.set(event);
}
function closeBenchPanel() {
	benchPanel.set(false);
}
function detail(stage) {
	const lines = [`Первый кадр: ${Math.round(stage.firstFrameCallbackMs)} мс`];
	if (typeof stage.callbackFps === "number") lines.push(`Кадры: ${Math.round(stage.callbackFps)} в секунду`);
	if (typeof stage.generatedMs === "number") lines.push(`Подготовка списка: ${Math.round(stage.generatedMs)} мс`);
	if (stage.scrollJumps?.length) lines.push(`Прокрутка: ${stage.scrollJumps.map((jump) => `${Math.round(jump.fraction * 100)}% ${Math.round(jump.frameCallbackMs)} мс`).join(", ")}`);
	if (stage.cpuPeakPercentOfMachine !== null) lines.push(`CPU: ${formatPercent(stage.cpuPeakPercentOfMachine)}`);
	if (stage.residentPeakBytes !== null) lines.push(`Память: ${formatBytes(stage.residentPeakBytes)}`);
	return lines.join("\n");
}
function BenchmarkPanel(props) {
	effect(() => {
		props.ask("benchmark.status");
		const poll = setInterval(() => props.ask("benchmark.status"), 400);
		const ticker = setInterval(() => spin.set((spin() + 1) % frames.length), 160);
		return () => {
			clearInterval(poll);
			clearInterval(ticker);
		};
	});
	const status = benchStatus();
	const running = !status || status.status === "running";
	const done = new Map((status?.stages ?? []).map((stage) => [stage.id, stage]));
	const colors = props.colors;
	return (() => {
		const __nsh_hv0 = element("scroll");
		prop(__nsh_hv0, "class", "min-h-0 flex-1");
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "style", {
			padding: 20,
			gap: 14
		});
		const __nsh_hv2 = element("view");
		prop(__nsh_hv2, "class", "flex-row items-center");
		prop(__nsh_hv2, "style", { gap: 10 });
		const __nsh_hv4 = element("view");
		prop(__nsh_hv4, "class", "min-w-0 flex-1");
		const __nsh_hv5 = element("text");
		bindProp(__nsh_hv5, "style", () => ({
			color: colors.foreground,
			fontSize: 20
		}));
		insert(__nsh_hv5, running ? "Идёт проверка" : "Проверка");
		const __nsh_hv6 = element("text");
		prop(__nsh_hv6, "class", "text-[14px]");
		bindProp(__nsh_hv6, "style", () => ({
			color: colors.muted,
			marginTop: 2
		}));
		insert(__nsh_hv6, () => status?.error || status?.summary || "Отдельное окно на временных данных. Здесь только этапы.");
		append(__nsh_hv4, __nsh_hv5);
		append(__nsh_hv4, __nsh_hv6);
		append(__nsh_hv2, __nsh_hv4);
		insert(__nsh_hv2, () => running && (() => {
			const __nsh_hv3 = element("text");
			bindProp(__nsh_hv3, "style", () => ({
				color: colors.accent,
				fontSize: 20,
				width: 22
			}));
			insert(__nsh_hv3, () => frames[spin()]);
			return __nsh_hv3;
		})(), __nsh_hv4);
		const __nsh_hv7 = element("view");
		prop(__nsh_hv7, "class", "rounded-xl border");
		bindProp(__nsh_hv7, "style", () => ({
			backgroundColor: colors.card,
			borderColor: colors.border
		}));
		insert(__nsh_hv7, () => stagePlan().map((item, index) => {
			const stage = done.get(item.id);
			const state = stage ? "done" : status?.current === item.id ? "running" : "pending";
			const open = expanded() === item.id && !!stage;
			return (() => {
				const __nsh_hv8 = element("view");
				bindProp(__nsh_hv8, "key", () => item.id);
				prop(__nsh_hv8, "onPress", () => {
					if (!stage) return;
					expanded.set(open ? "" : item.id);
				});
				prop(__nsh_hv8, "role", "button");
				bindProp(__nsh_hv8, "accessibilityLabel", () => `${item.label}: ${state === "done" ? "готово" : state === "running" ? "сейчас" : "ожидает"}`);
				bindProp(__nsh_hv8, "style", () => ({
					paddingLeft: 14,
					paddingRight: 14,
					paddingTop: 11,
					paddingBottom: 11,
					borderTopWidth: index === 0 ? 0 : 1,
					borderColor: colors.border,
					cursor: stage ? "pointer" : "default"
				}));
				const __nsh_hv9 = element("view");
				prop(__nsh_hv9, "class", "flex-row items-center");
				prop(__nsh_hv9, "style", { gap: 10 });
				const __nsh_hv10 = element("view");
				prop(__nsh_hv10, "class", "items-center justify-center");
				prop(__nsh_hv10, "style", {
					width: 18,
					height: 18
				});
				insert(__nsh_hv10, [
					() => state === "running" && (() => {
						const __nsh_hv11 = element("text");
						bindProp(__nsh_hv11, "style", () => ({
							color: colors.accent,
							fontSize: 16
						}));
						insert(__nsh_hv11, () => frames[spin()]);
						return __nsh_hv11;
					})(),
					() => state === "done" && component(Glyph, {
						name: "check",
						size: 14,
						get color() {
							return colors.accent;
						}
					}),
					() => state === "pending" && (() => {
						const __nsh_hv12 = element("view");
						prop(__nsh_hv12, "class", "rounded-full border");
						bindProp(__nsh_hv12, "style", () => ({
							width: 8,
							height: 8,
							borderColor: colors.border
						}));
						return __nsh_hv12;
					})()
				]);
				const __nsh_hv13 = element("text");
				prop(__nsh_hv13, "class", "min-w-0 flex-1");
				bindProp(__nsh_hv13, "style", () => ({
					color: state === "pending" ? colors.muted : colors.foreground,
					fontSize: 16
				}));
				insert(__nsh_hv13, () => item.label);
				append(__nsh_hv9, __nsh_hv10);
				append(__nsh_hv9, __nsh_hv13);
				insert(__nsh_hv9, () => stage && (() => {
					const __nsh_hv14 = element("text");
					prop(__nsh_hv14, "class", "text-[14px]");
					bindProp(__nsh_hv14, "style", () => ({ color: colors.muted }));
					const __nsh_hv15 = text(" мс");
					append(__nsh_hv14, __nsh_hv15);
					insert(__nsh_hv14, () => Math.round(stage.firstFrameCallbackMs), __nsh_hv15);
					return __nsh_hv14;
				})());
				append(__nsh_hv8, __nsh_hv9);
				insert(__nsh_hv8, () => open && stage && (() => {
					const __nsh_hv16 = element("text");
					prop(__nsh_hv16, "class", "text-[14px]");
					bindProp(__nsh_hv16, "style", () => ({
						color: colors.muted,
						marginTop: 8,
						marginLeft: 28
					}));
					insert(__nsh_hv16, () => detail(stage));
					return __nsh_hv16;
				})());
				return __nsh_hv8;
			})();
		}));
		const __nsh_hv18 = element("view");
		prop(__nsh_hv18, "class", "flex-row");
		prop(__nsh_hv18, "style", { gap: 8 });
		const __nsh_hv19 = element("view");
		bindProp(__nsh_hv19, "onPress", () => props.onDismiss);
		prop(__nsh_hv19, "role", "button");
		prop(__nsh_hv19, "accessibilityLabel", running ? "Остановить" : "Закрыть");
		prop(__nsh_hv19, "class", "rounded-lg border px-3 py-2");
		bindProp(__nsh_hv19, "style", () => ({
			borderColor: colors.border,
			cursor: "pointer"
		}));
		const __nsh_hv20 = element("text");
		bindProp(__nsh_hv20, "style", () => ({
			color: colors.foreground,
			fontSize: 15
		}));
		insert(__nsh_hv20, running ? "Остановить" : "Закрыть");
		append(__nsh_hv19, __nsh_hv20);
		append(__nsh_hv18, __nsh_hv19);
		insert(__nsh_hv18, () => benchReport() !== "" && (() => {
			const __nsh_hv21 = element("view");
			prop(__nsh_hv21, "onPress", () => void Clipboard.writeText(benchReport()));
			prop(__nsh_hv21, "role", "button");
			prop(__nsh_hv21, "accessibilityLabel", "Скопировать отчёт JSON");
			prop(__nsh_hv21, "class", "rounded-lg border px-3 py-2");
			bindProp(__nsh_hv21, "style", () => ({
				borderColor: colors.border,
				cursor: "pointer"
			}));
			const __nsh_hv22 = element("text");
			bindProp(__nsh_hv22, "style", () => ({
				color: colors.foreground,
				fontSize: 15
			}));
			const __nsh_hv23 = text("Скопировать JSON");
			append(__nsh_hv22, __nsh_hv23);
			append(__nsh_hv21, __nsh_hv22);
			return __nsh_hv21;
		})());
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv7);
		append(__nsh_hv1, __nsh_hv18);
		insert(__nsh_hv1, () => status?.reportPath && (() => {
			const __nsh_hv17 = element("text");
			prop(__nsh_hv17, "class", "text-[14px]");
			bindProp(__nsh_hv17, "style", () => ({ color: colors.muted }));
			insert(__nsh_hv17, () => status.reportPath);
			return __nsh_hv17;
		})(), __nsh_hv18);
		append(__nsh_hv0, __nsh_hv1);
		return __nsh_hv0;
	})();
}

//#endregion
//#region body-map-data.ts
const BODY_SILHOUETTES = [{
	transform: "translate(39 43) scale(0.3333333333)",
	paths: [{
		d: "M0.121 0.925 C46.270 -0.702 92.399 9.892 121.807 39.973 C151.501 70.346 164.147 120.588 162.753 162.566 C162.395 173.358 161.109 183.604 164.536 193.370 C167.842 202.793 175.536 211.769 178.271 221.640 C183.806 241.613 169.038 265.250 157.505 284.590 C145.540 304.654 137.058 320.095 128.878 340.927 C120.594 362.023 112.621 388.648 114.074 411.777 C116.856 456.062 154.196 487.526 191.697 513.497 C227.266 538.129 262.980 557.819 303.439 570.754 C347.304 584.777 396.747 590.860 431.455 618.777 C465.651 646.281 485.544 694.980 493.681 739.501 C497.526 760.537 498.746 780.641 495.616 801.723 C492.354 823.703 484.363 846.745 481.941 868.370 C480.651 879.885 480.940 890.999 484.528 901.869 C487.994 912.370 494.538 922.643 499.715 933.327 C509.999 954.549 514.887 977.387 516.243 1000.008 C517.441 1020.002 515.880 1039.826 515.405 1060.194 C514.896 1081.955 515.627 1104.336 522.838 1124.217 C530.613 1145.651 545.919 1164.180 559.117 1183.927 C572.028 1203.245 582.921 1223.729 591.098 1244.894 C622.104 1325.146 614.068 1415.179 636.148 1497.929 C641.953 1519.682 649.838 1540.932 657.801 1562.637 C665.519 1583.673 673.311 1605.137 689.283 1619.762 C706.042 1635.108 731.810 1642.924 748.057 1658.074 C764.070 1673.005 770.835 1695.060 789.594 1711.793 C799.665 1720.775 813.191 1728.223 816.420 1737.818 C819.405 1746.690 813.586 1757.396 805.232 1761.010 C796.345 1764.853 784.590 1760.674 772.691 1751.481 C761.389 1742.749 749.958 1729.495 743.648 1726.110 C731.063 1719.359 738.857 1751.873 747.278 1774.916 C755.844 1798.355 765.059 1811.993 775.720 1835.382 C786.432 1858.881 798.603 1892.223 785.222 1899.874 C778.867 1903.508 766.748 1901.347 759.769 1895.257 C752.658 1889.053 750.884 1878.771 746.691 1866.410 C738.019 1840.844 718.998 1806.386 715.283 1812.552 C713.511 1815.494 715.222 1827.679 717.403 1838.194 C719.554 1848.564 722.163 1857.308 725.860 1868.290 C733.471 1890.900 745.691 1922.993 734.255 1933.128 C728.123 1938.563 715.189 1937.684 707.811 1929.886 C700.901 1922.582 698.864 1909.208 696.371 1896.719 C691.398 1871.812 684.607 1850.423 676.651 1831.588 C674.529 1826.564 672.323 1821.722 671.162 1822.235 C670.149 1822.684 669.930 1827.212 669.922 1831.909 C669.905 1841.964 670.852 1852.787 673.572 1864.710 C678.916 1888.128 691.106 1915.790 681.025 1929.427 C675.802 1936.493 664.601 1939.793 657.597 1934.109 C651.243 1928.953 648.343 1916.401 646.226 1904.656 C641.847 1880.366 640.813 1859.524 634.709 1840.698 C631.371 1830.402 626.516 1820.708 624.641 1824.546 C622.971 1827.963 623.663 1842.109 625.189 1856.146 C626.867 1871.586 629.553 1886.896 625.264 1894.444 C620.991 1901.965 609.794 1901.780 603.046 1896.874 C590.149 1887.499 593.505 1860.880 591.850 1836.966 C588.518 1788.836 564.883 1751.660 562.873 1708.335 C561.845 1686.176 566.473 1662.408 564.417 1640.047 C562.283 1616.842 552.950 1595.152 542.599 1574.124 C522.220 1532.723 497.897 1493.893 472.446 1454.854 C447.148 1416.048 420.735 1377.035 406.825 1333.747 C392.643 1289.611 391.458 1241.030 385.015 1194.619 C381.812 1171.546 377.309 1149.010 368.499 1127.900 C359.947 1107.407 347.335 1088.257 339.384 1065.755 C335.059 1053.516 332.113 1040.285 327.380 1028.898 C325.412 1024.160 323.133 1019.741 320.946 1018.980 C318.816 1018.239 316.773 1020.962 314.795 1024.106 C305.743 1038.500 298.087 1061.714 289.769 1084.150 C273.354 1128.427 254.360 1169.676 252.882 1213.269 C251.455 1255.323 266.329 1299.558 269.640 1342.690 C271.355 1365.038 269.966 1387.091 274.238 1408.711 C278.577 1430.670 288.756 1452.184 296.008 1474.168 C303.161 1495.852 307.468 1517.994 311.410 1540.034 C315.559 1563.228 319.305 1586.309 322.944 1609.519 C350.204 1783.401 371.444 1964.522 318.216 2136.259 C304.998 2178.904 287.189 2220.970 286.565 2264.205 C286.265 2284.965 289.928 2305.995 289.595 2327.362 C289.255 2349.221 284.733 2371.433 284.899 2392.812 C285.236 2436.267 304.943 2476.278 317.953 2518.548 C330.530 2559.412 336.848 2602.389 336.588 2644.636 C336.037 2734.051 306.015 2820.200 280.786 2907.648 C268.624 2949.805 257.575 2992.265 257.775 3034.714 C257.969 3075.751 268.677 3116.778 270.183 3159.186 C270.988 3181.832 269.168 3204.871 277.731 3223.041 C286.387 3241.410 305.653 3254.803 324.953 3271.209 C344.007 3287.407 363.094 3306.542 358.507 3320.030 C353.758 3333.995 323.630 3341.905 298.935 3345.082 C274.443 3348.232 255.294 3346.726 233.938 3347.618 C212.349 3348.519 188.504 3351.871 165.097 3348.478 C153.331 3346.772 141.675 3343.361 133.630 3335.767 C125.690 3328.272 121.267 3316.702 120.355 3305.274 C119.492 3294.443 121.783 3283.740 125.515 3273.093 C128.479 3264.636 132.352 3256.214 134.178 3247.695 C138.843 3225.922 130.130 3203.510 128.890 3181.748 C127.652 3160.016 133.866 3138.932 138.071 3117.488 C146.512 3074.450 146.862 3029.963 144.252 2985.714 C141.695 2942.361 136.297 2899.235 126.266 2857.142 C116.008 2814.089 100.903 2772.117 90.228 2729.011 C80.044 2687.893 73.891 2645.743 80.110 2603.905 C86.464 2561.154 105.736 2518.728 108.884 2476.437 C112.025 2434.248 99.118 2392.193 90.861 2349.790 C82.705 2307.908 79.083 2265.687 73.132 2223.740 C61.174 2139.458 39.809 2056.285 27.591 1971.877 C21.444 1929.408 17.612 1886.625 13.708 1843.819 C11.731 1822.142 9.735 1800.458 12.747 1778.123 C14.328 1766.402 17.288 1754.500 14.408 1743.564 C11.952 1734.242 5.253 1725.621 -0.505 1725.513 C-7.404 1725.383 -12.954 1737.469 -14.739 1749.317 C-16.422 1760.491 -14.758 1771.454 -13.849 1782.455 C-12.101 1803.620 -13.151 1824.923 -14.734 1846.093 C-17.879 1888.136 -23.127 1929.655 -29.700 1971.070 C-43.140 2055.737 -62.121 2139.966 -74.167 2224.762 C-80.336 2268.191 -84.686 2311.769 -93.076 2355.193 C-101.268 2397.592 -113.312 2439.844 -109.553 2482.136 C-105.726 2525.185 -85.524 2568.275 -79.992 2611.458 C-74.631 2653.301 -83.043 2695.233 -93.824 2736.316 C-105.381 2780.356 -119.660 2823.422 -129.882 2867.835 C-139.320 2908.836 -145.300 2950.986 -146.994 2992.818 C-148.700 3034.937 -146.060 3076.735 -138.746 3118.482 C-134.838 3140.784 -129.596 3163.071 -130.844 3184.750 C-131.981 3204.512 -138.512 3223.768 -135.585 3245.030 C-132.405 3268.132 -118.060 3293.601 -121.676 3312.897 C-125.348 3332.494 -147.546 3345.723 -170.602 3349.614 C-192.695 3353.342 -215.576 3348.496 -235.925 3346.850 C-256.856 3345.157 -275.109 3346.850 -299.408 3344.402 C-323.567 3341.968 -353.702 3335.441 -359.875 3322.325 C-365.855 3309.619 -349.349 3290.731 -331.311 3274.881 C-312.185 3258.074 -291.336 3244.683 -281.634 3226.297 C-271.943 3207.934 -273.370 3184.589 -272.253 3161.548 C-270.102 3117.215 -258.531 3074.006 -258.865 3030.792 C-259.188 2988.883 -270.709 2946.969 -282.446 2905.573 C-306.251 2821.618 -330.949 2739.795 -335.546 2653.323 C-337.997 2607.214 -334.733 2559.783 -317.418 2515.844 C-308.696 2493.712 -296.410 2472.467 -291.673 2450.330 C-287.408 2430.401 -289.262 2409.749 -289.390 2388.887 C-289.646 2347.202 -283.010 2304.678 -286.841 2263.456 C-290.934 2219.402 -306.982 2176.834 -319.207 2133.472 C-342.370 2051.309 -351.808 1966.292 -350.275 1881.666 C-348.679 1793.534 -335.184 1705.826 -323.349 1618.365 C-317.158 1572.604 -311.420 1526.911 -297.271 1482.643 C-290.097 1460.195 -280.759 1438.114 -276.115 1415.132 C-271.581 1392.693 -271.521 1369.396 -269.930 1346.756 C-268.381 1324.711 -265.381 1303.289 -261.337 1281.114 C-257.454 1259.824 -252.609 1237.839 -252.508 1216.736 C-252.299 1173.321 -272.170 1133.641 -288.067 1090.850 C-296.761 1067.449 -304.266 1043.118 -313.393 1024.820 C-315.333 1020.933 -317.345 1017.317 -319.508 1017.426 C-321.815 1017.541 -324.293 1021.890 -326.467 1026.721 C-331.115 1037.048 -334.377 1049.577 -338.655 1061.215 C-347.485 1085.234 -360.645 1105.457 -370.016 1127.210 C-378.396 1146.664 -383.745 1167.341 -387.322 1188.555 C-394.997 1234.085 -394.507 1282.086 -407.542 1326.043 C-420.702 1370.425 -447.651 1410.683 -473.339 1449.972 C-498.575 1488.571 -522.593 1526.234 -543.889 1567.822 C-554.848 1589.225 -565.085 1611.667 -567.896 1634.590 C-570.480 1655.660 -566.789 1677.137 -567.666 1698.821 C-568.568 1721.126 -574.304 1743.650 -581.097 1764.760 C-588.066 1786.419 -596.148 1806.589 -598.270 1830.343 C-600.247 1852.480 -597.048 1877.729 -608.215 1893.266 C-614.001 1901.317 -623.644 1906.760 -629.025 1902.042 C-634.164 1897.534 -635.414 1883.754 -634.691 1870.415 C-633.999 1857.650 -631.501 1845.290 -631.260 1837.048 C-630.991 1827.909 -633.498 1823.835 -636.450 1827.004 C-642.216 1833.190 -649.683 1866.984 -651.697 1890.166 C-652.745 1902.229 -652.316 1911.418 -658.174 1920.755 C-663.452 1929.169 -673.837 1937.702 -680.456 1938.150 C-695.172 1939.145 -691.282 1900.181 -685.347 1877.991 C-682.338 1866.740 -678.803 1859.801 -676.520 1847.476 C-675.373 1841.283 -674.542 1833.731 -674.912 1828.626 C-675.250 1823.954 -676.595 1821.331 -678.308 1822.102 C-682.110 1823.811 -687.727 1842.236 -691.552 1854.180 C-694.540 1863.513 -696.434 1868.890 -698.768 1877.092 C-704.803 1898.301 -713.782 1938.404 -729.665 1938.591 C-737.420 1938.682 -746.821 1929.256 -748.305 1918.816 C-749.677 1909.165 -744.284 1898.647 -739.513 1887.732 C-729.220 1864.178 -721.828 1838.773 -720.330 1820.447 C-720.004 1816.457 -719.957 1812.803 -721.257 1812.411 C-722.499 1812.036 -724.970 1814.637 -727.407 1817.768 C-733.183 1825.193 -738.767 1835.605 -743.910 1847.365 C-753.679 1869.705 -761.857 1896.908 -778.193 1901.849 C-786.769 1904.443 -797.594 1900.901 -799.518 1891.653 C-801.439 1882.420 -794.487 1867.500 -789.066 1855.330 C-778.037 1830.569 -773.345 1817.194 -762.758 1794.465 C-752.325 1772.066 -736.166 1740.582 -742.458 1731.094 C-745.700 1726.207 -754.900 1727.157 -763.139 1735.084 C-771.338 1742.974 -778.586 1757.773 -790.968 1761.769 C-803.479 1765.807 -821.232 1758.816 -824.258 1751.493 C-827.057 1744.718 -817.252 1737.659 -809.241 1729.340 C-792.896 1712.367 -784.017 1690.149 -769.046 1674.114 C-753.030 1656.960 -730.043 1646.881 -711.520 1632.398 C-676.719 1605.185 -657.680 1562.423 -645.932 1518.791 C-623.192 1434.331 -627.773 1346.614 -601.429 1263.895 C-594.385 1241.778 -585.130 1220.019 -573.236 1200.071 C-562.375 1181.854 -549.314 1165.149 -538.775 1146.614 C-527.449 1126.697 -519.038 1104.667 -517.991 1082.228 C-517.028 1061.579 -522.301 1040.582 -522.292 1019.698 C-522.287 1008.270 -520.700 996.875 -518.738 985.641 C-516.916 975.208 -514.769 964.913 -511.797 954.635 C-508.529 943.337 -504.263 932.059 -499.076 921.412 C-494.077 911.153 -488.223 901.479 -486.088 890.948 C-481.944 870.515 -491.802 846.854 -496.796 825.308 C-501.695 804.171 -501.913 785.070 -499.841 764.208 C-495.333 718.809 -479.983 665.074 -447.588 633.178 C-415.730 601.811 -367.390 591.564 -323.672 577.785 C-280.739 564.253 -242.264 547.315 -202.164 523.844 C-162.823 500.817 -121.917 471.500 -112.338 429.921 C-107.343 408.239 -110.867 383.222 -116.386 361.015 C-121.823 339.140 -129.195 319.990 -140.806 300.789 C-153.049 280.541 -170.006 260.235 -169.405 236.986 C-169.122 226.043 -164.949 214.448 -162.169 204.206 C-159.295 193.621 -157.909 184.483 -156.527 174.339 C-151.425 136.890 -146.381 85.741 -121.819 52.609 C-95.784 17.491 -47.820 2.615 0.121 0.925 Z",
		transform: "translate(833.59375,7.734375)"
	}]
}, {
	transform: "translate(649 43) scale(0.3333333333)",
	paths: [{
		d: "M0.301 0.736 C45.651 -0.621 90.486 9.113 120.719 38.155 C151.719 67.934 167.367 118.013 162.657 160.657 C161.544 170.735 159.294 180.397 162.269 189.086 C165.257 197.808 173.510 205.548 176.954 214.746 C184.003 233.573 170.898 258.506 160.450 277.676 C149.477 297.810 141.434 311.588 131.934 331.741 C122.659 351.417 111.995 377.169 110.433 399.693 C107.258 445.466 141.672 477.910 177.804 506.069 C211.101 532.017 245.858 554.326 285.130 567.529 C327.704 581.841 375.583 585.452 412.692 608.375 C449.720 631.248 476.025 673.350 489.182 716.880 C495.741 738.581 499.033 760.636 496.728 782.986 C494.585 803.762 487.605 824.792 484.813 844.912 C481.766 866.862 483.703 887.728 490.884 908.590 C498.336 930.235 511.433 951.876 517.500 974.718 C528.848 1017.447 515.592 1064.381 525.462 1105.853 C535.445 1147.803 569.088 1184.164 590.685 1223.616 C632.248 1299.544 629.189 1386.918 642.728 1472.821 C649.847 1517.987 661.554 1562.747 687.241 1598.429 C700.168 1616.386 716.636 1632.044 735.082 1645.509 C753.864 1659.219 774.698 1670.657 787.608 1689.216 C794.166 1698.644 798.679 1709.909 807.757 1719.150 C816.630 1728.182 829.864 1735.280 831.131 1743.490 C832.419 1751.833 821.350 1761.324 810.579 1762.364 C800.168 1763.369 790.035 1756.480 780.098 1746.920 C769.763 1736.975 759.639 1724.140 754.711 1723.833 C750.113 1723.546 750.038 1734.163 751.707 1744.777 C755.235 1767.204 766.551 1789.614 777.334 1810.487 C788.037 1831.207 798.215 1850.412 801.400 1875.035 C803.034 1887.665 802.829 1901.721 795.949 1904.222 C789.302 1906.637 776.425 1898.265 769.035 1888.939 C761.098 1878.921 759.493 1867.803 755.004 1855.278 C750.682 1843.224 743.689 1829.867 737.797 1821.415 C732.628 1814.000 728.307 1810.360 727.239 1815.147 C726.115 1820.186 728.598 1834.567 732.239 1846.704 C739.775 1871.825 752.272 1887.329 752.211 1911.495 C752.179 1924.087 748.737 1939.030 741.941 1940.423 C735.315 1941.781 725.499 1930.254 719.230 1919.667 C707.271 1899.474 708.212 1882.700 701.063 1857.240 C696.980 1842.700 690.259 1825.328 686.626 1822.862 C683.641 1820.836 682.739 1828.868 683.442 1837.541 C684.948 1856.119 693.816 1877.636 697.889 1902.747 C699.955 1915.489 700.787 1929.156 695.596 1934.078 C690.567 1938.845 679.887 1935.408 672.799 1929.100 C657.826 1915.773 658.884 1889.634 655.015 1863.833 C653.035 1850.628 649.764 1837.512 645.771 1830.838 C642.231 1824.924 638.123 1824.070 637.289 1829.875 C635.575 1841.810 647.701 1881.897 638.100 1896.188 C632.679 1904.257 620.333 1904.103 614.367 1897.160 C608.488 1890.319 608.804 1876.886 608.017 1864.072 C604.965 1814.348 585.316 1773.935 578.282 1729.427 C571.870 1688.853 575.941 1644.875 565.086 1605.679 C553.044 1562.197 522.633 1524.601 495.692 1485.671 C442.634 1409.006 403.033 1327.173 392.467 1235.350 C387.161 1189.234 389.179 1140.597 361.077 1102.543 C357.410 1097.578 353.230 1092.792 349.777 1087.880 C346.524 1083.252 343.916 1078.511 341.572 1073.374 C336.941 1063.226 333.339 1051.534 328.606 1040.722 C326.191 1035.207 323.482 1029.921 320.669 1026.900 C317.844 1023.867 314.913 1023.118 312.537 1024.762 C308.254 1027.726 305.773 1038.465 302.508 1048.854 C288.686 1092.838 260.821 1130.550 251.771 1171.696 C242.858 1212.222 252.198 1256.078 257.251 1298.759 C259.847 1320.682 261.312 1342.294 265.040 1363.668 C268.931 1385.977 275.289 1408.026 281.350 1430.179 C292.146 1469.641 302.001 1509.431 310.723 1549.342 C329.737 1636.344 343.364 1723.919 352.511 1812.645 C361.674 1901.527 366.343 1991.564 344.520 2078.746 C333.537 2122.623 315.843 2165.778 306.904 2209.455 C298.221 2251.874 297.796 2294.787 298.384 2339.052 C298.678 2361.137 299.224 2383.560 301.833 2404.988 C304.709 2428.602 310.089 2451.009 316.075 2473.965 C326.726 2514.816 339.296 2557.405 343.809 2599.722 C353.283 2688.542 327.269 2776.162 301.931 2863.187 C277.440 2947.302 253.581 3030.860 263.464 3116.706 C265.884 3137.727 270.327 3158.885 271.809 3180.326 C273.210 3200.597 271.964 3221.120 279.248 3237.917 C287.892 3257.851 308.548 3272.536 331.408 3289.115 C342.765 3297.351 354.665 3306.054 354.724 3313.430 C354.779 3320.500 343.957 3326.350 333.241 3330.648 C292.975 3346.800 254.216 3341.039 208.198 3345.125 C184.625 3347.218 159.148 3351.894 143.547 3342.395 C127.477 3332.609 121.888 3307.781 123.789 3284.759 C125.630 3262.471 134.491 3241.875 134.836 3220.503 C135.177 3199.370 127.190 3177.478 128.609 3156.392 C130.044 3135.066 141.101 3114.564 145.929 3093.368 C150.605 3072.839 149.437 3051.660 147.894 3030.601 C141.441 2942.531 128.416 2856.574 105.480 2771.278 C94.064 2728.824 80.193 2686.535 82.915 2643.107 C84.299 2621.034 89.969 2598.667 96.356 2576.994 C103.064 2554.229 110.563 2532.229 115.309 2509.541 C119.690 2488.593 121.725 2467.059 118.951 2445.866 C116.258 2425.294 109.032 2405.043 103.425 2384.683 C91.839 2342.615 87.161 2300.078 82.081 2257.298 C76.973 2214.289 71.460 2171.035 61.966 2128.677 C52.451 2086.226 38.937 2044.675 32.685 2001.394 C26.734 1960.203 27.360 1917.445 23.124 1877.714 C20.978 1857.588 17.584 1838.239 16.346 1814.104 C15.701 1801.536 15.640 1787.670 10.514 1781.978 C5.636 1776.563 -3.828 1778.549 -9.947 1783.991 C-23.026 1795.621 -20.826 1823.035 -20.928 1847.043 C-21.019 1868.577 -22.962 1887.371 -25.026 1906.584 C-29.344 1946.764 -34.193 1988.774 -41.449 2030.080 C-56.103 2113.503 -80.576 2194.060 -88.481 2278.019 C-90.561 2300.110 -91.494 2322.436 -95.149 2344.135 C-98.873 2366.246 -105.423 2387.706 -111.515 2409.888 C-116.480 2427.968 -121.142 2446.528 -121.601 2464.628 C-122.160 2486.657 -116.496 2508.004 -110.112 2529.697 C-97.754 2571.696 -82.702 2614.986 -83.083 2657.751 C-83.463 2700.452 -99.230 2742.631 -110.788 2784.586 C-122.725 2827.917 -130.173 2871.011 -138.217 2915.038 C-145.649 2955.723 -153.590 2997.206 -152.697 3038.358 C-151.740 3082.429 -140.652 3126.120 -138.067 3169.666 C-135.522 3212.548 -141.224 3255.289 -132.954 3299.567 C-130.725 3311.505 -127.479 3323.555 -133.802 3331.916 C-139.710 3339.728 -153.968 3344.319 -165.686 3346.191 C-176.895 3347.981 -185.780 3347.281 -196.144 3347.036 C-206.149 3346.801 -217.534 3346.989 -227.861 3346.330 C-249.606 3344.943 -266.662 3339.798 -289.357 3338.656 C-312.342 3337.499 -341.111 3340.447 -352.330 3327.371 C-358.367 3320.336 -359.323 3308.663 -353.567 3300.257 C-348.021 3292.157 -336.239 3287.092 -325.948 3280.507 C-304.529 3266.803 -289.563 3246.517 -282.581 3225.081 C-276.131 3205.279 -276.493 3184.496 -274.814 3163.073 C-273.136 3141.653 -269.417 3119.593 -267.623 3097.836 C-260.214 3008.003 -285.615 2923.344 -310.060 2836.920 C-333.486 2754.097 -356.035 2669.654 -341.941 2585.509 C-334.146 2538.970 -315.141 2492.523 -308.437 2446.981 C-305.256 2425.367 -304.844 2403.956 -302.998 2381.720 C-301.360 2361.984 -298.590 2341.597 -297.850 2321.489 C-294.644 2234.419 -329.479 2152.571 -345.981 2067.897 C-362.727 1981.968 -360.594 1893.129 -351.233 1806.028 C-341.632 1716.690 -324.426 1629.180 -307.757 1540.643 C-303.675 1518.962 -299.625 1497.219 -292.408 1476.313 C-284.868 1454.469 -273.872 1433.540 -268.811 1411.260 C-263.783 1389.128 -264.613 1365.663 -262.243 1343.066 C-259.956 1321.270 -254.693 1300.281 -250.770 1278.567 C-243.189 1236.609 -240.613 1191.947 -254.131 1152.675 C-261.324 1131.776 -273.076 1112.403 -282.172 1090.302 C-291.123 1068.552 -297.502 1044.159 -306.692 1028.775 C-309.042 1024.841 -311.576 1021.496 -314.137 1021.458 C-316.492 1021.424 -318.869 1024.184 -321.149 1028.432 C-323.521 1032.850 -325.786 1038.878 -327.915 1044.550 C-330.228 1050.716 -332.380 1056.462 -334.992 1061.956 C-344.984 1082.975 -361.717 1100.315 -372.431 1119.990 C-393.681 1159.016 -391.252 1207.232 -397.208 1252.333 C-409.150 1342.763 -454.804 1420.672 -506.512 1496.970 C-533.385 1536.624 -561.893 1575.842 -571.801 1620.338 C-580.941 1661.387 -574.249 1706.929 -585.092 1748.474 C-590.877 1770.640 -601.653 1791.669 -605.480 1814.390 C-609.236 1836.691 -606.299 1860.623 -614.505 1882.511 C-618.534 1893.260 -625.251 1903.516 -631.348 1903.894 C-636.927 1904.240 -641.986 1896.314 -643.896 1885.208 C-647.812 1862.434 -638.484 1826.287 -642.620 1825.307 C-644.862 1824.775 -651.060 1834.577 -654.426 1844.489 C-657.709 1854.157 -658.298 1863.929 -659.780 1875.834 C-662.795 1900.041 -669.507 1933.064 -684.330 1935.898 C-691.695 1937.307 -701.064 1931.261 -703.637 1922.586 C-706.062 1914.410 -702.450 1903.898 -699.024 1892.375 C-691.830 1868.179 -685.460 1839.527 -687.479 1828.258 C-687.991 1825.402 -689.041 1823.663 -690.547 1824.841 C-691.944 1825.935 -693.732 1829.540 -695.682 1833.790 C-699.690 1842.530 -704.378 1853.999 -707.450 1865.449 C-713.775 1889.023 -713.246 1912.520 -727.917 1928.193 C-735.769 1936.581 -747.974 1942.727 -753.521 1937.358 C-758.499 1932.540 -758.115 1918.446 -756.284 1906.769 C-752.491 1882.579 -742.488 1868.760 -735.404 1844.580 C-731.400 1830.913 -728.328 1813.937 -730.621 1811.281 C-732.782 1808.778 -739.709 1818.999 -745.857 1829.565 C-752.105 1840.302 -757.549 1851.397 -761.834 1862.837 C-765.636 1872.989 -768.525 1883.414 -775.855 1891.685 C-783.723 1900.563 -796.708 1906.960 -802.752 1903.501 C-808.908 1899.979 -807.866 1886.236 -805.666 1873.921 C-801.321 1849.593 -792.455 1830.842 -781.540 1810.554 C-770.319 1789.700 -756.933 1767.222 -755.213 1744.418 C-754.384 1733.419 -756.269 1722.344 -760.940 1724.495 C-765.353 1726.526 -772.253 1740.362 -782.048 1748.885 C-803.245 1767.329 -838.001 1760.885 -834.758 1745.972 C-833.206 1738.836 -822.954 1729.761 -815.055 1720.604 C-806.925 1711.179 -801.287 1701.667 -794.509 1693.043 C-766.954 1657.986 -720.551 1637.627 -692.165 1603.335 C-664.407 1569.800 -653.877 1522.941 -645.903 1478.141 C-638.390 1435.936 -633.144 1395.557 -627.042 1354.056 C-620.699 1310.920 -613.431 1266.572 -592.768 1227.446 C-572.514 1189.096 -539.390 1155.764 -527.567 1115.867 C-516.227 1077.596 -524.486 1033.285 -520.738 992.406 C-518.716 970.359 -513.201 949.310 -501.625 929.081 C-495.565 918.491 -487.844 908.126 -485.157 897.173 C-482.574 886.648 -484.640 875.579 -486.750 864.578 C-494.814 822.543 -503.533 781.512 -497.380 738.801 C-490.741 692.725 -466.794 644.692 -430.149 618.216 C-395.044 592.851 -348.285 587.270 -306.033 574.317 C-262.899 561.094 -224.460 540.188 -186.112 513.845 C-148.335 487.896 -110.645 456.670 -109.027 412.559 C-108.181 389.499 -117.194 362.917 -125.095 341.651 C-132.470 321.799 -138.876 306.579 -149.772 288.094 C-160.819 269.356 -176.480 247.262 -172.825 226.718 C-170.989 216.393 -164.274 206.460 -161.045 196.927 C-157.880 187.579 -158.067 178.617 -157.787 168.913 C-156.679 130.413 -148.232 80.249 -121.594 48.442 C-93.894 15.365 -46.522 2.139 0.301 0.736 Z",
		transform: "translate(846.25,7.734375)"
	}]
}];
const MUSCLE_REGIONS = {
	"Ноги": [
		{
			transform: "translate(213 515) scale(0.3333333333)",
			paths: [{
				d: "M-0.645 5.696 C10.526 5.447 26.875 31.455 31.702 52.383 C36.579 73.531 29.691 89.492 20.901 107.082 C3.396 142.114 -21.649 183.608 -44.670 206.500 C-47.602 209.416 -50.501 212.030 -51.939 209.404 C-53.193 207.115 -53.335 200.842 -53.216 195.331 C-52.973 184.112 -51.647 176.051 -50.265 167.409 C-47.317 148.973 -44.118 127.892 -39.719 109.408 C-35.214 90.480 -29.451 74.275 -23.570 53.108 C-17.703 31.995 -11.719 5.944 -0.645 5.696 Z",
				transform: "translate(60.4375,8.9375)"
			}]
		},
		{
			transform: "translate(387 515) scale(0.3333333333)",
			paths: [{
				d: "M0.428 6.177 C11.916 6.775 18.182 32.744 24.197 54.314 C30.076 75.392 35.715 92.270 39.838 110.598 C43.983 129.028 46.594 148.924 50.267 169.927 C51.885 179.182 53.710 188.653 53.359 196.735 C53.190 200.622 52.517 204.188 50.847 205.561 C49.033 207.052 46.044 205.956 43.148 204.186 C30.446 196.418 19.559 175.653 8.493 157.366 C-2.466 139.257 -13.601 123.577 -22.128 106.499 C-31.059 88.611 -37.129 69.189 -31.211 47.407 C-25.802 27.497 -10.377 5.615 0.428 6.177 Z",
				transform: "translate(41.404052734375,8.70849609375)"
			}]
		},
		{
			transform: "translate(239 516) scale(0.3333333333)",
			paths: [{
				d: "M6.593 6.806 C9.762 3.834 30.879 24.014 47.148 41.993 C63.824 60.421 75.406 76.537 87.551 93.706 C112.173 128.514 139.109 167.649 158.596 207.657 C177.134 245.715 188.932 284.564 193.293 327.204 C197.173 365.148 195.163 406.094 190.150 439.382 C188.860 447.951 187.370 456.013 184.751 455.326 C181.762 454.542 177.301 442.370 173.272 430.675 C165.393 407.806 159.160 386.757 152.530 366.149 C138.875 323.697 123.540 283.113 107.395 241.210 C91.159 199.070 74.104 155.595 57.053 116.281 C48.522 96.609 39.991 77.980 28.170 55.228 C17.252 34.213 3.528 9.681 6.593 6.806 Z",
				transform: "translate(9,12)"
			}]
		},
		{
			transform: "translate(324 516) scale(0.3333333333)",
			paths: [{
				d: "M-4.781 5.240 C-2.688 7.095 -7.399 18.065 -12.805 28.739 C-17.976 38.950 -23.784 48.889 -29.029 58.717 C-40.005 79.281 -48.522 99.356 -56.934 119.857 C-73.502 160.232 -89.666 202.254 -105.701 243.660 C-121.620 284.767 -137.412 325.267 -151.959 366.541 C-159.069 386.713 -165.882 407.070 -173.516 430.530 C-177.278 442.090 -181.239 454.403 -184.282 456.538 C-186.857 458.345 -188.775 452.858 -190.415 446.455 C-197.945 417.064 -199.641 368.362 -194.252 325.966 C-188.752 282.704 -175.876 246.009 -157.525 208.622 C-138.305 169.466 -113.078 129.552 -87.289 95.421 C-74.023 77.866 -60.609 61.840 -45.224 43.317 C-37.770 34.342 -29.854 24.781 -21.836 16.888 C-14.311 9.480 -6.696 3.542 -4.781 5.240 Z",
				transform: "translate(204,9)"
			}]
		},
		{
			transform: "translate(245 547) scale(0.3333333333)",
			paths: [{
				d: "M2.872 6.323 C8.317 4.241 19.421 25.464 28.280 43.207 C37.222 61.115 43.875 75.477 50.660 90.895 C64.209 121.681 78.283 156.673 91.646 189.489 C104.640 221.399 116.961 251.252 117.304 286.634 C117.641 321.395 106.417 361.492 93.085 380.015 C91.300 382.496 89.476 384.590 87.563 384.506 C85.689 384.424 83.730 382.253 81.866 378.977 C77.976 372.140 74.506 360.492 71.268 350.072 C65.054 330.077 59.697 314.608 54.677 298.431 C44.953 267.103 36.491 233.118 28.345 199.219 C19.953 164.292 11.896 129.456 5.498 96.306 C2.563 81.101 -0.022 66.250 -1.194 47.941 C-2.355 29.787 -2.127 8.234 2.872 6.323 Z",
				transform: "translate(9,11)"
			}]
		},
		{
			transform: "translate(343 547) scale(0.3333333333)",
			paths: [{
				d: "M-0.344 6.062 C2.578 6.120 5.073 10.624 5.984 17.336 C6.966 24.573 6.106 34.379 5.130 43.566 C3.150 62.203 0.688 78.296 -2.278 94.509 C-8.447 128.225 -16.798 162.465 -25.698 197.013 C-34.820 232.424 -44.519 268.159 -55.395 301.054 C-60.856 317.573 -66.614 333.375 -72.770 353.853 C-75.721 363.673 -78.764 374.567 -82.465 381.019 C-84.313 384.241 -86.325 386.355 -88.222 386.278 C-89.782 386.215 -91.263 384.672 -92.717 382.855 C-106.177 366.036 -117.218 325.852 -115.982 291.833 C-114.691 256.311 -100.016 227.511 -86.262 195.555 C-72.323 163.168 -59.330 127.540 -46.022 97.444 C-39.268 82.170 -32.433 68.320 -24.530 49.555 C-16.430 30.322 -7.208 5.926 -0.344 6.062 Z",
				transform: "translate(125,9)"
			}]
		},
		{
			transform: "translate(218 561) scale(0.3333333333)",
			paths: [{
				d: "M-1.290 9.168 C4.081 9.982 8.758 19.191 12.255 30.842 C15.902 42.989 18.267 57.791 20.794 71.860 C25.666 98.984 31.143 123.383 37.658 147.860 C51.106 198.386 68.976 249.239 78.013 301.505 C86.653 351.478 87.220 402.741 77.944 452.172 C73.163 477.651 65.767 502.643 57.654 528.109 C53.279 541.842 48.695 555.713 43.168 569.782 C37.876 583.253 31.720 596.906 25.677 596.750 C19.369 596.588 13.185 581.382 7.580 567.141 C2.034 553.047 -2.946 539.899 -7.645 526.654 C-16.624 501.341 -24.582 475.674 -31.543 450.032 C-45.135 399.970 -54.933 350.004 -58.304 297.631 C-61.598 246.450 -58.753 192.970 -52.263 145.610 C-49.120 122.672 -45.122 101.169 -36.764 74.188 C-27.472 44.193 -12.791 7.426 -1.290 9.168 Z",
				transform: "translate(67,9)"
			}]
		},
		{
			transform: "translate(362 561) scale(0.3333333333)",
			paths: [{
				d: "M2.982 8.886 C13.602 4.611 29.198 38.682 39.256 66.565 C49.347 94.540 53.864 116.287 57.768 141.047 C61.455 164.427 64.594 190.495 65.926 215.557 C67.364 242.629 66.693 268.529 64.637 294.861 C60.600 346.571 51.224 399.952 36.783 448.966 C29.145 474.891 20.089 499.594 10.682 527.611 C6.049 541.408 1.330 556.009 -4.300 568.995 C-9.829 581.747 -16.236 592.941 -22.531 593.454 C-28.966 593.979 -35.282 583.340 -40.661 570.625 C-46.138 557.678 -50.643 542.577 -55.033 528.250 C-63.488 500.656 -71.517 475.934 -76.728 450.224 C-86.768 400.694 -86.351 347.500 -76.945 296.477 C-67.242 243.846 -47.976 193.525 -34.038 142.526 C-28.004 120.448 -22.968 98.243 -18.166 74.504 C-15.572 61.683 -13.047 48.415 -9.863 36.083 C-6.497 23.044 -2.395 11.050 2.982 8.886 Z",
				transform: "translate(91,9)"
			}]
		},
		{
			transform: "translate(203 596) scale(0.3333333333)",
			paths: [{
				d: "M-2.303 10.282 C3.155 10.544 -0.627 41.227 -2.979 67.254 C-5.537 95.561 -6.405 118.360 -6.086 142.012 C-5.469 187.770 -0.409 236.719 8.724 284.175 C18.338 334.134 32.467 382.437 48.109 429.820 C56.424 455.008 65.168 479.937 69.435 508.303 C71.463 521.781 72.481 536.035 69.211 548.111 C65.766 560.829 57.566 571.131 48.283 572.270 C38.493 573.471 27.500 564.480 19.725 552.270 C12.508 540.937 8.064 526.831 3.970 513.393 C-3.731 488.118 -10.195 465.203 -15.882 441.751 C-26.738 396.981 -34.759 350.257 -38.437 303.032 C-42.457 251.426 -41.291 199.221 -37.420 148.886 C-35.512 124.071 -32.947 99.711 -27.622 72.912 C-24.871 59.069 -21.383 44.576 -16.532 32.346 C-11.675 20.104 -5.452 10.130 -2.303 10.282 Z",
				transform: "translate(49,12)"
			}]
		},
		{
			transform: "translate(388 596) scale(0.3333333333)",
			paths: [{
				d: "M4.405 9.861 C7.162 9.319 12.738 17.614 17.259 28.765 C22.086 40.668 25.711 55.825 28.629 70.184 C34.073 96.964 37.062 120.968 39.125 145.517 C43.271 194.852 43.680 246.387 39.846 297.123 C36.021 347.743 27.972 397.568 15.345 445.647 C8.898 470.193 1.258 494.284 -6.935 520.404 C-11.060 533.556 -15.326 547.223 -22.665 558.104 C-29.526 568.275 -39.071 576.011 -47.871 575.146 C-57.738 574.176 -66.667 562.395 -70.136 549.049 C-73.230 537.146 -71.980 523.998 -69.901 511.403 C-65.455 484.476 -57.218 460.078 -49.028 435.633 C-33.105 388.110 -17.357 340.410 -7.158 290.452 C2.612 242.594 7.289 192.663 8.864 147.046 C9.658 124.024 9.662 102.100 7.037 74.036 C4.378 45.624 -0.975 10.919 4.405 9.861 Z",
				transform: "translate(79,11)"
			}]
		},
		{
			transform: "translate(281 654) scale(0.3333333333)",
			paths: [{
				d: "M1.031 6.227 C5.307 5.772 10.018 15.729 14.021 26.263 C18.204 37.270 21.615 48.908 24.459 60.274 C29.689 81.167 33.004 101.139 32.499 120.889 C31.935 142.971 26.595 164.774 22.163 188.850 C19.989 200.663 18.034 213.023 15.226 224.434 C12.389 235.966 8.680 246.530 5.621 246.697 C2.782 246.852 0.502 238.059 -1.213 227.688 C-3.063 216.508 -4.256 203.495 -6.192 191.336 C-9.924 167.898 -16.414 147.631 -19.637 126.634 C-22.846 105.732 -22.818 84.107 -18.804 61.780 C-16.830 50.799 -13.892 39.649 -10.492 28.603 C-7.102 17.592 -3.254 6.683 1.031 6.227 Z",
				transform: "translate(31,10)"
			}]
		},
		{
			transform: "translate(329 654) scale(0.3333333333)",
			paths: [{
				d: "M0.146 6.326 C4.533 6.258 8.282 18.541 11.777 30.559 C15.297 42.661 18.559 54.495 20.563 66.260 C24.151 87.328 23.706 108.174 20.492 128.221 C17.112 149.302 10.671 169.499 7.157 193.041 C5.487 204.227 4.478 216.168 2.752 226.559 C1.044 236.839 -1.367 245.603 -4.216 245.912 C-6.936 246.207 -10.055 238.792 -12.567 229.391 C-15.082 219.980 -16.989 208.577 -18.915 197.914 C-23.142 174.518 -27.464 154.677 -28.951 133.757 C-30.502 111.946 -28.970 88.962 -24.034 66.414 C-21.357 54.188 -17.680 42.090 -13.163 29.638 C-9.000 18.165 -4.125 6.392 0.146 6.326 Z",
				transform: "translate(37,11)"
			}]
		},
		{
			transform: "translate(252 687) scale(0.3333333333)",
			paths: [{
				d: "M2.484 8.962 C7.580 7.640 14.828 25.841 20.510 43.655 C26.128 61.267 30.216 78.500 33.328 95.552 C38.953 126.376 41.390 156.608 42.389 186.865 C43.422 218.167 42.917 249.495 39.002 282.397 C36.877 300.263 33.746 318.592 25.046 333.871 C16.910 348.159 3.903 359.778 -9.210 359.927 C-22.404 360.078 -35.707 348.615 -44.241 334.264 C-53.114 319.344 -56.833 301.302 -58.233 283.826 C-60.857 251.074 -55.338 220.313 -46.704 190.296 C-37.347 157.770 -24.333 126.119 -16.438 91.750 C-12.784 75.844 -10.227 59.355 -7.468 42.545 C-4.831 26.483 -2.010 10.129 2.484 8.962 Z",
				transform: "translate(67,11)"
			}]
		},
		{
			transform: "translate(342 687) scale(0.3333333333)",
			paths: [{
				d: "M-0.339 8.791 C4.313 8.665 7.248 24.917 9.925 41.261 C12.681 58.083 15.163 75.004 18.964 91.218 C27.003 125.516 40.943 156.656 50.619 188.967 C59.713 219.336 65.041 250.740 62.361 284.057 C60.998 300.993 57.566 318.423 49.254 333.173 C40.692 348.368 26.952 360.718 13.589 360.337 C-0.200 359.945 -13.587 345.995 -21.614 329.857 C-29.134 314.738 -31.948 297.699 -34.123 281.005 C-38.450 247.784 -40.242 215.932 -39.249 184.038 C-38.329 154.506 -35.021 124.939 -29.445 95.099 C-26.427 78.947 -22.745 62.716 -17.577 45.514 C-12.236 27.738 -5.308 8.926 -0.339 8.791 Z",
				transform: "translate(47,11)"
			}]
		},
		{
			transform: "translate(226 808) scale(0.3333333333)",
			paths: [{
				d: "M-0.556 -1.085 C21.690 -3.629 46.394 4.820 59.250 20.687 C72.241 36.721 73.133 60.332 70.480 81.759 C67.652 104.594 60.799 124.948 50.573 148.284 C40.728 170.747 27.758 195.974 11.244 202.444 C2.653 205.811 -6.898 204.101 -14.722 197.738 C-22.982 191.022 -29.317 179.121 -34.209 167.144 C-43.027 145.556 -47.155 123.717 -51.633 101.156 C-55.945 79.424 -60.582 57.021 -53.862 38.395 C-46.404 17.725 -24.959 1.706 -0.556 -1.085 Z",
				transform: "translate(64.9375,7.734375)"
			}]
		},
		{
			transform: "translate(359 808) scale(0.3333333333)",
			paths: [{
				d: "M-2.540 -1.438 C19.652 -3.884 47.911 4.974 60.775 21.816 C74.120 39.287 70.898 65.350 66.763 87.697 C62.656 109.894 57.648 128.426 50.783 151.945 C43.995 175.199 35.391 203.330 16.205 205.585 C6.474 206.729 -5.979 201.216 -13.527 192.872 C-20.729 184.910 -23.464 174.370 -27.472 164.110 C-36.015 142.239 -50.342 121.640 -56.245 98.959 C-67.652 55.133 -47.611 3.531 -2.540 -1.438 Z",
				transform: "translate(67.9375,7.734375)"
			}]
		},
		{
			transform: "translate(248 854) scale(0.3333333333)",
			paths: [{
				d: "M-0.340 6.044 C8.156 6.946 4.287 31.900 -1.838 50.608 C-8.103 69.743 -16.728 82.345 -23.972 97.656 C-31.293 113.130 -37.204 131.371 -42.711 149.265 C-45.397 157.990 -47.986 166.632 -51.167 174.896 C-52.742 178.987 -54.461 182.984 -56.302 184.475 C-58.027 185.871 -59.858 185.067 -61.342 183.386 C-67.394 176.529 -67.666 155.074 -65.882 136.970 C-64.044 118.328 -60.028 103.239 -53.040 88.565 C-46.095 73.983 -36.217 59.811 -28.619 43.396 C-23.873 33.142 -20.017 22.012 -13.535 14.340 C-9.234 9.248 -3.775 5.679 -0.340 6.044 Z",
				transform: "translate(74,12)"
			}]
		},
		{
			transform: "translate(357 854) scale(0.3333333333)",
			paths: [{
				d: "M1.934 4.369 C5.225 3.032 10.731 9.968 15.756 17.576 C21.098 25.663 25.897 34.509 30.624 43.133 C39.570 59.455 48.260 74.986 55.300 90.303 C62.287 105.504 67.649 120.495 69.230 140.094 C70.771 159.198 68.720 182.682 62.832 185.885 C61.387 186.671 59.711 186.236 58.032 184.593 C56.385 182.982 54.735 180.208 53.201 176.802 C49.879 169.430 47.099 159.094 44.288 149.590 C38.786 130.985 33.163 115.566 26.600 100.166 C19.915 84.483 12.254 68.821 5.692 51.357 C2.409 42.619 -0.598 33.430 -1.507 24.055 C-2.389 14.955 -1.294 5.680 1.934 4.369 Z",
				transform: "translate(9,11)"
			}]
		},
		{
			transform: "translate(219 861) scale(0.3333333333)",
			paths: [{
				d: "M0.431 6.816 C6.391 6.107 14.190 28.577 21.002 47.493 C27.776 66.303 33.576 81.598 38.465 97.553 C47.563 127.247 53.507 159.229 57.668 191.327 C66.236 257.405 67.253 323.978 68.371 390.367 C69.465 455.294 70.655 520.045 85.839 584.256 C94.078 619.098 106.436 653.780 115.522 684.636 C117.578 691.615 119.465 698.399 117.767 700.005 C116.026 701.652 110.514 697.855 104.184 692.574 C90.739 681.357 73.605 663.447 57.309 666.901 C40.913 670.377 25.364 695.479 16.074 700.583 C11.424 703.138 8.342 700.683 8.779 694.693 C9.191 689.032 12.747 680.214 15.734 671.558 C27.671 636.973 30.542 604.980 30.313 572.616 C29.855 507.799 16.961 441.497 6.436 376.016 C-3.814 312.237 -11.817 249.239 -15.913 184.840 C-17.900 153.585 -18.968 122.000 -17.080 91.709 C-16.127 76.428 -14.422 61.476 -11.623 44.212 C-8.831 26.985 -4.949 7.456 0.431 6.816 Z",
				transform: "translate(27,10)"
			}]
		},
		{
			transform: "translate(363 861) scale(0.3333333333)",
			paths: [{
				d: "M0.523 6.007 C4.215 5.881 8.123 10.968 10.608 18.209 C13.048 25.319 14.117 34.505 15.122 43.237 C17.015 59.694 18.681 74.537 19.674 89.622 C21.800 121.909 20.842 155.303 18.691 188.207 C14.550 251.531 5.986 313.043 -4.778 375.562 C-15.897 440.142 -29.364 505.796 -28.946 569.869 C-28.735 602.146 -25.001 634.021 -16.011 668.243 C-11.417 685.732 -5.450 703.834 -11.770 700.393 C-17.946 697.031 -35.860 673.090 -51.634 666.905 C-68.584 660.259 -83.065 674.113 -97.256 687.946 C-104.112 694.628 -110.899 701.305 -113.603 701.067 C-116.312 700.827 -114.917 693.638 -113.163 686.215 C-105.923 655.585 -92.562 620.979 -83.861 586.150 C-67.720 521.536 -67.618 456.155 -66.660 390.676 C-65.695 324.716 -63.862 258.656 -56.008 192.935 C-52.056 159.864 -46.579 126.879 -37.114 96.468 C-32.261 80.876 -26.360 65.961 -20.083 47.364 C-13.774 28.674 -7.085 6.266 0.523 6.007 Z",
				transform: "translate(125,11)"
			}]
		},
		{
			transform: "translate(256 877) scale(0.3333333333)",
			paths: [{
				d: "M0.124 6.413 C5.847 6.115 10.268 19.073 13.694 32.498 C17.122 45.932 19.555 59.834 22.191 73.374 C27.114 98.661 32.748 122.685 32.912 146.614 C33.078 170.810 27.652 194.909 21.269 220.257 C17.814 233.977 14.079 248.063 8.220 261.287 C2.472 274.261 -5.321 286.406 -13.619 287.881 C-22.782 289.509 -32.561 278.125 -38.151 264.040 C-42.802 252.320 -44.554 238.730 -45.738 225.728 C-48.148 199.275 -48.211 175.254 -46.055 151.098 C-43.836 126.233 -39.267 101.225 -32.514 76.081 C-28.842 62.409 -24.524 48.697 -18.640 34.573 C-12.920 20.839 -5.719 6.717 0.124 6.413 Z",
				transform: "translate(55,9)"
			}]
		},
		{
			transform: "translate(346 877) scale(0.3333333333)",
			paths: [{
				d: "M0.272 6.845 C5.798 6.571 12.265 19.957 17.680 33.271 C23.456 47.474 28.035 61.596 31.880 75.584 C38.645 100.201 43.135 124.405 45.409 148.548 C47.858 174.568 47.733 200.516 44.808 229.218 C43.437 242.670 41.451 256.726 36.389 268.345 C31.128 280.420 22.545 289.862 14.422 288.840 C6.040 287.785 -1.852 275.587 -7.725 262.522 C-13.591 249.472 -17.442 235.559 -20.836 221.947 C-27.075 196.917 -31.767 172.909 -31.806 148.782 C-31.846 124.161 -27.042 99.418 -22.015 73.734 C-19.389 60.318 -16.702 46.647 -13.043 33.127 C-9.503 20.046 -5.052 7.108 0.272 6.845 Z",
				transform: "translate(38.9140625,8.46875)"
			}]
		},
		{
			transform: "translate(405 877) scale(0.3333333333)",
			paths: [{
				d: "M2.188 8.030 C5.080 7.216 11.599 24.646 16.121 40.602 C20.276 55.264 22.744 68.681 24.495 82.333 C27.988 109.576 28.621 137.756 26.259 164.904 C23.767 193.546 17.941 221.039 10.663 250.186 C7.081 264.532 3.148 279.279 -1.804 293.960 C-7.008 309.392 -13.338 324.750 -16.129 323.862 C-18.651 323.058 -18.284 308.982 -16.943 294.709 C-15.498 279.314 -12.920 263.690 -10.848 248.622 C-7.011 220.716 -4.906 194.718 -2.706 168.156 C-0.439 140.784 1.930 112.813 1.780 84.345 C1.701 69.174 0.906 53.862 0.376 37.798 C-0.093 23.567 -0.355 8.746 2.188 8.030 Z",
				transform: "translate(28,13)"
			}]
		},
		{
			transform: "translate(208 878) scale(0.3333333333)",
			paths: [{
				d: "M-0.102 4.861 C2.926 4.319 2.474 23.180 2.133 39.324 C1.775 56.262 1.537 70.208 1.486 84.722 C1.387 112.742 1.982 142.876 4.367 171.679 C6.724 200.142 10.831 227.305 14.464 255.864 C16.128 268.942 17.692 282.313 18.964 297.273 C19.662 305.476 20.271 314.156 19.391 317.711 C18.543 321.139 16.309 319.799 14.110 317.019 C4.947 305.434 -3.607 268.830 -10.366 238.442 C-16.943 208.871 -21.821 185.185 -23.675 157.635 C-25.457 131.149 -24.445 101.092 -20.893 75.285 C-19.015 61.636 -16.426 49.177 -11.982 34.015 C-8.083 20.715 -2.756 5.336 -0.102 4.861 Z",
				transform: "translate(32,11)"
			}]
		},
		{
			transform: "translate(252 983) scale(0.3333333333)",
			paths: [{
				d: "M2.176 2.936 C17.795 4.379 16.451 33.146 13.394 55.736 C10.450 77.494 5.918 93.520 3.084 112.990 C0.262 132.379 -0.875 155.184 -2.528 173.524 C-3.374 182.915 -4.356 191.136 -3.859 204.374 C-3.599 211.313 -2.933 219.630 -3.768 223.100 C-4.585 226.494 -6.839 225.251 -8.720 222.974 C-16.366 213.722 -17.858 187.409 -20.220 164.699 C-22.350 144.225 -25.185 126.680 -25.891 108.217 C-26.647 88.430 -24.955 67.589 -25.981 45.563 C-26.446 35.578 -27.469 25.348 -22.906 17.346 C-17.794 8.381 -5.669 2.212 2.176 2.936 Z",
				transform: "translate(34,8)"
			}]
		},
		{
			transform: "translate(362 983) scale(0.3333333333)",
			paths: [{
				d: "M0.448 3.668 C17.835 6.521 19.699 37.155 19.998 61.463 C20.260 82.791 19.317 99.250 18.079 117.982 C16.776 137.722 15.145 159.986 12.698 180.500 C11.610 189.618 10.360 198.391 8.462 208.268 C7.376 213.914 6.078 219.921 4.514 222.434 C3.153 224.620 1.590 224.164 0.364 222.684 C-5.007 216.203 -3.924 190.098 -4.998 168.223 C-6.075 146.275 -9.324 128.585 -11.804 109.917 C-14.418 90.241 -16.180 69.478 -21.304 46.591 C-23.840 35.268 -27.198 23.425 -23.089 15.173 C-19.018 6.996 -7.616 2.344 0.448 3.668 Z",
				transform: "translate(31,8)"
			}]
		},
		{
			transform: "translate(830 507) scale(0.3333333333)",
			paths: [{
				d: "M-2.481 0.015 C22.566 -4.796 56.431 3.473 76.340 20.425 C84.806 27.633 90.748 36.412 88.176 42.688 C85.178 50.003 70.610 53.919 57.310 58.850 C31.160 68.544 9.907 82.165 -9.090 98.317 C-28.110 114.488 -44.869 133.197 -58.211 157.111 C-65.123 169.500 -71.119 183.285 -78.131 193.985 C-81.576 199.244 -85.268 203.757 -87.466 202.694 C-89.296 201.809 -90.091 197.061 -90.512 192.255 C-92.429 170.330 -86.536 147.227 -80.218 122.249 C-67.000 69.985 -51.925 9.513 -2.481 0.015 Z",
				transform: "translate(99.046875,7.53125)"
			}]
		},
		{
			transform: "translate(966 507) scale(0.3333333333)",
			paths: [{
				d: "M1.132 -0.989 C28.504 -4.124 52.034 4.784 67.307 23.270 C83.139 42.431 90.099 71.881 97.039 97.397 C103.753 122.081 110.448 143.083 113.448 171.533 C114.185 178.514 114.698 185.945 114.466 191.774 C114.232 197.668 113.235 201.925 111.542 202.767 C108.053 204.501 101.608 191.727 94.942 179.491 C81.635 155.062 67.452 132.778 50.540 113.591 C34.456 95.343 15.903 79.895 -8.151 69.533 C-21.727 63.685 -37.056 59.456 -48.927 53.488 C-54.620 50.625 -59.518 47.363 -61.875 43.604 C-63.878 40.408 -64.043 36.854 -62.904 33.326 C-57.789 17.490 -26.387 2.164 1.132 -0.989 Z",
				transform: "translate(78.36328125,7.63671875)"
			}]
		},
		{
			transform: "translate(834 527) scale(0.3333333333)",
			paths: [{
				d: "M-0.480 3.026 C33.666 14.397 57.013 54.424 67.304 94.700 C76.943 132.422 75.128 170.362 68.233 207.802 C60.825 248.028 47.552 287.678 16.480 313.585 C-14.659 339.549 -63.676 351.711 -102.584 343.362 C-123.610 338.850 -141.684 328.348 -155.311 312.001 C-167.955 296.831 -176.770 276.629 -184.698 256.621 C-192.916 235.881 -200.182 215.350 -201.110 194.733 C-202.038 174.108 -196.624 153.397 -188.983 133.803 C-174.357 96.299 -151.576 62.884 -117.610 36.903 C-82.628 10.144 -35.782 -8.730 -0.480 3.026 Z",
				transform: "translate(212.455810546875,10.818359375)"
			}]
		},
		{
			transform: "translate(931 527) scale(0.3333333333)",
			paths: [{
				d: "M-1.105 1.187 C18.825 -0.605 41.054 5.524 61.125 14.929 C80.416 23.968 97.715 36.033 113.217 50.077 C144.836 78.719 168.988 115.589 177.390 155.017 C181.760 175.527 181.869 196.729 178.202 218.281 C174.657 239.111 167.585 260.267 157.973 279.676 C147.868 300.079 134.958 318.550 118.105 330.758 C102.597 341.991 83.751 347.921 63.588 349.071 C22.661 351.407 -23.695 334.055 -51.311 304.962 C-79.189 275.593 -87.970 234.259 -92.380 191.736 C-96.646 150.599 -96.820 108.350 -82.019 71.617 C-67.421 35.389 -38.255 4.527 -1.105 1.187 Z",
				transform: "translate(100.25,7.6875)"
			}]
		},
		{
			transform: "translate(815 594) scale(0.3333333333)",
			paths: [{
				d: "M1.723 7.843 C9.869 6.397 20.314 32.489 29.845 54.632 C39.392 76.813 48.022 95.032 51.215 114.669 C56.972 150.068 45.065 190.076 34.978 227.354 C24.594 265.730 16.140 301.212 10.274 341.084 C4.543 380.040 1.283 423.186 -5.719 450.992 C-6.622 454.577 -7.587 457.908 -9.040 457.313 C-10.318 456.790 -11.974 453.232 -13.500 449.210 C-16.968 440.074 -19.767 428.548 -22.110 417.764 C-26.805 396.160 -29.672 377.529 -31.749 358.434 C-36.002 319.338 -36.944 278.292 -35.400 237.101 C-33.896 196.955 -30.030 156.671 -25.299 119.242 C-22.861 99.956 -20.194 81.428 -15.996 58.707 C-11.811 36.054 -6.106 9.233 1.723 7.843 Z",
				transform: "translate(43,11)"
			}]
		},
		{
			transform: "translate(1013 594) scale(0.3333333333)",
			paths: [{
				d: "M-2.142 5.909 C13.965 30.687 18.215 75.986 23.062 116.586 C27.707 155.499 32.900 190.095 34.856 228.007 C35.953 249.266 36.032 271.568 35.349 293.209 C34.713 313.351 33.417 332.920 31.342 351.977 C29.229 371.380 26.308 390.251 20.798 411.955 C15.586 432.486 8.058 455.552 3.691 454.280 C-0.978 452.921 -2.036 423.756 -4.079 400.251 C-6.119 376.772 -9.143 358.939 -12.330 340.099 C-18.509 303.569 -25.302 263.251 -35.483 224.105 C-45.349 186.171 -58.396 149.339 -51.013 112.546 C-46.851 91.805 -36.196 71.077 -28.222 50.459 C-24.484 40.793 -21.334 31.152 -16.933 19.741 C-13.631 11.176 -9.623 1.615 -6.143 2.008 C-4.727 2.168 -3.398 3.976 -2.142 5.909 Z",
				transform: "translate(62,11)"
			}]
		},
		{
			transform: "translate(872 647) scale(0.3333333333)",
			paths: [{
				d: "M0.385 1.626 C25.957 0.162 53.047 22.043 70.048 46.905 C87.126 71.879 94.025 99.859 95.158 127.702 C96.301 155.806 91.570 183.770 86.219 213.688 C80.795 244.012 74.733 276.343 61.193 295.104 C58.169 299.295 54.771 302.809 51.666 300.296 C48.183 297.477 45.067 287.073 42.331 278.142 C36.815 260.142 32.840 248.128 28.324 234.929 C19.284 208.507 8.078 177.337 -0.259 149.093 C-8.612 120.798 -14.087 95.439 -22.897 63.387 C-26.995 48.477 -31.814 32.119 -28.343 20.688 C-24.765 8.906 -12.379 2.357 0.385 1.626 Z",
				transform: "translate(34.87890625,8.96484375)"
			}]
		},
		{
			transform: "translate(944 647) scale(0.3333333333)",
			paths: [{
				d: "M-2.104 3.288 C8.577 8.367 16.163 21.320 16.899 35.499 C17.612 49.238 11.896 64.128 7.027 78.643 C-3.023 108.603 -9.461 136.960 -18.411 164.524 C-27.316 191.948 -38.707 218.587 -48.183 248.663 C-52.970 263.858 -57.269 279.930 -63.927 291.502 C-67.271 297.316 -71.212 301.994 -74.576 300.508 C-77.460 299.235 -79.920 293.435 -82.196 287.527 C-92.618 260.465 -99.150 231.140 -103.849 201.533 C-108.313 173.408 -111.122 145.027 -108.840 117.949 C-106.457 89.661 -98.518 62.795 -78.053 38.840 C-57.241 14.478 -23.475 -6.874 -2.104 3.288 Z",
				transform: "translate(117.7578125,8.7578125)"
			}]
		},
		{
			transform: "translate(991 648) scale(0.3333333333)",
			paths: [{
				d: "M-1.550 2.908 C18.813 12.753 28.318 43.681 36.066 71.272 C43.675 98.372 49.588 122.254 54.323 147.118 C63.218 193.839 67.950 244.027 66.618 293.338 C65.239 344.367 57.366 394.456 53.811 444.273 C51.998 469.684 51.309 495.024 55.464 522.176 C56.493 528.905 57.820 535.746 58.819 544.136 C59.746 551.921 60.390 561.039 59.531 565.626 C57.824 574.733 50.190 565.976 43.245 556.817 C-16.229 478.381 -25.121 370.446 -31.245 268.829 C-34.349 217.306 -36.742 167.408 -37.847 117.014 C-38.360 93.600 -38.595 70.079 -37.864 43.287 C-37.477 29.101 -36.819 13.998 -30.467 6.255 C-23.957 -1.681 -11.466 -1.886 -1.550 2.908 Z",
				transform: "translate(47.71142578125,15.1650390625)"
			}]
		},
		{
			transform: "translate(830 649) scale(0.3333333333)",
			paths: [{
				d: "M-0.535 4.775 C16.371 10.552 16.712 43.526 16.456 71.846 C16.192 100.900 15.300 125.054 14.233 149.974 C12.147 198.705 9.393 250.362 5.597 301.569 C1.795 352.871 -3.052 403.721 -16.471 451.599 C-23.507 476.705 -32.900 500.993 -45.259 528.023 C-51.561 541.807 -58.634 556.304 -66.070 565.077 C-68.964 568.492 -71.914 571.040 -74.443 571.426 C-77.311 571.863 -79.638 569.518 -81.119 566.182 C-87.262 552.336 -78.825 521.416 -76.619 494.353 C-74.370 466.774 -78.592 443.199 -81.999 418.821 C-88.451 372.656 -91.983 323.609 -90.607 275.166 C-89.158 224.170 -82.272 173.843 -70.752 125.373 C-64.959 100.996 -57.993 77.090 -49.431 51.121 C-45.085 37.940 -40.328 24.228 -31.468 15.218 C-22.487 6.085 -9.290 1.783 -0.535 4.775 Z",
				transform: "translate(99.29296875,9.12890625)"
			}]
		},
		{
			transform: "translate(864 676) scale(0.3333333333)",
			paths: [{
				d: "M2.193 8.420 C4.919 7.655 8.718 15.014 12.398 24.609 C16.354 34.923 20.173 47.820 23.788 59.847 C30.894 83.488 37.208 103.770 44.269 124.562 C58.310 165.912 75.303 209.283 79.558 253.541 C83.571 295.276 76.258 337.801 71.518 378.734 C68.988 400.582 67.191 421.977 62.566 446.419 C58.150 469.762 51.155 495.885 40.127 497.102 C34.363 497.739 27.496 491.570 21.637 482.285 C16.066 473.456 11.407 461.808 7.380 450.693 C-1.091 427.311 -6.763 406.283 -10.613 384.682 C-17.999 343.241 -18.679 299.690 -16.977 256.253 C-15.263 212.533 -11.135 168.928 -8.476 126.782 C-7.159 105.913 -6.203 85.401 -5.217 61.946 C-4.751 50.847 -4.278 39.088 -3.268 28.898 C-2.205 18.176 -0.548 9.190 2.193 8.420 Z",
				transform: "translate(25,9)"
			}]
		},
		{
			transform: "translate(960 676) scale(0.3333333333)",
			paths: [{
				d: "M0.726 7.567 C3.461 7.126 5.376 14.663 6.654 24.384 C7.965 34.349 8.608 46.607 9.125 58.189 C10.166 81.479 10.701 102.033 11.846 122.816 C14.080 163.366 18.637 204.791 20.490 246.558 C22.446 290.653 21.390 335.128 14.609 377.019 C11.064 398.918 5.955 420.110 -2.620 444.505 C-11.092 468.604 -22.946 495.828 -35.211 495.814 C-40.972 495.808 -46.823 489.792 -51.030 480.714 C-55.536 470.991 -58.155 457.753 -60.247 445.334 C-64.406 420.652 -66.485 399.200 -69.211 377.226 C-74.289 336.283 -81.609 293.523 -77.340 251.599 C-73.001 208.994 -56.693 167.251 -42.676 127.814 C-35.256 106.938 -28.478 86.708 -21.014 63.012 C-17.340 51.350 -13.500 38.847 -9.637 27.865 C-5.898 17.235 -2.137 8.029 0.726 7.567 Z",
				transform: "translate(86,11)"
			}]
		},
		{
			transform: "translate(849 815) scale(0.3333333333)",
			paths: [{
				d: "M1.334 4.033 C4.631 3.765 7.617 6.552 10.315 10.752 C13.287 15.376 15.910 21.713 17.929 27.859 C21.826 39.727 23.469 50.882 21.521 62.112 C19.530 73.592 13.788 85.150 8.638 97.463 C3.640 109.413 -0.799 122.074 -4.736 121.455 C-8.488 120.864 -11.784 108.219 -15.697 96.194 C-19.764 83.697 -24.497 71.870 -25.601 61.155 C-26.725 50.248 -24.088 40.493 -18.524 28.727 C-13.242 17.557 -5.321 4.574 1.334 4.033 Z",
				transform: "translate(37,9)"
			}]
		},
		{
			transform: "translate(990 815) scale(0.3333333333)",
			paths: [{
				d: "M-0.223 3.167 C7.027 2.840 15.849 17.274 21.531 29.351 C26.573 40.068 29.141 48.929 28.252 58.303 C27.257 68.781 21.943 79.901 17.705 93.016 C13.812 105.064 10.828 118.796 7.092 121.392 C5.080 122.791 2.849 120.957 0.773 116.857 C-1.409 112.549 -3.420 105.740 -5.751 99.222 C-10.004 87.331 -15.323 76.411 -18.048 65.879 C-21.049 54.276 -20.902 43.143 -17.237 30.324 C-15.448 24.063 -12.819 17.400 -9.861 12.163 C-6.984 7.070 -3.794 3.327 -0.223 3.167 Z",
				transform: "translate(30.5625,8.9375)"
			}]
		},
		{
			transform: "translate(819 842) scale(0.3333333333)",
			paths: [{
				d: "M0.692 5.821 C9.983 5.651 16.632 27.194 20.225 46.368 C23.601 64.392 24.277 80.323 25.036 96.756 C26.585 130.277 28.485 165.888 29.185 199.731 C29.844 231.574 29.442 261.852 26.860 295.373 C25.476 313.353 23.465 332.267 15.686 347.900 C11.579 356.154 5.864 363.493 -1.176 367.306 C-6.812 370.358 -13.296 371.151 -19.313 370.338 C-49.179 366.302 -67.514 322.710 -75.621 284.971 C-82.849 251.327 -81.947 222.335 -77.456 190.952 C-72.633 157.253 -63.670 120.798 -51.207 89.540 C-44.692 73.199 -37.220 58.279 -27.420 40.472 C-18.573 24.400 -7.830 5.976 0.692 5.821 Z",
				transform: "translate(88,9)"
			}]
		},
		{
			transform: "translate(1001 842) scale(0.3333333333)",
			paths: [{
				d: "M0.106 6.283 C9.444 5.618 21.525 25.531 31.271 43.074 C40.743 60.123 48.009 74.934 54.152 90.869 C66.121 121.912 73.831 157.221 78.252 190.477 C82.642 223.497 83.789 254.492 74.903 289.579 C65.723 325.822 45.836 366.430 16.737 369.109 C9.133 369.809 0.901 367.920 -5.839 363.065 C-12.926 357.962 -18.362 349.581 -21.939 340.467 C-27.859 325.379 -28.681 308.281 -29.278 291.736 C-30.562 256.120 -30.798 223.065 -29.788 189.164 C-28.859 157.994 -26.875 126.109 -24.819 94.979 C-23.769 79.083 -22.700 63.385 -19.319 46.287 C-15.596 27.460 -9.069 6.936 0.106 6.283 Z",
				transform: "translate(37.875,9.6875)"
			}]
		},
		{
			transform: "translate(858 845) scale(0.3333333333)",
			paths: [{
				d: "M-0.578 7.653 C7.769 7.917 17.034 26.719 24.539 44.437 C32.260 62.661 38.119 79.738 44.047 96.816 C55.293 129.214 66.784 161.615 73.392 194.658 C79.683 226.116 81.548 258.156 77.833 291.010 C75.874 308.337 72.362 325.890 64.830 342.483 C56.757 360.267 44.065 376.948 30.042 378.829 C16.967 380.583 2.734 369.469 -6.549 354.785 C-15.921 339.959 -20.247 321.492 -23.265 303.636 C-29.016 269.615 -30.020 237.810 -30.711 205.322 C-31.461 170.054 -31.842 133.982 -29.247 97.941 C-28.049 81.309 -26.217 64.684 -21.966 47.295 C-17.203 27.814 -9.403 7.374 -0.578 7.653 Z",
				transform: "translate(38.578125,8.10546875)"
			}]
		},
		{
			transform: "translate(962 845) scale(0.3333333333)",
			paths: [{
				d: "M-0.097 7.302 C8.393 8.111 15.616 28.075 20.165 46.887 C24.289 63.935 26.217 80.037 27.417 96.157 C29.973 130.489 29.228 164.905 27.696 198.576 C26.179 231.913 23.892 264.522 17.961 299.297 C14.940 317.013 10.973 335.291 1.882 350.441 C-7.554 366.166 -22.511 378.520 -35.674 376.290 C-48.687 374.085 -59.946 357.624 -67.295 340.255 C-74.480 323.274 -77.928 305.425 -79.745 287.895 C-83.175 254.802 -80.794 222.844 -74.317 191.403 C-67.468 158.152 -56.039 125.479 -44.758 92.553 C-39.247 76.469 -33.772 60.324 -26.440 43.406 C-18.629 25.382 -8.711 6.481 -0.097 7.302 Z",
				transform: "translate(89.37890625,10.00390625)"
			}]
		},
		{
			transform: "translate(1004 964) scale(0.3333333333)",
			paths: [{
				d: "M-2.345 6.631 C2.608 7.987 -2.390 31.931 -7.534 52.277 C-12.841 73.267 -18.303 90.427 -23.600 108.073 C-34.226 143.472 -44.185 180.824 -51.846 218.629 C-59.244 255.140 -64.498 292.073 -61.402 328.080 C-59.898 345.561 -56.426 362.823 -52.496 382.388 C-50.406 392.795 -48.186 403.853 -49.326 411.931 C-50.471 420.037 -54.999 425.141 -58.987 424.171 C-66.942 422.238 -72.746 396.137 -75.431 374.715 C-77.870 355.263 -77.736 339.669 -77.354 323.172 C-76.546 288.316 -74.627 249.433 -70.811 213.347 C-68.833 194.647 -66.346 176.698 -62.574 157.897 C-58.768 138.921 -53.653 119.078 -49.421 100.923 C-45.153 82.617 -41.781 66.027 -32.129 46.385 C-22.734 27.265 -7.387 5.252 -2.345 6.631 Z",
				transform: "translate(85.25,10.5)"
			}]
		},
		{
			transform: "translate(826 965) scale(0.3333333333)",
			paths: [{
				d: "M4.483 6.635 C8.802 4.589 22.750 25.554 31.756 44.301 C41.091 63.733 45.115 80.782 49.259 98.943 C56.946 132.635 65.044 170.157 69.019 205.220 C73.052 240.795 72.842 273.839 73.426 311.967 C74.042 352.213 75.543 398.124 56.033 418.331 C53.728 420.718 51.130 422.747 49.128 421.649 C47.111 420.543 45.698 416.269 45.095 411.676 C43.867 402.305 46.016 391.608 48.205 381.568 C52.549 361.647 57.052 344.314 59.171 326.603 C63.543 290.074 57.775 251.940 50.379 214.083 C43.500 178.868 35.211 143.894 26.162 111.360 C21.079 93.083 15.756 75.576 10.327 53.431 C5.322 33.013 0.227 8.650 4.483 6.635 Z",
				transform: "translate(9,11)"
			}]
		},
		{
			transform: "translate(844 967) scale(0.3333333333)",
			paths: [{
				d: "M-13.815 276.510 C-15.868 251.622 -20.193 227.741 -24.696 203.311 C-31.945 163.986 -39.656 123.241 -47.155 82.663 C-50.885 62.477 -54.563 42.333 -46.111 24.281 C-42.491 16.549 -36.645 9.201 -28.997 5.453 C-19.748 0.920 -7.863 1.653 1.597 4.833 C37.890 17.032 38.508 65.245 36.580 107.967 C34.706 149.491 30.427 185.829 28.879 223.913 C28.179 241.154 28.038 258.754 29.050 276.510 C14.762 278.510 0.473 278.510 -13.815 276.510 Z",
				transform: "translate(59.3203125,10.03125)"
			}]
		},
		{
			transform: "translate(844 967) scale(0.3333333333)",
			paths: [{
				d: "M29.664 285.510 C31.295 305.988 34.583 326.629 40.430 347.125 C46.542 368.552 55.451 389.821 51.506 409.682 C49.781 418.368 45.597 426.786 38.391 429.783 C30.184 433.195 18.057 429.576 9.078 424.110 C-24.027 403.956 -14.351 358.693 -12.802 317.837 C-12.383 306.776 -12.560 296.039 -13.178 285.510 C1.102 283.510 15.383 283.510 29.664 285.510 Z",
				transform: "translate(59.3203125,10.03125)"
			}]
		},
		{
			transform: "translate(977 967) scale(0.3333333333)",
			paths: [{
				d: "M-47.303 278.626 C-46.252 259.560 -46.771 240.391 -47.601 221.214 C-49.397 179.705 -52.648 138.157 -55.343 96.346 C-56.696 75.352 -57.910 54.292 -48.114 35.078 C-38.288 15.805 -17.385 -1.610 -0.274 1.588 C16.681 4.758 29.913 28.169 33.048 49.184 C35.711 67.040 31.085 83.166 26.778 100.082 C17.911 134.910 10.401 173.087 4.680 208.518 C0.831 232.356 -2.207 254.950 -3.984 278.626 C-18.424 280.626 -32.864 280.626 -47.303 278.626 Z",
				transform: "translate(79,8)"
			}]
		},
		{
			transform: "translate(977 967) scale(0.3333333333)",
			paths: [{
				d: "M-4.595 287.626 C-5.323 299.659 -5.720 312.037 -5.728 325.054 C-5.756 370.336 -1.078 423.353 -41.340 430.813 C-49.741 432.370 -60.099 431.943 -66.094 427.079 C-72.677 421.738 -73.999 411.047 -73.540 400.749 C-72.520 377.872 -62.710 356.934 -56.519 335.743 C-51.869 319.828 -49.259 303.769 -47.922 287.626 C-33.479 285.626 -19.037 285.626 -4.595 287.626 Z",
				transform: "translate(79,8)"
			}]
		}
	],
	"Плечи": [
		{
			transform: "translate(392 240) scale(0.3333333333)",
			paths: [{
				d: "M1.972 0.598 C56.430 5.872 72.551 75.329 83.045 127.649 C87.708 150.900 91.260 170.767 91.722 198.260 C91.961 212.496 91.371 228.775 86.431 233.492 C81.195 238.490 71.073 230.501 61.794 221.131 C41.936 201.081 25.938 174.712 12.539 149.268 C0.274 125.976 -9.813 103.459 -25.611 82.487 C-33.465 72.061 -42.730 62.018 -52.623 52.390 C-57.801 47.351 -63.151 42.426 -66.710 37.670 C-70.097 33.144 -71.862 28.771 -71.053 24.869 C-69.308 16.452 -55.590 10.225 -40.569 5.871 C-26.421 1.770 -11.117 -0.670 1.972 0.598 Z",
				transform: "translate(83.625,8.3125)"
			}]
		},
		{
			transform: "translate(179 241) scale(0.3333333333)",
			paths: [{
				d: "M-1.571 0.766 C11.471 -2.003 26.782 -1.332 42.085 1.578 C57.971 4.599 73.848 10.033 77.953 18.891 C79.865 23.017 79.224 27.886 76.560 32.829 C73.922 37.723 69.301 42.689 64.637 47.538 C54.938 57.623 45.056 67.206 36.658 77.974 C20.119 99.180 9.336 124.984 -3.255 148.013 C-16.186 171.661 -31.024 192.382 -51.798 215.756 C-62.244 227.508 -74.190 239.931 -81.167 237.551 C-87.538 235.377 -89.766 220.858 -90.498 207.531 C-91.991 180.366 -87.273 158.153 -81.732 133.017 C-69.863 79.184 -54.218 11.944 -1.571 0.766 Z",
				transform: "translate(98.05078125,7.63671875)"
			}]
		},
		{
			transform: "translate(153 246) scale(0.3333333333)",
			paths: [{
				d: "M-3.408 4.005 C1.523 8.308 -6.440 25.530 -12.242 40.237 C-17.948 54.702 -21.564 66.734 -25.430 79.588 C-32.583 103.371 -40.595 129.965 -42.268 155.353 C-43.937 180.685 -39.297 204.817 -43.883 231.130 C-46.414 245.654 -51.756 260.843 -61.289 269.681 C-65.837 273.898 -71.339 276.669 -76.080 276.236 C-80.562 275.827 -84.365 272.554 -87.638 268.444 C-101.103 251.537 -105.608 220.452 -107.655 192.884 C-109.699 165.355 -109.293 141.331 -102.576 116.447 C-95.607 90.625 -81.842 63.876 -65.442 42.841 C-57.305 32.404 -48.519 23.374 -35.983 15.177 C-23.770 7.192 -7.999 -0.003 -3.408 4.005 Z",
				transform: "translate(117,9)"
			}]
		},
		{
			transform: "translate(438 246) scale(0.3333333333)",
			paths: [{
				d: "M1.641 3.200 C7.339 -0.078 23.404 9.110 35.484 18.200 C47.938 27.573 56.156 36.842 63.778 47.691 C78.135 68.124 90.379 94.162 96.224 118.864 C102.050 143.484 101.519 166.777 99.401 194.062 C97.277 221.436 93.556 252.826 80.077 268.069 C76.476 272.141 72.179 275.061 67.283 274.681 C63.081 274.355 58.437 271.597 54.350 267.806 C44.676 258.834 38.118 244.075 34.724 229.722 C28.092 201.673 33.541 175.170 32.573 147.986 C31.672 122.708 25.221 96.841 17.470 72.904 C13.396 60.323 8.963 48.275 4.562 34.494 C0.328 21.236 -3.876 6.373 1.641 3.200 Z",
				transform: "translate(14.484375,7.6796875)"
			}]
		},
		{
			transform: "translate(767 246) scale(0.3333333333)",
			paths: [{
				d: "M-3.002 3.734 C1.643 7.903 -7.483 25.274 -14.149 39.777 C-20.140 52.808 -24.145 63.523 -28.263 75.076 C-36.011 96.811 -44.158 121.512 -44.696 145.634 C-45.238 169.999 -38.016 193.771 -45.962 216.802 C-50.076 228.725 -58.254 240.449 -67.566 247.435 C-71.116 250.099 -74.831 252.074 -78.249 252.610 C-82.097 253.214 -85.568 251.993 -88.573 249.745 C-102.173 239.570 -106.233 208.353 -107.505 182.160 C-108.756 156.423 -107.315 135.535 -100.970 112.966 C-94.035 88.301 -81.244 61.628 -65.392 41.702 C-57.507 31.789 -48.864 23.547 -36.521 15.644 C-23.883 7.552 -7.365 -0.184 -3.002 3.734 Z",
				transform: "translate(117,9)"
			}]
		},
		{
			transform: "translate(1052 246) scale(0.3333333333)",
			paths: [{
				d: "M-0.572 1.663 C21.052 9.090 42.347 28.883 57.392 50.626 C72.763 72.841 81.611 97.092 86.131 122.302 C90.441 146.344 90.816 171.259 88.124 196.995 C86.760 210.028 84.609 223.272 80.371 234.837 C78.458 240.058 76.119 244.937 72.606 247.115 C69.086 249.298 64.388 248.769 60.079 247.206 C43.071 241.037 32.134 218.745 28.415 196.469 C24.492 172.969 28.602 149.487 26.656 126.338 C24.582 101.659 15.626 77.358 5.322 53.232 C-0.101 40.533 -5.896 27.883 -10.778 15.374 C-13.007 9.660 -15.046 3.976 -13.688 1.431 C-12.163 -1.425 -6.356 -0.323 -0.572 1.663 Z",
				transform: "translate(26,12)"
			}]
		},
		{
			transform: "translate(792 253) scale(0.3333333333)",
			paths: [{
				d: "M1.452 2.002 C37.303 -11.544 95.618 31.607 86.110 70.553 C81.288 90.304 59.023 108.974 42.714 124.248 C27.113 138.858 16.962 150.361 -0.785 163.668 C-10.678 171.086 -22.931 179.064 -32.938 183.356 C-36.889 185.050 -40.490 186.170 -43.388 185.124 C-46.860 183.872 -49.324 179.512 -51.029 174.782 C-56.998 158.229 -53.681 137.139 -50.821 117.496 C-47.553 95.050 -44.882 74.493 -37.416 53.202 C-29.810 31.512 -17.229 9.060 1.452 2.002 Z",
				transform: "translate(61.7421875,7.83203125)"
			}]
		},
		{
			transform: "translate(1018 253) scale(0.3333333333)",
			paths: [{
				d: "M0.764 0.461 C19.865 5.432 30.475 25.990 38.007 46.997 C45.441 67.735 49.876 88.909 53.181 109.593 C54.757 119.451 56.076 129.198 57.030 140.879 C57.972 152.416 58.558 165.839 55.548 173.155 C49.337 188.257 27.809 177.342 10.420 164.925 C-5.490 153.565 -17.936 140.948 -30.552 128.778 C-38.173 121.427 -45.855 114.238 -54.173 105.413 C-61.560 97.577 -69.446 88.451 -74.186 79.185 C-84.329 59.356 -80.056 38.888 -64.029 23.014 C-47.629 6.771 -18.923 -4.663 0.764 0.461 Z",
				transform: "translate(88.8125,7.4375)"
			}]
		},
		{
			transform: "translate(815 275) scale(0.3333333333)",
			paths: [{
				d: "M-0.038 2.593 C16.311 6.560 24.528 31.132 33.407 52.161 C41.601 71.568 50.359 87.959 51.784 106.613 C53.411 127.904 45.486 152.143 27.780 159.359 C12.178 165.717 -11.018 158.857 -30.957 152.843 C-52.435 146.364 -70.134 140.868 -86.697 127.277 C-94.718 120.696 -102.474 112.216 -103.227 104.051 C-104.029 95.358 -96.893 87.021 -89.253 79.286 C-74.509 64.359 -57.889 51.676 -45.043 34.343 C-38.803 25.924 -33.454 16.408 -25.883 10.118 C-18.153 3.695 -8.105 0.636 -0.038 2.593 Z",
				transform: "translate(114.265625,11.83984375)"
			}]
		},
		{
			transform: "translate(989 275) scale(0.3333333333)",
			paths: [{
				d: "M-0.616 3.101 C14.380 4.450 28.190 30.302 43.960 47.739 C58.908 64.268 75.617 73.235 86.140 88.925 C91.766 97.314 95.624 107.626 91.644 116.417 C87.683 125.169 75.954 132.415 65.552 138.209 C44.868 149.730 29.433 155.510 7.266 159.745 C-12.306 163.484 -37.126 166.019 -49.980 156.542 C-63.909 146.272 -63.784 121.896 -60.873 101.026 C-57.914 79.811 -52.076 62.219 -41.247 42.562 C-30.571 23.185 -15.045 1.803 -0.616 3.101 Z",
				transform: "translate(72,9)"
			}]
		}
	],
	"Пресс": [
		{
			transform: "translate(218 338) scale(0.3333333333)",
			paths: [{
				d: "M-0.186 0.084 C24.224 15.917 43.767 27.931 60.365 51.716 C69.116 64.256 77.048 80.068 73.101 88.930 C71.184 93.235 66.464 95.900 60.581 95.746 C55.086 95.603 48.577 93.000 42.425 89.838 C27.540 82.187 14.747 71.258 2.141 62.523 C-9.745 54.285 -21.466 47.999 -28.844 33.465 C-36.486 18.413 -39.471 -5.484 -32.990 -11.724 C-27.001 -17.490 -12.930 -8.182 -0.186 0.084 Z",
				transform: "translate(43.13525390625,24.74658203125)"
			}]
		},
		{
			transform: "translate(375 338) scale(0.3333333333)",
			paths: [{
				d: "M-2.755 2.600 C4.692 7.900 4.009 29.660 -2.360 44.612 C-8.007 57.869 -18.123 65.773 -28.755 73.888 C-40.526 82.871 -52.931 92.111 -67.123 99.950 C-80.033 107.080 -94.422 113.051 -100.872 108.427 C-107.915 103.379 -105.491 85.699 -98.179 72.351 C-92.014 61.097 -82.375 52.922 -72.970 45.144 C-61.874 35.968 -51.104 27.344 -38.249 17.768 C-25.229 8.070 -10.069 -2.605 -2.755 2.600 Z",
				transform: "translate(114,9)"
			}]
		},
		{
			transform: "translate(260 351) scale(0.3333333333)",
			paths: [{
				d: "M0.010 1.620 C10.305 2.519 21.074 5.218 27.042 11.448 C33.082 17.752 34.206 27.673 35.286 38.756 C37.389 60.326 39.326 86.296 29.775 101.016 C19.238 117.257 -5.282 119.803 -27.796 127.945 C-50.237 136.060 -70.684 149.733 -90.572 149.500 C-100.225 149.387 -109.747 145.998 -114.171 138.301 C-118.279 131.154 -117.992 120.292 -118.683 109.185 C-120.132 85.908 -125.877 61.553 -117.665 45.239 C-108.906 27.835 -84.264 19.581 -61.836 12.403 C-40.569 5.597 -21.293 -0.242 0.010 1.620 Z",
				transform: "translate(129.5,7.75)"
			}]
		},
		{
			transform: "translate(317 351) scale(0.3333333333)",
			paths: [{
				d: "M-0.242 1.174 C19.855 -0.525 39.040 4.947 59.700 10.867 C81.892 17.227 105.786 24.104 115.695 40.517 C124.951 55.848 122.005 79.497 119.839 101.695 C118.754 112.815 117.865 123.570 113.930 132.120 C109.808 141.076 102.346 147.613 93.932 149.390 C77.024 152.963 56.275 137.312 33.958 129.295 C11.164 121.106 -13.268 120.880 -25.113 106.031 C-31.056 98.583 -33.831 87.454 -35.161 75.858 C-36.484 64.325 -36.377 52.328 -35.577 40.707 C-34.794 29.348 -33.349 18.348 -27.146 11.486 C-21.106 4.803 -10.554 2.045 -0.242 1.174 Z",
				transform: "translate(41.8125,7.6875)"
			}]
		},
		{
			transform: "translate(220 362) scale(0.3333333333)",
			paths: [{
				d: "M2.921 4.965 C6.155 3.093 11.277 4.563 16.944 7.346 C23.116 10.378 29.934 14.967 36.602 19.125 C50.299 27.664 63.364 34.380 75.934 43.244 C88.146 51.854 99.891 62.492 105.080 76.453 C110.223 90.289 108.928 107.388 100.693 111.796 C92.541 116.160 77.587 108.085 64.248 99.747 C51.000 91.464 39.345 82.921 28.602 73.476 C17.758 63.943 7.842 53.490 2.494 39.030 C-2.478 25.588 -3.504 8.683 2.921 4.965 Z",
				transform: "translate(9,9)"
			}]
		},
		{
			transform: "translate(372 362) scale(0.3333333333)",
			paths: [{
				d: "M-3.035 5.077 C3.750 9.340 2.457 28.446 -3.596 42.728 C-9.503 56.667 -19.942 66.010 -31.175 75.088 C-42.770 84.461 -55.211 93.550 -68.926 101.452 C-81.931 108.945 -96.083 115.370 -103.247 110.116 C-110.551 104.760 -110.591 87.264 -104.906 73.642 C-99.301 60.213 -88.130 50.549 -76.516 42.580 C-64.052 34.027 -51.076 27.426 -37.021 18.845 C-23.796 10.770 -9.616 0.943 -3.035 5.077 Z",
				transform: "translate(117,9)"
			}]
		},
		{
			transform: "translate(223 386) scale(0.3333333333)",
			paths: [{
				d: "M2.744 5.335 C5.934 3.582 11.917 6.200 18.504 10.200 C25.179 14.254 32.473 19.725 39.646 24.449 C54.008 33.909 67.881 40.372 80.259 50.074 C92.139 59.386 102.640 71.681 106.412 87.213 C109.888 101.529 107.647 118.596 99.898 122.571 C91.464 126.898 76.503 115.712 63.540 105.041 C50.929 94.659 40.209 84.764 30.636 75.061 C26.591 70.961 22.750 66.895 19.095 62.184 C15.137 57.080 11.396 51.220 8.194 44.399 C0.976 29.027 -3.511 8.774 2.744 5.335 Z",
				transform: "translate(9,9)"
			}]
		},
		{
			transform: "translate(369 386) scale(0.3333333333)",
			paths: [{
				d: "M-2.998 4.817 C-0.058 6.728 0.579 12.601 -0.320 19.402 C-1.376 27.388 -4.551 36.654 -8.441 44.545 C-14.762 57.367 -22.970 66.558 -31.852 75.741 C-41.845 86.073 -52.691 96.395 -65.708 106.684 C-78.837 117.062 -94.175 127.406 -102.425 122.719 C-110.227 118.287 -111.690 100.412 -107.622 85.755 C-103.205 69.842 -92.269 57.721 -79.834 48.375 C-67.195 38.875 -53.006 32.242 -38.342 22.572 C-31.357 17.964 -24.263 12.668 -17.851 8.846 C-11.638 5.142 -6.065 2.823 -2.998 4.817 Z",
				transform: "translate(117,9)"
			}]
		},
		{
			transform: "translate(265 394) scale(0.3333333333)",
			paths: [{
				d: "M0.151 0.985 C9.224 2.629 17.392 8.081 21.889 16.278 C25.724 23.267 26.889 32.253 27.435 41.692 C28.003 51.494 27.902 61.785 27.242 71.853 C26.582 81.913 25.363 91.750 21.554 98.888 C13.216 114.512 -7.531 117.205 -28.667 121.185 C-47.686 124.765 -67.018 129.387 -84.062 128.466 C-93.595 127.952 -102.412 125.703 -108.107 119.352 C-112.645 114.291 -115.202 106.626 -116.698 98.331 C-120.231 78.743 -117.848 55.644 -107.282 41.640 C-96.091 26.808 -75.721 22.180 -55.118 14.645 C-35.834 7.593 -16.346 -2.005 0.151 0.985 Z",
				transform: "translate(124.75,7.625)"
			}]
		},
		{
			transform: "translate(316 394) scale(0.3333333333)",
			paths: [{
				d: "M0.848 1.332 C16.110 -4.163 35.391 5.716 54.922 12.726 C75.089 19.964 95.522 24.141 107.773 36.672 C119.400 48.564 123.657 67.979 122.629 87.977 C122.112 98.040 120.256 108.251 115.828 115.395 C111.289 122.717 104.047 126.818 95.847 128.499 C79.510 131.849 59.371 125.597 39.153 121.705 C18.085 117.649 -3.068 116.156 -12.952 102.587 C-22.166 89.939 -21.588 66.799 -21.101 46.775 C-20.861 36.903 -20.642 27.789 -17.491 19.908 C-14.062 11.332 -7.160 4.216 0.848 1.332 Z",
				transform: "translate(27.96484375,7.734375)"
			}]
		},
		{
			transform: "translate(228 411) scale(0.3333333333)",
			paths: [{
				d: "M2.811 4.940 C5.844 3.459 12.339 7.104 18.868 12.160 C25.465 17.268 32.097 23.817 39.027 29.461 C52.252 40.232 66.562 47.711 77.466 57.834 C88.898 68.447 96.587 81.966 99.829 99.931 C102.741 116.070 102.066 135.796 94.443 140.849 C85.944 146.482 68.812 133.881 56.027 121.628 C45.192 111.244 37.479 101.111 30.775 89.852 C26.550 82.756 22.725 75.213 19.109 67.371 C15.801 60.197 12.669 52.774 9.462 44.156 C3.457 28.014 -2.806 7.683 2.811 4.940 Z",
				transform: "translate(9,11)"
			}]
		},
		{
			transform: "translate(366 412) scale(0.3333333333)",
			paths: [{
				d: "M-3.135 4.255 C3.120 8.281 -5.821 29.729 -12.430 47.018 C-18.959 64.098 -23.211 77.120 -31.257 89.596 C-39.199 101.910 -50.838 113.693 -63.297 125.869 C-69.579 132.009 -76.070 138.248 -82.437 141.002 C-88.842 143.771 -95.123 143.013 -98.924 138.817 C-106.084 130.915 -104.454 110.819 -100.310 94.870 C-95.776 77.422 -88.232 64.935 -76.545 54.726 C-64.710 44.388 -48.627 36.386 -35.349 24.338 C-29.143 18.707 -23.549 12.192 -17.569 8.069 C-11.943 4.190 -5.974 2.429 -3.135 4.255 Z",
				transform: "translate(111,9)"
			}]
		},
		{
			transform: "translate(268 437) scale(0.3333333333)",
			paths: [{
				d: "M0.942 -0.525 C18.976 0.187 35.882 7.706 42.016 22.797 C48.598 38.993 42.777 63.908 42.410 85.320 C42.209 97.035 43.641 107.701 38.897 114.795 C35.175 120.361 27.650 123.728 19.515 126.071 C0.769 131.470 -21.215 131.434 -40.979 129.123 C-60.135 126.884 -77.205 122.508 -85.399 108.170 C-93.604 93.813 -92.909 69.466 -91.396 49.318 C-90.584 38.520 -89.538 28.928 -83.882 22.785 C-78.187 16.598 -67.817 13.909 -57.338 10.925 C-37.759 5.348 -17.799 -1.264 0.942 -0.525 Z",
				transform: "translate(99.234375,7.6640625)"
			}]
		},
		{
			transform: "translate(316 437) scale(0.3333333333)",
			paths: [{
				d: "M0.007 1.241 C18.362 -2.180 35.407 1.506 53.814 6.012 C73.905 10.929 95.618 16.822 103.896 31.919 C112.335 47.308 106.812 72.261 102.683 93.600 C100.839 103.126 99.273 111.931 94.347 117.315 C89.068 123.086 79.928 124.926 70.079 126.626 C49.745 130.134 26.387 133.039 7.539 128.890 C-9.329 125.177 -22.584 115.813 -27.231 100.362 C-32.502 82.836 -26.698 57.479 -25.915 36.313 C-25.543 26.240 -26.307 17.116 -21.232 11.012 C-16.899 5.802 -8.312 2.792 0.007 1.241 Z",
				transform: "translate(34.71875,7.734375)"
			}]
		},
		{
			transform: "translate(231 450) scale(0.3333333333)",
			paths: [{
				d: "M-0.322 5.097 C15.568 8.147 42.487 26.432 57.870 47.026 C73.639 68.139 77.285 91.679 79.541 116.484 C81.719 140.425 82.603 165.545 87.145 190.014 C89.374 202.020 92.483 213.870 93.069 226.648 C93.369 233.195 93.007 239.985 90.542 242.867 C88.291 245.499 84.285 244.870 80.237 243.461 C62.364 237.240 43.677 215.819 24.594 197.291 C5.075 178.340 -14.859 162.414 -21.897 139.634 C-28.756 117.435 -23.368 88.726 -19.012 64.803 C-16.810 52.710 -14.871 41.840 -13.173 27.834 C-12.253 20.254 -11.404 11.756 -9.031 7.811 C-7.038 4.499 -3.971 4.396 -0.322 5.097 Z",
				transform: "translate(32,9)"
			}]
		},
		{
			transform: "translate(358 450) scale(0.3333333333)",
			paths: [{
				d: "M-1.046 3.308 C5.749 5.895 7.817 21.056 10.067 34.023 C12.416 47.564 14.964 58.713 17.168 71.104 C21.533 95.633 24.555 125.026 15.577 146.989 C7.048 167.854 -12.311 182.011 -30.586 200.273 C-48.555 218.230 -65.476 240.155 -82.369 243.509 C-86.615 244.352 -90.859 244.021 -93.660 241.475 C-96.597 238.805 -97.947 233.698 -98.168 227.875 C-98.595 216.660 -94.835 202.791 -92.266 189.956 C-86.977 163.538 -86.728 141.501 -84.378 117.074 C-81.948 91.817 -77.271 64.004 -61.555 45.396 C-53.523 35.884 -42.606 28.777 -30.941 19.730 C-19.796 11.087 -7.969 0.673 -1.046 3.308 Z",
				transform: "translate(105.484375,9.12890625)"
			}]
		},
		{
			transform: "translate(271 484) scale(0.3333333333)",
			paths: [{
				d: "M-1.583 0.445 C12.393 -4.140 31.476 -2.378 49.038 -1.134 C57.536 -0.533 65.677 -0.053 72.709 1.645 C79.688 3.330 85.573 6.215 89.718 10.897 C98.262 20.550 99.406 37.841 99.706 54.436 C100.004 70.890 99.473 86.660 99.089 102.326 C98.278 135.372 98.116 167.958 99.106 200.715 C99.574 216.203 100.300 231.729 100.178 249.008 C100.055 266.553 99.059 285.906 91.045 291.907 C83.386 297.642 69.317 291.182 58.361 281.005 C47.993 271.374 40.412 258.414 33.364 245.424 C17.874 216.875 4.955 188.184 -4.221 158.760 C-12.856 131.073 -18.177 102.737 -23.782 71.983 C-26.397 57.636 -29.074 42.761 -26.951 30.376 C-24.494 16.046 -15.611 5.048 -1.583 0.445 Z",
				transform: "translate(34.562255859375,7.595947265625)"
			}]
		},
		{
			transform: "translate(316 484) scale(0.3333333333)",
			paths: [{
				d: "M-1.770 1.284 C11.032 -3.550 30.284 -1.459 47.901 -0.894 C65.226 -0.339 80.970 -1.260 89.468 6.941 C98.075 15.247 99.249 32.909 98.270 49.317 C97.401 63.887 94.835 77.467 92.128 90.925 C79.961 151.417 64.966 209.425 27.967 263.932 C19.372 276.595 9.588 289.070 -0.983 292.758 C-6.732 294.764 -12.713 294.171 -16.689 290.261 C-20.482 286.531 -22.449 279.784 -23.851 272.751 C-29.775 243.030 -25.605 208.216 -24.448 176.497 C-23.259 143.885 -25.255 114.543 -26.242 80.407 C-27.183 47.831 -27.206 10.888 -1.770 1.284 Z",
				transform: "translate(32.57182312011719,7.8528289794921875)"
			}]
		},
		{
			transform: "translate(846 449) scale(0.3333333333)",
			paths: [{
				d: "M2.712 5.183 C6.824 3.618 12.920 7.485 18.914 13.557 C25.082 19.806 31.141 28.389 36.423 36.243 C47.142 52.182 54.659 65.120 61.974 82.691 C69.197 100.043 76.224 121.914 71.410 136.291 C66.709 150.330 50.717 157.223 31.906 160.315 C13.144 163.398 -8.424 162.699 -17.069 151.829 C-26.083 140.496 -21.049 118.106 -16.805 100.018 C-12.793 82.921 -9.486 69.667 -7.627 50.910 C-5.783 32.294 -5.365 8.258 2.712 5.183 Z",
				transform: "translate(31,9)"
			}]
		},
		{
			transform: "translate(980 449) scale(0.3333333333)",
			paths: [{
				d: "M-2.617 5.202 C5.796 8.982 5.772 34.214 7.946 54.062 C10.047 73.242 14.201 87.394 17.585 104.809 C20.953 122.140 23.560 142.704 13.942 152.772 C4.199 162.971 -18.089 162.397 -37.039 158.935 C-46.703 157.170 -55.498 154.654 -61.776 149.903 C-67.736 145.393 -71.427 138.869 -72.958 131.302 C-75.955 116.499 -70.689 97.707 -64.186 81.696 C-56.821 63.561 -47.870 48.994 -36.006 32.700 C-30.322 24.894 -23.969 16.692 -17.728 11.209 C-12.045 6.216 -6.454 3.478 -2.617 5.202 Z",
				transform: "translate(81,10)"
			}]
		}
	],
	"Руки": [
		{
			transform: "translate(155 324) scale(0.3333333333)",
			paths: [{
				d: "M-1.017 2.030 C11.295 7.456 18.007 26.192 21.044 43.885 C23.929 60.697 23.497 76.566 22.381 92.549 C20.160 124.394 15.228 156.694 6.875 186.805 C-2.034 218.919 -14.836 248.543 -30.525 282.412 C-38.289 299.175 -46.761 316.977 -59.399 325.417 C-71.149 333.263 -86.500 333.015 -97.140 326.157 C-118.590 312.331 -120.890 271.636 -119.251 237.640 C-117.628 203.976 -112.143 176.881 -105.385 147.301 C-98.223 115.954 -89.631 81.816 -73.666 52.151 C-66.202 38.282 -57.125 25.391 -44.518 15.268 C-30.922 4.350 -13.219 -3.347 -1.017 2.030 Z",
				transform: "translate(126.53515625,9.0859375)"
			}]
		},
		{
			transform: "translate(426 324) scale(0.3333333333)",
			paths: [{
				d: "M-0.484 2.579 C29.235 9.790 48.993 46.721 61.446 80.571 C72.967 111.889 78.236 140.569 83.134 170.634 C87.955 200.218 92.416 231.142 90.928 263.785 C90.177 280.244 87.914 297.141 80.395 310.402 C72.424 324.461 58.545 334.434 45.586 331.346 C32.380 328.200 20.128 311.488 10.791 295.665 C1.263 279.517 -5.229 264.295 -11.503 248.456 C-23.335 218.581 -34.391 186.510 -41.076 155.413 C-47.613 125.004 -49.970 95.528 -49.305 60.571 C-48.977 43.340 -47.914 24.777 -39.575 13.784 C-30.966 2.435 -14.601 -0.845 -0.484 2.579 Z",
				transform: "translate(56.773193359375,10.957275390625)"
			}]
		},
		{
			transform: "translate(146 344) scale(0.3333333333)",
			paths: [{
				d: "M-0.779 3.611 C7.103 7.414 3.206 28.903 -0.466 46.240 C-4.051 63.160 -7.421 76.127 -10.514 90.104 C-13.644 104.253 -16.490 119.436 -19.762 136.670 C-21.429 145.446 -23.206 154.753 -25.962 160.601 C-27.233 163.298 -28.712 165.260 -30.198 165.995 C-31.543 166.661 -32.894 166.324 -34.073 165.231 C-39.404 160.293 -41.234 139.937 -41.704 123.271 C-42.182 106.334 -41.256 93.208 -38.649 79.120 C-35.967 64.626 -31.506 49.115 -25.771 33.267 C-22.996 25.599 -19.923 17.853 -15.592 11.812 C-12.683 7.755 -9.207 4.468 -5.888 3.408 C-4.023 2.813 -2.207 2.921 -0.779 3.611 Z",
				transform: "translate(50,11)"
			}]
		},
		{
			transform: "translate(467 344) scale(0.3333333333)",
			paths: [{
				d: "M0.523 4.386 C9.114 4.210 18.114 26.526 23.842 44.545 C28.547 59.348 31.044 71.251 32.842 83.638 C34.804 97.152 35.934 111.243 35.160 128.524 C34.461 144.124 32.210 162.324 26.987 163.247 C23.923 163.789 19.836 158.381 17.204 151.218 C14.599 144.127 13.421 135.315 12.111 126.979 C9.553 110.695 6.494 96.225 3.471 81.832 C0.443 67.420 -2.548 53.087 -5.678 36.110 C-7.083 28.488 -8.517 20.332 -7.489 14.316 C-6.467 8.328 -3.006 4.458 0.523 4.386 Z",
				transform: "translate(14.4453125,10.69921875)"
			}]
		},
		{
			transform: "translate(451 421) scale(0.3333333333)",
			paths: [{
				d: "M0.066 4.217 C7.878 4.544 17.372 23.742 20.735 40.239 C23.658 54.577 21.949 66.876 20.389 79.718 C17.002 107.595 14.312 138.033 16.915 167.140 C22.420 228.690 51.594 284.286 72.605 342.473 C83.232 371.903 91.771 401.996 108.734 429.532 C116.701 442.466 126.527 454.836 128.020 451.952 C129.503 449.086 122.764 431.167 116.300 415.456 C102.638 382.249 90.206 358.912 77.958 331.521 C65.489 303.636 53.212 271.550 43.822 241.935 C35.635 216.116 29.644 192.175 27.579 164.169 C25.267 132.796 27.883 96.321 37.501 74.419 C39.788 69.209 42.472 64.823 46.111 66.177 C49.873 67.577 54.656 75.112 58.842 82.482 C67.227 97.246 73.216 111.352 78.133 125.677 C86.553 150.210 91.828 175.384 94.879 200.735 C98.322 229.336 98.936 258.161 103.198 287.194 C107.683 317.738 116.206 348.513 122.619 377.004 C125.930 391.719 128.679 405.825 135.607 421.933 C142.485 437.924 153.483 455.888 155.770 467.420 C157.977 478.545 152.077 483.684 138.128 489.508 C124.614 495.149 103.547 501.433 91.821 498.210 C80.372 495.063 77.825 482.854 73.420 469.787 C68.755 455.949 62.006 441.149 55.138 427.034 C41.171 398.324 26.714 372.444 10.114 346.580 C-6.818 320.200 -25.978 293.837 -42.091 267.130 C-57.760 241.160 -70.549 214.865 -80.047 183.404 C-82.519 175.213 -84.769 166.672 -85.403 158.956 C-85.923 152.612 -85.352 146.825 -83.055 144.259 C-77.959 138.568 -64.373 148.726 -52.975 159.749 C-29.165 182.773 -14.896 209.569 -2.030 236.762 C23.801 291.360 43.972 347.561 63.658 407.580 C69.451 425.241 75.202 443.233 83.771 457.288 C86.633 461.983 89.809 466.238 92.319 466.728 C95.352 467.320 97.412 462.414 97.513 456.456 C97.727 443.873 89.207 426.596 82.039 411.416 C74.893 396.285 69.090 383.236 63.496 369.699 C41.340 316.079 22.475 254.796 -8.308 203.915 C-24.009 177.962 -42.811 154.715 -65.880 132.586 C-77.610 121.334 -90.444 110.372 -91.965 95.284 C-93.432 80.739 -84.386 62.360 -72.427 64.916 C-60.603 67.443 -45.931 90.434 -35.027 97.722 C-24.645 104.661 -17.679 97.363 -15.473 85.599 C-13.071 72.786 -16.316 54.675 -14.670 36.921 C-13.125 20.258 -7.272 3.909 0.066 4.217 Z",
				transform: "translate(98,9.9375)"
			}]
		},
		{
			transform: "translate(92 422) scale(0.3333333333)",
			paths: [{
				d: "M-0.947 4.789 C6.577 5.321 11.523 22.083 12.707 39.227 C13.907 56.611 11.239 74.390 13.693 86.093 C15.979 96.990 22.705 102.621 33.013 96.214 C44.354 89.167 60.030 67.552 71.806 65.791 C83.824 63.995 91.780 82.879 89.091 97.696 C86.430 112.361 73.344 123.042 61.720 134.097 C38.768 155.926 21.515 179.214 6.528 204.951 C-23.751 256.946 -44.788 318.937 -67.809 371.432 C-73.846 385.198 -80.019 398.311 -87.304 415.866 C-94.545 433.318 -102.886 455.161 -101.237 460.935 C-99.684 466.374 -89.271 457.561 -81.576 445.553 C-73.765 433.363 -68.755 417.880 -63.721 402.808 C-43.291 341.636 -22.476 287.222 4.585 231.073 C18.380 202.449 33.798 173.374 58.277 152.782 C64.125 147.863 70.489 143.428 74.889 143.556 C79.102 143.678 81.513 147.987 82.330 153.540 C84.092 165.510 78.448 183.260 72.298 199.186 C60.011 231.005 45.702 255.537 29.352 281.136 C13.330 306.221 -4.653 332.329 -21.201 357.870 C-37.920 383.675 -53.176 408.901 -64.045 438.961 C-74.028 466.574 -80.309 498.264 -105.621 497.092 C-112.442 496.777 -120.644 494.074 -129.397 492.178 C-137.703 490.379 -146.505 489.306 -151.738 486.563 C-162.778 480.779 -157.941 467.568 -152.836 453.896 C-142.987 427.521 -132.139 399.430 -124.355 370.801 C-109.364 315.658 -105.745 258.521 -98.815 203.821 C-95.024 173.900 -90.243 144.708 -78.036 113.197 C-72.049 97.742 -64.276 81.728 -56.051 72.311 C-52.153 67.847 -48.154 64.866 -44.909 67.002 C-42.000 68.918 -39.697 74.947 -37.749 81.041 C-20.200 135.939 -31.407 196.098 -49.824 250.984 C-69.476 309.552 -97.337 362.115 -124.868 421.995 C-128.535 429.971 -132.197 438.077 -132.518 443.790 C-132.814 449.068 -130.260 452.304 -127.225 451.629 C-121.188 450.286 -113.252 433.469 -106.355 417.822 C-92.468 386.315 -82.795 359.558 -71.720 331.934 C-50.181 278.207 -23.336 221.198 -18.802 162.796 C-16.610 134.567 -19.630 106.012 -23.024 77.621 C-24.723 63.413 -26.515 49.246 -22.466 34.506 C-18.392 19.673 -8.404 4.260 -0.947 4.789 Z",
				transform: "translate(173.5,7.9375)"
			}]
		},
		{
			transform: "translate(786 319) scale(0.3333333333)",
			paths: [{
				d: "M-0.391 3.605 C7.623 4.290 14.322 19.367 19.538 32.730 C24.881 46.421 28.668 58.312 31.961 71.142 C38.190 95.411 42.655 123.036 41.391 147.364 C40.106 172.116 32.891 193.457 21.555 219.526 C9.652 246.899 -6.793 279.485 -26.596 279.368 C-36.926 279.307 -48.170 270.348 -53.332 257.569 C-57.962 246.106 -57.698 231.570 -57.075 217.957 C-55.890 192.060 -53.402 169.501 -49.540 146.480 C-45.437 122.022 -39.783 97.041 -34.299 71.461 C-30.810 55.182 -27.389 38.661 -20.051 23.618 C-17.595 18.582 -14.700 13.712 -11.471 10.003 C-7.952 5.959 -4.035 3.294 -0.391 3.605 Z",
				transform: "translate(64.36279296875,8.376220703125)"
			}]
		},
		{
			transform: "translate(1040 319) scale(0.3333333333)",
			paths: [{
				d: "M-1.365 3.447 C17.663 16.233 22.946 46.439 28.672 74.027 C34.098 100.171 39.922 123.965 43.385 147.870 C46.800 171.450 47.918 195.139 48.693 222.564 C49.111 237.335 49.430 253.191 43.535 263.971 C37.783 274.492 26.114 280.180 15.945 278.766 C-4.572 275.914 -18.981 244.149 -29.106 217.125 C-39.143 190.336 -44.971 168.205 -45.318 142.838 C-45.646 118.881 -41.086 92.039 -35.299 67.804 C-30.783 48.893 -25.521 31.571 -16.667 12.233 C-14.329 7.128 -11.741 1.882 -8.316 1.106 C-6.154 0.616 -3.660 1.905 -1.365 3.447 Z",
				transform: "translate(52.2421875,8.23046875)"
			}]
		},
		{
			transform: "translate(760 324) scale(0.3333333333)",
			paths: [{
				d: "M-4.083 4.503 C-0.348 7.251 -2.428 19.032 -4.910 30.250 C-7.218 40.681 -9.875 50.626 -12.122 60.571 C-16.896 81.695 -19.824 102.818 -24.652 123.074 C-30.170 146.223 -38.171 168.238 -51.856 189.578 C-57.710 198.707 -64.604 207.712 -72.031 214.197 C-75.670 217.376 -79.438 219.949 -82.919 221.222 C-86.511 222.535 -89.798 222.464 -92.396 221.044 C-103.326 215.068 -102.051 185.204 -99.191 160.956 C-96.283 136.314 -91.738 117.472 -83.507 97.474 C-74.881 76.516 -62.208 54.289 -47.613 36.669 C-41.641 29.458 -35.347 23.020 -27.850 16.671 C-18.843 9.044 -8.099 1.547 -4.083 4.503 Z",
				transform: "translate(108,9)"
			}]
		},
		{
			transform: "translate(1064 324) scale(0.3333333333)",
			paths: [{
				d: "M2.892 3.772 C6.849 1.266 17.299 9.594 25.969 17.255 C33.022 23.486 38.898 29.277 44.495 35.814 C59.077 52.846 71.765 74.944 80.321 96.063 C88.227 115.577 92.606 134.254 95.696 157.677 C98.690 180.370 100.474 207.517 92.056 218.372 C89.798 221.284 86.805 223.023 83.307 222.769 C80.114 222.537 76.498 220.644 72.885 217.817 C65.624 212.137 58.370 202.690 52.184 193.473 C38.784 173.511 30.388 154.629 25.136 133.400 C19.907 112.269 17.793 88.813 13.120 67.236 C10.700 56.059 7.593 45.387 4.606 32.896 C1.645 20.521 -1.198 6.362 2.892 3.772 Z",
				transform: "translate(9,9)"
			}]
		},
		{
			transform: "translate(764 392) scale(0.3333333333)",
			paths: [{
				d: "M-1.129 5.045 C4.639 6.590 9.625 14.412 13.156 23.343 C16.809 32.582 18.905 43.008 20.500 53.243 C23.400 71.835 24.649 89.793 24.532 106.822 C24.411 124.369 22.840 140.927 15.507 159.913 C7.611 180.357 -6.965 203.615 -20.741 201.674 C-27.984 200.654 -35.006 192.668 -38.656 182.985 C-41.887 174.416 -42.478 164.518 -43.114 154.734 C-44.409 134.847 -45.894 115.434 -45.763 97.490 C-45.636 80.174 -44.006 64.224 -36.418 45.535 C-28.204 25.304 -13.008 1.862 -1.129 5.045 Z",
				transform: "translate(53.3125,7.9375)"
			}]
		},
		{
			transform: "translate(1070 392) scale(0.3333333333)",
			paths: [{
				d: "M0.413 3.878 C6.679 2.980 14.679 10.265 21.521 19.020 C28.237 27.615 33.838 37.626 37.717 47.517 C44.904 65.841 46.185 83.749 46.562 101.956 C46.922 119.376 46.455 137.068 44.551 156.540 C43.467 167.622 41.917 179.281 37.826 187.901 C33.861 196.259 27.507 201.761 20.815 201.731 C7.493 201.673 -7.168 179.690 -15.053 159.423 C-22.328 140.724 -23.835 123.485 -24.073 106.165 C-24.307 89.070 -23.305 71.896 -20.315 52.938 C-18.652 42.396 -16.375 31.303 -12.954 21.697 C-9.687 12.525 -5.377 4.707 0.413 3.878 Z",
				transform: "translate(32.875,8.4375)"
			}]
		},
		{
			transform: "translate(703 428) scale(0.3333333333)",
			paths: [{
				d: "M-1.020 3.208 C5.959 4.544 11.713 21.882 14.653 37.144 C17.592 52.398 17.720 65.579 17.451 78.945 C16.925 105.147 14.875 132.064 9.782 158.557 C-1.015 214.729 -25.494 268.995 -47.315 320.655 C-58.454 347.026 -68.900 372.719 -81.771 402.254 C-85.122 409.946 -88.639 417.898 -90.690 426.545 C-92.661 434.847 -93.281 443.789 -92.533 447.680 C-91.090 455.187 -84.552 443.885 -78.379 432.065 C-53.027 383.516 -33.842 326.230 -14.223 270.973 C5.069 216.637 24.781 164.264 66.119 120.627 C76.061 110.132 87.253 100.143 92.113 104.276 C96.819 108.280 95.585 125.532 93.043 140.781 C87.627 173.278 76.275 196.683 62.980 220.932 C49.341 245.807 33.656 271.570 17.742 296.118 C1.924 320.518 -14.121 343.717 -29.074 368.510 C-44.212 393.608 -58.232 420.339 -68.230 447.832 C-73.266 461.679 -77.282 475.719 -88.737 479.939 C-99.607 483.943 -117.178 479.103 -130.363 473.900 C-144.450 468.340 -153.531 462.365 -153.440 451.688 C-153.350 441.191 -144.395 426.150 -137.434 411.513 C-123.695 382.619 -117.727 355.299 -112.654 327.291 C-103.271 275.493 -96.947 221.343 -88.618 168.663 C-84.191 140.665 -79.199 113.082 -64.787 86.255 C-57.575 72.831 -48.005 59.596 -42.149 61.981 C-36.399 64.322 -34.230 81.717 -32.903 97.551 C-30.386 127.583 -30.899 152.001 -34.145 177.373 C-37.592 204.317 -44.120 232.338 -53.145 259.357 C-71.623 314.676 -100.567 365.797 -120.670 419.094 C-123.356 426.215 -125.884 433.374 -125.015 436.386 C-124.250 439.036 -120.856 438.477 -117.516 435.580 C-110.427 429.432 -103.584 412.757 -97.347 397.529 C-84.865 367.053 -74.810 342.368 -64.695 316.320 C-45.009 265.622 -25.098 209.758 -22.191 154.241 C-20.788 127.450 -23.345 100.739 -24.364 73.928 C-24.854 61.032 -24.989 48.113 -21.399 34.289 C-17.330 18.616 -8.476 1.780 -1.020 3.208 Z",
				transform: "translate(168.5234375,9.0390625)"
			}]
		},
		{
			transform: "translate(1068 428) scale(0.3333333333)",
			paths: [{
				d: "M0.439 6.841 C18.105 14.055 19.872 48.860 19.196 78.995 C18.545 108.037 15.626 132.741 17.042 158.323 C20.017 212.068 42.126 269.688 59.589 321.087 C68.728 347.986 76.594 373.182 91.560 404.077 C99.146 419.735 108.555 436.858 111.486 436.496 C114.120 436.170 111.525 421.731 107.529 408.306 C99.028 379.751 84.187 355.788 72.439 329.756 C60.814 303.995 52.219 276.207 44.725 249.250 C37.363 222.770 31.064 197.090 28.113 169.207 C25.082 140.578 25.581 109.626 30.275 82.903 C32.516 70.147 35.713 58.355 41.511 60.445 C47.607 62.643 56.578 80.187 63.130 96.028 C75.360 125.597 79.161 149.238 82.615 174.353 C89.984 227.935 95.776 288.227 107.209 342.938 C113.047 370.876 120.357 397.359 134.117 425.672 C140.773 439.367 148.938 453.491 143.846 461.307 C138.999 468.747 122.140 470.471 107.826 473.438 C92.908 476.530 80.755 480.971 72.585 475.494 C64.263 469.914 60.074 454.041 54.980 439.475 C44.838 410.476 31.107 386.655 16.363 363.045 C-14.679 313.338 -50.214 264.568 -77.488 211.411 C-90.492 186.066 -101.619 159.723 -103.475 130.271 C-104.308 117.052 -103.274 103.206 -97.258 101.441 C-90.314 99.403 -76.732 113.460 -65.530 126.527 C-43.345 152.404 -30.494 174.392 -18.935 200.270 C-7.373 226.156 2.896 255.933 13.119 283.117 C23.476 310.659 33.784 335.539 42.476 364.984 C51.104 394.215 58.139 427.947 74.021 444.840 C77.620 448.668 81.674 451.631 83.384 449.087 C85.140 446.474 84.425 438.053 82.920 430.398 C79.707 414.059 72.892 401.214 66.778 388.070 C54.591 361.868 45.186 334.476 35.071 307.295 C15.129 253.708 -7.579 200.940 -16.888 144.401 C-20.911 119.967 -22.431 94.828 -21.731 71.341 C-21.359 58.880 -20.363 46.883 -18.425 31.384 C-17.408 23.247 -16.132 14.144 -12.826 9.588 C-9.466 4.958 -4.009 5.025 0.439 6.841 Z",
				transform: "translate(113,11)"
			}]
		}
	],
	"Спина": [
		{
			transform: "translate(356 205) scale(0.3333333333)",
			paths: [{
				d: "M2.568 4.830 C7.651 1.853 24.341 14.926 37.492 24.836 C49.944 34.220 59.223 40.770 71.279 47.762 C84.450 55.401 100.934 63.569 113.834 72.356 C119.880 76.475 125.139 80.731 124.967 84.827 C124.814 88.461 120.387 91.970 115.217 94.699 C90.797 107.588 49.780 103.082 29.836 83.116 C19.964 73.235 15.255 59.566 9.618 43.159 C4.010 26.838 -2.516 7.807 2.568 4.830 Z",
				transform: "translate(9,11)"
			}]
		},
		{
			transform: "translate(230 206) scale(0.3333333333)",
			paths: [{
				d: "M-1.894 4.699 C4.325 7.843 -1.816 26.265 -7.459 42.395 C-13.358 59.258 -18.713 73.617 -29.078 83.200 C-48.735 101.374 -86.413 102.371 -111.810 91.877 C-118.906 88.945 -125.043 85.116 -124.429 80.799 C-123.877 76.927 -117.895 72.662 -111.485 68.540 C-98.415 60.137 -83.568 52.331 -70.895 44.791 C-58.737 37.559 -48.579 30.571 -36.363 21.693 C-30.503 17.434 -24.170 12.740 -18.077 9.258 C-11.425 5.457 -5.059 3.100 -1.894 4.699 Z",
				transform: "translate(138,11)"
			}]
		},
		{
			transform: "translate(847 165) scale(0.3333333333)",
			paths: [{
				d: "M-3.411 0.870 C4.049 1.562 13.012 5.327 17.540 11.749 C22.128 18.256 22.163 27.492 21.959 36.564 C21.543 54.976 20.140 72.716 19.634 90.058 C18.696 122.220 20.844 153.011 13.026 185.432 C8.690 203.414 1.288 221.897 -13.016 229.535 C-25.507 236.204 -43.260 234.602 -59.344 232.435 C-90.754 228.203 -115.801 221.814 -148.196 220.202 C-164.709 219.381 -183.130 219.801 -197.427 216.950 C-205.452 215.350 -212.177 212.720 -212.627 208.660 C-213.053 204.813 -207.843 199.684 -201.974 194.760 C-178.948 175.442 -145.781 159.299 -117.984 142.045 C-90.267 124.841 -67.889 106.532 -53.672 75.634 C-38.947 43.632 -32.976 -1.874 -3.411 0.870 Z",
				transform: "translate(227.3125,7.4375)"
			}]
		},
		{
			transform: "translate(931 165) scale(0.3333333333)",
			paths: [{
				d: "M2.655 0.705 C33.542 -0.954 38.999 46.036 54.152 78.512 C68.599 109.475 91.860 127.245 120.778 144.367 C149.690 161.485 184.256 177.957 204.421 197.184 C209.649 202.169 213.908 207.339 211.837 210.881 C209.917 214.165 202.552 216.049 194.648 217.250 C179.210 219.596 161.716 219.334 145.660 220.330 C112.679 222.375 85.761 229.722 53.259 232.994 C37.072 234.623 19.499 235.242 7.618 227.424 C-4.705 219.316 -10.905 202.132 -14.550 185.497 C-21.812 152.359 -18.933 121.400 -19.617 88.907 C-19.981 71.589 -21.357 53.835 -21.879 35.396 C-22.156 25.572 -22.191 15.554 -16.842 9.172 C-12.398 3.869 -4.238 1.076 2.655 0.705 Z",
				transform: "translate(27.625,7.5625)"
			}]
		},
		{
			transform: "translate(832 240) scale(0.3333333333)",
			paths: [{
				d: "M-1.537 1.529 C51.011 2.103 99.483 2.701 145.918 17.224 C168.795 24.380 191.177 34.915 203.566 53.342 C216.463 72.525 218.529 100.261 219.796 126.710 C222.381 180.724 221.630 229.370 222.191 281.267 C222.747 332.663 224.591 387.247 222.288 436.564 C222.015 442.409 221.684 448.180 220.525 452.189 C219.264 456.548 217.024 458.822 213.862 458.219 C207.907 457.083 198.682 445.744 190.555 434.626 C174.122 412.145 162.175 390.567 150.113 368.759 C124.646 322.714 98.669 275.649 78.408 226.255 C58.123 176.806 43.567 125.024 0.738 88.435 C-20.111 70.624 -47.660 56.413 -50.499 35.577 C-51.945 24.966 -46.982 12.636 -37.201 6.752 C-28.044 1.244 -14.663 1.386 -1.537 1.529 Z",
				transform: "translate(64.16015625,7.734375)"
			}]
		},
		{
			transform: "translate(932 240) scale(0.3333333333)",
			paths: [{
				d: "M-1.242 -0.093 C10.665 -1.285 24.033 -2.383 35.332 1.521 C48.846 6.190 59.401 18.015 61.300 28.409 C64.870 47.946 37.863 62.433 16.860 79.875 C-26.207 115.642 -44.028 163.835 -63.770 212.224 C-83.381 260.294 -104.889 308.558 -130.095 353.183 C-142.370 374.913 -155.521 395.780 -169.266 417.631 C-176.119 428.526 -183.119 439.665 -192.025 451.445 C-196.633 457.539 -201.750 463.805 -204.826 463.751 C-207.391 463.706 -208.536 459.268 -209.524 454.697 C-219.291 409.493 -213.590 351.286 -212.968 296.577 C-212.353 242.606 -216.680 192.040 -211.848 138.662 C-207.287 88.284 -194.567 35.401 -148.996 17.631 C-126.215 8.747 -95.223 8.639 -70.129 7.029 C-45.687 5.461 -26.839 2.468 -1.242 -0.093 Z",
				transform: "translate(221.68359375,7.734375)"
			}]
		},
		{
			transform: "translate(809 241) scale(0.3333333333)",
			paths: [{
				d: "M1.619 -0.522 C8.570 -0.894 14.699 -0.402 17.269 2.733 C19.932 5.982 18.772 12.070 15.308 16.964 C8.359 26.779 -7.860 31.789 -22.811 31.127 C-30.818 30.772 -38.461 28.791 -41.241 25.043 C-43.778 21.624 -42.266 16.734 -38.352 12.740 C-30.431 4.655 -12.670 0.242 1.619 -0.522 Z",
				transform: "translate(54.37890625,7.76953125)"
			}]
		},
		{
			transform: "translate(1025 241) scale(0.3333333333)",
			paths: [{
				d: "M-1.353 -0.505 C4.276 -1.620 11.755 -0.667 19.153 0.835 C26.519 2.330 33.804 4.369 39.302 7.762 C44.889 11.210 48.631 16.057 48.150 20.225 C47.673 24.365 43.031 27.835 37.028 29.668 C25.242 33.267 8.211 30.556 -2.149 22.328 C-7.481 18.093 -11.046 12.397 -10.833 7.970 C-10.627 3.686 -6.884 0.592 -1.353 -0.505 Z",
				transform: "translate(22.35107421875,7.814697265625)"
			}]
		},
		{
			transform: "translate(819 324) scale(0.3333333333)",
			paths: [{
				d: "M4.737 5.324 C15.551 -3.741 41.982 18.288 66.392 25.012 C88.679 31.150 109.281 24.531 129.800 25.627 C150.929 26.756 171.968 36.067 187.233 50.577 C202.385 64.979 211.848 84.505 222.642 104.163 C245.309 145.449 273.846 187.321 269.832 229.615 C265.979 270.227 232.111 311.228 211.824 350.420 C201.094 371.147 194.163 391.369 176.827 406.291 C172.907 409.666 168.454 412.770 164.269 412.669 C159.827 412.563 155.686 408.848 151.736 404.823 C143.840 396.777 136.711 387.497 130.200 378.035 C103.361 339.032 87.022 296.959 69.576 254.326 C51.940 211.231 33.173 167.565 20.138 123.493 C14.162 103.287 9.392 82.996 4.238 61.629 C1.687 51.052 -0.958 40.212 -1.365 29.653 C-1.762 19.352 -0.029 9.319 4.737 5.324 Z",
				transform: "translate(9,9)"
			}]
		},
		{
			transform: "translate(948 324) scale(0.3333333333)",
			paths: [{
				d: "M-3.537 5.929 C6.959 12.359 3.994 39.131 -0.196 62.054 C-4.664 86.495 -10.525 106.561 -17.365 127.250 C-31.340 169.523 -49.405 214.400 -67.187 256.774 C-84.797 298.736 -102.130 338.243 -129.592 379.076 C-136.184 388.878 -143.360 398.756 -151.179 404.031 C-158.324 408.852 -166.006 409.827 -173.072 406.051 C-181.023 401.802 -188.195 391.536 -193.776 381.497 C-199.458 371.276 -203.492 361.289 -208.537 351.182 C-228.105 311.982 -262.890 270.977 -267.497 229.787 C-272.289 186.943 -244.431 143.900 -220.835 102.898 C-209.298 82.853 -198.781 63.295 -184.043 47.375 C-176.735 39.482 -168.391 32.483 -158.245 29.087 C-148.269 25.749 -136.552 25.894 -125.447 26.229 C-103.997 26.878 -84.828 28.237 -62.927 21.602 C-40.190 14.713 -14.509 -0.793 -3.537 5.929 Z",
				transform: "translate(277,10)"
			}]
		},
		{
			transform: "translate(881 407) scale(0.3333333333)",
			paths: [{
				d: "M0.274 3.949 C10.514 5.298 15.015 29.209 17.384 48.834 C19.434 65.817 19.887 79.591 20.206 94.266 C20.973 129.500 20.969 169.924 20.821 206.687 C20.672 243.445 20.380 276.543 21.041 317.912 C21.357 337.685 21.890 359.349 14.243 368.171 C10.765 372.183 5.597 373.539 -0.114 371.617 C-6.101 369.602 -12.684 363.983 -19.745 358.727 C-49.648 336.470 -88.143 320.714 -101.972 290.740 C-109.033 275.438 -109.665 256.429 -109.858 237.884 C-110.045 219.992 -109.824 202.532 -106.119 185.690 C-98.417 150.679 -75.658 118.339 -58.085 86.932 C-49.370 71.357 -41.931 56.011 -32.570 38.973 C-28.050 30.745 -23.081 22.122 -17.378 15.319 C-11.523 8.334 -4.893 3.268 0.274 3.949 Z",
				transform: "translate(118.4921875,8.375)"
			}]
		},
		{
			transform: "translate(933 407) scale(0.3333333333)",
			paths: [{
				d: "M-1.042 4.330 C9.597 4.213 23.167 27.428 33.228 46.226 C43.168 64.800 49.681 79.061 58.134 94.504 C74.767 124.893 98.910 159.857 102.901 194.497 C104.720 210.287 102.351 226.009 101.978 242.945 C101.587 260.693 103.388 279.774 96.373 293.840 C89.051 308.521 72.125 317.739 56.662 328.660 C41.443 339.409 27.641 351.808 12.354 362.429 C4.948 367.575 -2.806 372.303 -9.101 372.810 C-15.346 373.313 -20.154 369.662 -23.119 363.937 C-29.513 351.585 -27.327 329.578 -26.182 309.212 C-23.884 268.311 -25.787 234.029 -26.076 197.230 C-26.359 161.157 -25.090 122.664 -24.647 86.679 C-24.461 71.598 -24.420 56.957 -21.298 41.069 C-17.848 23.513 -10.637 4.435 -1.042 4.330 Z",
				transform: "translate(33.30078125,8.2578125)"
			}]
		}
	],
	"Грудь": [{
		transform: "translate(211 251) scale(0.3333333333)",
		paths: [{
			d: "M0.262 -0.930 C41.085 -7.231 85.067 4.240 119.584 25.075 C137.559 35.926 152.968 49.316 159.495 67.665 C165.817 85.440 163.803 107.869 163.154 129.662 C162.470 152.581 163.295 174.797 163.661 197.329 C164.000 218.223 163.945 239.388 155.344 255.408 C146.255 272.335 127.626 283.518 107.281 289.817 C88.977 295.484 69.284 297.197 49.541 297.901 C8.771 299.353 -32.210 296.496 -66.232 277.050 C-102.762 256.170 -131.270 216.166 -137.840 174.994 C-150.525 95.513 -81.461 11.682 0.262 -0.930 Z",
			transform: "translate(147.98046875,7.7412109375)"
		}]
	}, {
		transform: "translate(317 251) scale(0.3333333333)",
		paths: [{
			d: "M0.316 -1.959 C84.976 -10.174 171.264 63.333 175.125 147.071 C176.979 187.293 159.815 229.876 129.974 257.111 C99.827 284.625 56.743 296.474 15.539 298.525 C-3.613 299.478 -22.358 298.315 -41.905 295.478 C-64.100 292.258 -87.328 286.880 -102.859 274.424 C-118.039 262.248 -125.865 243.309 -128.759 222.783 C-131.721 201.777 -129.517 179.110 -129.057 156.005 C-128.187 112.372 -133.537 67.179 -108.499 41.042 C-96.019 28.014 -75.989 19.720 -55.803 12.433 C-37.212 5.722 -18.488 -0.134 0.316 -1.959 Z",
			transform: "translate(135.98046875,7.7412109375)"
		}]
	}]
};

//#endregion
//#region body-map.tsx
const VIEWBOX_W = 1254;
const VIEWBOX_H = 1254;
function applyTransform(cx, transform) {
	if (!transform) return;
	const re = /(\w+)\(([^)]*)\)/g;
	let match;
	while ((match = re.exec(transform)) !== null) {
		const name = match[1];
		const args = match[2].split(/[\s,]+/).filter(Boolean).map(Number);
		switch (name) {
			case "translate":
				cx.translate(args[0] ?? 0, args[1] ?? 0);
				break;
			case "scale":
				cx.scale(args[0] ?? 1, args[1] ?? args[0] ?? 1);
				break;
			case "rotate":
				cx.rotate((args[0] ?? 0) * Math.PI / 180);
				break;
			case "matrix": if (args.length >= 6) cx.transform(args[0], args[1], args[2], args[3], args[4], args[5]);
		}
	}
}
function BodyMap(props) {
	const width = props.width ?? 200;
	const height = width * VIEWBOX_H / VIEWBOX_W;
	const maxVolume = props.groups.reduce((m, g) => Math.max(m, g.volume), 0);
	const volumeByGroup = new Map(props.groups.map((g) => [g.group, g.volume]));
	const fillFor = (group) => {
		const volume = volumeByGroup.get(group) ?? 0;
		if (maxVolume <= 0 || volume <= 0) return colorAlpha(props.colors.muted, .1);
		const alpha = .2 + volume / maxVolume * .7;
		return colorAlpha(props.colors.accent, alpha);
	};
	const silhouetteFill = colorAlpha(props.colors.muted, .06);
	const silhouetteStroke = colorAlpha(props.colors.muted, .25);
	const regionStroke = colorAlpha(props.colors.background, .4);
	const silhouetteShapes = BODY_SILHOUETTES.map((s) => ({
		transform: s.transform,
		paths: s.paths.map((p) => ({
			d: p.d,
			transform: p.transform,
			path: new Path2D(p.d)
		}))
	}));
	const regionPaths = Object.entries(MUSCLE_REGIONS).map(([group, shapes]) => ({
		group,
		shapes: shapes.map((s) => ({
			transform: s.transform,
			paths: s.paths.map((p) => ({
				d: p.d,
				transform: p.transform,
				path: new Path2D(p.d)
			}))
		}))
	}));
	const draw = (cx, size) => {
		const scale = size.width / VIEWBOX_W;
		cx.save();
		cx.scale(scale, scale);
		for (const shape of silhouetteShapes) {
			cx.save();
			applyTransform(cx, shape.transform);
			cx.fillStyle = silhouetteFill;
			cx.strokeStyle = silhouetteStroke;
			cx.lineWidth = 2;
			for (const p of shape.paths) {
				cx.save();
				applyTransform(cx, p.transform);
				cx.fill(p.path);
				cx.stroke(p.path);
				cx.restore();
			}
			cx.restore();
		}
		for (const region of regionPaths) {
			const fill = fillFor(region.group);
			for (const shape of region.shapes) {
				cx.save();
				applyTransform(cx, shape.transform);
				cx.fillStyle = fill;
				cx.strokeStyle = regionStroke;
				cx.lineWidth = 1;
				for (const p of shape.paths) {
					cx.save();
					applyTransform(cx, p.transform);
					cx.fill(p.path);
					cx.stroke(p.path);
					cx.restore();
				}
				cx.restore();
			}
		}
		cx.restore();
	};
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "style", {
			width,
			height,
			alignItems: "center"
		});
		insert(__nsh_hv0, component(Canvas, {
			draw,
			style: {
				width,
				height
			}
		}));
		return __nsh_hv0;
	})();
}

//#endregion
//#region trainings-model.ts
function workoutVolume(workout) {
	let total = 0;
	for (const exercise of workout.exercises) for (const set of exercise.sets) if (set.weightKg != null && set.reps != null) total += set.weightKg * set.reps;
	return total;
}
function workoutSetCount(workout) {
	return workout.exercises.reduce((n, ex) => n + ex.sets.length, 0);
}
function volumeSeries(workouts) {
	return [...workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((w) => ({
		date: w.startedAt.slice(0, 10),
		volume: Math.round(workoutVolume(w)),
		title: w.title
	}));
}
function durationSeries(workouts) {
	return [...workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((w) => ({
		date: w.startedAt.slice(0, 10),
		minutes: Math.round(w.durationSec / 60),
		title: w.title
	}));
}
function exerciseVolumes(workouts) {
	const byName = /* @__PURE__ */ new Map();
	for (const workout of workouts) for (const exercise of workout.exercises) {
		const entry = byName.get(exercise.name) ?? {
			volume: 0,
			sets: 0
		};
		for (const set of exercise.sets) {
			entry.sets += 1;
			if (set.weightKg != null && set.reps != null) entry.volume += set.weightKg * set.reps;
		}
		byName.set(exercise.name, entry);
	}
	return [...byName.entries()].map(([name, { volume, sets }]) => ({
		name,
		volume: Math.round(volume),
		sets
	})).sort((a, b) => b.volume - a.volume);
}
function formatDuration(seconds) {
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes} мин`;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest > 0 ? `${hours} ч ${rest} мин` : `${hours} ч`;
}
function formatDistance(meters) {
	if (meters == null) return "—";
	return `${(meters / 1e3).toFixed(1)} км`;
}
function formatVolume(volume) {
	return Math.round(volume).toLocaleString("ru-RU");
}
const MUSCLE_GROUP_PATTERNS = [
	[/bench|push.?up|chest|fly|pec/i, "Грудь"],
	[/row|pull.?up|pulldown|lat|deadlift|back/i, "Спина"],
	[/squat|leg|lunge|calf|quad|hamstring/i, "Ноги"],
	[/shoulder|overhead|lateral|press|deltoid/i, "Плечи"],
	[/bicep|curl|tricep|pushdown|hammer|arm/i, "Руки"],
	[/plank|crunch|ab|core|leg.?raise/i, "Пресс"],
	[/run|treadmill|cycl|rowing|cardio|jump/i, "Кардио"]
];
function muscleGroupForExercise(name) {
	for (const [pattern, group] of MUSCLE_GROUP_PATTERNS) if (pattern.test(name)) return group;
	return "Другое";
}
function muscleGroupVolumes(workouts) {
	const byGroup = /* @__PURE__ */ new Map();
	for (const workout of workouts) for (const exercise of workout.exercises) {
		const group = muscleGroupForExercise(exercise.name);
		const entry = byGroup.get(group) ?? {
			volume: 0,
			sets: 0
		};
		for (const set of exercise.sets) {
			entry.sets += 1;
			if (set.weightKg != null && set.reps != null) entry.volume += set.weightKg * set.reps;
		}
		byGroup.set(group, entry);
	}
	return [...byGroup.entries()].map(([group, { volume, sets }]) => ({
		group,
		volume: Math.round(volume),
		sets
	})).sort((a, b) => b.volume - a.volume);
}

//#endregion
//#region trainings.tsx
const CHART_HEIGHT = 180;
const CARD = {
	borderWidth: 1,
	borderRadius: 14,
	padding: 16,
	gap: 10
};
const trainingsView = signal("activity");
const TRAININGS_SUBPAGES = [{
	id: "activity",
	label: "Активность",
	icon: "clock"
}, {
	id: "charts",
	label: "Графики",
	icon: "week"
}];
function ChartBar(props) {
	const ratio = props.max > 0 ? props.value / props.max : 0;
	const barHeight = Math.max(2, Math.round(ratio * (props.height - 30)));
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "flex-1 items-center justify-end");
		prop(__nsh_hv0, "style", { gap: 4 });
		const __nsh_hv1 = element("text");
		prop(__nsh_hv1, "class", "text-[10px]");
		bindProp(__nsh_hv1, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv1, () => props.value > 0 ? formatVolume(props.value) : "");
		const __nsh_hv2 = element("view");
		bindProp(__nsh_hv2, "style", () => ({
			width: "70%",
			height: barHeight,
			borderRadius: 4,
			backgroundColor: colorAlpha(props.colors.accent, .75)
		}));
		const __nsh_hv3 = element("text");
		prop(__nsh_hv3, "class", "text-[10px]");
		bindProp(__nsh_hv3, "style", () => ({
			color: props.colors.muted,
			width: 40,
			overflow: "hidden"
		}));
		insert(__nsh_hv3, () => props.label);
		append(__nsh_hv0, __nsh_hv1);
		append(__nsh_hv0, __nsh_hv2);
		append(__nsh_hv0, __nsh_hv3);
		return __nsh_hv0;
	})();
}
function BarChart(props) {
	const max = props.data.reduce((m, d) => Math.max(m, d.value), 0);
	return (() => {
		const __nsh_hv4 = element("view");
		prop(__nsh_hv4, "class", "flex-row items-end");
		bindProp(__nsh_hv4, "style", () => ({
			height: props.height,
			gap: 4
		}));
		insert(__nsh_hv4, () => props.data.map((d) => component(ChartBar, {
			get label() {
				return d.label;
			},
			get value() {
				return d.value;
			},
			max,
			get colors() {
				return props.colors;
			},
			get height() {
				return props.height;
			}
		})));
		return __nsh_hv4;
	})();
}
function HBarRow(props) {
	const ratio = props.max > 0 ? props.value / props.max : 0;
	return (() => {
		const __nsh_hv5 = element("view");
		prop(__nsh_hv5, "class", "flex-row items-center");
		prop(__nsh_hv5, "style", {
			gap: 8,
			height: 28
		});
		const __nsh_hv6 = element("text");
		prop(__nsh_hv6, "class", "text-[12px]");
		bindProp(__nsh_hv6, "style", () => ({
			color: props.colors.foreground,
			width: 140,
			overflow: "hidden"
		}));
		insert(__nsh_hv6, () => props.label);
		const __nsh_hv7 = element("view");
		prop(__nsh_hv7, "class", "flex-1");
		bindProp(__nsh_hv7, "style", () => ({
			height: 16,
			borderRadius: 4,
			backgroundColor: colorAlpha(props.colors.muted, .15)
		}));
		const __nsh_hv8 = element("view");
		bindProp(__nsh_hv8, "style", () => ({
			width: `${Math.round(ratio * 100)}%`,
			height: "100%",
			borderRadius: 4,
			backgroundColor: colorAlpha(props.colors.accent, .75)
		}));
		append(__nsh_hv7, __nsh_hv8);
		const __nsh_hv9 = element("text");
		prop(__nsh_hv9, "class", "text-[11px]");
		bindProp(__nsh_hv9, "style", () => ({
			color: props.colors.muted,
			width: 60,
			textAlign: "right"
		}));
		insert(__nsh_hv9, () => formatVolume(props.value));
		append(__nsh_hv5, __nsh_hv6);
		append(__nsh_hv5, __nsh_hv7);
		append(__nsh_hv5, __nsh_hv9);
		return __nsh_hv5;
	})();
}
const MONTHS_SHORT = [
	"янв",
	"фев",
	"мар",
	"апр",
	"мая",
	"июн",
	"июл",
	"авг",
	"сен",
	"окт",
	"ноя",
	"дек"
];
function formatShortDate(iso) {
	const d = new Date(iso);
	return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}
function WorkoutSquare(props) {
	const w = props.workout;
	const volume = workoutVolume(w);
	workoutSetCount(w);
	const bgAlpha = .06 + (props.maxVolume > 0 ? volume / props.maxVolume : 0) * .18;
	const infoParts = [
		formatDuration(w.durationSec),
		w.distanceM != null ? formatDistance(w.distanceM) : null,
		`${w.exercises.length} упр.`,
		volume > 0 ? `${formatVolume(volume)} кг` : null
	].filter(Boolean);
	return (() => {
		const __nsh_hv10 = element("view");
		bindProp(__nsh_hv10, "style", () => ({
			width: 150,
			height: 150,
			borderRadius: 14,
			borderWidth: 1,
			borderColor: props.colors.border,
			backgroundColor: colorAlpha(props.colors.accent, bgAlpha),
			padding: 12,
			gap: 6,
			justifyContent: "space-between"
		}));
		const __nsh_hv11 = element("view");
		prop(__nsh_hv11, "style", { gap: 2 });
		const __nsh_hv12 = element("text");
		prop(__nsh_hv12, "class", "text-[11px] font-medium");
		bindProp(__nsh_hv12, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv12, () => formatShortDate(w.startedAt));
		const __nsh_hv13 = element("text");
		prop(__nsh_hv13, "class", "text-[13px] font-semibold");
		bindProp(__nsh_hv13, "style", () => ({
			color: props.colors.foreground,
			overflow: "hidden"
		}));
		insert(__nsh_hv13, () => w.title);
		append(__nsh_hv11, __nsh_hv12);
		append(__nsh_hv11, __nsh_hv13);
		const __nsh_hv14 = element("view");
		prop(__nsh_hv14, "style", { gap: 2 });
		insert(__nsh_hv14, () => infoParts.map((part) => (() => {
			const __nsh_hv15 = element("text");
			prop(__nsh_hv15, "class", "text-[11px]");
			bindProp(__nsh_hv15, "style", () => ({
				color: props.colors.muted,
				overflow: "hidden"
			}));
			insert(__nsh_hv15, part);
			return __nsh_hv15;
		})()));
		append(__nsh_hv10, __nsh_hv11);
		append(__nsh_hv10, __nsh_hv14);
		return __nsh_hv10;
	})();
}
function TrainingsActivityView(props) {
	const colors = props.colors;
	const history = [...props.workouts].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
	const maxVolume = history.reduce((m, w) => Math.max(m, workoutVolume(w)), 0);
	return (() => {
		const __nsh_hv16 = element("view");
		prop(__nsh_hv16, "style", { gap: 12 });
		const __nsh_hv17 = element("view");
		bindProp(__nsh_hv17, "style", () => ({
			...CARD,
			borderColor: colors.border,
			backgroundColor: colors.card
		}));
		const __nsh_hv18 = element("text");
		prop(__nsh_hv18, "class", "text-[12px]");
		bindProp(__nsh_hv18, "style", () => ({ color: colors.muted }));
		const __nsh_hv19 = text("Чем темнее карточка, тем больше объём тренировки.");
		append(__nsh_hv18, __nsh_hv19);
		append(__nsh_hv17, __nsh_hv18);
		insert(__nsh_hv17, component(SectionTitle, {
			colors,
			get children() {
				return "Последние тренировки";
			}
		}), __nsh_hv18);
		const __nsh_hv20 = element("view");
		prop(__nsh_hv20, "class", "flex-row flex-wrap");
		prop(__nsh_hv20, "style", { gap: 10 });
		insert(__nsh_hv20, () => history.map((w) => component(WorkoutSquare, {
			workout: w,
			colors,
			maxVolume
		})));
		append(__nsh_hv16, __nsh_hv17);
		append(__nsh_hv16, __nsh_hv20);
		return __nsh_hv16;
	})();
}
function TrainingsChartsView(props) {
	const colors = props.colors;
	const volume = volumeSeries(props.workouts);
	const duration = durationSeries(props.workouts);
	const exercises = exerciseVolumes(props.workouts).slice(0, 10);
	const maxExerciseVolume = exercises.reduce((m, e) => Math.max(m, e.volume), 0);
	const volumeBars = volume.map((v) => ({
		label: v.date.slice(5),
		value: v.volume
	}));
	const durationBars = duration.map((d) => ({
		label: d.date.slice(5),
		value: d.minutes
	}));
	return [
		(() => {
			const __nsh_hv21 = element("view");
			bindProp(__nsh_hv21, "style", () => ({
				...CARD,
				borderColor: colors.border,
				backgroundColor: colors.card
			}));
			const __nsh_hv22 = element("text");
			prop(__nsh_hv22, "class", "text-[12px]");
			bindProp(__nsh_hv22, "style", () => ({ color: colors.muted }));
			const __nsh_hv23 = text("Суммарный вес × повторения за каждую тренировку, кг.");
			append(__nsh_hv22, __nsh_hv23);
			append(__nsh_hv21, __nsh_hv22);
			insert(__nsh_hv21, component(SectionTitle, {
				colors,
				get children() {
					return "Объём тренировок";
				}
			}), __nsh_hv22);
			insert(__nsh_hv21, component(BarChart, {
				data: volumeBars,
				colors,
				height: CHART_HEIGHT
			}));
			return __nsh_hv21;
		})(),
		(() => {
			const __nsh_hv24 = element("view");
			bindProp(__nsh_hv24, "style", () => ({
				...CARD,
				borderColor: colors.border,
				backgroundColor: colors.card
			}));
			const __nsh_hv25 = element("text");
			prop(__nsh_hv25, "class", "text-[12px]");
			bindProp(__nsh_hv25, "style", () => ({ color: colors.muted }));
			const __nsh_hv26 = text("Минуты за каждую тренировку.");
			append(__nsh_hv25, __nsh_hv26);
			append(__nsh_hv24, __nsh_hv25);
			insert(__nsh_hv24, component(SectionTitle, {
				colors,
				get children() {
					return "Длительность";
				}
			}), __nsh_hv25);
			insert(__nsh_hv24, component(BarChart, {
				data: durationBars,
				colors,
				height: CHART_HEIGHT
			}));
			return __nsh_hv24;
		})(),
		() => exercises.length > 0 && (() => {
			const __nsh_hv27 = element("view");
			bindProp(__nsh_hv27, "style", () => ({
				...CARD,
				borderColor: colors.border,
				backgroundColor: colors.card
			}));
			const __nsh_hv28 = element("text");
			prop(__nsh_hv28, "class", "text-[12px]");
			bindProp(__nsh_hv28, "style", () => ({ color: colors.muted }));
			const __nsh_hv29 = text("Топ-10 упражнений по суммарному весу × повторения, кг.");
			append(__nsh_hv28, __nsh_hv29);
			const __nsh_hv30 = element("view");
			prop(__nsh_hv30, "style", { gap: 2 });
			insert(__nsh_hv30, () => exercises.map((e) => component(HBarRow, {
				get label() {
					return e.name;
				},
				get value() {
					return e.volume;
				},
				max: maxExerciseVolume,
				colors
			})));
			append(__nsh_hv27, __nsh_hv28);
			append(__nsh_hv27, __nsh_hv30);
			insert(__nsh_hv27, component(SectionTitle, {
				colors,
				get children() {
					return "Упражнения по объёму";
				}
			}), __nsh_hv28);
			return __nsh_hv27;
		})(),
		component(TrainingsMusclesCard, {
			colors,
			get workouts() {
				return props.workouts;
			}
		})
	];
}
function TrainingsMusclesCard(props) {
	const colors = props.colors;
	const muscleGroups = muscleGroupVolumes(props.workouts);
	const maxMuscleVolume = muscleGroups.reduce((m, g) => Math.max(m, g.volume), 0);
	if (muscleGroups.length === 0) return null;
	return (() => {
		const __nsh_hv31 = element("view");
		bindProp(__nsh_hv31, "style", () => ({
			...CARD,
			borderColor: colors.border,
			backgroundColor: colors.card
		}));
		const __nsh_hv32 = element("text");
		prop(__nsh_hv32, "class", "text-[12px]");
		bindProp(__nsh_hv32, "style", () => ({ color: colors.muted }));
		const __nsh_hv33 = text("Спереди и сзади. Чем темнее область, тем больше объём.");
		append(__nsh_hv32, __nsh_hv33);
		const __nsh_hv34 = element("view");
		prop(__nsh_hv34, "class", "flex-row items-start");
		prop(__nsh_hv34, "style", {
			gap: 24,
			alignItems: "center"
		});
		const __nsh_hv35 = element("view");
		prop(__nsh_hv35, "style", {
			flex: 1,
			gap: 2
		});
		insert(__nsh_hv35, () => muscleGroups.map((g) => component(HBarRow, {
			get label() {
				return g.group;
			},
			get value() {
				return g.volume;
			},
			max: maxMuscleVolume,
			colors
		})));
		append(__nsh_hv34, __nsh_hv35);
		insert(__nsh_hv34, component(BodyMap, {
			groups: muscleGroups,
			colors,
			width: 320
		}), __nsh_hv35);
		append(__nsh_hv31, __nsh_hv32);
		append(__nsh_hv31, __nsh_hv34);
		insert(__nsh_hv31, component(SectionTitle, {
			colors,
			get children() {
				return "Группы мышц";
			}
		}), __nsh_hv32);
		return __nsh_hv31;
	})();
}
function TrainingsPageHeader(props) {
	const colors = props.colors;
	const hasData = props.workouts.length > 0;
	return [(() => {
		const __nsh_hv36 = element("view");
		prop(__nsh_hv36, "style", { gap: 4 });
		const __nsh_hv37 = element("text");
		prop(__nsh_hv37, "class", "text-[26px] font-semibold");
		bindProp(__nsh_hv37, "style", () => ({ color: colors.foreground }));
		const __nsh_hv38 = text("Тренировки");
		append(__nsh_hv37, __nsh_hv38);
		const __nsh_hv39 = element("text");
		prop(__nsh_hv39, "class", "text-[13px]");
		bindProp(__nsh_hv39, "style", () => ({ color: colors.muted }));
		insert(__nsh_hv39, () => hasData ? `${props.workouts.length} тренировок из Hevy` : "Данные появятся здесь после импорта из Hevy");
		append(__nsh_hv36, __nsh_hv37);
		append(__nsh_hv36, __nsh_hv39);
		return __nsh_hv36;
	})(), () => !hasData && !props.error() && (() => {
		const __nsh_hv40 = element("view");
		bindProp(__nsh_hv40, "style", () => ({
			...CARD,
			borderColor: colors.border,
			backgroundColor: colors.card
		}));
		const __nsh_hv41 = element("text");
		prop(__nsh_hv41, "class", "text-[13px]");
		bindProp(__nsh_hv41, "style", () => ({ color: colors.muted }));
		const __nsh_hv42 = text("Пока пусто. Импортируйте тренировки коннектором Hevy — они появятся здесь.");
		append(__nsh_hv41, __nsh_hv42);
		append(__nsh_hv40, __nsh_hv41);
		return __nsh_hv40;
	})()];
}

//#endregion
//#region navigation-rail.tsx
const __nsh_ht0 = template(["view", { class: "flex-1" }]);
const RAIL_WIDTH = 52;
function RailButton(props) {
	const ink = props.active ? props.colors.accent : props.colors.muted;
	const bg = props.active ? colorAlpha(props.colors.accent, .15) : "transparent";
	return (() => {
		const __nsh_hv0 = element("view");
		bindProp(__nsh_hv0, "onPress", () => props.onPress);
		prop(__nsh_hv0, "role", "button");
		bindProp(__nsh_hv0, "accessibilityLabel", () => props.item.label);
		bindProp(__nsh_hv0, "accessibilityState", () => ({ selected: props.active }));
		prop(__nsh_hv0, "desktop", { windowDrag: false });
		prop(__nsh_hv0, "class", "items-center justify-center");
		bindProp(__nsh_hv0, "hoverStyle", () => ({ backgroundColor: colorAlpha(props.colors.muted, .1) }));
		prop(__nsh_hv0, "style", {
			width: 44,
			height: 44,
			borderRadius: 10,
			backgroundColor: bg,
			cursor: "pointer"
		});
		insert(__nsh_hv0, component(Glyph, {
			get name() {
				return props.item.icon;
			},
			size: 20,
			color: ink
		}));
		return __nsh_hv0;
	})();
}
function NavigationRail(props) {
	return (() => {
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "items-center");
		bindProp(__nsh_hv1, "style", () => ({
			width: 52,
			paddingTop: 8,
			paddingBottom: 8,
			gap: 4,
			backgroundColor: props.colors.sidebar,
			borderRightWidth: 1,
			borderRightColor: props.colors.border
		}));
		const __nsh_hv2 = clone(__nsh_ht0);
		append(__nsh_hv1, __nsh_hv2);
		insert(__nsh_hv1, () => props.items.map((item) => component(RailButton, {
			item,
			get active() {
				return props.activeId === item.id;
			},
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			},
			onPress: () => props.onSelect(item.id)
		})), __nsh_hv2);
		insert(__nsh_hv1, () => props.footerItems.map((item) => component(RailButton, {
			item,
			get active() {
				return props.activeId === item.id;
			},
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			},
			onPress: () => props.onSelect(item.id)
		})));
		return __nsh_hv1;
	})();
}

//#endregion
//#region preview.ts
const PREVIEW_STORAGE_KEY = "mundus.atlas.preview.v1";
function persistPreview(store) {
	Storage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(store));
}
function loadPreview() {
	return Storage.getItem(PREVIEW_STORAGE_KEY).then((value) => {
		if (!value) return null;
		try {
			const parsed = JSON.parse(value);
			return isPreviewStore(parsed) ? parsed : null;
		} catch {
			return null;
		}
	});
}
function isPreviewStore(value) {
	if (typeof value !== "object" || value === null) return false;
	if (!("journalEntries" in value) || !Array.isArray(value.journalEntries)) return false;
	if (!("todos" in value) || !Array.isArray(value.todos)) return false;
	return value.journalEntries.every(isJournalEntry) && value.todos.every(isTodo);
}
function isJournalEntry(value) {
	return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && "text" in value && typeof value.text === "string" && "createdAt" in value && typeof value.createdAt === "string";
}
function isTodo(value) {
	return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && "title" in value && typeof value.title === "string" && "is_completed" in value && typeof value.is_completed === "boolean";
}

//#endregion
//#region shell-theme.ts
let applied = "";
function applyShellTheme(theme) {
	if (!theme || typeof theme !== "object") return;
	if (typeof setTheme !== "function") return;
	const json = JSON.stringify(theme);
	if (json === applied) return;
	applied = json;
	setTheme(theme);
}

//#endregion
//#region quick-search.tsx
function QuickSearch(props) {
	const query = signal("");
	const preview = signal(null);
	const results = () => {
		const needle = query().trim().toLocaleLowerCase();
		if (!needle) return [];
		const found = [];
		for (const note of props.notes) {
			const label = noteLabel(note.title);
			if (`${label} ${note.text}`.toLocaleLowerCase().includes(needle)) found.push({
				label,
				kind: "Заметка",
				select: () => props.onNote(String(note.id))
			});
			if (found.length === 20) break;
		}
		let count = 0;
		for (const entry of props.journal) {
			if (!entry.text.toLocaleLowerCase().includes(needle)) continue;
			found.push({
				label: entry.text.slice(0, 100),
				kind: "Дневник",
				select: () => preview.set(entry)
			});
			if (++count === 10) break;
		}
		return found;
	};
	return component(Modal, {
		get colors() {
			return props.colors;
		},
		get onDismiss() {
			return props.onDismiss;
		},
		get onBack() {
			return preview() ? () => preview.set(null) : void 0;
		},
		width: 560,
		get children() {
			return preview() ? (() => {
				const __nsh_hv0 = element("view");
				prop(__nsh_hv0, "class", "gap-3 px-5 pb-5");
				const __nsh_hv1 = element("scroll");
				prop(__nsh_hv1, "style", { maxHeight: 250 });
				const __nsh_hv2 = element("text");
				prop(__nsh_hv2, "class", "select-text");
				bindProp(__nsh_hv2, "style", () => ({ color: props.colors.foreground }));
				insert(__nsh_hv2, () => preview()?.text);
				append(__nsh_hv1, __nsh_hv2);
				append(__nsh_hv0, __nsh_hv1);
				insert(__nsh_hv0, component(ModalGhost, {
					get colors() {
						return props.colors;
					},
					label: "Открыть дневник",
					get onPress() {
						return props.onJournal;
					}
				}));
				return __nsh_hv0;
			})() : (() => {
				const __nsh_hv3 = element("view");
				prop(__nsh_hv3, "class", "pt-3");
				const __nsh_hv4 = element("view");
				prop(__nsh_hv4, "class", "flex-row items-center rounded-md px-3");
				bindProp(__nsh_hv4, "style", () => ({
					height: 36,
					gap: 8,
					backgroundColor: props.colors.background
				}));
				const __nsh_hv5 = element("input");
				prop(__nsh_hv5, "autoFocus", true);
				bindProp(__nsh_hv5, "value", () => query());
				prop(__nsh_hv5, "accessibilityLabel", "Поисковый запрос");
				prop(__nsh_hv5, "placeholder", "Заметки и дневник");
				prop(__nsh_hv5, "onChange", (event) => query.set(event.value));
				prop(__nsh_hv5, "onSubmit", () => results()[0]?.select());
				bindProp(__nsh_hv5, "style", () => ({
					flex: 1,
					height: 24,
					backgroundColor: "transparent",
					borderWidth: 0,
					color: props.colors.foreground,
					placeholderColor: props.colors.muted
				}));
				append(__nsh_hv4, __nsh_hv5);
				insert(__nsh_hv4, component(Glyph, {
					name: "search",
					size: 16,
					get color() {
						return props.colors.muted;
					}
				}), __nsh_hv5);
				insert(__nsh_hv4, () => !!query() && (() => {
					const __nsh_hv6 = element("view");
					prop(__nsh_hv6, "role", "button");
					prop(__nsh_hv6, "accessibilityLabel", "Очистить запрос");
					prop(__nsh_hv6, "class", "h-6 w-6 items-center justify-center rounded-md");
					bindProp(__nsh_hv6, "hoverStyle", () => ({ backgroundColor: props.colors.card }));
					prop(__nsh_hv6, "onPress", () => query.set(""));
					insert(__nsh_hv6, component(Glyph, {
						name: "close",
						size: 14,
						get color() {
							return props.colors.muted;
						}
					}));
					return __nsh_hv6;
				})());
				append(__nsh_hv3, __nsh_hv4);
				insert(__nsh_hv3, () => !!query().trim() && (() => {
					const __nsh_hv7 = element("scroll");
					prop(__nsh_hv7, "style", { maxHeight: 320 });
					prop(__nsh_hv7, "class", "mt-1");
					insert(__nsh_hv7, [() => results().length === 0 && (() => {
						const __nsh_hv8 = element("text");
						prop(__nsh_hv8, "class", "px-3 py-2");
						bindProp(__nsh_hv8, "style", () => ({ color: props.colors.muted }));
						const __nsh_hv9 = text("Ничего не найдено");
						append(__nsh_hv8, __nsh_hv9);
						return __nsh_hv8;
					})(), () => results().map((result) => (() => {
						const __nsh_hv10 = element("view");
						prop(__nsh_hv10, "class", "flex-row items-center rounded-md px-3 py-2");
						prop(__nsh_hv10, "style", { gap: 8 });
						prop(__nsh_hv10, "role", "button");
						bindProp(__nsh_hv10, "onPress", () => result.select);
						bindProp(__nsh_hv10, "hoverStyle", () => ({ backgroundColor: props.colors.background }));
						const __nsh_hv11 = element("text");
						prop(__nsh_hv11, "class", "flex-1");
						bindProp(__nsh_hv11, "style", () => ({ color: props.colors.foreground }));
						insert(__nsh_hv11, () => result.label);
						const __nsh_hv12 = element("text");
						prop(__nsh_hv12, "class", "text-[13px]");
						bindProp(__nsh_hv12, "style", () => ({ color: props.colors.muted }));
						insert(__nsh_hv12, () => result.kind);
						append(__nsh_hv10, __nsh_hv11);
						append(__nsh_hv10, __nsh_hv12);
						insert(__nsh_hv10, component(Glyph, {
							get name() {
								return result.kind === "Заметка" ? "note" : "journal";
							},
							size: 14,
							get color() {
								return props.colors.muted;
							}
						}), __nsh_hv11);
						return __nsh_hv10;
					})())]);
					return __nsh_hv7;
				})());
				return __nsh_hv3;
			})();
		}
	});
}

//#endregion
//#region App.tsx
const railOffset = () => currentLayout() === "rail" ? 52 : 0;
const initialValue = Reflect.get(globalThis, "__MUNDUS_ATLAS_INITIAL__") ?? host.params.atlas;
const hosted = isSnapshot(initialValue);
const initial = hosted ? initialValue : fallback;
const snapshot = signal(initial);
const appearanceKey = "mundus.atlas.appearance.v1";
const appearanceDefaults = fallback.appearance;
const inheritedAppearance = initial.appearance?.settings ?? appearanceDefaults.settings;
const localAppearance = signal({
	...appearanceDefaults,
	settings: {
		...appearanceDefaults.settings,
		mode: inheritedAppearance.mode,
		accent_source: inheritedAppearance.accent_source === "custom" ? "custom" : "theme",
		accent_color: inheritedAppearance.accent_color,
		font_size: inheritedAppearance.font_size
	}
});
let localAppearanceEdited = false;
let importAppearancePending = false;
let importAppearanceTimer;
function finishAppearanceImport(legacy) {
	if (!importAppearancePending) return;
	importAppearancePending = false;
	if (importAppearanceTimer !== void 0) clearTimeout(importAppearanceTimer);
	if (localAppearanceEdited) return;
	const current = localAppearance();
	const old = legacy?.settings;
	if (old) localAppearance.set({
		...current,
		settings: {
			...current.settings,
			mode: old.mode,
			accent_source: old.accent_source === "custom" ? "custom" : "theme",
			accent_color: old.accent_color,
			font_size: old.font_size
		}
	});
	Storage.setItem(appearanceKey, JSON.stringify(localAppearance().settings));
}
function requestAppearanceImport() {
	if (!importAppearancePending || !commandRef || importAppearanceTimer !== void 0) return;
	importAppearanceTimer = setTimeout(() => finishAppearanceImport(), 2e3);
	askEngine("appearance.import");
}
Storage.getItem(appearanceKey).then((value) => {
	if (localAppearanceEdited) return;
	if (value) try {
		const settings = JSON.parse(value);
		if ([
			"light",
			"dark",
			"system"
		].includes(settings.mode)) {
			localAppearance.set({
				...appearanceDefaults,
				settings: {
					...localAppearance().settings,
					...settings
				}
			});
			return;
		}
	} catch {}
	importAppearancePending = true;
	if (hosted) requestAppearanceImport();
	else finishAppearanceImport();
});
function localColors(appearance) {
	const settings = appearance.settings;
	return resolveAppearanceColors({
		...appearance,
		settings: {
			...settings,
			mode: settings.mode === "system" ? colorScheme() : settings.mode
		}
	}, previewThemes, fallback.colors);
}
effect(() => {
	const mode = localAppearance().settings.mode;
	setColorScheme(mode === "light" || mode === "dark" ? mode : "system");
});
effect(() => {
	const appearance = localAppearance();
	interfaceSize.set(appearance.settings.font_size);
	const colors = localColors(appearance);
	untracked(() => snapshot.set({
		...snapshot(),
		appearance,
		appearanceEditable: true,
		colors
	}));
});
const benchmarkNotes = signal(null);
let guestKick;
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
const route = signal(initial.route);
function spaceForRoute(r) {
	const section = r === "journal" ? "notes" : r;
	return section === "notes" || section === "tasks" || section === "trainings" || section === "games" ? section : null;
}
const railSection = signal(spaceForRoute(initial.route) ?? "notes");
const railItems = [
	{
		id: "notes",
		icon: "note",
		label: "Заметки"
	},
	{
		id: "tasks",
		icon: "check",
		label: "Задачи"
	},
	{
		id: "trainings",
		icon: "dumbbell",
		label: "Тренировки"
	},
	{
		id: "games",
		icon: "gamepad",
		label: "Игры"
	}
];
const railFooterItems = [{
	id: "settings",
	icon: "settings",
	label: "Настройки"
}, {
	id: "developers",
	icon: "code",
	label: "Для разработчиков"
}];
function chunkSpaceRows(items) {
	const n = items.length;
	if (n === 0) return [];
	const rowCount = Math.ceil(n / (n <= 4 ? 2 : 3));
	const base = Math.floor(n / rowCount);
	const extra = n % rowCount;
	const rows = [];
	let at = 0;
	for (let r = 0; r < rowCount; r++) {
		const size = base + (r < extra ? 1 : 0);
		rows.push(items.slice(at, at + size));
		at += size;
	}
	return rows;
}
const recentNotes = () => [...notes()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 10);
effect(() => {
	const section = spaceForRoute(route());
	if (section !== null && railSection() !== section) railSection.set(section);
});
const offersRoute = (target) => {
	const page = navigation_default.find((item) => item.id === target);
	return page !== void 0 && (snapshot().devPages !== false || !page.devOnly);
};
if (!offersRoute(route())) route.set("journal");
let startNoteOpened = false;
let routeReady = false;
const addTaskOpen = signal(false);
const searchOpen = signal(false);
effect(() => {
	if (searchOpen()) return keymap.bind("escape", () => searchOpen.set(false), { overFocused: true });
});
const newTaskTitle = signal("");
const sidebarVisible = signal(true);
const voiceRecording = signal(false);
const voiceLevel = signal(0);
const voiceElapsed = signal(0);
const voicePlaying = signal(null);
const voiceError = signal(null);
let voiceStartedAt = 0;
const pickedExes = signal([]);
const pickSource = signal("manual");
const journalError = signal(null);
const notesError = signal(null);
const trainingsData = signal([]);
const trainingsError = signal(null);
const reportResult = signal(null);
function retryEngine() {
	journalError.set(null);
	notesError.set(null);
	trainingsError.set(null);
	askEngine("reload");
	askEngine("trainings.load");
}
function visibleNavigation(footer) {
	const dev = snapshot().devPages !== false;
	return navigation_default.filter((item) => item.footer === footer && (dev || !item.devOnly));
}
loadRecent();
if (!hosted) loadPreview().then((saved) => {
	if (!saved) return;
	snapshot.set({
		...snapshot(),
		journalEntries: saved.journalEntries,
		todos: saved.todos
	});
});
function persistPreviewSnapshot() {
	if (hosted) return;
	persistPreview({
		journalEntries: snapshot().journalEntries,
		todos: snapshot().todos
	});
}
const Bridge = nativeComponent("atlas.bridge", {
	props: ["route"],
	events: [
		"state",
		"navigate",
		"journal",
		"journalCreated",
		"notes",
		"notesCreated",
		"noteSaved",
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
		"trainings"
	]
});
function iconForNavigation(id) {
	switch (id) {
		case "journal": return "journal";
		case "notes": return "note";
		case "tasks": return "check";
		case "games": return "gamepad";
		case "trainings": return "dumbbell";
		case "developers": return "code";
		default: return "settings";
	}
}
function TaskRows() {
	return each(() => snapshot().todos, (todo) => (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "flex-row items-center border-b px-3");
		bindProp(__nsh_hv0, "style", () => ({
			height: 40 * (snapshot().appearance?.settings.font_size ?? 15) / 15,
			borderColor: snapshot().colors.border
		}));
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "onPress", () => completeTodo(todo().id));
		prop(__nsh_hv1, "role", "checkbox");
		bindProp(__nsh_hv1, "accessibilityLabel", () => todo().title);
		bindProp(__nsh_hv1, "accessibilityState", () => ({ checked: todo().is_completed }));
		prop(__nsh_hv1, "class", "mr-3 h-[14px] w-[14px] items-center justify-center rounded-full border");
		bindProp(__nsh_hv1, "style", () => ({
			borderColor: todo().is_completed ? snapshot().colors.accent : snapshot().colors.muted,
			backgroundColor: todo().is_completed ? snapshot().colors.accent : "transparent"
		}));
		insert(__nsh_hv1, () => todo().is_completed && component(Glyph, {
			name: "check",
			size: 10,
			get color() {
				return snapshot().colors.background;
			}
		}));
		const __nsh_hv2 = element("text");
		bindProp(__nsh_hv2, "class", () => todo().is_completed ? "line-through" : "");
		bindProp(__nsh_hv2, "style", () => ({
			fontSize: snapshot().appearance?.settings.font_size ?? 15,
			color: todo().is_completed ? snapshot().colors.muted : snapshot().colors.foreground
		}));
		insert(__nsh_hv2, () => todo().title);
		append(__nsh_hv0, __nsh_hv1);
		append(__nsh_hv0, __nsh_hv2);
		return __nsh_hv0;
	})());
}
let commandRef;
effect(() => {
	const settings = localAppearance().settings;
	askEngine("appearance.set", settings);
});
function setAppearance(patch) {
	localAppearanceEdited = true;
	const appearance = localAppearance();
	const settings = {
		...appearance.settings,
		...patch
	};
	localAppearance.set({
		...appearance,
		settings
	});
	Storage.setItem(appearanceKey, JSON.stringify(settings));
}
function taskEngineError() {
	return snapshot().storage?.state === "error" ? snapshot().storage?.message ?? null : null;
}
function TaskPage() {
	return (() => {
		const __nsh_hv3 = element("view");
		prop(__nsh_hv3, "class", "min-h-0 flex-1 flex-col");
		const __nsh_hv4 = element("scroll");
		prop(__nsh_hv4, "class", "min-h-0 flex-1 px-7 pb-5");
		bindProp(__nsh_hv4, "style", () => ({ paddingTop: snapshot().chrome === "tsx" ? 0 : 48 }));
		const __nsh_hv5 = element("view");
		prop(__nsh_hv5, "class", "mx-auto w-full max-w-[640px]");
		insert(__nsh_hv5, () => snapshot().todos.length === 0 ? taskEngineError() ? null : (() => {
			const __nsh_hv6 = element("view");
			prop(__nsh_hv6, "class", "items-center py-12");
			const __nsh_hv7 = element("text");
			prop(__nsh_hv7, "class", "text-[15px]");
			bindProp(__nsh_hv7, "style", () => ({ color: snapshot().colors.muted }));
			const __nsh_hv8 = text("Задач пока нет");
			append(__nsh_hv7, __nsh_hv8);
			append(__nsh_hv6, __nsh_hv7);
			return __nsh_hv6;
		})() : component(TaskRows, {}));
		append(__nsh_hv4, __nsh_hv5);
		append(__nsh_hv3, __nsh_hv4);
		insert(__nsh_hv3, component(EngineBanner, {
			message: taskEngineError,
			onRetry: retryEngine,
			get colors() {
				return snapshot().colors;
			},
			retryLabel: "Повторить загрузку задач"
		}), __nsh_hv4);
		return __nsh_hv3;
	})();
}
function toggleSidebar() {
	const open = !sidebarVisible();
	if (!open) animateSearchLeave();
	sidebarVisible.set(open);
	animateSidebar(open);
	askEngine("toggle-sidebar");
}
function collapseSidebar() {
	if (sidebarVisible()) toggleSidebar();
}
function dialogOpen() {
	return searchOpen() || addTaskOpen() || gameLibrary.addOpen() || pickedExes().length > 1 || reportComposing();
}
function askEngine(name, args) {
	try {
		commandRef?.(name, args);
	} catch {}
}
const crashReports = signal(null);
function crashReportsOn() {
	return crashReports() ?? snapshot().report?.crashReports !== false;
}
const reportPorts = atlasReportPorts(askEngine, reportResult, crashReportsOn, (on) => {
	crashReports.set(on);
	askEngine("report.auto", { enabled: on });
});
function createJournal(text, id) {
	if (hosted) {
		askEngine("journal.create", {
			text,
			requestId: id
		});
		return;
	}
	markJournalArriving(id);
	snapshot.set({
		...snapshot(),
		journalEntries: [...snapshot().journalEntries, {
			id,
			text,
			createdAt: (/* @__PURE__ */ new Date()).toISOString()
		}]
	});
	confirmJournalCreate(id, id);
	persistPreviewSnapshot();
}
function createVoiceJournal(voice, id) {
	markJournalArriving(id);
	askEngine("journal.createVoice", {
		text: "",
		voice
	});
	snapshot.set({
		...snapshot(),
		journalEntries: [...snapshot().journalEntries, {
			id,
			text: "",
			createdAt: (/* @__PURE__ */ new Date()).toISOString(),
			voice
		}]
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
	const timer = setInterval(() => {
		if (!voiceRecording()) return;
		voiceElapsed.set(Date.now() - voiceStartedAt);
	}, 50);
	stopVoiceTicker = () => clearInterval(timer);
}
let stopVoiceTicker = null;
function stopRecording() {
	if (!voiceRecording()) return;
	askEngine("voice.stop");
}
function playVoice(entry) {
	if (!entry.voice) return;
	if (voicePlaying() === entry.id) {
		askEngine("voice.pause");
		voicePlaying.set(null);
		return;
	}
	voicePlaying.set(entry.id);
	askEngine("voice.play", { data: entry.voice.data });
}
function updateJournal(id, text) {
	askEngine("journal.update", {
		id,
		text
	});
	snapshot.set({
		...snapshot(),
		journalEntries: snapshot().journalEntries.map((entry) => entry.id === id ? {
			...entry,
			text
		} : entry)
	});
	persistPreviewSnapshot();
}
function deleteJournal(id) {
	askEngine("journal.delete", { id });
	snapshot.set({
		...snapshot(),
		journalEntries: snapshot().journalEntries.filter((entry) => entry.id !== id)
	});
	persistPreviewSnapshot();
}
function createTodo(title) {
	const value = title.trim();
	if (!value) return;
	askEngine("create", { title: value });
	snapshot.set({
		...snapshot(),
		todos: [...snapshot().todos, {
			id: `local-${Date.now()}`,
			title: value,
			is_completed: false
		}]
	});
	persistPreviewSnapshot();
}
function completeTodo(id) {
	askEngine("complete", { id });
	snapshot.set({
		...snapshot(),
		todos: snapshot().todos.map((todo) => todo.id === id ? {
			...todo,
			is_completed: true
		} : todo)
	});
	persistPreviewSnapshot();
}
effect(() => {
	if (recording()) return;
	const active = shortcuts();
	const unbind = [
		keymap.bind(active.sidebar, () => toggleSidebar(), { repeat: true }),
		keymap.bind(active.create, () => {
			newTaskTitle.set("");
			addTaskOpen.set(true);
		}, { when: "notEditing" }),
		keymap.bind(active.reload, () => commandRef?.("reload"), { when: "notEditing" }),
		keymap.bind(active.search, () => searchOpen.set(true), { overFocused: true }),
		keymap.bind(active.note, () => {
			route.set("notes");
			createOpenNote();
		}, { repeat: false })
	];
	return () => unbind.forEach((remove) => remove());
});
function SettingsPage(props) {
	return component(SettingsHub, {
		colors: () => snapshot().colors,
		get onBack() {
			return props.onBack;
		},
		atlasStatus: () => {
			const phase = updatePhase();
			if (phase.kind === "available" || phase.kind === "ready") return `Доступна ${phase.update.version}`;
			return snapshot().version ? `v${snapshot().version}` : "Версия и обновления";
		},
		appearance: () => component(AtlasAppearanceSettings, {
			appearance: () => snapshot().appearance,
			editable: () => snapshot().appearanceEditable,
			colors: () => snapshot().colors,
			themes: () => snapshot().themes,
			onPatch: setAppearance
		}),
		shortcuts: () => component(ShortcutSettings, { colors: () => snapshot().colors }),
		updates: () => component(UpdatesSection, {
			get colors() {
				return snapshot().colors;
			},
			get ports() {
				return nshUpdatePorts(askEngine, {
					commit: () => snapshot().commit ?? null,
					commitTime: () => snapshot().commitTime ?? null
				});
			}
		}),
		feedback: () => component(ReportIssueSection, {
			get colors() {
				return snapshot().colors;
			},
			ports: reportPorts
		})
	});
}
function App() {
	effect(() => applyShellTheme(snapshot().nshTheme));
	effect(() => windows()[0]?.set({ titleBar: {
		style: "hidden",
		height: 48
	} }));
	const openNewTask = () => {
		newTaskTitle.set("");
		addTaskOpen.set(true);
	};
	const pageLeft = signal(0);
	const pageWidth = signal(0);
	const shell = snapshot().chrome === "tsx";
	const updatePorts = nshUpdatePorts(askEngine);
	const dark = () => (localAppearance().settings.mode === "system" ? colorScheme() : localAppearance().settings.mode) === "dark";
	const pageLabel = (target) => navigation_default.find((item) => item.id === target)?.label ?? target;
	const tabs = signal([]);
	const activeTabKey = signal(`page:${route()}`);
	const destination = () => ({
		route: route(),
		noteId: route() === "notes" ? openNoteId() : null
	});
	const sameDestination = (left, right) => left.route === right.route && left.noteId === right.noteId;
	const history = signal({
		entries: [destination()],
		index: 0
	});
	effect(() => {
		const next = destination();
		untracked(() => {
			if (benchmarkRunning()) return;
			const { entries, index } = history();
			if (sameDestination(entries[index], next)) return;
			const kept = [...entries.slice(0, index + 1), next].slice(-40);
			history.set({
				entries: kept,
				index: kept.length - 1
			});
		});
	});
	const historyTarget = (step) => {
		const { entries, index } = history();
		for (let at = index + step; at >= 0 && at < entries.length; at += step) {
			const target = entries[at];
			if (sameDestination(entries[index], target) || target.noteId && !notes().some((note) => String(note.id) === target.noteId)) continue;
			return at;
		}
		return -1;
	};
	const walkHistory = (step) => batch(() => {
		const index = historyTarget(step);
		if (index < 0) return;
		const { entries } = history();
		const target = entries[index];
		history.set({
			entries,
			index
		});
		if (target.noteId) {
			route.set("notes");
			openNoteById(target.noteId);
		} else changeRoute(target.route);
	});
	const noteTabLabel = (tab) => {
		if (tab.noteId === openNoteId()) return noteLabel(openNoteTitle());
		const note = notes().find((item) => String(item.id) === tab.noteId);
		return noteLabel(note?.title);
	};
	const tabViews = () => tabs().map((tab) => ({
		...tab,
		active: tab.key === activeTabKey(),
		label: tab.noteId ? noteTabLabel(tab) : pageLabel(tab.route)
	}));
	const activateTab = (key) => batch(() => {
		const list = tabs();
		const to = list.findIndex((item) => item.key === key);
		if (to < 0) return;
		const tab = list[to];
		activeTabKey.set(key);
		if (tab.route !== route()) route.set(tab.route);
		if (openNoteId() === (tab.noteId ?? null)) return;
		if (tab.noteId) openNoteById(tab.noteId);
		else closeOpenNote();
	});
	const closeTab = (key) => {
		const list = tabs();
		const at = list.findIndex((tab) => tab.key === key);
		if (at < 0) return;
		const rest = list.filter((tab) => tab.key !== key);
		animateTabs();
		if (activeTabKey() === key) {
			if (rest.length > 0) activateTab(rest[Math.min(at, rest.length - 1)].key);
			else if (list[at].noteId) closeOpenNote();
		}
		tabs.set(rest);
	};
	const windowMenuItems = () => [
		{
			type: "header",
			label: "Atlas"
		},
		{
			type: "item",
			label: "Новая заметка",
			action: "new-note"
		},
		{ type: "separator" },
		{
			type: "item",
			label: "Назад",
			action: "back",
			shortcut: "Alt+←",
			disabled: historyTarget(-1) < 0
		},
		{
			type: "item",
			label: "Вперёд",
			action: "forward",
			shortcut: "Alt+→",
			disabled: historyTarget(1) < 0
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
					shortcut: "Ctrl+Z"
				},
				{
					type: "item",
					label: "Повторить",
					action: "role:redo",
					shortcut: "Ctrl+Y"
				},
				{ type: "separator" },
				{
					type: "item",
					label: "Вырезать",
					action: "role:cut",
					shortcut: "Ctrl+X"
				},
				{
					type: "item",
					label: "Скопировать",
					action: "role:copy",
					shortcut: "Ctrl+C"
				},
				{
					type: "item",
					label: "Вставить",
					action: "role:paste",
					shortcut: "Ctrl+V"
				},
				{
					type: "item",
					label: "Выбрать всё",
					action: "role:selectAll",
					shortcut: "Ctrl+A"
				}
			]
		},
		{ type: "separator" },
		{
			type: "item",
			label: "Обновить",
			action: "reload",
			shortcut: "Ctrl+R"
		},
		{
			type: "item",
			label: "Во весь экран",
			action: "role:toggleFullScreen",
			shortcut: "F11"
		},
		{
			type: "item",
			label: "Боковая панель",
			action: "toggle-sidebar",
			checked: sidebarVisible()
		},
		{ type: "separator" },
		{
			type: "item",
			label: "Свернуть",
			action: "window.minimize"
		},
		{
			type: "item",
			label: "Развернуть",
			action: "window.zoom"
		},
		{
			type: "item",
			label: "Закрыть",
			action: "window.close"
		},
		{ type: "separator" },
		{
			type: "item",
			label: "Завершить Atlas",
			action: "app.quit"
		}
	];
	const runWindowMenuAction = (action) => {
		if (action === "new-note") return createOpenNote();
		if (action === "back") return walkHistory(-1);
		if (action === "forward") return walkHistory(1);
		if (action === "toggle-sidebar") return toggleSidebar();
		if (action.startsWith("role:")) return Menu.perform(action.slice(5));
		askEngine(action);
	};
	const tabMenu = (key, at) => {
		const tab = tabs().find((item) => item.key === key);
		if (!tab) return;
		const note = tab.noteId;
		Menu.popup([
			...note ? [{
				label: "Переименовать",
				onSelect: () => {
					activateTab(key);
					requestNoteTitleFocus();
				}
			}] : [],
			{
				label: "Закрыть",
				onSelect: () => closeTab(key)
			},
			...tabs().length > 1 ? [{
				label: "Закрыть остальные",
				onSelect: () => closeOtherTabs(key)
			}] : [],
			...note ? [{
				label: "Удалить заметку",
				onSelect: () => {
					activateTab(key);
					removeOpenNote();
					closeTab(key);
				}
			}] : []
		], at);
	};
	const closeOtherTabs = (keep) => {
		if (tabs().filter((tab) => tab.key !== keep).length === 0) return;
		animateTabs();
		tabs.set(tabs().filter((tab) => tab.key === keep));
		activateTab(keep);
	};
	const cycleTab = (step) => {
		const list = tabs();
		if (list.length < 2) return;
		const next = list[((list.findIndex((tab) => tab.key === activeTabKey()) + step) % list.length + list.length) % list.length];
		if (next) activateTab(next.key);
	};
	effect(() => {
		if (recording()) return;
		const active = shortcuts();
		const cycle = keymap.bind({
			[active.next]: () => cycleTab(1),
			[active.previous]: () => cycleTab(-1)
		}, { overFocused: true });
		const close = keymap.bind(active.close, () => {
			const key = activeTabKey();
			if (tabs().some((tab) => tab.key === key)) closeTab(key);
			else askEngine("window.close");
		}, {
			repeat: false,
			overFocused: true
		});
		return () => {
			cycle();
			close();
		};
	});
	effect(() => {
		const id = openNoteId();
		untracked(() => {
			if (!id) {
				if (activeTabKey().startsWith("note:")) activeTabKey.set(`page:${route()}`);
				return;
			}
			const key = `note:${id}`;
			if (activeTabKey() === key) return;
			const list = tabs();
			if (!list.some((tab) => tab.key === key)) {
				animateTabs();
				const at = list.findIndex((tab) => tab.key === activeTabKey());
				const tab = {
					key,
					route: "notes",
					noteId: id,
					label: noteLabel(openNoteTitle()),
					active: true
				};
				tabs.set([
					...list.slice(0, at + 1),
					tab,
					...list.slice(at + 1)
				]);
			}
			activeTabKey.set(key);
		});
	});
	const openSettingsWindow = () => {
		try {
			const win = Window.open(() => (() => {
				const __nsh_hv9 = element("view");
				prop(__nsh_hv9, "class", "min-h-0 flex-1");
				bindProp(__nsh_hv9, "style", () => ({ backgroundColor: snapshot().colors.background }));
				insert(__nsh_hv9, component(SettingsPage, {}));
				return __nsh_hv9;
			})(), {
				id: "settings",
				title: "Настройки",
				defaultSize: {
					width: 880,
					height: 640
				},
				minSize: {
					width: 640,
					height: 480
				},
				titleBar: {
					style: "hidden",
					height: 48
				},
				closeOnEscape: true,
				restoreBounds: true
			});
			setTimeout(() => {
				win.set({ titleBar: {
					style: "hidden",
					height: 48,
					controlsOffset: {
						x: 18,
						y: 18
					}
				} });
			}, 50);
			return true;
		} catch {
			return false;
		}
	};
	const changeRoute = (target) => {
		if (!isRoute(target)) return;
		if (target === "settings" && openSettingsWindow()) return;
		batch(() => {
			if (hasOpenNote()) closeOpenNote();
			route.set(target);
			activeTabKey.set(`page:${target}`);
		});
	};
	const stripPages = () => [{
		id: "search",
		label: "Поиск"
	}, ...[
		...visibleNavigation(false).filter((item) => item.id === "journal"),
		...visibleNavigation(false).filter((item) => item.id === "tasks"),
		...visibleNavigation(false).filter((item) => item.id === "notes"),
		...visibleNavigation(false).filter((item) => item.id === "games"),
		...visibleNavigation(false).filter((item) => item.id === "trainings")
	]];
	const stripIcon = (id) => id === "search" ? "search" : iconForNavigation(id);
	const openStripPage = (id) => {
		if (id === "search") searchOpen.set(true);
		else selectSidebarPage(id);
	};
	const stripFoot = () => [
		...visibleNavigation(true).filter((item) => !item.devOnly).map((item) => ({
			id: item.id,
			label: item.label,
			icon: iconForNavigation(item.id),
			selected: route() === item.id
		})),
		{
			id: "report",
			label: "Сообщить об ошибке",
			icon: "bug",
			selected: false
		},
		...visibleNavigation(true).filter((item) => item.devOnly).map((item) => ({
			id: item.id,
			label: item.label,
			icon: iconForNavigation(item.id),
			selected: route() === item.id
		}))
	];
	const openStripFoot = (id) => {
		if (id === "report") openReport();
		else selectSidebarPage(id);
	};
	const selectSidebarPage = (target) => {
		changeRoute(target);
	};
	const selectRailSection = (id) => {
		if (id === "trainings") trainingsView.set("activity");
		if (id === "developers" && !offersRoute("developers")) return;
		if (id === "tasks" && !offersRoute("tasks")) return;
		if (id === "games" && !offersRoute("games")) return;
		if (id === "trainings" && !offersRoute("trainings")) return;
		selectSidebarPage(id);
	};
	const selectTrainingsView = (view) => {
		trainingsView.set(view);
	};
	const openRecentEntry = (entry) => {
		if (entry.kind === "game") {
			if (!offersRoute("games")) return;
			const game = gameLibrary.cards().find((item) => !item.hidden && item.id === entry.id);
			if (game) {
				changeRoute("games");
				openGameDetails(game);
			}
			return;
		}
		if (entry.kind !== "note") return;
		batch(() => {
			openNoteById(entry.id);
			if (openNoteId() === entry.id) route.set("notes");
		});
	};
	const runLocalBenchmark = (onProgress) => runBenchmark({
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
			const doc = {
				type: "doc",
				content: [{
					type: "paragraph",
					content: [{
						type: "text",
						text
					}]
				}]
			};
			const date = (/* @__PURE__ */ new Date()).toISOString();
			benchmarkNotes.set(size ? Array.from({ length: size }, (_, index) => ({
				id: `benchmark:${index}`,
				title: `Тестовая заметка ${index + 1}`,
				text,
				doc,
				createdAt: date,
				updatedAt: date
			})) : null);
		},
		onProgress
	});
	if (!guestArmed && initial.benchRole === "guest") guestKick = () => void runLocalBenchmark((progress) => askEngine("benchmark.progress", progress));
	const dismissBench = () => {
		askEngine("benchmark.cancel");
		closeBenchPanel();
		sidebarVisible.set(true);
		animateSidebar(true);
	};
	return (() => {
		const __nsh_hv10 = element("view");
		prop(__nsh_hv10, "class", "relative h-full w-full");
		prop(__nsh_hv10, "onMouseUp", (event) => {
			if (event.button === "back") walkHistory(-1);
			if (event.button === "forward") walkHistory(1);
		});
		bindProp(__nsh_hv10, "style", () => ({ backgroundColor: shell ? shellFill(snapshot().colors) : snapshot().colors.background }));
		const __nsh_hv11 = element("view");
		prop(__nsh_hv11, "class", "relative h-full w-full flex-row");
		const __nsh_hv12 = element("view");
		prop(__nsh_hv12, "class", "absolute inset-0");
		prop(__nsh_hv12, "style", {
			zIndex: 0,
			pointerEvents: "box-none"
		});
		insert(__nsh_hv12, [
			() => shell && !benchPanel() && currentLayout() === "rail" && (() => {
				const __nsh_hv13 = element("view");
				prop(__nsh_hv13, "class", "absolute top-0 bottom-0");
				prop(__nsh_hv13, "style", {
					left: 0,
					width: 52,
					paddingTop: 48,
					pointerEvents: "auto"
				});
				insert(__nsh_hv13, component(NavigationRail, {
					get items() {
						return railItems.filter((item) => offersRoute(item.id));
					},
					get footerItems() {
						return railFooterItems.filter((item) => offersRoute(item.id));
					},
					get activeId() {
						return spaceForRoute(route()) ?? route();
					},
					get colors() {
						return snapshot().colors;
					},
					get dark() {
						return dark();
					},
					onSelect: selectRailSection
				}));
				return __nsh_hv13;
			})(),
			() => shell && !benchPanel() && sidebarInset() > 0 && (() => {
				const __nsh_hv14 = element("view");
				prop(__nsh_hv14, "class", "absolute top-0 bottom-0 overflow-hidden");
				bindProp(__nsh_hv14, "accessibilityElementsHidden", () => !sidebarVisible());
				bindProp(__nsh_hv14, "style", () => ({
					left: railOffset(),
					width: sidebarRestingWidth(),
					pointerEvents: sidebarVisible() ? "auto" : "none"
				}));
				const __nsh_hv15 = element("view");
				prop(__nsh_hv15, "class", "relative box-border h-full");
				prop(__nsh_hv15, "onPressDown", () => askEngine("window.drag"));
				bindProp(__nsh_hv15, "style", () => ({
					width: sidebarRestingWidth(),
					paddingTop: 48 + 8,
					paddingBottom: 8,
					paddingLeft: 8,
					paddingRight: 8,
					backgroundColor: shellFill(snapshot().colors)
				}));
				const __nsh_hv26 = element("view");
				prop(__nsh_hv26, "class", "mt-auto flex-row items-center");
				prop(__nsh_hv26, "style", {
					gap: 4,
					paddingLeft: 10,
					paddingBottom: 2,
					pointerEvents: "box-none"
				});
				insert(__nsh_hv26, [
					() => visibleNavigation(true).filter((item) => !item.devOnly).map((item) => component(SidebarFootButton, {
						get label() {
							return item.label;
						},
						get icon() {
							return iconForNavigation(item.id);
						},
						get selected() {
							return route() === item.id;
						},
						get dark() {
							return dark();
						},
						get colors() {
							return snapshot().colors;
						},
						onPress: () => selectSidebarPage(item.id)
					})),
					component(SidebarFootButton, {
						label: "Сообщить об ошибке",
						icon: "bug",
						get dark() {
							return dark();
						},
						get colors() {
							return snapshot().colors;
						},
						onPress: openReport
					}),
					() => visibleNavigation(true).filter((item) => item.devOnly).map((item) => component(SidebarFootButton, {
						get label() {
							return item.label;
						},
						get icon() {
							return iconForNavigation(item.id);
						},
						get selected() {
							return route() === item.id;
						},
						get dark() {
							return dark();
						},
						get colors() {
							return snapshot().colors;
						},
						onPress: () => selectSidebarPage(item.id)
					}))
				]);
				append(__nsh_hv15, __nsh_hv26);
				insert(__nsh_hv15, [() => currentLayout() === "spaces" && (() => {
					const __nsh_hv16 = element("view");
					prop(__nsh_hv16, "class", "flex-col");
					bindProp(__nsh_hv16, "style", () => ({
						gap: 8,
						paddingBottom: 12,
						marginBottom: 4,
						borderBottomWidth: 1,
						borderBottomColor: colorAlpha(snapshot().colors.border, .4)
					}));
					insert(__nsh_hv16, () => chunkSpaceRows(railItems.filter((item) => offersRoute(item.id))).map((row) => (() => {
						const __nsh_hv17 = element("view");
						bindProp(__nsh_hv17, "key", () => row[0].id);
						prop(__nsh_hv17, "class", "flex-row");
						prop(__nsh_hv17, "style", { gap: 8 });
						insert(__nsh_hv17, () => row.map((item) => {
							const active = railSection() === item.id;
							const face = tabTileGradient(item.id, snapshot().colors, dark());
							const ink = dark() ? "#ffffff" : colorAlpha("#ffffff", .95);
							return (() => {
								const __nsh_hv18 = element("view");
								bindProp(__nsh_hv18, "key", () => item.id);
								prop(__nsh_hv18, "onPress", () => selectRailSection(item.id));
								prop(__nsh_hv18, "role", "button");
								bindProp(__nsh_hv18, "accessibilityLabel", () => item.label);
								prop(__nsh_hv18, "accessibilityState", { selected: active });
								prop(__nsh_hv18, "desktop", { windowDrag: false });
								prop(__nsh_hv18, "class", "items-center justify-center");
								prop(__nsh_hv18, "hoverStyle", { opacity: .85 });
								bindProp(__nsh_hv18, "style", () => ({
									flex: 1,
									height: 36,
									borderRadius: 8,
									backgroundImage: `linear-gradient(180deg, ${face.top} 0%, ${face.bottom} 100%)`,
									borderWidth: 2,
									borderColor: active ? snapshot().colors.accent : "transparent",
									cursor: "pointer",
									opacity: active ? 1 : .55
								}));
								insert(__nsh_hv18, component(Glyph, {
									get name() {
										return item.icon;
									},
									size: 18,
									color: ink
								}));
								return __nsh_hv18;
							})();
						}));
						return __nsh_hv17;
					})()));
					return __nsh_hv16;
				})(), () => railSection() === "trainings" ? (() => {
					const __nsh_hv19 = element("view");
					prop(__nsh_hv19, "style", { gap: 1 });
					insert(__nsh_hv19, () => TRAININGS_SUBPAGES.map((sub) => component(SidebarRow, {
						get key() {
							return "trainings:" + sub.id;
						},
						compact: true,
						get label() {
							return sub.label;
						},
						get icon() {
							return sub.icon;
						},
						get selected() {
							return trainingsView() === sub.id;
						},
						get colors() {
							return snapshot().colors;
						},
						get dark() {
							return dark();
						},
						onPress: () => selectTrainingsView(sub.id)
					})));
					return __nsh_hv19;
				})() : railSection() === "notes" ? (() => {
					const __nsh_hv20 = element("view");
					prop(__nsh_hv20, "style", { gap: 1 });
					insert(__nsh_hv20, [
						component(SidebarRow, {
							compact: true,
							label: "Дневник",
							icon: "journal",
							get selected() {
								return route() === "journal";
							},
							get colors() {
								return snapshot().colors;
							},
							get dark() {
								return dark();
							},
							onPress: () => selectSidebarPage("journal")
						}),
						component(SidebarRow, {
							compact: true,
							label: "Все заметки",
							icon: "note",
							get selected() {
								return route() === "notes" && !openNoteId();
							},
							get colors() {
								return snapshot().colors;
							},
							get dark() {
								return dark();
							},
							onPress: () => selectSidebarPage("notes")
						}),
						() => recentNotes().length > 0 && (() => {
							const __nsh_hv21 = element("view");
							prop(__nsh_hv21, "style", {
								gap: 1,
								marginTop: 10
							});
							const __nsh_hv22 = element("text");
							prop(__nsh_hv22, "class", "mb-1 text-[12px] font-medium");
							bindProp(__nsh_hv22, "style", () => ({
								color: snapshot().colors.muted,
								paddingLeft: 10
							}));
							const __nsh_hv23 = text("Недавние");
							append(__nsh_hv22, __nsh_hv23);
							append(__nsh_hv21, __nsh_hv22);
							insert(__nsh_hv21, () => recentNotes().map((note) => {
								const id = String(note.id);
								return component(SidebarRow, {
									key: id,
									compact: true,
									get label() {
										return noteLabel(note.title);
									},
									icon: "note",
									get selected() {
										return route() === "notes" && openNoteId() === id;
									},
									get colors() {
										return snapshot().colors;
									},
									get dark() {
										return dark();
									},
									onPress: () => openRecentEntry({
										kind: "note",
										id,
										title: note.title
									})
								});
							}));
							return __nsh_hv21;
						})()
					]);
					return __nsh_hv20;
				})() : railSection() === "tasks" ? (() => {
					const __nsh_hv24 = element("view");
					prop(__nsh_hv24, "style", { gap: 1 });
					insert(__nsh_hv24, component(SidebarRow, {
						compact: true,
						label: "Все задачи",
						icon: "check",
						get selected() {
							return route() === "tasks";
						},
						get colors() {
							return snapshot().colors;
						},
						get dark() {
							return dark();
						},
						onPress: () => selectSidebarPage("tasks")
					}));
					return __nsh_hv24;
				})() : (() => {
					const __nsh_hv25 = element("view");
					prop(__nsh_hv25, "style", { gap: 1 });
					insert(__nsh_hv25, component(SidebarRow, {
						compact: true,
						label: "Все игры",
						icon: "gamepad",
						get selected() {
							return route() === "games";
						},
						get colors() {
							return snapshot().colors;
						},
						get dark() {
							return dark();
						},
						onPress: () => selectSidebarPage("games")
					}));
					return __nsh_hv25;
				})()], __nsh_hv26);
				append(__nsh_hv14, __nsh_hv15);
				return __nsh_hv14;
			})(),
			() => shell && component(TitlebarOverlay, {
				get colors() {
					return snapshot().colors;
				},
				get dark() {
					return dark();
				},
				get showAddGame() {
					return route() === "games";
				},
				get pageInset() {
					return pageLeft() > 0 ? pageLeft() : railOffset() + sidebarInset() + 8;
				},
				get pages() {
					return tabsShown() ? stripPages() : [];
				},
				get foot() {
					return tabsShown() ? stripFoot() : [];
				},
				get route() {
					return route();
				},
				icon: stripIcon,
				onPage: openStripPage,
				onFoot: openStripFoot,
				get pageWidth() {
					return pageWidth();
				},
				get tabs() {
					return tabsShown() ? tabViews() : [];
				},
				onSelectTab: activateTab,
				onCloseTab: closeTab,
				onTabMenu: tabMenu,
				get windowMenu() {
					return windowMenuItems();
				},
				onWindowMenuAction: runWindowMenuAction,
				onToggleSidebar: toggleSidebar,
				sidebarVisible,
				onSearch: () => searchOpen.set(true),
				get onAddGame() {
					return gameLibrary.openAddDialog;
				},
				onChrome: (command) => askEngine(command),
				get bare() {
					return benchPanel();
				}
			})
		]);
		const __nsh_hv27 = element("view");
		prop(__nsh_hv27, "testID", "page");
		prop(__nsh_hv27, "class", "relative min-h-0 min-w-0 flex-1");
		prop(__nsh_hv27, "onLayout", (event) => {
			pageLeft.set(event.bounds.origin.x);
			pageWidth.set(event.bounds.size.width);
		});
		bindProp(__nsh_hv27, "style", () => ({ ...shell ? {
			marginLeft: railOffset() + sidebarInset() + 8,
			marginRight: 8,
			marginTop: pageTopInset(),
			marginBottom: 8,
			zIndex: 10,
			borderRadius: 14,
			borderWidth: 1,
			borderColor: snapshot().colors.border,
			backgroundColor: snapshot().colors.background,
			overflow: "hidden"
		} : {} }));
		const __nsh_hv28 = element("view");
		prop(__nsh_hv28, "class", "min-h-0 min-w-0 flex-col");
		prop(__nsh_hv28, "style", { flex: 1 });
		insert(__nsh_hv28, [
			() => benchPanel() && component(BenchmarkPanel, {
				get colors() {
					return snapshot().colors;
				},
				ask: (name) => askEngine(name),
				onDismiss: dismissBench
			}),
			() => !benchPanel() && route() === "journal" && component(JournalPage, {
				entries: () => snapshot().journalEntries,
				get colors() {
					return snapshot().colors;
				},
				error: journalError,
				onRetry: retryEngine,
				onCreate: createJournal,
				onUpdate: updateJournal,
				onDelete: deleteJournal,
				recording: voiceRecording,
				level: voiceLevel,
				elapsed: voiceElapsed,
				playing: voicePlaying,
				voiceError,
				onStartRecording: startRecording,
				onStopRecording: stopRecording,
				onPlayVoice: playVoice,
				titlebarInset: 0,
				get dark() {
					return dark();
				}
			}),
			() => !benchPanel() && route() === "notes" && component(NotesPage, {
				get colors() {
					return snapshot().colors;
				},
				get dark() {
					return dark();
				},
				titlebarInset: 0,
				get benchmarkNotes() {
					return benchmarkNotes();
				},
				error: notesError,
				onRetry: retryEngine
			}),
			() => !benchPanel() && route() === "tasks" && (() => {
				const __nsh_hv29 = element("view");
				prop(__nsh_hv29, "class", "min-h-0 flex-1");
				insert(__nsh_hv29, [component(TaskPage, {}), () => shell && (() => {
					const __nsh_hv30 = element("view");
					prop(__nsh_hv30, "onPress", openNewTask);
					prop(__nsh_hv30, "role", "button");
					prop(__nsh_hv30, "accessibilityLabel", "Новая задача");
					prop(__nsh_hv30, "class", "absolute items-center justify-center rounded-full");
					prop(__nsh_hv30, "hoverStyle", { opacity: .85 });
					bindProp(__nsh_hv30, "style", () => ({
						right: 16,
						bottom: 16,
						width: 32,
						height: 32,
						backgroundColor: snapshot().colors.foreground,
						cursor: "pointer"
					}));
					insert(__nsh_hv30, component(Glyph, {
						name: "plus",
						size: 16,
						get color() {
							return snapshot().colors.background;
						}
					}));
					return __nsh_hv30;
				})()]);
				return __nsh_hv29;
			})(),
			() => !benchPanel() && route() === "games" && (() => {
				const __nsh_hv31 = element("view");
				prop(__nsh_hv31, "class", "min-h-0 flex-1");
				insert(__nsh_hv31, component(GamesLibrary, {
					get colors() {
						return snapshot().colors;
					},
					get pickedExes() {
						return pickedExes();
					},
					get pickSource() {
						return pickSource();
					},
					onPick: (path) => askEngine("games.pick", { path }),
					onBrowse: () => {
						pickSource.set("manual");
						askEngine("games.browse");
					},
					onBrowseFolder: () => {
						pickSource.set("folder");
						askEngine("games.browse-folder");
					},
					onLaunch: (path) => askEngine("games.launch", { path }),
					onClearPick: () => {
						pickedExes.set([]);
						askEngine("games.clear-pick");
					}
				}));
				return __nsh_hv31;
			})(),
			() => !benchPanel() && route() === "trainings" && (() => {
				const __nsh_hv32 = element("scroll");
				prop(__nsh_hv32, "class", "min-h-0 flex-1 px-7 pt-4 pb-8");
				bindProp(__nsh_hv32, "style", () => ({ backgroundColor: snapshot().colors.background }));
				const __nsh_hv33 = element("view");
				prop(__nsh_hv33, "class", "mx-auto w-full");
				prop(__nsh_hv33, "style", {
					maxWidth: 860,
					gap: 18
				});
				insert(__nsh_hv33, [
					component(TrainingsPageHeader, {
						get colors() {
							return snapshot().colors;
						},
						get workouts() {
							return trainingsData();
						},
						error: trainingsError
					}),
					() => trainingsData().length > 0 && trainingsView() === "activity" && component(TrainingsActivityView, {
						get colors() {
							return snapshot().colors;
						},
						get workouts() {
							return trainingsData();
						}
					}),
					() => trainingsData().length > 0 && trainingsView() === "charts" && component(TrainingsChartsView, {
						get colors() {
							return snapshot().colors;
						},
						get workouts() {
							return trainingsData();
						}
					})
				]);
				append(__nsh_hv32, __nsh_hv33);
				insert(__nsh_hv32, component(EngineBanner, {
					message: trainingsError,
					onRetry: retryEngine,
					get colors() {
						return snapshot().colors;
					},
					retryLabel: "Повторить загрузку тренировок"
				}), __nsh_hv33);
				return __nsh_hv32;
			})(),
			() => !benchPanel() && route() === "settings" && (() => {
				const __nsh_hv34 = element("view");
				prop(__nsh_hv34, "class", "min-h-0 flex-1");
				insert(__nsh_hv34, component(SettingsPage, { onBack: () => historyTarget(-1) >= 0 ? walkHistory(-1) : changeRoute("journal") }));
				return __nsh_hv34;
			})(),
			() => !benchPanel() && route() === "developers" && component(SettingsPage$1, {
				get colors() {
					return snapshot().colors;
				},
				get children() {
					return component(DevelopersPage, {
						get colors() {
							return snapshot().colors;
						},
						get dark() {
							return dark();
						},
						get demo() {
							return Boolean(snapshot().demo);
						},
						get size() {
							return notes().length;
						},
						get separateWindow() {
							return hosted && initial.benchRole !== "guest";
						},
						get notice() {
							return benchError();
						},
						run: () => {
							if (hosted && initial.benchRole !== "guest") {
								askEngine("benchmark.dock");
								return;
							}
							runLocalBenchmark();
						},
						stress: (count) => askEngine("notes.stress", { count }),
						reset: () => askEngine("notes.reset"),
						updatePorts
					});
				}
			})
		]);
		append(__nsh_hv27, __nsh_hv28);
		insert(__nsh_hv27, [
			() => searchOpen() && component(QuickSearch, {
				get colors() {
					return snapshot().colors;
				},
				get notes() {
					return notes();
				},
				get journal() {
					return snapshot().journalEntries;
				},
				onDismiss: () => searchOpen.set(false),
				onNote: (id) => {
					searchOpen.set(false);
					openRecentEntry({
						kind: "note",
						id,
						title: ""
					});
				},
				onJournal: () => {
					searchOpen.set(false);
					changeRoute("journal");
				}
			}),
			() => addTaskOpen() && component(Modal, {
				title: "Новая задача",
				get colors() {
					return snapshot().colors;
				},
				onDismiss: () => addTaskOpen.set(false),
				get footer() {
					return (() => {
						const __nsh_hv35 = element("view");
						prop(__nsh_hv35, "class", "flex-row items-center justify-end");
						prop(__nsh_hv35, "style", { gap: 8 });
						insert(__nsh_hv35, [component(ModalGhost, {
							label: "Отмена",
							get colors() {
								return snapshot().colors;
							},
							onPress: () => addTaskOpen.set(false)
						}), component(Button, {
							label: "Добавить",
							get colors() {
								return snapshot().colors;
							},
							onPress: () => {
								createTodo(newTaskTitle());
								addTaskOpen.set(false);
							},
							selected: true,
							className: "h-9 items-center justify-center px-3 py-0",
							get style() {
								return {
									backgroundColor: snapshot().colors.accent,
									borderColor: "transparent"
								};
							},
							get textColor() {
								return snapshot().colors.background;
							}
						})]);
						return __nsh_hv35;
					})();
				},
				get children() {
					return (() => {
						const __nsh_hv36 = element("input");
						bindProp(__nsh_hv36, "value", () => newTaskTitle());
						prop(__nsh_hv36, "onChange", (e) => newTaskTitle.set(e.value));
						prop(__nsh_hv36, "onSubmit", (event) => {
							createTodo(event.text);
							addTaskOpen.set(false);
						});
						prop(__nsh_hv36, "placeholder", "Название задачи");
						prop(__nsh_hv36, "accessibilityLabel", "Название задачи");
						prop(__nsh_hv36, "class", "h-10 rounded-lg px-3 text-[15px]");
						bindProp(__nsh_hv36, "style", () => ({
							backgroundColor: snapshot().colors.background,
							color: snapshot().colors.foreground
						}));
						return __nsh_hv36;
					})();
				}
			}),
			() => reportComposing() && component(ReportDialog, {
				get colors() {
					return snapshot().colors;
				},
				ports: reportPorts
			}),
			() => updateNoticeVisible() && component(UpdateNotice, {
				get colors() {
					return snapshot().colors;
				},
				ports: updatePorts
			})
		]);
		append(__nsh_hv11, __nsh_hv12);
		append(__nsh_hv11, __nsh_hv27);
		append(__nsh_hv10, __nsh_hv11);
		insert(__nsh_hv10, component(Bridge, {
			class: "absolute left-0 top-0 h-px w-px",
			ref: (node) => {
				commandRef = (name, args) => node.command(name, args);
				requestAppearanceImport();
				askEngine("appearance.set", localAppearance().settings);
				atlasCrashCheck(askEngine);
				startUpdateChecks(updatePorts);
				gameLibrary.bindCommand((name, args) => node.command(name, args));
				askEngine("trainings.load");
				bindNoteCommands({
					create: (title, doc) => node.command("notes.create", {
						title,
						doc
					}),
					save: (id, title, doc) => node.command("notes.save", {
						id,
						title,
						doc
					}),
					remove: (id) => node.command("notes.delete", { id }),
					reload: () => node.command("notes.reload")
				});
			},
			get route() {
				return route();
			},
			onState: (next) => {
				if (!routeReady) {
					routeReady = true;
					batch(() => {
						route.set(next.route);
						history.set({
							entries: [destination()],
							index: 0
						});
					});
				}
				const appearance = localAppearance();
				snapshot.set({
					...next,
					appearance,
					appearanceEditable: true,
					themes: previewThemes,
					journalEntries: snapshot().journalEntries,
					sidebarVisible: sidebarVisible(),
					colors: localColors(appearance)
				});
			},
			onJournal: (entries) => snapshot.set({
				...snapshot(),
				journalEntries: entries
			}),
			onJournalCreated: (event) => {
				confirmJournalCreate(event.requestId, event.entry.id);
				markJournalArriving(event.entry.id);
				const entries = snapshot().journalEntries.filter((entry) => entry.id !== event.entry.id);
				snapshot.set({
					...snapshot(),
					journalEntries: [...entries, event.entry]
				});
			},
			onStorage: (event) => {
				if (event.scope === "journal") {
					journalError.set(event.message);
					if (event.message) failJournalCreate();
				} else if (event.scope === "notes") {
					notesError.set(event.message);
					if (event.message) failNoteSave(null);
				} else if (event.scope === "trainings") trainingsError.set(event.message);
			},
			onNoteSaved: (event) => confirmNoteSave(event.id),
			onNotes: (next) => {
				setNotes(next);
				const first = snapshot().openNote;
				if (first && !startNoteOpened) {
					startNoteOpened = true;
					batch(() => {
						openNoteById(first);
						history.set({
							entries: [destination()],
							index: 0
						});
					});
				}
			},
			onNotesCreated: (note) => addNote(note),
			onGames: (value) => gameLibrary.receiveLibrary(value),
			onDiscovered: (value) => gameLibrary.receiveDiscovery(value),
			onImported: (value) => gameLibrary.receiveImport(value),
			onLaunched: (value) => gameLibrary.receiveLaunch(value),
			onMetadata: (value) => gameLibrary.receiveMetadata(value),
			onPicked: (paths) => pickedExes.set(paths),
			onUsage: (programs) => livePrograms.set(programs),
			onVoiceLevel: (event) => voiceLevel.set(event.level),
			onVoiceRecorded: (voice) => {
				voiceRecording.set(false);
				stopVoiceTicker?.();
				stopVoiceTicker = null;
				createVoiceJournal({
					durationMs: voice.durationMs,
					peaks: voice.peaks,
					data: voice.data
				}, `local-${Date.now()}`);
			},
			onVoicePlayed: () => voicePlaying.set(null),
			onVoiceFailed: (event) => {
				voiceRecording.set(false);
				voicePlaying.set(null);
				voiceError.set(voiceFailureLine(event.reason));
				stopVoiceTicker?.();
				stopVoiceTicker = null;
			},
			onNavigate: (event) => changeRoute(event.route),
			onBenchmark: benchmarkHardware,
			onBenchmarkFrames: benchmarkFrames,
			onBenchmarkReady: benchmarkReady,
			onBenchmarkDock: (event) => {
				applyDock(event);
				if (event.ok) {
					animateSearchLeave();
					sidebarVisible.set(false);
					animateSidebar(false);
				}
			},
			onBenchmarkStatus: applyStatus,
			onAppearanceImported: (appearance) => finishAppearanceImport(appearance ?? void 0),
			onReport: (value) => reportResult.set(value),
			onTrainings: (list) => trainingsData.set(list)
		}), __nsh_hv11);
		insert(__nsh_hv10, () => shell && component(SidebarEdge, {
			dimmed: dialogOpen,
			onCollapse: collapseSidebar
		}));
		return __nsh_hv10;
	})();
}
mount(App);

//#endregion