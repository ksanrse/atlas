//! The macOS menu bar, made by AppKit itself.
//!
//! GPUI can build a menu, but the system's own items carry the behaviours a
//! person expects from a Mac app — ⌘Q terminating, ⌘H hiding, ⌘W closing the
//! window, ⌘M minimising it — and the Edit items reaching the focused text
//! field through the responder chain. Those are `terminate:`, `hide:` and
//! friends: selectors AppKit already implements, so nothing here reimplements
//! them, and no key is taken away from the system.

use std::cell::RefCell;

use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, ProtocolObject, Sel};
use objc2::{define_class, msg_send, sel, AnyThread, MainThreadOnly};
use objc2_app_kit::{
    NSAboutPanelOptionApplicationIcon, NSAboutPanelOptionApplicationName,
    NSAboutPanelOptionApplicationVersion, NSAboutPanelOptionKey, NSAboutPanelOptionVersion,
    NSApplication, NSEventModifierFlags, NSImage, NSMenu, NSMenuItem,
};
use objc2_foundation::{MainThreadMarker, NSBundle, NSMutableDictionary, NSString};

const ABOUT_COPYRIGHT: &str = "Сделано ksanrse";

define_class!(
    // SAFETY:
    // - `NSObject` has no subclassing requirements.
    // - `AtlasMenuTarget` does not implement `Drop`.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "AtlasMenuTarget"]
    struct AtlasMenuTarget;

    impl AtlasMenuTarget {
        #[unsafe(method(openAbout:))]
        fn open_about(&self, _sender: Option<&AnyObject>) {
            show_about(MainThreadMarker::from(self));
        }
    }
);

thread_local! {
    /// AppKit keeps `NSMenuItem.target` unretained, so we hold the target
    /// instance on the main thread for the lifetime of the menu bar.
    static ABOUT_TARGET: RefCell<Option<Retained<AtlasMenuTarget>>> = const { RefCell::new(None) };
}

fn show_about(mtm: MainThreadMarker) {
    let app = NSApplication::sharedApplication(mtm);
    let bundle = NSBundle::mainBundle();
    let short_version = bundle_string(&bundle, "CFBundleShortVersionString")
        .unwrap_or_else(|| NSString::from_str(env!("CARGO_PKG_VERSION")));
    let build_version = bundle_string(&bundle, "CFBundleVersion")
        .unwrap_or_else(|| NSString::from_str(env!("CARGO_PKG_VERSION")));

    let options: Retained<NSMutableDictionary<NSAboutPanelOptionKey, AnyObject>> =
        NSMutableDictionary::new();
    let app_name = NSString::from_str("Atlas");
    let copyright_key = NSString::from_str("Copyright");
    let copyright = NSString::from_str(ABOUT_COPYRIGHT);

    // SAFETY: `NSAboutPanelOption*` are AppKit's static `NSString` keys and the
    // inserted values match the Objective-C types documented for
    // `-orderFrontStandardAboutPanelWithOptions:`.
    unsafe {
        options.setObject_forKey(
            app_name.as_ref(),
            ProtocolObject::from_ref(NSAboutPanelOptionApplicationName),
        );
        options.setObject_forKey(
            short_version.as_ref(),
            ProtocolObject::from_ref(NSAboutPanelOptionApplicationVersion),
        );
        options.setObject_forKey(
            build_version.as_ref(),
            ProtocolObject::from_ref(NSAboutPanelOptionVersion),
        );
        options.setObject_forKey(
            copyright.as_ref(),
            ProtocolObject::from_ref(&*copyright_key),
        );
    }

    // Outside a `.app` bundle (e.g. `cargo run` / `just demo`) AppKit has no
    // `CFBundleIconFile`, so load the repo icon directly when present.
    if bundle_string(&bundle, "CFBundleIconFile").is_none() {
        let icon_path =
            NSString::from_str(concat!(env!("CARGO_MANIFEST_DIR"), "/windows/app-icon.png"));
        if let Some(icon) = NSImage::initWithContentsOfFile(NSImage::alloc(), &icon_path) {
            // SAFETY: `NSAboutPanelOptionApplicationIcon` expects an `NSImage`.
            unsafe {
                options.setObject_forKey(
                    icon.as_ref(),
                    ProtocolObject::from_ref(NSAboutPanelOptionApplicationIcon),
                );
            }
        }
    }

    // SAFETY: All keys and value types in `options` match AppKit's documented
    // `NSAboutPanelOptionKey` contract, and we are on the main thread.
    unsafe {
        app.orderFrontStandardAboutPanelWithOptions(&options);
    }
}

fn bundle_string(bundle: &NSBundle, key: &str) -> Option<Retained<NSString>> {
    let value = bundle.objectForInfoDictionaryKey(&NSString::from_str(key))?;
    value.downcast::<NSString>().ok()
}

