import type { Point } from "nsh";
import { Menu } from "nsh/desktop";
import { glyphs } from "./icons";

/// The icons a menu uses, each with the SF Symbol that stands for it on macOS:
/// a menu of the system's own wears the system's own icons there.
const symbols = {
  pdf: "doc.richtext",
  code: "chevron.left.forwardslash.chevron.right",
  trash: "trash",
  edit: "pencil",
  copy: "doc.on.doc",
  close: "xmark",
} as const;

type MenuIcon = keyof typeof symbols;

/// An item of a menu, or `null` for the line between two groups.
export type NativeMenuItem = {
  label: string;
  icon?: MenuIcon;
  checked?: boolean;
  /// What it does cannot be taken back: the system's red, on macOS.
  destructive?: boolean;
  onSelect: () => void;
} | null;

/// An item as the host takes it: `icon` is the text of an SVG, for a system
/// with no symbols of its own.
type HostItem = {
  label: string;
  icon: string | null;
  symbol: string | null;
  checked: boolean;
  destructive: boolean;
} | null;

type Show = (items: HostItem[], at: { x: number; y: number }) => void;

/// Missing where the host has no menu of the system's own, as in the tests:
/// NSH draws one there.
let show: Show | null = null;
let open: NativeMenuItem[] = [];

export function bindNativeMenu(next: Show) {
  show = next;
}

function svgOf(name: MenuIcon) {
  const uri = glyphs[name];
  return decodeURIComponent(uri.slice(uri.indexOf(",") + 1));
}

export function popupNativeMenu(items: NativeMenuItem[], at: Point) {
  if (!show) {
    void Menu.popup(
      items.map((item) =>
        item
          ? {
              label: item.label,
              checked: item.checked,
              onSelect: item.onSelect,
            }
          : ({ type: "separator" } as const),
      ),
      at,
    );
    return;
  }
  open = items;
  show(
    items.map(
      (item) =>
        item && {
          label: item.label,
          icon: item.icon ? svgOf(item.icon) : null,
          symbol: item.icon ? symbols[item.icon] : null,
          checked: item.checked ?? false,
          destructive: item.destructive ?? false,
        },
    ),
    { x: at.x, y: at.y },
  );
}

/// The host says which item was chosen, by its place in the list.
export function pickNativeMenuItem(event: { index: number }) {
  const item = open[event.index];
  open = [];
  item?.onSelect();
}
