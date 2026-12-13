// Screens gate: a style the nsh protocol rejects is dropped in silence.
//
// `nsh-js` warns once per rejected style and then forgets it (`unsupported style
// property`, `invalid value for style`). The screen keeps drawing, so the only
// trace is one WARN line in the user's log — which is how ATL-36 arrived: the
// journal's voice timer asked for `fontVariantNumeric`, a property that does not
// exist, and the card grid asked to transition `width`, a property no host can
// animate. Both looked implemented and did nothing.
//
// The keys and values below are the ones screens actually got wrong, checked
// against nsh-base 0.9.0 (the version `Cargo.toml` pins): `StylePatch::set` looks
// style keys up in `nsh_core::style::StyleKey`, and `transitionProperty` parses
// through `transition_properties` in the same crate. Keeping the map here is
// deliberate: the gate must fail on the tree before the runtime does.
//
// A script, not a Rust binary, for the same reason as check-source-size.mjs: it
// reads files, so it must not compile the dependency graph first.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");

/// Screens live here; the bundle is generated output and the check runs on sources.
const UI_DIR = join(root, "ui");
const SOURCE_EXTENSIONS = [".ts", ".tsx"];

/// Properties that are not style keys at all. `fontVariant` is the real one: it
/// takes CSS's number and letter forms (`"tabular-nums"`).
const RENAMED = new Map([["fontVariantNumeric", "fontVariant"]]);

/// The names `transitionProperty` accepts, from `transition_properties` in
/// nsh-core's `style.rs`. A name outside this list fails the whole value, so a
/// single unknown name silences every other property in the same list.
const TRANSITION_NAMES = new Set([
  "all",
  "none",
  "color",
  "colors",
  "background-color",
  "backgroundColor",
  "border-color",
  "borderColor",
  "outline-color",
  "text-decoration-color",
  "fill",
  "stroke",
  "--tw-gradient-from",
  "--tw-gradient-via",
  "--tw-gradient-to",
  "opacity",
  "transform",
  "translate",
  "scale",
  "rotate",
  "box-shadow",
  "boxShadow",
  "shadow",
  "border-radius",
  "borderRadius",
  "border-width",
  "borderWidth",
  "filter",
  "clip-path",
  "clipPath",
  "mask-image",
  "maskImage",
  "-webkit-mask-image",
  "mask",
  // Accepted and animated by nobody: naming them is still correct, and the host
  // applies the change at once instead of warning.
  "backdrop-filter",
  "display",
  "visibility",
  "content-visibility",
  "overlay",
  "pointer-events",
]);

const files = readdirSync(UI_DIR)
  .filter((name) =>
    SOURCE_EXTENSIONS.some((extension) => name.endsWith(extension)),
  )
  .sort()
  .map((name) => join(UI_DIR, name));

const violations = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  const label = relative(root, file).split(sep).join("/");
  const lines = text.split("\n");

  for (const [index, line] of lines.entries()) {
    const where = `${label}:${index + 1}`;
    for (const [wrong, right] of RENAMED) {
      if (new RegExp(`\\b${wrong}\\s*:`).test(line))
        violations.push(
          `${where}: \`${wrong}\` is not a style key; use \`${right}\``,
        );
    }
    const transition = line.match(
      /\btransitionProperty\s*:\s*(["'])([^"']*)\1/,
    );
    if (!transition) continue;
    const names = transition[2]
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    const unknown = names.filter((name) => !TRANSITION_NAMES.has(name));
    if (unknown.length > 0)
      violations.push(
        `${where}: transitionProperty does not accept ${unknown
          .map((name) => `\`${name}\``)
          .join(", ")}; the whole value is dropped`,
      );
  }
}

if (violations.length > 0) {
  console.error(`nsh style check failed (${violations.length} style(s))`);
  for (const violation of violations) console.error(violation);
  console.error(
    "A rejected style is dropped without a visible error: fix the style, not the warning.",
  );
  process.exit(1);
}

console.log(`nsh style check passed (${files.length} screens)`);
