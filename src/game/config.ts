import type { BossId, FishKind, GearTier, OreKind, RecipeStation, TreeKind } from './progression';
import { ROBOT_CENTER, ROBOT_LAYOUT, ROBOT_SPAWNS, ROBOT_ZONES } from './robotLayout';
import { DUNGEON_DEFS, dungeonUsesExitPortal, type DungeonEntranceStation, type DungeonExitStation } from './dungeons';

export const MAP_SEED = 74421;
export const MAP_HALF = 180; // The playable world is 360 x 360.
export const WORLD_SIZE = 360;
/** Authored coordinates use a 420-unit design space; old biomes keep the 280-unit scale. */
export const WORLD_SCALE = 280 / 420;
export const RESOURCE_RESPAWN_MS = 22000;
export const CLEARING_RADIUS = 46;

export type ZoneId = 'village' | 'woods' | 'quarry' | 'outpost' | 'fen' | 'summit' | 'wilderness' | 'robot';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  danger: boolean;
  pvp?: boolean;
  x: number;
  z: number;
  radius: number;
}

export const ZONES: ZoneDef[] = [
  { id: 'village', name: 'Emberwood Village', subtitle: 'Safe hub · Plaza, Bank, Blacksmith, Tavern, Store & Skill Guild', danger: false, x: 0, z: 45, radius: 36 },
  { id: 'woods', name: 'Whispering Woods', subtitle: 'Oak, willow & yew · Sylvan Ranger Camp and the Moss Giant', danger: true, x: -130, z: 20, radius: 38 },
  { id: 'quarry', name: 'Ironridge Quarry', subtitle: 'Raised plateau · Highland Dwarf Outpost, Forge Hall and Deep Mine', danger: true, x: 122, z: 24, radius: 34 },
  { id: 'outpost', name: 'Goblin Outpost', subtitle: 'Goblin scouts & brutes · Goblin Warrens cave', danger: true, x: -85, z: -80, radius: 28 },
  { id: 'fen', name: 'Murkwater Fen', subtitle: 'River fishing spots · Shadow Crypt dungeon stairs', danger: true, x: 110, z: 115, radius: 42 },
  { id: 'summit', name: 'Scorched Summit', subtitle: 'North-west peak · Dark knights and the Dragon\'s Caldera portal', danger: true, x: -140, z: -140, radius: 30 },
  { id: 'wilderness', name: 'The Ashlands (Wilderness)', subtitle: 'WILDERNESS - PVP ENABLED · Magic trees, runite & the Chaos Titan', danger: true, pvp: true, x: 120, z: -130, radius: 58 },
  { id: 'robot', name: 'The Iron Lattice', subtitle: 'Robot World · Scrapyard Sanctuary, four biomes, Arc Warden & Overlord Prime', danger: true, x: ROBOT_CENTER.x, z: ROBOT_CENTER.z, radius: 145 },
];

export const WILDERNESS_CENTER = { x: 120, z: -130 };
export const WILDERNESS_RADIUS = 58;
/** PvP fence line for the Ashlands ditch. */
export const WILDERNESS_DITCH: Array<[number, number]> = [
  [55, -175],
  [62, -95],
  [175, -65],
];

export type RoadKind = 'cobble' | 'dirt' | 'trail' | 'marsh' | 'mountain' | 'ash';

export interface RoadDef {
  id: string;
  name: string;
  kind: RoadKind;
  halfWidth: number;
  points: Array<[number, number]>;
}

/**
 * Wide natural land roads join every region across the 420 x 420 map. Each road
 * is fully walkable from edge to edge, with no bridge-only bottlenecks.
 */
export const ROADS: RoadDef[] = [
  // South Road: (0,54) -> South Bridge (0,80) -> Fishing Lake dock & Murkwater Fen.
  { id: 'south-road', name: 'South Road', kind: 'dirt', halfWidth: 2.25, points: [[0, 50], [0, 66], [0, 74], [0, 88], [0, 98], [4, 102]] },
  // Fishing Lake Road flows seamlessly into the curved Mistshore coastal footpath.
  { id: 'south-lake-road', name: 'Fishing Lake Road', kind: 'dirt', halfWidth: 2.25, points: [[4, 102], [-8, 106], [-22, 108], [-28.4, 108.8], [-31.58, 109.38]] },
  // Short dirt spurs from the road/footpath to each pier's landward ramp.
  { id: 'east-pier-path', name: 'East Pier Path', kind: 'dirt', halfWidth: 1.5, points: [[-31.1, 109.55], [-32.6, 110.5], [-34.3, 112.0], [-35.8, 113.15], [-36.65, 113.9]] },
  { id: 'mistshore-pier-path', name: 'Mistshore Pier Path', kind: 'dirt', halfWidth: 1.5, points: [[-101.65, 121.1], [-99.4, 119.9], [-97.1, 118.6], [-95.2, 117.5], [-94.35, 116.9]] },
  { id: 'farm-road', name: 'Sunvale Barn Apron', kind: 'dirt', halfWidth: 2.25, points: [[19.5, 108.5], [21, 111.5], [21.1, 115.5]] },
  { id: 'farm-gate-path', name: 'Sunvale Pasture Gate Path', kind: 'dirt', halfWidth: 1.6, points: [[47, 112.42], [42.2, 114.8], [37.4, 118.8], [32.8, 123.8], [29.0, 128.6], [26.4, 132.2], [26.2, 135.4], [27.4, 138], [31, 138], [33.5, 138]] },
  { id: 'south-fen-road', name: 'Murkwater Fen Road', kind: 'dirt', halfWidth: 2.25, points: [[4, 102], [20, 108], [42, 112], [66, 114], [95, 115], [104, 115.15], [110.4, 115.25]] },
  // West Road bends smoothly north around the river V-fork so the bridge clears the fork vertex by 11+ units.
  { id: 'west-road', name: 'West Road', kind: 'dirt', halfWidth: 2.25, points: [[-5, 45], [-24, 45], [-31, 48], [-37, 52], [-43, 55.5], [-49, 56.5], [-55, 55.5], [-61, 52], [-67, 48], [-74, 45], [-84, 45], [-95, 45], [-110, 40], [-122, 30], [-130, 20]] },
  // North Road: crosses the southern channel (0,23) and the northern channel (24,-33) on aligned bridges, then ends at the Stone Ruins.
  { id: 'north-road', name: 'North Road', kind: 'dirt', halfWidth: 2.25, points: [[0, 40], [0, 30], [0, 18], [0, 11.5], [8, 11.5], [16, 11], [21, 10], [24, 10], [24, 8], [24, -10], [24, -18], [23.6, -23], [23.37, -27], [23.37, -31], [23.37, -35], [23.37, -39], [21, -40.6], [16, -41.2], [8, -41.6], [0, -42]] },
  { id: 'goblin-road', name: 'Goblin Road', kind: 'dirt', halfWidth: 2.25, points: [[0, -42], [-20, -50], [-45, -62], [-70, -74], [-85, -80], [-90, -84], [-92, -87]] },
  { id: 'wilderness-road', name: 'Wilderness Ditch Road', kind: 'dirt', halfWidth: 2.25, points: [[0, -42], [20, -52], [42, -62], [60, -70], [65, -75]] },
  // East Road: one clean straight strip from the plaza's east edge across the East Bridge to the Dwarf Outpost path.
  { id: 'east-road', name: 'East Road', kind: 'dirt', halfWidth: 2.25, points: [[5, 45], [22, 45], [34, 45], [46, 45], [58, 45], [72, 45], [88, 45], [98, 45], [108, 45], [118, 38], [126, 30], [132, 20], [133.4, 16.6], [134.6, 13.8], [135.6, 12.6]] },
  // Frontier 1: weathered ridge trail from Old Watchtower Ruins west toward Scorched Summit foothills.
  { id: 'starfall-trail', name: 'Northern Ridge Trail', kind: 'trail', halfWidth: 1.65, points: [[8, -118], [6, -126], [-10, -131], [-28, -136], [-46, -138], [-62, -134], [-80, -130], [-96, -128]] },
  { id: 'starfall-spur', name: 'Starfall Sanctuary Spur', kind: 'trail', halfWidth: 1.45, points: [[-40, -137], [-45, -143], [-50, -148], [-55, -150]] },
  // Frontier 2: coastal footpath shifted 2.5 units outward onto dry grass around
  // the south side of the SW lake, ending at the Mistshore pier spur.
  { id: 'mistshore-footpath', name: "Mistshore Footpath", kind: 'trail', halfWidth: 1.55, points: [[-31.58, 109.38], [-29.54, 124.45], [-33.94, 139.42], [-44.63, 149.09], [-61.77, 152.49], [-81.12, 150.24], [-95.99, 141.51], [-106.39, 130.74], [-107.2, 124.5], [-101.7, 121.05]] },
  // Frontier 3: rugged mining trail north out of Ironridge Quarry into the Highland Deep-Vein Terraces.
  { id: 'highland-mining-trail', name: 'Highland Mining Trail', kind: 'mountain', halfWidth: 1.65, points: [[135, 13], [134, 4], [130, -8], [126, -20], [122, -32], [116, -42], [112, -48]] },
];

/** Frontier landmarks shared by world builders, quests, and map labels. */
export const STARFALL_SANCTUARY = { x: -58, z: -154, radius: 8.5 } as const;
export const MISTSHORE_PIER = { x: -99, z: 118, radius: 8 } as const;
export const MISTSHORE_CAMPFIRE = { x: -104, z: 121 } as const;
export const HIGHLAND_TERRACES = { x: 110, z: -50, radius: 10 } as const;
export const FRONTIER_CHICKEN_PEN = { x: -112, z: 124, halfW: 2, halfD: 2 } as const;
export const FRONTIER_COW_PASTURE = { x: -15, z: 132, halfW: 9, halfD: 7 } as const;

/** Dragon's Caldera surface portal clearing (Scorched Summit). */
const CALDERA_DEF = DUNGEON_DEFS.find((entry) => entry.id === 'dragonsCaldera');
export const CALDERA_CLEARING = {
  x: CALDERA_DEF?.entrance.x ?? -145,
  z: CALDERA_DEF?.entrance.z ?? -148,
  /** Strict obstacle/prop exclusion radius around the portal and entrance stairs. */
  clearRadius: 8.0,
  /** Dark volcanic stone platform radius. */
  platformRadius: 6.5,
  y: 0.05,
};

/** Wide stone archways mark the far-north approaches to the Scorched Summit. */
export const ARCHWAYS = [
  { x: -116, z: -101, rotation: -0.742, span: 6.8 },
  // Second archway sits on dry high ground, well clear of the river channel.
  { x: -114, z: -96, rotation: 0.983, span: 6.2 },
];

export const VILLAGE_CENTER = { x: 0, z: 45 };
/** Runtime radius of the single flat cobblestone plaza disc. */
export const PLAZA_RADIUS = 13.5;
/** Street lanterns stand 1.2 units outside the cobble disc on the grass border. */
export const VILLAGE_LAMP_RING_OFFSET = 1.2;
/** Four lamp angles sit midway between the cardinal roads and diagonal doorway aprons. */
export const VILLAGE_LAMP_ANGLES = [19.5, 160.5, 199.5, 340.5].map((deg) => (deg * Math.PI) / 180);
export function villageStreetLampSpots(): Array<{ x: number; z: number }> {
  const radius = PLAZA_RADIUS + VILLAGE_LAMP_RING_OFFSET;
  return VILLAGE_LAMP_ANGLES.map((angle) => ({
    x: VILLAGE_CENTER.x + Math.cos(angle) * radius,
    z: VILLAGE_CENTER.z + Math.sin(angle) * radius,
  }));
}
export const CAMPFIRE = { x: 0, z: 45, radius: 1.5 };
/** Stone village well beside the campfire. */
export const VILLAGE_WELL = { x: 5.6, z: 62.4, radius: 1.05 };
export const SPAWN_POINTS = [
  { x: 0, z: 51.5, yaw: Math.PI },
  { x: -1.9, z: 52.0, yaw: Math.PI + 0.2 },
  { x: 1.9, z: 52.0, yaw: Math.PI - 0.2 },
  { x: 0, z: 53.0, yaw: Math.PI },
];

/**
 * Fenced Lv 15+ Skill Guild yard: a dry grassy clearing south-east of the
 * General Store and well west of the eastern river bank. Gate faces the plaza.
 */
export const GUILD_YARD = {
  x: 13.2,
  z: 76,
  radius: 5.5,
  minX: 9.2,
  maxX: 17.2,
  minZ: 69,
  maxZ: 83,
  gateX: 9.2,
  gateZ: 76,
  gateRadius: 1.3,
};
export const GUILD_RESOURCES: Array<{ kind: TreeKind | 'rock'; oreTier?: OreKind; x: number; z: number }> = [
  // Two stray Mithril boulders moved out to the rocky foothill edge, far from the open courtyard.
  { kind: 'rock', oreTier: 'mithril', x: 84, z: 20 },
  { kind: 'rock', oreTier: 'mithril', x: 80, z: 56 },
];

