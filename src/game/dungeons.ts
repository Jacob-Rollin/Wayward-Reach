import type { BossId } from './progression';

/**
 * The four instanced underground dungeons from the World & Dungeon Atlas.
 * Every dungeon lives in its own far-away slice of the scene (x >= 2000) so the
 * overworld chunks can stay hidden while the player is underground.
 *
 * Coordinates: local x = worldX - def.originX, local z = worldZ (z is shared).
 * Every walkable spot inside a dungeon is the union of `def.shapes`.
 */
export type DungeonId =
  | 'dwarvenDeepMine'
  | 'shadowCrypt'
  | 'goblinWarrens'
  | 'dragonsCaldera'
  | 'robotBunker'
  | 'robotCoolant'
  | 'robotCoreVault';

export type DungeonEntranceStation =
  | 'enter_dwarven'
  | 'enter_shadow'
  | 'enter_goblin'
  | 'enter_caldera'
  | 'enter_robot_bunker'
  | 'enter_robot_coolant'
  | 'enter_robot_core_vault';
export type DungeonExitStation =
  | 'exit_dwarven'
  | 'exit_shadow'
  | 'exit_goblin'
  | 'exit_caldera'
  | 'exit_robot_bunker'
  | 'exit_robot_coolant'
  | 'exit_robot_core_vault';

export type DungeonWorld = 'overworld' | 'robot';
export type DungeonRunMode = 'normal' | 'heroic';

/** Walkable floor shape in dungeon-local coordinates (x relative to originX, z absolute). */
export type DungeonShape =
  | { kind: 'rect'; x: number; z: number; halfW: number; halfD: number }
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'capsule'; x1: number; z1: number; x2: number; z2: number; r: number };

export type DungeonFeatureKind =
  | 'boss'
  | 'exit'
  | 'entry'
  | 'relic'
  | 'chest'
  | 'vein'
  | 'plasma_vein'
  | 'core_vein'
  | 'laser'
  | 'pillar'
  | 'torch'
  | 'lava'
  | 'bridge'
  | 'dais'
  | 'stair';

/** Map / decor marker in dungeon-local coordinates. */
export interface DungeonMapFeature {
  kind: DungeonFeatureKind;
  x: number;
  z: number;
  r?: number;
}

export interface DungeonDef {
  id: DungeonId;
  name: string;
  subtitle: string;
  /** Surface world that owns this dungeon entrance. */
  world?: DungeonWorld;
  /** World-space X offset of this dungeon. Overworld dungeons sit at x = 2000..2600; Iron Lattice dungeons sit at x = 6000..6400. */
  originX: number;
  entranceStation: DungeonEntranceStation;
  exitStation: DungeonExitStation;
  /** Overworld cave mouth or portal (station coordinates). */
  entrance: { x: number; z: number; yaw: number };
  /** Where the hero stands after using the exit ladder or portal. */
  returnPos: { x: number; z: number; yaw: number };
  /** Inside spawn point (world space). */
  entry: { x: number; z: number; yaw: number };
  /** Exit ladder/portal position inside the chamber (world space). */
  exit: { x: number; z: number };
  /** Boss whose chamber is inside this dungeon, if any. */
  bossId?: BossId;
  /** Bounding box covering every walkable shape, in world space. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Walkable floor: rooms + connecting corridors (local coordinates). */
  shapes: DungeonShape[];
  /** Landmarks drawn on the underground map and reused by the chamber builders. */
  mapFeatures: DungeonMapFeature[];
  /** Accent colour used by minimap labels and torches. */
  accent: number;
}

/** Axis-aligned world-space bounds around a shape list, padded for the walls. */
function boundsFor(originX: number, shapes: DungeonShape[], pad = 2.2): DungeonDef['bounds'] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const shape of shapes) {
    let x0: number;
    let x1: number;
    let z0: number;
    let z1: number;
    if (shape.kind === 'rect') {
      x0 = shape.x - shape.halfW;
      x1 = shape.x + shape.halfW;
      z0 = shape.z - shape.halfD;
      z1 = shape.z + shape.halfD;
    } else if (shape.kind === 'circle') {
      x0 = shape.x - shape.r;
      x1 = shape.x + shape.r;
      z0 = shape.z - shape.r;
      z1 = shape.z + shape.r;
    } else {
      x0 = Math.min(shape.x1, shape.x2) - shape.r;
      x1 = Math.max(shape.x1, shape.x2) + shape.r;
      z0 = Math.min(shape.z1, shape.z2) - shape.r;
      z1 = Math.max(shape.z1, shape.z2) + shape.r;
    }
    if (x0 < minX) minX = x0;
    if (x1 > maxX) maxX = x1;
    if (z0 < minZ) minZ = z0;
    if (z1 > maxZ) maxZ = z1;
  }
  return {
    minX: originX + minX - pad,
    maxX: originX + maxX + pad,
    minZ: minZ - pad,
    maxZ: maxZ + pad,
  };
}

// ---------------------------------------------------------------------------
// Shape helpers (shared by collision, map rendering and wall generation)
// ---------------------------------------------------------------------------

function pointInShape(shape: DungeonShape, lx: number, z: number, grow = 0): boolean {
  if (shape.kind === 'rect') {
    return Math.abs(lx - shape.x) <= shape.halfW + grow && Math.abs(z - shape.z) <= shape.halfD + grow;
  }
  if (shape.kind === 'circle') {
    const dx = lx - shape.x;
    const dz = z - shape.z;
    const rr = shape.r + grow;
    return dx * dx + dz * dz <= rr * rr;
  }
  const vx = shape.x2 - shape.x1;
  const vz = shape.z2 - shape.z1;
  const lenSq = vx * vx + vz * vz;
  let px = shape.x1;
  let pz = shape.z1;
  if (lenSq > 1e-8) {
    let t = ((lx - shape.x1) * vx + (z - shape.z1) * vz) / lenSq;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    px = shape.x1 + vx * t;
    pz = shape.z1 + vz * t;
  }
  const dx = lx - px;
  const dz = z - pz;
  const rr = shape.r + grow;
  return dx * dx + dz * dz <= rr * rr;
}

