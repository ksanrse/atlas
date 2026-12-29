//! `menu.show`: a menu the system draws, at a point of the window. The answer
//! is `menuPicked` with the item's place in the list the screen sent; a menu
//! closed without a choice answers nothing.
//!
//! macOS has a menu of its own here (`macos.rs`): the one `gpui-component`
//! builds has no red item and leaves its icons hidden on macOS 27. The other platforms take the library's.

use gpui::{px, App, Window};
use nsh_platform_gpui::ComponentContext;
use serde::Deserialize;
use serde_json::{json, Value};

#[cfg(target_os = "macos")]
#[path = "native_menu/macos.rs"]
mod platform;
#[cfg(not(target_os = "macos"))]
#[path = "native_menu/library.rs"]
mod platform;

#[derive(Deserialize)]
struct Item {
    label: String,
    /// The text of an SVG drawn in `currentColor`.
    #[cfg(not(target_os = "macos"))]
    icon: Option<String>,
    /// The name of an SF Symbol.
    #[cfg(target_os = "macos")]
    symbol: Option<String>,
    checked: bool,
    /// Only the macOS menu can paint an item red.
    #[cfg(target_os = "macos")]
    destructive: bool,
}

pub(super) fn show(args: &Value, context: ComponentContext, window: &mut Window, cx: &mut App) {
    let at = |axis: &str| px(args.get(axis).and_then(Value::as_f64).unwrap_or(0.0) as f32);
    let position = gpui::point(at("x"), at("y"));
    match items(args) {
        Ok(items) if items.is_empty() => {}
        Ok(items) => platform::show(items, position, context, window, cx),
        Err(error) => eprintln!("atlas: menu.show: {error}"),
    }
}

/// `None` is the line between two groups, and still takes its place.
fn items(args: &Value) -> serde_json::Result<Vec<Option<Item>>> {
    Deserialize::deserialize(args.get("items").unwrap_or(&Value::Null))
}

fn picked(context: &ComponentContext, index: usize) {
    context.emit("menuPicked", json!({ "index": index }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn menu_items_keep_the_place_of_a_separator() {
        let args = json!({ "items": [
            { "label": "Экспорт", "icon": "<svg/>", "symbol": "trash", "checked": false, "destructive": false },
            null,
            { "label": "Удалить", "icon": null, "symbol": null, "checked": false, "destructive": true },
        ]});
        let items = items(&args).expect("the screen's own shape");
        assert_eq!(items.len(), 3);
        assert!(items[1].is_none());
        assert_eq!(
            items[2].as_ref().map(|item| item.label.as_str()),
            Some("Удалить")
        );
    }
}
