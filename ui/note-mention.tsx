import { Image, signal, Text, View } from "nsh";
import { defineExtension, insertContent } from "nsh/base";
import type { RichNodeViewProps } from "nsh/base";
import { headingFontSize, headingLineHeight, textSize } from "./reading-size";
import { colorAlpha } from "./chrome";
import {
  isPicture,
  pictureFromStore,
  pictureToStore,
} from "./note-picture-store";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import { LINK_LINE, LINK_THICKNESS, NOTE_WEIGHT } from "./note-look";
import type { PickerRow } from "./note-picker";
import type { ThemeColors } from "./themes";

/// A note named inside another one. The editor holds a node with the id of the
/// note, and the name on the page is always read from the library. The Engine's
/// contract has no such node, so it is stored as a link: `atlas://note/<id>`
/// over the name the note had at the save, which search and a reader without
/// the library go by.
const MENTION = "noteMention";
/// A link to a site, which the editor holds as a node too: see `note-site`.
export const SITE = "siteLink";
const ADDRESS = "atlas://note/";

type DocNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: DocNode[];
};

type MentionTarget = { id: string; title: string };

/// What the notes screen knows about the library.
type MentionLibrary = {
  /// The note's name now, or null when there is no such note.
  title(id: string): string | null;
  open(id: string): void;
  /// Moves with every edit of the open note.
  revision(): number;
  /// The notes that can be named here, the fresh ones first.
  targets(): MentionTarget[];
};

let library: MentionLibrary;
let palette: () => ThemeColors;
let onDark: () => boolean;
/// The colors of the page a note is read on.
export const pageColors = () => palette();
/// The colors of the page the mentions stand on.
export function bindMentionColors(
  next: () => ThemeColors,
  dark: () => boolean,
) {
  palette = next;
  onDark = dark;
}

export function bindMentionLibrary(next: MentionLibrary) {
  library = next;
}

/// The note's name now, or null when the library has no such note.
export const noteTitle = (id: string) => library.title(id);

const mentionLabel = (node: DocNode) =>
  (node.type === MENTION ? library.title(String(node.attrs?.id)) : null) ??
  String(node.attrs?.label ?? "");

const isSite = (node: DocNode) => node.type === SITE;

/// A note or a site named by a node.
export const isMention = (node: unknown) => {
  const type = (node as DocNode | null)?.type;
  return type === MENTION || type === SITE;
};

/// The words of an inline node, a named note among them.
export function wordsOf(node: unknown): string {
  return isMention(node)
    ? mentionLabel(node as DocNode)
    : ((node as DocNode | null)?.text ?? "");
}

const linkOf = (node: DocNode | undefined) =>
  node?.marks?.find((mark) => mark.type === "link");

type LeafMap = (leaf: DocNode, before?: DocNode, after?: DocNode) => DocNode;

function mapNodes(node: DocNode, map: LeafMap): DocNode {
  if (!Array.isArray(node.content)) return map(node);
  return {
    ...node,
    content: node.content.map((child, at, all) =>
      Array.isArray(child.content)
        ? mapNodes(child, map)
        : map(child, all[at - 1], all[at + 1]),
    ),
  };
}

const noteAddress = (node: DocNode | undefined) => {
  const href = String(linkOf(node)?.attrs?.href);
  return href.startsWith(ADDRESS) ? href : null;
};

/// A note's name of mixed looks is stored as several pieces under one address:
/// read apart, each would become the whole name again.
function joinNames(node: DocNode): DocNode {
  if (!Array.isArray(node.content)) return node;
  const content: DocNode[] = [];
  for (const child of node.content) {
    const last = content[content.length - 1];
    const address = noteAddress(child);
    if (address && address === noteAddress(last)) {
      content[content.length - 1] = {
        ...last!,
        text: `${last!.text}${child.text}`,
      };
    } else content.push(joinNames(child));
  }
  return { ...node, content };
}

/// The stored document as the editor takes it.
export function mentionsFromLinks(doc: unknown): unknown {
  return mapNodes(joinNames(doc as DocNode), (leaf, before, after) => {
    if (isPicture(leaf)) return pictureFromStore(leaf);
    const link = linkOf(leaf);
    if (!link) return leaf;
    const href = String(link.attrs?.href);
    const marks = leaf.marks?.filter((mark) => mark !== link) ?? [];
    if (/^https?:/i.test(href)) {
      // Words of mixed looks under one address are one link to the reader:
      // two nodes would show it twice.
      const shared = [before, after].some(
        (near) => linkOf(near)?.attrs?.href === href,
      );
      if (shared || !leaf.text?.trim()) return leaf;
      return {
        type: SITE,
        attrs: { href, label: leaf.text },
        ...(marks.length ? { marks } : {}),
      };
    }
    if (!href.startsWith(ADDRESS)) return leaf;
    const id = decodeURIComponent(href.slice(ADDRESS.length));
    return {
      type: MENTION,
      attrs: { id, label: library.title(id) ?? leaf.text ?? "" },
      ...(marks.length ? { marks } : {}),
    };
  });
}

/// The editor's document as the Engine stores it.
export function mentionsToLinks(doc: unknown): unknown {
  return mapNodes(doc as DocNode, (leaf) => {
    if (isPicture(leaf)) return pictureToStore(leaf);
    if (!isMention(leaf)) return leaf;
    const href = isSite(leaf)
      ? String(leaf.attrs?.href)
      : `${ADDRESS}${encodeURIComponent(String(leaf.attrs?.id))}`;
    return {
      type: "text",
      text: mentionLabel(leaf) || "Без названия",
      marks: [...(leaf.marks ?? []), { type: "link", attrs: { href } }],
    };
  });
}

