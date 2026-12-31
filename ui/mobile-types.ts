import { computed, signal, Storage } from "nsh";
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

const TYPES_KEY = "mundus.atlas.mobile.types.v1";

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

export const enabledTypes = signal<MobileContentType[]>([...DEFAULT_ENABLED]);

let loaded = false;

export const visibleTabs = computed<MobileTab[]>(() => {
  const active = new Set(enabledTypes());
  const contentTabs = MOBILE_TYPES.filter((item) => active.has(item.id)).map(
    (item) => ({
      id: item.id as MobileTabId,
      label: item.label,
      glyph: item.glyph,
    }),
  );
  return [
    ...contentTabs,
    { id: "settings", label: "Настройки", glyph: "settings" },
  ];
});

export function isTypeEnabled(id: MobileContentType): boolean {
  return enabledTypes().includes(id);
}

export function toggleMobileType(id: MobileContentType) {
  const current = enabledTypes();
  if (current.includes(id)) {
    if (current.length <= 1) return;
    enabledTypes.set(current.filter((item) => item !== id));
  } else {
    const next = MOBILE_TYPES.map((item) => item.id).filter(
      (candidate) => candidate === id || current.includes(candidate),
    );
    enabledTypes.set(next);
  }
  if (loaded) {
    void Storage.setItem(TYPES_KEY, JSON.stringify(enabledTypes()));
  }
}

export function initMobileTypes() {
  void Storage.getItem(TYPES_KEY).then((raw) => {
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is MobileContentType =>
            MOBILE_TYPES.some((item) => item.id === id),
          );
          if (valid.length > 0) enabledTypes.set(valid);
        }
      } catch {
        /* ignore malformed preference */
      }
    }
    loaded = true;
  });
}
