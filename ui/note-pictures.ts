import { readFile } from "fs/promises";
import { insertContentAt, setNodeSelection, setTextSelection } from "nsh/base";
import type { RichEditorPastedFiles, RichEditorSession } from "nsh/base";
import { fileURLToPath } from "url";
import { MAX_PICTURE, storePicture } from "./note-picture-files";
import { isPicture } from "./note-picture-store";

/// What a copied file is, by its name: a `file:` URL brings no type.
const PICTURE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
  avif: "image/avif",
};

const typeOf = (uri: string) =>
  PICTURE_TYPES[uri.split(".").pop()?.toLowerCase() ?? ""];

const TOO_LARGE = "Картинка больше 64 МБ и не вставлена.";
const REFUSED = {
  "too-large": TOO_LARGE,
  "old-engine": "Обновите Mundus: эта версия не умеет хранить картинки.",
  failed:
    "Не удалось сохранить картинку. Проверьте, что Mundus запущен, и вставьте ещё раз.",
};
const MOVED =
  "Картинка не вставлена: пока она сохранялась, заметку закрыли. Вставьте ещё раз.";

type Picture = { name: string; mime: string; data: Uint8Array };

/// The pictures a paste brings, in the order they go in. Files that are not
/// pictures are left alone. A copied file is read here and now: the app may
/// read it because the person pasted it, but not when the note opens again.
export async function pastedPictures(pasted: RichEditorPastedFiles) {
  const pictures: Picture[] = [];
  let trouble: string | null = null;
  if (pasted.tooLarge?.length) trouble = TOO_LARGE;
  const take = (name: string, mime: string, data: Uint8Array) => {
    if (data.byteLength > MAX_PICTURE) trouble = TOO_LARGE;
    else pictures.push({ name, mime, data });
  };
  for (const file of pasted.files)
    if (file.mime.startsWith("image/")) take(file.name, file.mime, file.data);
  for (const uri of pasted.uris) {
    const mime = typeOf(uri);
    if (!mime) continue;
    try {
      const path = fileURLToPath(uri);
      take(path.split(/[\\/]/).pop()!, mime, await readFile(path));
    } catch (error) {
      console.log("[atlas-notes] pasted picture was not read:", error);
      trouble = "Не удалось прочитать файл картинки.";
    }
  }
  return { pictures, trouble };
}

type Place = { parent: string; start: number; end: number };

const placeOf = (session: RichEditorSession, pos: number) =>
  session.resolve(pos) as Place;

/// Whether nothing but pictures stands between these two places.
function onlyPictures(session: RichEditorSession, { start, end }: Place) {
  if (start >= end) return false;
  for (let at = start; at < end; at += 1)
    if (!isPicture(session.nodeAt(at))) return false;
  return true;
}

/// Puts pictures on a line of their own by the caret, with an empty line under
/// them for what is written next. Pasted right under other pictures, or with
/// one of them selected, they join that album.
export function insertPictures(session: RichEditorSession, sources: string[]) {
  const pictures = sources.map((src) => ({ type: "image", attrs: { src } }));
  const { type, anchor, head } = session.selection as {
    type?: string;
    anchor?: number;
    head?: number;
  };
  const at = head ?? anchor ?? 0;
  const here = placeOf(session, at);
  const line = { type: "paragraph", content: pictures };
  const put = (where: number | { from: number; to: number }, what: unknown) =>
    session.run(
      insertContentAt(where as never, what as never, {
        updateSelection: false,
      }),
    );
  const caretAt = (pos: number) => session.run(setTextSelection(pos));

  if (type === "node" && onlyPictures(session, here)) {
    put(here.end, pictures);
    return;
  }
  const empty = here.parent === "paragraph" && here.start === here.end;
  if (!empty) {
    // `end + 1` is past the line the caret is in.
    put(here.end + 1, [line, { type: "paragraph" }]);
    caretAt(here.end + 1 + pictures.length + 3);
    return;
  }
  const above = here.start - 2;
  if (above > 0) {
    const album = placeOf(session, above);
    if (album.end === above && onlyPictures(session, album)) {
      put(album.end, pictures);
      caretAt(here.start + pictures.length);
      return;
    }
  }
  put(here.start - 1, line);
  caretAt(here.start + pictures.length + 2);
}

async function paste(
  pasted: RichEditorPastedFiles,
  target: () => RichEditorSession | null,
  say: (trouble: string) => void,
) {
  const read = await pastedPictures(pasted);
  let trouble = read.trouble;
  const sources: string[] = [];
  for (const { name, mime, data } of read.pictures) {
    const kept = await storePicture(name, mime, data);
    if ("src" in kept) sources.push(kept.src);
    else trouble = REFUSED[kept.error];
  }
  if (sources.length) {
    const session = target();
    if (session) insertPictures(session, sources);
    else trouble = MOVED;
  }
  if (trouble) say(trouble);
}

/// Pastes go in one after another, so a large picture is not overtaken.
let last = Promise.resolve();

/// Stores the pasted pictures and puts their addresses into the note, saying so
/// when one could not go in. `target` names the editor once they are stored:
/// `null` when the page they were pasted into is gone.
export function pastePictures(
  pasted: RichEditorPastedFiles,
  target: () => RichEditorSession | null,
  say: (trouble: string) => void,
) {
  last = last
    .then(() => paste(pasted, target, say))
    .catch((error) => {
      console.log("[atlas-notes] pictures were not pasted:", error);
      say(REFUSED.failed);
    });
  return last;
}

/// The picture that was selected last, for the arrows to go on from.
const chosen = new WeakMap<RichEditorSession, number>();

type Selected = { kind: string; from: number; to: number };

/// A caret beside a picture is a bar as tall as the picture, and what is typed
/// there lands on the picture's line. The picture is selected instead, and an
/// arrow goes on to the next one or out of the line.
export function keepOffPictures(session: RichEditorSession, now: Selected) {
  const { from: at } = now;
  const was = chosen.get(session);
  chosen.delete(session);
  if (now.kind === "node") {
    chosen.set(session, at);
    return;
  }
  if (now.kind !== "text" || at !== now.to) return;
  // An event can arrive after the document has moved on, as when a typed address
  // shrinks into its card, and its position may then be past the end.
  const current = session.selection as { anchor?: number; head?: number };
  if (current.anchor !== at || current.head !== at) return;
  const line = placeOf(session, at);
  if (!onlyPictures(session, line)) return;
  const pick = (pos: number) => session.run(setNodeSelection(pos));
  if (was === at - 1 && at === line.end)
    session.run(setTextSelection(line.end + 2));
  else if (was === at && at > line.start) pick(at - 1);
  else if (was === at && line.start > 1)
    session.run(setTextSelection(line.start - 2));
  else pick(at < line.end ? at : at - 1);
}
