/// How pictures stand on the page: one alone is centred in the text's column,
/// several in a row are an album that fills it.

export type PictureBox = {
  width: number;
  height: number;
  /// The room before and after the picture inside its place in the line.
  before: number;
  after: number;
};

export const ALBUM_GAP = 8;
const ROW_MAX = 3;
/// An album's row is never taller: two phone screenshots stay a glance.
const ROW_TALL = 420;
export const PICTURE_MIN = 80;
/// How far past the text a picture alone may go, and what it leaves free at
/// the page's edges.
const WIDER = 1.5;
const PAGE_EDGE = 16;

/// The widest a picture alone may be: half as wide again as the text, while
/// the page has the room.
export const widestPicture = (column: number, page: number) =>
  Math.max(column, Math.min(column * WIDER, page - PAGE_EDGE * 2));

/// How many pictures each row takes: as even as they go, the fuller first.
export function albumRows(count: number): number[] {
  const rows = Math.ceil(count / ROW_MAX);
  return Array.from(
    { length: rows },
    (_, row) => Math.floor(count / rows) + (row < count % rows ? 1 : 0),
  );
}

/// The boxes of pictures that stand together, by their proportions (width over
/// height). Each row takes the whole `room`, so the next one starts a line.
/// One alone may be wider than the room, up to `most`: then the room before
/// and after it is negative, and it stands out on both sides.
export function pictureBoxes(
  aspects: number[],
  room: number,
  wanted = room,
  most = room,
): PictureBox[] {
  if (aspects.length === 1) {
    const width = Math.min(Math.max(wanted, PICTURE_MIN), most);
    const side = (room - width) / 2;
    const height = width / aspects[0]!;
    return [{ width, height, before: side, after: side }];
  }
  const boxes: PictureBox[] = [];
  for (const count of albumRows(aspects.length)) {
    const row = aspects.slice(boxes.length, boxes.length + count);
    const gaps = ALBUM_GAP * (count - 1);
    const sum = row.reduce((all, one) => all + one, 0);
    const height = Math.min((room - gaps) / sum, ROW_TALL);
    const side = (room - gaps - height * sum) / 2;
    row.forEach((aspect, at) =>
      boxes.push({
        width: height * aspect,
        height,
        before: at ? 0 : side,
        after: at === count - 1 ? side : ALBUM_GAP,
      }),
    );
  }
  return boxes;
}
