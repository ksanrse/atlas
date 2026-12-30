import { host, mount } from "nsh";
import { Shell } from "./shell";
import type { Core } from "./core";
import { TestGraphSurface } from "./test-graph-surface";

/// Test entry: the same Shell, with the core talking to NSH's host, which the
/// test plays. The production native.ts does not get imported here.
const queued: unknown[][] = [];
const waiting: ((batch: unknown[]) => void)[] = [];

host.on("event", (payload) => {
  const event = payload as { name?: unknown; data?: unknown } | null;
  if (!event || typeof event.name !== "string") return;
  const batch = [[event.name, event.data ?? null]];
  const resolve = waiting.shift();
  if (resolve) resolve(batch);
  else queued.push(batch);
});

const core: Core = {
  start: async () => host.params.atlas ?? null,
  nextEvents: () => {
    const batch = queued.shift();
    if (batch) return Promise.resolve(batch);
    return new Promise<unknown[]>((resolve) => waiting.push(resolve));
  },
  command: (name, args) => host.post("command", { name, args }),
  graphInput: (event) =>
    host.post("command", { name: "graph.input", args: event }),
};

function TestApp() {
  return <Shell core={core} graphSurface={TestGraphSurface} />;
}

mount(TestApp);
