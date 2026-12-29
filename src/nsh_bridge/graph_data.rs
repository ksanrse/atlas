//! The graph's records and links as they are kept: once, flat, and shared by
//! the feed, the model and the GPU buffers. Nodes are numbered with the linked
//! ones first: the view without the unlinked records is the beginning of the
//! same lists.

use std::sync::Arc;

/// The kind of record a node stands for; the number picks its colour.
pub(crate) const NOTE: u8 = 0;
pub(crate) const JOURNAL: u8 = 1;
pub(crate) const TASK: u8 = 2;
pub(crate) const PROJECT: u8 = 3;
pub(crate) const GAME: u8 = 4;
pub(crate) const TRAINING: u8 = 5;
pub(crate) const KINDS: usize = 6;

/// Each kind as the screens know it (`ui/graph-kinds.ts`) and as the graph
/// names it under the pointer.
pub(crate) const KIND_KEYS: [&str; KINDS] =
    ["note", "journal", "task", "project", "game", "training"];
pub(crate) const KIND_NAMES: [&str; KINDS] = [
    "Заметка",
    "Запись дневника",
    "Задача",
    "Проект",
    "Игра",
    "Тренировка",
];

/// What tells a node apart from every other: a note's own id, and for the
/// other kinds the id behind a mark no note's id starts with.
pub(crate) fn key(kind: u8, id: &str) -> String {
    if kind == NOTE {
        id.to_owned()
    } else {
        format!("\u{1f}{kind}{id}")
    }
}

/// The record's own id, out of its key.
pub(crate) fn record_id(kind: u8, key: &str) -> &str {
    if kind == NOTE {
        key
    } else {
        key.get(2..).unwrap_or_default()
    }
}

/// What a node stands for, in four bytes: the record's number in the list the
/// screen was sent, and its kind.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) struct Record(u32);

impl Record {
    pub(crate) fn new(number: u32, kind: u8) -> Self {
        Self((number & 0x00ff_ffff) | (u32::from(kind) << 24))
    }

    pub(crate) fn number(self) -> u32 {
        self.0 & 0x00ff_ffff
    }

    pub(crate) fn kind(self) -> u8 {
        (self.0 >> 24) as u8
    }
}

/// Strings laid end to end: four bytes each besides their text.
#[derive(Default, PartialEq)]
pub(crate) struct Names {
    text: String,
    ends: Vec<u32>,
}

impl Names {
    pub(crate) fn push(&mut self, name: &str) {
        self.text.push_str(name);
        self.ends.push(self.text.len() as u32);
    }

    pub(crate) fn get(&self, i: usize) -> Option<&str> {
        let end = *self.ends.get(i)? as usize;
        let start = i
            .checked_sub(1)
            .map_or(0, |before| self.ends[before] as usize);
        self.text.get(start..end)
    }

    pub(crate) fn shrink(&mut self) {
        self.text.shrink_to_fit();
        self.ends.shrink_to_fit();
    }

    #[cfg(feature = "graph-profile")]
    pub(crate) fn bytes(&self) -> usize {
        self.text.capacity() + self.ends.capacity() * 4
    }
}

/// Every record and every link between two of them.
#[derive(Default)]
pub(crate) struct Library {
    /// The key of each node.
    pub(crate) ids: Names,
    pub(crate) records: Vec<Record>,
    /// Node numbers, source and target, in no order of record or place, so
    /// that any stretch of the list is a fair sample of it.
    pub(crate) links: Arc<[[u32; 2]]>,
    /// How many nodes, from the first, have a link: the ones seen while
    /// «Показывать без связей» is off.
    pub(crate) standing: usize,
    /// Titles of the records that are not notes, by the record's number: the
    /// screen names notes itself.
    pub(crate) titles: Arc<Names>,
}

