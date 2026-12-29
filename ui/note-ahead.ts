// A note read before it is opened: the pointer resting on its row, and the
// button going down on it, come well before the press that opens the note. One
// note at a time, and only for the moment: what was read may have been changed
// since, so it is not used after a few seconds, nor after word of the note.
import { askBody, type BodyAnswer } from "./note-body";

/// Long enough for rows going by under the pointer not to be read.
export const HOVER_MS = 60;
/// How old an answer an opening may take, from when it was asked for.
export const AHEAD_MS = 3000;

type Ahead = {
  id: string;
  asked: number;
  answer?: BodyAnswer;
  then?: (answer: BodyAnswer) => void;
};
let ahead: Ahead | null = null;
let hover: ReturnType<typeof setTimeout> | null = null;

const freshFor = (id: string) =>
  ahead?.id === id && Date.now() - ahead.asked < AHEAD_MS ? ahead : null;

export function readAhead(id: string) {
  leaveRow();
  if (freshFor(id)) return;
  const mine: Ahead = { id, asked: Date.now() };
  ahead = mine;
  askBody(id, (answer) => {
    mine.answer = answer;
    if (mine.then) mine.then(answer);
    // Only a text is worth keeping: anything else is asked for again.
    else if (!answer.note && ahead === mine) ahead = null;
  });
}

export function hoverRow(id: string) {
  leaveRow();
  hover = setTimeout(() => readAhead(id), HOVER_MS);
}

export function leaveRow() {
  if (hover) clearTimeout(hover);
  hover = null;
}

/// The note `id` was changed, or may have been; with no id, any of them.
export function forgetAhead(id?: string) {
  if (id === undefined || ahead?.id === id) ahead = null;
}

/// Reads a note to open it, or takes what is read already or on its way.
export function readBody(id: string, then: (answer: BodyAnswer) => void) {
  leaveRow();
  const mine = freshFor(id);
  ahead = null;
  if (!mine) askBody(id, then);
  else if (mine.answer) then(mine.answer);
  else mine.then = then;
}
