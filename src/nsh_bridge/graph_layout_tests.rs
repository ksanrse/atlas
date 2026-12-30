use super::*;

fn places(layout: &Layout) -> (bool, Vec<[f32; 2]>) {
    let mut places = Vec::new();
    let (running, _) = layout.read(0, |p| places.extend_from_slice(p));
    (running, places)
}

fn wait(layout: &Layout) -> Vec<[f32; 2]> {
    for _ in 0..4000 {
        let (running, places) = places(layout);
        if !running {
            return places;
        }
        std::thread::sleep(Duration::from_millis(5));
    }
    panic!("the layout never settled");
}

fn apart(a: [f32; 2], b: [f32; 2]) -> f32 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}

/// Every note links to an earlier one.
fn tree(n: u32) -> Arc<[[u32; 2]]> {
    (1..n)
        .map(|i| [i.wrapping_mul(2_654_435_761) % i, i])
        .collect()
}

fn lay(start: &[[f32; 2]], links: &Arc<[[u32; 2]]>, alpha: f32) -> Layout {
    Layout::start(
        Params::default(),
        start,
        &vec![6.0; start.len()],
        links.clone(),
        &[],
        alpha,
    )
}

/// Two linked notes end up a link apart, and a known layout stays put.
#[test]
fn a_new_graph_settles_and_a_known_one_does_not_move() {
    let links: Arc<[[u32; 2]]> = vec![[0, 1]].into();
    let settled = wait(&lay(&[[0.0, 0.0], [1.0, 0.0]], &links, 1.0));
    let between = apart(settled[0], settled[1]);
    assert!(between > 40.0 && between < 400.0, "{between}");
    let known = lay(&settled, &links, 0.0);
    assert_eq!(places(&known), (false, settled.clone()));
}

/// A graph large enough to be merged down: linked notes end up near each
/// other, no dot sits on another, and every run gives the same picture.
#[test]
fn a_big_graph_is_laid_out_through_coarser_ones() {
    let links = tree(3000);
    let start = vec![[0.0, 0.0]; 3000];
    let a = wait(&lay(&start, &links, 1.0));
    assert!(a.iter().all(|p| p[0].is_finite() && p[1].is_finite()));
    let linked = links
        .iter()
        .map(|&[i, j]| apart(a[i as usize], a[j as usize]))
        .sum::<f32>()
        / links.len() as f32;
    let spread = a.iter().map(|p| p[0].hypot(p[1])).sum::<f32>() / a.len() as f32;
    assert!(linked * 4.0 < spread, "links {linked}, spread {spread}");
    let stacked = (1..a.len())
        .filter(|&i| apart(a[i - 1], a[i]) < 6.0)
        .count();
    assert!(stacked < 10, "{stacked}");
}

/// New notes settle beside the ones they link to; the rest stay where they
/// were, except their neighbours.
#[test]
fn a_new_note_moves_only_its_neighbourhood() {
    let links = tree(600);
    let settled = wait(&lay(&vec![[0.0, 0.0]; 600], &links, 1.0));
    let mut grown: Vec<[u32; 2]> = links.to_vec();
    grown.push([7, 600]);
    let grown: Arc<[[u32; 2]]> = grown.into();
    let mut start = settled.clone();
    start.push([f32::NAN, f32::NAN]);
    let after = wait(&lay(&start, &grown, 0.3));
    assert!(apart(after[600], after[7]) < 300.0);
    let moved = (0..600).filter(|&i| after[i] != settled[i]).count();
    assert!(moved > 0 && moved < 40, "{moved}");
}

/// A held note goes where it is put and its neighbour follows.
#[test]
fn a_held_note_stays_and_pulls_its_neighbour() {
    let links: Arc<[[u32; 2]]> = vec![[0, 1]].into();
    let layout = lay(&[[0.0, 0.0], [90.0, 0.0]], &links, 0.0);
    layout.pin(0, [1000.0, 1000.0]);
    std::thread::sleep(Duration::from_millis(1500));
    let (_, held) = places(&layout);
    assert_eq!(held[0], [1000.0, 1000.0]);
    assert!(apart(held[1], held[0]) < 600.0, "{held:?}");
    // Let go, it cools down again.
    layout.release(0);
    wait(&layout);
}

