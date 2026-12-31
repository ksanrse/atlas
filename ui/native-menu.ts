import { platform } from "nsh";
import type { Point } from "nsh";
import { AlertDialog } from "nsh/base";
import type { AlertDialogAction } from "nsh/base";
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

let useSheetMenu = platform.os === "android";

/// Enables native mobile ActionSheet presentation for popup menus (called by
/// `Mobile.tsx` so desktop headless tests keep using `Menu.popup`).
export function enableMobileActionSheet() {
  useSheetMenu = true;
}

/// The context menu is the system's own: `Menu.popup` through `nsh/desktop` on
/// desktop platforms, and a native bottom action sheet via `AlertDialog` on
/// mobile so shared screens work natively on phones.
export function popupNativeMenu(items: NativeMenuItem[], at: Point) {
  if (useSheetMenu) {
    const entries = items.filter(
      (item): item is Exclude<NativeMenuItem, null> => item !== null,
    );
    if (entries.length === 0) return;
    const actions: AlertDialogAction[] = entries.map((item, index) => ({
      id: `item:${index}`,
      label: item.checked ? `✓ ${item.label}` : item.label,
      role: item.destructive ? "destructive" : "default",
    }));
    actions.push({ id: "__cancel", label: "Отмена", role: "cancel" });
    void AlertDialog.show({
      presentation: "actionSheet",
      actions,
      closeOnBackdropPress: true,
      closeOnEscape: true,
    }).then((result) => {
      if (!result?.action || !result.action.startsWith("item:")) return;
      const idx = Number(result.action.slice(5));
      entries[idx]?.onSelect();
    });
    return;
  }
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
