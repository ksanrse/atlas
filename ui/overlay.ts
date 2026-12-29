import { cleanup, signal, untracked } from "nsh";
import type { ViewRef } from "nsh";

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

export type Rect = { x: number; y: number; width: number; height: number };

/// The box of the one card that floats over a page without being a window: the
/// page stays in use around it.
export const floating = signal<Rect | null>(null);

/// Where a view is on the surface, asked again on each of its layouts.
export function useBox(tell: (box: Rect) => void) {
  let node: ViewRef | undefined;
  return {
    ref: (next: ViewRef) => (node = next),
    onLayout: () =>
      void node?.measure().then((box) => {
        if (box) tell({ ...box.pagePosition, ...box.bounds.size });
      }),
  };
}

/// Called in the body of the floating card; spread the result on its view.
export function useFloating() {
  let gone = false;
  cleanup(() => {
    gone = true;
    floating.set(null);
  });
  // A measurement may answer after the card has left.
  return useBox((box) => gone || floating.set(box));
}
