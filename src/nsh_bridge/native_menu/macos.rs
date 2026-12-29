//! An `NSMenu` with the system's own icons, and the system's red on an item that
//! cannot be taken back.

use std::cell::Cell;

use gpui::{App, Pixels, Point, Window};
use nsh_platform_gpui::ComponentContext;
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject};
use objc2::{define_class, msg_send, sel, DefinedClass, MainThreadOnly};
use objc2_app_kit::{
    NSColor, NSControlStateValueOn, NSFont, NSFontAttributeName, NSForegroundColorAttributeName,
    NSImage, NSImageSymbolConfiguration, NSMenu, NSMenuItem, NSView,
};
use objc2_foundation::{
    MainThreadMarker, NSArray, NSAttributedString, NSDictionary, NSObjectProtocol, NSPoint,
    NSString,
};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};

use super::{picked, Item};

/// `NSMenuItemImageVisibilityVisible`: macOS 27 hides the images of menu items
/// unless each one asks to be seen. `objc2-app-kit` does not know it yet.
const IMAGE_VISIBLE: isize = 1;

define_class!(
    // SAFETY:
    // - `NSObject` has no subclassing requirements.
    // - `AtlasMenuPick` does not implement `Drop`.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "AtlasMenuPick"]
    #[ivars = Cell<Option<usize>>]
    struct MenuPick;

    impl MenuPick {
        // SAFETY: the signature is that of an AppKit action.
        #[unsafe(method(pick:))]
        fn pick(&self, sender: &NSMenuItem) {
            self.ivars().set(usize::try_from(sender.tag()).ok());
        }
    }
);

pub(super) fn show(
    items: Vec<Option<Item>>,
    position: Point<Pixels>,
    context: ComponentContext,
    window: &mut Window,
    cx: &mut App,
) {
    let Some(view) = view_of(window) else {
        return;
    };
    let handle = Window::window_handle(window);
    // AppKit runs its own loop while the menu is open. From a task GPUI is not
    // borrowed meanwhile, and the window keeps drawing.
    cx.spawn(async move |cx| {
        if let Some(index) = run(&view, &items, position) {
            picked(&context, index);
        }
        // The loop took the mouse's events: a frame puts the window's handlers
        // back. A window closed under the menu needs none.
        let _ = handle.update(cx, |_, window, _| window.refresh());
    })
    .detach();
}

fn view_of(window: &Window) -> Option<Retained<NSView>> {
    let RawWindowHandle::AppKit(handle) = HasWindowHandle::window_handle(window).ok()?.as_raw()
    else {
        return None;
    };
    // SAFETY: the handle names the window's live `NSView`, and retaining it
    // keeps it for as long as the menu is open.
    unsafe { Retained::retain(handle.ns_view.as_ptr().cast()) }
}

fn run(view: &NSView, items: &[Option<Item>], position: Point<Pixels>) -> Option<usize> {
    let mtm = MainThreadMarker::new()?;
    let target = MenuPick::alloc(mtm).set_ivars(Cell::new(None));
    // SAFETY: `init` of `NSObject`, on an instance whose ivars are set.
    let target: Retained<MenuPick> = unsafe { msg_send![super(target), init] };
    let menu = NSMenu::new(mtm);
    menu.setAutoenablesItems(false);
    for (index, item) in items.iter().enumerate() {
        match item {
            None => menu.addItem(&NSMenuItem::separatorItem(mtm)),
            Some(item) => menu.addItem(&row(item, index, &target, mtm)),
        }
    }
    // GPUI counts from the top of the window, AppKit from its bottom.
    let at = NSPoint::new(
        f64::from(position.x),
        view.bounds().size.height - f64::from(position.y),
    );
    menu.popUpMenuPositioningItem_atLocation_inView(None, at, Some(view));
    target.ivars().get()
}

fn row(
    item: &Item,
    index: usize,
    target: &MenuPick,
    mtm: MainThreadMarker,
) -> Retained<NSMenuItem> {
    let row = NSMenuItem::new(mtm);
    let label = NSString::from_str(&item.label);
    row.setTitle(&label);
    row.setTag(index as isize);
    // SAFETY: `pick:` is a method of `target`, which outlives the menu.
    unsafe {
        row.setTarget(Some(target.as_ref() as &AnyObject));
        row.setAction(Some(sel!(pick:)));
    }
    if item.checked {
        row.setState(NSControlStateValueOn);
    }
    let red = item.destructive.then(NSColor::systemRedColor);
    if let Some(red) = &red {
        row.setAttributedTitle(Some(&painted(&label, red)));
    }
    if let Some(symbol) = &item.symbol {
        row.setImage(icon(symbol, red.as_deref()).as_deref());
        if row.respondsToSelector(sel!(setPreferredImageVisibility:)) {
            // SAFETY: the item answers to it, and it takes an `NSInteger`.
            unsafe { msg_send![&row, setPreferredImageVisibility: IMAGE_VISIBLE] }
        }
    }
    row
}

/// An attributed title drops the menu's own font, so it is named again.
fn painted(label: &NSString, color: &NSColor) -> Retained<NSAttributedString> {
    let font = NSFont::menuFontOfSize(0.0);
    // SAFETY: AppKit's static keys, each with the type it documents.
    unsafe {
        let attributes = NSDictionary::from_slices(
            &[NSForegroundColorAttributeName, NSFontAttributeName],
            &[color.as_ref() as &AnyObject, font.as_ref() as &AnyObject],
        );
        NSAttributedString::new_with_attributes(label, &attributes)
    }
}

/// Without a color the symbol takes the ink of the item's own text, under the
/// pointer too.
fn icon(symbol: &str, color: Option<&NSColor>) -> Option<Retained<NSImage>> {
    let image = NSImage::imageWithSystemSymbolName_accessibilityDescription(
        &NSString::from_str(symbol),
        None,
    )?;
    let Some(color) = color else {
        return Some(image);
    };
    let palette = NSArray::from_slice(&[color]);
    image.imageWithSymbolConfiguration(&NSImageSymbolConfiguration::configurationWithPaletteColors(
        &palette,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The names `ui/native-menu.ts` sends.
    #[test]
    fn menu_symbols_are_the_systems() {
        for name in [
            "doc.richtext",
            "chevron.left.forwardslash.chevron.right",
            "trash",
            "pencil",
            "doc.on.doc",
            "xmark",
        ] {
            assert!(icon(name, None).is_some(), "{name}");
            assert!(
                icon(name, Some(&NSColor::systemRedColor())).is_some(),
                "{name}"
            );
        }
    }
}
