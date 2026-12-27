// Generated from Open-Muscle-Map (MIT licensed)
// https://github.com/PerspicaciousGuy/Open-Muscle-Map
// Male front and rear views on one canvas, viewBox "0 0 1254 1254":
// front occupies x 0-627, rear x 627-1254. Geometry lives in body-map-data.json.
import data from "./body-map-data.json";

export type BodyPath = { d: string; transform: string };
export type BodyShape = { transform: string; paths: BodyPath[] };

/// Body silhouettes: front view first, then rear.
export const BODY_SILHOUETTES: BodyShape[] = data.silhouettes;

/// Muscle group overlays keyed by Russian muscle group name.
export const MUSCLE_REGIONS: Record<string, BodyShape[]> = data.muscles;
