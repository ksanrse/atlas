//! The Dock's icon a person picked in the settings.

/// Puts `choice` on the Dock. Anything but a known look is the bundle's own
/// icon, which macOS draws light, dark or tinted by itself.
#[cfg(target_os = "macos")]
pub(super) fn set(choice: &str) {
    let choice = choice.to_owned();
    // Commands arrive on the engine's thread; AppKit answers on the main one.
    dispatch2::DispatchQueue::main().exec_async(move || macos::apply(&choice));
}

/// The icon of a window elsewhere is its executable's.
#[cfg(not(target_os = "macos"))]
pub(super) fn set(_choice: &str) {}

#[cfg(target_os = "macos")]
mod macos {
    use objc2::{AnyThread, MainThreadMarker};
    use objc2_app_kit::{NSAppearanceNameAqua, NSAppearanceNameDarkAqua, NSApplication, NSImage};
    use objc2_foundation::{NSArray, NSData};

    const LIGHT: &[u8] = include_bytes!("../../assets/app-icon/light.png");
    const DARK: &[u8] = include_bytes!("../../assets/app-icon/dark.png");
    const COLOR: &[u8] = include_bytes!("../../assets/app-icon/color.png");

    pub(super) fn apply(choice: &str) {
        let Some(main) = MainThreadMarker::new() else {
            return;
        };
        let app = NSApplication::sharedApplication(main);
        let picture = match choice {
            "light" => Some(LIGHT),
            "dark" => Some(DARK),
            "color" => Some(COLOR),
            _ if bundled() => None,
            // The demo's host has no bundle, so no icon to go back to.
            _ if is_dark(&app) => Some(DARK),
            _ => Some(LIGHT),
        };
        let image = picture
            .and_then(|png| NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(png)));
        // SAFETY: `None` is documented to restore the bundle's icon.
        unsafe { app.setApplicationIconImage(image.as_deref()) };
    }

    /// Whether the app is a package, whose icon the system draws.
    fn bundled() -> bool {
        std::env::current_exe().is_ok_and(|exe| {
            exe.parent()
                .and_then(|macos| macos.parent())
                .is_some_and(|contents| contents.join("Resources/Assets.car").is_file())
        })
    }

    fn is_dark(app: &NSApplication) -> bool {
        // SAFETY: AppKit's own constant names, alive as long as the process.
        let (light, dark) = unsafe { (NSAppearanceNameAqua, NSAppearanceNameDarkAqua) };
        app.effectiveAppearance()
            .bestMatchFromAppearancesWithNames(&NSArray::from_slice(&[light, dark]))
            .is_some_and(|name| &*name == dark)
    }
}
