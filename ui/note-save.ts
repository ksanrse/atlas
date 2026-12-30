// The texts of notes that are not stored yet: the one on its way to the Engine
// and those kept back. Nothing leaves this list until the Engine has stored it
// or the person has said to drop it.
import { computed, signal, untracked } from "nsh";
import type { NoteRow } from "./state";

export type NoteDraft = {
  id: string;
  title: string;
  /// What the Engine is sent, and the same page as the editor writes it.
  doc: unknown;
  body: string;
  /// What the editor was opened on: the write is refused over any other.
  version: string;
};

/// Somebody else wrote the note first. `theirs` is what it says now, and
/// nothing when they deleted it.
export type NoteTrouble = { theirs: NoteRow | null };
export type KeptDraft = NoteDraft & { trouble: NoteTrouble | null };

const sending = signal<NoteDraft | null>(null);
const kept = signal<KeptDraft[]>([]);
let send: (draft: NoteDraft) => void = () => {};

export const bindNoteSender = (next: (draft: NoteDraft) => void) => {
  send = next;
};

export const hasUnsavedDrafts = computed(
  () => sending() !== null || kept().length > 0,
);

const keptDraft = (id: string) =>
  kept().find((draft) => draft.id === id) ?? null;

/// Whether this very draft is still the one on its way: not given up, and not
/// sent anew, since it was handed to the sender.
export const isSending = (draft: NoteDraft) => untracked(sending) === draft;

/// The newest unsaved text of a note, if it has one.
export function unsavedDraft(id: string): NoteDraft | null {
  const away = sending();
  return keptDraft(id) ?? (away?.id === id ? away : null);
}

/// A draft the Engine refused over somebody else's change: the named note's, or
/// with no note named the first there is.
export function troubledDraft(id: string | null): KeptDraft | null {
  return (
    kept().find((draft) => draft.trouble && (!id || draft.id === id)) ?? null
  );
}

export function dropDraft(id: string) {
  if (keptDraft(id)) kept.set(kept().filter((draft) => draft.id !== id));
}

function keep(draft: NoteDraft, trouble: NoteTrouble | null) {
  kept.set([
    ...kept().filter((other) => other.id !== draft.id),
    { ...draft, trouble },
  ]);
}

/// Sends the draft now, or keeps it: one save is under way at a time, and a
/// note somebody else changed waits for the person's word.
export function submitDraft(from: NoteDraft) {
  const { id, title, doc, body, version } = from;
  const draft: NoteDraft = { id, title, doc, body, version };
  const trouble = keptDraft(draft.id)?.trouble ?? null;
  if (trouble || sending()) {
    keep(draft, trouble);
    return;
  }
  dropDraft(draft.id);
  sending.set(draft);
  send(draft);
}

/// Sends what is kept and has nobody else's change against it.
export function sendKeptDrafts() {
  if (sending()) return;
  const next = kept().find((draft) => !draft.trouble);
  if (next) submitDraft(next);
}

/// The Engine stored the draft it was sent. What was typed since goes out over
/// the version that save made.
export function draftStored(id: string, version: string): NoteDraft | null {
  const stored = sending();
  if (!stored || stored.id !== id) return null;
  sending.set(null);
  const newer = keptDraft(id);
  if (newer) keep({ ...newer, version }, newer.trouble);
  return stored;
}

/// The draft did not reach the Engine: it is kept, unless a newer one is.
export function draftFailed(id: string | null) {
  const away = sending();
  if (!away || (id && away.id !== id)) return;
  sending.set(null);
  if (!keptDraft(away.id)) keep(away, null);
}

/// The Engine refused the draft: from here on this note is not sent by itself.
export function draftRefused(id: string, theirs: NoteRow | null) {
  const away = sending();
  const draft = unsavedDraft(id);
  if (away?.id === id) sending.set(null);
  if (draft) keep(draft, { theirs });
}

/// The library was read again: a refused draft is told what its note says now.
export function refreshTroubles(library: readonly NoteRow[]) {
  if (!kept().some((draft) => draft.trouble)) return;
  kept.set(
    kept().map((draft) =>
      draft.trouble
        ? {
            ...draft,
            trouble: {
              theirs: library.find((note) => note.id === draft.id) ?? null,
            },
          }
        : draft,
    ),
  );
}