/// Installs the menu bar. Called once, on the main thread, after the app has
/// started: AppKit owns `mainMenu` from then on.
pub(crate) fn install() {
    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let app = NSApplication::sharedApplication(mtm);

    // SAFETY: `AtlasMenuTarget` is a `MainThreadOnly` subclass of `NSObject`
    // with no ivars, so `alloc` + `init` yields a valid retained instance.
    let target: Retained<AtlasMenuTarget> =
        unsafe { msg_send![mtm.alloc::<AtlasMenuTarget>(), init] };
    let target_ref: &AnyObject = target.as_ref();

    let main = NSMenu::new(mtm);

    // The application menu: its title is drawn from the bundle name.
    let app_menu = NSMenu::new(mtm);
    let about = item(mtm, "О приложении Atlas", Some(sel!(openAbout:)), "");
    // SAFETY: `target` is stored in `ABOUT_TARGET` below and stays alive on the
    // main thread for as long as the menu exists.
    unsafe { about.setTarget(Some(target_ref)) };
    app_menu.addItem(&about);
    app_menu.addItem(&NSMenuItem::separatorItem(mtm));
    app_menu.addItem(&item(mtm, "Завершить Atlas", Some(sel!(terminate:)), "q"));
    app_menu.addItem(&NSMenuItem::separatorItem(mtm));
    app_menu.addItem(&item(mtm, "Скрыть Atlas", Some(sel!(hide:)), "h"));
    let hide_others = item(
        mtm,
        "Скрыть остальные",
        Some(sel!(hideOtherApplications:)),
        "h",
    );
    hide_others
        .setKeyEquivalentModifierMask(NSEventModifierFlags::Command | NSEventModifierFlags::Option);
    app_menu.addItem(&hide_others);
    app_menu.addItem(&item(
        mtm,
        "Показать все",
        Some(sel!(unhideAllApplications:)),
        "",
    ));
    main.addItem(&submenu(mtm, "Atlas", &app_menu));

    ABOUT_TARGET.with(|slot| {
        *slot.borrow_mut() = Some(target);
    });

    // Edit: the items act on whatever holds the keyboard, through the chain.
    let edit = titled(mtm, "Правка");
    edit.addItem(&item(mtm, "Отменить", Some(sel!(undo:)), "z"));
    edit.addItem(&shift_item(mtm, "Повторить", sel!(redo:), "z"));
    edit.addItem(&NSMenuItem::separatorItem(mtm));
    edit.addItem(&item(mtm, "Вырезать", Some(sel!(cut:)), "x"));
    edit.addItem(&item(mtm, "Скопировать", Some(sel!(copy:)), "c"));
    edit.addItem(&item(mtm, "Вставить", Some(sel!(paste:)), "v"));
    edit.addItem(&item(mtm, "Выбрать всё", Some(sel!(selectAll:)), "a"));
    main.addItem(&submenu(mtm, "Правка", &edit));

    // Window: what the traffic lights do, with the keys a Mac app answers to.
    let window = titled(mtm, "Окно");
    window.addItem(&item(mtm, "Свернуть", Some(sel!(performMiniaturize:)), "m"));
    window.addItem(&item(mtm, "Увеличить", Some(sel!(performZoom:)), ""));
    let fullscreen = item(
        mtm,
        "Перейти в полноэкранный режим",
        Some(sel!(toggleFullScreen:)),
        "f",
    );
    fullscreen.setKeyEquivalentModifierMask(
        NSEventModifierFlags::Control | NSEventModifierFlags::Command,
    );
    window.addItem(&fullscreen);
    window.addItem(&NSMenuItem::separatorItem(mtm));
    window.addItem(&item(mtm, "Закрыть", Some(sel!(performClose:)), "w"));
    main.addItem(&submenu(mtm, "Окно", &window));

    app.setMainMenu(Some(&main));
    app.setWindowsMenu(Some(&window));
}

fn item(
    mtm: MainThreadMarker,
    title: &str,
    action: Option<Sel>,
    key: &str,
) -> Retained<NSMenuItem> {
    // SAFETY: `mtm` guarantees the main thread, which AppKit requires; the
    // selector and argument types are NSMenuItem's declared initializer, and
    // the returned retained item is owned by the caller.
    unsafe {
        NSMenuItem::initWithTitle_action_keyEquivalent(
            NSMenuItem::alloc(mtm),
            &NSString::from_str(title),
            action,
            &NSString::from_str(key),
        )
    }
}

/// A submenu with its title: AppKit keeps the title on the menu itself.
fn titled(mtm: MainThreadMarker, title: &str) -> Retained<NSMenu> {
    let menu = NSMenu::new(mtm);
    menu.setTitle(&NSString::from_str(title));
    menu
}

/// The same item with Shift added to its command key (⌘Z undone, ⇧⌘Z redone).
fn shift_item(mtm: MainThreadMarker, title: &str, action: Sel, key: &str) -> Retained<NSMenuItem> {
    let item = item(mtm, title, Some(action), key);
    item.setKeyEquivalentModifierMask(NSEventModifierFlags::Command | NSEventModifierFlags::Shift);
    item
}

fn submenu(mtm: MainThreadMarker, title: &str, menu: &NSMenu) -> Retained<NSMenuItem> {
    // SAFETY: same initializer as `item` above: `mtm` guarantees the main
    // thread, the selector and argument types match NSMenuItem's declared
    // initializer, and the returned retained item is owned by the caller.
    let holder = unsafe {
        NSMenuItem::initWithTitle_action_keyEquivalent(
            NSMenuItem::alloc(mtm),
            &NSString::from_str(title),
            None,
            &NSString::from_str(""),
        )
    };
    holder.setSubmenu(Some(menu));
    holder
}
