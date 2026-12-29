//! The note graph's forces on a thread of their own, so a frame never waits
//! for them. The arithmetic is `graph_sim`; here are the thread, its messages
//! and the places it hands to the drawing.
//!
//! One core is left to the interface. The places are published by swapping
//! two buffers, so the lock is held only for that.

use std::sync::mpsc::{channel, Receiver, Sender, TryRecvError};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use super::graph_profile::Ticks;
use super::graph_sim::local::{neighbourhood, Local};
use super::graph_sim::settle::settle_in;
use super::graph_sim::solve::{Schedule, Solver};
use super::graph_sim::Params;

/// The shortest time between two ticks of a small graph, which would
/// otherwise settle before the first frame shows it moving, and of a drag.
const TICK: Duration = Duration::from_millis(4);
const SMALL: usize = 2000;
/// How often the places are handed over while the graph is still merged down:
/// about once a frame.
const SHOW: Duration = Duration::from_millis(16);

enum Message {
    Pin(usize, [f32; 2]),
    Release(usize),
}

/// What the thread has worked out so far.
struct Shared {
    places: Vec<[f32; 2]>,
    /// Counts the places written; the start is the first.
    version: u64,
    running: bool,
    /// The dragged node: shown where it is put, whatever the thread is at.
    held: Option<(usize, [f32; 2])>,
}

/// The handle a view keeps; dropping it ends the thread.
pub(crate) struct Layout {
    messages: Sender<Message>,
    shared: Arc<Mutex<Shared>>,
}

fn lock(shared: &Mutex<Shared>) -> MutexGuard<'_, Shared> {
    shared.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What a layout starts from.
struct Start {
    places: Vec<[f32; 2]>,
    radius: Vec<f32>,
    links: Arc<[[u32; 2]]>,
    alpha: f32,
    /// The notes that move; empty when all do.
    free: Vec<u32>,
}

impl Layout {
    /// Lays `start` out from `alpha`: 1 for a new graph, less for one that
    /// only changed a little, 0 for one whose places are already known. A
    /// place that is not a number marks a new note; `changed` names the notes
    /// that gained or lost a link. Few of either move only their surroundings.
    pub(crate) fn start(
        start: &[[f32; 2]],
        radius: &[f32],
        links: Arc<[[u32; 2]]>,
        changed: &[u32],
        alpha: f32,
    ) -> Self {
        // New notes get a place at once, so none is ever drawn without one.
        let mut places = start.to_vec();
        let mut free = settle_in(&mut places, &links, Params::default().link_distance);
        // Too many changes are a new layout's matter.
        if free.is_empty() && alpha < 1.0 && changed.len() * 4 <= places.len() {
            free = neighbourhood(places.len(), &links, changed);
        }
        let shared = Arc::new(Mutex::new(Shared {
            places: places.clone(),
            version: 1,
            running: alpha > 0.0,
            held: None,
        }));
        let start = Start {
            places,
            radius: radius.to_vec(),
            links,
            alpha,
            free,
        };
        let (messages, inbox) = channel();
        let theirs = shared.clone();
        let spawned = std::thread::Builder::new()
            .name("atlas-graph-layout".into())
            .spawn(move || run(start, inbox, &theirs));
        if let Err(error) = spawned {
            eprintln!("[atlas-graph] cannot start the layout: {error}");
            lock(&shared).running = false;
        }
        Self { messages, shared }
    }

    /// Hands the latest places to `take` unless `seen` already counts them.
    /// Returns whether they still move, and their count.
    pub(crate) fn read(&self, seen: u64, take: impl FnOnce(&[[f32; 2]])) -> (bool, u64) {
        let shared = lock(&self.shared);
        if shared.version != seen {
            take(&shared.places);
        }
        (shared.running, shared.version)
    }

    /// Holds node `i` at a place, warming what is around so it follows. The
    /// node is shown there at once.
    pub(crate) fn pin(&self, i: usize, at: [f32; 2]) {
        {
            let mut shared = lock(&self.shared);
            let Some(place) = shared.places.get_mut(i) else {
                return;
            };
            *place = at;
            shared.held = Some((i, at));
            shared.version += 1;
            shared.running = true;
        }
        let _ = self.messages.send(Message::Pin(i, at));
    }

    pub(crate) fn release(&self, i: usize) {
        lock(&self.shared).held = None;
        let _ = self.messages.send(Message::Release(i));
    }
}

/// The working arrays of one of the two ways to move: the whole graph, or a
/// few nodes of it.
enum Work {
    Whole(Box<Solver>),
    Part(Box<Local>),
}

impl Work {
    /// False when the node cannot be held by these arrays.
    fn apply(&mut self, message: &Message) -> bool {
        match (self, message) {
            (Self::Whole(solver), &Message::Pin(i, at)) => solver.pin(i, at),
            (Self::Whole(solver), &Message::Release(i)) => solver.release(i),
            (Self::Part(local), &Message::Pin(i, at)) => return local.pin(i, at),
            (Self::Part(local), &Message::Release(i)) => local.release(i),
        }
        true
    }

    fn running(&self) -> bool {
        match self {
            Self::Whole(solver) => solver.running(),
            Self::Part(local) => local.running(),
        }
    }

    fn tick(&mut self) {
        match self {
            Self::Whole(solver) => solver.tick(),
            Self::Part(local) => local.tick(),
        }
    }