/** True when (worldX, worldZ) is on the walkable floor of `def`, shrunk by `margin`. */
export function dungeonWalkable(def: DungeonDef, worldX: number, worldZ: number, margin = 0.45): boolean {
  const lx = worldX - def.originX;
  const z = worldZ;
  for (const shape of def.shapes) {
    if (shape.kind === 'rect') {
      if (shape.halfW <= margin || shape.halfD <= margin) continue;
      if (Math.abs(lx - shape.x) <= shape.halfW - margin && Math.abs(z - shape.z) <= shape.halfD - margin) return true;
    } else if (shape.kind === 'circle') {
      if (shape.r <= margin) continue;
      const dx = lx - shape.x;
      const dz = z - shape.z;
      const rr = shape.r - margin;
      if (dx * dx + dz * dz <= rr * rr) return true;
    } else {
      if (shape.r <= margin) continue;
      const vx = shape.x2 - shape.x1;
      const vz = shape.z2 - shape.z1;
      const lenSq = vx * vx + vz * vz;
      const rr = shape.r - margin;
      const dx0 = lx - shape.x1;
      const dz0 = z - shape.z1;
      let t = lenSq > 1e-8 ? (dx0 * vx + dz0 * vz) / lenSq : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = dx0 - vx * t;
      const dz = dz0 - vz * t;
      if (dx * dx + dz * dz <= rr * rr) return true;
    }
  }
  return false;
}

/** True when (lx, z) lies inside any shape except `skipIndex`, grown by `grow`. */
export function shapeCoveredByOther(shapes: DungeonShape[], skipIndex: number, lx: number, z: number, grow = 0.35): boolean {
  for (let i = 0; i < shapes.length; i++) {
    if (i === skipIndex) continue;
    if (pointInShape(shapes[i], lx, z, grow)) return true;
  }
  return false;
}

export function shapeContainsPoint(shape: DungeonShape, lx: number, z: number, grow = 0): boolean {
  return pointInShape(shape, lx, z, grow);
}

/** Nearest distance from a local point to any corridor (capsule) centreline. */
export function distanceToCorridorCenterline(shapes: DungeonShape[], lx: number, z: number): number {
  let best = Infinity;
  for (const shape of shapes) {
    if (shape.kind !== 'capsule') continue;
    const vx = shape.x2 - shape.x1;
    const vz = shape.z2 - shape.z1;
    const lenSq = vx * vx + vz * vz;
    let t = lenSq > 1e-8 ? ((lx - shape.x1) * vx + (z - shape.z1) * vz) / lenSq : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(lx - (shape.x1 + vx * t), z - (shape.z1 + vz * t));
    if (d < best) best = d;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Dungeon layouts
// ---------------------------------------------------------------------------

const DEEP_MINE_SHAPES: DungeonShape[] = [
  // Entry hall: holds the entry point (0, 18) and the exit ladder (6.5, 19).
  { kind: 'rect', x: 1.5, z: 18, halfW: 9.5, halfD: 4.5 },
  // Winding western tunnel chain down to the Stone Golem cavern.
  { kind: 'capsule', x1: 0, z1: 14, x2: -5, z2: 10, r: 3.2 },
  { kind: 'capsule', x1: -5, z1: 10, x2: -9, z2: 5.5, r: 3.2 },
  { kind: 'capsule', x1: -9, z1: 5.5, x2: -11, z2: 1, r: 2.9 },
  { kind: 'capsule', x1: -11, z1: 1, x2: -7, z2: -2.5, r: 2.9 },
  // East branch to a crystal grotto.
  { kind: 'capsule', x1: 8, z1: 15.5, x2: 15, z2: 12, r: 2.8 },
  { kind: 'capsule', x1: 15, z1: 12, x2: 19, z2: 7, r: 2.8 },
  { kind: 'circle', x: 22, z: 3, r: 4.4 },
  // Mid branch to an ore alcove.
  { kind: 'capsule', x1: -5, z1: 10, x2: 1, z2: 7.5, r: 2.7 },
  { kind: 'capsule', x1: 1, z1: 7.5, x2: 6, z2: 3, r: 2.7 },
  { kind: 'circle', x: 7.5, z: 0, r: 3.8 },
  // Stone Golem boss cavern.
  { kind: 'circle', x: 0, z: -10, r: 16.5 },
];

const DEEP_MINE_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'boss', x: 0, z: -10, r: 16.5 },
  // Ore veins set into the walls of the grotto, alcove and boss cavern.
  { kind: 'vein', x: 24.6, z: 3.8, r: 0.9 },
  { kind: 'vein', x: 20.0, z: 5.1, r: 0.9 },
  { kind: 'vein', x: 20.6, z: 0.8, r: 0.9 },
  { kind: 'vein', x: 9.6, z: 0.8, r: 0.9 },
  { kind: 'vein', x: 5.6, z: -1.3, r: 0.9 },
  { kind: 'vein', x: -14.2, z: -15.2, r: 0.9 },
  { kind: 'vein', x: 14.3, z: -15.0, r: 0.9 },
  { kind: 'vein', x: 0, z: -24.6, r: 0.9 },
  // Torches (entry hall, tunnels, grotto, alcove, boss cavern).
  { kind: 'torch', x: -6.8, z: 14.4 },
  { kind: 'torch', x: 9.8, z: 14.4 },
  { kind: 'torch', x: -6.8, z: 21.6 },
  { kind: 'torch', x: 9.8, z: 21.6 },
  { kind: 'torch', x: -2.38, z: 8.77 },
  { kind: 'torch', x: -4.1, z: 7.18 },
  { kind: 'torch', x: -9.9, z: 8.32 },
  { kind: 'torch', x: -7.85, z: 2.3 },
  { kind: 'torch', x: -12.15, z: 4.2 },
  { kind: 'torch', x: 12.48, z: 11.78 },
  { kind: 'torch', x: 10.52, z: 15.72 },
  { kind: 'torch', x: 18.72, z: 10.88 },
  { kind: 'torch', x: 15.28, z: 8.12 },
  { kind: 'torch', x: 19.3, z: 5.3 },
  { kind: 'torch', x: 24.6, z: 1.0 },
  { kind: 'torch', x: 5.4, z: 1.8 },
  { kind: 'torch', x: 9.6, z: -1.6 },
  { kind: 'torch', x: -13.16, z: -17.6 },
  { kind: 'torch', x: -5.2, z: -24.28 },
  { kind: 'torch', x: 5.2, z: -24.28 },
  { kind: 'torch', x: 13.16, z: -17.6 },
  { kind: 'torch', x: 13.16, z: -2.4 },
  { kind: 'torch', x: -13.16, z: -2.4 },
];

