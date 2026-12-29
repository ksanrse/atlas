//! Whether the app or its window may go: at once with nothing unsaved,
//! otherwise once the text is stored or the person has said to drop it. Nothing
//! here touches the system: `src/leave.rs` carries out what this decides.

/// Who asks to go.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Way {
    /// A quit of the app: ⌘Q, the menu, the Dock, an update's restart.
    App,
    /// The person's session ends: the system waits for one answer.
    Session,
    /// The window closes.
    Window,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Answer {
    Now,
    /// Not now: the going is asked for again from here when it may happen.
    No,
    /// The system is told later, once.
    Later,
}

/// A wait that began: the text is to be sent, and `timed_out` told of the turn.
pub(crate) type Turn = u32;

/// How a wait ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct End {
    /// The system's one answer, when it is owed.
    pub(crate) reply: Option<bool>,
    /// What goes away now, for the ways that owe no answer.
    pub(crate) go: Option<Way>,
}

struct Held {
    turn: Turn,
    app: bool,
    owed: bool,
    asking: bool,
}

#[derive(Default)]
pub(crate) struct Leave {
    unsaved: bool,
    turns: Turn,
    held: Option<Held>,
    /// The quit this file asked for itself: it was decided already.
    pass: bool,
}

impl Leave {
    pub(crate) fn idle(&self) -> bool {
        self.held.is_none()
    }

    /// A second quit joins the wait under way: it neither starts another nor
    /// gets past it.
    pub(crate) fn ask(&mut self, way: Way) -> (Answer, Option<Turn>) {
        if way != Way::Window && std::mem::take(&mut self.pass) {
            return (Answer::Now, None);
        }
        if self.held.is_none() && !self.unsaved {
            return (Answer::Now, None);
        }
        let begun = self.held.is_none().then(|| {
            self.turns += 1;
            self.turns
        });
        let turn = self.turns;
        let held = self.held.get_or_insert(Held {
            turn,
            app: false,
            owed: false,
            asking: false,
        });
        held.app |= way != Way::Window;
        held.owed |= way == Way::Session;
        let answer = if way == Way::Session {
            Answer::Later
        } else {
            Answer::No
        };
        (answer, begun)
    }

    /// The screen says whether it holds text that is not stored.
    pub(crate) fn set_unsaved(&mut self, unsaved: bool) -> Option<End> {
        self.unsaved = unsaved;
        if unsaved {
            return None;
        }
        self.go()
    }

    /// Whether to put the question to the person now.
    pub(crate) fn timed_out(&mut self, turn: Turn) -> bool {
        match &mut self.held {
            Some(held) if held.turn == turn && !held.asking => {
                held.asking = true;
                true
            }
            _ => false,
        }
    }

    /// The question went away unanswered: a quit from outside the app takes the
    /// sheet down before it asks. The wait goes on, and the question is owed.
    #[cfg(any(target_os = "macos", test))]
    pub(crate) fn dismissed(&mut self, turn: Turn) -> bool {
        match &mut self.held {
            Some(held) if held.turn == turn && held.asking => {
                held.asking = false;
                true
            }
            _ => false,
        }
    }

    /// The person's answer, or nothing when the question is no longer open.
    pub(crate) fn answered(&mut self, leave: bool) -> Option<End> {
        if !self.held.as_ref()?.asking {
            return None;
        }
        if leave {
            return self.go();
        }
        let held = self.held.take()?;
        Some(End {
            reply: held.owed.then_some(false),
            go: None,
        })
    }

    fn go(&mut self) -> Option<End> {
        let held = self.held.take()?;
        if held.owed {
            return Some(End {
                reply: Some(true),
                go: None,
            });
        }
        self.pass = held.app;
        if !held.app {
            // The page goes with its window, and the app may live on.
            self.unsaved = false;
        }
        Some(End {
            reply: None,
            go: Some(if held.app { Way::App } else { Way::Window }),
        })
    }
}

#[cfg(test)]
#[path = "rule_tests.rs"]
mod tests;