/// Dragging in a settled graph moves what is around the dragged note, and the
/// rest stands still.
#[test]
fn a_drag_in_a_big_graph_moves_only_the_neighbourhood() {
    // A chain: the tenth note has two neighbours and two beyond them.
    let links: Arc<[[u32; 2]]> = (1..1000).map(|i| [i - 1, i]).collect();
    let start: Vec<[f32; 2]> = (0..1000).map(|i| [i as f32 * 100.0, 0.0]).collect();
    let layout = lay(&start, &links, 0.0);
    layout.pin(10, [1000.0, 900.0]);
    assert_eq!(places(&layout).1[10], [1000.0, 900.0]);
    std::thread::sleep(Duration::from_millis(1000));
    layout.release(10);
    let after = wait(&layout);
    let moved: Vec<usize> = (0..1000).filter(|&i| after[i] != start[i]).collect();
    assert_eq!(moved, [8, 9, 10, 11, 12]);
}

/// Every dot of `strays` is clear of every other one.
fn clear(places: &[[f32; 2]], strays: std::ops::Range<usize>) {
    for i in strays {
        let near = (0..places.len())
            .filter(|&j| j != i)
            .map(|j| apart(places[i], places[j]))
            .fold(f32::MAX, f32::min);
        assert!(near >= 12.0, "note {i}: {near}");
    }
}

/// Notes without a link and little cut off pieces stand close around the rest,
/// each piece together, and keep their places when the rest is warmed.
#[test]
fn strays_stand_close_around_the_linked_part() {
    let mut links = tree(3000).to_vec();
    links.push([3000, 3001]);
    let links: Arc<[[u32; 2]]> = links.into();
    let a = wait(&lay(&vec![[0.0, 0.0]; 3500], &links, 1.0));
    clear(&a, 3000..3500);
    assert!(apart(a[3000], a[3001]) < 200.0);
    let middle = [0, 1].map(|axis| a[..3000].iter().map(|p| p[axis]).sum::<f32>() / 3000.0);
    let reach = |notes: &[[f32; 2]]| notes.iter().map(|&p| apart(p, middle)).fold(0.0, f32::max);
    let (linked, strays) = (reach(&a[..3000]), reach(&a[3000..]));
    assert!(strays < linked * 1.5, "linked {linked}, strays {strays}");
    let again = wait(&lay(&vec![[0.0, 0.0]; 3500], &links, 1.0));
    assert_eq!(again, a);
    let warmed = wait(&lay(&a, &links, 0.3));
    assert_eq!(warmed[3000..], a[3000..]);
}

/// A few notes, mostly without links, do not stand on one another.
#[test]
fn a_few_strays_do_not_overlap() {
    for links in [vec![[0, 1]], vec![[0, 1], [1, 2], [3, 4]], Vec::new()] {
        let links: Arc<[[u32; 2]]> = links.into();
        let start: Vec<[f32; 2]> = (0..12).map(|i| [i as f32 * 30.0, 0.0]).collect();
        let a = wait(&lay(&start, &links, 1.0));
        assert!(a.iter().all(|p| p[0].is_finite() && p[1].is_finite()));
        clear(&a, 0..12);
    }
}

/// A few strays close the ring round the linked part, evenly.
#[test]
fn a_few_strays_close_an_even_ring() {
    let links = tree(300);
    let start: Vec<[f32; 2]> = (0..320)
        .map(|i| {
            [
                30.0 * (i as f32).cos() * i as f32 / 20.0,
                30.0 * (i as f32).sin() * i as f32 / 20.0,
            ]
        })
        .collect();
    let a = wait(&lay(&start, &links, 1.0));
    clear(&a, 300..320);
    let middle = [0, 1].map(|axis| a[..300].iter().map(|p| p[axis]).sum::<f32>() / 300.0);
    let mut turns: Vec<f32> = a[300..]
        .iter()
        .map(|p| (p[1] - middle[1]).atan2(p[0] - middle[0]))
        .collect();
    turns.sort_by(f32::total_cmp);
    let round = std::f32::consts::TAU;
    let widest = (0..20)
        .map(|i| (turns[(i + 1) % 20] - turns[i]).rem_euclid(round))
        .fold(0.0, f32::max);
    assert!(widest < round / 10.0, "{widest}: {turns:?}");
}

