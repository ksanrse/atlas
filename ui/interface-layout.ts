import { LayoutAnimation, signal, Storage } from "nsh";

export type Layout = "rail" | "spaces" | "palette";
export const layoutGlide = { type: "easeOut", duration: 320 } as const;
const key = "mundus.atlas.layout.v1";
const layout = signal<Layout>("rail");
let chosen = false;
export const currentLayout = () => layout();
/// No top tab bar in either layout — navigation lives in the sidebar.
/// Rail: icon strip + contextual list. Spaces: Arc-style switcher at top.
export const tabsShown = () => false;

export function chooseLayout(next: Layout) {
  chosen = true;
  if (layout() !== next) {
    LayoutAnimation.configureNext({
      duration: layoutGlide.duration,
      create: { type: "easeOut", duration: 200 },
      update: layoutGlide,
      delete: undefined,
    });
    layout.set(next);
  }
  void Storage.setItem(key, next);
}

void Storage.getItem(key).then((value) => {
  const saved =
    value === "rail" || value === "spaces" || value === "palette"
      ? value
      : "rail";
  if (!chosen) layout.set(saved);
});