const SHADOW_CRYPT_SHAPES: DungeonShape[] = [
  // Entry vestibule with the exit ladder.
  { kind: 'rect', x: 1.5, z: 19.25, halfW: 8.5, halfD: 3.25 },
  // Long pillared nave (overlaps the vestibule between z 16 and 17.5).
  { kind: 'rect', x: 0, z: 12, halfW: 8, halfD: 5.5 },
  // Upper-left tomb beside the nave.
  { kind: 'rect', x: -11, z: 13.5, halfW: 4, halfD: 3.2 },
  // Right-hand tomb beside the nave.
  { kind: 'rect', x: 11, z: 10.5, halfW: 4.2, halfD: 3.6 },
  // Corridor from the nave down into the relic tomb.
  { kind: 'capsule', x1: -7, z1: 7.8, x2: -12.4, z2: 5.4, r: 2.7 },
  { kind: 'capsule', x1: -12.4, z1: 5.4, x2: -12, z2: 4.2, r: 2.7 },
  // Relic tomb with the Quest Relic Altar.
  { kind: 'circle', x: -12, z: 2, r: 4.6 },
  // Arched doorway corridor into the Swamp Lich chamber.
  { kind: 'capsule', x1: 0, z1: 7.5, x2: 0, z2: 5.6, r: 2.9 },
  // Swamp Lich boss chamber.
  { kind: 'circle', x: 0, z: -10, r: 16.5 },
];

const SHADOW_CRYPT_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'boss', x: 0, z: -10, r: 16.5 },
  { kind: 'relic', x: -12, z: 2 },
  { kind: 'dais', x: 0, z: -10, r: 12.5 },
  { kind: 'pillar', x: -4.2, z: 8.6 },
  { kind: 'pillar', x: 4.2, z: 8.6 },
  { kind: 'pillar', x: -4.2, z: 11.4 },
  { kind: 'pillar', x: 4.2, z: 11.4 },
  { kind: 'pillar', x: -4.2, z: 14.2 },
  { kind: 'pillar', x: 4.2, z: 14.2 },
  { kind: 'torch', x: -5.8, z: 17.0 },
  { kind: 'torch', x: 8.8, z: 17.0 },
  { kind: 'torch', x: -5.8, z: 21.4 },
  { kind: 'torch', x: 8.8, z: 21.4 },
  { kind: 'torch', x: -5.2, z: 7.4 },
  { kind: 'torch', x: 6.9, z: 8.0 },
  { kind: 'torch', x: -6.9, z: 15.8 },
  { kind: 'torch', x: 6.9, z: 15.8 },
  { kind: 'torch', x: -7.9, z: 11.3 },
  { kind: 'torch', x: -7.9, z: 15.7 },
  { kind: 'torch', x: 8.6, z: 8.2 },
  { kind: 'torch', x: 14.2, z: 12.6 },
  { kind: 'torch', x: -14.6, z: 4.6 },
  { kind: 'torch', x: -9.4, z: 4.4 },
  { kind: 'torch', x: -13.16, z: -17.6 },
  { kind: 'torch', x: -5.2, z: -24.28 },
  { kind: 'torch', x: 5.2, z: -24.28 },
  { kind: 'torch', x: 13.16, z: -17.6 },
  { kind: 'torch', x: 13.16, z: -2.4 },
  { kind: 'torch', x: -13.16, z: -2.4 },
];

const GOBLIN_WARRENS_SHAPES: DungeonShape[] = [
  // Entry hall.
  { kind: 'rect', x: 1.5, z: 18, halfW: 9, halfD: 4.5 },
  // West loot den.
  { kind: 'capsule', x1: -3.5, z1: 13.8, x2: -8, z2: 12.3, r: 2.6 },
  { kind: 'circle', x: -9.5, z: 11.5, r: 4.0 },
  // East loot den.
  { kind: 'capsule', x1: 9.5, z1: 15.2, x2: 13.5, z2: 13.4, r: 2.5 },
  { kind: 'circle', x: 15.5, z: 12.5, r: 3.6 },
  // Winding tunnel chain looping east and down into the Warlord den.
  { kind: 'capsule', x1: 0, z1: 14, x2: 4, z2: 10.8, r: 3.0 },
  { kind: 'capsule', x1: 4, z1: 10.8, x2: 9.6, z2: 7.6, r: 2.8 },
  { kind: 'capsule', x1: 9.6, z1: 7.6, x2: 8.6, z2: 2.8, r: 2.8 },
  // Goblin Warlord boss den.
  { kind: 'circle', x: 0, z: -10, r: 14.5 },
];

