//! What a note is searched by, and the search itself: any piece of its name or
//! of its text, whatever the case. The words are kept once, in lower case, with
//! the note's row, and nothing else in the app holds the text of every note.
//!
//! The rules are those of `searchNotes` in `ui/note-search.ts`, which a screen
//! with no host behind it works by; `fixtures/notes/search.json` holds the two
//! to one answer.

use std::sync::Arc;

use super::note_row::is_space;
use super::NoteRow;

/// What a note with no name is called on the screen, and so found by.
const UNTITLED: &str = "Без названия";
/// How many notes are looked through between two looks at whether to go on.
const STRETCH: usize = 64;

/// The name, a space and the text, all in lower case.
#[derive(Clone, Debug, PartialEq)]
pub struct Words {
    all: Box<str>,
    /// Where the name ends.
    name: usize,
}

impl Words {
    pub fn new(title: &str, text: &str) -> Self {
        let title = title.trim_matches(is_space);
        let mut all = if title.is_empty() { UNTITLED } else { title }.to_lowercase();
        let name = all.len();
        all.push(' ');
        all.push_str(&text.to_lowercase());
        Self {
            all: all.into(),
            name,
        }
    }

    pub fn name(&self) -> &str {
        &self.all[..self.name]
    }

    pub fn text(&self) -> &str {
        &self.all[self.name + 1..]
    }
}

/// Who asks: the two have never had one rule.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Search {
    /// The library: every note with the piece in its name or in its text.
    Library,
    /// The palette: the first so many, and the piece may begin in the name and
    /// end in the text.
    Palette(usize),
}

/// The notes found, or, when they are the most of the library, the others:
/// a hundred thousand ids are megabytes on their way to the screen.
#[derive(Debug, PartialEq)]
pub struct Found<'a> {
    pub ids: Vec<&'a str>,
    pub except: bool,
}

impl Search {
    /// The screen's lower case knows fewer letters than ours, so `needle` goes
    /// through ours too. `None` when `stop` said to stop.
    pub fn run<'a>(
        self,
        notes: &'a [Arc<NoteRow>],
        needle: &str,
        stop: impl Fn() -> bool,
    ) -> Option<Found<'a>> {
        let needle = &needle.to_lowercase();
        let limit = match self {
            Self::Library => notes.len(),
            Self::Palette(limit) => limit,
        };
        let mut hits = Vec::new();
        for (part, stretch) in notes.chunks(STRETCH).enumerate() {
            if hits.len() >= limit {
                break;
            }
            if stop() {
                return None;
            }
            let found = (part * STRETCH..).zip(stretch);
            hits.extend(
                found
                    .filter(|(_, note)| self.meets(&note.words, needle))
                    .map(|(at, _)| at),
            );
        }
        hits.truncate(limit);
        let except = self == Self::Library && hits.len() > notes.len() / 2;
        let ids = if except {
            let mut hits = hits.into_iter().peekable();
            (notes.iter().enumerate())
                .filter(|(at, _)| hits.next_if_eq(at).is_none())
                .map(|(_, note)| &*note.id)
                .collect()
        } else {
            hits.into_iter().map(|at| &*notes[at].id).collect()
        };
        Some(Found { ids, except })
    }

    fn meets(self, words: &Words, needle: &str) -> bool {
        match self {
            Self::Library => words.name().contains(needle) || words.text().contains(needle),
            Self::Palette(_) => words.all.contains(needle),
        }
    }
}

#[cfg(test)]
#[path = "note_search_tests.rs"]
mod tests;
