//! The note graph a view shows: who links to whom, where each note stands and
//! where the person left the camera.

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};

use super::graph_layout::Layout;

#[derive(Clone, Default)]
pub(crate) struct GraphData {
    pub(crate) ids: Vec<String>,
    /// Where each note stands in the list the screen was sent.
    pub(crate) numbers: Vec<u32>,
    /// Node indices, source and target.
    pub(crate) links: Vec<(u32, u32)>,
}

#[derive(Clone, Copy)]
pub(crate) struct Camera {
    pub(crate) zoom: f32,
    pub(crate) pan: (f32, f32),
    /// Still framing the whole graph: the person has not moved the view.
    pub(crate) follows: bool,
}

impl Default for Camera {
    fn default() -> Self {
        Self {
            zoom: 1.0,
            pan: (0.0, 0.0),
            follows: true,
        }
    }
}

/// Where the graph was left: the next visit opens on the same notes in the
/// same places without laying them out again.
#[derive(Default)]
struct Left {
    places: HashMap<String, (f32, f32)>,
    camera: Camera,
}

static LEFT: Mutex<Option<Left>> = Mutex::new(None);

pub(crate) struct Model {
    pub(crate) data: GraphData,
    pub(crate) radius: Vec<f32>,
    pub(crate) neighbours: Vec<Vec<u32>>,
    pub(crate) positions: Vec<(f32, f32)>,
    pub(crate) camera: Camera,
    pub(crate) layout: Option<Layout>,
}

impl Default for Model {
    fn default() -> Self {
        let camera = LEFT
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .as_ref()
            .map_or_else(Camera::default, |left| left.camera);
        Self {
            data: GraphData::default(),
            radius: Vec::new(),
            neighbours: Vec::new(),
            positions: Vec::new(),
            camera,
            layout: None,
        }
    }
}

/// Where each note starts, and how warm the layout begins: notes seen before
/// keep their places, a new one stands by a neighbour, and a graph nobody has
/// seen opens as a spiral with the hubs in the middle.
fn places(
    data: &GraphData,
    neighbours: &[Vec<u32>],
    by_degree: &[u32],
    known: &HashMap<String, (f32, f32)>,
) -> (Vec<(f32, f32)>, f64) {
    let spiral = |i: usize| {
        let r = 30.0 * (i as f32 + 0.5).sqrt();
        let angle = i as f32 * 2.399_963;
        (r * angle.cos(), r * angle.sin())
    };
    let mut places = vec![(0.0, 0.0); data.ids.len()];
    let mut missing = 0usize;
    for (rank, &i) in by_degree.iter().enumerate() {
        let i = i as usize;
        places[i] = if let Some(&place) = known.get(&data.ids[i]) {
            place
        } else {
            missing += 1;
            neighbours[i]
                .iter()
                .find_map(|&n| known.get(&data.ids[n as usize]))
                .map_or_else(
                    || spiral(rank),
                    |&(x, y)| {
                        let (dx, dy) = spiral(rank % 8);
                        (x + dx, y + dy)
                    },
                )
        };
    }
    let alpha = if missing == 0 {
        0.0
    } else if missing * 2 > data.ids.len() {
        1.0
    } else {
        0.3
    };
    (places, alpha)
}

impl Model {
    /// Takes the notes and their links. A link added or removed warms the
    /// layout a little.
    pub(crate) fn set_data(&mut self, data: GraphData) {
        if data.ids == self.data.ids && data.links == self.data.links {
            self.data.numbers = data.numbers;
            return;
        }
        let count = data.ids.len();
        let mut neighbours = vec![Vec::new(); count];
        for &(a, b) in &data.links {
            neighbours[a as usize].push(b);
            neighbours[b as usize].push(a);
        }
        let most = neighbours.iter().map(Vec::len).max().unwrap_or(0).max(1) as f32;
        let radius: Vec<f32> = neighbours
            .iter()
            .map(|n| 6.0 + 14.0 * (n.len() as f32 / most).sqrt())
            .collect();
        let mut by_degree: Vec<u32> = (0..count as u32).collect();
        by_degree.sort_by_key(|&i| std::cmp::Reverse(neighbours[i as usize].len()));

        let first = self.data.ids.is_empty();
        let known: HashMap<String, (f32, f32)> = if first {
            LEFT.lock()
                .unwrap_or_else(PoisonError::into_inner)
                .as_ref()
                .map(|left| left.places.clone())
                .unwrap_or_default()
        } else {
            self.sync();
            self.data
                .ids
                .iter()
                .cloned()
                .zip(self.positions.iter().copied())
                .collect()
        };
        let (positions, mut alpha) = places(&data, &neighbours, &by_degree, &known);
        if !first && alpha == 0.0 {
            alpha = 0.1;
        }
        self.layout = Some(Layout::start(&positions, &radius, &data.links, alpha));
        self.data = data;
        self.neighbours = neighbours;
        self.radius = radius;
        self.positions = positions;
    }

    /// Takes the layout's latest positions; true while it still runs.
    pub(crate) fn sync(&mut self) -> bool {
        self.layout
            .as_ref()
            .is_some_and(|layout| layout.read(&mut self.positions))
    }
}

impl Drop for Model {
    fn drop(&mut self) {
        if self.data.ids.is_empty() {
            return;
        }
        self.sync();
        let places = std::mem::take(&mut self.data.ids)
            .into_iter()
            .zip(self.positions.iter().copied())
            .collect();
        *LEFT.lock().unwrap_or_else(PoisonError::into_inner) = Some(Left {
            places,
            camera: self.camera,
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn data(ids: &[&str], links: &[(u32, u32)]) -> GraphData {
        GraphData {
            ids: ids.iter().map(|id| (*id).to_owned()).collect(),
            numbers: (0..ids.len() as u32).collect(),
            links: links.to_vec(),
        }
    }

    /// Leaving the page and coming back shows the same places and camera, and
    /// a new note stands by the one it links to.
    #[test]
    fn the_graph_comes_back_where_it_was_left() {
        let mut model = Model::default();
        model.set_data(data(&["a", "b"], &[(0, 1)]));
        while model.sync() {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        model.camera = Camera {
            zoom: 2.0,
            pan: (10.0, 20.0),
            follows: false,
        };
        let left = model.positions.clone();
        drop(model);
        let mut again = Model::default();
        again.set_data(data(&["a", "b"], &[(0, 1)]));
        assert!(!again.sync());
        assert_eq!(again.positions, left);
        assert_eq!(again.camera.zoom, 2.0);
        again.set_data(data(&["a", "b", "c"], &[(0, 1), (1, 2)]));
        let (b, c) = (again.positions[1], again.positions[2]);
        assert!((b.0 - c.0).hypot(b.1 - c.1) < 100.0);
    }

    /// A note that is not drawn moves the others along the list: the graph
    /// takes their new numbers and stands still.
    #[test]
    fn new_numbers_alone_do_not_move_the_graph() {
        let mut model = Model::default();
        model.set_data(data(&["n1", "n2"], &[(0, 1)]));
        while model.sync() {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        let before = model.positions.clone();
        let mut moved = data(&["n1", "n2"], &[(0, 1)]);
        moved.numbers = vec![1, 2];
        model.set_data(moved);
        assert_eq!(model.data.numbers, [1, 2]);
        assert!(!model.sync());
        assert_eq!(model.positions, before);
    }
}
