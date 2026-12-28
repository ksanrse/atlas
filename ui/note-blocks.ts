import { Clipboard, signal } from "nsh";
import { RichEditorPlugin } from "nsh/base";
import { hasMention } from "./note-mention";
import type {
  RichDecoration,
  RichEditorSelection,
  RichEditorSession,
} from "nsh/base";

/// How far a block's plate stands out of the text's column on each side. Every
/// block has this padding at all times, so a plate is a ground and no layout.
export const BLOCK_BLEED = 8;

type DocNode = {
  type?: string;
  text?: string;
  marks?: unknown[];
  content?: DocNode[];
};

/// One line of the note as the reader sees it: a paragraph, a heading, a list
/// item's text. `start` and `end` are the first and the last caret places in
/// it, `indent` is how far it stands from the column's edge.
type Block = {
  node: DocNode;
  from: number;
  to: number;
  start: number;
  end: number;
  indent: number;
};

/// What each container moves its text by. The editor's styles take the same
/// numbers, so a plate reaches the column's edge from any depth.
export const BLOCK_INDENT = {
  bulletList: 24,
  orderedList: 38,
  /// The list's own room, then the checkbox with the space before it.
  taskList: 30,
  /// The quote's margin, its bar and the space after it.
  blockquote: 30,
} as const;

const LEAVES = new Set([
  "image",
  "hardBreak",
  "horizontalRule",
  "noteMention",
  "siteLink",
]);

/// A block's size in the editor's positions: a text is its letters, a leaf is
/// one, and every other block is its content plus the two positions around it.
export function blockSize(node: unknown): number {
  const block = node as DocNode | null;
  if (!block) return 1;
  if (typeof block.text === "string") return block.text.length;
  if (block.type && LEAVES.has(block.type)) return 1;
  let size = 2;
  for (const child of block.content ?? []) size += blockSize(child);
  return size;
}

function blocksOf(nodes: DocNode[], at = 0, indent = 0): Block[] {
  const blocks: Block[] = [];
  let from = at;
  for (const node of nodes) {
    const to = from + blockSize(node);
    const type = node.type ?? "";
    const step = BLOCK_INDENT[type as keyof typeof BLOCK_INDENT];
    if (step !== undefined || type === "listItem" || type === "taskItem") {
      blocks.push(
        ...blocksOf(node.content ?? [], from + 1, indent + (step ?? 0)),
      );
    } else {
      // A table's first letter is inside its row, its cell and a paragraph.
      const edge = LEAVES.has(type) ? 0 : type === "table" ? 4 : 1;
      blocks.push({
        node,
        from,
        to,
        start: from + edge,
        end: to - edge,
        indent,
      });
    }
    from = to;
  }
  return blocks;
}

function documentBlocks(doc: unknown) {
  const nodes = (doc as DocNode).content ?? [];
  // The editor keeps an empty line after the last block: it is no block yet.
  const tail = nodes[nodes.length - 1];
  const spare = tail?.type === "paragraph" && !tail.content?.length;
  return blocksOf(spare ? nodes.slice(0, -1) : nodes);
}

/// The blocks a selection touches, and whether it holds each from its first
/// letter to its last.
export function selectedBlocks(doc: unknown, from: number, to: number) {
  if (from >= to) return [];
  return documentBlocks(doc)
    .filter((block) => block.end >= from && block.start <= to)
    .map((block) => ({
      ...block,
      whole: from <= block.start && to >= block.end,
    }));
}

const plates = new RichEditorPlugin("note-block-plates");
/// The editor whose selection is drawn as plates: its own is not drawn then.
const platedSession = signal<RichEditorSession | null>(null);
const drawn = new WeakMap<RichEditorSession, string>();

export const blockPlates = () => plates;

export function hasPlates(session: RichEditorSession | null) {
  return session !== null && platedSession() === session;
}

