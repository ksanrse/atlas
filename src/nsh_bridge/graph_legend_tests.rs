//! The legend in a test window, over a layer standing for the graph.

use std::cell::RefCell;

use gpui::{Context, Modifiers, Render, TestAppContext, VisualTestContext};

use super::*;

#[derive(Default)]
struct Heard {
    asked: Vec<Asked>,
    /// Presses and wheel turns that reached the graph.
    graph: u32,
}

struct Page {
    legend: Legend,
    focus: FocusHandle,
    heard: Rc<RefCell<Heard>>,
}

impl Render for Page {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        let heard = self.heard.clone();
        let (pressed, wheeled) = (self.heard.clone(), self.heard.clone());
        let ask = Rc::new(move |asked| heard.borrow_mut().asked.push(asked));
        div()
            .relative()
            .size_full()
            .child(
                div()
                    .id("graph")
                    .absolute()
                    .size_full()
                    .occlude()
                    .on_mouse_down(MouseButton::Left, move |_, _, _| {
                        pressed.borrow_mut().graph += 1
                    })
                    .on_scroll(move |_, _, _| wheeled.borrow_mut().graph += 1),
            )
            .child(
                div()
                    .absolute()
                    .left(px(12.0))
                    .bottom(px(12.0))
                    .w(px(208.0))
                    .h(px(102.0))
                    // What nsh puts under a native component's box.
                    .occlude()
                    .child(element(&self.legend, &self.focus, ask)),
            )
    }
}

fn row(kind: &str, shown: bool) -> Row {
    Row::parse(&json!({
        "kind": kind, "label": kind, "count": 3, "shown": shown, "color": "#112233"
    }))
    .unwrap()
}

fn page(open: bool, cx: &mut TestAppContext) -> (Rc<RefCell<Heard>>, &mut VisualTestContext) {
    let heard = Rc::<RefCell<Heard>>::default();
    let kept = heard.clone();
    let (page, cx) = cx.add_window_view(move |_, cx| Page {
        legend: Legend {
            rows: [row("note", true), row("game", false)].into(),
            open,
            covered: false,
            colors: Colors::default(),
            active: Rc::default(),
        },
        focus: cx.focus_handle(),
        heard: kept,
    });
    cx.update(|window, cx| page.read(cx).focus.clone().focus(window, cx));
    cx.run_until_parked();
    (heard, cx)
}

fn asked(heard: &Rc<RefCell<Heard>>) -> Vec<Asked> {
    std::mem::take(&mut heard.borrow_mut().asked)
}

fn click(selector: &'static str, cx: &mut VisualTestContext) {
    let at = cx.debug_bounds(selector).expect(selector).center();
    cx.simulate_click(at, Modifiers::default());
}

#[gpui::test]
fn the_button_opens_and_closes_the_list(cx: &mut TestAppContext) {
    let (heard, cx) = page(false, cx);
    assert!(cx.debug_bounds("legend-note").is_none());
    click("legend-button", cx);
    assert_eq!(asked(&heard), [Asked::Open(true)]);
    assert_eq!(heard.borrow().graph, 0);
}

#[gpui::test]
fn a_row_toggles_its_kind_and_the_list_stays(cx: &mut TestAppContext) {
    let (heard, cx) = page(true, cx);
    click("legend-game", cx);
    assert_eq!(asked(&heard), [Asked::Toggle("game".into())]);
    let at = cx.debug_bounds("legend-note").unwrap().center();
    cx.simulate_event(gpui::ScrollEvent {
        position: at,
        ..Default::default()
    });
    assert_eq!(heard.borrow().graph, 0);
}

#[gpui::test]
fn a_press_beside_escape_and_the_button_close_it(cx: &mut TestAppContext) {
    let (heard, cx) = page(true, cx);
    cx.simulate_click(gpui::point(px(600.0), px(100.0)), Modifiers::default());
    assert_eq!(asked(&heard), [Asked::Open(false)]);
    cx.simulate_keystrokes("escape");
    assert_eq!(asked(&heard), [Asked::Open(false)]);
    click("legend-button", cx);
    assert_eq!(asked(&heard), [Asked::Open(false)]);
}

#[gpui::test]
fn the_keys_walk_the_list_and_toggle(cx: &mut TestAppContext) {
    let (heard, cx) = page(true, cx);
    cx.simulate_keystrokes("down down space up enter");
    assert_eq!(
        asked(&heard),
        [Asked::Toggle("game".into()), Asked::Toggle("note".into())]
    );
}

#[test]
fn a_row_names_its_kind_number_and_state() {
    assert_eq!(row("Игры", true).name(), "Игры: 3, показаны");
    assert_eq!(row("Игры", false).name(), "Игры: 3, скрыты");
}
