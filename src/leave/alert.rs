//! The question itself, as a sheet on the window with the text. GPUI's own
//! prompt puts the keyboard on the button that drops the text, and cannot give
//! both Return and Escape to «Остаться».

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAlert, NSAlertFirstButtonReturn, NSAlertSecondButtonReturn, NSAlertStyle, NSButton,
    NSModalResponse, NSView, NSWindow,
};
use objc2_foundation::{NSPoint, NSRect, NSSize, NSString};

use super::{answered, dismissed, macos, Turn, DETAIL, STAY, TITLE};

pub(super) struct Alert {
    alert: Retained<NSAlert>,
    page: Retained<NSWindow>,
}

impl Alert {
    pub(super) fn show(page: &Retained<NSWindow>, leaves: &str, turn: Turn) -> Option<Self> {
        let mtm = MainThreadMarker::new()?;
        let alert = NSAlert::new(mtm);
        alert.setAlertStyle(NSAlertStyle::Warning);
        alert.setMessageText(&NSString::from_str(TITLE));
        alert.setInformativeText(&NSString::from_str(DETAIL));
        // The first button is the default one: it answers to Return.
        let stay = alert.addButtonWithTitle(&NSString::from_str(STAY));
        let leave = alert.addButtonWithTitle(&NSString::from_str(leaves));
        leave.setHasDestructiveAction(true);
        alert.setAccessoryView(Some(&escape(mtm, &stay)));
        // A sheet stops every quit by itself; ours are answered by the rule,
        // and the end of the session must get its answer.
        alert
            .window()
            .setPreventsApplicationTerminationWhenModal(false);
        let done = RcBlock::new(move |pressed: NSModalResponse| {
            if pressed == NSAlertFirstButtonReturn || pressed == NSAlertSecondButtonReturn {
                answered(pressed == NSAlertSecondButtonReturn);
            } else {
                dismissed(turn);
            }
        });
        let parked = page.frame().origin;
        alert.beginSheetModalForWindow_completionHandler(page, Some(&done));
        if crate::background::requested() {
            // AppKit pulls the window onto the desktop to show its sheet.
            page.setFrameOrigin(parked);
        }
        Some(Self {
            alert,
            page: page.clone(),
        })
    }

    /// Takes the question away: it was answered, or the text is stored.
    pub(super) fn close(self) {
        let sheet = self.alert.window();
        if sheet.sheetParent().is_some() {
            self.page.endSheet(&sheet);
        }
    }
}

/// A button has one key, so Escape gets a button of its own that nobody sees.
fn escape(mtm: MainThreadMarker, stay: &NSButton) -> Retained<NSView> {
    let none = NSRect::new(NSPoint::new(0., 0.), NSSize::new(0., 0.));
    let holder = NSView::initWithFrame(NSView::alloc(mtm), none);
    let key = NSButton::initWithFrame(NSButton::alloc(mtm), none);
    key.setTransparent(true);
    key.setRefusesFirstResponder(true);
    key.setKeyEquivalent(&NSString::from_str("\u{1b}"));
    macos::press_through(&key, stay);
    holder.addSubview(&key);
    holder
}
