//! The note graph a view shows: who links to whom, where each note stands and
//! where the person left the camera.

use std::sync::{Mutex, PoisonError};

use super::graph_data::GraphData;
use super::graph_layout::Layout;
use super::graph_places::{places, relinked, saved_places};
use super::graph_sim::Params;
use super::graph_store::{self, Saved};

#[derive(Clone, Copy)]
pub(crate) struct Camera {
    pub(crate) zoom: f32,
    pub(crate) pan: (f32, f32),
    /// Still framing the whole graph: the person has not moved the view.
    pub(crate) follows: bool,
    /// The closest it may frame the graph from: set where the person began to
    /// change the forces, or a graph made smaller would look the same.
    pub(crate) closest: Option<f32>,
}

impl Default for Camera {
    fn default() -> Self {
        Self {
            zoom: 1.0,
            pan: (0.0, 0.0),
            follows: true,
            closest: None,
        }
    }
}

/// Where the graph was left: the next visit opens on the same notes in the
/// same places without laying them out again.
struct Left {
    data: GraphData,
    places: Vec<[f32; 2]>,
    camera: Camera,
}

static LEFT: Mutex<Option<Left>> = Mutex::new(None);

fn left() -> std::sync::MutexGuard<'static, Option<Left>> {
    LEFT.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Default)]
pub(crate) struct Model {
    pub(crate) data: GraphData,
    /// The radius of each node in graph units, times 256.
    pub(crate) radius: Vec<u16>,
    pub(crate) positions: Vec<[f32; 2]>,
    /// The box the places fill: its lowest and highest corner.
    pub(crate) extent: ([f32; 2], [f32; 2]),
    /// The usual distance between neighbouring nodes.
    pub(crate) spacing: f32,
    pub(crate) camera: Camera,
    pub(crate) layout: Option<Layout>,
    /// The forces the person chose.
    params: Params,
    /// Whether the screen has told the forces: the first ones told are those
    /// the kept places already answer to.
    told: bool,
    /// Counts the changes of the notes and links, and of the places.
    pub(crate) data_version: u64,
    pub(crate) places_version: u64,
    /// The layout's own count of the places last taken.
    seen: u64,
}

/// The distance between neighbouring nodes where most of them are: the room
/// of a cell shared among as many as the cell of a usual node holds, so that a
/// thin ring around a tight core does not count for much.
fn spacing(places: &[[f32; 2]], (low, high): ([f32; 2], [f32; 2])) -> f32 {
    let side = (places.len() as f32 / 4.0).sqrt().clamp(1.0, 256.0) as usize;
    let cell = [0, 1].map(|axis| (high[axis] - low[axis]).max(1.0) / side as f32);
    let mut held = vec![0u32; side * side];
    for place in places {
        let at = |axis: usize| (((place[axis] - low[axis]) / cell[axis]) as usize).min(side - 1);
        held[at(1) * side + at(0)] += 1;
    }
    let squares: f64 = held.iter().map(|&n| f64::from(n) * f64::from(n)).sum();
    let beside = squares / places.len().max(1) as f64;
    (f64::from(cell[0] * cell[1]) / beside.max(1.0)).sqrt() as f32
}

impl Model {
    pub(crate) fn new() -> Self {
        let camera = left()
            .as_ref()
            .map_or_else(Camera::default, |left| left.camera);
        let mut model = Self::default();
        model.camera = camera;
        model
    }

    /// The radius of node `i` in graph units.
    pub(crate) fn radius(&self, i: usize) -> f32 {
        f32::from(self.radius[i]) / 256.0
    }

    /// Takes the person's forces. `warm`: they have just changed, so the
    /// graph moves to them; otherwise the places already answer to them.
    pub(crate) fn tune(&mut self, params: Params, warm: bool) {
        let warm = std::mem::replace(&mut self.told, true) && warm;
        if params == self.params {
            return;
        }
        self.params = params;
        if warm && self.camera.follows {
            self.camera.closest.get_or_insert(self.camera.zoom);
        }
        if let Some(layout) = &self.layout {
            layout.tune(params, warm);
        }
    }

    /// Takes the notes and their links. A link added or removed warms the
    /// layout a little.
    pub(crate) fn set_data(&mut self, data: GraphData) {
        if data.same_graph(&self.data) {
            self.data = data;
            return;
        }
        let mut degree = vec![0u32; data.len()];
        for &end in data.links().iter().flatten() {
            degree[end as usize] += 1;
        }
        let most = degree.iter().copied().max().unwrap_or(0).max(1) as f32;
        let radius: Vec<f32> = degree
            .iter()
            .map(|&links| 6.0 + 14.0 * (links as f32 / most).sqrt())
            .collect();
        let first = self.data.len() == 0;
        let (positions, mut alpha) = if first {
            match &*left() {
                Some(left) => places(&data, &degree, &left.data, &left.places),
                None => {
                    let saved = graph_store::here().map(|path| Saved::read(&path));
                    saved_places(&data, &degree, &saved.unwrap_or_default())
                }
            }
        } else {
            self.sync();
            places(&data, &degree, &self.data, &self.positions)
        };
        if !first && alpha == 0.0 {
            alpha = 0.1;
        }
        let changed = relinked(&data, &degree, &self.data);
        self.layout = Some(Layout::start(
            self.params,
            &positions,
            &radius,
            data.links().clone(),
            &changed,
            alpha as f32,
        ));
        self.radius = radius.iter().map(|r| (r * 256.0) as u16).collect();
        self.data = data;
        self.positions = positions;
        self.data_version += 1;
        self.places_version += 1;
        self.seen = 0;
        self.measure();
        self.sync();
    }

