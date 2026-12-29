//! Edits of journal entries as the screen sends them: each names the version
//! its editor opened.
use super::{Engine, EngineError, JournalEntry};

/// Remembers the last edit stored from here. A second press on save leaves the
/// screen before the answer to the first one, so it still names the version the
/// first one replaced: that is the person's own text, not somebody else's.
#[derive(Default)]
pub struct JournalEdits {
    own: Option<OwnEdit>,
}

struct OwnEdit {
    id: String,
    opened: String,
    stored: String,
}

impl JournalEdits {
    pub fn save(
        &mut self,
        engine: &Engine,
        id: &str,
        version: &str,
        text: &str,
    ) -> Result<JournalEntry, EngineError> {
        let expected = match &self.own {
            Some(own) if own.id == id && own.opened == version => &own.stored,
            _ => version,
        };
        let entry = engine.journal_update(id, expected, text)?;
        self.own = Some(OwnEdit {
            id: id.to_owned(),
            opened: version.to_owned(),
            stored: entry.version.clone(),
        });
        Ok(entry)
    }
}
