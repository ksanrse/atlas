import { expect, test } from "nsh/test";
import { fallback, isSnapshot } from "./state";

/// A snapshot shaped exactly like the host's `host.params.atlas`
/// (`src/nsh_bridge.rs`): every field the Rust side sends. `colors` carries
/// `sidebar` — without it `isSnapshot` rejects the whole snapshot and the app
/// boots on the preview fallback («Сегодня» instead of the journal).
function hostSnapshot() {
  return {
    ...fallback,
    route: "journal",
    title: "Дневник",
    todos: [],
    journalEntries: [],
    home: { today: 2 },
    storage: { state: "loading", message: null },
    version: "0.0.4",
    commit: "abcdef",
    commitTime: "2026-12-13T00:00:00Z",
    devPages: false,
    appearanceEditable: true,
    report: { crashReports: true },
    demo: false,
  };
}

test("the host's snapshot passes the guard, journal route included", () => {
  const snapshot = hostSnapshot();
  expect(isSnapshot(snapshot)).toBe(true);
  if (isSnapshot(snapshot)) expect(snapshot.route).toBe("journal");
});

test("colors without sidebar are rejected, not half-read", () => {
  const snapshot = hostSnapshot();
  const { sidebar, ...colors } = snapshot.colors;
  expect(isSnapshot({ ...snapshot, colors })).toBe(false);
});