impl Library {
    /// Numbers the nodes in the order a view takes them, and renames the
    /// links to match. `links` count nodes as `records` lists them.
    pub(crate) fn arranged<'a>(
        records: &[Record],
        key: impl Fn(usize) -> &'a str,
        mut links: Vec<[u32; 2]>,
        titles: Arc<Names>,
    ) -> Self {
        let mut linked = vec![false; records.len()];
        for &end in links.iter().flatten() {
            linked[end as usize] = true;
        }
        let mut node = vec![0u32; records.len()];
        let mut ids = Names::default();
        let mut ordered = Vec::with_capacity(records.len());
        let mut standing = 0;
        for wanted in [true, false] {
            for (i, &record) in records.iter().enumerate() {
                if linked[i] == wanted {
                    node[i] = ordered.len() as u32;
                    ordered.push(record);
                    ids.push(key(i));
                }
            }
            if wanted {
                standing = ordered.len();
            }
        }
        ids.shrink();
        for link in &mut links {
            *link = link.map(|end| node[end as usize]);
        }
        Self {
            ids,
            records: ordered,
            links: links.into(),
            standing,
            titles,
        }
    }

    /// The library without the kinds whose bits are set in `hidden`: their
    /// nodes, and every link that ends at one.
    fn without(&self, hidden: u8) -> Self {
        let shown = |record: &Record| hidden & (1 << record.kind()) == 0;
        let mut node = vec![u32::MAX; self.records.len()];
        let mut from = Vec::new();
        let mut records = Vec::new();
        for (i, record) in self.records.iter().enumerate() {
            if shown(record) {
                node[i] = records.len() as u32;
                records.push(*record);
                from.push(i);
            }
        }
        let links = self
            .links
            .iter()
            .map(|link| link.map(|end| node[end as usize]))
            .filter(|link| !link.contains(&u32::MAX))
            .collect();
        let key = |i: usize| self.ids.get(from[i]).unwrap_or_default();
        Self::arranged(&records, key, links, self.titles.clone())
    }

    /// Of each kind: how many records there are, and how many of them are
    /// drawn while the kind is on, with the other kinds left as `hidden` has
    /// them.
    pub(crate) fn counts(&self, with_unlinked: bool, hidden: u8) -> [(u32, u32); KINDS] {
        let kind = |i: usize| usize::from(self.records[i].kind()) % KINDS;
        let mut drawn = vec![with_unlinked; self.records.len()];
        if !with_unlinked {
            for &[a, b] in self.links.iter() {
                let (a, b) = (a as usize, b as usize);
                for (node, other) in [(a, b), (b, a)] {
                    drawn[node] |= kind(other) == kind(node) || hidden & (1 << kind(other)) == 0;
                }
            }
        }
        let mut counts = [(0, 0); KINDS];
        for (i, drawn) in drawn.into_iter().enumerate() {
            let count = &mut counts[kind(i)];
            count.0 += 1;
            count.1 += u32::from(drawn);
        }
        counts
    }
}

/// The part of a library a view shows.
#[derive(Clone, Default)]
pub(crate) struct GraphData {
    library: Arc<Library>,
    count: usize,
}

impl GraphData {
    pub(crate) fn new(library: Arc<Library>, with_unlinked: bool) -> Self {
        let count = if with_unlinked {
            library.records.len()
        } else {
            library.standing
        };
        Self { library, count }
    }

    /// The same with the kinds in `hidden` (a bit each) left out.
    pub(crate) fn view(library: Arc<Library>, hidden: u8, with_unlinked: bool) -> Self {
        let absent = hidden == 0
            || !library
                .records
                .iter()
                .any(|record| hidden & (1 << record.kind()) != 0);
        if absent {
            Self::new(library, with_unlinked)
        } else {
            Self::new(Arc::new(library.without(hidden)), with_unlinked)
        }
    }

    /// The title the host holds for node `i`; `None` for a note.
    pub(crate) fn title(&self, i: usize) -> Option<&str> {
        let record = self.records().get(i)?;
        if record.kind() == NOTE {
            return None;
        }
        self.library.titles.get(record.number() as usize)
    }

    pub(crate) fn len(&self) -> usize {
        self.count
    }

    pub(crate) fn records(&self) -> &[Record] {
        &self.library.records[..self.count]
    }

    pub(crate) fn links(&self) -> &Arc<[[u32; 2]]> {
        &self.library.links
    }

    pub(crate) fn id(&self, i: usize) -> Option<&str> {
        if i < self.count {
            self.library.ids.get(i)
        } else {
            None
        }
    }

    pub(crate) fn library(&self) -> &Arc<Library> {
        &self.library
    }

    /// True when both show the same records, in the same order, linked alike.
    pub(crate) fn same_graph(&self, other: &Self) -> bool {
        self.count == other.count
            && (Arc::ptr_eq(&self.library, &other.library)
                || (self.links() == other.links()
                    && (0..self.count).all(|i| self.id(i) == other.id(i))))
    }
}
