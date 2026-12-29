//! AppKit's side of the way out, and all of its unsafe code. A quit from the
//! menu, the Dock or the end of the session never reaches the app's own
//! commands: AppKit asks the delegate, and GPUI's has no answer of its own.

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{ffi, msg_send, sel, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSApplicationTerminateReply, NSButton, NSView, NSWindow};
use objc2_foundation::{NSAppleEventDescriptor, NSAppleEventManager};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};

use super::{Answer, Way};

/// `kAEQuitReason`: only the end of a session names why it asks to quit.
const QUIT_REASON: u32 = u32::from_be_bytes(*b"why?");

type ShouldTerminate =
    extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject) -> NSApplicationTerminateReply;

extern "C-unwind" fn should_terminate(
    _: &AnyObject,
    _: Sel,
    _: *mut AnyObject,
) -> NSApplicationTerminateReply {
    let way = if session_ends() {
        Way::Session
    } else {
        Way::App
    };
    match super::ask(way) {
        Answer::Now => NSApplicationTerminateReply::TerminateNow,
        Answer::No => NSApplicationTerminateReply::TerminateCancel,
        Answer::Later => NSApplicationTerminateReply::TerminateLater,
    }
}

fn session_ends() -> bool {
    NSAppleEventManager::sharedAppleEventManager()
        .currentAppleEvent()
        .is_some_and(|event| {
            // SAFETY: the keyword is a four-character code, and the answer is a
            // descriptor or nothing.
            let why: Option<Retained<NSAppleEventDescriptor>> =
                unsafe { msg_send![&*event, attributeDescriptorForKeyword: QUIT_REASON] };
            why.is_some()
        })
}

/// Gives GPUI's delegate the answer it lacks. Called before the app is made.
pub(crate) fn install() {
    let Some(delegate) = AnyClass::get(c"GPUIApplicationDelegate") else {
        eprintln!("[atlas] no GPUI delegate: a quit does not wait for unsaved text");
        return;
    };
    if !add_answer(delegate) {
        eprintln!("[atlas] GPUI answers quits itself: they do not wait for unsaved text");
    }
}

/// Adds the method when the class has none. An existing one is left as it is.
fn add_answer(class: &AnyClass) -> bool {
    let name = sel!(applicationShouldTerminate:);
    if class.instance_method(name).is_some() {
        return false;
    }
    // SAFETY: the function has the C ABI and the types the encoding names:
    // NSUInteger, self, the selector and one object. `class_addMethod` only
    // adds: it changes nothing for a class that has the method.
    unsafe {
        let imp = std::mem::transmute::<ShouldTerminate, Imp>(should_terminate);
        ffi::class_addMethod(
            std::ptr::from_ref(class).cast_mut(),
            name,
            imp,
            c"Q@:@".as_ptr(),
        )
        .as_bool()
    }
}

/// The one answer owed after `TerminateLater`.
pub(super) fn reply(leave: bool) {
    if let Some(mtm) = MainThreadMarker::new() {
        NSApplication::sharedApplication(mtm).replyToApplicationShouldTerminate(leave);
    }
}

pub(super) fn ns_window(window: &gpui::Window) -> Option<Retained<NSWindow>> {
    let RawWindowHandle::AppKit(handle) = HasWindowHandle::window_handle(window).ok()?.as_raw()
    else {
        return None;
    };
    // SAFETY: GPUI's live window owns this view, and this is the main thread.
    let view = unsafe { Retained::retain(handle.ns_view.as_ptr().cast::<NSView>()) }?;
    view.window()
}

/// Makes a press of `from` a press of `to`.
pub(super) fn press_through(from: &NSButton, to: &NSButton) {
    // SAFETY: `performClick:` takes any sender, and both buttons belong to the
    // same alert, so the unretained target outlives the press.
    unsafe {
        from.setTarget(Some(to));
        from.setAction(Some(sel!(performClick:)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2::class;
    use objc2::runtime::{ClassBuilder, NSObject};

    fn asked(class: &AnyClass) -> usize {
        // SAFETY: a plain NSObject subclass, asked with the declared types.
        unsafe {
            let it: Retained<NSObject> = msg_send![class, new];
            msg_send![&*it, applicationShouldTerminate: std::ptr::null_mut::<AnyObject>()]
        }
    }

    #[test]
    fn the_answer_is_added_with_appkits_signature() {
        let class = ClassBuilder::new(c"AtlasLeaveEmpty", class!(NSObject))
            .unwrap()
            .register();
        assert!(add_answer(class));
        let method = class
            .instance_method(sel!(applicationShouldTerminate:))
            .unwrap();
        assert_eq!(method.arguments_count(), 3);
        assert_eq!(&*method.return_type(), c"Q");
        assert_eq!(&*method.argument_type(2).unwrap(), c"@");
        assert_eq!(asked(class), 1, "nothing unsaved: go now");
        assert!(!add_answer(class), "added once");
    }

    #[test]
    fn a_class_with_its_own_answer_keeps_it() {
        extern "C-unwind" fn own(_: &AnyObject, _: Sel, _: *mut AnyObject) -> usize {
            2
        }
        let mut made = ClassBuilder::new(c"AtlasLeaveOwn", class!(NSObject)).unwrap();
        // SAFETY: the function matches the selector's types.
        unsafe {
            made.add_method(
                sel!(applicationShouldTerminate:),
                own as extern "C-unwind" fn(_, _, _) -> _,
            )
        };
        let class = made.register();
        assert!(!add_answer(class));
        assert_eq!(asked(class), 2);
        // One that inherits an answer keeps that one too.
        let heir = ClassBuilder::new(c"AtlasLeaveHeir", class)
            .unwrap()
            .register();
        assert!(!add_answer(heir));
        assert_eq!(asked(heir), 2);
    }

    #[test]
    fn gpuis_delegate_is_there_and_has_no_answer() {
        let delegate = AnyClass::get(c"GPUIApplicationDelegate").expect("GPUI registers it");
        assert!(delegate
            .instance_method(sel!(applicationShouldTerminate:))
            .is_none());
        assert!(delegate
            .instance_method(sel!(applicationWillTerminate:))
            .is_some());
    }
}
