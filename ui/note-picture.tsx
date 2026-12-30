import { effect, Image, cleanup, signal, Text, untracked, View } from "nsh";
import { insertContentAt, RichImage, setNodeSelection } from "nsh/base";
import type { RichNodeViewProps } from "nsh/base";
import { colorAlpha } from "./chrome";
import { popupNativeMenu } from "./native-menu";
import { BLOCK_INDENT } from "./note-blocks";
import { pageColors } from "./note-mention";
import { holdPicture } from "./note-picture-files";
import {
  PICTURE_MIN,
  pictureBoxes,
  widestPicture,
} from "./note-picture-layout";

/// A picture of a note. One alone in its line is centred and takes the width
/// it is dragged to; pictures side by side in a line are an album.

let column: () => number = () => 0;
let page: () => number = () => 0;

/// How wide the text of the open note is, and the page it is on.
export function bindPictureRoom(text: () => number, whole: () => number) {
  column = text;
  page = whole;
}

type Shown = {
  /// The editor the picture is in: a note with code has several.
  group: object;
  pos: () => number | null;
  aspect: () => number;
};

const pictures = signal<Shown[]>([]);

/// The pictures that stand next to each other with this one among them.
function albumOf(mine: Shown): Shown[] {
  const near = new Map<number, Shown>();
  for (const one of pictures()) {
    const at = one.group === mine.group ? one.pos() : null;
    if (at !== null) near.set(at, one);
  }
  const at = mine.pos();
  if (at === null) return [mine];
  let from = at;
  while (near.has(from - 1)) from -= 1;
  const album: Shown[] = [];
  for (let next = from; near.has(next); next += 1) album.push(near.get(next)!);
  return album.length ? album : [mine];
}

