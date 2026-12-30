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

/// The context menu is the system's own through `nsh/desktop`: the same
/// `Menu.popup` the controls already use, with the app's labels and icons.
export function popupNativeMenu(items: NativeMenuItem[], at: Point) {
  void Menu.popup(
    items.map((item) =>
      item
        ? {
            label: item.label,
            symbol: item.icon ? symbols[item.icon] : undefined,
            icon: item.icon ? glyphs[item.icon] : undefined,
            checked: item.checked,
            destructive: item.destructive,
            onSelect: item.onSelect,
          }
        : ({ type: "separator" } as const),
    ),
    at,
  );
}
