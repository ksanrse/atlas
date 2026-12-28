import { Clipboard, effect, openUrl, signal, View } from "nsh";
import {
  chain,
  defineExtension,
  insertContentAt,
  link,
  setMeta,
  setNodeAttribute,
  setNodeSelection,
} from "nsh/base";
import type { RichEditorSession, RichNodeViewProps } from "nsh/base";
import { popupNativeMenu } from "./native-menu";
import { blockSize } from "./note-blocks";
import {
  MentionLink,
  mentionsFromLinks,
  SITE,
  sizeAround,
} from "./note-mention";
import type { SitePicture } from "./note-mention";

/// A link to a site inside a note: words of any kind over an address, with the
/// site's own icon on their left. The Engine stores it as an ordinary link.
type SiteNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: SiteNode[];
};
export type SitePreview = {
  url: string;
  title: string | null;
  icon: string | null;
  /// The icon has nothing bright in it, so a dark page would swallow it.
  iconDark?: boolean;
};

type SiteHost = {
  /// Asks the host for the page's name and icon; the answer is `showSite`.
  preview(url: string): void;
  /// The editors of the open note.
  sessions(): RichEditorSession[];
  /// Opens the field with the link's address and words.
  edit(session: RichEditorSession, pos: number): void;
};

let host: SiteHost;
export function bindSites(next: SiteHost) {
  host = next;
}

const icons = signal<Record<string, SitePicture>>({});
const asked = new Set<string>();
/// Addresses that were put in just now with no words of their own: the page's
/// name takes their place. A link that was stored keeps what it says.
const unnamed = new Set<string>();

function ask(url: string) {
  if (asked.has(url)) return;
  asked.add(url);
  host.preview(url);
}

function eachNode(
  doc: unknown,
  visit: (node: SiteNode, pos: number, parent: SiteNode) => void,
) {
  const walk = (parent: SiteNode, start: number) => {
    let pos = start;
    for (const node of parent.content ?? []) {
      visit(node, pos, parent);
      walk(node, pos + 1);
      pos += blockSize(node);
    }
  };
  walk(doc as SiteNode, 0);
}

export function showSite({ url, title, icon, iconDark }: SitePreview) {
  if (icon)
    icons.set({ ...icons(), [url]: { src: icon, dark: iconDark === true } });
  if (!unnamed.delete(url) || !title?.trim()) return;
  const name = title.replace(/\s+/g, " ").trim();
  for (const session of host.sessions())
    eachNode(session.getJSON(), (node, pos) => {
      if (
        node.type === SITE &&
        node.attrs?.href === url &&
        isAddress(String(node.attrs.label))
      )
        session.run(
          chain([
            setMeta("appendedTransaction", true),
            setNodeAttribute(pos, "label", name),
          ]),
        );
    });
}

const isAddress = (words: string) => /^https?:\/\/\S+$/i.test(words);

/// `example.com` or a whole address, as an address a browser opens; null for
/// anything else.
export function siteAddress(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  const whole = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  return /^https?:\/\/([^\s/?#:@]+\.[^\s/?#:@.]{2,}|localhost)([:/?#]|$)/i.test(
    whole,
  )
    ? whole
    : null;
}

/// Finds the addresses that are typed and pasted; `settleSites` takes over.
export const siteLinks = () => link({ defaultProtocol: "https" });

/// Puts the link in place of `range`.
export function putSite(
  session: RichEditorSession,
  range: { from: number; to: number },
  href: string,
  words: string,
) {
  const label = words.trim() || href;
  if (isAddress(label)) unnamed.add(href);
  session.run(
    insertContentAt(range, { type: SITE, attrs: { href, label } } as never),
  );
}

/// Every way a link gets into the text (a paste, a paste over words, a typed
/// address) leaves the editor's own link mark: it becomes a site link here,
/// within the same step of the undo history.
export function settleSites(session: RichEditorSession) {
  // An undo brought the mark back: it is what the reader asked for.
  if (session.redoDepth > 0) return;
  const found: { from: number; to: number; node: SiteNode }[] = [];
  eachNode(session.getJSON(), (node, pos, parent) => {
    if (typeof node.text !== "string") return;
    // Read among its neighbours: words of mixed looks stay one plain link.
    const at = parent.content!.indexOf(node);
    const site = (mentionsFromLinks(parent) as SiteNode).content![at]!;
    if (site.type === SITE)
      found.push({ from: pos, to: pos + node.text.length, node: site });
  });
  for (const { from, to, node } of found.reverse()) {
    if (isAddress(String(node.attrs?.label)))
      unnamed.add(String(node.attrs?.href));
    session.run(
      chain([
        setMeta("appendedTransaction", true),
        insertContentAt({ from, to }, node as never, {
          updateSelection: false,
        }),
      ]),
    );
  }
}

function SiteView(props: RichNodeViewProps) {
  const href = () => String(props.node.attrs?.href);
  const label = () => String(props.node.attrs?.label);
  const over = signal(false);
  effect(() => ask(href()));
  const menu = (at: { x: number; y: number }) => {
    const pos = props.getPos();
    if (pos == null) return;
    popupNativeMenu(
      [
        {
          label: "Изменить ссылку",
          icon: "edit",
          onSelect: () => host.edit(props.editor, pos),
        },
        {
          label: "Скопировать адрес",
          icon: "copy",
          onSelect: () => void Clipboard.writeText(href()),
        },
        {
          label: "Убрать ссылку",
          icon: "close",
          onSelect: () =>
            props.editor.run(
              insertContentAt({ from: pos, to: pos + 1 }, {
                type: "text",
                text: label(),
              } as never),
            ),
        },
      ],
      at,
    );
  };
  return (
    <View
      role="link"
      accessibilityLabel={`Ссылка «${label()}»`}
      onMouseEnter={() => over.set(true)}
      onMouseLeave={() => over.set(false)}
      onPress={() => void openUrl(href())}
      onContextMenu={(event) => {
        const pos = props.getPos();
        if (pos != null) props.editor.run(setNodeSelection(pos));
        menu(event.pagePosition);
      }}
      style={{ cursor: "pointer" }}
    >
      <MentionLink
        icon="globe"
        picture={icons()[href()]}
        label={label()}
        gone={false}
        selected={props.selected}
        lit={over()}
        size={sizeAround(props)}
      />
    </View>
  );
}

export const siteLink = defineExtension({
  name: SITE,
  node: {
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,
    attrs: { href: {}, label: { default: "" } },
    renderText: "{label}",
  },
  addNodeView: () => SiteView,
});
