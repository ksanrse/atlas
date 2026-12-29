//! Runs an agent or a script starts: they never come to the front of the
//! person's screen and never take the keyboard.

/// Whether this run works behind the person: `ATLAS_OFFSCREEN` is set, or an
/// e2e scenario drives the window.
pub(crate) fn requested() -> bool {
    #[cfg(feature = "e2e")]
    let scenario = crate::e2e::requested();
    #[cfg(not(feature = "e2e"))]
    let scenario = false;
    behind(std::env::var_os("ATLAS_OFFSCREEN").is_some(), scenario)
}

fn behind(offscreen: bool, scenario: bool) -> bool {
    offscreen || scenario
}

#[cfg(target_os = "macos")]
pub(crate) mod macos {
    use gpui::{Application, WindowingRequest};
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy};
    use objc2_foundation::MainThreadMarker;

    /// Before `Application::run`: `Accessory`, which GPUI calls headless, keeps
    /// the app out of the Dock from the start. On macOS windows open all the same.
    pub(crate) fn before_launch(app: Application) -> Application {
        if super::requested() {
            app.with_windowing(WindowingRequest::Headless)
        } else {
            app
        }
    }

    /// First thing in the launched app, before it has a window. `Accessory`
    /// alone would not do: such an app still comes to the front when anything in
    /// it asks (`cx.activate`, `activate_window`). GPUI has no `Prohibited`.
    pub(crate) fn launched() {
        if !super::requested() {
            return;
        }
        if let Some(mtm) = MainThreadMarker::new() {
            NSApplication::sharedApplication(mtm)
                .setActivationPolicy(NSApplicationActivationPolicy::Prohibited);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::behind;

    #[test]
    fn offscreen_and_scenario_runs_stay_behind_the_person() {
        assert!(behind(true, false));
        assert!(behind(false, true));
        assert!(!behind(false, false));
    }
}