/// For a file outside the app, where a note's address opens nothing and a
/// site's one still does.
export function mentionsToWords(doc: unknown): unknown {
  return mapNodes(doc as DocNode, (leaf) =>
    isSite(leaf)
      ? (mentionsToLinks(leaf) as DocNode)
      : isMention(leaf)
        ? {
            type: "text",
            text: mentionLabel(leaf) || "Без названия",
            ...(leaf.marks?.length ? { marks: leaf.marks } : {}),
          }
        : leaf,
  );
}

export function hasMention(doc: unknown): boolean {
  const node = doc as DocNode | null;
  return isMention(node) || (node?.content ?? []).some(hasMention);
}

export const hasMentionAddress = (text: string) => text.includes(ADDRESS);

/// The name is as large as the words around it, in a heading too.
export function sizeAround(props: RichNodeViewProps) {
  library.revision();
  const pos = props.getPos();
  if (pos != null) {
    const around = props.editor.resolve(pos) as {
      parent: string;
      start: number;
    };
    if (around.parent === "heading") {
      const heading = props.editor.nodeAt(around.start - 1) as DocNode | null;
      const level = Number(heading?.attrs?.level ?? 1);
      return {
        fontSize: headingFontSize(level),
        lineHeight: headingLineHeight(level),
        fontWeight: "700" as const,
      };
    }
  }
  return {
    fontSize: textSize(),
    lineHeight: Math.round(textSize() * 1.5),
    fontWeight: NOTE_WEIGHT,
  };
}

/// A longer name ends in an ellipsis. In points: a view inside a line of text
/// has no width to take a share of.
const NAME_MAX = 400;

/// A site's own icon.
export type SitePicture = { src: string; dark: boolean };

/// What a mention looks like, whatever it names: the icon says the kind, and
/// the words are the text's own over a quiet line.
export function MentionLink(props: {
  icon: GlyphName;
  /// The site's own icon, once it is known.
  picture?: SitePicture;
  label: string;
  gone: boolean;
  selected: boolean;
  /// The pointer is over it, and it leads somewhere.
  lit: boolean;
  size: ReturnType<typeof sizeAround>;
}) {
  const ink = () => {
    if (props.lit) return palette().accent;
    return props.gone ? palette().muted : palette().foreground;
  };
  const iconSize = () => Math.round(props.size.fontSize * 0.875);
  return (
    <View
      class="flex-row items-center"
      style={{
        height: props.size.lineHeight,
        gap: 4,
        borderRadius: 4,
        backgroundColor: props.selected
          ? colorAlpha(palette().accent, 0.25)
          : "transparent",
      }}
    >
      {props.picture ? (
        // Sites draw their icons for a light tab: a dark one would be lost on
        // a dark page, so it alone gets a light ground.
        <View
          class="items-center justify-center"
          style={{
            width: iconSize() + 2,
            height: iconSize() + 2,
            borderRadius: 4,
            backgroundColor:
              props.picture.dark && onDark()
                ? palette().foreground
                : "transparent",
          }}
        >
          <Image
            src={props.picture.src}
            style={{ width: iconSize(), height: iconSize(), borderRadius: 3 }}
          />
        </View>
      ) : (
        <Glyph
          name={props.icon}
          size={iconSize()}
          color={props.lit ? palette().accent : palette().muted}
        />
      )}
      <Text
        class="truncate"
        style={{
          ...props.size,
          maxWidth: NAME_MAX,
          color: ink(),
          textDecorationLine: props.gone ? "none" : "underline",
          textDecorationColor: props.lit ? ink() : colorAlpha(ink(), LINK_LINE),
          textDecorationThickness: LINK_THICKNESS,
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

function MentionView(props: RichNodeViewProps) {
  const id = () => String(props.node.attrs?.id);
  const gone = () => library.title(id()) === null;
  const label = () => mentionLabel(props.node as DocNode) || "Без названия";
  const over = signal(false);
  return (
    <View
      role="link"
      onMouseEnter={() => over.set(true)}
      onMouseLeave={() => over.set(false)}
      accessibilityLabel={`Заметка «${label()}»`}
      onPress={() => {
        if (!gone()) library.open(id());
      }}
      style={{ cursor: gone() ? "default" : "pointer" }}
    >
      <MentionLink
        icon="noteSolid"
        label={label()}
        gone={gone()}
        selected={props.selected}
        lit={over() && !gone()}
        size={sizeAround(props)}
      />
    </View>
  );
}

export const noteMention = defineExtension({
  name: MENTION,
  node: {
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,
    attrs: { id: {}, label: { default: "" } },
    renderText: "{label}",
  },
  addNodeView: () => MentionView,
});

const ROWS = 50;

/// The notes whose name holds `query`, as rows of the list under a typed `@`.
export function mentionRows(query: string): PickerRow[] {
  const wanted = query.trim().toLowerCase();
  return library
    .targets()
    .filter((note) => note.title.toLowerCase().includes(wanted))
    .slice(0, ROWS)
    .map((note) => ({
      label: note.title,
      spoken: `Сослаться на «${note.title}»`,
      icon: "note" as const,
      note,
      make: () =>
        insertContent([
          { type: MENTION, attrs: { id: note.id, label: note.title } },
          { type: "text", text: " " },
        ] as never),
    }));
}