function PictureView(props: RichNodeViewProps, group: object) {
  const src = () => String(props.node.attrs.src ?? "");
  const aspect = signal(0);
  const dragged = signal<number | null>(null);
  const over = signal(false);
  let start = 0;
  let grabbed = 0;
  const mine: Shown = {
    group,
    pos: () => props.getPos() ?? null,
    aspect: () => aspect() || 1.5,
  };
  pictures.set([...untracked(pictures), mine]);
  cleanup(() =>
    pictures.set(untracked(pictures).filter((one) => one !== mine)),
  );

  /// What `<Image>` takes: `null` while the file has not come.
  const picture = signal<ReturnType<typeof holdPicture> | null>(null);
  effect(() => {
    const asked = src();
    const next = untracked(() => holdPicture(asked));
    picture.set(next);
    cleanup(next.release);
  });
  const shown = () => picture()?.data() ?? null;
  const natural = signal(0);
  effect(() => {
    const asked = shown();
    if (!asked) return;
    Image.getSize(asked).then(
      (size) => {
        if (asked !== untracked(shown) || !size.width || !size.height) return;
        natural.set(size.width);
        aspect.set(size.width / size.height);
      },
      () => {},
    );
  });

  const depth = () => {
    const pos = props.getPos();
    return pos == null
      ? 1
      : (props.editor.resolve(pos) as { depth: number }).depth;
  };
  const room = () => {
    // A list's item is two steps deeper than its list.
    const inset = Math.ceil((depth() - 1) / 2) * BLOCK_INDENT.orderedList;
    // A hair less than the line: a row that rounds up would wrap.
    return Math.max(PICTURE_MIN, column() - inset - 1);
  };
  /// In a list or a quote a picture keeps to the text: its line is not in the
  /// middle of the page.
  const most = () => (depth() > 1 ? room() : widestPicture(room(), page()));
  const alone = () => albumOf(mine).length === 1;
  const box = () => {
    const album = albumOf(mine);
    const wanted =
      dragged() ??
      (Number(props.node.attrs.width) || Math.min(natural() || room(), room()));
    return pictureBoxes(
      album.map((one) => one.aspect()),
      room(),
      wanted,
      most(),
    )[album.indexOf(mine)]!;
  };
  const setWidth = (width: number | null) => props.updateAttributes({ width });
  const pick = () => {
    const pos = props.getPos();
    if (pos != null) props.editor.run(setNodeSelection(pos));
  };
  /// Takes the picture out of the album to a line of its own under it.
  const part = () => {
    const pos = props.getPos();
    if (pos == null) return;
    const { end } = props.editor.resolve(pos) as { end: number };
    const attrs = { ...props.node.attrs };
    props.editor.run(
      insertContentAt(end + 1, {
        type: "paragraph",
        content: [{ type: "image", attrs }],
      } as never),
    );
    props.deleteNode();
  };
  const menu = (at: { x: number; y: number }) =>
    popupNativeMenu(
      [
        ...(alone()
          ? [
              {
                label: "По ширине текста",
                onSelect: () => setWidth(Math.round(room())),
              },
              ...(most() > room() + 1
                ? [
                    {
                      label: "Шире текста",
                      onSelect: () => setWidth(Math.round(most())),
                    },
                  ]
                : []),
              { label: "Исходный размер", onSelect: () => setWidth(null) },
            ]
          : [{ label: "Вынести из альбома", onSelect: part }]),
        {
          label: "Удалить картинку",
          icon: "trash" as const,
          destructive: true,
          onSelect: () => props.deleteNode(),
        },
      ],
      at,
    );

  const handle = (side: 1 | -1) => (
    <View
      accessibilityLabel={
        side > 0 ? "Ширина картинки справа" : "Ширина картинки слева"
      }
      class="absolute top-0 bottom-0 items-center justify-center"
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => {
        start = box().width;
        grabbed = event.pageX;
      }}
      onResponderMove={(event) =>
        // The picture grows both ways from the middle, so its edge follows
        // the pointer at twice the distance.
        dragged.set(
          Math.min(
            most(),
            Math.max(PICTURE_MIN, start + (event.pageX - grabbed) * side * 2),
          ),
        )
      }
      onResponderRelease={() => {
        const width = dragged();
        if (width !== null) setWidth(Math.round(width));
        dragged.set(null);
      }}
      onResponderTerminate={() => dragged.set(null)}
      style={{
        width: 16,
        [side > 0 ? "right" : "left"]: 0,
        cursor: "ew-resize",
      }}
    >
      <View
        style={{
          width: 5,
          height: 44,
          borderRadius: 3,
          borderWidth: 1,
          borderColor: colorAlpha("#000000", 0.35),
          backgroundColor: "#ffffff",
          opacity: over() || props.selected || dragged() !== null ? 0.95 : 0,
        }}
      />
    </View>
  );

  return (
    <View
      style={{
        width: box().before + box().width + box().after,
        height: box().height + 8,
      }}
    >
      <View
        role="image"
        accessibilityLabel={String(props.node.attrs.alt ?? "") || "Картинка"}
        onMouseEnter={() => over.set(true)}
        onMouseLeave={() => over.set(false)}
        onPress={pick}
        onContextMenu={(event) => {
          pick();
          menu(event.pagePosition);
        }}
        style={{
          marginTop: 4,
          marginLeft: box().before,
          flexShrink: 0,
          width: box().width,
          height: box().height,
          cursor: "default",
        }}
      >
        {shown() ? (
          <Image
            src={shown()!}
            style={{
              width: box().width,
              height: box().height,
              borderRadius: 6,
              opacity: aspect() ? 1 : 0,
            }}
          />
        ) : (
          <View
            class="items-center justify-center overflow-hidden"
            style={{
              width: box().width,
              height: box().height,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: pageColors().border,
            }}
          >
            <Text style={{ fontSize: 13, color: pageColors().muted }}>
              {picture()?.failed()
                ? "Не удалось прочитать картинку"
                : "Картинка ещё не получена"}
            </Text>
          </View>
        )}
        {props.selected && (
          <View
            class="absolute left-0 right-0 top-0 bottom-0"
            style={{
              borderRadius: 6,
              borderWidth: 2,
              borderColor: pageColors().accent,
              pointerEvents: "none",
            }}
          />
        )}
        {alone() && handle(-1)}
        {alone() && handle(1)}
      </View>
    </View>
  );
}

export const notePicture = RichImage.configure({ inline: true }).extend({
  addNodeView: () => {
    // Asked once for each editor, so this names the editor.
    const group = {};
    return (props) => PictureView(props, group);
  },
});