/// Longer links move a resting layout from where it stands.
#[test]
fn new_forces_warm_a_known_layout() {
    let links: Arc<[[u32; 2]]> = vec![[0, 1]].into();
    let settled = wait(&lay(&[[0.0, 0.0], [1.0, 0.0]], &links, 1.0));
    let known = lay(&settled, &links, 0.0);
    let longer = Params::tuned(Some(250.0), None, None, None);
    known.tune(longer, true);
    let moved = wait(&known);
    assert!(apart(moved[0], moved[1]) > apart(settled[0], settled[1]) + 40.0);
}

/// Notes in a spiral, none on another.
fn spiral(n: usize) -> Vec<[f32; 2]> {
    (0..n)
        .map(|i| {
            let (sin, cos) = (i as f32 * 2.4).sin_cos();
            let far = 30.0 * (i as f32 + 0.5).sqrt();
            [far * cos, far * sin]
        })
        .collect()
}

/// How far the notes are from the origin, on average.
fn size(places: &[[f32; 2]]) -> f32 {
    places.iter().map(|p| p[0].hypot(p[1])).sum::<f32>() / places.len() as f32
}

/// The same forces give a graph of the same size, whatever they were before
/// and however often they changed on the way; more of a force does more.
#[test]
fn the_same_forces_give_the_same_size() {
    let layout = lay(&spiral(100), &tree(60), 1.0);
    wait(&layout);
    let give = |params: Params| {
        layout.tune(params, true);
        size(&wait(&layout)[..60])
    };
    let same = |a: f32, b: f32| assert!((a / b - 1.0).abs() < 0.1, "{a} and {b}");
    let repel = |n: f32| Params::tuned(None, Some(n), None, None);
    let usual = give(repel(330.0));
    let wide = give(repel(1500.0));
    assert!(wide > usual * 1.3, "{usual}, {wide}");
    same(give(repel(320.0)), usual);
    let pull = |n: f32| Params::tuned(None, None, Some(n), None);
    let (loose, tight) = (give(pull(0.01)), give(pull(0.2)));
    assert!(
        loose > usual * 1.2 && tight < usual * 0.8,
        "{loose}, {usual}, {tight}"
    );
    for step in 0..20 {
        layout.tune(repel(320.0 + 59.0 * step as f32), true);
        std::thread::sleep(Duration::from_millis(10));
    }
    layout.tune(repel(1500.0), true);
    same(size(&wait(&layout)[..60]), wide);
}

/// Links shorter than the air between two dots used to end the thread: no
/// force did anything after that.
#[test]
fn the_shortest_links_leave_the_layout_alive() {
    let layout = lay(&spiral(40), &tree(20), 1.0);
    wait(&layout);
    for (link, gap) in [(30.0, 22.0), (30.0, 60.0), (300.0, 0.0)] {
        layout.tune(Params::tuned(Some(link), None, None, Some(gap)), true);
        let settled = wait(&layout);
        assert!(settled.iter().all(|p| p[0].is_finite() && p[1].is_finite()));
    }
}

/// The notes without a link walk to their new places.
#[test]
fn strays_do_not_jump_to_new_forces() {
    let layout = lay(&spiral(100), &tree(60), 1.0);
    let mut last = wait(&layout);
    let start = last.clone();
    layout.tune(Params::tuned(None, Some(1500.0), None, None), true);
    let (mut seen, mut widest) = (0, 0.0f32);
    loop {
        let mut now = Vec::new();
        let (running, version) = layout.read(seen, |p| now.extend_from_slice(p));
        if version != seen && !now.is_empty() {
            // A slow machine may miss some of the steps.
            let steps = if seen == 0 { 1 } else { version - seen } as f32;
            for i in 60..100 {
                widest = widest.max(apart(now[i], last[i]) / steps);
            }
            (seen, last) = (version, now);
        }
        if !running {
            break;
        }
        std::thread::sleep(Duration::from_millis(1));
    }
    assert!(size(&last[60..]) > size(&start[60..]) * 1.2);
    assert!(widest < 40.0, "{widest}");
    clear(&last, 60..100);
}

#[test]
fn forces_are_held_to_their_bounds() {
    let held = Params::tuned(Some(f32::NAN), Some(1e9), Some(-1.0), None);
    let usual = Params::default();
    assert_eq!(held.link_distance, usual.link_distance);
    assert_eq!((held.charge, held.gravity), (1500.0, 0.005));
    assert_eq!(held.padding, usual.padding);
}
