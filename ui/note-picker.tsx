import {
  effect,
  keymap,
  LayoutAnimation,
  cleanup,
  Scroll,
  signal,
  Text,
  View,
} from "nsh";
import type { ScrollRef } from "nsh";
import { chain, deleteRange, Input } from "nsh/base";
import type { RichCommand, RichEditorSession } from "nsh/base";
import { mixHex } from "./chrome";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import type { ThemeColors } from "./themes";

/// The small palette under a typed `/` or `@`: ⌘K's card, field and rows in a
/// size that fits beside a caret. The mark stays in the text, the words after
/// it go to the field, and a pick replaces both.
export type PickerRow = {
  label: string;
  /// What a screen reader says for the row, when the label is not enough.
  spoken?: string;
  icon?: GlyphName;
  make: () => RichCommand;
  /// The note the row names, for a text that takes no commands.
  note?: { id: string; title: string };
};
type Mark = "/" | "@";
type Typed = { mark: Mark; from: number; to: number; tail: string };

type PickerPage = {
  rows(mark: Mark, query: string): PickerRow[];
  /// Puts the list by a position of the caret's editor.
  place(pos: number): void;
  /// Gives the keyboard back to the caret.
  focusCaret(): void;
};

/// The text the mark was typed in: a note's editor or the journal's field.
export type PickerText = PickerPage & {
  insert(words: string, at: number): void;
  /// Takes `range` out, and puts what the row names in its place.
  replace(range: { from: number; to: number }, row?: PickerRow): void;
};

const WIDTH = 280;
const FIELD = 38;
const ROW = 32;
const PAD = 4;
const LIST_MAX = ROW * 8 + PAD;
export const PICKER_WIDTH = WIDTH;
export const PICKER_HEIGHT = FIELD + LIST_MAX + PAD;

const PLACEHOLDER: Record<Mark, string> = {
  "/": "Найти блок",
  "@": "Найти заметку",
};

const open = signal<Mark | null>(null);
const query = signal("");
const index = signal(0);
/// Where the card stands: under the caret by its top, over it by its bottom,
/// so a list that gets shorter stays by the line it belongs to.
type Spot = { left: number; top?: number; bottom?: number };
const spot = signal<Spot | null>(null);

let page: PickerPage;
let typed: Typed | null = null;
let source: PickerText | null = null;
/// What tells one text from another.
let owner: object | null = null;
/// A mark that was left as text: the list does not come back to it.
let left: { owner: object; from: number } | null = null;

export function bindPicker(next: PickerPage) {
  page = next;
}

export const pickerOpen = () => open() !== null;
export const placePicker = (next: Spot) => spot.set(next);

/// The mark right before the caret and what was typed after it.
function typedAt(live: RichEditorSession): Typed | null {
  if (live.findParentNode("codeBlock")) return null;
  const selection = live.selection as {
    type?: string;
    anchor?: number;
    head?: number;
  } | null;
  const at = selection?.anchor;
  if (selection?.type !== "text" || typeof at !== "number") return null;
  if ((selection.head ?? at) !== at) return null;
  return typedIn(live.textBetween(0, at, "\n"), at);
}

/// The mark that ends `before`, the text up to a caret at `at`.
export function typedIn(before: string, at: number): Typed | null {
  // A block's own start or a space before the mark: anywhere else it is a
  // date, a path or a mail address.
  const found = /(?:^|\s)([/@])([^\s/@]*)$/.exec(before);
  if (!found) return null;
  const tail = found[2] ?? "";
  return {
    mark: found[1] as Mark,
    from: at - tail.length - 1,
    to: at,
    tail,
  };
}

export function syncPicker(live: RichEditorSession) {
  followPicker(live, typedAt(live), {
    ...page,
    insert: (words) =>
      live.run({ command: "insertText", text: words } as never),
    replace: (range, row) =>
      live.run(
        row ? chain([deleteRange(range), row.make()]) : deleteRange(range),
      ),
  });
}

/// Follows the text of `key`: opens at a fresh mark, and takes the letters
/// that were typed before the field got the keyboard.
export function followPicker(
  key: object,
  next: Typed | null,
  text: PickerText,
) {
  // Another editor of a split page reports revisions of its own.
  if (owner && owner !== key) return;
  if (owner) {
    if (!next || next.from !== typed?.from) {
      closePicker();
      return;
    }
    const late = next.tail.slice(typed.tail.length);
    typed = next;
    if (late) query.set(late + query());
    return;
  }
  if (!next) left = null;
  if (!next || next.tail) return;
  if (left?.owner === key && left.from === next.from) return;
  if (!text.rows(next.mark, "").length) return;
  typed = next;
  owner = key;
  source = text;
  query.set("");
  index.set(0);
  spot.set(null);
  open.set(next.mark);
  text.place(next.from);
}

/// Closes the list and leaves the text as it is.
export function closePicker() {
  if (owner && typed) left = { owner, from: typed.from };
  typed = null;
  owner = null;
  source = null;
  if (pickerOpen()) open.set(null);
}

/// The list was not what the mark was for: the words go to the text.
function leaveAsText() {
  const text = source;
  const range = typed;
  if (!text || !range) return;
  const words = query().slice(range.tail.length);
  closePicker();
  text.focusCaret();
  if (words) text.insert(words, range.to);
}

