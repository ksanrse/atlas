import { expect, test } from "nsh/test";
import {
  AHEAD_MS,
  forgetAhead,
  HOVER_MS,
  hoverRow,
  leaveRow,
  readAhead,
  readBody,
} from "./note-ahead";
import { bindBodyReader, receiveNoteBody, type BodyAnswer } from "./note-body";

/// A note read before it is opened: one reading for both, and never an old one.

const asks: { id: string; request: number }[] = [];
function start() {
  asks.length = 0;
  forgetAhead();
  bindBodyReader((id, request) => asks.push({ id, request }));
}
const answer = (at: number, more: Partial<BodyAnswer> = {}) => {
  const ask = asks[at]!;
  receiveNoteBody({
    ...ask,
    note: { id: ask.id, version: `v${at}` } as BodyAnswer["note"],
    ...more,
  });
};
function opened(id: string) {
  const got: (string | undefined)[] = [];
  readBody(id, ({ note, failed }) =>
    got.push(failed ? "failed" : (note?.version ?? "none")),
  );
  return got;
}
const ids = () => asks.map((ask) => ask.id).join("");
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("read ahead: an answer already here is taken at once", () => {
  start();
  readAhead("a");
  answer(0);
  expect(opened("a")).toEqual(["v0"]);
  expect(ids()).toEqual("a");
  // It is taken once: the next opening reads again.
  expect(opened("a")).toEqual([]);
  expect(ids()).toEqual("aa");
});

test("read ahead: an opening joins the reading on its way", () => {
  start();
  readAhead("a");
  const got = opened("a");
  expect(got).toEqual([]);
  answer(0);
  expect(got).toEqual(["v0"]);
  expect(ids()).toEqual("a");
});

test("read ahead: another note's reading is not taken", () => {
  start();
  readAhead("a");
  answer(0);
  const got = opened("b");
  expect(ids()).toEqual("ab");
  answer(1);
  expect(got).toEqual(["v1"]);
});

test("read ahead: after word of the note it is read again", () => {
  start();
  for (const answered of [true, false]) {
    asks.length = 0;
    readAhead("a");
    if (answered) answer(0);
    forgetAhead("b");
    forgetAhead("a");
    const got = opened("a");
    expect(ids()).toEqual("aa");
    if (!answered) answer(0);
    expect(got).toEqual([]);
    answer(1);
    expect(got).toEqual(["v1"]);
  }
});

test("read ahead: an old reading is not used", () => {
  start();
  const now = Date.now;
  let later = 0;
  Date.now = () => now() + later;
  try {
    readAhead("a");
    answer(0);
    later = AHEAD_MS + 1;
    expect(opened("a")).toEqual([]);
    expect(ids()).toEqual("aa");
  } finally {
    Date.now = now;
  }
});

test("read ahead: a failure is not kept for the opening", () => {
  start();
  readAhead("a");
  answer(0, { note: null, failed: true });
  readAhead("b");
  answer(1, { note: null });
  expect(opened("b")).toEqual([]);
  expect(ids()).toEqual("abb");
});

test("read ahead: only a pointer that stays on the row reads", async () => {
  start();
  hoverRow("a");
  hoverRow("b");
  leaveRow();
  await pause(HOVER_MS * 2);
  expect(ids()).toEqual("");
  hoverRow("c");
  await pause(HOVER_MS * 2);
  expect(ids()).toEqual("c");
  // The press that follows asks for nothing more.
  readAhead("c");
  expect(ids()).toEqual("c");
});
