import { expect, test } from "nsh/test";
import { pictureSources, pictureUri } from "./notes";

/// The paste of a picture never reached the screen in a headless run, so what
/// the note does with the bytes is checked on its own: the paste handler is
/// the same function, and a screen test that asserted a picture "shows" would
/// be asserting the renderer, not the app.

const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

test("a pasted picture becomes a data URI of its own bytes", () => {
  expect(pictureUri({ name: "shot.png", mime: "image/png", data: bytes })).toBe(
    "data:image/png;base64,iVBORw==",
  );
  // A file the platform gave no type keeps its bytes: a picture is the default.
  expect(pictureUri({ name: "shot", mime: "", data: bytes })).toBe(
    "data:image/png;base64,iVBORw==",
  );
  expect(
    pictureUri({ name: "shot.jpg", mime: "image/jpeg", data: bytes }),
  ).toBe("data:image/jpeg;base64,iVBORw==");
});

test("a picture over the note's limit is left out, not truncated", () => {
  const huge = new Uint8Array(4 * 1024 * 1024 + 1);
  expect(pictureUri({ name: "huge.png", mime: "image/png", data: huge })).toBe(
    null,
  );
});

test("a paste takes its pictures and skips the rest", () => {
  expect(
    pictureSources({
      files: [
        { name: "shot.png", mime: "image/png", data: bytes },
        { name: "notes.pdf", mime: "application/pdf", data: bytes },
      ],
      too_large: [],
      uris: ["file:///tmp/picture.webp", "file:///tmp/report.pdf"],
    } as never),
  ).toEqual(["data:image/png;base64,iVBORw==", "file:///tmp/picture.webp"]);
});

test("a paste with nothing to show inserts nothing", () => {
  expect(
    pictureSources({ files: [], too_large: [], uris: [] } as never),
  ).toEqual([]);
});
