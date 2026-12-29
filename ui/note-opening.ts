// The way from a pressed row to its text. The page that is up stays while the
// text is read, so a quick answer changes one page for the next with no blank
// one between them; a slow one gives way to a page that says it is waiting.
import { batch, signal } from "nsh";
import { readBody } from "./note-ahead";
import type { NoteBody, NoteRow } from "./state";

export const HOLD_MS = 100;

type Faces = {
  show(note: NoteBody): void;
  wait(row: NoteRow, at: "loading" | "failed"): void;
  gone(): void;
};

/// The note on its way to the page while another page is still up. It is the
/// open one for everybody but that page.
export const opening = signal<NoteRow | null>(null);
/// The opening whose answer counts. One left for another note has none.
let current: { timer: ReturnType<typeof setTimeout> } | null = null;

export function cancelOpening() {
  if (current) clearTimeout(current.timer);
  current = null;
  opening.set(null);
}

export function openBody(row: NoteRow, faces: Faces) {
  cancelOpening();
  const mine = {
    timer: setTimeout(
      () =>
        batch(() => {
          opening.set(null);
          faces.wait(row, "loading");
        }),
      HOLD_MS,
    ),
  };
  current = mine;
  opening.set(row);
  readBody(row.id, ({ note, failed }) => {
    if (current !== mine) return;
    batch(() => {
      cancelOpening();
      if (note) faces.show(note);
      else if (failed) faces.wait(row, "failed");
      else faces.gone();
    });
  });
}
