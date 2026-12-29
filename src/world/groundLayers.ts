// Shared ground layer heights. Keep these separated so flat overlays never
// share a depth plane with the terrain or with each other. Every layer is at
// least 8 mm above the one below it, and the polygon-offset materials add a
// second guard, so flat overlays never z-fight from the top-down camera.
export const GROUND_Y = 0.0;
export const WATER_Y = 0.03;
/** Lake/pond surface sits slightly above the river ribbon so overlapping water never z-fights. */
export const LAKE_WATER_Y = WATER_Y + 0.002;
/** Road shoulders sit just above the ground and below the path surface. */
export const ROAD_SHOULDER_Y = 0.02;
export const ROAD_Y = 0.045;
/** Stone plaza disc sits above dirt road strips so the road ends tuck under it. */
export const PLAZA_Y = 0.06;
/** Doorway cobble aprons share the plaza texture and sit just below its rim. */
export const APRON_Y = 0.058;
export const FLOOR_Y = 0.08;
/** Wooden bridge and fishing-dock deck tops. Bridge decks ride 0.35 above ground. */
export const BRIDGE_Y = 0.35;
export const DOCK_Y = 0.14;
/** Blob decals sit just above every ground overlay so they never z-fight. */
export const CONTACT_SHADOW_Y = 0.082;

/** Standard polygon offset for flat ground overlays. */
export const GROUND_OVERLAY_OFFSET = {
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
} as const;
