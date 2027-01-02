import { computed, signal, Storage } from "nsh";
import { isOfficialMobileBuild } from "./mobile-build";
import navigation from "./navigation.json";
import type { GlyphName } from "./icons";

export type MobileContentType = "journal" | "notes" | "tasks";
export type MobileTabId = MobileContentType | "settings";

export type MobileTab = {
  id: MobileTabId;
  label: string;
  glyph: GlyphName;
};

export type MobileTypeInfo = {
  id: MobileContentType;
  label: string;
  glyph: GlyphName;
  devOnly: boolean;
};

export const TYPES_KEY = "mundus.atlas.mobile.types.v1";

/// Supported content types on a phone, derived from desktop's `navigation.json`
/// so experimental (`devOnly`) sections stay hidden until explicitly enabled.
const PHONE_GLYPHS: Record<MobileContentType, GlyphName> = {
  journal: "journal",
  notes: "note",
  tasks: "check",
};

const PHONE_IDS = new Set<string>(["journal", "notes", "tasks"]);

export const MOBILE_TYPES: MobileTypeInfo[] = navigation
  .filter((item) => !item.footer && PHONE_IDS.has(item.id))
  .map((item) => ({
    id: item.id as MobileContentType,
    label: item.label,
    glyph: PHONE_GLYPHS[item.id as MobileContentType],
    devOnly: Boolean(item.devOnly),
  }));

const DEFAULT_ENABLED: MobileContentType[] = MOBILE_TYPES.filter(
  (item) => !item.devOnly,
).map((item) => item.id);

export function allowedMobileTypes(
  official = isOfficialMobileBuild(),
): MobileTypeInfo[] {
  return official ? MOBILE_TYPES.filter((item) => !item.devOnly) : MOBILE_TYPES;
}

export const availableTypes = computed<MobileTypeInfo[]>(() =>
  allowedMobileTypes(),
);

export function sanitizeEnabledTypes(
  raw: unknown,
  official = isOfficialMobileBuild(),
): MobileContentType[] {
  const allowed = allowedMobileTypes(official);
  if (Array.isArray(raw)) {
    const valid = allowed
      .map((item) => item.id)
      .filter((id) => raw.includes(id));
    if (valid.length > 0) return valid;
  }
  return [...DEFAULT_ENABLED];
}

export const enabledTypes = signal<MobileContentType[]>([...DEFAULT_ENABLED]);

export const effectiveEnabledTypes = computed<MobileContentType[]>(() => {
  const allowed = availableTypes();
  const active = new Set(enabledTypes());
  const filtered = allowed
    .map((item) => item.id)
    .filter((id) => active.has(id));
  return filtered.length > 0 ? filtered : [...DEFAULT_ENABLED];
});

let loaded = false;

export const visibleTabs = computed<MobileTab[]>(() => {
  const active = new Set(effectiveEnabledTypes());
  const contentTabs = availableTypes()
    .filter((item) => active.has(item.id))
    .map((item) => ({
      id: item.id as MobileTabId,
      label: item.label,
      glyph: item.glyph,
    }));
  return [
    ...contentTabs,
    { id: "settings", label: "Настройки", glyph: "settings" },
  ];
});

export function isTypeEnabled(id: MobileContentType): boolean {
  return effectiveEnabledTypes().includes(id);
}

export function toggleMobileType(id: MobileContentType) {
  const allowed = availableTypes();
  if (!allowed.some((item) => item.id === id)) return;
  const current = effectiveEnabledTypes();
  if (current.includes(id)) {
    if (current.length <= 1) return;
    enabledTypes.set(current.filter((item) => item !== id));
  } else {
    const next = allowed
      .map((item) => item.id)
      .filter((candidate) => candidate === id || current.includes(candidate));
    enabledTypes.set(next);
  }
  if (loaded) {
    void Storage.setItem(TYPES_KEY, JSON.stringify(enabledTypes()));
  }
}

export async function initMobileTypes(): Promise<void> {
  const raw = await Storage.getItem(TYPES_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      enabledTypes.set(sanitizeEnabledTypes(parsed));
    } catch {
      enabledTypes.set([...DEFAULT_ENABLED]);
    }
  } else {
    enabledTypes.set([...DEFAULT_ENABLED]);
  }
  loaded = true;
}