const GOBLIN_WARRENS_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'boss', x: 0, z: -10, r: 14.5 },
  { kind: 'chest', x: -11.8, z: 12.6 },
  { kind: 'chest', x: -8.2, z: 14.0 },
  { kind: 'chest', x: 15.2, z: 14.2 },
  { kind: 'chest', x: 17.4, z: 11.2 },
  { kind: 'torch', x: -6.0, z: 14.6 },
  { kind: 'torch', x: 9.0, z: 14.6 },
  { kind: 'torch', x: -6.0, z: 21.2 },
  { kind: 'torch', x: 8.8, z: 21.2 },
  { kind: 'torch', x: -0.27, z: 11.2 },
  { kind: 'torch', x: 2.67, z: 14.88 },
  { kind: 'torch', x: 5.73, z: 7.28 },
  { kind: 'torch', x: 7.87, z: 11.12 },
  { kind: 'torch', x: 11.25, z: 4.76 },
  { kind: 'torch', x: 6.95, z: 5.64 },
  { kind: 'torch', x: -12.1, z: 9.5 },
  { kind: 'torch', x: -7.2, z: 9.2 },
  { kind: 'torch', x: 13.2, z: 11.0 },
  { kind: 'torch', x: 16.8, z: 14.6 },
  { kind: 'torch', x: -11.52, z: -16.65 },
  { kind: 'torch', x: -4.55, z: -22.5 },
  { kind: 'torch', x: 4.55, z: -22.5 },
  { kind: 'torch', x: 11.52, z: -16.65 },
  { kind: 'torch', x: 11.52, z: -3.35 },
  { kind: 'torch', x: -11.52, z: -3.35 },
];

const DRAGONS_CALDERA_SHAPES: DungeonShape[] = [
  // Entry obsidian ledge.
  { kind: 'rect', x: 1.5, z: 18.5, halfW: 9.5, halfD: 4.0 },
  // Narrow obsidian bridge (4 wide) crossing the magma.
  { kind: 'capsule', x1: 0, z1: 14.8, x2: 0, z2: 4.5, r: 2.0 },
  // Circular Ember Dragon raid arena.
  { kind: 'circle', x: 0, z: -8, r: 15.5 },
];

const DRAGONS_CALDERA_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'bridge', x: 0, z: 9.65, r: 2.0 },
  { kind: 'boss', x: 0, z: -8, r: 15.5 },
  { kind: 'dais', x: 0, z: -8, r: 12.4 },
  // Lava pools around the walkable obsidian.
  { kind: 'lava', x: -15.2, z: 11.5, r: 4.2 },
  { kind: 'lava', x: 15.2, z: 11.5, r: 4.2 },
  { kind: 'lava', x: -12.8, z: -21.8, r: 3.2 },
  { kind: 'lava', x: 12.8, z: -21.8, r: 3.2 },
  { kind: 'lava', x: -13.6, z: 21.2, r: 3.0 },
  { kind: 'lava', x: 14.6, z: 21.2, r: 3.0 },
  // Torches: entry ledge, bridge posts, arena rim.
  { kind: 'torch', x: -6.6, z: 15.8 },
  { kind: 'torch', x: 9.6, z: 15.8 },
  { kind: 'torch', x: -6.6, z: 21.4 },
  { kind: 'torch', x: 9.6, z: 21.4 },
  { kind: 'torch', x: -2.1, z: 12.8 },
  { kind: 'torch', x: 2.1, z: 12.8 },
  { kind: 'torch', x: -2.1, z: 9.6 },
  { kind: 'torch', x: 2.1, z: 9.6 },
  { kind: 'torch', x: 10.88, z: 1.13 },
  { kind: 'torch', x: 6.0, z: 4.87 },
  { kind: 'torch', x: -6.0, z: 4.87 },
  { kind: 'torch', x: -10.88, z: 1.13 },
  { kind: 'torch', x: -10.88, z: -17.13 },
  { kind: 'torch', x: -6.0, z: -20.87 },
  { kind: 'torch', x: 6.0, z: -20.87 },
  { kind: 'torch', x: 10.88, z: -17.13 },
];

// ---------------------------------------------------------------------------
// The Iron Lattice dungeons (far-away x = 6000, 6200, 6400 slices)
// ---------------------------------------------------------------------------

const ROBOT_BUNKER_SHAPES: DungeonShape[] = [
  // Entry lift hall with the exit ladder.
  { kind: 'rect', x: 1.5, z: 18, halfW: 9.5, halfD: 4.5 },
  // Access ramp into the repair bay.
  { kind: 'capsule', x1: 0, z1: 14, x2: 0, z2: 9.2, r: 3.2 },
  // Central mech-repair bay (Prototype Harvester arena).
  { kind: 'rect', x: 0, z: 2, halfW: 14, halfD: 7.5 },
  // West titanium cache bay and east scrap bay.
  { kind: 'circle', x: -14.5, z: 5, r: 4.4 },
  { kind: 'circle', x: 14.5, z: 4.5, r: 4.4 },
];

