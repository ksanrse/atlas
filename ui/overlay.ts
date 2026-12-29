import { cleanup, effect, signal, untracked } from "nsh";
import type { ViewRef } from "nsh";

/// How many things are drawn over the whole page and take the pointer.
const count = signal(0);

/// The native graph takes the mouse before nsh does, so it lets go of it while
/// this holds.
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

/// What floats over a part of a page: the page stays in use around it.
const taken = signal<(() => Rect[])[]>([]);
export const floating = () => taken().flatMap((boxes) => boxes());

/// Bumped when the page under them has moved: their places are asked again.
export const pageMoved = signal(0);
/// Bumped on a press on the page's native part, which nsh does not hear.
export const pagePressed = signal(0);

/// Where a view is on the surface, asked again on each of its layouts.
export function useBox(tell: (box: Rect) => void) {
  let node: ViewRef | undefined;
  const measure = () =>
    void node?.measure().then((box) => {
      if (box) tell({ ...box.pagePosition, ...box.bounds.size });
    });
  return {
    ref: (next: ViewRef) => (node = next),
    onLayout: measure,
  };
}

/// Called in the body of a floating view; spread the result on it. `reach` says
/// what is taken, from that view's box.
export function useFloating(reach: (box: Rect) => Rect[] = (box) => [box]) {
  const own = signal<Rect | null>(null);
  const boxes = () => {
    const box = own();
    return box ? reach(box) : [];
  };
  taken.set([...untracked(taken), boxes]);
  let gone = false;
  cleanup(() => {
    gone = true;
    taken.set(untracked(taken).filter((other) => other !== boxes));
  });
  // A measurement may answer after the view has left.
  const view = useBox((box) => gone || own.set(box));
  effect(() => {
    pageMoved();
    untracked(view.onLayout);
  });
  return view;
}
