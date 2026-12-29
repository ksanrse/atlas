import { cleanup, signal, untracked } from "nsh";

/// How many things are drawn over the page and take the pointer.
const count = signal(0);

/// The native graph and its legend take the mouse before nsh does, so they
/// let go of it while this holds.
export const overlayOpen = () => count() > 0;

/// Called in the body of what is drawn over the page: it counts until that
/// body is disposed.
export function useOverlay() {
  const add = (by: number) => count.set(untracked(count) + by);
  add(1);
  cleanup(() => add(-1));
}

/// The same for a popover's popup, which is nsh's own element.
export function CoversPage() {
  useOverlay();
  return null;
}