const ROBOT_BUNKER_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'boss', x: 0, z: -1, r: 8.5 },
  { kind: 'dais', x: 0, z: -1, r: 7.6 },
  { kind: 'chest', x: -14.5, z: 5 },
  { kind: 'chest', x: 14.5, z: 4.5 },
  { kind: 'chest', x: -10.2, z: 6.4 },
  { kind: 'vein', x: -11.8, z: -2.2 },
  { kind: 'vein', x: 11.8, z: -2.2 },
  { kind: 'vein', x: 0, z: 7.8 },
  { kind: 'pillar', x: -6.5, z: 7.4 },
  { kind: 'pillar', x: 6.5, z: 7.4 },
  { kind: 'torch', x: -6.8, z: 14.4 },
  { kind: 'torch', x: 9.8, z: 14.4 },
  { kind: 'torch', x: -6.8, z: 21.6 },
  { kind: 'torch', x: 9.8, z: 21.6 },
  { kind: 'torch', x: -10.5, z: -3.4 },
  { kind: 'torch', x: 10.5, z: -3.4 },
  { kind: 'torch', x: -17.2, z: 8.2 },
  { kind: 'torch', x: 17.2, z: 7.8 },
];

const ROBOT_COOLANT_SHAPES: DungeonShape[] = [
  // Entry lift hall with the exit ladder.
  { kind: 'rect', x: 1.5, z: 18, halfW: 9, halfD: 4.2 },
  // Winding industrial pipe tunnels.
  { kind: 'capsule', x1: 0, z1: 14, x2: -8, z2: 10.5, r: 3.0 },
  { kind: 'capsule', x1: -8, z1: 10.5, x2: -10, z2: 5.5, r: 3.0 },
  { kind: 'capsule', x1: -10, z1: 5.5, x2: -2, z2: 2, r: 3.0 },
  { kind: 'capsule', x1: -2, z1: 2, x2: 8, z2: 0, r: 3.0 },
  { kind: 'capsule', x1: 8, z1: 0, x2: 8, z2: -6, r: 3.0 },
  { kind: 'capsule', x1: 8, z1: -6, x2: 0, z2: -9, r: 3.0 },
  // Plasma Crystal gallery beside the first tunnel bend.
  { kind: 'circle', x: -13, z: 2, r: 4.2 },
  // Rogue Turret Core pump chamber.
  { kind: 'circle', x: 0, z: -11, r: 9.5 },
];

const ROBOT_COOLANT_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'boss', x: 0, z: -11, r: 9.5 },
  { kind: 'dais', x: 0, z: -11, r: 8.2 },
  { kind: 'plasma_vein', x: -13, z: 2 },
  { kind: 'plasma_vein', x: -15.4, z: 3.8 },
  { kind: 'plasma_vein', x: -10.6, z: 4.4 },
  { kind: 'plasma_vein', x: 5.4, z: -13.8 },
  { kind: 'plasma_vein', x: 8.2, z: -11.4 },
  { kind: 'chest', x: -5.6, z: -16.8 },
  { kind: 'chest', x: 2.4, z: -18.2 },
  { kind: 'torch', x: -6.4, z: 14.6 },
  { kind: 'torch', x: 8.8, z: 14.6 },
  { kind: 'torch', x: -6.4, z: 21.2 },
  { kind: 'torch', x: 8.8, z: 21.2 },
  { kind: 'torch', x: -12.6, z: 9.0 },
  { kind: 'torch', x: 9.8, z: -2.4 },
  { kind: 'torch', x: -6.4, z: -17.4 },
  { kind: 'torch', x: 6.4, z: -17.4 },
];

const ROBOT_CORE_VAULT_SHAPES: DungeonShape[] = [
  // Entry lift hall with the exit ladder.
  { kind: 'rect', x: 1.5, z: 18, halfW: 9.5, halfD: 4.2 },
  // Security corridor.
  { kind: 'capsule', x1: 0, z1: 14, x2: 0, z2: 9.5, r: 3.2 },
  // Vault antechamber.
  { kind: 'rect', x: 0, z: 4, halfW: 12, halfD: 5.5 },
  // Laser-grid vault.
  { kind: 'capsule', x1: 0, z1: -1, x2: 0, z2: -4, r: 3.2 },
  { kind: 'circle', x: 0, z: -12, r: 12.5 },
  // West and east core-cache side vaults.
  { kind: 'capsule', x1: -10, z1: -9, x2: -14, z2: -13, r: 2.8 },
  { kind: 'capsule', x1: 10, z1: -9, x2: 14, z2: -13, r: 2.8 },
  { kind: 'circle', x: -14, z: -13, r: 4.2 },
  { kind: 'circle', x: 14, z: -13, r: 4.2 },
];

const ROBOT_CORE_VAULT_FEATURES: DungeonMapFeature[] = [
  { kind: 'entry', x: 0, z: 18 },
  { kind: 'exit', x: 6.5, z: 19 },
  { kind: 'dais', x: 0, z: -12, r: 10.6 },
  { kind: 'laser', x: 0, z: -12, r: 10 },
  { kind: 'laser', x: 0, z: 4, r: 4.8 },
  { kind: 'core_vein', x: 0, z: -21.8 },
  { kind: 'core_vein', x: -7.2, z: -19.0 },
  { kind: 'core_vein', x: 7.2, z: -19.0 },
  { kind: 'core_vein', x: -11.2, z: -10.9 },
  { kind: 'core_vein', x: 11.2, z: -10.9 },
  { kind: 'chest', x: 2.4, z: -6.4 },
  { kind: 'chest', x: -4.6, z: -11.4 },
  { kind: 'chest', x: 4.2, z: -15.6 },
  { kind: 'chest', x: -15.6, z: -14.8 },
  { kind: 'chest', x: 15.6, z: -14.8 },
  { kind: 'pillar', x: -7, z: -8 },
  { kind: 'pillar', x: 7, z: -8 },
  { kind: 'pillar', x: -7, z: -16.4 },
  { kind: 'pillar', x: 7.4, z: -18.2 },
  { kind: 'pillar', x: -6.4, z: 5.4 },
  { kind: 'pillar', x: 6.4, z: 5.4 },
  { kind: 'torch', x: -6.6, z: 14.4 },
  { kind: 'torch', x: 9.8, z: 14.4 },
  { kind: 'torch', x: -6.6, z: 21.4 },
  { kind: 'torch', x: 9.8, z: 21.4 },
  { kind: 'torch', x: -10.6, z: 1.2 },
  { kind: 'torch', x: 10.6, z: 1.2 },
  { kind: 'torch', x: -10.8, z: -19.4 },
  { kind: 'torch', x: 10.8, z: -19.4 },
];

