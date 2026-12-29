//! The forces of the note graph, ticked on a thread of their own so a frame
//! never waits for them. The arithmetic is `nsh_graph::sim` (Apache-2.0),
//! used as a dependency.

use std::sync::mpsc::{channel, Receiver, Sender, TryRecvError};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use nsh_graph::sim::{Config, Nodes, Simulation};

/// The shortest time between two ticks: a small graph would otherwise settle
/// before the first frame shows it moving.
const TICK: Duration = Duration::from_millis(4);

enum Message {
    Pin(usize, f32, f32),
    Release(usize),
}

/// What the thread has worked out so far.
struct Shared {
    positions: Vec<(f32, f32)>,
    running: bool,
}

/// The handle a view keeps; dropping it ends the thread.
pub(crate) struct Layout {
    messages: Sender<Message>,
    shared: Arc<Mutex<Shared>>,
}

fn lock(shared: &Mutex<Shared>) -> MutexGuard<'_, Shared> {
    shared.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Barnes–Hut gets coarser with size, as nsh-graph's own engine does it.
fn config(count: usize) -> Config {
    // Air between the notes.
    let mut config = Config {
        collide_padding: 22.0,
        ..Config::default()
    };
    if count > 300 {
        config.theta = (config.theta + 0.25 * (count as f64 / 300.0).log2()).min(1.5);
    }
    config
}

impl Layout {
    /// Lays `start` out from `alpha`: 1 for a new graph, less for one that
    /// only changed a little, 0 for one whose places are already known.
    pub(crate) fn start(
        start: &[(f32, f32)],
        radius: &[f32],
        links: &[(u32, u32)],
        alpha: f64,
    ) -> Self {
        let mut simulation = Simulation::new(config(start.len()));
        simulation.set_graph(start.len(), links, &[]);
        simulation.alpha = alpha;
        let mut nodes = Nodes::default();
        nodes.resize(start.len());
        for (i, &(x, y)) in start.iter().enumerate() {
            nodes.x[i] = f64::from(x);
            nodes.y[i] = f64::from(y);
            nodes.r[i] = f64::from(radius[i]);
        }
        let shared = Arc::new(Mutex::new(Shared {
            positions: start.to_vec(),
            running: simulation.running(),
        }));
        let (messages, inbox) = channel();
        let theirs = shared.clone();
        let spawned = std::thread::Builder::new()
            .name("atlas-graph-layout".into())
            .spawn(move || run(simulation, nodes, &inbox, &theirs));
        if let Err(error) = spawned {
            eprintln!("[atlas-graph] cannot start the layout: {error}");
            lock(&shared).running = false;
        }
        Self { messages, shared }
    }

    /// Copies the latest positions into `into`; true while they still move.
    pub(crate) fn read(&self, into: &mut Vec<(f32, f32)>) -> bool {
        let shared = lock(&self.shared);
        into.clone_from(&shared.positions);
        shared.running
    }

    /// Holds node `i` at a place, warming the rest so it follows.
    pub(crate) fn pin(&self, i: usize, at: (f32, f32)) {
        lock(&self.shared).running = true;
        let _ = self.messages.send(Message::Pin(i, at.0, at.1));
    }

    pub(crate) fn release(&self, i: usize) {
        let _ = self.messages.send(Message::Release(i));
    }
}

fn apply(message: Message, simulation: &mut Simulation, nodes: &mut Nodes) {
    match message {
        Message::Pin(i, x, y) if i < nodes.len() => {
            nodes.fx[i] = f64::from(x);
            nodes.fy[i] = f64::from(y);
            simulation.alpha_target = 0.3;
        }
        Message::Release(i) if i < nodes.len() => {
            nodes.fx[i] = f64::NAN;
            nodes.fy[i] = f64::NAN;
            simulation.alpha_target = 0.0;
        }
        _ => {}
    }
}

fn run(
    mut simulation: Simulation,
    mut nodes: Nodes,
    inbox: &Receiver<Message>,
    shared: &Mutex<Shared>,
) {
    loop {
        loop {
            match inbox.try_recv() {
                Ok(message) => apply(message, &mut simulation, &mut nodes),
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => return,
            }
        }
        if !simulation.running() {
            lock(shared).running = false;
            match inbox.recv() {
                Ok(message) => apply(message, &mut simulation, &mut nodes),
                Err(_) => return,
            }
            continue;
        }
        let lap = Instant::now();
        simulation.tick(&mut nodes, 1);
        {
            let mut shared = lock(shared);
            for (i, place) in shared.positions.iter_mut().enumerate() {
                *place = (nodes.x[i] as f32, nodes.y[i] as f32);
            }
            shared.running = true;
        }
        std::thread::sleep(TICK.saturating_sub(lap.elapsed()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wait(layout: &Layout) -> Vec<(f32, f32)> {
        let mut positions = Vec::new();
        for _ in 0..2000 {
            if !layout.read(&mut positions) {
                return positions;
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        panic!("the layout never settled");
    }

    /// Two linked notes end up a link apart, and a known layout stays put.
    #[test]
    fn a_new_graph_settles_and_a_known_one_does_not_move() {
        let start = [(0.0, 0.0), (1.0, 0.0)];
        let settled = wait(&Layout::start(&start, &[6.0, 6.0], &[(0, 1)], 1.0));
        let apart = (settled[0].0 - settled[1].0).hypot(settled[0].1 - settled[1].1);
        assert!(apart > 40.0, "{apart}");
        let again = wait(&Layout::start(&settled, &[6.0, 6.0], &[(0, 1)], 0.0));
        assert_eq!(again, settled);
    }
}
