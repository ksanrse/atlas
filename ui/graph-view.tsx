import { nativeComponent, signal } from "nsh";
import type { GraphKind, KindCounts } from "./graph-legend";
import { floating, overlayOpen, useBox } from "./overlay";
import type { Rect } from "./overlay";
import type { ThemeColors } from "./themes";

export type GraphSize = { nodes: number; edges: number; kinds: KindCounts };
export type GraphRecord = { kind: GraphKind; id: string };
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
    withUnlinked: boolean;
    hidden: GraphKind[];
    covered: boolean;
    under: Rect | null;
    named: NamedNote | null;
  },
  {
    shown: GraphSize;
    open: GraphRecord;
    pointed: { note: PointedNote | null };
  }
>("atlas.graph", {
  props: ["colors", "withUnlinked", "hidden", "covered", "under", "named"],
  events: ["shown", "open", "pointed"],
});

export function NoteGraphView(props: {
  colors: ThemeColors;
  withUnlinked: boolean;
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
  // Where the floating card is over the graph, from the graph's own corner.
  const corner = signal<Rect | null>(null);
  const box = useBox((next) => corner.set(next));
  const under = () => {
    const card = floating();
    const own = corner();
    return card && own && { ...card, x: card.x - own.x, y: card.y - own.y };
  };
  return (
    <NativeGraph
      {...box}
      style={{ flex: 1 }}
      testID="note-graph"
      colors={props.colors}
      withUnlinked={props.withUnlinked}
      hidden={props.hidden}
      covered={overlayOpen()}
      under={under()}
      named={named()}
      onPointed={(event) => pointed.set(event.note)}
      onShown={(event) => props.onShown(event)}
      onOpen={(event) => props.onOpen({ kind: event.kind, id: event.id })}
    />
  );
}
