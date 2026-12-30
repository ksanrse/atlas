/// A `data:` picture pasted as HTML or Markdown, or left in an old note, would
/// carry its bytes into every sync of the note. It goes into a file on the way
/// to the Engine, whatever put it in the note. The editor is not touched: the
/// caret and the undo history stay, and an undo cannot bring the bytes back
/// into the stored note.

import { createHash } from "crypto";
import { MAX_PICTURE, retryPictures, storePicture } from "./note-picture-files";
import { isPicture } from "./note-picture-store";

type Node = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
};
type Refusal = "old-engine" | "too-large" | "failed";

const EMBEDDED = /^data:(image\/[\w.+-]+)((?:;[^;,]*)*),/i;
const WHY: Record<Refusal, string> = {
  "old-engine": "Обновите Mundus: эта версия не умеет хранить картинки.",
  "too-large": "Картинка больше 64 МБ и осталась внутри заметки.",
  failed:
    "Картинка осталась внутри заметки: сохранить её файлом не удалось. Проверьте, что Mundus запущен.",
};

// All three go by a digest: a `data:` URI can weigh tens of megabytes.
const digest = (uri: string) => createHash("sha256").update(uri).digest("hex");
/// The addresses of the pictures already stored: the editor still writes them
/// as `data:`, and every save puts the address back.
const addresses = new Map<string, string>();
/// What no new try would change for now. A failure of any other kind is not
/// here: the next save tries again.
const refused = new Map<string, "old-engine" | "too-large">();
const told = new Set<string>();

const embedded = (node: Node) =>
  isPicture(node) && EMBEDDED.test(String(node.attrs?.src));

function collect(node: Node, found: Set<string>) {
  if (embedded(node)) found.add(String(node.attrs!.src));
  node.content?.forEach((child) => collect(child, found));
  return found;
}

/// `keys` has the digest of every embedded picture of the document.
function addressed(node: Node, keys: Map<string, string>): Node {
  const src =
    embedded(node) && addresses.get(keys.get(String(node.attrs!.src))!);
  if (src) return { ...node, attrs: { ...node.attrs, src } };
  return node.content
    ? { ...node, content: node.content.map((one) => addressed(one, keys)) }
    : node;
}

async function store(uri: string, key: string): Promise<Refusal | null> {
  const [head, mime, flags] = EMBEDDED.exec(uri)!;
  const body = uri.slice(head.length);
  let bytes: Uint8Array;
  try {
    bytes = /;base64$/i.test(flags!)
      ? Buffer.from(body, "base64")
      : Buffer.from(decodeURIComponent(body), "utf8");
  } catch {
    return "failed";
  }
  if (!bytes.length) return "failed";
  if (bytes.length > MAX_PICTURE) return "too-large";
  const name = `picture.${mime!.split("/")[1]!.split("+")[0]}`;
  const kept = await storePicture(name, mime!.toLowerCase(), bytes);
  if ("error" in kept) return kept.error;
  addresses.set(key, kept.src);
  return null;
}

/// Hands `send` the document with its embedded pictures as addresses: at once
/// when there is nothing to store first. A picture that could not be stored
/// stays as it is, and the words are sent all the same.
export function sendAddressed(
  doc: unknown,
  send: (doc: unknown) => void,
  say: (trouble: string) => void,
) {
  const found = [...collect(doc as Node, new Set())];
  if (!found.length) return send(doc);
  const keys = new Map(found.map((uri) => [uri, digest(uri)]));
  const fresh = [...keys].filter(
    ([, key]) => !addresses.has(key) && !refused.has(key),
  );
  const finish = () => send(addressed(doc as Node, keys));
  if (!fresh.length) return finish();
  void (async () => {
    for (const [uri, key] of fresh) {
      const why = await store(uri, key);
      if (!why) continue;
      if (why !== "failed") refused.set(key, why);
      if (!told.has(key)) say(WHY[why]);
      told.add(key);
    }
  })()
    .catch((error) => {
      console.log("[atlas-notes] a picture stayed in the note:", error);
    })
    .then(finish);
}

/// The Engine answers again, and may have been updated meanwhile: an old one is
/// asked once more, and the pictures shown without their bytes are read again.
export function retryNotePictures() {
  for (const [key, why] of refused)
    if (why === "old-engine") refused.delete(key);
  retryPictures();
}