/// Draws each block the selection holds whole as a plate of its own, and what
/// it holds of the blocks at its ends as selected text.
export function drawBlockPlates(
  session: RichEditorSession,
  selection: RichEditorSelection,
  revisions: Set<number>,
) {
  const { from, to, kind } = selection;
  const blocks =
    kind === "text" || kind === "all"
      ? selectedBlocks(session.getJSON(), from, to)
      : [];
  const plated = blocks.some((block) => block.whole);
  const decorations: RichDecoration[] = [];
  for (const block of plated ? blocks : []) {
    if (block.whole) {
      const { indent } = block;
      const reach = indent
        ? ` -ml-[${indent}px] pl-[${indent + BLOCK_BLEED}px]`
        : "";
      decorations.push({
        from: block.from,
        to: block.to,
        kind: "node",
        attrs: { class: `rounded-md bg-primary/20${reach}` },
      });
    } else {
      const start = Math.max(from, block.start);
      const end = Math.min(to, block.end);
      if (start < end)
        decorations.push({
          from: start,
          to: end,
          kind: "inline",
          attrs: { class: "bg-primary/20" },
        });
    }
  }
  const signature = JSON.stringify(decorations);
  if ((drawn.get(session) ?? "[]") !== signature) {
    drawn.set(session, signature);
    session.setDecorations(plates.key, decorations);
    revisions.add(session.revision);
  }
  if (plated) platedSession.set(session);
  else if (platedSession() === session) platedSession.set(null);
}

/// The document with nothing outside `from` and `to` left in it.
export function cutOf(doc: unknown, from: number, to: number): unknown {
  const cut = (nodes: DocNode[], start: number): DocNode[] => {
    const kept: DocNode[] = [];
    let at = start;
    for (const node of nodes) {
      const end = at + blockSize(node);
      if (end > from && at < to) {
        if (typeof node.text === "string")
          kept.push({
            ...node,
            text: node.text.slice(Math.max(0, from - at), to - at),
          });
        else if (node.content)
          kept.push({ ...node, content: cut(node.content, at + 1) });
        else kept.push(node);
      }
      at = end;
    }
    return kept;
  };
  const root = doc as DocNode;
  return { ...root, content: cut(root.content ?? [], 0) };
}

/// Whether a copy of the selection is words, not blocks: a part of one block,
/// or a whole paragraph with nothing to keep but its letters.
export function copiesAsWords(doc: unknown, from: number, to: number) {
  const blocks = selectedBlocks(doc, from, to);
  if (blocks.length !== 1 || blocks[0].node.type === "table") return false;
  const { node, whole, indent } = blocks[0];
  if (!whole) return true;
  return (
    node.type === "paragraph" &&
    !indent &&
    (node.content ?? []).every(
      (child) => typeof child.text === "string" && !child.marks?.length,
    )
  );
}

/// Blocks are copied as Markdown, which a paste reads back: the window's
/// clipboard holds text alone. Words are copied as they read, with no marks of
/// the block they were in.
export function blockCopy(
  session: () => RichEditorSession | null,
  markdownOf: (doc: unknown) => string,
) {
  const plugin = new RichEditorPlugin("note-block-copy");
  plugin.captureKeys(["Mod-c", "Mod-x"], (key) => {
    const live = session();
    if (!live) return false;
    const selection = live.selection as {
      type?: string;
      anchor?: number;
      head?: number;
    };
    const { anchor, head } = selection;
    if (typeof anchor !== "number" || typeof head !== "number") return false;
    const from = Math.min(anchor, head);
    const to = Math.max(anchor, head);
    if (from === to) return false;
    const doc = live.getJSON();
    const cut = cutOf(doc, from, to);
    // The editor's own Markdown drops a node it has no spelling for.
    if (hasMention(cut)) void Clipboard.writeText(markdownOf(cut).trim());
    else if (copiesAsWords(doc, from, to))
      void Clipboard.writeText(live.textBetween(from, to, "\n"));
    else return false;
    if (key === "Mod-x") live.run({ command: "deleteSelection" });
    return true;
  });
  plugin.capturing = true;
  return plugin;
}
