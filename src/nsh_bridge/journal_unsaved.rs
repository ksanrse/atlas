//! Voice takes the Engine did not store. The recording exists nowhere else, so
//! it stays here, in memory, until a retry saves it or the person deletes it.

use serde_json::{json, Value};

use crate::store::{now_iso, JournalEntry};

#[derive(Default)]
pub(super) struct Unsaved(Vec<JournalEntry>);

impl Unsaved {
    /// One write of a take: a failed one keeps it, a stored one drops the copy.
    pub(super) fn save<E>(
        &mut self,
        id: &str,
        text: &str,
        voice: Value,
        create: impl FnOnce(&str, Value) -> Result<JournalEntry, E>,
    ) -> Result<JournalEntry, E> {
        let result = create(text, voice.clone());
        match &result {
            Ok(_) => {
                self.remove(id);
            }
            Err(_) if self.0.iter().all(|entry| entry.id != id) => {
                let mut entry = JournalEntry::demo(id, text, &now_iso());
                entry.voice = Some(voice);
                self.0.push(entry);
            }
            Err(_) => {}
        }
        result
    }

    /// `None` when nothing is kept under `id`: a second press of the retry
    /// button must not store the take twice.
    pub(super) fn retry<E>(
        &mut self,
        id: &str,
        create: impl FnOnce(&str, Value) -> Result<JournalEntry, E>,
    ) -> Option<Result<JournalEntry, E>> {
        let entry = self.0.iter().find(|entry| entry.id == id)?;
        let (text, voice) = (entry.text.clone(), entry.voice.clone()?);
        Some(self.save(id, &text, voice, create))
    }

    pub(super) fn remove(&mut self, id: &str) -> bool {
        let before = self.0.len();
        self.0.retain(|entry| entry.id != id);
        self.0.len() != before
    }

    /// The journal as the screen shows it: what the Engine holds, plus the kept
    /// takes marked as not saved, oldest first.
    pub(super) fn listing(&self, entries: &[JournalEntry]) -> Value {
        let mut all: Vec<(&JournalEntry, bool)> = entries
            .iter()
            .map(|entry| (entry, false))
            .chain(self.0.iter().map(|entry| (entry, true)))
            .collect();
        all.sort_by(|(a, _), (b, _)| a.created_at.cmp(&b.created_at).then(a.id.cmp(&b.id)));
        json!(all
            .into_iter()
            .map(|(entry, unsaved)| {
                let mut value = super::journal_entry_json(entry);
                if unsaved {
                    value["unsaved"] = Value::Bool(true);
                }
                value
            })
            .collect::<Vec<_>>())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn refused(_: &str, _: Value) -> Result<JournalEntry, &'static str> {
        Err("engine is down")
    }

    fn stored(text: &str, voice: Value) -> Result<JournalEntry, &'static str> {
        let mut entry = JournalEntry::demo("saved", text, "2026-01-02T00:00:00.000Z");
        entry.voice = Some(voice);
        Ok(entry)
    }

    #[test]
    fn a_failed_voice_save_keeps_the_take_and_a_retry_stores_it_once() {
        let voice = json!({"data": "opus"});
        let mut unsaved = Unsaved::default();
        assert!(unsaved.save("take", "", voice.clone(), refused).is_err());

        let shown = unsaved.listing(&[]);
        assert_eq!(shown[0]["id"], "take");
        assert_eq!(shown[0]["voice"], voice);
        assert_eq!(shown[0]["unsaved"], true);

        assert!(matches!(unsaved.retry("take", refused), Some(Err(_))));
        assert_eq!(unsaved.listing(&[]).as_array().map(Vec::len), Some(1));

        assert!(matches!(unsaved.retry("take", stored), Some(Ok(_))));
        assert_eq!(unsaved.listing(&[]), json!([]));
        assert!(unsaved.retry("take", stored).is_none());
    }
}