    /// Whether this tick's places are worth handing over.
    fn shows(&self) -> bool {
        match self {
            Self::Whole(solver) => solver.full_size(),
            Self::Part(_) => true,
        }
    }

    fn places(&mut self, into: &mut [[f32; 2]]) {
        match self {
            Self::Whole(solver) => solver.places(into),
            Self::Part(local) => into.copy_from_slice(&local.pos),
        }
    }

    /// The least time a tick takes.
    fn pace(&self, count: usize) -> Duration {
        match self {
            Self::Whole(_) if count > SMALL => Duration::ZERO,
            _ => TICK,
        }
    }
}

fn run(start: Start, inbox: Receiver<Message>, shared: &Mutex<Shared>) {
    // A known layout costs nothing until somebody takes hold of it.
    let first = if start.alpha > 0.0 {
        None
    } else {
        match inbox.recv() {
            Ok(message) => Some(message),
            Err(_) => return,
        }
    };
    let spare = std::thread::available_parallelism().map_or(1, |n| n.get().saturating_sub(1));
    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(spare.max(1))
        .thread_name(|i| format!("atlas-graph-forces-{i}"))
        .build();
    match pool {
        Ok(pool) => pool.install(move || settle(start, first, inbox, shared)),
        Err(error) => {
            eprintln!("[atlas-graph] cannot start the layout's threads: {error}");
            lock(shared).running = false;
        }
    }
}

/// Lays the graph out, then keeps only the places and radii while it rests;
/// taking hold of a note builds the arrays to move what is around it.
fn settle(start: Start, first: Option<Message>, inbox: Receiver<Message>, shared: &Mutex<Shared>) {
    let Start {
        places,
        radius,
        links,
        alpha,
        free,
    } = start;
    let radius: Arc<[f32]> = radius.into();
    let count = radius.len();
    let part = |places: Vec<[f32; 2]>, free: Vec<u32>, alpha: f32| {
        let params = Params::default();
        Work::Part(Box::new(Local::new(
            params,
            places,
            radius.clone(),
            &links,
            free,
            alpha,
        )))
    };
    let mut held = first;
    // The starting places are dropped here: at rest only the shown ones stay.
    let mut work = if !free.is_empty() {
        Some(part(places, free, alpha))
    } else {
        let whole = (alpha > 0.0).then(|| {
            Work::Whole(Box::new(Solver::new(
                Params::default(),
                Schedule::default(),
                &places,
                &radius,
                links.clone(),
                alpha,
            )))
        });
        drop(places);
        whole
    };
    loop {
        if let Some(mut running) = work.take() {
            match cool(&mut running, held.take(), count, &inbox, shared) {
                End::Closed => return,
                End::Rest => {}
                End::Cannot(message) => {
                    held = Some(message);
                    work = Some(running);
                }
            }
        }
        if held.is_none() {
            held = match inbox.recv() {
                Ok(pin @ Message::Pin(..)) => Some(pin),
                Ok(Message::Release(_)) => continue,
                Err(_) => return,
            };
        }
        if let Some(Message::Pin(i, _)) = held {
            let (places, mut free) = match work.take() {
                Some(Work::Part(local)) => (local.pos.clone(), local.free().to_vec()),
                _ => (lock(shared).places.clone(), Vec::new()),
            };
            free.extend(neighbourhood(count, &links, &[i as u32]));
            free.sort_unstable();
            free.dedup();
            lock(shared).running = true;
            work = Some(part(places, free, 0.0));
        }
    }
}

/// Why the ticking stopped.
enum End {
    Rest,
    /// Nobody holds the layout.
    Closed,
    /// A node outside the moving part was taken hold of.
    Cannot(Message),
}

/// Ticks until the work rests.
fn cool(
    work: &mut Work,
    first: Option<Message>,
    count: usize,
    inbox: &Receiver<Message>,
    shared: &Mutex<Shared>,
) -> End {
    if let Some(message) = first {
        if !work.apply(&message) {
            return End::Cannot(message);
        }
    }
    // The buffer being written; it trades places with the shared one.
    let mut next = vec![[0.0; 2]; count];
    let mut shown = Instant::now();
    let mut ticks = Ticks::default();
    loop {
        loop {
            match inbox.try_recv() {
                Ok(message) => {
                    if !work.apply(&message) {
                        return End::Cannot(message);
                    }
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => return End::Closed,
            }
        }
        if !work.running() {
            let mut shared = lock(shared);
            // A drag just begun is still on its way here.
            shared.running = shared.held.is_some();
            ticks.rest();
            return End::Rest;
        }
        let lap = Instant::now();
        work.tick();
        let done = !work.running();
        if done || work.shows() || shown.elapsed() >= SHOW {
            shown = Instant::now();
            work.places(&mut next);
            let mut shared = lock(shared);
            if let Some((i, at)) = shared.held {
                next[i] = at;
            }
            std::mem::swap(&mut shared.places, &mut next);
            shared.version += 1;
            shared.running = !done || shared.held.is_some();
        }
        ticks.add(lap);
        std::thread::sleep(work.pace(count).saturating_sub(lap.elapsed()));
    }
}

#[cfg(test)]
#[path = "graph_layout_tests.rs"]
mod tests;
