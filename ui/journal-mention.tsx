/// The list under an `@` typed in the journal: the notes' own list over a plain
/// field.
import { cleanup, effect, signal, View } from "nsh";
import type { LinkedText } from "./journal-links";
import { mentionRows } from "./note-mention";
import {
  closePicker,
  followPicker,
  NotePicker,
  PICKER_HEIGHT,
  PICKER_WIDTH,
  pickerOpen,
  placePicker,
  typedIn,
} from "./note-picker";
import type { PickerText } from "./note-picker";
import type { ThemeColors } from "./themes";

type Node = { focus(): void; setSelection(start: number, end?: number): void };
type Caret = {
  origin: { x: number; y: number };
  size: { height: number };
};

/// Where the caret of the field that is typed in stands in the window.
const caretAt = signal<Caret | null>(null);

export function createMentionField(linked: LinkedText) {
  let node: Node | undefined;
  // The field takes the new text first; a caret set before that is of the old.
  const caretTo = (at: number) =>
    void setTimeout(() => node?.setSelection(at), 0);
  const source: PickerText = {
    rows: (mark, query) => (mark === "@" ? mentionRows(query) : []),
    // `JournalPicker` follows the caret itself.
    place() {},
    focusCaret: () => node?.focus(),
    insert(words, at) {
      const text = linked.text();
      linked.change(text.slice(0, at) + words + text.slice(at));
      caretTo(at + words.length);
    },
    replace({ from, to }, row) {
      if (row?.note) {
        caretTo(linked.put(from, to, row.note));
        return;
      }
      linked.change(linked.text().slice(0, from) + linked.text().slice(to));
      caretTo(from);
    },
  };
  return {
    bind(next: Node | undefined) {
      node = next;
    },
    focus: () => node?.focus(),
    changed(text: string) {
      const caret = linked.change(text);
      followPicker(linked, typedIn(text.slice(0, caret), caret), source);
    },
    caretMoved: (bounds: Caret) => caretAt.set(bounds),
  };
}

/// Covers the page it stands on, and takes no presses beside the list.
export function JournalPicker(props: { colors: ThemeColors }) {
  let page: { measure(): Promise<any> } | undefined;
  effect(() => {
    const caret = caretAt();
    if (!pickerOpen() || !caret) return;
    void page?.measure().then((box) => {
      if (!box) return;
      const { width, height } = box.bounds.size;
      const x = caret.origin.x - box.pagePosition.x;
      const y = caret.origin.y - box.pagePosition.y;
      const left = Math.max(0, Math.min(x, width - PICKER_WIDTH - 8));
      const below = y + caret.size.height + 4;
      if (below + PICKER_HEIGHT <= height || y < PICKER_HEIGHT)
        placePicker({ left, top: below });
      else placePicker({ left, bottom: height - y + 6 });
    });
  });
  cleanup(closePicker);
  return (
    <View
      ref={(node) => {
        page = node;
      }}
      class="absolute left-0 right-0 top-0 bottom-0"
      style={{ pointerEvents: "box-none" }}
    >
      {pickerOpen() && <NotePicker colors={props.colors} />}
    </View>
  );
}
