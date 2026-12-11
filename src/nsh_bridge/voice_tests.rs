//! A window that closes while a voice note is being recorded: the bridge goes
//! with it, and the drop has to end the recording (`ATL-15`).

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

use super::Voice;

/// The level thread draws the microphone's loudness fifty times a second. No
/// `voice.stop` comes when the window is closed, so only the drop can raise
/// the stop flag — a recorder in the test would need a real microphone.
#[test]
fn dropping_the_voice_stops_the_level_thread() {
    let stop = Arc::new(AtomicBool::new(false));
    let mut voice = Voice::default();
    voice.level_stop = Some(stop.clone());
    drop(voice);
    assert!(stop.load(Ordering::Acquire));
}
