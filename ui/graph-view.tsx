import { nativeComponent, signal } from "nsh";
import type { ThemeColors } from "./themes";

export type GraphSize = { nodes: number; edges: number };
type NamedNote = { id: string; title: string };
/// `number` is the note's place in the list the host sent; the list may have
/// changed since.
type PointedNote = { id: string; number: number };

/// Built, laid out and drawn by the host (`src/nsh_bridge/graph.rs`) from the
/// notes it already holds; it also keeps the places and the zoom between visits.
const NativeGraph = nativeComponent<
  { colors: ThemeColors; withUnlinked: boolean; named: NamedNote | null },
  {
    shown: GraphSize;
    open: { id: string };
    pointed: { note: PointedNote | null };
  }
>("atlas.graph", {
  props: ["colors", "withUnlinked", "named"],
  events: ["shown", "open", "pointed"],
});

export function NoteGraphView(props: {
  colors: ThemeColors;
  withUnlinked: boolean;
  titleOf: (id: string, number: number) => string;
  onShown: (size: GraphSize) => void;
  onOpen: (id: string) => void;
}) {
  // The one note the graph names: under the pointer, or else the selected one.
  const pointed = signal<PointedNote | null>(null);
  const named = () => {
    const note = pointed();
    return note && { id: note.id, title: props.titleOf(note.id, note.number) };
  };
  return (
    <NativeGraph
      style={{ flex: 1 }}
      testID="note-graph"
      colors={props.colors}
      withUnlinked={props.withUnlinked}
      named={named()}
      onPointed={(event) => pointed.set(event.note)}
      onShown={(event) => props.onShown(event)}
      onOpen={(event) => props.onOpen(event.id)}
    />
  );
}
