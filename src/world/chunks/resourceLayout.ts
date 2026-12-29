import {
  ARCHWAYS,
  BOSS_DEFS,
  CAMPFIRE,
  ENEMY_SPAWNS,
  FISHING_SPOTS,
  GUILD_RESOURCES,
  GUILD_YARD,
  MAP_HALF,
  PASTURE,
  PLAZA_RADIUS,
  ROADS,
  SHORTCUT_GATE,
  SPAWN_POINTS,
  STATIONS,
  VILLAGE_CENTER,
  ZONES,
  FACTION_BUILDINGS,
  VILLAGE_BUILDINGS,
  insideBuildingBounds,
  type GatherableLayout,
  type ZoneId,
} from '../../game/config';
import { ORE_INFO, TREE_INFO, type OreKind, type TreeKind } from '../../game/progression';
import { clamp, TAU } from '../../game/math';
import { distanceToWater, isOnBridge, isOnDock } from '../terrain';
import { GAP_LANDMARKS } from '../builders/landmarks';

export type ResourceKind = TreeKind | 'rock' | 'fish';

export interface WorldLayout {
  trees: GatherableLayout[];
  rocks: GatherableLayout[];
}

interface PlacementRule {
  zone: ZoneId;
  kind: ResourceKind;
  oreTier?: OreKind;
  count: number;
  margin: number;
}

/**
 * Regional resource progression:
 *  - Emberwood outposts & southern riverbanks: Normal/Oak trees, Copper/Tin.
 *  - Copperstone Foothills & Goblin Warrens: Oak/Birch, Iron/Coal.
 *  - Ironridge Quarry & Dwarven Deep Mine: Pine, Iron/Coal/Mithril.
 *  - Whispering Woods & northern forest: Oak/Birch/Willow/Yew/Magic.
 *  - Murkwater Fen: twisted Willows.
 *  - Scorched Summit, Ashlands & Dimensional Rift: Pine, Runite/Titanium/Aether.
 */
