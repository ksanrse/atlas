import { LayoutAnimation, signal, Storage } from "nsh";

export type Layout = "top" | "side" | "inbox";
export const layoutGlide = { type: "easeOut", duration: 320 } as const;
const key = "mundus.atlas.layout.v1";
const layout = signal<Layout>("top");
let chosen = false;
export const currentLayout = () => layout();
export const tabsShown = () => layout() === "top";

export function chooseLayout(next: Layout) {
  chosen = true;
  if (layout() !== next) {
    LayoutAnimation.configureNext({
      duration: layoutGlide.duration,
      create: { type: "easeOut", duration: 200 },
      update: layoutGlide,
      delete: { type: "easeIn", duration: 120 },
    });
    layout.set(next);
  }
  void Storage.setItem(key, next);
}

void Storage.getItem(key).then(async (value) => {
  const saved =
    value === "top" || value === "side" || value === "inbox"
      ? value
      : (await Storage.getItem("mundus.atlas.tabs-shown.v1")) === "0"
        ? "inbox"
        : "top";
  if (!chosen) layout.set(saved);
});
