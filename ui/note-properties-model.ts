// A note's properties: each one has a key that never changes, and a label
// looked up by the interface language. Russian is the only language so far.
import { signal, Storage } from "nsh";
import type { NoteRow } from "./state";

export type Language = "ru";
export const LANGUAGE: Language = "ru";

export const NOTE_PROPERTY_KEYS = ["type", "createdAt", "updatedAt"] as const;
export type NotePropertyKey = (typeof NOTE_PROPERTY_KEYS)[number];

/// The names of the properties and of the values that are keys themselves.
const LABELS: Record<
  Language,
  Record<NotePropertyKey | "core.note", string>
> = {
  ru: {
    type: "Тип",
    createdAt: "Создана",
    updatedAt: "Изменена",
    "core.note": "Заметка",
  },
};

export const propertyLabel = (key: keyof (typeof LABELS)[Language]) =>
  LABELS[LANGUAGE][key];

/// How each language writes a date.
export type DateFormats = Record<Language, (iso: string) => string>;

/// When each note was last stored in this session: the screen's own copy of a
/// note keeps the stamp it was loaded with until the library is read again.
const savedAt = signal<Record<string, string>>({});

export function noteSaved(id: string, at = new Date().toISOString()) {
  savedAt.set({ ...savedAt(), [id]: at });
}

export function propertyValue(
  key: NotePropertyKey,
  note: Pick<NoteRow, "id" | "createdAt" | "updatedAt">,
  dates: DateFormats,
): string {
  if (key === "type") return propertyLabel("core.note");
  let iso = note[key];
  const saved = savedAt()[note.id];
  if (key === "updatedAt" && saved && saved > iso) iso = saved;
  return dates[LANGUAGE](iso) || "—";
}

/// How the properties stand under the title: one after another in a line, or
/// a row each with its name.
export type PropertyView = "line" | "list";
const VIEW_KEY = "mundus.atlas.notes.properties.v1";

export const propertyView = signal<PropertyView>("line");
let viewChosen = false;
void Storage.getItem(VIEW_KEY).then((stored) => {
  // A choice made meanwhile is the newer one.
  if (stored === "list" && !viewChosen) propertyView.set(stored);
});

export function setPropertyView(view: PropertyView) {
  viewChosen = true;
  propertyView.set(view);
  void Storage.setItem(VIEW_KEY, view);
}
