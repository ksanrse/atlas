import * as rt from "nsh:rt";
import { append, bindProp, clone, component, each, element, insert, list, prop, setup, template, text } from "nsh:rt";
import { Clipboard, Easing, LayoutAnimation, Storage, batch, colorScheme, createMotion, effect, host, keymap, mount, nativeComponent, openUrl, pixelRatio, setColorScheme, setTheme, signal, untracked } from "nsh";
import { Menu, windows } from "nsh/desktop";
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
	search: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%2010A6%206%200%201%201%2016%2010A6%206%200%201%201%204%2010Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M14.243%2014.243L20%2020%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	folder: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M3%207.7C3%206.585%203%205.879%203.439%205.439C3.879%205%204.585%205%205.7%205L7.923%205C8.45%205%208.825%205%209.123%205.151C9.422%205.302%209.643%205.605%209.955%206.03L10.915%207.338C11.115%207.611%2011.257%207.806%2011.449%207.903C11.641%208%2011.882%208%2012.221%208L16.5%208C18.357%208%2019.536%208%2020.268%208.732C21%209.464%2021%2010.643%2021%2012.5L21%2013.6C21%2015.829%2021%2017.243%2020.121%2018.121C19.243%2019%2017.829%2019%2015.6%2019L8.4%2019C6.171%2019%204.757%2019%203.879%2018.121C3%2017.243%203%2015.829%203%2013.6Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M7.4%2012L16.6%2012%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	note: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M7%207.5C7%205.643%207%204.464%207.732%203.732C8.464%203%209.643%203%2011.5%203L14.5%203C16.357%203%2017.536%203%2018.268%203.732C19%204.464%2019%205.643%2019%207.5L19%2016.5C19%2018.357%2019%2019.536%2018.268%2020.268C17.536%2021%2016.357%2021%2014.5%2021L11.5%2021C9.643%2021%208.464%2021%207.732%2020.268C7%2019.536%207%2018.357%207%2016.5Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M5%207L7%207M5%2012L7%2012M5%2017L7%2017%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M11%208L15%208%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M11%2012L13.2%2012%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	journal: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%2010.3C4%207.7%204%206.05%205.025%205.025C6.05%204%207.7%204%2010.3%204L13.7%204C16.3%204%2017.95%204%2018.975%205.025C20%206.05%2020%207.7%2020%2010.3L20%2013.7C20%2016.3%2020%2017.95%2018.975%2018.975C17.95%2020%2016.3%2020%2013.7%2020L10.3%2020C7.7%2020%206.05%2020%205.025%2018.975C4%2017.95%204%2016.3%204%2013.7Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M5%208L19%208%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M6.88%2011.96A1.1199999999999999%201.1199999999999999%200%201%201%209.12%2011.96A1.1199999999999999%201.1199999999999999%200%201%201%206.88%2011.96Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M10.88%2011.96A1.1199999999999999%201.1199999999999999%200%201%201%2013.12%2011.96A1.1199999999999999%201.1199999999999999%200%201%201%2010.88%2011.96Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M14.88%2011.96A1.1199999999999999%201.1199999999999999%200%201%201%2017.12%2011.96A1.1199999999999999%201.1199999999999999%200%201%201%2014.88%2011.96Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M6.88%2016.04A1.1199999999999999%201.1199999999999999%200%201%201%209.12%2016.04A1.1199999999999999%201.1199999999999999%200%201%201%206.88%2016.04Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M10.88%2016.04A1.1199999999999999%201.1199999999999999%200%201%201%2013.12%2016.04A1.1199999999999999%201.1199999999999999%200%201%201%2010.88%2016.04Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M14.88%2016.04A1.1199999999999999%201.1199999999999999%200%201%201%2017.12%2016.04A1.1199999999999999%201.1199999999999999%200%201%201%2014.88%2016.04Z%22%20fill%3D%22currentColor%22%2F%3E%3C%2Fsvg%3E%0A",
	check: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%2011.785L9.617%2017.402L20%205.998%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	file: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M5%208.4C5%206.171%205%204.757%205.879%203.879C6.757%203%208.171%203%2010.4%203L13.6%203C15.829%203%2017.243%203%2018.121%203.879C19%204.757%2019%206.171%2019%208.4L19%2015.6C19%2017.829%2019%2019.243%2018.121%2020.121C17.243%2021%2015.829%2021%2013.6%2021L10.4%2021C8.171%2021%206.757%2021%205.879%2020.121C5%2019.243%205%2017.829%205%2015.6Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	gamepad: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M3%2010.4C3%208.171%203%206.757%203.879%205.879C4.757%205%206.171%205%208.4%205L15.6%205C17.829%205%2019.243%205%2020.121%205.879C21%206.757%2021%208.171%2021%2010.4L21%2014.873C21%2016.357%2021%2017.536%2020.268%2018.268C19.536%2019%2018.357%2019%2016.873%2019L16.873%2019C16.379%2019%2015.956%2019%2015.648%2018.786C15.34%2018.573%2015.191%2018.177%2015.018%2017.715L14.657%2016.752C14.386%2016.029%2014.2%2015.534%2013.815%2015.267C13.429%2015%2012.901%2015%2012.129%2015L11.871%2015C11.099%2015%2010.571%2015%2010.185%2015.267C9.8%2015.534%209.614%2016.029%209.343%2016.752L8.982%2017.715C8.809%2018.177%208.66%2018.573%208.352%2018.786C8.044%2019%207.621%2019%207.127%2019L7.127%2019C5.643%2019%204.464%2019%203.732%2018.268C3%2017.536%203%2016.357%203%2014.873Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M6.5%2010L9.5%2010M8%208.5L8%2011.5%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M13.5%2011.5A1%201%200%201%201%2015.5%2011.5A1%201%200%201%201%2013.5%2011.5Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M16.25%208.75A1%201%200%201%201%2018.25%208.75A1%201%200%201%201%2016.25%208.75Z%22%20fill%3D%22currentColor%22%2F%3E%3C%2Fsvg%3E%0A",
	settings: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M9.479%205.914C9.336%205.973%209.191%205.833%209.245%205.688L9.898%203.942C9.968%203.756%2010.103%203.392%2010.386%203.196C10.669%203%2011.057%203%2011.255%203L12.745%203C12.943%203%2013.331%203%2013.614%203.196C13.897%203.392%2014.032%203.756%2014.102%203.942L14.755%205.688C14.809%205.833%2014.664%205.973%2014.521%205.914L14.521%205.914C14.378%205.855%2014.374%205.653%2014.515%205.589L16.212%204.816C16.393%204.733%2016.745%204.572%2017.084%204.634C17.423%204.695%2017.697%204.969%2017.837%205.11L18.89%206.163C19.031%206.303%2019.305%206.577%2019.366%206.916C19.428%207.255%2019.267%207.607%2019.184%207.788L18.411%209.485C18.347%209.626%2018.145%209.622%2018.086%209.479L18.086%209.479C18.027%209.336%2018.167%209.191%2018.312%209.245L20.058%209.898C20.244%209.968%2020.608%2010.103%2020.804%2010.386C21%2010.669%2021%2011.057%2021%2011.255L21%2012.745C21%2012.943%2021%2013.331%2020.804%2013.614C20.608%2013.897%2020.244%2014.032%2020.058%2014.102L18.312%2014.755C18.167%2014.809%2018.027%2014.664%2018.086%2014.521L18.086%2014.521C18.145%2014.378%2018.347%2014.374%2018.411%2014.515L19.184%2016.212C19.267%2016.393%2019.428%2016.745%2019.366%2017.084C19.305%2017.423%2019.031%2017.697%2018.89%2017.837L17.837%2018.89C17.697%2019.031%2017.423%2019.305%2017.084%2019.366C16.745%2019.428%2016.393%2019.267%2016.212%2019.184L14.515%2018.411C14.374%2018.347%2014.378%2018.145%2014.521%2018.086L14.521%2018.086C14.664%2018.027%2014.809%2018.167%2014.755%2018.312L14.102%2020.058C14.032%2020.244%2013.897%2020.608%2013.614%2020.804C13.331%2021%2012.943%2021%2012.745%2021L11.255%2021C11.057%2021%2010.669%2021%2010.386%2020.804C10.103%2020.608%209.968%2020.244%209.898%2020.058L9.245%2018.312C9.191%2018.167%209.336%2018.027%209.479%2018.086L9.479%2018.086C9.622%2018.145%209.626%2018.347%209.485%2018.411L7.788%2019.184C7.607%2019.267%207.255%2019.428%206.916%2019.366C6.577%2019.305%206.303%2019.031%206.163%2018.89L5.11%2017.837C4.969%2017.697%204.695%2017.423%204.634%2017.084C4.572%2016.745%204.733%2016.393%204.816%2016.212L5.589%2014.515C5.653%2014.374%205.855%2014.378%205.914%2014.521L5.914%2014.521C5.973%2014.664%205.833%2014.809%205.688%2014.755L3.942%2014.102C3.756%2014.032%203.392%2013.897%203.196%2013.614C3%2013.331%203%2012.943%203%2012.745L3%2011.255C3%2011.057%203%2010.669%203.196%2010.386C3.392%2010.103%203.756%209.968%203.942%209.898L5.688%209.245C5.833%209.191%205.973%209.336%205.914%209.479L5.914%209.479C5.855%209.622%205.653%209.626%205.589%209.485L4.816%207.788C4.733%207.607%204.572%207.255%204.634%206.916C4.695%206.577%204.969%206.303%205.11%206.163L6.163%205.11C6.303%204.969%206.577%204.695%206.916%204.634C7.255%204.572%207.607%204.733%207.788%204.816L9.485%205.589C9.626%205.653%209.622%205.855%209.479%205.914Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M9.375%2012A2.625%202.625%200%201%201%2014.625%2012A2.625%202.625%200%201%201%209.375%2012Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	plus: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M12%204L12%2020M4%2012L20%2012%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	trash: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M6%2010V18.75A2.25%202.25%200%200%200%208.25%2021H15.75A2.25%202.25%200%200%200%2018%2018.75V10%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M10%2012.9L10%2017.3%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M14%2012.9L14%2017.3%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M9%206V4A1%201%200%200%201%2010%203H14A1%201%200%200%201%2015%204V6M5%206L19%206%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	sidebar: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M3%2010.4C3%208.171%203%206.757%203.879%205.879C4.757%205%206.171%205%208.4%205L15.6%205C17.829%205%2019.243%205%2020.121%205.879C21%206.757%2021%208.171%2021%2010.4L21%2013.6C21%2015.829%2021%2017.243%2020.121%2018.121C19.243%2019%2017.829%2019%2015.6%2019L8.4%2019C6.171%2019%204.757%2019%203.879%2018.121C3%2017.243%203%2015.829%203%2013.6Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M9%206L9%2018%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	code: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M7.5%207L3%2012L7.5%2017%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M13%204L11%2020%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M16.5%207L21%2012L16.5%2017%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	mic: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M9%206C9%204.343%2010.343%203%2012%203L12%203C13.657%203%2015%204.343%2015%206L15%2011C15%2012.657%2013.657%2014%2012%2014L12%2014C10.343%2014%209%2012.657%209%2011Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M19%2010.6A7%207%200%200%201%205%2010.6%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M12%2017.6L12%2021M9%2021L15%2021%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	copy: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cdefs%3E%3Cmask%20id%3D%22l-m0%22%20maskUnits%3D%22userSpaceOnUse%22%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%3E%3Crect%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M9%2013.05C9%2011.378%209%2010.318%209.659%209.659C10.318%209%2011.378%209%2013.05%209L15.95%209C17.622%209%2018.682%209%2019.341%209.659C20%2010.318%2020%2011.378%2020%2013.05L20%2015.95C20%2017.622%2020%2018.682%2019.341%2019.341C18.682%2020%2017.622%2020%2015.95%2020L13.05%2020C11.378%2020%2010.318%2020%209.659%2019.341C9%2018.682%209%2017.622%209%2015.95Z%22%20fill%3D%22%23000%22%20stroke%3D%22%23000%22%20stroke-width%3D%225.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fmask%3E%3C%2Fdefs%3E%3Cg%20mask%3D%22url%28%23l-m0%29%22%3E%3Cpath%20d%3D%22M4%208.05C4%206.378%204%205.318%204.659%204.659C5.318%204%206.378%204%208.05%204L10.95%204C12.622%204%2013.682%204%2014.341%204.659C15%205.318%2015%206.378%2015%208.05L15%2010.95C15%2012.622%2015%2013.682%2014.341%2014.341C13.682%2015%2012.622%2015%2010.95%2015L8.05%2015C6.378%2015%205.318%2015%204.659%2014.341C4%2013.682%204%2012.622%204%2010.95Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3Cpath%20d%3D%22M9%2013.05C9%2011.378%209%2010.318%209.659%209.659C10.318%209%2011.378%209%2013.05%209L15.95%209C17.622%209%2018.682%209%2019.341%209.659C20%2010.318%2020%2011.378%2020%2013.05L20%2015.95C20%2017.622%2020%2018.682%2019.341%2019.341C18.682%2020%2017.622%2020%2015.95%2020L13.05%2020C11.378%2020%2010.318%2020%209.659%2019.341C9%2018.682%209%2017.622%209%2015.95Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	arrowLeft: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M14.5%206L8.5%2012L14.5%2018%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	arrowRight: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M9.5%2018L15.5%2012L9.5%206%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	sliders: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cdefs%3E%3Cmask%20id%3D%22l-m0%22%20maskUnits%3D%22userSpaceOnUse%22%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%3E%3Crect%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M13.25%207A2.75%202.75%200%201%201%2018.75%207A2.75%202.75%200%201%201%2013.25%207Z%22%20fill%3D%22%23000%22%20stroke%3D%22%23000%22%20stroke-width%3D%225.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M5.25%2017A2.75%202.75%200%201%201%2010.75%2017A2.75%202.75%200%201%201%205.25%2017Z%22%20fill%3D%22%23000%22%20stroke%3D%22%23000%22%20stroke-width%3D%225.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fmask%3E%3Cmask%20id%3D%22l-m1%22%20maskUnits%3D%22userSpaceOnUse%22%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%3E%3Crect%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M13.25%207A2.75%202.75%200%201%201%2018.75%207A2.75%202.75%200%201%201%2013.25%207Z%22%20fill%3D%22%23000%22%20stroke%3D%22%23000%22%20stroke-width%3D%225.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M5.25%2017A2.75%202.75%200%201%201%2010.75%2017A2.75%202.75%200%201%201%205.25%2017Z%22%20fill%3D%22%23000%22%20stroke%3D%22%23000%22%20stroke-width%3D%225.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fmask%3E%3Cmask%20id%3D%22l-m2%22%20maskUnits%3D%22userSpaceOnUse%22%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%3E%3Crect%20x%3D%22-6%22%20y%3D%22-6%22%20width%3D%2236%22%20height%3D%2236%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M5.25%2017A2.75%202.75%200%201%201%2010.75%2017A2.75%202.75%200%201%201%205.25%2017Z%22%20fill%3D%22%23000%22%20stroke%3D%22%23000%22%20stroke-width%3D%225.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fmask%3E%3C%2Fdefs%3E%3Cg%20mask%3D%22url%28%23l-m0%29%22%3E%3Cpath%20d%3D%22M4%207L20%207%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3Cg%20mask%3D%22url%28%23l-m1%29%22%3E%3Cpath%20d%3D%22M4%2017L20%2017%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3Cg%20mask%3D%22url%28%23l-m2%29%22%3E%3Cpath%20d%3D%22M13.25%207A2.75%202.75%200%201%201%2018.75%207A2.75%202.75%200%201%201%2013.25%207Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3Cpath%20d%3D%22M5.25%2017A2.75%202.75%200%201%201%2010.75%2017A2.75%202.75%200%201%201%205.25%2017Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	palette: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M14.177%2020.733A9%209%200%201%201%2020.733%2014.177A4.91%204.91%200%200%200%2014.177%2020.733Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M6.058%2012.401A1.36%201.36%200%201%201%208.778%2012.401A1.36%201.36%200%201%201%206.058%2012.401Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M8.002%208.232A1.36%201.36%200%201%201%2010.722%208.232A1.36%201.36%200%201%201%208.002%208.232Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M12.584%207.831A1.36%201.36%200%201%201%2015.304%207.831A1.36%201.36%200%201%201%2012.584%207.831Z%22%20fill%3D%22currentColor%22%2F%3E%3C%2Fsvg%3E%0A",
	keyboard: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M3%2010.5C3%208.643%203%207.464%203.732%206.732C4.464%206%205.643%206%207.5%206L16.5%206C18.357%206%2019.536%206%2020.268%206.732C21%207.464%2021%208.643%2021%2010.5L21%2013.5C21%2015.357%2021%2016.536%2020.268%2017.268C19.536%2018%2018.357%2018%2016.5%2018L7.5%2018C5.643%2018%204.464%2018%203.732%2017.268C3%2016.536%203%2015.357%203%2013.5Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M5.75%2010A1%201%200%201%201%207.75%2010A1%201%200%201%201%205.75%2010Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M9.25%2010A1%201%200%201%201%2011.25%2010A1%201%200%201%201%209.25%2010Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M12.75%2010A1%201%200%201%201%2014.75%2010A1%201%200%201%201%2012.75%2010Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M16.25%2010A1%201%200%201%201%2018.25%2010A1%201%200%201%201%2016.25%2010Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M8%2014L16%2014%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	download: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%2014.25V17.25A2.75%202.75%200%200%200%206.75%2020H17.25A2.75%202.75%200%200%200%2020%2017.25V14.25%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M12%204L12%2015.6%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M7%2010.6L12%2015.6L17%2010.6%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	bug: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M10%208.5V5.5A2%202%200%200%201%2014%205.5V8.5%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M7.225%2012L4%209.6M16.775%2012L20%209.6M4%2014L8%2014M16%2014L20%2014M7.929%2018.1L4%2019.5M16.071%2018.1L20%2019.5%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M8%2012.5C8%2010.291%209.791%208.5%2012%208.5L12%208.5C14.209%208.5%2016%2010.291%2016%2012.5L16%2015.5C16%2017.709%2014.209%2019.5%2012%2019.5L12%2019.5C9.791%2019.5%208%2017.709%208%2015.5Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M12%2012L12%2019.5%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	close: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M6%206L18%2018M18%206L6%2018%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	clock: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%228.5%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%2F%3E%3Cpath%20d%3D%22M12%207.5V12L15%2014%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	filter: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%205h16l-6.5%207.5V19l-3%202v-8.5L4%205z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	sort: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M7%204v13m0%200l-3-3m3%203l3-3M17%2020V7m0%200l-3%203m3-3l3%203%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	week: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%2010.3C4%207.7%204%206.05%205.025%205.025C6.05%204%207.7%204%2010.3%204L13.7%204C16.3%204%2017.95%204%2018.975%205.025C20%206.05%2020%207.7%2020%2010.3L20%2013.7C20%2016.3%2020%2017.95%2018.975%2018.975C17.95%2020%2016.3%2020%2013.7%2020L10.3%2020C7.7%2020%206.05%2020%205.025%2018.975C4%2017.95%204%2016.3%204%2013.7Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M5%208L19%208%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M8%2012L16%2012%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M6.88%2016A1.1199999999999999%201.1199999999999999%200%201%201%209.12%2016A1.1199999999999999%201.1199999999999999%200%201%201%206.88%2016Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M10.88%2016A1.1199999999999999%201.1199999999999999%200%201%201%2013.12%2016A1.1199999999999999%201.1199999999999999%200%201%201%2010.88%2016Z%22%20fill%3D%22currentColor%22%2F%3E%3Cpath%20d%3D%22M14.88%2016A1.1199999999999999%201.1199999999999999%200%201%201%2017.12%2016A1.1199999999999999%201.1199999999999999%200%201%201%2014.88%2016Z%22%20fill%3D%22currentColor%22%2F%3E%3C%2Fsvg%3E%0A",
	menu: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4%207h16M4%2012h16M4%2017h16%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	home: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M4.5%2010.7%2012%204l7.5%206.7M6.5%209.5V19a1%201%200%200%200%201%201h9a1%201%200%200%200%201-1V9.5M10%2020v-5.5h4V20%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	windowMin: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M6%2012h12%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E%0A",
	windowMax: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%3Crect%20x%3D%226.5%22%20y%3D%226.5%22%20width%3D%2211%22%20height%3D%2211%22%20rx%3D%221.5%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%2F%3E%3C%2Fsvg%3E%0A",
	windowClose: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22m6%206%2012%2012M18%206%206%2018%22%20stroke%3D%22currentColor%22%20stroke-linecap%3D%22round%22%20stroke-width%3D%221.5%22%2F%3E%3C%2Fsvg%3E%0A",
	dumbbell: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M3%2012L6%2012M9%2012L15%2012M18%2012L21%2012%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M6%207.5C6%206.672%206.672%206%207.5%206L7.5%206C8.328%206%209%206.672%209%207.5L9%2016.5C9%2017.328%208.328%2018%207.5%2018L7.5%2018C6.672%2018%206%2017.328%206%2016.5Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M15%207.5C15%206.672%2015.672%206%2016.5%206L16.5%206C17.328%206%2018%206.672%2018%207.5L18%2016.5C18%2017.328%2017.328%2018%2016.5%2018L16.5%2018C15.672%2018%2015%2017.328%2015%2016.5Z%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E",
	activity: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M3%2012L7%2012L9.5%204L14.5%2020L17%2012L21%2012%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E"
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
const TITLEBAR_TOP_PAD = 0;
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
	return CLUSTER_START + (TOGGLE_SIZE - size) / 2 + 0 / 2;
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
									borderRadius: CONTROL_RADIUS,
									cursor: "pointer"
								}));
								insert(__nsh_hv21, component(Glyph, {
									name: "menu",
									size: 14,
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
							borderRadius: CONTROL_RADIUS,
							cursor: "pointer"
						}));
						insert(__nsh_hv22, component(Glyph, {
							name: "sidebar",
							size: 14,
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
							borderRadius: CONTROL_RADIUS,
							cursor: "pointer"
						}));
						insert(__nsh_hv23, component(Glyph, {
							name: "search",
							size: 14,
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
function SidebarRow(props) {
	const wash = hoverWash(props.dark);
	return (() => {
		const __nsh_hv35 = element("view");
		bindProp(__nsh_hv35, "sharedBounds", () => props.tabKey ? `tab-${props.tabKey}` : props.sharedKey ?? void 0);
		prop(__nsh_hv35, "sharedTransition", layoutGlide);
		bindProp(__nsh_hv35, "onPress", () => props.onPress);
		prop(__nsh_hv35, "role", "button");
		bindProp(__nsh_hv35, "accessibilityLabel", () => props.label);
		bindProp(__nsh_hv35, "accessibilityState", () => ({ selected: props.selected }));
		prop(__nsh_hv35, "desktop", { windowDrag: false });
		prop(__nsh_hv35, "class", "flex-row items-center");
		prop(__nsh_hv35, "hoverStyle", { backgroundColor: wash });
		bindProp(__nsh_hv35, "style", () => ({
			height: props.compact ? 34 : 40,
			gap: 10,
			paddingLeft: 10,
			paddingRight: 10,
			borderRadius: NAV_ROW_RADIUS,
			backgroundColor: props.selected ? raisedFill(props.colors, props.dark) : "transparent",
			cursor: "pointer"
		}));
		const __nsh_hv36 = element("text");
		prop(__nsh_hv36, "class", "min-w-0 flex-1 truncate");
		bindProp(__nsh_hv36, "style", () => ({
			color: navInk(props.selected, false, props.colors),
			fontSize: navSize(),
			fontWeight: 500,
			lineHeight: navLine()
		}));
		insert(__nsh_hv36, () => props.label);
		append(__nsh_hv35, __nsh_hv36);
		insert(__nsh_hv35, () => props.tileRoute ? component(PageTile, {
			get route() {
				return props.tileRoute;
			},
			get icon() {
				return props.icon;
			},
			get colors() {
				return props.colors;
			},
			get dark() {
				return props.dark;
			},
			get testID() {
				return `page-tile:${props.tileRoute}`;
			}
		}) : component(Glyph, {
			get name() {
				return props.icon;
			},
			size: 16,
			get color() {
				return navInk(props.selected, false, props.colors);
			}
		}), __nsh_hv36);
		return __nsh_hv35;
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
		const __nsh_hv37 = element("view");
		bindProp(__nsh_hv37, "onPress", () => props.onPress);
		prop(__nsh_hv37, "role", "button");
		bindProp(__nsh_hv37, "accessibilityLabel", () => props.label);
		bindProp(__nsh_hv37, "accessibilityState", () => ({ selected: !!props.selected }));
		prop(__nsh_hv37, "desktop", { windowDrag: false });
		prop(__nsh_hv37, "class", "items-center justify-center");
		bindProp(__nsh_hv37, "hoverStyle", () => ({ backgroundColor: hoverWash(props.dark) }));
		bindProp(__nsh_hv37, "tooltip", () => (() => {
			const __nsh_hv38 = element("view");
			prop(__nsh_hv38, "class", "rounded-md border px-2 py-1");
			bindProp(__nsh_hv38, "style", () => ({
				backgroundColor: props.colors.card,
				borderColor: props.colors.border
			}));
			const __nsh_hv39 = element("text");
			bindProp(__nsh_hv39, "style", () => ({
				color: props.colors.foreground,
				fontSize: interfaceSize() - 1
			}));
			insert(__nsh_hv39, () => props.label);
			append(__nsh_hv38, __nsh_hv39);
			return __nsh_hv38;
		})());
		bindProp(__nsh_hv37, "style", () => ({
			width: FOOT_BUTTON_SIZE,
			height: FOOT_BUTTON_SIZE,
			borderRadius: NAV_ROW_RADIUS,
			backgroundColor: props.selected ? raisedFill(props.colors, props.dark) : "transparent",
			cursor: "pointer"
		}));
		insert(__nsh_hv37, component(Glyph, {
			get name() {
				return props.icon;
			},
			size: FOOT_GLYPH_SIZE,
			color: ink
		}));
		return __nsh_hv37;
	})();
}
function GhostButton(props) {
	return (() => {
		const __nsh_hv40 = element("view");
		bindProp(__nsh_hv40, "onPress", () => props.onPress);
		prop(__nsh_hv40, "role", "button");
		bindProp(__nsh_hv40, "accessibilityLabel", () => props.label);
		prop(__nsh_hv40, "class", "items-center justify-center");
		bindProp(__nsh_hv40, "hoverStyle", () => ({ backgroundColor: props.dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)" }));
		prop(__nsh_hv40, "style", {
			height: 32,
			paddingLeft: 12,
			paddingRight: 12,
			borderRadius: ROW_RADIUS,
			cursor: "pointer"
		});
		const __nsh_hv41 = element("text");
		bindProp(__nsh_hv41, "class", () => `text-[15px] hover:text-[${props.colors.foreground}]`);
		bindProp(__nsh_hv41, "style", () => ({ color: props.colors.muted }));
		insert(__nsh_hv41, () => props.label);
		append(__nsh_hv40, __nsh_hv41);
		return __nsh_hv40;
	})();
}
function SolidButton(props) {
	return (() => {
		const __nsh_hv42 = element("view");
		bindProp(__nsh_hv42, "onPress", () => props.onPress);
		prop(__nsh_hv42, "role", "button");
		bindProp(__nsh_hv42, "accessibilityLabel", () => props.label);
		prop(__nsh_hv42, "class", "items-center justify-center");
		prop(__nsh_hv42, "hoverStyle", { opacity: .9 });
		bindProp(__nsh_hv42, "style", () => ({
			height: 32,
			paddingLeft: 12,
			paddingRight: 12,
			borderRadius: ROW_RADIUS,
			backgroundColor: props.background,
			cursor: "pointer"
		}));
		const __nsh_hv43 = element("text");
		prop(__nsh_hv43, "class", "text-[15px] font-medium");
		bindProp(__nsh_hv43, "style", () => ({ color: props.foreground }));
		insert(__nsh_hv43, () => props.label);
		append(__nsh_hv42, __nsh_hv43);
		return __nsh_hv42;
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
	effect(() => {
		if (props.entries().length) queueMicrotask(() => feedRef?.scrollToEnd({ animated: true }));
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
		const __nsh_hv19 = element("view");
		prop(__nsh_hv19, "onMouseLeave", leaveJournalDates);
		prop(__nsh_hv19, "class", "mx-auto justify-end");
		bindProp(__nsh_hv19, "style", () => ({
			width: threadSpan(),
			minHeight: feedBox().height,
			paddingTop: props.titlebarInset,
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
		const __nsh_hv25 = element("view");
		prop(__nsh_hv25, "class", "absolute right-0 top-0 bottom-0 w-[8px]");
		bindProp(__nsh_hv25, "style", () => ({
			backgroundColor: props.colors.background,
			opacity: .86,
			borderRadius: 14,
			pointerEvents: "none"
		}));
		append(__nsh_hv17, __nsh_hv18);
		append(__nsh_hv17, __nsh_hv25);
		const __nsh_hv26 = element("view");
		prop(__nsh_hv26, "class", "absolute left-0 right-0 bottom-0 items-center");
		prop(__nsh_hv26, "style", {
			paddingBottom: COMPOSER_BOTTOM_MARGIN,
			pointerEvents: "box-none"
		});
		const __nsh_hv27 = element("view");
		prop(__nsh_hv27, "class", "mx-auto w-full");
		prop(__nsh_hv27, "style", {
			maxWidth: THREAD_WIDTH,
			paddingLeft: FEED_PAD,
			paddingRight: FEED_PAD,
			pointerEvents: "box-none"
		});
		const __nsh_hv28 = element("view");
		prop(__nsh_hv28, "onPress", claimJournalComposer);
		prop(__nsh_hv28, "class", "w-full overflow-hidden");
		bindProp(__nsh_hv28, "style", () => ({
			borderRadius: composerCorners(composerExpanded(), scopeShown()).outer,
			backgroundColor: props.colors.card
		}));
		const __nsh_hv34 = element("view");
		prop(__nsh_hv34, "class", "w-full flex-row");
		bindProp(__nsh_hv34, "style", () => ({
			height: composerPillHeight(),
			alignItems: composerExpanded() ? "flex-end" : "center",
			backgroundColor: "transparent"
		}));
		insert(__nsh_hv34, [
			() => !props.recording() && (() => {
				const __nsh_hv35 = element("view");
				prop(__nsh_hv35, "class", "relative min-w-0 flex-1 overflow-hidden");
				bindProp(__nsh_hv35, "style", () => ({ height: composerViewportHeight() }));
				const __nsh_hv36 = element("scroll");
				prop(__nsh_hv36, "ref", (node) => {
					composerScrollRef = node;
				});
				prop(__nsh_hv36, "scrollbar", false);
				prop(__nsh_hv36, "onScroll", (event) => journalScrollY.set(Math.max(0, Math.min(composerMaxScroll(), event.offset.y))));
				prop(__nsh_hv36, "class", "w-full");
				bindProp(__nsh_hv36, "style", () => ({ height: composerViewportHeight() }));
				const __nsh_hv37 = element("view");
				prop(__nsh_hv37, "class", "relative w-full overflow-hidden");
				bindProp(__nsh_hv37, "style", () => ({ height: composerInputHeight() }));
				const __nsh_hv38 = element("input");
				prop(__nsh_hv38, "ref", (node) => {
					composerRef = node;
				});
				prop(__nsh_hv38, "autoFocus", true);
				bindProp(__nsh_hv38, "value", () => journalDraft());
				prop(__nsh_hv38, "onChange", (e) => {
					journalDraft.set(e.value);
					composerCaret.bump();
				});
				prop(__nsh_hv38, "onContentSizeChange", ({ size }) => {
					const raw = Math.max(composerLine(), Math.round(size.height));
					if (raw === journalDraftContentHeight()) return;
					if (clampDraftHeight(raw) !== clampDraftHeight(journalDraftContentHeight())) animateComposer();
					journalDraftContentHeight.set(raw);
					revealComposer(composerCaret.rect());
				});
				prop(__nsh_hv38, "onCaretMove", (event) => {
					composerCaret.place(event.bounds);
					revealComposer(composerCaret.rect());
				});
				prop(__nsh_hv38, "onSelectionChange", (range) => composerCaret.selection.set(range));
				prop(__nsh_hv38, "onCompositionChange", (event) => composerCaret.composing.set(event.composing));
				bindProp(__nsh_hv38, "onFocus", () => composerCaret.focus);
				bindProp(__nsh_hv38, "onBlur", () => composerCaret.blur);
				prop(__nsh_hv38, "onSubmit", (event) => send(event.text));
				prop(__nsh_hv38, "multiline", true);
				prop(__nsh_hv38, "submitBehavior", "submit");
				prop(__nsh_hv38, "caret", false);
				prop(__nsh_hv38, "placeholder", "Запись в дневник…");
				prop(__nsh_hv38, "accessibilityLabel", "Новая запись в дневник");
				prop(__nsh_hv38, "class", "min-w-0 w-full text-[16px]");
				bindProp(__nsh_hv38, "style", () => ({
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
				append(__nsh_hv37, __nsh_hv38);
				insert(__nsh_hv37, component(EditorCaret, {
					caret: composerCaret,
					get color() {
						return props.colors.accent;
					}
				}));
				append(__nsh_hv36, __nsh_hv37);
				append(__nsh_hv35, __nsh_hv36);
				insert(__nsh_hv35, [() => composerFadeTop() && (() => {
					const __nsh_hv39 = element("view");
					prop(__nsh_hv39, "class", "absolute left-0 right-0 top-0");
					bindProp(__nsh_hv39, "style", () => ({
						pointerEvents: "none",
						height: COMPOSER_FADE,
						backgroundImage: `linear-gradient(to bottom, ${props.colors.card}, ${colorAlpha(props.colors.card, 0)})`,
						zIndex: 2
					}));
					return __nsh_hv39;
				})(), () => composerFadeBottom() && (() => {
					const __nsh_hv40 = element("view");
					prop(__nsh_hv40, "class", "absolute left-0 right-0 bottom-0");
					bindProp(__nsh_hv40, "style", () => ({
						pointerEvents: "none",
						height: COMPOSER_FADE,
						backgroundImage: `linear-gradient(to bottom, ${colorAlpha(props.colors.card, 0)}, ${props.colors.card})`,
						zIndex: 2
					}));
					return __nsh_hv40;
				})()]);
				return __nsh_hv35;
			})(),
			() => props.recording() && (() => {
				const __nsh_hv41 = element("view");
				prop(__nsh_hv41, "class", "min-w-0 flex-1 flex-row items-center");
				prop(__nsh_hv41, "style", {
					paddingLeft: COMPOSER_PAD_X,
					gap: 8
				});
				const __nsh_hv42 = clone(__nsh_ht0$2);
				const __nsh_hv43 = element("text");
				prop(__nsh_hv43, "class", "text-[15px]");
				bindProp(__nsh_hv43, "style", () => ({
					color: props.colors.foreground,
					fontVariant: "tabular-nums"
				}));
				insert(__nsh_hv43, () => formatVoiceDuration(props.elapsed()));
				append(__nsh_hv41, __nsh_hv42);
				append(__nsh_hv41, __nsh_hv43);
				return __nsh_hv41;
			})(),
			() => journalDraft().trim() ? (() => {
				const __nsh_hv44 = element("view");
				prop(__nsh_hv44, "onPress", () => send(journalDraft()));
				prop(__nsh_hv44, "role", "button");
				prop(__nsh_hv44, "accessibilityLabel", "Отправить запись");
				prop(__nsh_hv44, "class", "shrink-0 items-center justify-center");
				bindProp(__nsh_hv44, "hoverStyle", () => ({ opacity: journalDraft().trim() ? .85 : .35 }));
				bindProp(__nsh_hv44, "activeStyle", () => ({ opacity: journalDraft().trim() ? .7 : .35 }));
				bindProp(__nsh_hv44, "style", () => ({
					width: COMPOSER_SEND,
					height: COMPOSER_SEND,
					borderRadius: composerCorners(composerExpanded(), scopeShown()).button,
					marginRight: COMPOSER_BUTTON_INSET,
					marginBottom: composerExpanded() ? COMPOSER_BUTTON_INSET : 0,
					backgroundColor: props.colors.accent,
					opacity: journalDraft().trim() ? 1 : .35,
					cursor: journalDraft().trim() ? "pointer" : "default"
				}));
				const __nsh_hv45 = element("text");
				prop(__nsh_hv45, "class", "text-[16px] font-semibold");
				bindProp(__nsh_hv45, "style", () => ({ color: accentMark(props.colors.accent) }));
				const __nsh_hv46 = text("↑");
				append(__nsh_hv45, __nsh_hv46);
				append(__nsh_hv44, __nsh_hv45);
				return __nsh_hv44;
			})() : props.recording() ? (() => {
				const __nsh_hv47 = element("view");
				prop(__nsh_hv47, "onPress", () => {
					animateComposer();
					props.onStopRecording();
				});
				prop(__nsh_hv47, "role", "button");
				prop(__nsh_hv47, "accessibilityLabel", "Остановить запись");
				prop(__nsh_hv47, "accessibilityState", { selected: true });
				prop(__nsh_hv47, "class", "shrink-0 items-center justify-center");
				prop(__nsh_hv47, "hoverStyle", { opacity: .85 });
				prop(__nsh_hv47, "activeStyle", { opacity: .7 });
				bindProp(__nsh_hv47, "style", () => ({
					width: COMPOSER_SEND,
					height: COMPOSER_SEND,
					borderRadius: composerCorners(composerExpanded(), scopeShown()).button,
					marginRight: COMPOSER_BUTTON_INSET,
					marginBottom: composerExpanded() ? COMPOSER_BUTTON_INSET : 0,
					backgroundColor: "#ff453a",
					cursor: "pointer"
				}));
				const __nsh_hv48 = clone(__nsh_ht1);
				append(__nsh_hv47, __nsh_hv48);
				return __nsh_hv47;
			})() : (() => {
				const __nsh_hv49 = element("view");
				prop(__nsh_hv49, "onPress", () => {
					animateComposer();
					props.onStartRecording();
				});
				prop(__nsh_hv49, "role", "button");
				prop(__nsh_hv49, "accessibilityLabel", "Записать голос");
				prop(__nsh_hv49, "class", "shrink-0 items-center justify-center");
				prop(__nsh_hv49, "hoverStyle", { opacity: .85 });
				prop(__nsh_hv49, "activeStyle", { opacity: .7 });
				bindProp(__nsh_hv49, "style", () => ({
					width: COMPOSER_SEND,
					height: COMPOSER_SEND,
					borderRadius: composerCorners(composerExpanded(), scopeShown()).button,
					marginRight: COMPOSER_BUTTON_INSET,
					marginBottom: composerExpanded() ? COMPOSER_BUTTON_INSET : 0,
					backgroundColor: props.colors.accent,
					cursor: "pointer"
				}));
				insert(__nsh_hv49, component(Glyph, {
					name: "mic",
					size: 17,
					get color() {
						return accentMark(props.colors.accent);
					}
				}));
				return __nsh_hv49;
			})()
		]);
		append(__nsh_hv28, __nsh_hv34);
		insert(__nsh_hv28, [
			() => scopeShown() && (() => {
				const __nsh_hv29 = element("view");
				prop(__nsh_hv29, "class", "relative w-full overflow-hidden");
				bindProp(__nsh_hv29, "style", () => ({
					height: scopeHeight(),
					opacity: scopeOpacity()
				}));
				const __nsh_hv30 = element("view");
				prop(__nsh_hv30, "class", "absolute left-0 right-0 top-0 bottom-0");
				insert(__nsh_hv30, component(VoiceLine, {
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
				append(__nsh_hv29, __nsh_hv30);
				return __nsh_hv29;
			})(),
			() => scopeShown() && (() => {
				const __nsh_hv31 = element("view");
				prop(__nsh_hv31, "class", "w-full");
				bindProp(__nsh_hv31, "style", () => ({
					height: scopeHeight() > .5 ? 1 : 0,
					backgroundColor: props.colors.border
				}));
				return __nsh_hv31;
			})(),
			() => props.voiceError() && (() => {
				const __nsh_hv32 = element("view");
				prop(__nsh_hv32, "class", "w-full");
				prop(__nsh_hv32, "style", {
					paddingLeft: COMPOSER_PAD_X,
					paddingRight: COMPOSER_PAD_X,
					paddingTop: 8
				});
				const __nsh_hv33 = element("text");
				prop(__nsh_hv33, "class", "text-[14px]");
				prop(__nsh_hv33, "style", { color: "#ff453a" });
				insert(__nsh_hv33, () => props.voiceError());
				append(__nsh_hv32, __nsh_hv33);
				return __nsh_hv32;
			})()
		], __nsh_hv34);
		append(__nsh_hv27, __nsh_hv28);
		append(__nsh_hv26, __nsh_hv27);
		append(__nsh_hv16, __nsh_hv17);
		append(__nsh_hv16, __nsh_hv26);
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
			flexBasis: narrow() ? "auto" : 0,
			gap: 4
		}));
		const __nsh_hv23 = element("text");
		bindProp(__nsh_hv23, "style", () => ({
			color: props.colors.foreground,
			fontSize: interfaceSize(),
			fontWeight: 500
		}));
		const __nsh_hv24 = text("Макет интерфейса");
		append(__nsh_hv23, __nsh_hv24);
		const __nsh_hv25 = element("text");
		bindProp(__nsh_hv25, "style", () => ({
			color: props.colors.muted,
			fontSize: interfaceSize() - 1,
			lineHeight: interfaceSize() + 5
		}));
		const __nsh_hv26 = text("Выберите стиль пространств — наборов кнопок в сайдбаре для каждого раздела.");
		append(__nsh_hv25, __nsh_hv26);
		append(__nsh_hv22, __nsh_hv23);
		append(__nsh_hv22, __nsh_hv25);
		const __nsh_hv27 = element("view");
		prop(__nsh_hv27, "class", "flex-row flex-wrap");
		bindProp(__nsh_hv27, "style", () => ({
			gap: 10,
			width: narrow() ? "100%" : 280
		}));
		insert(__nsh_hv27, () => choices.map(([mode, label]) => component(LayoutCard, {
			mode,
			label,
			get colors() {
				return props.colors;
			}
		})));
		append(__nsh_hv21, __nsh_hv22);
		append(__nsh_hv21, __nsh_hv27);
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
		id: "updates",
		label: "Обновления",
		icon: "download",
		hint: "Проверьте версию Atlas и выберите канал обновлений.",
		keywords: "версия пробные ночные сборки"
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
	const query = signal("");
	const width = signal(960);
	const rail = () => width() < 505;
	const compact = () => width() < 800;
	const colors = props.colors;
	const ink = (amount) => mixHex(colors().background, colors().foreground, amount);
	const matches = () => rail() ? sections : sections.filter((item) => [
		item.label,
		item.hint,
		item.keywords
	].join(" ").toLowerCase().replaceAll("ё", "е").includes(query().trim().toLowerCase().replaceAll("ё", "е")));
	const select = (item) => {
		content?.scrollTo({
			y: 0,
			animated: false
		});
		selected.set(item);
		query.set("");
	};
	const size = () => compact() ? 13 : interfaceSize();
	return (() => {
		const __nsh_hv0 = element("view");
		prop(__nsh_hv0, "class", "min-h-0 flex-1 items-center");
		prop(__nsh_hv0, "onLayout", (e) => width.set(e.bounds.size.width));
		const __nsh_hv1 = element("view");
		prop(__nsh_hv1, "class", "min-h-0 w-full flex-1 flex-row");
		bindProp(__nsh_hv1, "style", () => ({
			maxWidth: 1040,
			paddingHorizontal: rail() ? 6 : compact() ? 12 : 26,
			paddingTop: compact() ? 22 : 44,
			gap: rail() ? 6 : compact() ? 14 : 36
		}));
		const __nsh_hv2 = element("scroll");
		prop(__nsh_hv2, "scrollbar", false);
		bindProp(__nsh_hv2, "style", () => ({
			width: rail() ? 34 : compact() ? 158 : width() < 960 ? 192 : 230,
			flexShrink: 0
		}));
		const __nsh_hv3 = element("view");
		prop(__nsh_hv3, "role", "button");
		prop(__nsh_hv3, "accessibilityLabel", "Назад в приложение");
		bindProp(__nsh_hv3, "onPress", () => props.onBack);
		prop(__nsh_hv3, "class", "flex-row items-center rounded-md");
		bindProp(__nsh_hv3, "hoverStyle", () => ({ backgroundColor: ink(.06) }));
		prop(__nsh_hv3, "style", {
			height: 32,
			paddingHorizontal: 8,
			gap: 7,
			cursor: "pointer"
		});
		insert(__nsh_hv3, [component(Glyph, {
			name: "arrowLeft",
			size: 14,
			get color() {
				return colors().muted;
			}
		}), () => !rail() && (() => {
			const __nsh_hv4 = element("text");
			prop(__nsh_hv4, "class", "flex-1");
			bindProp(__nsh_hv4, "style", () => ({
				fontSize: size(),
				color: colors().muted
			}));
			insert(__nsh_hv4, () => compact() ? "Назад" : "Назад в приложение");
			return __nsh_hv4;
		})()]);
		const __nsh_hv7 = element("view");
		prop(__nsh_hv7, "style", { gap: 3 });
		insert(__nsh_hv7, [() => matches().map((item) => (() => {
			const __nsh_hv8 = element("view");
			prop(__nsh_hv8, "role", "button");
			bindProp(__nsh_hv8, "accessibilityLabel", () => item.label);
			bindProp(__nsh_hv8, "accessibilityState", () => ({ selected: selected().id === item.id }));
			prop(__nsh_hv8, "onPress", () => select(item));
			prop(__nsh_hv8, "class", "flex-row items-center rounded-md");
			bindProp(__nsh_hv8, "hoverStyle", () => ({ backgroundColor: ink(.08) }));
			bindProp(__nsh_hv8, "style", () => ({
				paddingHorizontal: 8,
				paddingVertical: 7,
				gap: 7,
				cursor: "pointer",
				backgroundColor: selected().id === item.id ? ink(.13) : "transparent"
			}));
			insert(__nsh_hv8, [component(Glyph, {
				get name() {
					return item.icon;
				},
				size: 15,
				get color() {
					return selected().id === item.id ? colors().foreground : colors().muted;
				}
			}), () => !rail() && (() => {
				const __nsh_hv9 = element("text");
				prop(__nsh_hv9, "class", "min-w-0 flex-1");
				bindProp(__nsh_hv9, "style", () => ({
					fontSize: size(),
					fontWeight: 500,
					color: selected().id === item.id ? colors().foreground : colors().muted
				}));
				insert(__nsh_hv9, () => item.label);
				return __nsh_hv9;
			})()]);
			return __nsh_hv8;
		})()), () => matches().length === 0 && (() => {
			const __nsh_hv10 = element("text");
			bindProp(__nsh_hv10, "style", () => ({
				fontSize: size(),
				color: colors().muted
			}));
			const __nsh_hv11 = text("Ничего не найдено");
			append(__nsh_hv10, __nsh_hv11);
			return __nsh_hv10;
		})()]);
		append(__nsh_hv2, __nsh_hv3);
		append(__nsh_hv2, __nsh_hv7);
		insert(__nsh_hv2, () => !rail() && (() => {
			const __nsh_hv5 = element("view");
			prop(__nsh_hv5, "class", "flex-row items-center");
			prop(__nsh_hv5, "style", {
				marginTop: 30,
				marginBottom: 12,
				gap: 7,
				paddingHorizontal: 8
			});
			const __nsh_hv6 = element("input");
			prop(__nsh_hv6, "class", "min-w-0 flex-1 h-8");
			bindProp(__nsh_hv6, "style", () => ({
				fontSize: size(),
				color: colors().foreground,
				placeholderColor: colors().muted
			}));
			prop(__nsh_hv6, "accessibilityLabel", "Поиск по настройкам");
			prop(__nsh_hv6, "placeholder", "Поиск");
			bindProp(__nsh_hv6, "value", () => query());
			prop(__nsh_hv6, "onChange", (event) => query.set(event.value));
			prop(__nsh_hv6, "onSubmit", () => {
				const first = matches()[0];
				if (first) select(first);
			});
			append(__nsh_hv5, __nsh_hv6);
			insert(__nsh_hv5, component(Glyph, {
				name: "search",
				size: 15,
				get color() {
					return colors().muted;
				}
			}), __nsh_hv6);
			return __nsh_hv5;
		})(), __nsh_hv7);
		const __nsh_hv12 = element("scroll");
		prop(__nsh_hv12, "ref", (node) => {
			content = node;
		});
		prop(__nsh_hv12, "class", "min-w-0 flex-1 pb-8");
		prop(__nsh_hv12, "scrollbar", false);
		const __nsh_hv13 = element("text");
		bindProp(__nsh_hv13, "style", () => ({
			color: colors().foreground,
			fontWeight: 600,
			fontSize: interfaceSize() + 3,
			lineHeight: 26
		}));
		insert(__nsh_hv13, () => selected().label);
		const __nsh_hv14 = element("text");
		bindProp(__nsh_hv14, "style", () => ({
			color: colors().muted,
			fontSize: interfaceSize() - 1,
			lineHeight: 21,
			marginTop: 6,
			marginBottom: 30
		}));
		insert(__nsh_hv14, () => selected().hint);
		append(__nsh_hv12, __nsh_hv13);
		append(__nsh_hv12, __nsh_hv14);
		insert(__nsh_hv12, [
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
		]);
		append(__nsh_hv1, __nsh_hv2);
		append(__nsh_hv1, __nsh_hv12);
		append(__nsh_hv0, __nsh_hv1);
		return __nsh_hv0;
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
					description: "Размер подписей, кнопок и боковой панели",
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
					"Размер того, что вы читаете и пишете",
					textSize
				], [
					"code",
					"Код в заметках",
					"Размер текста в блоках кода",
					codeSize
				]].map(([kind, label, description, size]) => SelectRow({
					id: `reading-${kind}`,
					colors: colors(),
					title: label,
					description,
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
//#region app-icon.ts
const appIcon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAi50lEQVR42uWbeZCl11nef+ecb7377b179hmNNBqNLBtZsjDGkilTBDBJwIzA7ElIUZWQCimSCpWqZKRK/sxGICSVolyEOIBncAiWYxsLY41NDDY2lmXNjDWLNNM908v0cvdvPUv++K7Gi2TJhJCkilvVXbe6763vnPe8512e53nhL/lL/Lm+7Zxw07dPPPGE+L+9+CeeeMIJAXBnGX+xL+ecOOuc+sQnPuE558T/L6fonBNnzpzxTp89q+DPti7vm30AIIUQBjB3/nH6+eDH37TR9JULvVB4upSi2ZBisjMUygtcqY3zfOtSgBSIwZSFUDpwGRn1ZsuRwkQXwteFKL3AQYb0fBdoJSCj8HxHlmE9JZqNmpjsjEQWgUy1TlWYf/TTk5EQIgP0nWWdPavOPf64Bdyf+wo456QQwgKc/uXnGz/1bXPvrFF+py/dA9hiGWzbEyIwznpSSDEaj/E9TzjrsOCcsyAETltnnRUWB8Y5B5RFjgWU8sFZYazFOuusMdXChMA5h3XOWYtIkokIg0AY40BYXRpblJpBmttbvUn57GYvefpX/2TyNB/6mQTgzJkz8sknn7T/2wY4e9apxx8X5pF/9en4X7/rxM/N1uTfbtfVkdl2nSwdk4zHTNdZuZPns7a6yvzCHL4fYowjScbEtRrOgXAWh8MYEFLS7w+QEqIowmiDsRZtDEZrJskET3lY63BOkEzGpHlKLQpRyiMvSsqyQEiFEIrCCnb7Kau3h1evbgx/5X0vzv57zj1enD59Wp07d878mQ1w1jn1uBDmqWc3Tt27VP/1Q4vNN9k8ZWNj3bQ7XTcYjESWZSIMAyGEQFvLoN+n1WwyGo1ZXl5hPBlTFjlBGJAmGVmWkWUFRVGAEJS6QDiBc6B1iZQS5fsEvo+1FmMsSinKUpNMRkjlURQpYRiSJDnWWSTCaV06z/edQAg/8NXO2PAnl2595vKG/fFP/trPXTl9+qw6d+7xVzWC+kZuf0oI+7tfXHvk/pXmx44uNI+mk5FOkhSpPJXnuVTKk0WRC6WkUJ4v0jQVjXpd1OsNkee58H1PDAcDsbfXE6PhUBRFKZRSIgxDUavVRbPZEmBFFMei1WwJ5SmhlBLWWpEkiej3+2I0HApPKSEEwvd9MZlMhKek0FoLY4zwlBJaa6E8T2qtpXHIsihstx7oQwudg5Px3unuib/y8afe99MbZ86ckefPn3ev6wHOOQm4D/zpxsG3HOl8NtLjhdu3b+swCr12p0vge0wmCc5ZxuMxYRiitSHPElrtDlJKVldXGY/HtNttwjCiXq8jXr7P1uGcI89ztLGMhiOCwKNeb1BqjbEWZy2j0Yg8zciynNFkiLGWOIqpxdH0eTnKq84vSVOcc/h+AEgmowFh5GuhAu8Pn1u7eXkzfPiT7/sHm+KJJwRfFxPkq94LASfno1/d340XAP3S1S94H//AL3Pluc/ihGQ0HrDX6xEEAUJInHMoL2B17Sa3bt2kVqvR6XRpt9t0ux2UUhhjKHXl1nlRkqY5T31ol7NPjbl+4yaFLrHWURQFWZphjSGu12i0mgRBgDWWfr8/jRsSpCDLMoqyJI5joijC8zwoB4xunGfzpWe9VrOpHzqxtH+5PvgPQgh35lX2Kr/u9JUQwp7/cu+vHlrsvnPY72nlB57LR+R7q2RZ9fCy0HeCnu/7WKfZ2NggiiKOHr2Lffv2YYwhyzKUUjjnEFLeiexgGQxyNjcd/UmL8dgxGQ/xPK9akKAKiFozHAyQUlFvNJiZmSFNM9Y3thDSo9Xu4JwjyzIEDiEEt1avMNq9yb6lOUqtvVYt0McPtP/aO3/qn3zXk08+aU+fPqteqw5wAN2g+Pki6bnbt7dFo9Hk5IPvZPHgvQS1NrfWVqnV62it8T2Pja0NBv0ei0tLLK+ssLV5G2s1S0uLbG1uoY1BCHEnU1TBrcQYy/33zjO/uI/haIM8zzHGYJ2rThgYjcYUZUEc1UiyBM/3CaMYrTU727eJ44hGvUGWZ9OsMKY1fxA/aqJah8nSFAHi8HLXXVvb/ofA7508ecG9qge8nO9/+3O3TrRj/1sDz2N+YV4ZUxJEMXedeIB2q8vW1m0G/QGddofVtTXytGB5ZT/dbof1m7foNOt0Wm3iOEb5HuPJCCEEOFBSVqcsJc4JZuohS90axmmEkFNvAa0tSvkURYExZhqsJEVR4Ps+UkKz2WA4GtHv96hFMWmSAJJme5aZxSMkmcZag7FOep6kU1dvf+T0L9z15JNP2jNnzshXGOCZZ56RAHPKvn15fsZLs8zs7uxQlpoyL9jYuMVoPGJ5eRljDJcuXaLdbrOybwVjDVlWMDc7y7UdzV5iwRmazRbj4ZgwDJBSUpQFvd4eW1vb4BxSeARKYY3h5s2b7O3uokuDwIEzaF3i+z5JkiCANE1JkgREVUd0OzMIAb1Bj2arWaXWvMRag+8prLE4jIjC2K4szgWxSt9R7fUr+35FKSxM9sbxsM/u3h7PP3+RJJnw5oceQnk+vhK0Ox3yvCDPM5xzeIFH2S+px3WCwCctJjTiEGeh3W4z6PfZ2NgkSRKsdSjlEYchk1IhqOKCdJIojDDGsLO7R56lIBxhEBPHNUbjEWWZ43kBnuehlCBLM5T0qiAsLKPxCE/5FGWOH8Uo6eFcicMhlXSdRkxD6jd+wyD42GOPWQCdZ0eccywuLInNzU0uXbpEGAbEcY0gCLh8+TLWao7ddZSNzQ0mowm+8nHOUWrLAwfr7OtGaOvY3NigyHPKsmRlZYXllWXmFxbodLsgFBaJsQ4hBTOzM8zOzTE7O0en00GXmqLM6fV38ZRCSb+KIUZjjcP3AtI8wVgLTjIZJxRFQRRFYCx5niMQKKEoSyvCIMST4nC1V+yrZQEHYKyZaTQqqwspaLaalEWB73kkaUqr1aLZrNPr9Tl+13GuXr0GwuF5Cq01Qvrs7e2xtrZKFIXcdfz4NAY4nLUYozHW4JzDWYGdFiNlqcnzAl0U6FJTq9Vp1JvgYHdvl1KXSCHQpcEaS6EzsizFOnenHjFlibUWpSROOEqj0cZQFhlSCYSwMwBPPPmke4UBpKh6aoeLB/0+1loxHA7Z3d2lVquTpRlJliJkFaS0Mezs7nDvvSfY3evR6/ep12Nurd8kSVKOHj1Ct1ulKakUw/GYIAyQQgAOKwxOCpwA46Y9QKmx1pLnBdZCkiZ4QUCz2STNJqRJgpSS4WiI1pp2p4uSHu12ByEEfhCQ5TkIkFJUMIFweEEgrC4JfS+eZln39TFATD1AWKNVEIZI5fF973oXk8kEgDTLwDniOKbZaCKERAiBsZojRw6xs73LpUsv0O40abfbWOsAiTGamZkum1tbdDodrHVoY3FOYaTCTL3DmsoIWmucoAqaRYl1Dqzh6OHD9Pp9drb3UEGAEIqyKAkCH+cgCMLKC8uSIs8RQlbBUig8T1Kv15BCqK9stXojv8b/OSNKY4Tv+QghqNVqNBoN+oMBe/1danFMu1UFwSDwUUqipKRRryE9iXVw88WSj3/4EtdefIm8zJBSEMURnlRkSVJVddaBExgEGkmuNfn05IqiQEl5Z0XCOlb27efybsD1YQNbXVMQAilUVWMAAkFZlnieR1EUCFX93/d8iqygKDW+khL+mXyNQuiicPa7xNraGru9HjjHwsI86XjE/pX91Gs1BoMhjWYdYwzGaDzPZ3tnjzzP8ETM00+9wFy8gB1orF3l2NFjhCqg0WyyenONRr3FeDLCuga5g9wKtDZs374NSIaDPq12B6MNUkiWVpZ4blvwqatjRFLyzuMthnsbRLPzVW9hqgrQ9z3yQpPlOUp5YB1RFJIVBVqXOGvxff+1S2G4LbBOdme6iGnVNhwOybOcwA9Is5x2u4mn5LRV9UjTlNFoxMH9h7h6/SL3n1ziDQcPs6QOs3cl4tqL19je2abf61OWhk63w/79KyAlpRXk04UtLy9TrzdwQK/XI8tT9u9b4aW0Rs+b575T9/DtD8yzuXaNZrNNmRd3qssKXnHEcR3P86jVaxhjGAz7pOkEqRT1eh2cex0DPPoYRZEzHI5otVrcd99JrANjLC+99BLj0Yjt7Z3q/svqLm1vbzM3O0etFrO0uMRG9ie09luO3bNAiwOsfsnj4sULLCzMc/jQQdI0AQRGG1InyBxY58iLCifotLu0W20O7FvhYl9yS7Q5eHCWb9lnWfv8U+zs7lKvVTVHqUukVFWfIasq0lMeg16fNE0ptaHVatNpt/B8j1fDC7/WAOefwVpNvV5jfn4erTWekuxbWWHfvn0Mh0PW19e5fv1GhdpMEsIwpF6vMRwOeejND3Lq1Ek+c/NDDOgzs9ihJo+S9w+ysXWLMIoYJ9md8jZHkAtZGSCrAJMgCDh8cD+raY01N0Nrts2hes4XP/p+bu/scPK++6rr5vt4nkIqgTGGyWRCmkxAwMzsLLVaAzdtkAIvxGiL1vb1rgAIpGg06kwmIzY2N0nSFGsttVrMgYMHOHz4MLVaxPrGBtdXVwkCH2sNYRgyGg55x2OPcuLE3XzsC79Bv9xh5WAXTx3j6uWYra11lPSq0lZKjAVtHUp6TCYTpJQsLMxyYUdxkyXmFmY5GqV84jffy62NTR577DGUqk7cAUIqijJHCPA9n3arQ73RQHkenW6X2W4Xo0tu79xmOBqiPAFnnnhtAyCF6/f7TCYputR02i2azUYFY+GoN2Nm52ZZWlwkDgP6/R6XL19me3sb5ftMkgkPP/QQtWbEZ1/4bbTsMb/cZlIe54vPR5R5wmDQxzpJ7qAESmdJ05RjRw/yhXXBhcksUbfNiXbBFz74X7lw4QJvecsj+KqK6mVZMh6PUBKiMGKm26XRaGKsoSwKrLVYq/F8n7heZ2Z2lpm5WbzAhydfxwBWV51Zd2YGIQRhGFOUJcYajDbkaY4uNdvbtyuvOHCQpaUlkjTlxRdfZH19k8uXL/Mjj/8Qd91zlD96/v2MJtvML7fpmeM8f7lBHPiEkU+BYJBr5heXOHH3XXzpluSFyQJht8uxRsqzH/wN1tbX+d53vYssTcnyvPLGeo3uzAy1WgOBQ5uSMPTxQx/P8wh8D9/3CYKAyWQMOHypCJR6PV7gHoFDRFHMZDK5k1eNMThrcUhAoHXJeDxhbm6ONM2mUXwJow0bG5vs7Ozg+R5vefhhkiThyy/+dw4efTdLy/M8e/Ew0eotWvUCJxS5tpQ64mbe5I/3ZumsdHlgLuXy7/0mV65c4bF3vANrLVmaEsc1Go0aQlSpE8D3Apx1qEDdAfiM1ggEUnp4UlUZDYe1TsIzEr7SC7yiG3QCrDGUepo/p7m2Kkyqyr3IC4q8QEkPYyzOVrW87/lEUcyRI0eJoohrV69x9113Mxp+jq2b/wNq7+Tue/fx+auO/nDEwr6Qdi3iD66usFcoFg7NcHdnwNonz/HCC5d55K3fikAy2+3SbjZwQqI8HykkvlelPxdU1y4Iw6nrmypOiKo8kkpVuGWpcUbAo8D512SGJBZDkedYa3CuKk+lklhnq67PFET1ECs01gLO4pzF2IKimNBoNvF9x8FDS2Rpxv333cv2ziZzs1t87rrk7ntWeGmjSVyDUjgWjx3EjUrunt3jlL3ER27d4NG3PsThQ/uRSiEQ5KWrjCxg2rbgqIKoMAZT5F/hKIwBpaosIQVKSjQOqYR4XWpMAJ7yAYnvBzgEaZKzeyshGxiUUyjlIVWN6y8laOsojcAKhRUWJ+sU1pCVI3LjsAi0aeCH93JlY8LGuGRfw3LPIUWGIxWadtuxsj/i5obl7DXF/MM/xnWTc31HI4RDCQg8DyUcFBrhDEoYFOCcAS/GjnOUsPhSUI4S8t4O99xzvEKglCIIApDWffXpv6oBrNZsbW5ye2e3cnVTsH1Nc/lTPQ51F2nXaygvwHo+xglKK8mFT4KgVD6FUKRGMDIw1oKJFaTGkmuH9AO6HVW1xFQtq/IceILclrjOMhfLWYzVhL4lUBbfc0QeNAJo+SWxbwmEIfIMobL4WJQ1SFvilwXSagb9AWmvx5cvfZnuXIUt+L6PUgpYcK9hgGVngSCMiOOYOIro9/fY2N5isXOE4weW6S41sJ7AIrAWSgEFggxFgaAwkGhHaiHFkVsHKEaTktFkxPyBWURNUjqL8EF6AqcEhXDsa2r8dMAot9Rjn9AH3wNfWAJpaPiOSFkkJQqLcpbAaSQGITROlCgF9VaNnTzFr/k06g0CL8AP/GlcuC1ewwAbwgkn4lpMPa+TTCYcO3acz37+T7mmL3F9vY6+aSlNSVmUSKHwfFXdU6HQxmE1eH5AEIRIWZ32YDjk7nuO8tY3388fXh4S1+8GYaskPAUvVKgoezf4dnOVL335Il/+8gvUGzHGaHBgja1wRMmUX3w54Al85eFw6LKgyEuyvGBpcYFHvue7KUtNFEVYYzHavY4HnOwJnBXWaIzWJElCp9Ph3d//A1y5eo3BYIAxlsl4zPb2Dvv3r0yZHii1xhrL7s4uUeTTajeYTCaMxylF2cOUAzb2DBvDmMW2Y2bOJxEGIcHzJdKDntfh2W3Idm8xP99mfqZLt9OlVqtxe2eHIs+Z6c5gnQUHWhscjtFwQKvdxrmqVZZCsH//foIgJEtTECEV84zk0ZPidbKAmlrXVsxLUaCt4djRYxWs5QAs29s7zMzOUhYlWpspFKUYj0b0BwOElKRpShjF3HP8EFdvGJ5+toVrzLHob+ONR2wHB5mpKRb0TS5tW+KlI1yon+LEPYZvW7J0ZucZD4fU63WOHDtCp9MmDGKyrOonrHXkWc7m1gbz8/NVJjIWYy1lkVHkGcY4PM/HaodA8OB4Q3z+NYOgNXeaFTfF6qxz5OmowvSsw/d9sixld2enAjaswWhLXqZkacZgOKbVahGFMUsLs7xwLeP5m0s02osstwbsD7/E1lAyKRdRns/i6Cpz21usGslD9x3ky1ccuxf/gO++13D3yfu5cf0G2ztbWK2J4pgoqlWtrTMk6XgKlhqsNSBkVc1O1++UQMlpkST06zRDxZKwthSVAQS+H5BmGc4aitLSzyqKS+sSIQVZlmOMZTAY0OvvkWU59VqDudk5rLEszHfY2lZcXp2nFi/zrXdbovxj/It//k8Z9AdIAZmRXLh6nd967y/CZ8+S7Wxx7NgC4v538KkXR1x47ovMzc9x8t576XQ79Ho9rl9/ieFwQBQF+L5Ht9tGeR5KeYyGI5Ty8IMAsHfK3wozECJNe+JVDOC+ygMQLwsVPClJkhSsY1w6NmwT6wSF1mhjWV+/Ra+/h/IUzWaLMIzI8oI0nbCw0CFLW6yvz9OtLXJiRTPe/jC///RTvO3bHkNKMEVJ5CnybMIPnP4h9HCTtd/9j4SjXe4/uoy79218+sU9Ll+6SKfTIQxDjhw5woED+yjLgtW1NXp7PeqNOo1GHQd86cIFEBCGAULKCi02Fckika+DB+ybEc4a4aYGsA76vT55qWmFguP1hOGoz8bm5pTWDgjDkCAIybOcPMsYT8bMzs3gzBxrL7XoxkscX3bsbj7FB37nN3nTAw/yhgdOEYQRtrREElrNOivLy3z/D/4gs2HJ+kd+Hdu7zfFDi8T3v41LtxO+9NxzeL5PWRTEUczhI0doNJsoX9Hr9bi9uYkxJY+85SGiyGc8mZAkCcYaJuNxxRF4Cu47+TrdIE5kRc54VHVR1mrG4wmDwYDVl64x7A+oxzU6nQ7dbpfRcEiWpmhryPOC5eV5hJnnxoUGNZY4uM+x3f8YH/293+GRh9/KzNwsSnpVZSZAItBFSRAGFEXOj/z4TyKzPV740K/hJz3uObKIuPtb+ORzL3Hxi89Tb1RAR17kDEcj9u3bz8ryPlqdFnt7u4yGA/Z6fYyu8Mo4qtHqtAnjGCdfBxI7BBjjyNOMsiwpihKpFP1BBTG1Wl06rS5KVrIVISUWS384IEtzlpcXaEQrbF2u03CL7FsouXn7Y/zOU+/noQcfZmFhljAMUZ6H1iVKgJJgjCH0Q+IoYnP9Bt/zru8l273FCx/5Ley4z5EDS8QnHuLzV25y5fJloiiit7tDo1Yj8P0qUIuApZX9rOyvrsfG+gbJJCEKI4IgoCgyBMhitCe+oQFMPhS4ilZKs5RJOgHhmEzG+F6ALjR5kd/hBfMspxbXKfMcbTJ0EfLF84ZYz3PoLlgdP837/9t/4Y0PvJlGo85oNECXJVleCSCmigGkUkzGY0bDITdW11BK8Xd+9u+R7m7w2bPvww2HvOG+o7TvexOf+dPnub25RZrmzMzOYo1BCceztzSJjbE6Y2l+nk6ng5CCK1df4Nq1KwgcvlLAlW/sAfsP7KcsS7Iso16LmenM0Kg1cMayvX0baw1ZNiHPM9LJ5A5O0O50yLKEW+sbbN3StBcsG8V5PviRD/Dgmx5mpttFCEmnM0MYBJRleaf1FsLhjKU/6OP5AYtL+wjDEGtKfvg976Hsb/LcR87SdBn3nzyG8CTXrl1ldnYOiagqQGt48EiTpl8ihE+a5XiBz6GDhzlw4ABRGNLrDbHGcRfHv3EzdHPtJrgFWq02g/6QJJlQFAULi4vs7u5irEZrU8nThEQ5D2cdQkga9RZf/OJnILzEhz+Xsdu/xYNvepBWuzOF0yAwIXGtRhz57I5BCu5oh1rtNs1WCzkes337NguLi3gC/ubf+inO/tY5zv27f0m702Z38xYPv+E9hFFIUVQcgFIBvigZ6gyER2/QZ3l5mTxNUUqxsrKCEB5XXlyTl9LnvvEVuAmglAjCgCCKsM4hKhCIVqtFkmV4nl/14UaTJgl5njOZjJhMJhw/foLBZJXhZItTp95ApzuD0RoEFWE5zcdGl1U5i50KISEvCvK8IAxDsiwnnaQ4B0oJfuwnf4y7jx1huHObt7/9UXZ390jTFKU8kiSlLAuSNMMYy97eLu1Wi7IokEpQlgWj8ZgsS3HWsbyw8GrN0PRvO9paY00ySRhPJlMiU2KNwfN9ijxHIgjCgDwvkK4SLRRlSaPZQgrF29/+HYyGA4rSTBdRCRWCIKgQnOmGrRUV58C0KaJifjWWIIoYjIZ0ZlpoU7FG995zD4899nbCsML5Lly8yPLSMn7go8uSwPcrhRmOMIoQ0z35AfhCkE4SnHMurJ103zgNXt3UZalzYw2+51V6Hm1Is4y8yKq0Nx5R5CWBV/XXclpsOGtwzpJOhQvWOoajEWma4CsPT3mVQadEKDislGhX3WPnLNY5jHW0Wi0QMBwMWVtdI89zFhYXKsI0L5BSsbS4xPr6TdIkwfMqYcRwMKDdaRNFIWVZ0uv32NvbI88yZrozyMAvzl9/Rr9aDHBV7XzOFOV3JohKjyOEwPM9HIY0y/GVR71RZ9gf0Gq1yLKcMPApta50P8bidKUNbtZrlGVAoQtKozFJgu8HBL5DBhW2XwCZrZ7uqYpfSCZjUgmj0ZA8y1hZXiKq1bC2arikkCTphEa9xv6Vfdxa36A7M8Nef492u12Jq4YjRsMRs/NzxFGN1bUbSCGRSg04f167CjlzX+MBP3j2tAIYJemGEJIoDJ01Bl1WFg+DsCoulEe9Xmdvb4+4FqGNQfk+AlEJJJREO3BI4lpEu90ijmIQjizP6A8HJFOeP3eCzDq0NuztbNPb61UepCQLC4tTqqsSSzk7jRc4lKg6zVqjwfLKEjduXK+e4Rxbt7dJkpRmo4knKy9eWFhwpdZ4sAFw7uzZV4qkTl44KQC2tofP9fsjJ4RzSkmyLGPQH97prvK8YmK6nTZbm5uV+1qLLjUIgdUlWfcorruC0wVMZSr1WoNut8vC/HxFtJQl2jm0rGjyWr3O/PwcS0tLxHENb0qADEejCogtSwSyKrnzjFqtRpKk7O7uceLECUajIbUoZrbbJQx8tNH0+j3ysqDRaDjfDzCOZwEuXLggXmGAixfvcwA3tyfPXLu+LpSUUhuDkJIojtHWYW2F/kZxjEXQbneYjCYkkwRj7B0hZKfcpVaOGCcZ49GYnanaTFYxFWchSXNKXKVQkKpii0tNnqeUhcZoS7vVYTgaTWFuxWAwZDQa0m536PX6DAcDGo06fuBz6tQpev0ezkG7O8vC4iKNZoN+b4/xeCRv396mNObjAPfdd98rFCKcO/e4BcSlYv5TixcvX7/n6NIhgbBSSlmmQ7bWXkDGc+w7dJTxeFLdKSnpzs4yHA4ZTYY0Gg2iKMLlI3IEQRhR6pK8zPF8bwpxS7ROsU5QGkfgSZwvcbbSGzhX0e5Ga+JajUk6YXdnD2MMcRzTbndYW7sJTjA7N0+v3yNNcuK4xr79B9i4eZ1Ln79Ec/YAJ9/4EL7n2/FoKHqD8WVPH/pj55x4ef7hFSKpRx89o26e+/n0xvbwF5+9cFX4nrDGOMx4Fde7RM0rcU4hrMNYW/UC1lKv16nVahRFwWQyxiHRxoAUBH7Agf378X1vKpsB6wTZYItOZNnfMkRMQEyRqGpAAicEUlbJrN/v0+l0SNOUzY1Nms0m3ZluVV9IhRCwu7NLs9Ul66/zpU9/kNsvPYvvBfh+YC1SCOn9myeffLx44okn1Ff3/19Dlt24cd5x5ow8kn7fF1avPP39B5dnlmZnZ82F5y/I9twiB44/SJJUQYppMYSrmhk/8KnFNRyC4XCEnqI3YRBgqdLfywZrttqsXn+B0ZU/ZP3zv08x3OXkffdXoIUQSCkJfI+iKMnzjN3dXfI8r/RJzQZQwVzj8QQH1XNdpVQbThJ2t3c5dPcbmVs+rLMs8W5t7n6hU3/g7548Oe++foLkFWzhmcceE//5F/9G6S29+dObt176iUMr3fDUt7zF+I1lmWbl1E2nBY2xWFf9KCGRCHwvQHoKPwgoi4JSl1hjpgv0pqpuxdGjx9hZv0Ey2OVt3/4ojXqzKoutIU1SkmTMcDiY6owFc3NzxFFEqTVRFJOmKePxmCgMqdVirHPosmR+cYVTb36UqNHVazeue4VmaP3mu3743Y9sPvbMM+L8V0nkXtUA58+fd6dPn1af+vD7Nlzjri/cvLX6A4szraDTbutSa2GNEVpXOCFT2vFlstJRqUmkEkRRhFIVOalLTZHnd7S/RVGJJ1utNivL+xBCMB6PyIt8CniWBEFIFEZ0u13q9QbDYaU5LsuSIAjI0hTf92k3m4zGI6RU+L6HktJZbUySJl5auuEodX/9Jx//ns+ePXtW/eypU/abmhi5ePGiO336tPqfv//bl/PasU9cev7i28tsMr8w2xb1esN4StmXJXIOhyerYkhJDycqXaAxDmMrpXgcRdTqdWr1+tQD/CrQGY2UHlFcI4pj6rUGjUaLdruNA4q8wPc94rjGeFwhUMYY4qiS1Y5HI+r1OlYIpzxlQt93u7s78uKly3K7N/m8lsG7f+Yn3v1HZ8+eVY8//uojM689NXb6tOLcOXP0nf+4Xax/+h8tz9R/+v5771o8euQAnXYTKSWep6alr0VKhXMWISoJrJRTNbCo4CilFJ5SeH6A50msqbQInh9gbXU4SoD0fNI0JQpDfL+aSUjShDzPmOl2kUKSZhnaaLIkJarXuXL1Guu31tnZG6zG9e6vSD37b3/pl/5+/lqb/+YmR8+ckS+PmSw/+J65Nr3vnZuJvmNxtvmGRq2+GIZBy/f8QAiUdRYlFdZOMVgnBLJqKSvtHwIEUgpXDThIXPUhnLM4h6PS9Uz5X+GEwE2/U6lOpRCVjrg0xpgyL/Sg1xvcGk+y51Dy6ZmVN3303H/6hcH/kbG5r/7c6dOn5deOnwl+9Ed/tqUaXjNPdZTnSeB7nii1dlIqRxBMofbiazFHTwmpzTQQBVjPCAAplePOR4s7vz3Pt1/HW4iqefEKoV1OLR198L3vHX3tuN9Z9fg3OTj5Z541fvTRR73Tp0+r/9+GoE+fPq2m6/ozjc7+eed/xZkzZ/6fzRBXw9OCv4iT/kvz+l8oD6052fG8iQAAAABJRU5ErkJggg==";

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
		note: "Atlas ставит новую версию сам: скачивает, проверяет подпись и заменяет приложение при выходе.",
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
					description: "Ночные сборки: новые возможности раньше, но ошибки возможны.",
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
				description: "Если Atlas закрылся с ошибкой при запуске: заголовок сбоя и журнал за последний час уходят сами. Пути и адреса вырезаны, как и в ручном отчёте.",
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
		})()
	];
}
function TrainingsPageHeader(props) {
	const colors = props.colors;
	const hasData = props.workouts.length > 0;
	return [(() => {
		const __nsh_hv31 = element("view");
		prop(__nsh_hv31, "style", { gap: 4 });
		const __nsh_hv32 = element("text");
		prop(__nsh_hv32, "class", "text-[26px] font-semibold");
		bindProp(__nsh_hv32, "style", () => ({ color: colors.foreground }));
		const __nsh_hv33 = text("Тренировки");
		append(__nsh_hv32, __nsh_hv33);
		const __nsh_hv34 = element("text");
		prop(__nsh_hv34, "class", "text-[13px]");
		bindProp(__nsh_hv34, "style", () => ({ color: colors.muted }));
		insert(__nsh_hv34, () => hasData ? `${props.workouts.length} тренировок из Hevy` : "Данные появятся здесь после импорта из Hevy");
		append(__nsh_hv31, __nsh_hv32);
		append(__nsh_hv31, __nsh_hv34);
		return __nsh_hv31;
	})(), () => !hasData && !props.error() && (() => {
		const __nsh_hv35 = element("view");
		bindProp(__nsh_hv35, "style", () => ({
			...CARD,
			borderColor: colors.border,
			backgroundColor: colors.card
		}));
		const __nsh_hv36 = element("text");
		prop(__nsh_hv36, "class", "text-[13px]");
		bindProp(__nsh_hv36, "style", () => ({ color: colors.muted }));
		const __nsh_hv37 = text("Пока пусто. Импортируйте тренировки коннектором Hevy — они появятся здесь.");
		append(__nsh_hv36, __nsh_hv37);
		append(__nsh_hv35, __nsh_hv36);
		return __nsh_hv35;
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
	const changeRoute = (target) => {
		if (!isRoute(target)) return;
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
		const __nsh_hv9 = element("view");
		prop(__nsh_hv9, "class", "relative h-full w-full");
		prop(__nsh_hv9, "onMouseUp", (event) => {
			if (event.button === "back") walkHistory(-1);
			if (event.button === "forward") walkHistory(1);
		});
		bindProp(__nsh_hv9, "style", () => ({ backgroundColor: shell ? shellFill(snapshot().colors) : snapshot().colors.background }));
		const __nsh_hv10 = element("view");
		prop(__nsh_hv10, "class", "relative h-full w-full flex-row");
		const __nsh_hv11 = element("view");
		prop(__nsh_hv11, "class", "absolute inset-0");
		prop(__nsh_hv11, "style", {
			zIndex: 0,
			pointerEvents: "box-none"
		});
		insert(__nsh_hv11, [
			() => shell && !benchPanel() && currentLayout() === "rail" && (() => {
				const __nsh_hv12 = element("view");
				prop(__nsh_hv12, "class", "absolute top-0 bottom-0");
				prop(__nsh_hv12, "style", {
					left: 0,
					width: 52,
					paddingTop: 48,
					pointerEvents: "auto"
				});
				insert(__nsh_hv12, component(NavigationRail, {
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
				return __nsh_hv12;
			})(),
			() => shell && !benchPanel() && sidebarInset() > 0 && (() => {
				const __nsh_hv13 = element("view");
				prop(__nsh_hv13, "class", "absolute top-0 bottom-0 overflow-hidden");
				bindProp(__nsh_hv13, "accessibilityElementsHidden", () => !sidebarVisible());
				bindProp(__nsh_hv13, "style", () => ({
					left: railOffset(),
					width: sidebarRestingWidth(),
					pointerEvents: sidebarVisible() ? "auto" : "none"
				}));
				const __nsh_hv14 = element("view");
				prop(__nsh_hv14, "class", "relative box-border h-full");
				prop(__nsh_hv14, "onPressDown", () => askEngine("window.drag"));
				bindProp(__nsh_hv14, "style", () => ({
					width: sidebarRestingWidth(),
					paddingTop: 48 + 8,
					paddingBottom: 8,
					paddingLeft: 8,
					paddingRight: shell ? 0 : 8,
					backgroundColor: shellFill(snapshot().colors)
				}));
				const __nsh_hv27 = element("view");
				prop(__nsh_hv27, "class", "mt-auto flex-row items-center");
				prop(__nsh_hv27, "style", {
					gap: 4,
					paddingLeft: 10,
					paddingBottom: 2,
					pointerEvents: "box-none"
				});
				insert(__nsh_hv27, [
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
				append(__nsh_hv14, __nsh_hv27);
				insert(__nsh_hv14, [() => currentLayout() === "spaces" && (() => {
					const __nsh_hv15 = element("view");
					prop(__nsh_hv15, "class", "flex-col");
					bindProp(__nsh_hv15, "style", () => ({
						gap: 8,
						paddingBottom: 12,
						marginBottom: 4,
						borderBottomWidth: 1,
						borderBottomColor: colorAlpha(snapshot().colors.border, .4)
					}));
					insert(__nsh_hv15, () => chunkSpaceRows(railItems.filter((item) => offersRoute(item.id))).map((row) => (() => {
						const __nsh_hv16 = element("view");
						bindProp(__nsh_hv16, "key", () => row[0].id);
						prop(__nsh_hv16, "class", "flex-row");
						prop(__nsh_hv16, "style", { gap: 8 });
						insert(__nsh_hv16, () => row.map((item) => {
							const active = railSection() === item.id;
							const face = tabTileGradient(item.id, snapshot().colors, dark());
							const ink = dark() ? "#ffffff" : colorAlpha("#ffffff", .95);
							return (() => {
								const __nsh_hv17 = element("view");
								bindProp(__nsh_hv17, "key", () => item.id);
								prop(__nsh_hv17, "onPress", () => selectRailSection(item.id));
								prop(__nsh_hv17, "role", "button");
								bindProp(__nsh_hv17, "accessibilityLabel", () => item.label);
								prop(__nsh_hv17, "accessibilityState", { selected: active });
								prop(__nsh_hv17, "desktop", { windowDrag: false });
								prop(__nsh_hv17, "class", "items-center justify-center");
								prop(__nsh_hv17, "hoverStyle", { opacity: .85 });
								bindProp(__nsh_hv17, "style", () => ({
									flex: 1,
									height: 36,
									borderRadius: 8,
									backgroundImage: `linear-gradient(180deg, ${face.top} 0%, ${face.bottom} 100%)`,
									borderWidth: 2,
									borderColor: active ? snapshot().colors.accent : "transparent",
									cursor: "pointer",
									opacity: active ? 1 : .55
								}));
								insert(__nsh_hv17, component(Glyph, {
									get name() {
										return item.icon;
									},
									size: 18,
									color: ink
								}));
								return __nsh_hv17;
							})();
						}));
						return __nsh_hv16;
					})()));
					return __nsh_hv15;
				})(), () => railSection() === "trainings" ? (() => {
					const __nsh_hv18 = element("view");
					prop(__nsh_hv18, "style", { gap: 1 });
					insert(__nsh_hv18, () => TRAININGS_SUBPAGES.map((sub) => component(SidebarRow, {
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
					return __nsh_hv18;
				})() : railSection() === "notes" ? (() => {
					const __nsh_hv19 = element("view");
					prop(__nsh_hv19, "style", { gap: 1 });
					insert(__nsh_hv19, [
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
							const __nsh_hv20 = element("view");
							prop(__nsh_hv20, "style", {
								gap: 1,
								marginTop: 10
							});
							const __nsh_hv21 = element("text");
							prop(__nsh_hv21, "class", "mb-1 text-[12px] font-medium");
							bindProp(__nsh_hv21, "style", () => ({
								color: snapshot().colors.muted,
								paddingLeft: 10
							}));
							const __nsh_hv22 = text("Недавние");
							append(__nsh_hv21, __nsh_hv22);
							append(__nsh_hv20, __nsh_hv21);
							insert(__nsh_hv20, () => recentNotes().map((note) => {
								const id = String(note.id);
								const open = route() === "notes" && openNoteId() === id;
								return (() => {
									const __nsh_hv23 = element("view");
									prop(__nsh_hv23, "key", id);
									prop(__nsh_hv23, "onPress", () => openRecentEntry({
										kind: "note",
										id,
										title: note.title
									}));
									prop(__nsh_hv23, "role", "button");
									bindProp(__nsh_hv23, "accessibilityLabel", () => noteLabel(note.title));
									prop(__nsh_hv23, "accessibilityState", { selected: open });
									prop(__nsh_hv23, "desktop", { windowDrag: false });
									prop(__nsh_hv23, "class", "justify-center");
									bindProp(__nsh_hv23, "hoverStyle", () => ({ backgroundColor: colorAlpha(snapshot().colors.muted, .1) }));
									bindProp(__nsh_hv23, "style", () => ({
										height: 26,
										paddingLeft: 10,
										paddingRight: 10,
										borderRadius: 6,
										backgroundColor: open ? colorAlpha(snapshot().colors.muted, .14) : "transparent",
										cursor: "pointer"
									}));
									const __nsh_hv24 = element("text");
									bindProp(__nsh_hv24, "style", () => ({
										color: open ? snapshot().colors.foreground : snapshot().colors.muted,
										fontSize: 13,
										overflow: "hidden"
									}));
									insert(__nsh_hv24, () => noteLabel(note.title));
									append(__nsh_hv23, __nsh_hv24);
									return __nsh_hv23;
								})();
							}));
							return __nsh_hv20;
						})()
					]);
					return __nsh_hv19;
				})() : railSection() === "tasks" ? (() => {
					const __nsh_hv25 = element("view");
					prop(__nsh_hv25, "style", { gap: 1 });
					insert(__nsh_hv25, component(SidebarRow, {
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
					return __nsh_hv25;
				})() : (() => {
					const __nsh_hv26 = element("view");
					prop(__nsh_hv26, "style", { gap: 1 });
					insert(__nsh_hv26, component(SidebarRow, {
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
					return __nsh_hv26;
				})()], __nsh_hv27);
				append(__nsh_hv13, __nsh_hv14);
				return __nsh_hv13;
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
		const __nsh_hv28 = element("view");
		prop(__nsh_hv28, "testID", "page");
		prop(__nsh_hv28, "class", "relative min-h-0 min-w-0 flex-1");
		prop(__nsh_hv28, "onLayout", (event) => {
			pageLeft.set(event.bounds.origin.x);
			pageWidth.set(event.bounds.size.width);
		});
		bindProp(__nsh_hv28, "style", () => ({ ...shell ? {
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
		const __nsh_hv29 = element("view");
		prop(__nsh_hv29, "class", "min-h-0 min-w-0 flex-col");
		prop(__nsh_hv29, "style", { flex: 1 });
		insert(__nsh_hv29, [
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
				const __nsh_hv30 = element("view");
				prop(__nsh_hv30, "class", "min-h-0 flex-1");
				insert(__nsh_hv30, [component(TaskPage, {}), () => shell && (() => {
					const __nsh_hv31 = element("view");
					prop(__nsh_hv31, "onPress", openNewTask);
					prop(__nsh_hv31, "role", "button");
					prop(__nsh_hv31, "accessibilityLabel", "Новая задача");
					prop(__nsh_hv31, "class", "absolute items-center justify-center rounded-full");
					prop(__nsh_hv31, "hoverStyle", { opacity: .85 });
					bindProp(__nsh_hv31, "style", () => ({
						right: 16,
						bottom: 16,
						width: 32,
						height: 32,
						backgroundColor: snapshot().colors.foreground,
						cursor: "pointer"
					}));
					insert(__nsh_hv31, component(Glyph, {
						name: "plus",
						size: 16,
						get color() {
							return snapshot().colors.background;
						}
					}));
					return __nsh_hv31;
				})()]);
				return __nsh_hv30;
			})(),
			() => !benchPanel() && route() === "games" && (() => {
				const __nsh_hv32 = element("view");
				prop(__nsh_hv32, "class", "min-h-0 flex-1");
				insert(__nsh_hv32, component(GamesLibrary, {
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
				return __nsh_hv32;
			})(),
			() => !benchPanel() && route() === "trainings" && (() => {
				const __nsh_hv33 = element("scroll");
				prop(__nsh_hv33, "class", "min-h-0 flex-1 px-7 pt-4 pb-8");
				bindProp(__nsh_hv33, "style", () => ({ backgroundColor: snapshot().colors.background }));
				const __nsh_hv34 = element("view");
				prop(__nsh_hv34, "class", "mx-auto w-full");
				prop(__nsh_hv34, "style", {
					maxWidth: 860,
					gap: 18
				});
				insert(__nsh_hv34, [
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
				append(__nsh_hv33, __nsh_hv34);
				insert(__nsh_hv33, component(EngineBanner, {
					message: trainingsError,
					onRetry: retryEngine,
					get colors() {
						return snapshot().colors;
					},
					retryLabel: "Повторить загрузку тренировок"
				}), __nsh_hv34);
				return __nsh_hv33;
			})(),
			() => !benchPanel() && route() === "settings" && (() => {
				const __nsh_hv35 = element("view");
				prop(__nsh_hv35, "class", "min-h-0 flex-1");
				insert(__nsh_hv35, component(SettingsPage, { onBack: () => historyTarget(-1) >= 0 ? walkHistory(-1) : changeRoute("journal") }));
				return __nsh_hv35;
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
		append(__nsh_hv28, __nsh_hv29);
		insert(__nsh_hv28, [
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
						const __nsh_hv36 = element("view");
						prop(__nsh_hv36, "class", "flex-row items-center justify-end");
						prop(__nsh_hv36, "style", { gap: 8 });
						insert(__nsh_hv36, [component(ModalGhost, {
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
						return __nsh_hv36;
					})();
				},
				get children() {
					return (() => {
						const __nsh_hv37 = element("input");
						bindProp(__nsh_hv37, "value", () => newTaskTitle());
						prop(__nsh_hv37, "onChange", (e) => newTaskTitle.set(e.value));
						prop(__nsh_hv37, "onSubmit", (event) => {
							createTodo(event.text);
							addTaskOpen.set(false);
						});
						prop(__nsh_hv37, "placeholder", "Название задачи");
						prop(__nsh_hv37, "accessibilityLabel", "Название задачи");
						prop(__nsh_hv37, "class", "h-10 rounded-lg px-3 text-[15px]");
						bindProp(__nsh_hv37, "style", () => ({
							backgroundColor: snapshot().colors.background,
							color: snapshot().colors.foreground
						}));
						return __nsh_hv37;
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
		append(__nsh_hv10, __nsh_hv11);
		append(__nsh_hv10, __nsh_hv28);
		append(__nsh_hv9, __nsh_hv10);
		insert(__nsh_hv9, component(Bridge, {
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
		}), __nsh_hv10);
		insert(__nsh_hv9, () => shell && component(SidebarEdge, {
			dimmed: dialogOpen,
			onCollapse: collapseSidebar
		}));
		return __nsh_hv9;
	})();
}
mount(App);

//#endregion