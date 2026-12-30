/// The editor extensions and Markdown conversions of a note. The page and
/// the tests share them, so opening and saving a note read the same schema.
import { createRichEditor, StarterKit, TableKit } from "nsh/base";
import type { RichEditorSession } from "nsh/base";
import {
  mentionsFromLinks,
  mentionsToLinks,
  noteMention,
} from "./note-mention";
import { notePicture } from "./note-picture";
import { siteLink } from "./note-site";

export function editorExtensions(trailing = true) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      // Markdown's blocks and marks: a task list is `- [ ]`, which the
      // document keeps as a `checked` attribute. The rest — text alignment,
      // highlight, sub- and superscript — has no Markdown spelling and stays
      // off.
      highlight: false,
      subscript: false,
      superscript: false,
      textStyle: false,
      textAlign: false,
      image: false,
      // Split-note pieces hold one run (e.g. a lone codeBlock card). Letting
      // TrailingNode append a phantom paragraph on the first transaction
      // (including syntax-highlight setDecorations) mutates the doc, trips
      // shapeDrifted(), rebuilds the split note, and hijacks focus/scroll.
      ...(trailing ? {} : { trailingNode: false }),
    }),
    TableKit.configure({ table: { resizable: false } }),
    noteMention,
    siteLink,
    notePicture,
  ];
}

/// A document that crossed from the host as a value of its own type goes back
/// into the editor as plain JSON; an empty body is a document with one
/// paragraph, which the schema needs.
export function documentOf(doc: unknown): unknown {
  const content = (doc as { content?: unknown[] } | null)?.content;
  if (!doc || (Array.isArray(content) && content.length === 0))
    return { type: "doc", content: [{ type: "paragraph" }] };
  try {
    // The schema has no empty pieces of text, and there is nothing in them.
    return JSON.parse(JSON.stringify(doc), (_key, value) =>
      Array.isArray(value)
        ? value.filter((node) => !(node?.type === "text" && node.text === ""))
        : value,
    );
  } catch {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
}

export function markdownOf(doc: unknown): string {
  return written(doc, (session) => session.getMarkdown());
}

export function htmlOf(doc: unknown): string {
  return written(doc, (session) => session.getHTML());
}

function written(doc: unknown, take: (session: RichEditorSession) => string) {
  const session = createRichEditor({
    extensions: editorExtensions(),
    content: mentionsToLinks(documentOf(doc)) as never,
    format: "json",
  });
  try {
    return take(session);
  } finally {
    session.dispose();
  }
}

export function documentFrom(source: string): unknown {
  const session = createRichEditor({
    extensions: editorExtensions(false),
    content: source,
    format: "markdown",
  });
  try {
    return session.getJSON();
  } finally {
    session.dispose();
  }
}

/// Opens a stored note's document the way its page does.
export function openedNoteDoc(doc: unknown): unknown {
  const session = createRichEditor({
    extensions: editorExtensions(false),
    content: mentionsFromLinks(documentOf(doc)) as never,
    format: "json",
  });
  try {
    return session.getJSON();
  } finally {
    session.dispose();
  }
}