const PLACEMENT_PLAN: PlacementRule[] = [
  // Emberwood Village & Sunvale Meadows: classic Normal + Oak, starter copper/tin.
  { zone: 'village', kind: 'normal', count: 10, margin: 5.0 },
  { zone: 'village', kind: 'oak', count: 9, margin: 5.0 },
  { zone: 'village', kind: 'rock', oreTier: 'copper', count: 10, margin: 5.0 },
  { zone: 'village', kind: 'rock', oreTier: 'tin', count: 14, margin: 5.0 },
  // Whispering Woods: dense Oak and Birch groves, Willows near western riverbanks.
  { zone: 'woods', kind: 'oak', count: 20, margin: 4.8 },
  { zone: 'woods', kind: 'birch', count: 16, margin: 4.8 },
  { zone: 'woods', kind: 'willow', count: 10, margin: 4.8 },
  { zone: 'woods', kind: 'yew', count: 4, margin: 4.8 },
  { zone: 'woods', kind: 'rock', oreTier: 'copper', count: 4, margin: 4.8 },
  // Copperstone Foothills & Goblin Warrens: Iron and Coal.
  { zone: 'outpost', kind: 'oak', count: 7, margin: 5.0 },
  { zone: 'outpost', kind: 'birch', count: 6, margin: 5.0 },
  { zone: 'outpost', kind: 'pine', count: 3, margin: 5.0 },
  { zone: 'outpost', kind: 'rock', oreTier: 'iron', count: 9, margin: 5.0 },
  { zone: 'outpost', kind: 'rock', oreTier: 'coal', count: 7, margin: 5.0 },
  // Ironridge Quarry & Dwarven Deep Mine: Pine, abundant Iron, Coal and Mithril.
  { zone: 'quarry', kind: 'rock', oreTier: 'iron', count: 12, margin: 4.8 },
  { zone: 'quarry', kind: 'rock', oreTier: 'coal', count: 8, margin: 4.8 },
  { zone: 'quarry', kind: 'rock', oreTier: 'mithril', count: 8, margin: 4.8 },
  // Murkwater Fen: twisted Willows along the swamp waters.
  { zone: 'fen', kind: 'willow', count: 22, margin: 4.8 },
  { zone: 'fen', kind: 'oak', count: 4, margin: 4.8 },
  { zone: 'fen', kind: 'rock', oreTier: 'copper', count: 4, margin: 4.8 },
  { zone: 'fen', kind: 'rock', oreTier: 'coal', count: 2, margin: 4.8 },
  // Scorched Summit: rugged Pine trees and high-tier veins.
  { zone: 'summit', kind: 'pine', count: 14, margin: 5.0 },
  { zone: 'summit', kind: 'rock', oreTier: 'runite', count: 5, margin: 5.0 },
  { zone: 'summit', kind: 'rock', oreTier: 'titanium', count: 3, margin: 5.0 },
  { zone: 'summit', kind: 'rock', oreTier: 'mithril', count: 3, margin: 5.0 },
  // The Ashlands (Wilderness): Pine ridges plus Runite, Titanium and Aether.
  { zone: 'wilderness', kind: 'pine', count: 12, margin: 5.2 },
  { zone: 'wilderness', kind: 'magic', count: 5, margin: 5.2 },
  { zone: 'wilderness', kind: 'rock', oreTier: 'runite', count: 9, margin: 5.2 },
  { zone: 'wilderness', kind: 'rock', oreTier: 'titanium', count: 7, margin: 5.2 },
  { zone: 'wilderness', kind: 'rock', oreTier: 'aether', count: 7, margin: 5.2 },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointSegmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lengthSq = vx * vx + vz * vz;
  let t = lengthSq > 0 ? (wx * vx + wz * vz) / lengthSq : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** Deterministic resource placement derived only from MAP_SEED. */
export function generateResourceLayout(seed: number): WorldLayout {
  const rng = mulberry32(seed);
  const trees: GatherableLayout[] = [];
  const rocks: GatherableLayout[] = [];

  const distanceToRoad = (x: number, z: number): number => {
    let best = Infinity;
    for (const road of ROADS) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const d = pointSegmentDistance(x, z, a[0], a[1], b[0], b[1]) - road.halfWidth;
        if (d < best) best = d;
      }
    }
    return best;
  };

  const clearOfKeyPlaces = (x: number, z: number, extra: number): boolean => {
    // Keep the outer coastal shoreline border clear of trees and ore rocks.
    if (Math.max(Math.abs(x), Math.abs(z)) > MAP_HALF - 10 - extra) return false;
    // Fixed biome landmarks mirror buildBiomeProps().
    const quarry = ZONES.find((zone) => zone.id === 'quarry')!;
    const woods = ZONES.find((zone) => zone.id === 'woods')!;
    const outpost = ZONES.find((zone) => zone.id === 'outpost')!;
    const fen = ZONES.find((zone) => zone.id === 'fen')!;
    const summit = ZONES.find((zone) => zone.id === 'summit')!;
    // Open Adventurers' Guild courtyard: keep all ore and trees 8.5 units clear.
    if (Math.hypot(x - GUILD_YARD.x, z - GUILD_YARD.z) < 8.5 + extra) return false;
    if (Math.hypot(x - SHORTCUT_GATE.x, z - SHORTCUT_GATE.z) < 4.2 + extra) return false;
    // Frontier landmark clearings: Starfall stone circle, Mistshore camp, Highland camp, chicken pen and open cow pasture.
    if (Math.hypot(x + 58, z + 154) < 8.2 + extra) return false;
    if (Math.hypot(x + 102, z - 121) < 4.5 + extra) return false;
    if (Math.hypot(x - 110, z + 50) < 5.5 + extra) return false;
    if (Math.abs(x + 112) < 2 + 1.5 + extra && Math.abs(z - 124) < 2 + 1.5 + extra) return false;
    if (Math.abs(x + 15) < 9 + 2.5 + extra && Math.abs(z - 132) < 7 + 2.5 + extra) return false;
    if (
      Math.abs(x - PASTURE.x) < PASTURE.halfW + 3.5 + extra &&
      Math.abs(z - PASTURE.z) < PASTURE.halfD + 3.5 + extra
    ) {
      return false;
    }
    // Strict Ironridge Quarry / Highland Dwarf Settlement basin exclusion: zero trees on rocky ground.
    if (Math.hypot(x - quarry.x, z - quarry.z) < quarry.radius + 1.5 + extra) return false;
    const altar = STATIONS.find((station) => station.id === 'altar');
    if (altar && Math.hypot(x - altar.x, z - altar.z) < 7.2 + extra) return false;
    for (const [ox, oz, r] of [
      [-32, -12, 2.6], [24, -18, 2.6], [-22, 26, 2.6], [18, -24, 2.6], [-10, 12, 2.2],
    ] as const) {
      if (Math.hypot(x - (quarry.x + ox), z - (quarry.z + oz)) < r + extra) return false;
    }
    for (const [ox, oz, r] of [
      [-23, -12, 1.8], [20, 17, 1.8], [-17, 22, 1.8], [24, -14, 1.8], [-27, 6, 1.8], [9, -25, 1.8],
    ] as const) {
      if (Math.hypot(x - (woods.x + ox), z - (woods.z + oz)) < r + extra) return false;
    }
    for (const [ox, oz, r] of [
      [-20, 12, 2.7], [19, 10, 2.7], [-14, 6, 1.2], [13, 5, 1.2], [0, -22, 1.4], [0, -3, 1.4], [20, -4, 1.2], [-21, -2, 1.2],
    ] as const) {
      if (Math.hypot(x - (outpost.x + ox), z - (outpost.z + oz)) < r + extra) return false;
    }
    for (const [ox, oz, r] of [[-20, 24, 4.6], [36, 6, 4.6], [18, 32, 4.0], [-8, 16, 4.0], [-24, 16, 2.4]] as const) {
      if (Math.hypot(x - (fen.x + ox), z - (fen.z + oz)) < r + extra) return false;
    }
    for (const [ox, oz, r] of [[-24, 12, 3.6], [22, -14, 4.0], [-20, -16, 3.4], [25, 10, 3.2], [-29, 2, 2.6], [28, -2, 2.6], [-8, 26, 2.6]] as const) {
      if (Math.hypot(x - (summit.x + ox), z - (summit.z + oz)) < r + extra) return false;
    }
    for (const station of STATIONS) {
      if (Math.hypot(x - station.x, z - station.z) < station.radius + 4.5 + extra) return false;
    }
    // Strict rotated footprint exclusion: every tree stays >= 5.0 units from any building.
    if (insideBuildingBounds(x, z, 5.0 + extra)) return false;
    for (const building of [...VILLAGE_BUILDINGS, ...FACTION_BUILDINGS]) {
      const foot = building.width && building.depth ? Math.max(building.width, building.depth) / 2 : building.radius;
      if (Math.hypot(x - building.x, z - building.z) < foot + 5.0 + extra) return false;
    }
    for (const spot of FISHING_SPOTS) {
      if (Math.hypot(x - spot.x, z - spot.z) < 3.6 + extra) return false;
    }
    for (const spawn of SPAWN_POINTS) {
      if (Math.hypot(x - spawn.x, z - spawn.z) < 4.2 + extra) return false;
    }
    // 6.5-unit clearance around boss arenas.
    for (const boss of BOSS_DEFS) {
      const arena = (boss as { arenaRadius?: number }).arenaRadius ?? 5.5;
      if (Math.hypot(x - boss.x, z - boss.z) < arena + 6.5 + extra) return false;
    }
    for (const enemy of ENEMY_SPAWNS) {
      if (Math.hypot(x - enemy.home.x, z - enemy.home.z) < 2.6 + extra) return false;
    }
    for (const arch of ARCHWAYS) {
      if (Math.hypot(x - arch.x, z - arch.z) < 5.4 + extra) return false;
    }
    for (const ruin of GAP_LANDMARKS.ruins) {
      if (Math.hypot(x - ruin.x, z - ruin.z) < 5.2 + extra) return false;
    }
    for (const boulder of GAP_LANDMARKS.boulders) {
      if (Math.hypot(x - boulder.x, z - boulder.z) < boulder.r + 2.2 + extra) return false;
    }
    for (const angle of [2.55, 3.95, 5.45]) {
      const sx = CAMPFIRE.x + Math.cos(angle) * 2.78;
      const sz = CAMPFIRE.z + Math.sin(angle) * 2.78;
      if (Math.hypot(x - sx, z - sz) < 1.6 + extra) return false;
    }
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 3.5 + extra) return false;
    // 6.5-unit clearance from all dirt roads, bridges and boss approaches.
    if (distanceToRoad(x, z) < 6.5) return false;
    if (isOnBridge(x, z, 6.5 + extra)) return false;
    if (isOnDock(x, z, 4.0 + extra)) return false;
    if (distanceToWater(x, z) < 5.5 + extra) return false;
    return true;
  };

  const tooClose = (x: number, z: number, colRadius: number): boolean => {
    for (const tree of trees) {
      // Minimum tree-to-tree spacing 4.5 units so canopies never fuse into blobs.
      if (Math.hypot(tree.x - x, tree.z - z) < Math.max(4.5, 2.9 + colRadius)) return true;
    }
    for (const rock of rocks) {
      if (Math.hypot(rock.x - x, rock.z - z) < 2.85 + colRadius) return true;
    }
    return false;
  };

  const treeScaleFor = (treeKind: TreeKind): number => {
    if (treeKind === 'magic') return 1.0 + rng() * 0.26;
    if (treeKind === 'yew') return 0.9 + rng() * 0.24;
    if (treeKind === 'willow') return 0.9 + rng() * 0.26;
    if (treeKind === 'birch' || treeKind === 'pine') return 0.9 + rng() * 0.24;
    return 0.86 + rng() * 0.3;
  };
  const treeColRadius = (treeKind: TreeKind, scale: number): number =>
    (treeKind === 'normal' ? 0.6 : treeKind === 'oak' ? 0.72 : treeKind === 'magic' ? 0.8 : 0.68) * scale;

  const addTree = (treeKind: TreeKind, x: number, z: number): boolean => {
    const scale = treeScaleFor(treeKind);
    const colRadius = treeColRadius(treeKind, scale);
    if (!clearOfKeyPlaces(x, z, colRadius)) return false;
    if (tooClose(x, z, colRadius)) return false;
    trees.push({
      id: `tree-${treeKind}-${trees.length + 1}`,
      kind: treeKind,
      x,
      z,
      scale,
      radius: colRadius,
      rotation: rng() * TAU,
      maxHits: TREE_INFO[treeKind].hits,
      variant: Math.floor(rng() * 3),
    });
    return true;
  };

  const addRock = (oreTier: OreKind, x: number, z: number): boolean => {
    const scale = 0.94 + rng() * 0.16;
    const colRadius = 1.0 * scale;
    if (!clearOfKeyPlaces(x, z, colRadius)) return false;
    if (tooClose(x, z, colRadius)) return false;
    rocks.push({
      id: `rock-${oreTier}-${rocks.length + 1}`,
      kind: 'rock',
      oreTier,
      x,
      z,
      scale,
      radius: colRadius,
      rotation: rng() * TAU,
      maxHits: ORE_INFO[oreTier].hits,
      variant: Math.floor(rng() * 3),
    });
    return true;
  };

  for (const rule of PLACEMENT_PLAN) {
    const zone = ZONES.find((z) => z.id === rule.zone);
    if (!zone) continue;
    for (let i = 0; i < rule.count; i++) {
      for (let attempt = 0; attempt < 12000; attempt++) {
        // Organic clustering: 65% of resources grow in soft sub-groves, 35% scatter.
        const angle = rng() * TAU;
        const radius = Math.sqrt(rng()) * (zone.radius - rule.margin);
        const x = zone.x + Math.cos(angle) * radius;
        const z = zone.z + Math.sin(angle) * radius;
        const ok = rule.kind === 'rock' ? addRock(rule.oreTier ?? 'copper', x, z) : addTree(rule.kind as TreeKind, x, z);
        if (ok) break;
      }
    }
  }

  // Organic natural groves (no square grids): species grouped by biome.
  const groveClusters: Array<{ x: number; z: number; r: number; count: number; kinds: TreeKind[] }> = [
    // Dense northern forest corridor between Whispering Woods, Moss Giant Lair and Goblin approach.
    { x: -96, z: -30, r: 18, count: 26, kinds: ['oak', 'birch', 'oak', 'birch', 'oak'] },
    { x: -124, z: -42, r: 17, count: 24, kinds: ['oak', 'birch', 'birch', 'oak'] },
    { x: -70, z: -42, r: 15, count: 20, kinds: ['oak', 'birch', 'willow', 'oak'] },
    { x: -44, z: -34, r: 14, count: 18, kinds: ['oak', 'birch', 'oak', 'willow'] },
    { x: -52, z: -58, r: 12, count: 15, kinds: ['oak', 'birch', 'oak'] },
    { x: -150, z: -20, r: 12, count: 16, kinds: ['oak', 'birch', 'oak'] },
    // Hidden Magic Tree grove in the deep north-west woods.
    { x: -156, z: -58, r: 11, count: 12, kinds: ['magic', 'magic', 'oak', 'birch'] },
    { x: -132, z: -68, r: 9, count: 9, kinds: ['magic', 'oak', 'birch'] },
    // Willow banks along western river channels.
    { x: -96, z: 62, r: 11, count: 14, kinds: ['willow', 'willow', 'willow', 'oak'] },
    { x: -62, z: 70, r: 10, count: 12, kinds: ['willow', 'willow', 'oak', 'birch'] },
    { x: -128, z: 68, r: 11, count: 12, kinds: ['willow', 'willow', 'birch'] },
    // Whispering Woods oak/birch pockets.
    { x: -140, z: 4, r: 13, count: 18, kinds: ['oak', 'birch', 'oak', 'yew'] },
    { x: -108, z: 26, r: 13, count: 17, kinds: ['oak', 'birch', 'oak'] },
    { x: -118, z: -12, r: 12, count: 16, kinds: ['oak', 'birch', 'oak', 'oak'] },
    // Murkwater Fen twisted willow stands.
    { x: 96, z: 136, r: 13, count: 16, kinds: ['willow', 'willow', 'willow', 'willow'] },
    { x: 136, z: 122, r: 12, count: 14, kinds: ['willow', 'willow', 'willow'] },
    { x: 78, z: 100, r: 10, count: 10, kinds: ['willow', 'willow', 'willow'] },
    // Copperstone and Scorched Summit pine stands. Ironridge Quarry pines are
    // placed explicitly on the outer green perimeter below.
    { x: -112, z: -102, r: 11, count: 12, kinds: ['pine', 'pine', 'pine'] },
    { x: -158, z: -118, r: 11, count: 12, kinds: ['pine', 'pine', 'pine'] },
    { x: -158, z: -158, r: 10, count: 10, kinds: ['pine', 'pine', 'pine'] },
    // Ashlands & Rift pine ridges.
    { x: 118, z: -150, r: 15, count: 16, kinds: ['pine', 'pine', 'pine', 'magic'] },
    { x: 152, z: -96, r: 13, count: 14, kinds: ['pine', 'pine', 'pine'] },
    { x: 78, z: -132, r: 12, count: 13, kinds: ['pine', 'pine', 'magic'] },
    // Starfall Sanctuary magic-tree grove framing the stone circle.
    { x: -68, z: -148, r: 10, count: 11, kinds: ['magic', 'magic', 'oak', 'birch'] },
    { x: -47, z: -163, r: 9, count: 8, kinds: ['magic', 'birch', 'oak'] },
  ];
  // Sparse Pine ring (10-14 total) strictly on the green grass perimeter around Ironridge Quarry.
  {
    const quarryZone = ZONES.find((zone) => zone.id === 'quarry')!;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + 0.35;
      const radius = quarryZone.radius + 8.5 + (i % 3) * 2.2;
      addTree('pine', quarryZone.x + Math.cos(angle) * radius, quarryZone.z + Math.sin(angle) * radius);
    }
  }
  for (const grove of groveClusters) {
    for (let i = 0; i < grove.count; i++) {
      for (let attempt = 0; attempt < 5000; attempt++) {
        const angle = rng() * TAU;
        // Slightly irregular lobe radius so groves never read as circles/squares.
        const lobe = 0.72 + 0.28 * Math.abs(Math.sin(angle * 2 + grove.x * 0.13));
        const radius = Math.sqrt(rng()) * grove.r * lobe;
        const x = grove.x + Math.cos(angle) * radius;
        const z = grove.z + Math.sin(angle) * radius;
        const treeKind = grove.kinds[Math.floor(rng() * grove.kinds.length)];
        if (addTree(treeKind, x, z)) break;
      }
    }
  }

  // Regional ore clusters for clear mining progression pockets.
  const oreClusters: Array<{ x: number; z: number; r: number; count: number; tier: OreKind }> = [
    // Emberwood outskirts & southern riverbanks: Copper/Tin.
    { x: -26, z: 70, r: 15, count: 9, tier: 'copper' },
    { x: 28, z: 76, r: 14, count: 8, tier: 'tin' },
    { x: 38, z: 86, r: 11, count: 10, tier: 'tin' },
    { x: 24, z: 60, r: 10, count: 8, tier: 'tin' },
    // Copperstone foothills & Goblin Warrens: Iron/Coal.
    { x: -108, z: -82, r: 16, count: 12, tier: 'iron' },
    { x: -66, z: -86, r: 14, count: 9, tier: 'coal' },
    // Ironridge Quarry: abundant Iron/Coal/Mithril.
    { x: 148, z: 14, r: 13, count: 11, tier: 'iron' },
    { x: 104, z: 46, r: 13, count: 9, tier: 'coal' },
    { x: 142, z: 52, r: 12, count: 9, tier: 'mithril' },
    // Highland Deep-Vein Terraces north of Ironridge: Coal/Mithril/Runite.
    { x: 118, z: -34, r: 16, count: 12, tier: 'coal' },
    { x: 146, z: -30, r: 14, count: 11, tier: 'mithril' },
    { x: 96, z: -58, r: 14, count: 10, tier: 'runite' },
    // Scorched Summit & Dimensional Rift: Runite/Titanium/Aether.
    { x: -128, z: -128, r: 13, count: 8, tier: 'runite' },
    { x: -156, z: -126, r: 11, count: 6, tier: 'titanium' },
    { x: -162, z: -158, r: 10, count: 5, tier: 'aether' },
    { x: 144, z: -142, r: 15, count: 10, tier: 'runite' },
    { x: 104, z: -156, r: 14, count: 8, tier: 'titanium' },
    { x: 158, z: -104, r: 13, count: 7, tier: 'aether' },
  ];
  for (const cluster of oreClusters) {
    for (let i = 0; i < cluster.count; i++) {
      for (let attempt = 0; attempt < 5000; attempt++) {
        const angle = rng() * TAU;
        const lobe = 0.7 + 0.3 * Math.abs(Math.cos(angle * 2 + cluster.z * 0.11));
        const radius = Math.sqrt(rng()) * cluster.r * lobe;
        const x = cluster.x + Math.cos(angle) * radius;
        const z = cluster.z + Math.sin(angle) * radius;
        if (addRock(cluster.tier, x, z)) break;
      }
    }
  }

  // Explicit high-tier Skill Guild Yard resources (guarded by the Lv 15 gate).
  GUILD_RESOURCES.forEach((entry, index) => {
    if (entry.kind === 'rock') {
      const oreTier = entry.oreTier ?? 'mithril';
      const scale = 0.98;
      rocks.push({
        id: `rock-guild-${oreTier}-${index + 1}`,
        kind: 'rock',
        oreTier,
        x: entry.x,
        z: entry.z,
        scale,
        radius: 1.0 * scale,
        rotation: index * 1.7,
        maxHits: ORE_INFO[oreTier].hits,
        variant: index % 3,
      });
    } else {
      const treeKind = entry.kind;
      trees.push({
        id: `tree-guild-${treeKind}-${index + 1}`,
        kind: treeKind,
        x: entry.x,
        z: entry.z,
        scale: 0.98,
        radius: 0.68,
        rotation: index * 1.3,
        maxHits: TREE_INFO[treeKind].hits,
        variant: index % 3,
      });
    }
  });

  return { trees, rocks };
}
