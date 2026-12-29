import { nativeComponent } from "nsh";
import type {
  GraphSurfaceComponent,
  GraphSurfaceEvents,
  GraphSurfaceProps,
} from "./graph-view";

/// The graph surface's stand-in for headless tests: a real native component
/// with the same name, props, and events as `GraphSurface`, so `nativeProps`
/// and `nativeEvent` work without a compiled GPU renderer.
export const TestGraphSurface = nativeComponent<
  GraphSurfaceProps,
  GraphSurfaceEvents
>("atlas.graph", {
  props: ["colors", "links", "physics", "hidden", "covered", "under", "named"],
  events: ["shown", "open", "pointed", "pressed", "caption"],
}) as unknown as GraphSurfaceComponent;
