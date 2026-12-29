//! `notes.export-pdf` and `notes.export-markdown`: ask where the file goes,
//! then write it. The answer is `noteExported`, with `error` when there is
//! one; a dialog closed without a choice answers nothing.

use std::path::PathBuf;

use gpui::App;
use nsh_platform_gpui::ComponentContext;
use serde_json::{json, Value};

use super::pictures::Pictures;

pub(super) fn pdf(args: &Value, context: ComponentContext, pictures: Pictures, cx: &mut App) {
    let title = text_of(args, "title");
    let mut doc = args.get("doc").cloned().unwrap_or(Value::Null);
    let name = file_name(&title, "pdf");
    ask(name, context, cx, move || {
        pictures.inline_doc(&mut doc);
        crate::note_pdf::render(&title, &doc)
    });
}

/// The screen spells the Markdown: the editor that holds the note writes it.
pub(super) fn markdown(args: &Value, context: ComponentContext, pictures: Pictures, cx: &mut App) {
    let text = text_of(args, "text");
    let name = file_name(&text_of(args, "title"), "md");
    ask(name, context, cx, move || {
        Ok(pictures.inline_markdown(&text).into_bytes())
    });
}

fn text_of(args: &Value, key: &str) -> String {
    args.get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned()
}

fn ask(
    name: String,
    context: ComponentContext,
    cx: &mut App,
    bytes: impl FnOnce() -> Result<Vec<u8>, String> + Send + 'static,
) {
    let receiver = cx.prompt_for_new_path(&start_folder(), Some(&name));
    cx.spawn(async move |cx| {
        let written = match receiver.await {
            Ok(Ok(Some(path))) => {
                cx.background_executor()
                    .spawn(async move {
                        std::fs::write(path, bytes()?).map_err(|error| error.to_string())
                    })
                    .await
            }
            Ok(Ok(None)) => return,
            Ok(Err(error)) => Err(error.to_string()),
            Err(error) => Err(error.to_string()),
        };
        if let Err(error) = &written {
            eprintln!("atlas: note export failed: {error}");
        }
        context.emit("noteExported", json!({ "error": written.err() }));
    })
    .detach();
}

/// Where the dialog opens: the user's documents, or their home without one.
fn start_folder() -> PathBuf {
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_default();
    let documents = home.join("Documents");
    if documents.is_dir() {
        documents
    } else {
        home
    }
}

/// The note's name as a file name on every platform: Windows refuses these
/// characters and a trailing dot, and a path takes 255 bytes at most.
fn file_name(title: &str, extension: &str) -> String {
    let mut name = String::new();
    for letter in title.trim().chars() {
        if name.len() + letter.len_utf8() > 180 {
            break;
        }
        let refused = letter.is_control() || r#"/\:*?"<>|"#.contains(letter);
        name.push(if refused { '-' } else { letter });
    }
    let name = name.trim_matches(|letter| letter == '.' || letter == ' ');
    format!(
        "{}.{extension}",
        if name.is_empty() {
            "Заметка"
        } else {
            name
        }
    )
}

#[cfg(test)]
mod tests {
    use super::file_name;

    #[test]
    fn a_title_becomes_a_name_every_system_takes() {
        assert_eq!(
            file_name("План на 28/12: итоги?", "pdf"),
            "План на 28-12- итоги-.pdf"
        );
        assert_eq!(file_name("  ... ", "md"), "Заметка.md");
        assert!(file_name(&"щ".repeat(500), "pdf").len() <= 184);
    }
}
