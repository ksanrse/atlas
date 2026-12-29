// Whether the editor holds everything a stored document says.

type Node = {
  type?: string;
  text?: string;
  marks?: { type?: string }[];
  content?: unknown[];
};

function read(node: unknown, kinds: Set<string>): string {
  const block = node as Node | null;
  if (!block || typeof block !== "object") return "";
  if (block.type) kinds.add(block.type);
  for (const mark of block.marks ?? []) if (mark.type) kinds.add(mark.type);
  let words = typeof block.text === "string" ? block.text : "";
  for (const child of Array.isArray(block.content) ? block.content : [])
    words += read(child, kinds);
  return words;
}

/// The words of a document, one line for each of its top blocks.
export function wordsOf(doc: unknown): string {
  const content = (doc as Node | null)?.content;
  if (!Array.isArray(content)) return "";
  return content.map((block) => read(block, new Set())).join("\n");
}

/// The words are all there, and so is every kind of block and mark. A schema
/// that does not know one may leave it out without an error, and the next save
/// would make that final.
export function holdsAll(stored: unknown, shown: unknown): boolean {
  const wanted = new Set<string>();
  const held = new Set<string>();
  if (read(stored, wanted) !== read(shown, held)) return false;
  return [...wanted].every((kind) => held.has(kind));
}
