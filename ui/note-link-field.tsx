import { keymap, effect, cleanup, signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import type { RichEditorSession } from "nsh/base";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import { putSite, siteAddress } from "./note-site";
import { SITE } from "./note-mention";
import type { ThemeColors } from "./themes";

/// The small card that gives words an address: ⌘K over selected words, or
/// «Изменить ссылку» on a link that is there.
type Target = {
  session: RichEditorSession;
  from: number;
  to: number;
  href: string;
  words: string;
};
type Spot = { left: number; top?: number; bottom?: number };

/// Room for a common address in one piece.
export const LINK_FIELD_WIDTH = 400;

const target = signal<Target | null>(null);
const spot = signal<Spot | null>(null);
const wrong = signal(false);

type FieldPage = {
  place(pos: number, put: (spot: Spot) => void): void;
  focusCaret(): void;
};
let page: FieldPage;
export function bindLinkField(next: FieldPage) {
  page = next;
}

export const linkFieldOpen = () => target() !== null;

function show(next: Target) {
  spot.set(null);
  wrong.set(false);
  target.set(next);
  page.place(next.from, (at) => spot.set(at));
}

/// The link at `pos`, with its words and address ready to change.
export function editLink(session: RichEditorSession, pos: number) {
  const node = session.nodeAt(pos) as {
    type?: string;
    attrs?: Record<string, unknown>;
  } | null;
  if (node?.type !== SITE) return false;
  show({
    session,
    from: pos,
    to: pos + 1,
    href: String(node.attrs?.href),
    words: String(node.attrs?.label),
  });
  return true;
}

/// Opens the field for the words selected in one line; false when there are
/// none, and the key is the search's.
export function linkSelected(session: RichEditorSession | null): boolean {
  if (!session?.isFocused || session.findParentNode("codeBlock")) return false;
  const { anchor, head } = session.selection as {
    anchor?: number;
    head?: number;
  };
  if (typeof anchor !== "number") return false;
  const from = Math.min(anchor, head ?? anchor);
  const to = Math.max(anchor, head ?? anchor + 1);
  if (to === from + 1 && editLink(session, from)) return true;
  const words = session.textBetween(from, to, "\n");
  if (!words.trim() || words.includes("\n")) return false;
  show({ session, from, to, href: "", words });
  return true;
}

export function closeLinkField() {
  if (target()) target.set(null);
}

export function LinkField(props: { colors: ThemeColors }) {
  const at = target()!;
  const href = signal(at.href);
  const words = signal(at.words);
  const leave = () => {
    closeLinkField();
    page.focusCaret();
  };
  const apply = () => {
    const address = siteAddress(href());
    if (!address) {
      wrong.set(true);
      return;
    }
    leave();
    putSite(at.session, at, address, words());
  };
  effect(() =>
    keymap.bind("escape", leave, { when: "always", overFocused: true }),
  );
  // The focus goes between the two fields; once neither takes it, the card goes.
  let leaving: ReturnType<typeof setTimeout> | null = null;
  const onFocus = () => {
    if (leaving) clearTimeout(leaving);
    leaving = null;
  };
  const onBlur = () => {
    onFocus();
    leaving = setTimeout(closeLinkField, 50);
  };
  cleanup(onFocus);
  const row = (icon: GlyphName, input: ReturnType<typeof Input>) => (
    <View
      class="flex-row items-center"
      style={{ paddingHorizontal: 14, gap: 10 }}
    >
      <Glyph name={icon} size={16} color={props.colors.muted} />
      {input}
    </View>
  );
  const field = {
    flex: 1,
    height: 38,
    paddingHorizontal: 0,
    fontSize: 14,
    backgroundColor: "transparent",
    borderWidth: 0,
    color: props.colors.foreground,
    placeholderColor: props.colors.muted,
  } as const;
  return (
    <View
      testID="note-link-field"
      class="absolute flex-col border"
      onPress={() => {}}
      style={{
        ...(spot() ?? { left: 0, top: 0 }),
        opacity: spot() ? 1 : 0,
        width: LINK_FIELD_WIDTH,
        borderRadius: 12,
        borderColor: props.colors.border,
        backgroundColor: props.colors.card,
        boxShadow: "0 8px 24px rgba(0,0,0,0.24)",
      }}
    >
      {row(
        "globe",
        <Input
          autoFocus
          value={href()}
          accessibilityLabel="Адрес ссылки"
          placeholder="Адрес сайта"
          onChange={(event) => {
            wrong.set(false);
            href.set(event.value);
          }}
          // A wrong address keeps the field, to be corrected.
          submitBehavior="submit"
          onSubmit={apply}
          onFocus={onFocus}
          onBlur={onBlur}
          style={field}
        />,
      )}
      <View
        style={{
          height: 1,
          marginHorizontal: 14,
          backgroundColor: props.colors.border,
        }}
      />
      {row(
        "edit",
        <Input
          value={words()}
          accessibilityLabel="Текст ссылки"
          placeholder="Текст ссылки"
          onChange={(event) => words.set(event.value)}
          submitBehavior="submit"
          onSubmit={apply}
          onFocus={onFocus}
          onBlur={onBlur}
          style={field}
        />,
      )}
      {wrong() && (
        <Text
          style={{
            color: props.colors.muted,
            fontSize: 13,
            paddingHorizontal: 14,
            paddingBottom: 10,
          }}
        >
          Это не похоже на адрес сайта
        </Text>
      )}
    </View>
  );
}
