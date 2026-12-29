import { nativeComponent, signal, untracked } from "nsh";
import type { GraphKind, KindCounts } from "./graph-legend";
import type { Physics } from "./graph-physics";
import {
  floating,
  overlayOpen,
  pageMoved,
  pagePressed,
  useBox,
} from "./overlay";
import type { Rect } from "./overlay";
import type { ThemeColors } from "./themes";

export type GraphSize = { nodes: number; edges: number; kinds: KindCounts };
export type GraphRecord = { kind: GraphKind; id: string };
/// Whether the links are drawn, and whether a change of that is seen moving.
type Links = { on: boolean; fade: boolean };
type NamedNote = { id: string; title: string };
/// `number` is the note's place in the list the host sent; the list may have
/// changed since.
type PointedNote = { id: string; number: number };

/// Built, laid out and drawn by the host (`src/nsh_bridge/graph.rs`) from the
/// records it already holds; it also keeps the places and the zoom between
/// visits.
const NativeGraph = nativeComponent<
  {
    colors: ThemeColors;
    links: Links;
    physics: Physics;
    hidden: GraphKind[];
    covered: boolean;
    under: Rect[];
    named: NamedNote | null;
  },
  {
    shown: GraphSize;
    open: GraphRecord;
    pointed: { note: PointedNote | null };
    pressed: Record<string, never>;
  }
>("atlas.graph", {
  props: ["colors", "links", "physics", "hidden", "covered", "under", "named"],
  events: ["shown", "open", "pointed", "pressed"],
});

export function NoteGraphView(props: {
  colors: ThemeColors;
  links: Links;
  physics: Physics;
  hidden: GraphKind[];
  titleOf: (id: string, number: number) => string;
  onShown: (size: GraphSize) => void;
  onOpen: (record: GraphRecord) => void;
}) {
  // The one note the graph names: under the pointer, or else the selected one.
  const pointed = signal<PointedNote | null>(null);
  const named = () => {
    const note = pointed();
    return note && { id: note.id, title: props.titleOf(note.id, note.number) };
  };
  // Where what floats over the graph is, from the graph's own corner.
  const corner = signal<Rect | null>(null);
  const box = useBox((next) => {
    corner.set(next);
    pageMoved.set(untracked(pageMoved) + 1);
  });
  const under = () => {
    const own = corner();
    if (!own) return [];
    return floating().map((at) => ({
      ...at,
      x: at.x - own.x,
      y: at.y - own.y,
    }));
  };
  return (
    <NativeGraph
      {...box}
      style={{ flex: 1 }}
      testID="note-graph"
      colors={props.colors}
      links={props.links}
      physics={props.physics}
      hidden={props.hidden}
      covered={overlayOpen()}
      under={under()}
      named={named()}
      onPointed={(event) => pointed.set(event.note)}
      onPressed={() => pagePressed.set(untracked(pagePressed) + 1)}
      onShown={(event) => props.onShown(event)}
      onOpen={(event) => props.onOpen({ kind: event.kind, id: event.id })}
    />
  );
}
