use super::*;

const QUIT: End = End {
    reply: None,
    go: Some(Way::App),
};
const STAY: End = End {
    reply: None,
    go: None,
};

fn unsaved() -> Leave {
    let mut leave = Leave::default();
    leave.set_unsaved(true);
    leave
}

#[test]
fn nothing_unsaved_goes_at_once() {
    for way in [Way::App, Way::Session, Way::Window] {
        assert_eq!(Leave::default().ask(way), (Answer::Now, None));
    }
}

#[test]
fn a_quit_waits_for_the_save_and_then_passes_once() {
    let mut leave = unsaved();
    assert_eq!(leave.ask(Way::App), (Answer::No, Some(1)));
    assert_eq!(leave.set_unsaved(false), Some(QUIT));
    leave.set_unsaved(true);
    assert_eq!(leave.ask(Way::App), (Answer::Now, None), "its own quit");
    assert_eq!(leave.ask(Way::App), (Answer::No, Some(2)), "a new one");
}

#[test]
fn a_second_quit_neither_passes_nor_asks_twice() {
    let mut leave = unsaved();
    leave.ask(Way::App);
    assert_eq!(leave.ask(Way::App), (Answer::No, None));
    assert!(leave.timed_out(1));
    assert!(!leave.timed_out(1), "one question");
    assert_eq!(leave.ask(Way::App), (Answer::No, None));
    assert_eq!(leave.answered(true), Some(QUIT));
    assert_eq!(leave.answered(true), None);
}

#[test]
fn a_save_that_comes_with_the_question_open_ends_it() {
    let mut leave = unsaved();
    leave.ask(Way::App);
    assert!(leave.timed_out(1));
    assert_eq!(leave.set_unsaved(false), Some(QUIT));
    assert_eq!(leave.answered(false), None, "the question is gone");
}

/// A quit from the Dock or the system takes the sheet down with no answer: that
/// is not «Остаться», and the same wait puts the question again.
#[test]
fn a_question_taken_away_is_put_again() {
    let mut leave = unsaved();
    leave.ask(Way::App);
    assert!(!leave.dismissed(1), "nothing was asked yet");
    leave.timed_out(1);
    assert!(leave.dismissed(1));
    assert_eq!(leave.ask(Way::Session), (Answer::Later, None));
    assert!(!leave.dismissed(1), "taken away once");
    assert!(leave.timed_out(1));
    assert!(!leave.dismissed(2), "another wait's question");
    let end = leave.answered(false).unwrap();
    assert_eq!((end.reply, end.go), (Some(false), None));
    assert!(!leave.dismissed(1), "answered");
}

#[test]
fn staying_ends_the_wait_and_the_next_quit_starts_over() {
    let mut leave = unsaved();
    leave.ask(Way::App);
    leave.timed_out(1);
    assert_eq!(leave.answered(false), Some(STAY));
    assert_eq!(leave.set_unsaved(false), None, "a later save quits nothing");
    leave.set_unsaved(true);
    assert_eq!(leave.ask(Way::App), (Answer::No, Some(2)));
    assert!(
        !leave.timed_out(1),
        "the first wait's clock is not this one's"
    );
}

#[test]
fn the_session_gets_one_answer_on_every_outcome() {
    type Step = fn(&mut Leave) -> Option<End>;
    let outcomes: [(Step, bool); 3] = [
        (|leave| leave.answered(false), false),
        (|leave| leave.answered(true), true),
        (|leave| leave.set_unsaved(false), true),
    ];
    for (outcome, reply) in outcomes {
        let mut leave = unsaved();
        assert_eq!(leave.ask(Way::App), (Answer::No, Some(1)));
        leave.timed_out(1);
        // The question is open already when the session ends, and asks twice.
        assert_eq!(leave.ask(Way::Session), (Answer::Later, None));
        let end = End {
            reply: Some(reply),
            go: None,
        };
        assert_eq!(outcome(&mut leave), Some(end));
        assert_eq!(leave.answered(true), None);
        assert_eq!(leave.set_unsaved(false), None);
    }
}

#[test]
fn a_window_goes_alone_unless_a_quit_joined_it() {
    let mut leave = unsaved();
    assert_eq!(leave.ask(Way::Window), (Answer::No, Some(1)));
    leave.timed_out(1);
    let end = leave.answered(true).unwrap();
    assert_eq!((end.reply, end.go), (None, Some(Way::Window)));
    assert_eq!(
        leave.ask(Way::App),
        (Answer::Now, None),
        "the dropped text went with its window"
    );

    let mut leave = unsaved();
    leave.ask(Way::Window);
    leave.ask(Way::App);
    assert_eq!(leave.set_unsaved(false), Some(QUIT));
}
