import { Canvas, Path2D, View } from "nsh";
import type { CanvasRenderingContext2D, CanvasSize } from "nsh";
import type { ThemeColors } from "./themes";
import { colorAlpha } from "./chrome";

/// A muscle group region on the body map. Each region is an SVG path
/// drawn on a 200×400 viewBox, back view.
type BodyRegion = {
  /// The muscle group name as `muscleGroupForExercise` returns it.
  group: string;
  /// SVG path data for this region.
  path: string;
};

/// Back view of a human body, 200×400 viewBox. Regions are simplified
/// silhouettes — enough to read as a body, not an anatomy chart.
const REGIONS: BodyRegion[] = [
  // Трапеции — upper back, between the shoulders
  {
    group: "Спина",
    path: "M75,55 L85,45 L100,42 L115,45 L125,55 L120,75 L100,80 L80,75 Z",
  },
  // Широчайшие — mid back, left wing
  {
    group: "Спина",
    path: "M55,80 L75,75 L80,95 L75,130 L55,140 L45,120 Z",
  },
  // Широчайшие — mid back, right wing
  {
    group: "Спина",
    path: "M145,80 L125,75 L120,95 L125,130 L145,140 L155,120 Z",
  },
  // Нижняя часть спины
  {
    group: "Спина",
    path: "M75,135 L100,130 L125,135 L120,165 L100,170 L80,165 Z",
  },
  // Задние дельты — left
  {
    group: "Плечи",
    path: "M45,55 L55,45 L65,50 L60,70 L48,72 Z",
  },
  // Задние дельты — right
  {
    group: "Плечи",
    path: "M155,55 L145,45 L135,50 L140,70 L152,72 Z",
  },
  // Трицепс — left upper arm
  {
    group: "Руки",
    path: "M38,75 L48,72 L45,110 L35,115 Z",
  },
  // Трицепс — right upper arm
  {
    group: "Руки",
    path: "M162,75 L152,72 L155,110 L165,115 Z",
  },
  // Предплечье — left
  {
    group: "Руки",
    path: "M35,118 L45,113 L42,155 L32,160 Z",
  },
  // Предплечье — right
  {
    group: "Руки",
    path: "M165,118 L155,113 L158,155 L168,160 Z",
  },
  // Ягодица — left
  {
    group: "Ноги",
    path: "M70,175 L100,170 L100,200 L75,205 L65,195 Z",
  },
  // Ягодица — right
  {
    group: "Ноги",
    path: "M130,175 L100,170 L100,200 L125,205 L135,195 Z",
  },
  // Бицепс бедра — left hamstring
  {
    group: "Ноги",
    path: "M68,210 L95,205 L92,280 L65,285 Z",
  },
  // Бицепс бедра — right hamstring
  {
    group: "Ноги",
    path: "M132,210 L105,205 L108,280 L135,285 Z",
  },
  // Икра — left calf
  {
    group: "Ноги",
    path: "M65,290 L92,285 L88,350 L62,355 Z",
  },
  // Икра — right calf
  {
    group: "Ноги",
    path: "M135,290 L108,285 L112,350 L138,355 Z",
  },
];

/// The body outline — a simple silhouette behind the muscle regions.
const BODY_OUTLINE =
  "M100,30 C85,30 78,38 75,50 L65,48 C55,48 48,55 45,65 L38,75 L32,118 L35,160 L42,158 L45,115 L48,72 L55,80 L55,140 L65,195 L65,285 L62,355 L75,395 L95,395 L92,355 L95,285 L100,205 L105,285 L108,355 L105,395 L125,395 L138,355 L135,285 L135,195 L145,140 L145,80 L152,72 L155,115 L158,158 L165,160 L168,118 L162,75 L155,65 C152,55 145,48 135,48 L125,50 C122,38 115,30 100,30 Z";

/// A body map: a canvas-drawn silhouette of a human back with muscle
/// groups shaded by training volume. The more volume a group has, the
/// more saturated its region. Drawn with Path2D from SVG path data.
export function BodyMap(props: {
  /// Volume per muscle group, from `muscleGroupVolumes`.
  groups: { group: string; volume: number }[];
  colors: ThemeColors;
  width?: number;
}) {
  const width = props.width ?? 200;
  const height = width * 2;
  const maxVolume = props.groups.reduce((m, g) => Math.max(m, g.volume), 0);

  const volumeByGroup = new Map(
    props.groups.map((g) => [g.group, g.volume]),
  );

  /// Color for a region: the accent at an alpha proportional to the
  /// group's share of the max volume. Untrained groups stay faint.
  const fillFor = (group: string): string => {
    const volume = volumeByGroup.get(group) ?? 0;
    if (maxVolume <= 0 || volume <= 0) {
      return colorAlpha(props.colors.muted, 0.12);
    }
    const share = volume / maxVolume;
    const alpha = 0.25 + share * 0.65;
    return colorAlpha(props.colors.accent, alpha);
  };

  const outlineFill = colorAlpha(props.colors.muted, 0.08);
  const outlineStroke = colorAlpha(props.colors.muted, 0.3);
  const regionStroke = colorAlpha(props.colors.background, 0.5);

  // Pre-parse path data once.
  const outlinePath = new Path2D(BODY_OUTLINE);
  const regionPaths = REGIONS.map((r) => ({
    group: r.group,
    path: new Path2D(r.path),
  }));

  const draw = (cx: CanvasRenderingContext2D, size: CanvasSize) => {
    const scale = size.width / 200;
    cx.save();
    cx.scale(scale, scale);

    // Body silhouette.
    cx.fillStyle = outlineFill;
    cx.fill(outlinePath);
    cx.strokeStyle = outlineStroke;
    cx.lineWidth = 1;
    cx.stroke(outlinePath);

    // Muscle regions, shaded by volume.
    cx.lineWidth = 0.5;
    cx.strokeStyle = regionStroke;
    for (const region of regionPaths) {
      cx.fillStyle = fillFor(region.group);
      cx.fill(region.path);
      cx.stroke(region.path);
    }

    cx.restore();
  };

  return (
    <View style={{ width, height, alignItems: "center" }}>
      <Canvas
        draw={draw}
        style={{ width, height }}
      />
    </View>
  );
}