/** Sunvale Homestead & Wool Farm in the south-central valley. */
export const SUNVALE = {
  x: 55,
  z: 124,
  minX: 14,
  maxX: 85,
  minZ: 98,
  maxZ: 145,
  // Red Barn sits west of the pasture fence, 6 south of the main E-W road, facing North (-Z).
  barn: { x: 21, z: 122.5, rotation: Math.PI },
  windmill: { x: 67, z: 124 },
  // 5 narrow tilled wheat rows west of the windmill, clear of pond and pasture.
  wheatField: { x: 55.2, z: 124.4, halfW: 5.8, halfD: 5.6 },
  pasture: { x: 45, z: 138, halfW: 14, halfD: 7 },
  pastureGate: { x: 31, z: 138, width: 3.5, side: 'west' as const },
  spinningWheel: { x: 19.1, z: 115.5 },
  barnaby: { x: 22.9, z: 115.5 },
};

/** Unlockable Quest Shortcut Gate near the Goblin Outpost. */
export const SHORTCUT_GATE = { x: -72, z: -86, targetX: -132, targetZ: -136 };

/** Fenced livestock pasture in the central meadow: x -24..16, z -20..12. */
export const PASTURE = { x: -4, z: -4, halfW: 20, halfD: 16 };
/** Actual south fence line: pulled 8 units north of the label footprint to free the east-west dirt road. */
export const PASTURE_SOUTH_Z = PASTURE.z + PASTURE.halfD - 8;

/** Every prop inside the pasture keeps this clearance from the fence line. */
export const PASTURE_PROP_CLEARANCE = 2.5;
export const PASTURE_BALE_RADIUS = 0.55;
export const PASTURE_BALE_HALF_LENGTH = 0.5;

export interface PastureHayBaleDef {
  x: number;
  z: number;
  /** Vertical lift above the resting bale (stacked bales use 1.0). */
  lift: number;
  rot: number;
}

const PASTURE_MIN_X = PASTURE.x - PASTURE.halfW;
const PASTURE_MAX_X = PASTURE.x + PASTURE.halfW;
const PASTURE_MIN_Z = PASTURE.z - PASTURE.halfD;
const PASTURE_MAX_Z = PASTURE.z + PASTURE.halfD;
const PASTURE_BALE_INSET = PASTURE_PROP_CLEARANCE + 0.8;

/** Hay-bale stacks along the north-west and north-east fence corners. */
export const PASTURE_BALES_NORTH: ReadonlyArray<PastureHayBaleDef> = [
  { x: PASTURE_MIN_X + PASTURE_BALE_INSET, z: PASTURE_MIN_Z + PASTURE_BALE_INSET, lift: 0, rot: 0 },
  { x: PASTURE_MIN_X + PASTURE_BALE_INSET, z: PASTURE_MIN_Z + PASTURE_BALE_INSET + 1.15, lift: 0, rot: 0 },
  { x: PASTURE_MIN_X + PASTURE_BALE_INSET, z: PASTURE_MIN_Z + PASTURE_BALE_INSET + 0.55, lift: 1.0, rot: 0.9 },
  { x: PASTURE_MAX_X - PASTURE_BALE_INSET, z: PASTURE_MIN_Z + PASTURE_BALE_INSET, lift: 0, rot: 0 },
  { x: PASTURE_MAX_X - PASTURE_BALE_INSET, z: PASTURE_MIN_Z + PASTURE_BALE_INSET + 1.15, lift: 0.08, rot: 0 },
  { x: PASTURE_MAX_X - PASTURE_BALE_INSET, z: PASTURE_MIN_Z + PASTURE_BALE_INSET + 0.55, lift: 1.0, rot: 0.8 },
];

/** Hay-bale stack tucked inside the south-west corner of the pasture. */
export const PASTURE_BALES_SOUTH: ReadonlyArray<PastureHayBaleDef> = [
  { x: PASTURE_MIN_X + PASTURE_BALE_INSET, z: PASTURE_SOUTH_Z - PASTURE_BALE_INSET, lift: 0, rot: 0.15 },
  { x: PASTURE_MIN_X + PASTURE_BALE_INSET + 1.15, z: PASTURE_SOUTH_Z - PASTURE_BALE_INSET, lift: 0, rot: -0.08 },
  { x: PASTURE_MIN_X + PASTURE_BALE_INSET + 0.55, z: PASTURE_SOUTH_Z - PASTURE_BALE_INSET, lift: 1.0, rot: 0.3 },
];

/** Water trough near the centre-north of the fenced meadow. */
export const PASTURE_MEADOW_TROUGH = { x: PASTURE.x + 2.2, z: PASTURE.z - 3.3 };
/** Second trough in the story-prop pass, kept clear of the east fence. */
export const PASTURE_STORY_TROUGH = {
  x: PASTURE_MAX_X - (PASTURE_PROP_CLEARANCE + 1.1),
  z: PASTURE.z + 4.4,
};
/** Open timber shelter along the north fence, clear of the rails. */
export const PASTURE_SHELTER = {
  x: PASTURE.x - 2.6,
  z: PASTURE_MIN_Z + PASTURE_PROP_CLEARANCE + 1.35,
};

/** Rotates a local building point into world space (matches Three.js Y rotation). */
export function localToWorld(originX: number, originZ: number, rotation: number, lx: number, lz: number): { x: number; z: number } {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return { x: originX + lx * cos + lz * sin, z: originZ - lx * sin + lz * cos };
}

export interface BuildingDef {
  id: 'forge' | 'tavern' | 'store' | 'bank';
  x: number;
  z: number;
  radius: number;
  rotation: number;
  /** Walk-in buildings hide their roof while the hero is inside. */
  enterable?: boolean;
  width?: number;
  depth?: number;
}

/**
 * Large walk-in village buildings (14 x 12) pulled tight around the compact
 * radius-10 cobblestone square, doors facing the campfire and well.
 */
export const VILLAGE_BUILDINGS: BuildingDef[] = [
  { id: 'bank', x: -14.81, z: 33.23, radius: 6.8, rotation: 0.889, enterable: true, width: 14, depth: 12 },
  { id: 'forge', x: 16, z: 32, radius: 6.8, rotation: -0.889, enterable: true, width: 14, depth: 12 },
  { id: 'tavern', x: -16, z: 58, radius: 6.8, rotation: 2.253, enterable: true, width: 14, depth: 12 },
  { id: 'store', x: 16, z: 58, radius: 6.8, rotation: -2.253, enterable: true, width: 14, depth: 12 },
];

export interface FactionBuildingDef {
  id: string;
  faction: 'dwarf' | 'ranger';
  kind: 'dwarfHall' | 'dwarfBank' | 'dwarfProvision' | 'dwarfWorkshop' | 'tavern' | 'crossroadsHall' | 'treehouse' | 'tent' | 'slayerTent' | 'rangerShed';
  x: number;
  z: number;
  radius: number;
  rotation: number;
  enterable?: boolean;
  width?: number;
  depth?: number;
}

/** Faction buildings. Every dwarven hall and the Fletching Lodge is enterable. */
export const FACTION_BUILDINGS: FactionBuildingDef[] = [
  // Four stone dwarven buildings flank the East dirt path, at least 6 units apart.
  { id: 'dwarf-hall', faction: 'dwarf', kind: 'dwarfHall', x: 82.8, z: 35, radius: 6.8, rotation: 0, enterable: true, width: 14, depth: 12 },
  { id: 'dwarf-vault', faction: 'dwarf', kind: 'dwarfBank', x: 124, z: 17, radius: 4.8, rotation: Math.atan2(8, 3), enterable: true, width: 10, depth: 8 },
  { id: 'dwarf-provision', faction: 'dwarf', kind: 'dwarfProvision', x: 92, z: 55.5, radius: 6.8, rotation: Math.PI, enterable: true, width: 14, depth: 12 },
  { id: 'dwarf-workshop', faction: 'dwarf', kind: 'dwarfWorkshop', x: 116, z: 51, radius: 6.2, rotation: -2.531, enterable: true, width: 13, depth: 11 },
  { id: 'ranger-treehouse-a', faction: 'ranger', kind: 'treehouse', x: -84, z: 36, radius: 2.1, rotation: 0.3 },
  { id: 'ranger-treehouse-b', faction: 'ranger', kind: 'treehouse', x: -88, z: 56, radius: 2.1, rotation: -0.4 },
  // Fletching & Leatherworking Lodge: 9 units south-west of the West Dirt Road
  // centreline, with its doorway facing north-east straight onto the road.
  // Front face sits 3.0 units from the road centreline (road edge 2.25), and the
  // shared 3.0-unit doorway apron bridges the remaining gap onto the road.
  { id: 'ranger-shed', faction: 'ranger', kind: 'rangerShed', x: -106.85, z: 50.54, radius: 3.4, rotation: 2.82, enterable: true, width: 14, depth: 12 },
  // Ranger teepee moved 4.5 units east off the old bank-booth footprint, clear of
  // the West Dirt Road on the grass clearing; doorway faces the camp.
  { id: 'ranger-tent', faction: 'ranger', kind: 'tent', x: -75.0, z: 50.3, radius: 1.8, rotation: -1.55 },
  { id: 'ranger-slayer-tent', faction: 'ranger', kind: 'slayerTent', x: -94, z: 55, radius: 1.7, rotation: -0.4 },
  // Regional roadside outposts: West Frontier and North-West Frontier.
  { id: 'trailhead-inn', faction: 'ranger', kind: 'tavern', x: -63, z: 40, radius: 8.2, rotation: Math.atan2(-4, 8), enterable: true, width: 14, depth: 12 },
  { id: 'waystation-hall', faction: 'ranger', kind: 'crossroadsHall', x: 22, z: -63, radius: 8.2, rotation: 0.425, enterable: true, width: 14, depth: 12 },
];

