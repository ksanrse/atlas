import { Canvas, Path2D, View } from "nsh";
import type { CanvasRenderingContext2D, CanvasSize } from "nsh";
import type { ThemeColors } from "./themes";
import { colorAlpha } from "./chrome";
import {
  BODY_SILHOUETTES,
  MUSCLE_REGIONS,
} from "./body-map-data";

/// The full source canvas: front view occupies x 0-627, rear x 627-1254.
/// Each shape keeps its source transform, which places it in its own half,
/// so both views render in one pass with no manual offsetting.
const VIEWBOX_W = 1254;
const VIEWBOX_H = 1254;

/// Parse an SVG transform string like "translate(649 43) scale(0.333)"
/// and apply it to the canvas context.
function applyTransform(cx: CanvasRenderingContext2D, transform: string) {
  if (!transform) return;
  // Match transform functions: name(args)
  const re = /(\w+)\(([^)]*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(transform)) !== null) {
    const name = match[1];
    const args = match[2]
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    switch (name) {
      case "translate":
        cx.translate(args[0] ?? 0, args[1] ?? 0);
        break;
      case "scale":
        cx.scale(args[0] ?? 1, args[1] ?? args[0] ?? 1);
        break;
      case "rotate":
        cx.rotate(((args[0] ?? 0) * Math.PI) / 180);
        break;
      case "matrix":
        if (args.length >= 6) {
          cx.transform(args[0], args[1], args[2], args[3], args[4], args[5]);
        }
        break;
    }
  }
}

/// A body map: canvas-drawn human body, front and rear views side by side,
/// from the Open-Muscle-Map project (MIT licensed), with muscle groups
/// shaded by training volume. The more volume a group has, the more
/// saturated its regions. Groups visible in only one view (Грудь has no
/// rear shapes) simply light up on the side that shows them.
export function BodyMap(props: {
  /// Volume per muscle group, from `muscleGroupVolumes`.
  groups: { group: string; volume: number }[];
  colors: ThemeColors;
  width?: number;
}) {
  const width = props.width ?? 200;
  // Aspect ratio from the viewBox: 1254:1254 = 1:1 (two bodies side by side)
  const height = (width * VIEWBOX_H) / VIEWBOX_W;
  const maxVolume = props.groups.reduce((m, g) => Math.max(m, g.volume), 0);

  const volumeByGroup = new Map(props.groups.map((g) => [g.group, g.volume]));

  const fillFor = (group: string): string => {
    const volume = volumeByGroup.get(group) ?? 0;
    if (maxVolume <= 0 || volume <= 0) {
      return colorAlpha(props.colors.muted, 0.10);
    }
    const share = volume / maxVolume;
    const alpha = 0.2 + share * 0.7;
    return colorAlpha(props.colors.accent, alpha);
  };

  const silhouetteFill = colorAlpha(props.colors.muted, 0.06);
  const silhouetteStroke = colorAlpha(props.colors.muted, 0.25);
  const regionStroke = colorAlpha(props.colors.background, 0.4);

  // Pre-parse all path data once. Each silhouette keeps its own transform.
  const silhouetteShapes = BODY_SILHOUETTES.map((s) => ({
    transform: s.transform,
    paths: s.paths.map((p) => ({
      d: p.d,
      transform: p.transform,
      path: new Path2D(p.d),
    })),
  }));
  const regionPaths = Object.entries(MUSCLE_REGIONS).map(([group, shapes]) => ({
    group,
    shapes: shapes.map((s) => ({
      transform: s.transform,
      paths: s.paths.map((p) => ({
        d: p.d,
        transform: p.transform,
        path: new Path2D(p.d),
      })),
    })),
  }));

  const draw = (cx: CanvasRenderingContext2D, size: CanvasSize) => {
    // Scale the full 1254-wide canvas (both views) to the canvas size.
    const scale = size.width / VIEWBOX_W;
    cx.save();
    cx.scale(scale, scale);

    // Body silhouettes, front and rear.
    for (const shape of silhouetteShapes) {
      cx.save();
      applyTransform(cx, shape.transform);
      cx.fillStyle = silhouetteFill;
      cx.strokeStyle = silhouetteStroke;
      cx.lineWidth = 2;
      for (const p of shape.paths) {
        cx.save();
        applyTransform(cx, p.transform);
        cx.fill(p.path);
        cx.stroke(p.path);
        cx.restore();
      }
      cx.restore();
    }

    // Muscle regions, shaded by volume.
    for (const region of regionPaths) {
      const fill = fillFor(region.group);
      for (const shape of region.shapes) {
        cx.save();
        applyTransform(cx, shape.transform);
        cx.fillStyle = fill;
        cx.strokeStyle = regionStroke;
        cx.lineWidth = 1;
        for (const p of shape.paths) {
          cx.save();
          applyTransform(cx, p.transform);
          cx.fill(p.path);
          cx.stroke(p.path);
          cx.restore();
        }
        cx.restore();
      }
    }

    cx.restore();
  };

  return (
    <View style={{ width, height, alignItems: "center" }}>
      <Canvas draw={draw} style={{ width, height }} />
    </View>
  );
}
