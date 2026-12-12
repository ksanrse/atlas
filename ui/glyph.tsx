import { Image } from "nsh";
import { glyphs } from "./icons";
import type { GlyphName } from "./icons";

/// An icon from the app's Kubai icons set, tinted to the caller's color. Every
/// screen draws its icons through this one.
export function Glyph(props: {
  name: GlyphName;
  color: string;
  size?: number;
}) {
  return (
    <Image
      src={glyphs[props.name]}
      style={{
        width: props.size ?? 16,
        height: props.size ?? 16,
        tintColor: props.color,
      }}
    />
  );
}
