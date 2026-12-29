// The text of a note, asked for when the note is opened. The library names the
// notes; what a note says comes from the host, one note at a time.
import { computed, signal } from "nsh";
import type { NoteBody } from "./state";

/// What stands on the note's page. An editor exists in `ready` and nowhere
/// else, so nothing but a text that was read can be saved, and only over the
/// version it was read from.
export type NotePage =
  | { at: "loading" | "failed"; id: string }
  | { at: "ready"; id: string; version: string };

export const notePage = signal<NotePage | null>(null);

/// The version of the text on the note's page; `null` while there is none.
export function readyVersion(id: string | null): string | null {
  const page = notePage();
  return page?.at === "ready" && page.id === id ? page.version : null;
}

/// Why the page has no text to show, if it has none.
export const pageWait = computed(() => {
  const page = notePage();
  return page && page.at !== "ready" ? page.at : null;
});

/// The host's answer. No note and no failure: there is no such note.
export type BodyAnswer = {
  id: string;
  request: number;
  note: NoteBody | null;
  failed?: boolean;
};
type Reader = (id: string, request: number) => void;

let read: Reader = () => {};
let requests = 0;
const waiting = new Map<number, (answer: BodyAnswer) => void>();

export const bindBodyReader = (next: Reader) => {
  read = next;
};

/// Asks for a note. An asker that has moved on lets the answer pass.
export function askBody(id: string, then: (answer: BodyAnswer) => void) {
  requests += 1;
  waiting.set(requests, then);
  read(id, requests);
}

export function receiveNoteBody(answer: BodyAnswer) {
  const then = waiting.get(answer.request);
  waiting.delete(answer.request);
  then?.(answer);
}
