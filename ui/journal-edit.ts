// The one inline editor of the journal: which entry it holds and what is typed.
import { signal } from "nsh";
import { createLinkedText } from "./journal-links";

export const editingJournalId = signal<string | null>(null);
export const editingJournal = createLinkedText();
// What the entry said when the editor opened, or was last stored.
let storedText = "";
// Which stored entry that text belongs to. A list read while the editor is open
// does not move it: the person has not seen the newer text.
let storedVersion: string | undefined;
// Why the open edit was refused. Lists go on being read without an error, so it
// is kept here, apart from the storage's own message.
const conflict = signal<string | null>(null);

/// The refusal of the edit that is open now, for as long as it is open.
export function journalEditConflict() {
  return editingJournalId() ? conflict() : null;
}

/// An answer to an editor that has been closed or opened anew says nothing.
export function refuseJournalUpdate(
  id: string,
  version: string,
  message: string,
) {
  if (editingJournalId() !== id || (storedVersion ?? "") !== version) return;
  conflict.set(message);
}

/// Opens the editor, unless another entry's editor holds text that is not
/// stored: that one stays, and `false` says so.
export function openJournalEditor(id: string, text: string, version?: string) {
  if (editingJournalId() && editingJournal.raw() !== storedText) return false;
  storedText = text;
  storedVersion = version;
  conflict.set(null);
  editingJournalId.set(id);
  editingJournal.set(text);
  return true;
}

/// The version the edit was opened on; the write is refused over any other.
export function editedJournalVersion() {
  return storedVersion;
}

/// The edit is stored: its editor may close, unless the text has moved on.
export function confirmJournalUpdate(
  id: string,
  text: string,
  version?: string,
) {
  if (editingJournalId() !== id) return;
  storedText = text;
  storedVersion = version;
  conflict.set(null);
  if (editingJournal.raw() === text) editingJournalId.set(null);
}
