//! The graph's records and links as they are kept: once, flat, and shared by
//! the feed, the model and the GPU buffers. Nodes are numbered with the linked
//! notes first, so the view without the others is the beginning of the same
//! lists.

use std::sync::Arc;

/// The kind of record a node stands for.
pub(crate) const NOTE: u8 = 0;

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

/// Every note and every link between two of them.
#[derive(Default)]
pub(crate) struct Library {
    /// The note of each node.
    pub(crate) ids: Names,
    pub(crate) records: Vec<Record>,
    /// Node numbers, source and target, in no order of note or place, so that
    /// any stretch of the list is a fair sample of it.
    pub(crate) links: Arc<[[u32; 2]]>,
    /// How many nodes, from the first, have a link.
    pub(crate) linked: usize,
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
            library.linked
        };
        Self { library, count }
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

    /// True when both show the same notes, in the same order, linked alike.
    pub(crate) fn same_graph(&self, other: &Self) -> bool {
        self.count == other.count
            && (Arc::ptr_eq(&self.library, &other.library)
                || (self.links() == other.links()
                    && (0..self.count).all(|i| self.id(i) == other.id(i))))
    }
}
