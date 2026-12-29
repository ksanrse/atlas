//! `link.preview`: the name and the icon of the site a note links to. Every
//! command is answered on the `linkPreview` event, with nulls when the site
//! gave nothing; the work itself is `crate::link_preview`, off this thread.

use std::sync::OnceLock;

use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use crate::link_preview::{cache_folder, dark, Fetcher, Previews};

pub(super) fn ask(args: &Value, context: ComponentContext, demo: bool) {
    // One service for the process: two windows on one note share its cache and
    // its requests in flight.
    static PREVIEWS: OnceLock<Previews> = OnceLock::new();
    let Some(url) = args.get("url").and_then(Value::as_str) else {
        return;
    };
    let url = url.to_owned();
    PREVIEWS
        .get_or_init(|| Previews::start(Fetcher::new(), cache_folder(demo)))
        .ask(url.clone(), move |preview| {
            let icon_dark = preview.icon.as_deref().is_some_and(dark);
            context.emit(
                "linkPreview",
                json!({
                    "url": url,
                    "title": preview.title,
                    "icon": preview.icon,
                    "iconDark": icon_dark,
                }),
            );
        });
}
