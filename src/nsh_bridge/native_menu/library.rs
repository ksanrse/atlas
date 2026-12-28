//! The menu `gpui-component` shows: the system's on Windows, a drawn one on
//! Linux.

use gpui::{Action, App, Global, Pixels, Point, Window};
use gpui_component::{native_menu::NativeMenu, Icon};
use nsh_platform_gpui::ComponentContext;

use super::{picked, Item};

/// What an item sends when it is chosen.
#[derive(Action, Clone, PartialEq)]
#[action(namespace = atlas_menu, no_json)]
struct Pick(usize);

/// The screen the open menu answers to.
struct Asker(ComponentContext);

impl Global for Asker {}

pub(super) fn show(
    items: Vec<Option<Item>>,
    position: Point<Pixels>,
    context: ComponentContext,
    window: &mut Window,
    cx: &mut App,
) {
    if !cx.has_global::<Asker>() {
        cx.on_action(|pick: &Pick, cx| picked(&cx.global::<Asker>().0, pick.0));
    }
    cx.set_global(Asker(context));
    items
        .into_iter()
        .enumerate()
        .fold(NativeMenu::new(), |menu, (index, item)| {
            let pick = Box::new(Pick(index));
            match item {
                None => menu.separator(),
                Some(Item {
                    label,
                    icon: Some(svg),
                    ..
                }) => menu.menu_with_icon(label, Icon::default().data(svg.into_bytes()), pick),
                Some(item) => menu.menu_with_check(item.label, item.checked, pick),
            }
        })
        .show(position, window, cx);
}
