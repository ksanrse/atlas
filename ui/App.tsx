import { mount } from "nsh";
import { Atlas } from "./native";
import { GraphSurface } from "./graph-view";
import { Shell } from "./shell";

/// Production entry: Atlas from native.ts; the shell knows nothing about it.
function App() {
  return <Shell core={Atlas} graphSurface={GraphSurface} />;
}

mount(App);
