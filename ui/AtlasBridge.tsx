import type { Core } from "./core";

/// A command to the Rust side: the name and its JSON arguments, or null.
export function atlasCommand(core: Core, name: string, args?: unknown): void {
  try {
    core.command(name, args ?? null);
  } catch {
    /* The preview host has no Rust side. */
  }
}

/// Starts the bridge once: the start promise gives the first snapshot, then
/// each `nextEvents` batch carries `[name, data]` pairs until the queue ends.
/// An empty batch means there is no core; the loop stops there.
export function startAtlas(
  core: Core,
  onSnapshot: (snapshot: unknown) => void,
  onEvent: (name: string, data: any) => void,
  onSettled?: (hadSnapshot: boolean) => void,
): () => void {
  let alive = true;
  void (async () => {
    let first: unknown = null;
    try {
      first = await core.start();
    } catch {
      if (alive) onSettled?.(false);
      return;
    }
    if (!alive) return;
    const hadSnapshot = first !== null && first !== undefined;
    if (hadSnapshot) onSnapshot(first);
    onSettled?.(hadSnapshot);
    for (;;) {
      let batch: unknown;
      try {
        batch = await core.nextEvents();
      } catch {
        break;
      }
      if (!alive || !Array.isArray(batch) || batch.length === 0) break;
      for (const item of batch) {
        if (!alive) break;
        if (Array.isArray(item) && typeof item[0] === "string") {
          onEvent(item[0], item[1]);
        }
      }
    }
  })();
  return () => {
    alive = false;
  };
}