    /// Writes the places to disk, off this thread.
    fn keep(&self) {
        let Some(path) = graph_store::here() else {
            return;
        };
        let saved = Saved::new(
            self.positions
                .iter()
                .enumerate()
                .filter_map(|(i, &place)| Some((self.data.id(i)?, place))),
        );
        std::thread::spawn(move || {
            if let Err(error) = saved.write(&path) {
                eprintln!("[atlas-graph] cannot keep the places: {error}");
            }
        });
    }

    fn measure(&mut self) {
        let mut low = [f32::MAX; 2];
        let mut high = [f32::MIN; 2];
        // A note the layout has not placed yet is NaN, which `min` passes by.
        for &[x, y] in &self.positions {
            low = [low[0].min(x), low[1].min(y)];
            high = [high[0].max(x), high[1].max(y)];
        }
        self.extent = (low, high);
        self.spacing = spacing(&self.positions, self.extent);
    }

    /// The share of the graph's box that a view `size` across has in sight.
    #[cfg(target_os = "macos")]
    pub(crate) fn in_sight(&self, size: (f32, f32)) -> f32 {
        let (low, high) = self.extent;
        let part = |axis: usize, length: f32| {
            let half = length / 2.0;
            let from = (-half - [self.camera.pan.0, self.camera.pan.1][axis]) / self.camera.zoom;
            let to = from + length / self.camera.zoom;
            let span = high[axis] - low[axis];
            if span > 0.0 {
                ((to.min(high[axis]) - from.max(low[axis])) / span).clamp(0.0, 1.0)
            } else {
                1.0
            }
        };
        part(0, size.0) * part(1, size.1)
    }

    /// Takes the layout's latest positions; true while it still runs.
    pub(crate) fn sync(&mut self) -> bool {
        let Some(layout) = &self.layout else {
            return false;
        };
        let positions = &mut self.positions;
        let (running, version) = layout.read(self.seen, |places| {
            positions.clear();
            positions.extend_from_slice(places);
        });
        if version != self.seen {
            self.seen = version;
            self.places_version += 1;
            self.measure();
            // A settled layout is kept for the next run of the app.
            // Version 1 is the start itself: nothing was worked out.
            if !running && version > 1 {
                self.keep();
            }
        }
        running
    }
}

impl Drop for Model {
    fn drop(&mut self) {
        if self.data.len() == 0 {
            return;
        }
        self.sync();
        *left() = Some(Left {
            data: std::mem::take(&mut self.data),
            places: std::mem::take(&mut self.positions),
            camera: self.camera,
        });
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::super::graph_data::{Library, Names, Record, NOTE};
    use super::*;

    fn numbered(ids: &[&str], links: &[[u32; 2]], first: u32) -> GraphData {
        let mut names = Names::default();
        ids.iter().for_each(|id| names.push(id));
        let library = Library {
            ids: names,
            records: (0..ids.len() as u32)
                .map(|i| Record::new(first + i, NOTE))
                .collect(),
            links: links.into(),
            titles: Default::default(),
        };
        GraphData::new(Arc::new(library))
    }

    fn data(ids: &[&str], links: &[[u32; 2]]) -> GraphData {
        numbered(ids, links, 0)
    }

    /// Leaving the page and coming back shows the same places and camera, and
    /// a new note stands by the one it links to.
    #[test]
    fn the_graph_comes_back_where_it_was_left() {
        let mut model = Model::new();
        model.set_data(data(&["a", "b"], &[[0, 1]]));
        while model.sync() {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        model.camera = Camera {
            zoom: 2.0,
            pan: (10.0, 20.0),
            follows: false,
            closest: None,
        };
        let left = model.positions.clone();
        drop(model);
        let mut again = Model::new();
        again.set_data(data(&["a", "b"], &[[0, 1]]));
        assert!(!again.sync());
        assert_eq!(again.positions, left);
        assert_eq!(again.camera.zoom, 2.0);
        again.set_data(data(&["a", "b", "c"], &[[0, 1], [1, 2]]));
        let (b, c) = (again.positions[1], again.positions[2]);
        assert!((b[0] - c[0]).hypot(b[1] - c[1]) < 100.0);
    }

    /// A note that is not drawn moves the others along the list: the graph
    /// takes their new numbers and stands still.
    #[test]
    fn new_numbers_alone_do_not_move_the_graph() {
        let mut model = Model::new();
        model.set_data(data(&["n1", "n2"], &[[0, 1]]));
        while model.sync() {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        let before = model.positions.clone();
        model.set_data(numbered(&["n1", "n2"], &[[0, 1]], 1));
        assert_eq!(model.data.records()[1].number(), 2);
        assert!(!model.sync());
        assert_eq!(model.positions, before);
    }
}
