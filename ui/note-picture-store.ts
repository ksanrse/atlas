/// A picture between the page and the Engine. The contract gives a picture an
/// address, a description and a title, and refuses a note with any other key,
/// so the width goes at the end of the description, as Obsidian writes it:
/// `![схема|520](…)`.

type Picture = { type?: string; attrs?: Record<string, unknown> };

const WIDTH = /\|(\d+)$/;

export const isPicture = (node: unknown) =>
  (node as Picture | null)?.type === "image";

export function pictureToStore<T extends Picture>(node: T): T {
  const { src, alt, title, width } = node.attrs ?? {};
  const wide = Math.round(Number(width));
  return {
    ...node,
    attrs: {
      src: src ?? null,
      alt: wide > 0 ? `${alt ?? ""}|${wide}` : (alt ?? null),
      title: title ?? null,
    },
  };
}

export function pictureFromStore<T extends Picture>(node: T): T {
  const alt = String(node.attrs?.alt ?? "");
  const width = WIDTH.exec(alt);
  if (!width) return node;
  return {
    ...node,
    attrs: {
      ...node.attrs,
      alt: alt.slice(0, width.index) || null,
      width: Number(width[1]),
    },
  };
}