/** True when (x, z) lies inside a rotated village/faction building footprint plus margin. */
export function insideBuildingBounds(x: number, z: number, margin = 2.5): boolean {
  const check = (b: { x: number; z: number; rotation: number; radius: number; width?: number; depth?: number }): boolean => {
    const dx = x - b.x;
    const dz = z - b.z;
    const cos = Math.cos(b.rotation);
    const sin = Math.sin(b.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const halfW = (b.width ?? b.radius * 2) / 2 + margin;
    const halfD = (b.depth ?? b.radius * 2) / 2 + margin;
    return Math.abs(lx) <= halfW && Math.abs(lz) <= halfD;
  };
  for (const b of VILLAGE_BUILDINGS) if (check(b)) return true;
  for (const b of FACTION_BUILDINGS) if (check(b)) return true;
  return false;
}

/** True when (x, z) lies inside any enterable building interior footprint. */
export function isInsideEnterableBuilding(x: number, z: number, margin = 0): boolean {
  const check = (b: { x: number; z: number; rotation: number; radius: number; width?: number; depth?: number; enterable?: boolean }): boolean => {
    if (!b.enterable) return false;
    const dx = x - b.x;
    const dz = z - b.z;
    const cos = Math.cos(b.rotation);
    const sin = Math.sin(b.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    return Math.abs(lx) <= (b.width ?? b.radius * 2) / 2 + margin && Math.abs(lz) <= (b.depth ?? b.radius * 2) / 2 + margin;
  };
  for (const b of VILLAGE_BUILDINGS) if (check(b)) return true;
  for (const b of FACTION_BUILDINGS) if (check(b)) return true;
  return false;
}

/** World-space interior point of a village building, from local (lx, lz) offsets. */
export function villageInteriorPoint(id: BuildingDef['id'], lx: number, lz: number): { x: number; z: number } {
  const b = VILLAGE_BUILDINGS.find((entry) => entry.id === id)!;
  return localToWorld(b.x, b.z, b.rotation, lx, lz);
}

/** World-space interior point of a faction building, from local (lx, lz) offsets. */
export function factionInteriorPoint(id: string, lx: number, lz: number): { x: number; z: number } {
  const b = FACTION_BUILDINGS.find((entry) => entry.id === id)!;
  return localToWorld(b.x, b.z, b.rotation, lx, lz);
}

const BANK_POS = villageInteriorPoint('bank', 0, -2.4);
const FORGE_FURNACE_POS = villageInteriorPoint('forge', -3.6, -2.7);
const FORGE_ANVIL_POS = villageInteriorPoint('forge', 3.5, -2.7);
const TAVERN_HEARTH_POS = villageInteriorPoint('tavern', -3.7, -2.7);
const TAVERN_ALCHEMY_POS = villageInteriorPoint('tavern', 3.6, -2.9);
const TAVERN_QUESTS_POS = villageInteriorPoint('tavern', -1.7, -2.8);
const STORE_POS = villageInteriorPoint('store', 0, -3.75);
const FORGE_GARRICK_POS = villageInteriorPoint('forge', 0, -2.4);
const BANK_ROLAND_POS = villageInteriorPoint('bank', 1.6, 7.4);
const FORGE_HALL_SMELTER_POS = factionInteriorPoint('dwarf-hall', 0, -4.4);
const FORGE_HALL_ANVIL_POS = factionInteriorPoint('dwarf-hall', 4.2, 0.4);
const FORGE_HALL_THRAIN_POS = factionInteriorPoint('dwarf-hall', 4.2, -1.7);
const VAULT_DWARF_BANK_POS = factionInteriorPoint('dwarf-vault', 0, -1.9);
const PROVISION_DWARF_POS = factionInteriorPoint('dwarf-provision', 4.5, -4.2);
export const DWARF_COURTYARD = { x: 95, z: 36.4, width: 6.2, depth: 10.8 };
export const DWARF_STALL_POS = { x: 94.3, z: 34 };
export const DWARF_CAMPFIRE_POS = { x: 95.2, z: 39.4 };
const LODGE_FLETCHING_POS = factionInteriorPoint('ranger-shed', 0, -2.5);
const LODGE_MAREN_POS = factionInteriorPoint('ranger-shed', 2.4, -2.2);
// Sylvan Trailhead Outpost & Ashlands Crossroads Waystation stations.
const TRAILHEAD_HEARTH_POS = factionInteriorPoint('trailhead-inn', -3.7, -2.7);
const TRAILHEAD_KEEPER_POS = factionInteriorPoint('trailhead-inn', -1.7, -2.8);
const TRAILHEAD_FLETCHING_POS = { x: -54, z: 48 };
const TRAILHEAD_BANK_POS = { x: -76.5, z: 39.4 }; // Shifted 4.5 west on the north shoulder, clear of the inn wall and road edge.
const WAYSTATION_FURNACE_POS = factionInteriorPoint('waystation-hall', 0, -4.4);
const WAYSTATION_ANVIL_POS = factionInteriorPoint('waystation-hall', 4.2, 0.4);
const WAYSTATION_SMITH_POS = factionInteriorPoint('waystation-hall', 4.2, -1.7);
const WAYSTATION_CAMPFIRE_POS = { x: 13.5, z: -57 };
export const WAYSTATION_PULLOFF_POS = { x: 14.6, z: -55.1 };
export const WAYSTATION_HITCH_POS = { x: 15.2, z: -58.4 };
// Northern crossroads shrine just north of the North-Island Bridge: all five
// landmarks sit together on clear ground north of the road fork.
const SHRINE_ALTAR_POS = { x: 0.5, z: -50.5 };
const SHRINE_TRIAL_POS = { x: 12.75, z: -53.37 };
const SHRINE_ARCHIVIST_POS = { x: 9.5, z: -51.2 };
const SHRINE_RIFT_POS = { x: 10.8, z: -52 };
const SLAYER_VESPERA_POS = { x: -100, z: 23 };

export type StationKind =
  | 'campfire'
  | 'furnace'
  | 'anvil'
  | 'hearth'
  | 'alchemy'
  | 'store'
  | 'bounty'
  | 'mastery_vendor'
  | 'bank'
  | 'quests'
  | 'garrick'
  | 'roland'
  | 'maren'
  | 'farmer_barnaby'
  | 'spinning_wheel'
  | 'thrain'
  | 'guild_gate'
  | 'smelter'
  | 'dwarf_anvil'
  | 'quartermaster'
  | 'campfire_dwarf'
  | 'bank_dwarf'
  | 'dwarf_provisioner'
  | 'fletching'
  | 'slayer'
  | 'campfire_ranger'
  | 'campfire_trailhead'
  | 'campfire_waystation'
  | 'trailhead_hearth'
  | 'trailhead_keeper'
  | 'trailhead_fletching'
  | 'trailhead_bank'
  | 'waystation_furnace'
  | 'waystation_anvil'
  | 'waystation_smith'
  | 'astral_lyra'
  | 'fisherman_pike'
  | 'pike_campfire'
  | 'prospector_durnik'
  | 'iron_bank_chest'
  | 'shortcut_gate'
  | 'altar'
  | 'relic_altar'
  | 'archivist'
  | 'trial_obelisk'
  | 'rift_gate'
  | 'rift_return'
  | 'cyber_forge'
  | 'bank_terminal'
  | 'titanium_node'
  | 'aether_node'
  | 'core_node'
  | 'coal_node'
  | 'scrap_pile'
  | 'data_cache'
  | 'tech_vendor'
  | 'robot_bounty_board'
  | 'robot_trial_obelisk'
  | 'bunker_terminal'
  | 'robot_chest'
  | 'plasma_node'
  | 'overclocked_node'
  | DungeonEntranceStation
  | DungeonExitStation;

export type StationTab = 'hero' | RecipeStation | 'bounty' | 'slayer' | 'bank' | 'quests';

export interface StationDef {
  id: StationKind;
  name: string;
  eyebrow: string;
  description: string;
  verb: string;
  x: number;
  z: number;
  radius: number;
  anchorY: number;
  tab: StationTab;
  /** Recipe station used for proximity checks. */
  recipe?: RecipeStation;
}

export interface NamedNpcDef {
  station: StationKind;
  name: string;
  role: string;
  /** Height of the floating nameplate above the NPC's feet. */
  anchorY: number;
  /** Height of the floating quest status marker above the NPC's feet. */
  markerY: number;
  portraitColor: string;
  portraitAccent: string;
}

/** The twelve named NPCs with unique physical locations in Wayward Reach / The Iron Lattice. */
export const NAMED_NPCS: NamedNpcDef[] = [
  { station: 'quests', name: 'Mayor Aldric', role: 'Mayor of Emberwood', anchorY: 2.35, markerY: 3.1, portraitColor: '#3c5f86', portraitAccent: '#ffd46a' },
  { station: 'garrick', name: 'Garrick Ironhand', role: 'Blacksmith of Emberwood', anchorY: 2.3, markerY: 3.05, portraitColor: '#5b3a2a', portraitAccent: '#f2a45a' },
  { station: 'roland', name: 'Captain Roland', role: 'Captain of the Grand Bank Guard', anchorY: 2.3, markerY: 3.05, portraitColor: '#355a7a', portraitAccent: '#d9b25f' },
  { station: 'store', name: 'Merchant Pip', role: 'General & Outfitter Store', anchorY: 2.2, markerY: 2.95, portraitColor: '#3b7dd8', portraitAccent: '#ffd45e' },
  { station: 'mastery_vendor', name: 'Guildmaster Thorne', role: 'Lv 15+ Skill Guild Yard', anchorY: 2.3, markerY: 3.05, portraitColor: '#5b3fa0', portraitAccent: '#e6dcff' },
  { station: 'maren', name: 'Maren Swiftbow', role: 'Ranger Fletching Master', anchorY: 2.3, markerY: 3.05, portraitColor: '#2e7a4f', portraitAccent: '#8fe08a' },
  { station: 'bank', name: 'Master Banker Julian', role: 'Master Banker of Emberwood', anchorY: 2.25, markerY: 3.0, portraitColor: '#1f3556', portraitAccent: '#e0b84c' },
  { station: 'farmer_barnaby', name: 'Farmer Barnaby', role: 'Sunvale Homestead Wool Farmer', anchorY: 2.25, markerY: 3.0, portraitColor: '#8a6a3a', portraitAccent: '#f0d58a' },
  { station: 'slayer', name: 'Vespera', role: 'Slayer Master', anchorY: 2.45, markerY: 3.2, portraitColor: '#6b2f3a', portraitAccent: '#ffb0a0' },
  { station: 'thrain', name: 'Thrain Deepdelver', role: 'Dwarven Forge Master', anchorY: 2.1, markerY: 2.95, portraitColor: '#8a5a32', portraitAccent: '#ffcf8a' },
  { station: 'archivist', name: 'Archivist Vaelen', role: 'Scholar of the Iron Lattice', anchorY: 2.4, markerY: 3.15, portraitColor: '#5b3fa0', portraitAccent: '#c9a44a' },
  { station: 'tech_vendor', name: 'Unit K-9 "Kestrel"', role: 'Scrapyard Sanctuary Quartermaster', anchorY: 2.9, markerY: 3.75, portraitColor: '#2a6a7a', portraitAccent: '#7df3ff' },
  { station: 'dwarf_provisioner', name: 'Brakk Copperkettle', role: 'Dwarven Provisioner', anchorY: 2.1, markerY: 2.95, portraitColor: '#8a5a32', portraitAccent: '#f2c66a' },
  { station: 'bank_dwarf', name: 'Vault Keeper Borin', role: 'Dwarven Vault Bank Teller', anchorY: 2.0, markerY: 2.85, portraitColor: '#3d4c5c', portraitAccent: '#f2c65c' },
  { station: 'trailhead_keeper', name: 'Elinor Hearthwood', role: 'Forest Wayfarer Innkeeper & Provisioner', anchorY: 2.15, markerY: 2.95, portraitColor: '#3d6b4a', portraitAccent: '#f7e7c0' },
  { station: 'trailhead_bank', name: 'Tamsin Greenbough', role: 'Trailhead Ranger Bank Teller', anchorY: 2.05, markerY: 2.9, portraitColor: '#1f5a3f', portraitAccent: '#e7c46a' },
  { station: 'waystation_smith', name: 'Dagan Emberstoke', role: 'Crossroads Wayfarer Smith & Vendor', anchorY: 2.2, markerY: 3.0, portraitColor: '#3a2e24', portraitAccent: '#f97316' },
  { station: 'astral_lyra', name: 'Astral Wayfinder Lyra', role: 'Astral Wayfinder of Starfall Sanctuary', anchorY: 2.35, markerY: 3.1, portraitColor: '#3b3a7a', portraitAccent: '#c4b5fd' },
  { station: 'fisherman_pike', name: 'Old Fisherman Pike', role: 'Angler of Mistshore Pier', anchorY: 2.3, markerY: 3.05, portraitColor: '#2b5a66', portraitAccent: '#fbbf24' },
  { station: 'prospector_durnik', name: 'Prospector Durnik', role: 'Highland Deep-Vein Prospector', anchorY: 2.1, markerY: 2.95, portraitColor: '#5b4636', portraitAccent: '#f2c65c' },
];
export const NAMED_NPC_BY_STATION = new Map(NAMED_NPCS.map((npc) => [npc.station, npc]));
export function isNamedNpcStation(station: StationKind | string): boolean {
  return NAMED_NPC_BY_STATION.has(station as StationKind);
}

export const STATIONS: StationDef[] = [
  {
    id: 'campfire',
    name: 'Village Campfire',
    eyebrow: 'EMBERWOOD VILLAGE',
    description: 'Cook fish, Raw Beef and Raw Chicken over the fire. For stronger food, use the Stone Cooking Range at the Village Tavern.',
    verb: 'Use Village Campfire',
    x: CAMPFIRE.x,
    z: CAMPFIRE.z,
    radius: CAMPFIRE.radius,
    anchorY: 1.9,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'furnace',
    name: 'Smelting Furnace',
    eyebrow: 'BLACKSMITH ARMORY · SMELTING FURNACE',
    description: 'Smelt raw ore into Metal Bars. Bronze needs copper and tin. Iron, steel, mithril and runite bars also need flux.',
    verb: 'Use Smelting Furnace',
    x: FORGE_FURNACE_POS.x,
    z: FORGE_FURNACE_POS.z,
    radius: 1.0,
    anchorY: 2.15,
    tab: 'furnace',
    recipe: 'furnace',
  },
  {
    id: 'anvil',
    name: 'Smithing Anvil',
    eyebrow: 'BLACKSMITH ARMORY · SMITHING ANVIL',
    description: 'Forge Swords, Shields, Hatchets and Pickaxes from Bronze, Iron, Steel and Mithril bars.',
    verb: 'Smith at Smithing Anvil',
    x: FORGE_ANVIL_POS.x,
    z: FORGE_ANVIL_POS.z,
    radius: 0.9,
    anchorY: 1.75,
    tab: 'anvil',
    recipe: 'anvil',
  },
  {
    id: 'hearth',
    name: 'Stone Cooking Range',
    eyebrow: 'VILLAGE TAVERN & INN · STONE COOKING RANGE',
    description: 'Cook raw fish and meat, or roast Shrimp, Trout and Lobster for higher healing than outdoor campfires.',
    verb: 'Cook at Stone Cooking Range',
    x: TAVERN_HEARTH_POS.x,
    z: TAVERN_HEARTH_POS.z,
    radius: 1.0,
    anchorY: 1.85,
    tab: 'hearth',
    recipe: 'hearth',
  },
  {
    id: 'alchemy',
    name: 'Alchemy Table',
    eyebrow: 'VILLAGE TAVERN & INN · ALCHEMY TABLE',
    description: 'Brew temporary Speed and Strength Potions with Smithing Flux and raw ingredients.',
    verb: 'Brew at Alchemy Table',
    x: TAVERN_ALCHEMY_POS.x,
    z: TAVERN_ALCHEMY_POS.z,
    radius: 1.0,
    anchorY: 1.85,
    tab: 'alchemy',
    recipe: 'alchemy',
  },
  {
    id: 'store',
    name: 'Merchant Pip',
    eyebrow: 'GENERAL & OUTFITTER STORE · MERCHANT PIP',
    description: 'Merchant Pip stands behind the counter inside the General & Outfitter Store and stocks Fishing Rods, Hatchets, Pickaxes, Arrows and starter supplies.',
    verb: 'Talk to Merchant Pip',
    x: STORE_POS.x,
    z: STORE_POS.z,
    radius: 1.0,
    anchorY: 1.7,
    tab: 'store',
    recipe: 'store',
  },
  {
    id: 'bank',
    name: 'Master Banker Julian',
    eyebrow: 'GRAND BANK HALL · BANK VAULT BOOTHS',
    description: 'Deposit and withdraw items at the teller counter. Banked items are completely safe if you are defeated in the Wilderness.',
    verb: 'Open Bank Vault',
    x: BANK_POS.x,
    z: BANK_POS.z,
    radius: 1.0,
    anchorY: 1.6,
    tab: 'bank',
    recipe: 'bank',
  },
  {
    id: 'quests',
    name: 'Mayor Aldric',
    eyebrow: 'VILLAGE TAVERN & INN · MAYOR ALDRIC',
    description: 'Mayor Aldric stands beside the Stone Cooking Range inside the Village Tavern & Inn and hands out the Emberwood Frontier starter quests.',
    verb: 'Talk to Mayor Aldric',
    x: TAVERN_QUESTS_POS.x,
    z: TAVERN_QUESTS_POS.z,
    radius: 0.9,
    anchorY: 2.25,
    tab: 'quests',
  },
  {
    id: 'garrick',
    name: 'Garrick Ironhand',
    eyebrow: 'BLACKSMITH ARMORY · GARRICK IRONHAND',
    description: 'Garrick Ironhand stands between the Smelting Furnace and Smithing Anvil inside the Blacksmith Armory and teaches mining, smelting and smithing.',
    verb: 'Talk to Garrick Ironhand',
    x: FORGE_GARRICK_POS.x,
    z: FORGE_GARRICK_POS.z,
    radius: 0.9,
    anchorY: 2.25,
    tab: 'quests',
  },
  {
    id: 'roland',
    name: 'Captain Roland',
    eyebrow: 'GRAND BANK HALL · CAPTAIN ROLAND',
    description: 'Captain Roland stands just outside the entrance of the Grand Bank Hall and assigns the Vault & Vanguard quest.',
    verb: 'Talk to Captain Roland',
    x: BANK_ROLAND_POS.x,
    z: BANK_ROLAND_POS.z,
    radius: 0.9,
    anchorY: 2.25,
    tab: 'quests',
  },
  {
    id: 'bounty',
    name: 'Co-Op Bounty Board',
    eyebrow: 'CO-OP BOUNTY BOARD',
    description: 'Tracks every boss trophy and gathering milestone for the whole room.',
    verb: 'Read Co-Op Bounty Board',
    x: 7.5,
    z: 40.0,
    radius: 0.9,
    anchorY: 2.5,
    tab: 'bounty',
  },
  {
    id: 'guild_gate',
    name: 'Skill Guild Gate',
    eyebrow: 'SKILL GUILD YARD · LV 15+',
    description: 'Opens for heroes with Woodcutting Lv 15+ or Mining Lv 15+. Inside are dense yew trees and mithril veins.',
    verb: 'Inspect Skill Guild Gate',
    x: GUILD_YARD.gateX,
    z: GUILD_YARD.gateZ,
    radius: 1.25,
    anchorY: 2.1,
    tab: 'hero',
  },
  {
    id: 'mastery_vendor',
    name: 'Guildmaster Thorne',
    eyebrow: 'SKILL GUILD YARD · GUILDMASTER THORNE',
    description: 'Guildmaster Thorne stands inside the fenced Lv 15+ Skill Guild Yard and sells the Level 50 Mastery Skill Capes. Each cape has a distinct colour, trim and passive perk.',
    verb: 'Talk to Guildmaster Thorne',
    x: GUILD_YARD.x - 1,
    z: GUILD_YARD.gateZ,
    radius: 1.0,
    anchorY: 2.1,
    tab: 'mastery',
    recipe: 'mastery',
  },
  {
    id: 'smelter',
    name: 'Advanced Smeltery',
    eyebrow: 'DWARVEN FORGE HALL · SMELTERY',
    description: 'Dwarf double-batch smeltery. Smelt two bars in one action.',
    verb: 'Use Advanced Smeltery',
    x: FORGE_HALL_SMELTER_POS.x,
    z: FORGE_HALL_SMELTER_POS.z,
    radius: 1.1,
    anchorY: 3.0,
    tab: 'smelter',
    recipe: 'smelter',
  },
  {
    id: 'dwarf_anvil',
    name: 'Smithing Anvil',
    eyebrow: 'DWARVEN FORGE HALL · SMITHING ANVIL',
    description: 'Forge Swords, Shields, Hatchets and Pickaxes at the Dwarven Forge Hall anvil.',
    verb: 'Smith at Dwarf Anvil',
    x: FORGE_HALL_ANVIL_POS.x,
    z: FORGE_HALL_ANVIL_POS.z,
    radius: 0.9,
    anchorY: 1.75,
    tab: 'anvil',
    recipe: 'anvil',
  },
  {
    id: 'quartermaster',
    name: 'Dwarf Forge Vendor',
    eyebrow: 'HIGHLAND DWARF OUTPOST · COURTYARD VENDOR STALL',
    description: 'Forge Iron and Steel Shields to boost Guard and parry timing at the stone courtyard stall between the Dwarven Forge Hall and the Vault Bank. Claim Mining bounties for Gold Coins and bonus Mining XP.',
    verb: 'Talk to Dwarf Vendor',
    x: DWARF_STALL_POS.x,
    z: DWARF_STALL_POS.z,
    radius: 1.0,
    anchorY: 2.1,
    tab: 'quartermaster',
    recipe: 'quartermaster',
  },
  {
    id: 'dwarf_provisioner',
    name: 'Brakk Copperkettle',
    eyebrow: "MINER'S REST & PROVISION HALL · BRAKK COPPERKETTLE",
    description: "Brakk Copperkettle tends the hearth and provision shelves inside Miner's Rest & Provision Hall at the Highland Dwarf Outpost.",
    verb: 'Talk to Dwarven Provisioner',
    x: PROVISION_DWARF_POS.x,
    z: PROVISION_DWARF_POS.z,
    radius: 0.9,
    anchorY: 2.1,
    tab: 'store',
    recipe: 'store',
  },
  {
    id: 'bank_dwarf',
    name: 'Vault Keeper Borin',
    eyebrow: 'HIGHLAND DWARF OUTPOST · DWARVEN VAULT BANK',
    description: 'Dwarven bank teller behind the iron teller counter inside the Vault Bank. Deposit and withdraw items safely before you enter the Wilderness.',
    verb: 'Open Bank Vault',
    x: VAULT_DWARF_BANK_POS.x,
    z: VAULT_DWARF_BANK_POS.z,
    radius: 1.0,
    anchorY: 1.9,
    tab: 'bank',
    recipe: 'bank',
  },
  {
    id: 'campfire_dwarf',
    name: 'Settlement Campfire',
    eyebrow: 'HIGHLAND DWARF OUTPOST · SETTLEMENT SQUARE',
    description: 'Cook raw fish over the lit campfire in the center of the Highland Dwarf Outpost square. Works the same as every other campfire.',
    verb: 'Use Settlement Campfire',
    x: DWARF_CAMPFIRE_POS.x,
    z: DWARF_CAMPFIRE_POS.z,
    radius: 1.0,
    anchorY: 1.9,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'fletching',
    name: 'Fletching & Leather Bench',
    eyebrow: 'SYLVAN RANGER CAMP · FLETCHING & LEATHERWORKING LODGE',
    description: 'Fletch bows from logs, carve Arrows with Logs & Feathers, and stitch Cowhide into Leather Armor at the Fletching & Leatherworking Lodge.',
    verb: 'Use Fletching & Leather Bench',
    x: LODGE_FLETCHING_POS.x,
    z: LODGE_FLETCHING_POS.z,
    radius: 1.0,
    anchorY: 1.8,
    tab: 'fletching',
    recipe: 'fletching',
  },
  {
    id: 'maren',
    name: 'Maren Swiftbow',
    eyebrow: 'FLETCHING & LEATHERWORKING LODGE · MAREN SWIFTBOW',
    description: 'Maren Swiftbow stands beside the Fletching Bench inside the Fletching & Leatherworking Lodge at Sylvan Ranger Camp and assigns Hides, Feathers & Fletching.',
    verb: 'Talk to Maren Swiftbow',
    x: LODGE_MAREN_POS.x,
    z: LODGE_MAREN_POS.z,
    radius: 0.9,
    anchorY: 2.3,
    tab: 'quests',
  },
  {
    id: 'thrain',
    name: 'Thrain Deepdelver',
    eyebrow: 'DWARVEN FORGE HALL · THRAIN DEEPDELVER',
    description: 'Thrain Deepdelver stands beside the Heavy Forging Anvil and Water Quenching Trough inside the Dwarven Forge Hall at Highland Dwarf Outpost.',
    verb: 'Talk to Thrain Deepdelver',
    x: FORGE_HALL_THRAIN_POS.x,
    z: FORGE_HALL_THRAIN_POS.z,
    radius: 0.9,
    anchorY: 2.1,
    tab: 'hero',
  },
  {
    id: 'slayer',
    name: 'Vespera',
    eyebrow: 'WHISPERING WOODS · EASTERN EDGE',
    description: 'Vespera stands on the eastern edge of Whispering Woods near the Moss Giant clearing. Slayer Tasks unlock after Vault & Vanguard.',
    verb: 'Talk to Vespera',
    x: SLAYER_VESPERA_POS.x,
    z: SLAYER_VESPERA_POS.z,
    radius: 0.9,
    anchorY: 2.35,
    tab: 'slayer',
  },
  {
    id: 'campfire_ranger',
    name: 'Ranger Campfire',
    eyebrow: 'SYLVAN RANGER CAMP',
    description: 'Cook raw fish over the fire. Works the same as every other campfire.',
    verb: 'Use Ranger Campfire',
    x: -92,
    z: 51,
    radius: 1.0,
    anchorY: 1.6,
    tab: 'campfire',
    recipe: 'campfire',
  },
  // ── Regional roadside outposts ──
  {
    id: 'trailhead_hearth',
    name: 'Forest Wayfarer Cooking Range',
    eyebrow: 'SYLVAN TRAILHEAD OUTPOST · FOREST WAYFARER INN',
    description: 'Warm stone cooking range inside the Forest Wayfarer Inn. Cook fish and meat, and rest by the hearth to heal out of combat.',
    verb: 'Cook at Wayfarer Cooking Range',
    x: TRAILHEAD_HEARTH_POS.x,
    z: TRAILHEAD_HEARTH_POS.z,
    radius: 1.0,
    anchorY: 1.85,
    tab: 'hearth',
    recipe: 'hearth',
  },
  {
    id: 'trailhead_keeper',
    name: 'Elinor Hearthwood',
    eyebrow: 'SYLVAN TRAILHEAD OUTPOST · FOREST WAYFARER INN',
    description: 'Elinor Hearthwood keeps the Forest Wayfarer Inn and provision counter beside the warm cooking range at Sylvan Trailhead Outpost.',
    verb: 'Talk to Elinor Hearthwood',
    x: TRAILHEAD_KEEPER_POS.x,
    z: TRAILHEAD_KEEPER_POS.z,
    radius: 1.0,
    anchorY: 2.0,
    tab: 'store',
    recipe: 'store',
  },
  {
    id: 'trailhead_fletching',
    name: 'Fletching & Repair Workbench',
    eyebrow: 'SYLVAN TRAILHEAD OUTPOST · OUTDOOR WORKBENCH',
    description: 'Fletch bows, carve Arrows and repair your gear at the outdoor Fletching & Repair Workbench flanking the Forest Wayfarer Inn.',
    verb: 'Use Fletching & Repair Workbench',
    x: TRAILHEAD_FLETCHING_POS.x,
    z: TRAILHEAD_FLETCHING_POS.z,
    radius: 1.15,
    anchorY: 1.9,
    tab: 'fletching',
    recipe: 'fletching',
  },
  {
    id: 'trailhead_bank',
    name: 'Tamsin Greenbough',
    eyebrow: 'SYLVAN TRAILHEAD OUTPOST · RANGER BANK BOOTH',
    description: 'Open-air ranger bank booth off the West Road beside the Forest Wayfarer Inn. Deposit and withdraw items safely at Sylvan Trailhead Outpost.',
    verb: 'Open Bank Vault',
    x: TRAILHEAD_BANK_POS.x,
    z: TRAILHEAD_BANK_POS.z,
    radius: 1.15,
    anchorY: 2.0,
    tab: 'bank',
    recipe: 'bank',
  },
  {
    id: 'waystation_furnace',
    name: 'Waystation Smelting Furnace',
    eyebrow: 'ASHLANDS CROSSROADS WAYSTATION · SMELTING FURNACE',
    description: 'Smelt raw ore into metal bars at the stone smelting furnace inside the Crossroads Smithy & Rest Hall.',
    verb: 'Use Waystation Smelting Furnace',
    x: WAYSTATION_FURNACE_POS.x,
    z: WAYSTATION_FURNACE_POS.z,
    radius: 1.1,
    anchorY: 3.0,
    tab: 'furnace',
    recipe: 'furnace',
  },
  {
    id: 'waystation_anvil',
    name: 'Waystation Forging Anvil',
    eyebrow: 'ASHLANDS CROSSROADS WAYSTATION · FORGING ANVIL',
    description: 'Forge swords, shields, hatchets and pickaxes at the forging anvil inside the Crossroads Smithy & Rest Hall.',
    verb: 'Smith at Waystation Anvil',
    x: WAYSTATION_ANVIL_POS.x,
    z: WAYSTATION_ANVIL_POS.z,
    radius: 0.95,
    anchorY: 1.75,
    tab: 'anvil',
    recipe: 'anvil',
  },
  {
    id: 'waystation_smith',
    name: 'Dagan Emberstoke',
    eyebrow: 'ASHLANDS CROSSROADS WAYSTATION · WAYFARER SMITH',
    description: 'Dagan Emberstoke tends the smelting furnace, forging anvil and supply shelves inside the Crossroads Smithy & Rest Hall.',
    verb: 'Talk to Dagan Emberstoke',
    x: WAYSTATION_SMITH_POS.x,
    z: WAYSTATION_SMITH_POS.z,
    radius: 1.0,
    anchorY: 2.15,
    tab: 'store',
    recipe: 'store',
  },
  {
    id: 'campfire_waystation',
    name: 'Ashlands Roadside Campfire',
    eyebrow: 'ASHLANDS CROSSROADS WAYSTATION · GRAVEL PULL-OFF',
    description: 'Lit roadside campfire on the gravel pull-off beside the northern road. Cook fish and meat, and rest to heal out of combat.',
    verb: 'Use Roadside Campfire',
    x: WAYSTATION_CAMPFIRE_POS.x,
    z: WAYSTATION_CAMPFIRE_POS.z,
    radius: 1.0,
    anchorY: 1.9,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'shortcut_gate',
    name: 'Quest Shortcut Gate',
    eyebrow: 'GOBLIN OUTPOST · QUEST SHORTCUT GATE',
    description: 'Complete the Goblin Menace mini-quest to unlock a fast shortcut from the Goblin Outpost to the Scorched Summit.',
    verb: 'Use Quest Shortcut Gate',
    x: SHORTCUT_GATE.x,
    z: SHORTCUT_GATE.z,
    radius: 1.2,
    anchorY: 2.4,
    tab: 'hero',
  },
  {
    id: 'altar',
    name: 'Prayer Altar',
    eyebrow: 'CENTRAL MEADOW · PRAYER ALTAR',
    description: 'Pray at the old stone altar to restore stamina and gain a Prayer buff (+25% damage for 60 seconds).',
    verb: 'Pray at Prayer Altar',
    x: SHRINE_ALTAR_POS.x,
    z: SHRINE_ALTAR_POS.z,
    radius: 1.35,
    anchorY: 1.75,
    tab: 'hero',
  },
  {
    id: 'relic_altar',
    name: 'Quest Relic Altar',
    eyebrow: 'SHADOW CRYPT · QUEST RELIC ALTAR',
    description: 'An old stone altar that still hums with the relics of the crypt. Its glow lights the way to the Swamp Lich.',
    verb: 'Inspect Quest Relic Altar',
    x: 2188,
    z: 2,
    radius: 1.1,
    anchorY: 1.8,
    tab: 'hero',
  },
  // ── North crossroads: Archivist, Trial Obelisk and Dimensional Rift Gate ──
  {
    id: 'archivist',
    name: 'Archivist Vaelen',
    eyebrow: 'CENTRAL STONE RUINS · ARCHIVIST VAELEN',
    description: 'Archivist Vaelen stands directly beside the inactive Dimensional Rift Pedestal at the Central Stone Ruins & Prayer Altar. Starts the five-quest Awakening of the Iron Lattice chain for Combat Lv 8+.',
    verb: 'Talk to Archivist Vaelen',
    x: SHRINE_ARCHIVIST_POS.x,
    z: SHRINE_ARCHIVIST_POS.z,
    radius: 1.0,
    anchorY: 2.35,
    tab: 'quests',
  },
  {
    id: 'trial_obelisk',
    name: 'Trial Obelisk',
    eyebrow: 'NORTH CROSSROADS · TRIAL OBELISK',
    description: 'Starts the 5-Floor Co-Op Aether Gauntlet. Each floor charges up as the room defeats robot enemies in The Iron Lattice.',
    verb: 'Touch Trial Obelisk',
    x: SHRINE_TRIAL_POS.x,
    z: SHRINE_TRIAL_POS.z,
    radius: 0.85,
    anchorY: 2.75,
    tab: 'hero',
  },
  {
    id: 'rift_gate',
    name: 'Dimensional Rift Gate',
    eyebrow: 'STONE RUINS · DIMENSIONAL RIFT PEDESTAL',
    description: 'An inactive Dimensional Rift Pedestal until Opening the Conduit (Quest 9) is completed. Place the Rift Beacon here to open a permanent two-way portal to The Iron Lattice.',
    verb: 'Use Dimensional Rift Pedestal',
    x: SHRINE_RIFT_POS.x,
    z: SHRINE_RIFT_POS.z,
    radius: 1.7,
    anchorY: 3.0,
    tab: 'hero',
  },
  // ── The Iron Lattice robot stations (Scrapyard Sanctuary + four biomes) ──
  {
    id: 'rift_return',
    name: 'Rift Portal (Return)',
    eyebrow: 'SCRAPYARD SANCTUARY · DIMENSIONAL RIFT GATE',
    description: 'Step through the purple Dimensional Rift Gate to return to the Stone Ruins in Emberwood.',
    verb: 'Return to Emberwood',
    x: ROBOT_LAYOUT.returnPortal.x,
    z: ROBOT_LAYOUT.returnPortal.z,
    radius: ROBOT_LAYOUT.returnPortal.radius,
    anchorY: 2.7,
    tab: 'hero',
  },
  {
    id: 'cyber_forge',
    name: 'Cyber-Forge',
    eyebrow: 'SCRAPYARD SANCTUARY · CYBER-FORGE',
    description: 'Smelt Titanium Ore into Titanium Bars, forge full Titanium armor, weapons, hatchets and pickaxes, craft hybrid cross-world gear (Plasma Blade, Deflector Shield, Thruster Dash Boots, Auto-Harvester Drone, Resonance Capacitor and Rift Beacon), and spend Weapon Awakening Crystals (+1 to +3) here.',
    verb: 'Use Cyber-Forge',
    x: ROBOT_LAYOUT.cyberForge.x,
    z: ROBOT_LAYOUT.cyberForge.z,
    radius: ROBOT_LAYOUT.cyberForge.radius,
    anchorY: 2.5,
    tab: 'cyber',
    recipe: 'cyber',
  },
  {
    id: 'bank_terminal',
    name: 'Bank Terminal',
    eyebrow: 'SCRAPYARD SANCTUARY · BANK TERMINAL',
    description: 'Deposit and withdraw items at the sanctuary Bank Terminal. Banked items are safe anywhere.',
    verb: 'Use Bank Terminal',
    x: ROBOT_LAYOUT.bank.x,
    z: ROBOT_LAYOUT.bank.z,
    radius: ROBOT_LAYOUT.bank.radius,
    anchorY: 2.0,
    tab: 'bank',
  },
  {
    id: 'tech_vendor',
    name: 'Unit K-9 "Kestrel"',
    eyebrow: 'SCRAPYARD SANCTUARY · UNIT K-9 "KESTREL"',
    description: 'Unit K-9 "Kestrel" stands in Scrapyard Sanctuary next to the Cyber-Forge and Return Rift Gate, gives the Act III quests and trades Iron Lattice supplies for Gold Coins.',
    verb: 'Talk to Unit K-9 "Kestrel"',
    x: ROBOT_LAYOUT.techVendor.x,
    z: ROBOT_LAYOUT.techVendor.z,
    radius: ROBOT_LAYOUT.techVendor.radius,
    anchorY: 2.2,
    tab: 'tech',
  },
  {
    id: 'robot_bounty_board',
    name: 'Bounty Board',
    eyebrow: 'SCRAPYARD SANCTUARY · BOUNTY BOARD',
    description: 'Claim Bounty Board milestones for Gold Coins and unlock Renown and Heroic capes.',
    verb: 'Read Bounty Board',
    x: ROBOT_LAYOUT.bountyBoard.x,
    z: ROBOT_LAYOUT.bountyBoard.z,
    radius: ROBOT_LAYOUT.bountyBoard.radius,
    anchorY: 2.1,
    tab: 'bounty',
  },
  {
    id: 'robot_trial_obelisk',
    name: 'Trial Obelisk',
    eyebrow: 'SCRAPYARD SANCTUARY · TRIAL OBELISK',
    description: 'Starts the 5-Floor Co-Op Aether Gauntlet. Each floor charges up as the room defeats robot enemies in The Iron Lattice.',
    verb: 'Touch Trial Obelisk',
    x: ROBOT_LAYOUT.trialObelisk.x,
    z: ROBOT_LAYOUT.trialObelisk.z,
    radius: ROBOT_LAYOUT.trialObelisk.radius,
    anchorY: 2.75,
    tab: 'hero',
  },
  {
    id: 'bunker_terminal',
    name: 'Derelict Bunker Terminal',
    eyebrow: 'RUST WASTES · DERELICT BUNKER',
    description: 'Side-quest terminal beside the Derelict Bunker cave entrance. Claim Robot World side quests here.',
    verb: 'Use Bunker Terminal',
    x: ROBOT_LAYOUT.bunker.x + 2.3,
    z: ROBOT_LAYOUT.bunker.z + 2.1,
    radius: 1.1,
    anchorY: 2.1,
    tab: 'quests',
  },
  // Frontier side-quest stations.
  {
    id: 'astral_lyra',
    name: 'Astral Wayfinder Lyra',
    eyebrow: 'STARFALL SANCTUARY · NORTHERN RIDGE',
    description: 'Astral Wayfinder Lyra watches the stars above Starfall Sanctuary and needs help recovering Fallen Star-Shards along the north ridge.',
    verb: 'Talk to Astral Wayfinder Lyra',
    x: STARFALL_SANCTUARY.x - 3.2,
    z: STARFALL_SANCTUARY.z - 3.0,
    radius: 0.95,
    anchorY: 2.3,
    tab: 'quests',
  },
  {
    id: 'fisherman_pike',
    name: 'Old Fisherman Pike',
    eyebrow: 'MISTSHORE PIER · ANGLER’S COVE',
    description: 'Old Fisherman Pike tends Mistshore Pier and challenges anglers to catch and cook a fresh haul on his beach fire.',
    verb: 'Talk to Old Fisherman Pike',
    x: MISTSHORE_PIER.x,
    z: MISTSHORE_PIER.z - 1.0,
    radius: 0.95,
    anchorY: 2.3,
    tab: 'quests',
  },
  {
    id: 'pike_campfire',
    name: "Pike's Beach Campfire",
    eyebrow: 'MISTSHORE PIER · BEACH CAMPFIRE',
    description: 'Cook your fresh Mistshore catch over Pike’s beach campfire.',
    verb: 'Cook at Beach Campfire',
    x: MISTSHORE_CAMPFIRE.x,
    z: MISTSHORE_CAMPFIRE.z,
    radius: 1.2,
    anchorY: 1.9,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'prospector_durnik',
    name: 'Prospector Durnik',
    eyebrow: 'HIGHLAND DEEP-VEIN TERRACES · PROSPECTOR’S CAMP',
    description: 'Prospector Durnik surveys the rich Coal, Mithril and Runite seams on the upper terraces north of Ironridge Quarry.',
    verb: 'Talk to Prospector Durnik',
    x: HIGHLAND_TERRACES.x - 2.0,
    z: HIGHLAND_TERRACES.z - 2.0,
    radius: 0.95,
    anchorY: 2.05,
    tab: 'quests',
  },
  {
    id: 'iron_bank_chest',
    name: 'Iron Bank Deposit Chest',
    eyebrow: 'HIGHLAND DEEP-VEIN TERRACES · IRON BANK',
    description: 'Opens the Iron Bank Vault right at the Highland prospecting camp so miners can bank heavy ore locally.',
    verb: 'Open Iron Bank Deposit Chest',
    x: HIGHLAND_TERRACES.x + 2.0,
    z: HIGHLAND_TERRACES.z,
    radius: 1.15,
    anchorY: 1.5,
    tab: 'bank',
  },
  ...ROBOT_LAYOUT.titaniumNodes.map((pos): StationDef => ({
    id: 'titanium_node', name: 'Titanium Vein', eyebrow: 'SILICON CANYON · TITANIUM VEIN',
    description: 'Mine Titanium Ore with Mining Lv 22+.', verb: 'Mine Titanium Ore',
    x: pos.x, z: pos.z, radius: 1.65, anchorY: 1.75, tab: 'hero',
  })),
  ...ROBOT_LAYOUT.coalNodes.map((pos): StationDef => ({
    id: 'coal_node', name: 'Coal Vein', eyebrow: 'SILICON CANYON · COAL VEIN',
    description: 'Mine Coal with Mining Lv 22+. Used by the Cyber-Forge.', verb: 'Mine Coal',
    x: pos.x, z: pos.z, radius: 1.65, anchorY: 1.65, tab: 'hero',
  })),
  ...ROBOT_LAYOUT.scrapPiles.map((pos): StationDef => ({
    id: 'scrap_pile', name: 'Scrap Pile', eyebrow: 'RUST WASTES · SCRAP PILE',
    description: 'Salvage Copper Coils, Gears and Circuit Boards from the scrap piles.', verb: 'Salvage Scrap Pile',
    x: pos.x, z: pos.z, radius: 1.65, anchorY: 1.5, tab: 'hero',
  })),
  ...ROBOT_LAYOUT.dataCaches.map((pos): StationDef => ({
    id: 'data_cache', name: 'Quest Data-Cache', eyebrow: 'SILICON CANYON · QUEST DATA-CACHE',
    description: 'Recover quest data-caches for the Derelict Bunker side quests.', verb: 'Recover Data-Cache',
    x: pos.x, z: pos.z, radius: 1.45, anchorY: 1.55, tab: 'hero',
  })),
  ...ROBOT_LAYOUT.aetherNodes.map((pos): StationDef => ({
    id: 'aether_node', name: 'Aether Crystal Cluster', eyebrow: 'AETHER CRYSTAL GROVE · AETHER CRYSTAL',
    description: 'Mine Aether Crystals with Mining Lv 26+.', verb: 'Mine Aether Crystal',
    x: pos.x, z: pos.z, radius: 1.65, anchorY: 1.85, tab: 'hero',
  })),
  ...ROBOT_LAYOUT.coreNodes.map((pos): StationDef => ({
    id: 'core_node', name: 'Overclocked Core Node', eyebrow: 'REACTOR CITADEL · OVERCLOCKED CORE',
    description: 'Mine Overclocked Cores with Mining Lv 30+.', verb: 'Mine Overclocked Core',
    x: pos.x, z: pos.z, radius: 1.65, anchorY: 1.85, tab: 'hero',
  })),
  ...DUNGEON_DEFS.flatMap((dungeon): StationDef[] => {
    const robotDungeon = dungeon.world === 'robot';
    const exitPortal = dungeonUsesExitPortal(dungeon);
    const extra: StationDef[] = [];
    if (robotDungeon) {
      for (const feature of dungeon.mapFeatures) {
        if (feature.kind === 'chest') {
          extra.push({
            id: 'robot_chest',
            name: dungeon.id === 'robotCoreVault' ? 'Vault Cache' : dungeon.id === 'robotBunker' ? 'Repair Cache' : 'Pipe Cache',
            eyebrow: `${dungeon.name.toUpperCase()} · CACHE`,
            description: dungeon.id === 'robotCoreVault'
              ? 'Open for Overclocked Cores, Gold Coins and Weapon Awakening Crystals (+1 to +3).'
              : dungeon.id === 'robotBunker'
                ? 'Open for rare Titanium Ore, Scrap and Gold Coins.'
                : 'Open for Plasma Crystals, Aether Shards and Gold Coins.',
            verb: 'Open Cache',
            x: dungeon.originX + feature.x,
            z: feature.z,
            radius: 1.7,
            anchorY: 1.5,
            tab: 'hero',
          });
        } else if (feature.kind === 'plasma_vein') {
          extra.push({
            id: 'plasma_node',
            name: 'Plasma Crystal Vein',
            eyebrow: `${dungeon.name.toUpperCase()} · PLASMA CRYSTAL`,
            description: 'Mine Plasma Crystals with Mining Lv 26+.',
            verb: 'Mine Plasma Crystal',
            x: dungeon.originX + feature.x,
            z: feature.z,
            radius: 1.7,
            anchorY: 1.8,
            tab: 'hero',
          });
        } else if (feature.kind === 'core_vein') {
          extra.push({
            id: 'overclocked_node',
            name: 'Overclocked Core Vein',
            eyebrow: `${dungeon.name.toUpperCase()} · OVERCLOCKED CORE`,
            description: 'Mine Overclocked Cores with Mining Lv 30+.',
            verb: 'Mine Overclocked Core',
            x: dungeon.originX + feature.x,
            z: feature.z,
            radius: 1.7,
            anchorY: 1.85,
            tab: 'hero',
          });
        }
      }
    }
    return [
      {
        id: dungeon.entranceStation,
        name: dungeon.name,
        eyebrow: robotDungeon ? `IRON LATTICE · ${dungeon.id === 'robotCoreVault' ? 'REACTOR CITADEL' : dungeon.id === 'robotBunker' ? 'RUST WASTES' : 'SILICON CANYON'}` : dungeon.id === 'dragonsCaldera' ? 'VOLCANIC PORTAL · CO-OP RAID' : 'CAVE ENTRANCE · INSTANCED DUNGEON',
        description: dungeon.subtitle,
        verb: robotDungeon ? `Choose Normal or Heroic: ${dungeon.name}` : dungeon.id === 'dragonsCaldera' ? `Enter Portal: ${dungeon.name}` : `Enter ${dungeon.name}`,
        x: dungeon.entrance.x,
        z: dungeon.entrance.z,
        radius: 1.9,
        anchorY: 2.7,
        tab: 'hero',
      },
      {
        id: dungeon.exitStation,
        name: exitPortal ? 'Exit Portal' : 'Exit Ladder',
        eyebrow: `${dungeon.name.toUpperCase()} · EXIT`,
        description: robotDungeon ? 'Return to The Iron Lattice outside the dungeon.' : 'Return to the surface outside the dungeon.',
        verb: exitPortal ? 'Step through Exit Portal' : 'Climb Exit Ladder',
        x: dungeon.exit.x,
        z: dungeon.exit.z,
        radius: 1.2,
        anchorY: 2.0,
        tab: 'hero',
      },
      ...extra,
    ];
  }),
];

export const VILLAGE_STATION_IDS = new Set<StationKind>([
  'campfire',
  'furnace',
  'anvil',
  'hearth',
  'alchemy',
  'store',
  'bounty',
  'bank',
  'quests',
  'garrick',
  'roland',
]);

export const GATE_STATION_IDS = new Set<StationKind>(['guild_gate', 'shortcut_gate']);

export const DUNGEON_STATION_IDS = new Set<string>([
  'relic_altar',
  ...DUNGEON_DEFS.flatMap((dungeon) => [dungeon.entranceStation, dungeon.exitStation]),
]);

export interface FishingSpotDef {
  id: string;
  fish: FishKind;
  x: number;
  z: number;
  /** Dock/ripple facing angle toward the shore. */
  facing: number;
  dock: boolean;
}

/** Fishing spots in the Fishing Pond, the winding river and the Murkwater Fen lake. */
export const FISHING_SPOTS: FishingSpotDef[] = [
  // South-West Fishing Lake (-65, 118, radius 26): east pier + west Mistshore Pier.
  { id: 'fish-pond-shrimp', fish: 'shrimp', x: -41.5, z: 113.5, facing: -1.6, dock: true },
  { id: 'fish-pond-trout', fish: 'trout', x: -62.0, z: 106.0, facing: 0.4, dock: false },
  { id: 'fish-pond-lobster', fish: 'lobster', x: -80.0, z: 126.0, facing: 1.9, dock: false },
  { id: 'fish-pond-salmon', fish: 'salmon', x: -52.0, z: 112.0, facing: 2.4, dock: false },
  // Mistshore Pier high-yield Trout, Salmon & Lobster water.
  { id: 'fish-mistshore-lobster', fish: 'lobster', x: -89.5, z: 120.0, facing: -1.7, dock: true },
  { id: 'fish-mistshore-trout', fish: 'trout', x: -87.0, z: 115.0, facing: -1.2, dock: false },
  { id: 'fish-mistshore-salmon', fish: 'salmon', x: -86.5, z: 123.5, facing: -2.0, dock: false },
  // Forking river delta.
  { id: 'fish-trout-1', fish: 'trout', x: -50.0, z: 16.0, facing: -1.5, dock: false },
  { id: 'fish-shrimp-1', fish: 'shrimp', x: 15.0, z: 22.0, facing: 1.6, dock: false },
  // Murkwater Fen lake spots.
  { id: 'fish-lobster-1', fish: 'lobster', x: 120.0, z: 114.0, facing: 1.43, dock: true },
  { id: 'fish-lobster-2', fish: 'lobster', x: 132.0, z: 112.0, facing: 1.83, dock: false },
];

export const COBBLE_SPOKES: Array<Array<[number, number]>> = [
  [[0, 45], [-9.2, 39.4]],
  [[0, 45], [9.2, 39.4]],
  [[0, 45], [-9.2, 50.6]],
  [[0, 45], [9.2, 50.6]],
  [[0, 45], [-9.5, 45]],
  [[0, 45], [9.5, 45]],
  [[0, 45], [0, 36.5]],
  [[0, 45], [0, 53.5]],
];

export type EnemyKind = 'spider' | 'rockCrab' | 'goblinScout' | 'goblinBrute' | 'skeleton' | 'darkKnight' | 'watchtowerSkeleton' | 'ironridgeGolem' | 'scoutDrone' | 'dormantMech' | 'cyberHound' | 'shieldBot' | 'assaultMech' | 'eliteAssaultMech' | 'laserDrone' | 'defenseTurret';

export interface EnemyDef {
  name: string;
  maxHp: number;
  damage: number;
  speed: number;
  scale: number;
  killXp: number;
  respawn: number;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  spider: { name: 'Giant Spider', maxHp: 12, damage: 10, speed: 2.75, scale: 1.12, killXp: 26, respawn: 11 },
  rockCrab: { name: 'Rock Crab', maxHp: 18, damage: 12, speed: 1.75, scale: 1.08, killXp: 34, respawn: 13 },
  goblinScout: { name: 'Goblin Scout', maxHp: 16, damage: 12, speed: 2.9, scale: 0.95, killXp: 32, respawn: 10 },
  goblinBrute: { name: 'Goblin Brute', maxHp: 30, damage: 19, speed: 2.15, scale: 1.22, killXp: 52, respawn: 14 },
  skeleton: { name: 'Skeleton', maxHp: 22, damage: 15, speed: 2.35, scale: 1.02, killXp: 44, respawn: 12 },
  darkKnight: { name: 'Dark Knight', maxHp: 38, damage: 22, speed: 2.45, scale: 1.12, killXp: 68, respawn: 15 },
  watchtowerSkeleton: { name: 'Watchtower Skeleton', maxHp: 36, damage: 18, speed: 2.35, scale: 1.04, killXp: 72, respawn: 12 },
  ironridgeGolem: { name: 'Ironridge Rock Golem', maxHp: 74, damage: 25, speed: 1.65, scale: 1.35, killXp: 118, respawn: 18 },
  scoutDrone: { name: 'Scout Drone', maxHp: 26, damage: 10, speed: 2.35, scale: 1.0, killXp: 38, respawn: 20 },
  dormantMech: { name: 'Dormant Mech', maxHp: 75, damage: 18, speed: 1.85, scale: 1.35, killXp: 90, respawn: 30 },
  cyberHound: { name: 'Cyber Hound', maxHp: 42, damage: 16, speed: 3.35, scale: 1.1, killXp: 70, respawn: 12 },
  shieldBot: { name: 'Shield Bot', maxHp: 60, damage: 20, speed: 2.0, scale: 1.2, killXp: 95, respawn: 14 },
  assaultMech: { name: 'Assault Mech', maxHp: 110, damage: 28, speed: 2.2, scale: 1.5, killXp: 150, respawn: 18 },
  eliteAssaultMech: { name: 'Elite Assault Mech', maxHp: 220, damage: 36, speed: 2.3, scale: 1.68, killXp: 260, respawn: 22 },
  laserDrone: { name: 'Laser Drone', maxHp: 58, damage: 20, speed: 2.9, scale: 1.15, killXp: 115, respawn: 13 },
  defenseTurret: { name: 'Defense Turret', maxHp: 95, damage: 20, speed: 0.05, scale: 1.35, killXp: 105, respawn: 16 },
};

export interface EnemySpawnDef {
  type: EnemyKind;
  home: { x: number; z: number };
  patrol: Array<{ x: number; z: number }>;
  zone: ZoneId;
  leash: number;
}

export const ENEMY_SPAWNS: EnemySpawnDef[] = [
  // Whispering Woods.
  { type: 'spider', home: { x: -120, z: 30 }, patrol: [{ x: -116, z: 34 }, { x: -124, z: 34 }, { x: -124, z: 26 }, { x: -116, z: 26 }], zone: 'woods', leash: 12 },
  { type: 'spider', home: { x: -140, z: 12 }, patrol: [{ x: -136, z: 16 }, { x: -144, z: 16 }, { x: -144, z: 8 }, { x: -136, z: 8 }], zone: 'woods', leash: 12 },
  { type: 'spider', home: { x: -152, z: 34 }, patrol: [{ x: -148, z: 38 }, { x: -156, z: 38 }, { x: -156, z: 30 }, { x: -148, z: 30 }], zone: 'woods', leash: 12 },
  // Ironridge Quarry & Dwarf Outpost.
  { type: 'rockCrab', home: { x: 126, z: 32 }, patrol: [{ x: 122, z: 35 }, { x: 130, z: 35 }, { x: 130, z: 29 }, { x: 122, z: 29 }], zone: 'quarry', leash: 11 },
  { type: 'rockCrab', home: { x: 146, z: 8 }, patrol: [{ x: 142, z: 12 }, { x: 150, z: 12 }, { x: 150, z: 4 }, { x: 142, z: 4 }], zone: 'quarry', leash: 11 },
  { type: 'rockCrab', home: { x: 138, z: 4 }, patrol: [{ x: 134, z: 8 }, { x: 142, z: 8 }, { x: 142, z: 0 }, { x: 134, z: 0 }], zone: 'quarry', leash: 11 },
  { type: 'rockCrab', home: { x: 152, z: 22 }, patrol: [{ x: 148, z: 26 }, { x: 156, z: 26 }, { x: 156, z: 18 }, { x: 148, z: 18 }], zone: 'quarry', leash: 11 },
  // Goblin Outpost.
  { type: 'goblinScout', home: { x: -72, z: -74 }, patrol: [{ x: -68, z: -70 }, { x: -76, z: -70 }, { x: -76, z: -78 }, { x: -68, z: -78 }], zone: 'outpost', leash: 11 },
  { type: 'goblinScout', home: { x: -94, z: -68 }, patrol: [{ x: -90, z: -64 }, { x: -98, z: -64 }, { x: -98, z: -72 }, { x: -90, z: -72 }], zone: 'outpost', leash: 11 },
  { type: 'goblinScout', home: { x: -70, z: -90 }, patrol: [{ x: -66, z: -86 }, { x: -74, z: -86 }, { x: -74, z: -94 }, { x: -66, z: -94 }], zone: 'outpost', leash: 11 },
  { type: 'goblinBrute', home: { x: -84, z: -72 }, patrol: [{ x: -80, z: -68 }, { x: -88, z: -68 }, { x: -88, z: -76 }, { x: -80, z: -76 }], zone: 'outpost', leash: 11 },
  { type: 'goblinBrute', home: { x: -98, z: -82 }, patrol: [{ x: -94, z: -78 }, { x: -102, z: -78 }, { x: -102, z: -86 }, { x: -94, z: -86 }], zone: 'outpost', leash: 11 },
  // Murkwater Fen.
  { type: 'skeleton', home: { x: 86, z: 132 }, patrol: [{ x: 82, z: 136 }, { x: 90, z: 136 }, { x: 90, z: 128 }, { x: 82, z: 128 }], zone: 'fen', leash: 12 },
  { type: 'skeleton', home: { x: 112, z: 138 }, patrol: [{ x: 108, z: 142 }, { x: 116, z: 142 }, { x: 116, z: 134 }, { x: 108, z: 134 }], zone: 'fen', leash: 12 },
  { type: 'skeleton', home: { x: 98, z: 96 }, patrol: [{ x: 94, z: 100 }, { x: 102, z: 100 }, { x: 102, z: 92 }, { x: 94, z: 92 }], zone: 'fen', leash: 12 },
  { type: 'skeleton', home: { x: 138, z: 98 }, patrol: [{ x: 134, z: 102 }, { x: 142, z: 102 }, { x: 142, z: 94 }, { x: 134, z: 94 }], zone: 'fen', leash: 12 },
  // Starfall Sanctuary north ridge: Watchtower Skeletons patrolling the ridge trail.
  { type: 'watchtowerSkeleton', home: { x: -2, z: -134 }, patrol: [{ x: 2, z: -134 }, { x: -6, z: -137 }, { x: -4, z: -131 }], zone: 'village', leash: 10 },
  { type: 'watchtowerSkeleton', home: { x: -18, z: -129 }, patrol: [{ x: -14, z: -127 }, { x: -22, z: -132 }, { x: -18, z: -135 }], zone: 'village', leash: 10 },
  { type: 'watchtowerSkeleton', home: { x: -33, z: -141 }, patrol: [{ x: -29, z: -139 }, { x: -37, z: -144 }, { x: -33, z: -146 }], zone: 'village', leash: 10 },
  { type: 'watchtowerSkeleton', home: { x: -48, z: -130 }, patrol: [{ x: -44, z: -128 }, { x: -52, z: -133 }, { x: -48, z: -135 }], zone: 'village', leash: 10 },
  // Highland Deep-Vein Terraces: Ironridge Rock Golems guarding the upper seams.
  { type: 'ironridgeGolem', home: { x: 122, z: -36 }, patrol: [{ x: 118, z: -33 }, { x: 126, z: -39 }, { x: 121, z: -41 }], zone: 'quarry', leash: 10 },
  { type: 'ironridgeGolem', home: { x: 137, z: -34 }, patrol: [{ x: 133, z: -31 }, { x: 141, z: -37 }, { x: 136, z: -39 }], zone: 'quarry', leash: 10 },
  { type: 'ironridgeGolem', home: { x: 103, z: -62 }, patrol: [{ x: 99, z: -59 }, { x: 107, z: -65 }, { x: 102, z: -67 }], zone: 'quarry', leash: 10 },
  { type: 'ironridgeGolem', home: { x: 99, z: -44 }, patrol: [{ x: 95, z: -41 }, { x: 103, z: -47 }, { x: 98, z: -49 }], zone: 'quarry', leash: 10 },
  // Scorched Summit around Dragon's Caldera (-145,-148).
  { type: 'darkKnight', home: { x: -132, z: -132 }, patrol: [{ x: -128, z: -128 }, { x: -136, z: -128 }, { x: -136, z: -136 }, { x: -128, z: -136 }], zone: 'summit', leash: 12 },
  { type: 'darkKnight', home: { x: -126, z: -142 }, patrol: [{ x: -122, z: -138 }, { x: -130, z: -138 }, { x: -130, z: -146 }, { x: -122, z: -146 }], zone: 'summit', leash: 12 },
  // The Ashlands (Wilderness), inside the PvP ditch.
  { type: 'darkKnight', home: { x: 152, z: -110 }, patrol: [{ x: 148, z: -106 }, { x: 156, z: -106 }, { x: 156, z: -114 }, { x: 148, z: -114 }], zone: 'wilderness', leash: 12 },
  { type: 'darkKnight', home: { x: 112, z: -150 }, patrol: [{ x: 108, z: -146 }, { x: 116, z: -146 }, { x: 116, z: -154 }, { x: 108, z: -154 }], zone: 'wilderness', leash: 12 },
  { type: 'darkKnight', home: { x: 160, z: -142 }, patrol: [{ x: 156, z: -138 }, { x: 164, z: -138 }, { x: 164, z: -146 }, { x: 156, z: -146 }], zone: 'wilderness', leash: 12 },
  // Village meadow starters.
  // Whispering Woods spider moved away from the West Bridge riverbank onto dry woodland.
  { type: 'spider', home: { x: -68, z: 66 }, patrol: [{ x: -64, z: 70 }, { x: -72, z: 70 }, { x: -72, z: 62 }, { x: -64, z: 62 }], zone: 'woods', leash: 10 },
  { type: 'rockCrab', home: { x: 18, z: 24 }, patrol: [{ x: 22, z: 27 }, { x: 14, z: 27 }, { x: 14, z: 21 }, { x: 22, z: 21 }], zone: 'village', leash: 9 },
  // Dungeon quest mini-bosses (instanced rooms at x = 2000 / 2400).
  { type: 'scoutDrone', home: { x: 2002, z: 14 }, patrol: [{ x: 2004, z: 14 }, { x: 2000, z: 14 }, { x: 2002, z: 16 }, { x: 2005, z: 16 }], zone: 'quarry', leash: 6 },
  { type: 'dormantMech', home: { x: 2404, z: -8 }, patrol: [{ x: 2400, z: -6 }, { x: 2396, z: -8 }, { x: 2400, z: -12 }, { x: 2405, z: -10 }], zone: 'outpost', leash: 8 },
  // The Iron Lattice: Scrapyard Sanctuary and four exploration biomes.
  ...ROBOT_SPAWNS,
  // Derelict Bunker instanced dungeon (x = 6000 slice).
  { type: 'assaultMech', home: { x: 6006, z: 2 }, patrol: [{ x: 6010, z: 4 }, { x: 6004, z: 5 }, { x: 6001, z: 1 }, { x: 6008, z: -1 }], zone: 'robot', leash: 8 },
  { type: 'assaultMech', home: { x: 5994, z: 2 }, patrol: [{ x: 5990, z: 4 }, { x: 5996, z: 5 }, { x: 5999, z: 1 }, { x: 5992, z: -1 }], zone: 'robot', leash: 8 },
  { type: 'defenseTurret', home: { x: 6012, z: -2.4 }, patrol: [{ x: 6012, z: -2.4 }], zone: 'robot', leash: 4 },
  { type: 'defenseTurret', home: { x: 5988, z: -2.4 }, patrol: [{ x: 5988, z: -2.4 }], zone: 'robot', leash: 4 },
  { type: 'laserDrone', home: { x: 6000, z: 11.2 }, patrol: [{ x: 6002, z: 11 }, { x: 5998, z: 11 }, { x: 6000, z: 13 }], zone: 'robot', leash: 6 },
  { type: 'laserDrone', home: { x: 6000, z: 15.4 }, patrol: [{ x: 6003, z: 15.4 }, { x: 5997, z: 15.4 }, { x: 6000, z: 16.4 }], zone: 'robot', leash: 6 },
  // Coolant Sub-Level instanced dungeon (x = 6200 slice).
  { type: 'defenseTurret', home: { x: 6190, z: 5.5 }, patrol: [{ x: 6190, z: 5.5 }], zone: 'robot', leash: 4 },
  { type: 'laserDrone', home: { x: 6202, z: 2 }, patrol: [{ x: 6204, z: 2.4 }, { x: 6200, z: 1.2 }, { x: 6206, z: 0.4 }], zone: 'robot', leash: 7 },
  { type: 'defenseTurret', home: { x: 6208, z: -3 }, patrol: [{ x: 6208, z: -3 }], zone: 'robot', leash: 4 },
  { type: 'assaultMech', home: { x: 6200, z: -10.4 }, patrol: [{ x: 6203, z: -10 }, { x: 6197, z: -10 }, { x: 6200, z: -13 }], zone: 'robot', leash: 8 },
  { type: 'assaultMech', home: { x: 6205, z: -14.4 }, patrol: [{ x: 6207, z: -15 }, { x: 6202, z: -15 }, { x: 6204, z: -12 }], zone: 'robot', leash: 7 },
  // Core Vault instanced dungeon (x = 6400 slice): Elite Assault Mechs and sentries.
  { type: 'eliteAssaultMech', home: { x: 6394, z: 4 }, patrol: [{ x: 6390, z: 5 }, { x: 6394, z: 6 }, { x: 6397, z: 3 }, { x: 6393, z: 1.6 }], zone: 'robot', leash: 9 },
  { type: 'eliteAssaultMech', home: { x: 6406, z: 4 }, patrol: [{ x: 6410, z: 5 }, { x: 6406, z: 6 }, { x: 6403, z: 3 }, { x: 6407, z: 1.6 }], zone: 'robot', leash: 9 },
  { type: 'eliteAssaultMech', home: { x: 6394, z: -12 }, patrol: [{ x: 6394, z: -9 }, { x: 6392, z: -14 }, { x: 6396, z: -15 }, { x: 6390, z: -12 }], zone: 'robot', leash: 9 },
  { type: 'eliteAssaultMech', home: { x: 6406, z: -12 }, patrol: [{ x: 6406, z: -9 }, { x: 6408, z: -14 }, { x: 6404, z: -15 }, { x: 6410, z: -12 }], zone: 'robot', leash: 9 },
  { type: 'eliteAssaultMech', home: { x: 6394, z: -17.4 }, patrol: [{ x: 6392, z: -18.4 }, { x: 6396, z: -18.2 }, { x: 6394, z: -16 }], zone: 'robot', leash: 8 },
  { type: 'eliteAssaultMech', home: { x: 6406, z: -17.4 }, patrol: [{ x: 6408, z: -18.4 }, { x: 6404, z: -18.2 }, { x: 6406, z: -16 }], zone: 'robot', leash: 8 },
  { type: 'defenseTurret', home: { x: 6414, z: -13 }, patrol: [{ x: 6414, z: -13 }], zone: 'robot', leash: 4 },
  { type: 'laserDrone', home: { x: 6400, z: -3.4 }, patrol: [{ x: 6402, z: -3 }, { x: 6398, z: -3 }, { x: 6400, z: -4.6 }], zone: 'robot', leash: 6 },
  { type: 'laserDrone', home: { x: 6400, z: 11.4 }, patrol: [{ x: 6403, z: 11.4 }, { x: 6397, z: 11.4 }, { x: 6400, z: 12.6 }], zone: 'robot', leash: 6 },
];

export type BossModel = 'mossGiant' | 'stoneGolem' | 'goblinWarlord' | 'swampLich' | 'emberDragon' | 'chaosTitan' | 'arcWarden' | 'overlordPrime' | 'prototypeHarvester' | 'rogueTurretCore';

export interface BossDef {
  id: BossId;
  /** Bosses marked robot live in The Iron Lattice and stay hidden elsewhere. */
  region?: 'overworld' | 'robot';
  name: string;
  zone: ZoneId;
  x: number;
  z: number;
  model: BossModel;
  maxHp: number;
  slamRadius: number;
  slamDamage: number;
  telegraph: number;
  slamTotal: number;
  slamCooldown: number;
  chaseSpeed: number;
  arenaRadius: number;
  aggroRadius: number;
  trophy: string;
  trophyDesc: string;
  slamColor: number;
  slamEdge: number;
  accent: number;
  scale: number;
  /** Fraction of incoming damage ignored (Stone Golem's stone hide). */
  defense?: number;
  moveStyle?: 'steady' | 'lunge' | 'blink' | 'burst';
  engageRange?: number;
  lungeDistance?: number;
  lungeCooldown?: number;
  blinkDistance?: number;
  blinkCooldown?: number;
}

export const BOSS_DEFS: BossDef[] = [
  {
    id: 'mossGiant',
    name: 'Moss Giant',
    zone: 'woods',
    x: -122,
    z: 24,
    model: 'mossGiant',
    maxHp: 650,
    slamRadius: 7,
    slamDamage: 30,
    telegraph: 0.85,
    slamTotal: 1.5,
    slamCooldown: 0.85,
    chaseSpeed: 1.45,
    // Kept >= 12 units from the Fletching Lodge walls (leash clamp radius).
    arenaRadius: 8.0,
    aggroRadius: 16,
    trophy: "Moss Giant's Heart",
    trophyDesc: 'A slow-beating seed of ancient forest strength.',
    slamColor: 0x7dff8a,
    slamEdge: 0xc8ffb0,
    accent: 0x7db35c,
    scale: 2.1,
    moveStyle: 'steady',
    engageRange: 4.8,
  },
  {
    id: 'stoneGolem',
    name: 'Stone Golem',
    zone: 'quarry',
    x: 2000,
    z: -10,
    model: 'stoneGolem',
    maxHp: 950,
    slamRadius: 6.5,
    slamDamage: 28,
    telegraph: 0.95,
    slamTotal: 1.65,
    slamCooldown: 1.0,
    chaseSpeed: 1.05,
    arenaRadius: 12.5,
    aggroRadius: 16,
    trophy: 'Stone Golem Core',
    trophyDesc: 'A humming rune stone from the heart of Ironridge.',
    slamColor: 0xffb347,
    slamEdge: 0xffe0a3,
    accent: 0xb9a57a,
    scale: 2.15,
    defense: 0.25,
    moveStyle: 'steady',
    engageRange: 5.6,
  },
  {
    id: 'goblinWarlord',
    name: 'Goblin Warlord',
    zone: 'outpost',
    x: 2400,
    z: -10,
    model: 'goblinWarlord',
    maxHp: 350,
    slamRadius: 5.6,
    slamDamage: 18,
    telegraph: 0.45,
    slamTotal: 1.05,
    slamCooldown: 0.75,
    chaseSpeed: 3.15,
    arenaRadius: 12.5,
    aggroRadius: 16,
    trophy: "Warlord's Banner",
    trophyDesc: 'The torn war banner of the goblin camp.',
    slamColor: 0xffb43a,
    slamEdge: 0xffe9a8,
    accent: 0xff6b4a,
    scale: 2.0,
    moveStyle: 'lunge',
    engageRange: 4.4,
    lungeDistance: 3.4,
    lungeCooldown: 2.6,
  },
  {
    id: 'swampLich',
    name: 'Swamp Lich',
    zone: 'fen',
    x: 2200,
    z: -10,
    model: 'swampLich',
    maxHp: 800,
    slamRadius: 9,
    slamDamage: 34,
    telegraph: 1.2,
    slamTotal: 2.0,
    slamCooldown: 1.0,
    chaseSpeed: 2.05,
    arenaRadius: 13,
    aggroRadius: 17,
    trophy: "Lich's Phylactery",
    trophyDesc: 'A cold green vessel that still whispers in the marsh.',
    slamColor: 0x9b4dff,
    slamEdge: 0xd8b8ff,
    accent: 0x6de3c1,
    scale: 2.05,
    moveStyle: 'blink',
    engageRange: 7.6,
    blinkDistance: 4.6,
    blinkCooldown: 3.0,
  },
  {
    id: 'emberDragon',
    name: 'Ember Dragon',
    zone: 'summit',
    x: 2600,
    z: -8,
    model: 'emberDragon',
    maxHp: 1800,
    slamRadius: 14,
    slamDamage: 42,
    telegraph: 1.0,
    slamTotal: 1.8,
    slamCooldown: 0.85,
    chaseSpeed: 3.0,
    arenaRadius: 15,
    aggroRadius: 19,
    trophy: 'Ember Dragon Scale',
    trophyDesc: 'A burning scale from the endgame dragon of the summit.',
    slamColor: 0xd91f4a,
    slamEdge: 0xff4d6d,
    accent: 0xff7a2f,
    scale: 2.5,
    moveStyle: 'lunge',
    engageRange: 9.5,
    lungeDistance: 5.5,
    lungeCooldown: 2.8,
  },
  {
    id: 'chaosTitan',
    name: 'Chaos Titan',
    zone: 'wilderness',
    x: 135,
    z: -135,
    model: 'chaosTitan',
    maxHp: 2200,
    slamRadius: 10,
    slamDamage: 38,
    telegraph: 0.8,
    slamTotal: 1.5,
    slamCooldown: 1.1,
    chaseSpeed: 2.6,
    arenaRadius: 14,
    aggroRadius: 18,
    trophy: 'Chaos Titan Core',
    trophyDesc: 'A fractured heart of Ashlands fire and wild magic.',
    slamColor: 0x9b4dff,
    slamEdge: 0xff4d6d,
    accent: 0xff4b3a,
    scale: 2.5,
    moveStyle: 'burst',
    engageRange: 6.2,
  },
  {
    id: 'arcWarden',
    name: 'Arc Warden',
    region: 'robot',
    zone: 'robot',
    x: ROBOT_LAYOUT.arcWarden.x,
    z: ROBOT_LAYOUT.arcWarden.z,
    model: 'arcWarden',
    maxHp: 1400,
    slamRadius: 8,
    slamDamage: 30,
    telegraph: 0.8,
    slamTotal: 1.4,
    slamCooldown: 0.9,
    chaseSpeed: 2.7,
    arenaRadius: 12,
    aggroRadius: 16,
    trophy: 'Arc Warden Core',
    trophyDesc: 'A humming storm capacitor pulled from the Arc Warden chassis.',
    slamColor: 0x62e6ff,
    slamEdge: 0xc8f7ff,
    accent: 0x62e6ff,
    scale: 2.1,
    moveStyle: 'blink',
    engageRange: 7.2,
    blinkDistance: 4.4,
    blinkCooldown: 3.0,
  },
  {
    id: 'overlordPrime',
    name: 'Overlord Prime',
    region: 'robot',
    zone: 'robot',
    x: ROBOT_LAYOUT.overlordPrime.x,
    z: ROBOT_LAYOUT.overlordPrime.z,
    model: 'overlordPrime',
    maxHp: 2800,
    slamRadius: 12,
    slamDamage: 44,
    telegraph: 0.9,
    slamTotal: 1.7,
    slamCooldown: 0.8,
    chaseSpeed: 2.8,
    arenaRadius: 15,
    aggroRadius: 19,
    trophy: 'Overlord Prime Core',
    trophyDesc: 'The command core of the Iron Lattice overlord.',
    slamColor: 0xff5a4a,
    slamEdge: 0xffd36e,
    accent: 0xff7a3a,
    scale: 2.8,
    moveStyle: 'burst',
    engageRange: 6.5,
  },
  {
    id: 'prototypeHarvester',
    name: 'Prototype Harvester',
    region: 'robot',
    zone: 'robot',
    x: 6000,
    z: -1,
    model: 'prototypeHarvester',
    maxHp: 950,
    slamRadius: 8,
    slamDamage: 28,
    telegraph: 0.8,
    slamTotal: 1.4,
    slamCooldown: 0.85,
    chaseSpeed: 2.35,
    arenaRadius: 11,
    aggroRadius: 15,
    trophy: 'Prototype Harvester Claw',
    trophyDesc: 'A cutting claw pulled from the Derelict Bunker repair bay prototype.',
    slamColor: 0xff8a3c,
    slamEdge: 0xffe0a0,
    accent: 0xffa24a,
    scale: 2.25,
    moveStyle: 'lunge',
    engageRange: 6.6,
    lungeDistance: 4.2,
    lungeCooldown: 3.2,
  },
  {
    id: 'rogueTurretCore',
    name: 'Rogue Turret Core',
    region: 'robot',
    zone: 'robot',
    x: 6200,
    z: -11,
    model: 'rogueTurretCore',
    maxHp: 1150,
    slamRadius: 8.5,
    slamDamage: 30,
    telegraph: 0.75,
    slamTotal: 1.35,
    slamCooldown: 0.9,
    chaseSpeed: 1.9,
    arenaRadius: 11,
    aggroRadius: 15,
    trophy: 'Rogue Turret Core Chip',
    trophyDesc: 'The targeting brain of the rogue pump-station turret.',
    slamColor: 0x45d8ff,
    slamEdge: 0xc8f7ff,
    accent: 0x45d8ff,
    scale: 2.1,
    moveStyle: 'steady',
    engageRange: 7.4,
  },
];

export interface HeroTheme {
  name: string;
  tunic: number;
  tunicDark: number;
  accent: number;
  leather: number;
  cloak: number;
  skin: number;
  hair: number;
  pants: number;
  boots: number;
  trailA: number;
  trailB: number;
  css: string;
}

export const PLAYER_THEMES: HeroTheme[] = [
  {
    name: 'Moss Ranger',
    tunic: 0x2f7f6b,
    tunicDark: 0x235f53,
    accent: 0xe0b153,
    leather: 0x6a432c,
    cloak: 0x1d4b43,
    skin: 0xe6b187,
    hair: 0x5c3622,
    pants: 0x3b4058,
    boots: 0x3c2a21,
    trailA: 0xffb24a,
    trailB: 0xfff3c7,
    css: '#49b89c',
  },
  {
    name: 'Ember Knight',
    tunic: 0xa4432f,
    tunicDark: 0x7d3024,
    accent: 0xf2c65c,
    leather: 0x53352a,
    cloak: 0x7e2f2b,
    skin: 0x9a6544,
    hair: 0x241815,
    pants: 0x3a3442,
    boots: 0x2c211e,
    trailA: 0xff8a3c,
    trailB: 0xffe6a8,
    css: '#f07a55',
  },
  {
    name: 'Tide Warden',
    tunic: 0x3b609f,
    tunicDark: 0x2b4779,
    accent: 0xe8d18e,
    leather: 0x6e4b36,
    cloak: 0x243a67,
    skin: 0xf0c39b,
    hair: 0xd8b56c,
    pants: 0x2d334b,
    boots: 0x342a26,
    trailA: 0x65d8ec,
    trailB: 0xeefcff,
    css: '#6ea8ff',
  },
  {
    name: 'Dusk Mystic',
    tunic: 0x79488f,
    tunicDark: 0x5c3470,
    accent: 0xf3ae63,
    leather: 0x4f342f,
    cloak: 0x402755,
    skin: 0x72503d,
    hair: 0x181418,
    pants: 0x2f2a3d,
    boots: 0x261d24,
    trailA: 0xe68cff,
    trailB: 0xffe5ff,
    css: '#c48bea',
  },
];

export const CALLSIGNS = [
  'Rowan', 'Briar', 'Ash', 'Wren', 'Tamsin', 'Orin', 'Marlo', 'Juniper',
  'Fenn', 'Sable', 'Elowen', 'Corin', 'Hollis', 'Lark', 'Pippin', 'Quill',
];

export interface GatherableLayout {
  id: string;
  kind: TreeKind | 'rock' | FishKind;
  oreTier?: OreKind;
  x: number;
  z: number;
  scale: number;
  radius: number;
  rotation: number;
  maxHits: number;
  variant: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  tag: string;
  disabled?: boolean;
  /** Optional second endpoint: when present the collider is a solid capsule segment. */
  x2?: number;
  z2?: number;
  /** Internal spatial-query stamp so multi-cell segments are tested once per push-out. */
  stamp?: number;
}

// ---------------------------------------------------------------------------
// 280 x 280 world tightening
// Every authored coordinate above lives in a 420-unit design space. Scale all
// positions once here so the whole world fits a dense 280 x 280 landmass and
// every module (3D world, collision, minimap, world map) agrees on the result.
// ---------------------------------------------------------------------------
// World coordinates above are authored directly in the final 280 x 280 space.
// WORLD_SCALE remains exported for legacy helpers that still reference the old design space.


export const BOSS_BY_ID = new Map(BOSS_DEFS.map((def) => [def.id, def]));
export const ZONE_BY_ID = new Map(ZONES.map((zone) => [zone.id, zone]));
// Sunvale Homestead & Wool Farm stations.
STATIONS.push(
  {
    id: 'farmer_barnaby',
    name: 'Farmer Barnaby',
    eyebrow: 'SUNVALE HOMESTEAD · FARMER BARNABY',
    description: 'Farmer Barnaby runs Sunvale Homestead & Wool Farm. Take Shears and shear Sheep in the fenced pasture.',
    verb: 'Talk to Farmer Barnaby',
    x: SUNVALE.barnaby.x,
    z: SUNVALE.barnaby.z,
    radius: 1.0,
    anchorY: 2.2,
    tab: 'quests',
  },
  {
    id: 'spinning_wheel',
    name: 'Spinning Wheel',
    eyebrow: 'SUNVALE HOMESTEAD · SPINNING WHEEL',
    description: 'Spin Raw Wool into Balls of Wool, then craft Ranger Cloaks, Padded Armor Linings and Bowstrings.',
    verb: 'Use Spinning Wheel',
    x: SUNVALE.spinningWheel.x,
    z: SUNVALE.spinningWheel.z,
    radius: 1.0,
    anchorY: 1.75,
    tab: 'fletching',
    recipe: 'fletching',
  },
);

export const STATION_BY_ID = new Map(STATIONS.map((station) => [station.id, station]));

export function requiredToolLabel(required: GearTier | null, kind: 'tree' | 'ore'): string {
  switch (required) {
    case 'bronze':
      return kind === 'tree' ? 'Bronze Hatchet' : 'Bronze Pickaxe';
    case 'iron':
      return kind === 'tree' ? 'Iron Hatchet' : 'Iron Pickaxe';
    case 'steel':
      return kind === 'tree' ? 'Steel Hatchet' : 'Steel Pickaxe';
    case 'mithril':
      return kind === 'tree' ? 'Mithril Hatchet' : 'Mithril Pickaxe';
    default:
      return '';
  }
}