/** Every dungeon floor, prop, chest and spawn sits on this flat instanced floor. */
export const DUNGEON_FLOOR_Y = 0;
/** Walkway clearance kept free around exits, entries, chests and relic altars. */
export const DUNGEON_CLEAR_RADIUS = 3.0;

export interface DungeonWallPoint {
  x: number;
  z: number;
  /** Unit normal pointing from the wall face into the walkable room. */
  nx: number;
  nz: number;
}

/** Closest point inside the walkable union, shrunk by margin. Used to pull props inward. */
export function nearestDungeonWalkablePoint(
  def: DungeonDef,
  lx: number,
  z: number,
  margin = 0.8,
): { x: number; z: number; distance: number } {
  let best = { x: lx, z, distance: Infinity };
  for (const shape of def.shapes) {
    let cx = lx;
    let cz = z;
    if (shape.kind === 'rect') {
      const hw = Math.max(0, shape.halfW - margin);
      const hd = Math.max(0, shape.halfD - margin);
      cx = Math.min(shape.x + hw, Math.max(shape.x - hw, lx));
      cz = Math.min(shape.z + hd, Math.max(shape.z - hd, z));
    } else if (shape.kind === 'circle') {
      const rr = Math.max(0, shape.r - margin);
      const dx = lx - shape.x;
      const dz = z - shape.z;
      const d = Math.hypot(dx, dz);
      if (d > rr && d > 1e-5) {
        cx = shape.x + (dx / d) * rr;
        cz = shape.z + (dz / d) * rr;
      } else if (d <= 1e-5) {
        cx = shape.x;
        cz = shape.z;
      }
    } else {
      const rr = Math.max(0, shape.r - margin);
      const vx = shape.x2 - shape.x1;
      const vz = shape.z2 - shape.z1;
      const lenSq = vx * vx + vz * vz;
      let t = lenSq > 1e-8 ? ((lx - shape.x1) * vx + (z - shape.z1) * vz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      let px = shape.x1 + vx * t;
      let pz = shape.z1 + vz * t;
      const dx = lx - px;
      const dz = z - pz;
      const d = Math.hypot(dx, dz);
      if (d > rr) {
        if (d > 1e-5) {
          px += (dx / d) * rr;
          pz += (dz / d) * rr;
        }
        cx = px;
        cz = pz;
      }
    }
    const distance = Math.hypot(cx - lx, cz - z);
    if (distance < best.distance) best = { x: cx, z: cz, distance };
  }
  return best;
}

/** Nearest interior wall face for mounting sconces directly on room boundaries. */
export function nearestDungeonWallPoint(def: DungeonDef, lx: number, z: number): DungeonWallPoint {
  let best: DungeonWallPoint | null = null;
  let bestDist = Infinity;
  const consider = (x: number, z2: number, nx: number, nz: number): void => {
    const n = Math.hypot(nx, nz) || 1;
    const d = Math.hypot(x - lx, z2 - z);
    if (d < bestDist) {
      bestDist = d;
      best = { x, z: z2, nx: nx / n, nz: nz / n };
    }
  };
  for (const shape of def.shapes) {
    if (shape.kind === 'rect') {
      const dx = lx - shape.x;
      const dz = z - shape.z;
      const insetX = Math.max(-shape.halfW, Math.min(shape.halfW, dx));
      const insetZ = Math.max(-shape.halfD, Math.min(shape.halfD, dz));
      const tx = shape.x + insetX;
      const tz = shape.z + insetZ;
      // Nearest edge of the rectangle to the clamped point (or to the query when inside).
      const dLeft = Math.abs(tx - (shape.x - shape.halfW));
      const dRight = Math.abs(shape.x + shape.halfW - tx);
      const dTop = Math.abs(tz - (shape.z - shape.halfD));
      const dBottom = Math.abs(shape.z + shape.halfD - tz);
      const minX = Math.min(dLeft, dRight);
      const minZ = Math.min(dTop, dBottom);
      if (minX <= minZ) {
        if (dLeft <= dRight) consider(shape.x - shape.halfW, tz, 1, 0);
        else consider(shape.x + shape.halfW, tz, -1, 0);
      } else if (dTop <= dBottom) {
        consider(tx, shape.z - shape.halfD, 0, 1);
      } else {
        consider(tx, shape.z + shape.halfD, 0, -1);
      }
    } else if (shape.kind === 'circle') {
      const dx = lx - shape.x;
      const dz = z - shape.z;
      const d = Math.hypot(dx, dz) || 1;
      const ux = dx / d;
      const uz = dz / d;
      consider(shape.x + ux * shape.r, shape.z + uz * shape.r, -ux, -uz);
    } else {
      const vx = shape.x2 - shape.x1;
      const vz = shape.z2 - shape.z1;
      const lenSq = vx * vx + vz * vz;
      let t = lenSq > 1e-8 ? ((lx - shape.x1) * vx + (z - shape.z1) * vz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const px = shape.x1 + vx * t;
      const pz = shape.z1 + vz * t;
      let dx = lx - px;
      let dz = z - pz;
      let d = Math.hypot(dx, dz);
      if (d < 1e-5) {
        // On the centreline: use the perpendicular with outward normal.
        const len = Math.hypot(vx, vz) || 1;
        dx = -vz / len;
        dz = vx / len;
        d = 1;
      }
      const ux = dx / d;
      const uz = dz / d;
      consider(px + ux * shape.r, pz + uz * shape.r, -ux, -uz);
    }
  }
  return best ?? { x: lx, z, nx: 0, nz: 1 };
}

/** Flat, dry floor height used by every instanced dungeon (never overworld terrain). */
export function dungeonFloorHeight(_x: number, _z: number): number {
  return DUNGEON_FLOOR_Y;
}

/** True when a blocking prop keeps the 3.0-unit walkway clear around objective points. */
export function dungeonPropClearsObjectives(def: DungeonDef, lx: number, z: number, extra = 0): boolean {
  const anchors: Array<{ x: number; z: number }> = [
    { x: def.entry.x - def.originX, z: def.entry.z },
    { x: def.exit.x - def.originX, z: def.exit.z },
  ];
  for (const f of def.mapFeatures) {
    if (f.kind === 'chest' || f.kind === 'relic' || f.kind === 'exit' || f.kind === 'entry') {
      anchors.push({ x: f.x, z: f.z });
    }
  }
  for (const a of anchors) {
    if (Math.hypot(lx - a.x, z - a.z) < DUNGEON_CLEAR_RADIUS + extra) return false;
  }
  return true;
}

/**
 * Runtime copy of a dungeon def whose blocking decorative props (pillars and
 * ore veins) stay inside walkable floors and keep objective walkways clear.
 * Interactive markers, torches and visual lava are preserved.
 */
export function sanitizeDungeonDef(def: DungeonDef): DungeonDef {
  const kept: DungeonMapFeature[] = [];
  for (const f of def.mapFeatures) {
    if (f.kind !== 'pillar' && f.kind !== 'vein' && f.kind !== 'plasma_vein' && f.kind !== 'core_vein') {
      kept.push(f);
      continue;
    }
    const radius = f.kind === 'pillar' ? 0.72 : 0.9;
    const margin = f.kind === 'pillar' ? 0.8 : 1.0;
    let px = f.x;
    let pz = f.z;
    let ok = dungeonWalkable(def, def.originX + px, pz, margin) && dungeonPropClearsObjectives(def, px, pz, radius);
    if (!ok) {
      const inward = nearestDungeonWalkablePoint(def, px, pz, margin);
      px = inward.x;
      pz = inward.z;
      ok = dungeonWalkable(def, def.originX + px, pz, margin) && dungeonPropClearsObjectives(def, px, pz, radius);
    }
    if (ok) kept.push({ ...f, x: px, z: pz });
  }
  return { ...def, mapFeatures: kept };
}

export const DUNGEON_DEFS: DungeonDef[] = [
  {
    id: 'dwarvenDeepMine',
    name: 'Dwarven Deep Mine',
    subtitle: 'Winding cavern tunnels · Mithril, Adamantite & Gem veins · Stone Golem',
    originX: 2000,
    entranceStation: 'enter_dwarven',
    exitStation: 'exit_dwarven',
    entrance: { x: 142, z: 12, yaw: -Math.PI / 2 },
    returnPos: { x: 139.4, z: 12.2, yaw: -Math.PI / 2 },
    entry: { x: 2000, z: 18, yaw: Math.PI },
    exit: { x: 2006.5, z: 19 },
    bossId: 'stoneGolem',
    bounds: boundsFor(2000, DEEP_MINE_SHAPES),
    shapes: DEEP_MINE_SHAPES,
    mapFeatures: DEEP_MINE_FEATURES,
    accent: 0xffb347,
  },
  {
    id: 'shadowCrypt',
    name: 'Shadow Crypt',
    subtitle: 'Pillared undead halls · Quest Relic Altar · Swamp Lich',
    originX: 2200,
    entranceStation: 'enter_shadow',
    exitStation: 'exit_shadow',
    entrance: { x: 125, z: 137, yaw: Math.PI },
    returnPos: { x: 125, z: 134.4, yaw: Math.PI },
    entry: { x: 2200, z: 18, yaw: Math.PI },
    exit: { x: 2206.5, z: 19 },
    bossId: 'swampLich',
    bounds: boundsFor(2200, SHADOW_CRYPT_SHAPES),
    shapes: SHADOW_CRYPT_SHAPES,
    mapFeatures: SHADOW_CRYPT_FEATURES,
    accent: 0x9b4dff,
  },
  {
    id: 'goblinWarrens',
    name: 'Goblin Warrens',
    subtitle: 'Twisting earthen passages · Loot chests · Goblin Warlord',
    originX: 2400,
    entranceStation: 'enter_goblin',
    exitStation: 'exit_goblin',
    entrance: { x: -92, z: -76, yaw: -Math.PI / 2 },
    returnPos: { x: -89.6, z: -76, yaw: -Math.PI / 2 },
    entry: { x: 2400, z: 18, yaw: Math.PI },
    exit: { x: 2406.5, z: 19 },
    bossId: 'goblinWarlord',
    bounds: boundsFor(2400, GOBLIN_WARRENS_SHAPES),
    shapes: GOBLIN_WARRENS_SHAPES,
    mapFeatures: GOBLIN_WARRENS_FEATURES,
    accent: 0xff9b3d,
  },
  {
    id: 'dragonsCaldera',
    name: "Dragon's Caldera",
    subtitle: 'Narrow obsidian bridge over magma · Ember Dragon co-op raid',
    originX: 2600,
    entranceStation: 'enter_caldera',
    exitStation: 'exit_caldera',
    entrance: { x: -145, z: -148, yaw: 0 },
    returnPos: { x: -145, z: -145.4, yaw: 0 },
    entry: { x: 2600, z: 18, yaw: Math.PI },
    exit: { x: 2606.5, z: 19 },
    bossId: 'emberDragon',
    bounds: boundsFor(2600, DRAGONS_CALDERA_SHAPES),
    shapes: DRAGONS_CALDERA_SHAPES,
    mapFeatures: DRAGONS_CALDERA_FEATURES,
    accent: 0xff4d3a,
  },
  {
    id: 'robotBunker',
    name: 'Derelict Bunker',
    subtitle: 'Underground mech-repair bay · Titanium & Scrap caches · Prototype Harvester',
    world: 'robot',
    originX: 6000,
    entranceStation: 'enter_robot_bunker',
    exitStation: 'exit_robot_bunker',
    entrance: { x: 5060, z: 5095, yaw: Math.PI },
    returnPos: { x: 5060, z: 5098.4, yaw: Math.PI },
    entry: { x: 6000, z: 18, yaw: Math.PI },
    exit: { x: 6006.5, z: 19 },
    bossId: 'prototypeHarvester',
    bounds: boundsFor(6000, ROBOT_BUNKER_SHAPES),
    shapes: ROBOT_BUNKER_SHAPES,
    mapFeatures: ROBOT_BUNKER_FEATURES,
    accent: 0xffa24a,
  },
  {
    id: 'robotCoolant',
    name: 'Coolant Sub-Level',
    subtitle: 'Industrial pipe tunnels · Plasma Crystal veins · Rogue Turret Core',
    world: 'robot',
    originX: 6200,
    entranceStation: 'enter_robot_coolant',
    exitStation: 'exit_robot_coolant',
    entrance: { x: 5065, z: 5220, yaw: Math.PI },
    returnPos: { x: 5065, z: 5223.6, yaw: Math.PI },
    entry: { x: 6200, z: 18, yaw: Math.PI },
    exit: { x: 6206.5, z: 19 },
    bossId: 'rogueTurretCore',
    bounds: boundsFor(6200, ROBOT_COOLANT_SHAPES),
    shapes: ROBOT_COOLANT_SHAPES,
    mapFeatures: ROBOT_COOLANT_FEATURES,
    accent: 0x45d8ff,
  },
  {
    id: 'robotCoreVault',
    name: 'Core Vault',
    subtitle: 'Laser-grid vault · Lv 30 Overclocked Core veins · Elite Assault Mechs · Weapon Awakening Crystals',
    world: 'robot',
    originX: 6400,
    entranceStation: 'enter_robot_core_vault',
    exitStation: 'exit_robot_core_vault',
    entrance: { x: 5175, z: 5028, yaw: Math.PI },
    returnPos: { x: 5175, z: 5031.8, yaw: Math.PI },
    entry: { x: 6400, z: 18, yaw: Math.PI },
    exit: { x: 6406.5, z: 19 },
    bounds: boundsFor(6400, ROBOT_CORE_VAULT_SHAPES),
    shapes: ROBOT_CORE_VAULT_SHAPES,
    mapFeatures: ROBOT_CORE_VAULT_FEATURES,
    accent: 0xff7a4a,
  },
];

export const DUNGEON_BY_ID: Record<DungeonId, DungeonDef> = Object.fromEntries(
  DUNGEON_DEFS.map((def) => [def.id, def]),
) as Record<DungeonId, DungeonDef>;

/** Iron Lattice dungeons, all placed at far-away x = 6000+ offsets. */
export const ROBOT_DUNGEON_IDS: readonly DungeonId[] = ['robotBunker', 'robotCoolant', 'robotCoreVault'];
export const ROBOT_DUNGEON_IDS_SET: ReadonlySet<DungeonId> = new Set(ROBOT_DUNGEON_IDS);

/** True when the station opens one of the Iron Lattice dungeon mode menus. */
export function isRobotDungeonEntrance(station: string): boolean {
  return DUNGEON_DEFS.some((def) => def.world === 'robot' && def.entranceStation === station);
}

/** Core Vault and Dragon's Caldera use a glowing exit portal instead of a ladder. */
export function dungeonUsesExitPortal(def: DungeonDef): boolean {
  return def.id === 'dragonsCaldera' || def.id === 'robotCoreVault';
}

/** Returns the dungeon whose isolated slice contains world position (x, z), or null. */
export function dungeonAt(x: number, z: number): DungeonDef | null {
  if (x < 1000) return null;
  for (const def of DUNGEON_DEFS) {
    const b = def.bounds;
    if (x >= b.minX - 2 && x <= b.maxX + 2 && z >= b.minZ - 2 && z <= b.maxZ + 2) return def;
  }
  return null;
}

/** Dungeons are spaced 200 units apart; this snaps a far-away X back to its dungeon. */
export function dungeonIdAtX(x: number): DungeonId | null {
  if (x < 1000) return null;
  let best: DungeonDef | null = null;
  let bestDist = Infinity;
  for (const def of DUNGEON_DEFS) {
    const d = Math.abs(x - def.originX);
    if (d < bestDist) {
      bestDist = d;
      best = def;
    }
  }
  return best ? best.id : null;
}
