/// A right click in the editor copies by the editor's own hand, past the keys
/// this page captures, and that would write a picture's address out as text.
/// While the selection takes a picture, the right click opens this page's menu
/// instead. It has no «Вставить»: only the editor's own menu pastes everything
/// the clipboard holds, and ⌘V still does.

import { signal } from "nsh";
import { selectAll } from "nsh/base";
import type { RichEditorSession } from "nsh/base";
import { popupNativeMenu } from "./native-menu";
import { copySelection, selectsPicture } from "./note-blocks";

const holder = signal<RichEditorSession | null>(null);

export function watchPictureCopy(session: RichEditorSession) {
  holder.set(selectsPicture(session) ? session : null);
}

/// The page's right click, or nothing to leave it to the editor. `open` says
/// whether the editor is still on the page.
export function pictureCopyMenu(
  open: (session: RichEditorSession) => boolean,
  markdownOf: (doc: unknown) => string,
  htmlOf: (doc: unknown) => string,
) {
  const live = holder();
  if (!live || !open(live)) return undefined;
  return (event: { pagePosition: { x: number; y: number } }) => {
    const copy = (remove: boolean) => () =>
      void copySelection(live, remove, markdownOf, htmlOf);
    popupNativeMenu(
      [
        { label: "Вырезать", onSelect: copy(true) },
        { label: "Скопировать", icon: "copy", onSelect: copy(false) },
        {
          label: "Выбрать всё",
          onSelect: () => void live.run(selectAll()),
        },
      ],
      event.pagePosition,
    );
  };
}
