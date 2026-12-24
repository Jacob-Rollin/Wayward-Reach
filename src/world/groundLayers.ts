// Shared ground layer heights. Keep these separated so flat overlays never
// share a depth plane with the terrain or with each other.
export const GROUND_Y = 0.0;
export const WATER_Y = 0.03;
/** Stone plaza disc sits above the dirt road strips (y = 0.04) for a clean outer edge. */
export const PLAZA_Y = 0.05;
export const ROAD_SHOULDER_Y = 0.033;
export const ROAD_Y = 0.04;
export const FLOOR_Y = 0.09;
/** Wooden bridge and fishing-dock deck tops. */
export const BRIDGE_Y = 0.14;
export const DOCK_Y = 0.14;
/** Blob decals sit just above every ground overlay so they never z-fight. */
export const CONTACT_SHADOW_Y = 0.1;

/** Standard polygon offset for flat ground overlays. */
export const GROUND_OVERLAY_OFFSET = {
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
} as const;