/// Takes the mark back out of the text.
function erase() {
  const text = source;
  const range = typed;
  if (!text || !range) return;
  closePicker();
  text.focusCaret();
  text.replace(range);
}

/// Escape after `/` takes the mark back; an `@` stays the letter it is.
const cancel = () => (typed?.mark === "@" ? leaveAsText() : erase());

function pick(row: PickerRow | undefined) {
  const text = source;
  const range = typed;
  if (!text || !range) return;
  if (!row) return leaveAsText();
  closePicker();
  text.focusCaret();
  text.replace(range, row);
  // The block may have split the page into editors that mount after this run:
  // the caret's keyboard is claimed once they are there.
  setTimeout(() => text.focusCaret(), 0);
}

export function NotePicker(props: { colors: ThemeColors }) {
  const mark = open() ?? "/";
  const rows = () => source?.rows(mark, query()) ?? [];
  const ink = (amount: number) =>
    mixHex(props.colors.card, props.colors.foreground, amount);
  let list: ScrollRef | null = null;
  let scrolled = 0;
  // On macOS a press on a row takes the field's focus before the row hears of
  // it: the blur waits to learn where the press went.
  let held = false;
  let leaving: ReturnType<typeof setTimeout> | null = null;
  cleanup(() => {
    if (leaving) clearTimeout(leaving);
  });
  const hold = () => {
    held = true;
  };

  const show = (row: number) => {
    index.set(row);
    const top = row * ROW;
    if (top < scrolled) scrolled = top;
    else if (top + ROW > scrolled + LIST_MAX - PAD)
      scrolled = top + ROW - LIST_MAX + PAD;
    else return;
    list?.scrollTo({ y: scrolled, animated: false });
  };
  const move = (step: number) => {
    const count = rows().length;
    if (count) show((index() + step + count) % count);
  };
  effect(() =>
    keymap.bind(
      {
        up: () => move(-1),
        down: () => move(1),
        tab: () => pick(rows()[index()]),
        escape: cancel,
      },
      { when: "always", overFocused: true, repeat: true },
    ),
  );
  // With nothing left to erase in the field, Backspace erases the mark.
  effect(() => {
    if (query()) return;
    return keymap.bind("backspace", erase, {
      when: "always",
      overFocused: true,
    });
  });

  return (
    <View
      testID="note-picker"
      class="absolute flex-col border"
      // A press on the card is not a press on the page under it.
      onPressDown={hold}
      onPress={() => {}}
      style={{
        ...(spot() ?? { left: 0, top: 0 }),
        opacity: spot() ? 1 : 0,
        width: WIDTH,
        borderRadius: 12,
        borderColor: props.colors.border,
        backgroundColor: props.colors.card,
        boxShadow: "0 8px 24px rgba(0,0,0,0.24)",
      }}
    >
      <Input
        autoFocus
        value={query()}
        accessibilityLabel={PLACEHOLDER[mark]}
        placeholder={PLACEHOLDER[mark]}
        onChange={(event) => {
          // A space right after the mark: it was a character, not a call.
          if (event.value.startsWith(" ")) {
            query.set(event.value);
            leaveAsText();
            return;
          }
          LayoutAnimation.configureNext({
            duration: 120,
            update: { type: "easeOut", duration: 120 },
          });
          query.set(event.value);
          show(0);
        }}
        onSubmit={() => pick(rows()[index()])}
        onFocus={() => {
          held = false;
        }}
        onBlur={() => {
          leaving = setTimeout(() => {
            if (!held) closePicker();
          }, 50);
        }}
        style={{
          height: FIELD,
          paddingHorizontal: 14,
          fontSize: 14,
          backgroundColor: "transparent",
          borderWidth: 0,
          color: props.colors.foreground,
          placeholderColor: props.colors.muted,
        }}
      />
      <Scroll
        ref={(node) => {
          list = node;
        }}
        onScroll={(event) => {
          scrolled = event.offset.y;
        }}
        style={{ maxHeight: LIST_MAX, paddingBottom: PAD }}
        scrollbar={false}
      >
        {rows().length === 0 && (
          <Text
            style={{
              color: props.colors.muted,
              fontSize: 13,
              paddingHorizontal: 14,
              paddingVertical: 7,
            }}
          >
            Ничего не найдено
          </Text>
        )}
        {rows().map((row, at) => (
          <View
            class="flex-row items-center"
            role="button"
            accessibilityLabel={row.spoken ?? row.label}
            accessibilityState={{ selected: at === index() }}
            onPressDown={hold}
            onPress={() => pick(row)}
            hoverStyle={
              at === index() ? undefined : { backgroundColor: ink(0.05) }
            }
            style={{
              height: ROW,
              marginHorizontal: PAD,
              paddingHorizontal: 10,
              borderRadius: 8,
              gap: 8,
              cursor: "pointer",
              backgroundColor: at === index() ? ink(0.09) : "transparent",
            }}
          >
            {row.icon ? (
              <Glyph
                name={row.icon}
                size={15}
                color={
                  at === index() ? props.colors.foreground : props.colors.muted
                }
              />
            ) : null}
            <Text
              class="min-w-0 flex-1 truncate"
              style={{ color: props.colors.foreground, fontSize: 14 }}
            >
              {row.label}
            </Text>
          </View>
        ))}
      </Scroll>
    </View>
  );
}
