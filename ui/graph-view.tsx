import { Text, View, gpuView, signal, untracked } from "nsh";
import type { ViewRef } from "nsh";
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
/// What to write under the note pointed at, in points from the graph's corner,
/// or that there is nothing to write.
type Caption = { text: string; x: number; y: number } | { text: null };

/// What the graph surface takes from the screen.
export type GraphSurfaceProps = {
  colors: ThemeColors;
  links: Links;
  physics: Physics;
  hidden: GraphKind[];
  covered: boolean;
  under: Rect[];
  named: NamedNote | null;
};

/// What the graph surface tells the screen.
export type GraphSurfaceEvents = {
  shown: GraphSize;
  open: GraphRecord;
  pointed: { note: PointedNote | null };
  pressed: Record<string, never>;
  caption: Caption;
};

/// Drawn by the GPU renderer (`src/nsh_bridge/graph.rs`) from the records the
/// host already holds; it also keeps the places and the zoom between visits.
export const GraphSurface = gpuView<GraphSurfaceProps, GraphSurfaceEvents>(
  "atlas.graph",
  {
    props: [
      "colors",
      "links",
      "physics",
      "hidden",
      "covered",
      "under",
      "named",
    ],
    events: ["shown", "open", "pointed", "pressed", "caption"],
  },
);

/// What NoteGraphView passes to its surface: the surface's own props and
/// events, its style and testID (no ref or children: a native component is a
/// leaf).
export type GraphSurfaceCallProps = Omit<
  Parameters<typeof GraphSurface>[0],
  "ref" | "children"
>;
export type GraphSurfaceComponent = (
  props: GraphSurfaceCallProps,
) => ReturnType<typeof GraphSurface>;

type GraphInput =
  | { type: "down"; x: number; y: number; button: "left"; clicks: number }
  | { type: "move"; x: number; y: number }
  | { type: "up"; x: number; y: number; button: "left" }
  | { type: "leave" }
  | {
      type: "wheel";
      x: number;
      y: number;
      dx: number;
      dy: number;
      precise: boolean;
    }
  | { type: "pinch"; x: number; y: number; scale: number }
  | { type: "key"; key: string; shift: boolean; meta: boolean };

/// The key as the graph reads it (`KeyEvent.key` uses the DOM's names).
function keyName(key: string): string {
  switch (key) {
    case "Enter":
      return "enter";
    case "Escape":
      return "escape";
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    default:
      return key;
  }
}

/// The theme colour at `alpha`, as CSS rgba; the caption's ground over the
/// nodes and links.
function faded(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const channel = (at: number) => parseInt(clean.slice(at, at + 2), 16);
  return `rgba(${channel(0)}, ${channel(2)}, ${channel(4)}, ${alpha})`;
}

export function NoteGraphView(props: {
  colors: ThemeColors;
  links: Links;
  physics: Physics;
  hidden: GraphKind[];
  titleOf: (id: string, number: number) => string;
  graphInput: (event: unknown) => void;
  surface?: GraphSurfaceComponent;
  onShown: (size: GraphSize) => void;
  onOpen: (record: GraphRecord) => void;
}) {
  const tell = (event: GraphInput) => props.graphInput(event);
  const Surface = props.surface ?? GraphSurface;
  // The one note the graph names: under the pointer, or else the selected one.
  const pointed = signal<PointedNote | null>(null);
  const named = () => {
    const note = pointed();
    return note && { id: note.id, title: props.titleOf(note.id, note.number) };
  };
  const caption = signal<{ text: string; x: number; y: number } | null>(null);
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
  // The graph's own view: it takes the focus when pressed, so the keys reach it.
  let view: ViewRef | undefined;
  const hold = (node: ViewRef) => {
    view = node;
    box.ref(node);
  };
  const letGo = (event: { locationX: number; locationY: number }) =>
    tell({
      type: "up",
      x: event.locationX,
      y: event.locationY,
      button: "left",
    });
  return (
    <View
      ref={hold}
      onLayout={box.onLayout}
      style={{
        flex: 1,
        position: "relative",
        pointerEvents: overlayOpen() ? "none" : "auto",
      }}
      focusable={!overlayOpen()}
      onPressDown={(event) => {
        view?.focus();
        tell({
          type: "down",
          x: event.position.x,
          y: event.position.y,
          button: "left",
          clicks: event.clickCount || 1,
        });
      }}
      onMouseMove={(event) =>
        tell({ type: "move", x: event.position.x, y: event.position.y })
      }
      onMouseLeave={() => tell({ type: "leave" })}
      // A press ends once the mouse moves away, and the mouse's own moves stop
      // while its button is held: a drag is heard as the touch it also is.
      onTouchMove={(event) =>
        tell({ type: "move", x: event.locationX, y: event.locationY })
      }
      onTouchEnd={letGo}
      onTouchCancel={letGo}
      onWheel={(event) => {
        const unit = event.deltaMode === "lines" ? 20 : 1;
        tell({
          type: "wheel",
          x: event.position.x,
          y: event.position.y,
          dx: event.delta.x * unit,
          dy: event.delta.y * unit,
          precise: event.deltaMode === "points",
        });
      }}
      onPinch={(event) =>
        tell({
          type: "pinch",
          x: event.position.x,
          y: event.position.y,
          scale: event.delta,
        })
      }
      onKeyDown={(event) =>
        tell({
          type: "key",
          key: keyName(event.key),
          shift: event.modifiers.shift,
          meta: event.modifiers.platform || event.modifiers.control,
        })
      }
    >
      <Surface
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
        onCaption={(event) =>
          caption.set("text" in event && event.text !== null ? event : null)
        }
      />
      {caption() !== null && (
        <Text
          style={{
            position: "absolute",
            left: caption()!.x,
            top: caption()!.y,
            color: props.colors.foreground,
            backgroundColor: faded(props.colors.background, 0.85),
            fontSize: 12,
            lineHeight: 16,
            numberOfLines: 1,
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          {caption()!.text}
        </Text>
      )}
    </View>
  );
}
