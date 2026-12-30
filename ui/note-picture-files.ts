/// The files behind the pictures of notes. A note holds an address,
/// `mundus://image/<sha256>`; the bytes are written and read by the host.

import { signal, untracked } from "nsh";

const ADDRESS = "mundus://image/";
/// The largest picture the Engine takes.
export const MAX_PICTURE = 64 * 1024 * 1024;
/// How many characters of `data:` URIs are kept for pictures nobody shows.
/// Those on the page are held whatever they weigh.
export const PICTURES_KEPT = 64 * 1024 * 1024;

type Commands = {
  store(request: number, name: string, mime: string, data: string): void;
  read(sha256: string): void;
};

export type PictureStored = {
  request: number;
  sha256?: string;
  error?: "old-engine" | "too-large" | "failed";
};

/// No `data` is no file here; `failed` is that nobody could say.
export type PictureBytes = {
  sha256: string;
  data: string | null;
  failed?: boolean;
};

type Held = {
  data: ReturnType<typeof signal<string | null>>;
  failed: ReturnType<typeof signal<boolean>>;
  users: number;
  asked: boolean;
  /// The file was announced while it was being read: that read may be older.
  again: boolean;
};

let commands: Commands | null = null;
export function bindPictureFiles(next: Commands) {
  commands = next;
}

/// The oldest used comes first.
const held = new Map<string, Held>();
const waiting = new Map<number, (answer: PictureStored) => void>();
let requests = 0;

function entry(sha256: string): Held {
  const found = held.get(sha256) ?? {
    data: signal<string | null>(null),
    failed: signal(false),
    users: 0,
    asked: false,
    again: false,
  };
  held.delete(sha256);
  held.set(sha256, found);
  return found;
}

/// `news` says the answer may have changed, so a read on its way is not enough.
function ask(sha256: string, one: Held, news = false) {
  if (untracked(one.data) !== null || !commands) return;
  if (one.asked) {
    one.again ||= news;
    return;
  }
  one.asked = true;
  commands.read(sha256);
}

function trim() {
  let size = 0;
  for (const one of held.values()) size += untracked(one.data)?.length ?? 0;
  for (const [sha256, one] of held) {
    if (one.users || one.asked) continue;
    const length = untracked(one.data)?.length ?? 0;
    if (length && size <= PICTURES_KEPT) continue;
    held.delete(sha256);
    size -= length;
  }
}

/// What an `<Image>` takes for this address of a note, while it is shown:
/// `null` until the file is here. Any other address is shown as it is.
export function holdPicture(src: string) {
  if (!src.startsWith(ADDRESS))
    return { data: () => src || null, failed: () => false, release() {} };
  const sha256 = src.slice(ADDRESS.length);
  const one = entry(sha256);
  one.users += 1;
  ask(sha256, one);
  return {
    data: () => one.data(),
    failed: () => one.failed(),
    release() {
      one.users -= 1;
      trim();
    },
  };
}

export function pictureRead({ sha256, data, failed }: PictureBytes) {
  const one = held.get(sha256);
  if (!one) return;
  one.asked = false;
  one.data.set(data);
  one.failed.set(!!failed);
  const again = one.again;
  one.again = false;
  if (again) ask(sha256, one);
  trim();
}

/// A file the Engine did not have is here now: what the Engine's event about
/// it is to call.
export function pictureArrived(sha256: string) {
  const one = held.get(sha256);
  if (one) ask(sha256, one, true);
}

/// The Engine answers again: every picture on the page without its bytes is
/// asked for once more, which also makes up for a missed announcement.
export function retryPictures() {
  for (const [sha256, one] of held) if (one.users) ask(sha256, one, true);
}

/// Writes the file and answers the address the note is to hold.
export function storePicture(
  name: string,
  mime: string,
  bytes: Uint8Array,
): Promise<{ src: string } | { error: NonNullable<PictureStored["error"]> }> {
  if (!commands) return Promise.resolve({ error: "failed" });
  const data = Buffer.from(bytes).toString("base64");
  const request = ++requests;
  return new Promise((done) => {
    waiting.set(request, ({ sha256, error }) => {
      if (!sha256) return done({ error: error ?? "failed" });
      // The page has no need to read back what it has just sent.
      entry(sha256).data.set(`data:${mime};base64,${data}`);
      done({ src: ADDRESS + sha256 });
      // Once the page has had its turn to take hold of it.
      setTimeout(trim, 0);
    });
    commands!.store(request, name, mime, data);
  });
}

export function pictureStored(answer: PictureStored) {
  waiting.get(answer.request)?.(answer);
  waiting.delete(answer.request);
}
