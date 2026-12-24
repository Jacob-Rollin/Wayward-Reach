import {
  ARCHWAYS,
  BOSS_DEFS,
  CAMPFIRE,
  ENEMY_SPAWNS,
  FACTION_BUILDINGS,
  FISHING_SPOTS,
  GUILD_RESOURCES,
  GUILD_YARD,
  PASTURE,
  ROADS,
  SHORTCUT_GATE,
  SPAWN_POINTS,
  STATIONS,
  VILLAGE_BUILDINGS,
  ZONES,
  type GatherableLayout,
  type ZoneId,
} from '../../game/config';
import { ORE_INFO, TREE_INFO, type OreKind, type TreeKind } from '../../game/progression';
import { clamp, TAU } from '../../game/math';
import { distanceToWater, isOnBridge, isOnDock } from '../terrain';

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

const PLACEMENT_PLAN: PlacementRule[] = [
  // Village: starter normal trees, copper and tin.
  { zone: 'village', kind: 'normal', count: 8, margin: 5.0 },
  { zone: 'village', kind: 'rock', oreTier: 'copper', count: 6, margin: 5.0 },
  { zone: 'village', kind: 'rock', oreTier: 'tin', count: 5, margin: 5.0 },
  // Whispering Woods: oak, willow and yew trees with a little copper.
  { zone: 'woods', kind: 'normal', count: 6, margin: 4.8 },
  { zone: 'woods', kind: 'oak', count: 10, margin: 4.8 },
  { zone: 'woods', kind: 'willow', count: 8, margin: 4.8 },
  { zone: 'woods', kind: 'yew', count: 6, margin: 4.8 },
  { zone: 'woods', kind: 'rock', oreTier: 'copper', count: 2, margin: 4.8 },
  // Ironridge Quarry: copper, tin, iron and mithril.
  { zone: 'quarry', kind: 'normal', count: 2, margin: 4.8 },
  { zone: 'quarry', kind: 'rock', oreTier: 'copper', count: 3, margin: 4.8 },
  { zone: 'quarry', kind: 'rock', oreTier: 'tin', count: 3, margin: 4.8 },
  { zone: 'quarry', kind: 'rock', oreTier: 'iron', count: 10, margin: 4.8 },
  { zone: 'quarry', kind: 'rock', oreTier: 'mithril', count: 6, margin: 4.8 },
  // Goblin Outpost: mixed low-tier timber and ore.
  { zone: 'outpost', kind: 'normal', count: 5, margin: 5.0 },
  { zone: 'outpost', kind: 'oak', count: 4, margin: 5.0 },
  { zone: 'outpost', kind: 'rock', oreTier: 'copper', count: 3, margin: 5.0 },
  { zone: 'outpost', kind: 'rock', oreTier: 'tin', count: 2, margin: 5.0 },
  // Murkwater Fen: willows, some oak and yew, a little tin.
  { zone: 'fen', kind: 'oak', count: 4, margin: 4.8 },
  { zone: 'fen', kind: 'willow', count: 10, margin: 4.8 },
  { zone: 'fen', kind: 'yew', count: 3, margin: 4.8 },
  { zone: 'fen', kind: 'rock', oreTier: 'tin', count: 2, margin: 4.8 },
  // Scorched Summit: high-tier yew, iron and mithril.
  { zone: 'summit', kind: 'normal', count: 2, margin: 5.0 },
  { zone: 'summit', kind: 'yew', count: 4, margin: 5.0 },
  { zone: 'summit', kind: 'rock', oreTier: 'iron', count: 5, margin: 5.0 },
  { zone: 'summit', kind: 'rock', oreTier: 'mithril', count: 4, margin: 5.0 },
  // The Ashlands (Wilderness): magic trees and runite veins.
  { zone: 'wilderness', kind: 'magic', count: 7, margin: 5.2 },
  { zone: 'wilderness', kind: 'rock', oreTier: 'runite', count: 7, margin: 5.2 },
  { zone: 'wilderness', kind: 'normal', count: 2, margin: 5.2 },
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
        const extra = road.halfWidth - 5;
        const d = pointSegmentDistance(x, z, a[0], a[1], b[0], b[1]) - extra;
        if (d < best) best = d;
      }
    }
    return best;
  };

  const clearOfKeyPlaces = (x: number, z: number, extra: number): boolean => {
    // Fixed biome landmarks mirror buildBiomeProps().
    const quarry = ZONES.find((zone) => zone.id === 'quarry')!;
    const woods = ZONES.find((zone) => zone.id === 'woods')!;
    const outpost = ZONES.find((zone) => zone.id === 'outpost')!;
    const fen = ZONES.find((zone) => zone.id === 'fen')!;
    const summit = ZONES.find((zone) => zone.id === 'summit')!;
    if (Math.hypot(x - GUILD_YARD.x, z - GUILD_YARD.z) < GUILD_YARD.radius + 2.0 + extra) return false;
    if (Math.hypot(x - SHORTCUT_GATE.x, z - SHORTCUT_GATE.z) < 3.4 + extra) return false;
    if (
      Math.abs(x - PASTURE.x) < PASTURE.halfW + 2.4 + extra &&
      Math.abs(z - PASTURE.z) < PASTURE.halfD + 2.4 + extra
    ) {
      return false;
    }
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
      if (Math.hypot(x - station.x, z - station.z) < station.radius + 3.4 + extra) return false;
    }
    for (const building of VILLAGE_BUILDINGS) {
      if (Math.hypot(x - building.x, z - building.z) < building.radius + 3.0 + extra) return false;
    }
    for (const building of FACTION_BUILDINGS) {
      if (Math.hypot(x - building.x, z - building.z) < building.radius + 3.4 + extra) return false;
    }
    for (const spot of FISHING_SPOTS) {
      if (Math.hypot(x - spot.x, z - spot.z) < 2.6 + extra) return false;
    }
    for (const spawn of SPAWN_POINTS) {
      if (Math.hypot(x - spawn.x, z - spawn.z) < 4.2 + extra) return false;
    }
    for (const boss of BOSS_DEFS) {
      if (Math.hypot(x - boss.x, z - boss.z) < 8.2 + extra) return false;
    }
    for (const enemy of ENEMY_SPAWNS) {
      if (Math.hypot(x - enemy.home.x, z - enemy.home.z) < 2.6 + extra) return false;
    }
    for (const arch of ARCHWAYS) {
      if (Math.hypot(x - arch.x, z - arch.z) < 5.4 + extra) return false;
    }
    for (const angle of [2.55, 3.95, 5.45]) {
      const sx = CAMPFIRE.x + Math.cos(angle) * 2.78;
      const sz = CAMPFIRE.z + Math.sin(angle) * 2.78;
      if (Math.hypot(x - sx, z - sz) < 1.6 + extra) return false;
    }
    if (distanceToRoad(x, z) < 5.6 + extra * 0.4) return false;
    if (distanceToWater(x, z) < 2.2 + extra) return false;
    if (isOnBridge(x, z, 4.0 + extra)) return false;
    if (isOnDock(x, z, 3.0 + extra)) return false;
    return true;
  };

  const tooClose = (x: number, z: number, colRadius: number): boolean => {
    for (const tree of trees) {
      if (Math.hypot(tree.x - x, tree.z - z) < 2.9 + colRadius) return true;
    }
    for (const rock of rocks) {
      if (Math.hypot(rock.x - x, rock.z - z) < 2.85 + colRadius) return true;
    }
    return false;
  };

  for (const rule of PLACEMENT_PLAN) {
    const zone = ZONES.find((z) => z.id === rule.zone);
    if (!zone) continue;
    for (let i = 0; i < rule.count; i++) {
      let placed = false;
      for (let attempt = 0; attempt < 8000 && !placed; attempt++) {
        const angle = rng() * TAU;
        const radius = Math.sqrt(rng()) * (zone.radius - rule.margin);
        const x = zone.x + Math.cos(angle) * radius;
        const z = zone.z + Math.sin(angle) * radius;
        const variant = Math.floor(rng() * 3);
        const rotation = rng() * TAU;
        if (rule.kind === 'rock') {
          const oreTier = rule.oreTier ?? 'copper';
          const scale = (oreTier === 'runite' ? 1.04 : oreTier === 'iron' ? 0.96 : oreTier === 'mithril' ? 0.98 : 0.86) + rng() * 0.32;
          const colRadius = 1.08 * scale;
          if (!clearOfKeyPlaces(x, z, colRadius)) continue;
          if (tooClose(x, z, colRadius)) continue;
          rocks.push({
            id: `rock-${oreTier}-${rocks.length + 1}`,
            kind: 'rock',
            oreTier,
            x,
            z,
            scale,
            radius: colRadius,
            rotation,
            maxHits: ORE_INFO[oreTier].hits,
            variant,
          });
        } else {
          const treeKind = rule.kind as TreeKind;
          const scale = treeKind === 'magic' ? 1.0 + rng() * 0.26 : treeKind === 'yew' ? 0.9 + rng() * 0.24 : treeKind === 'willow' ? 0.9 + rng() * 0.26 : 0.86 + rng() * 0.3;
          const colRadius = (treeKind === 'normal' ? 0.6 : treeKind === 'oak' ? 0.72 : treeKind === 'magic' ? 0.8 : 0.68) * scale;
          if (!clearOfKeyPlaces(x, z, colRadius)) continue;
          if (tooClose(x, z, colRadius)) continue;
          trees.push({
            id: `tree-${treeKind}-${trees.length + 1}`,
            kind: treeKind,
            x,
            z,
            scale,
            radius: colRadius,
            rotation,
            maxHits: TREE_INFO[treeKind].hits,
            variant,
          });
        }
        placed = true;
      }
    }
  }

  // Transition fillers: trees, copper and iron boulders between the villages
  // so no trail feels empty. Authored in the 420 design space and scaled once.
  const transitionFillers: Array<{ kind: ResourceKind; oreTier?: OreKind; x: number; z: number }> = [
    { kind: 'normal', x: -100.0, z: 13.3 }, { kind: 'oak', x: -106.7, z: 40.0 }, { kind: 'normal', x: -73.3, z: 46.7 },
    { kind: 'oak', x: -86.7, z: 20.0 }, { kind: 'normal', x: -53.3, z: 53.3 }, { kind: 'oak', x: -40.0, z: 24.0 },
    { kind: 'normal', x: -26.7, z: 12.0 }, { kind: 'oak', x: -6.7, z: 20.0 }, { kind: 'normal', x: 13.3, z: 46.7 },
    { kind: 'normal', x: 33.3, z: 40.0 }, { kind: 'oak', x: 46.7, z: 20.0 }, { kind: 'normal', x: 73.3, z: 13.3 },
    { kind: 'oak', x: 93.3, z: 40.0 }, { kind: 'willow', x: 106.7, z: 6.7 }, { kind: 'normal', x: 60.0, z: -6.7 },
    { kind: 'normal', x: 13.3, z: -13.3 }, { kind: 'oak', x: -13.3, z: -46.7 }, { kind: 'normal', x: -46.7, z: -40.0 },
    { kind: 'oak', x: -73.3, z: -20.0 }, { kind: 'normal', x: 20.0, z: -53.3 }, { kind: 'oak', x: 53.3, z: -40.0 },
    { kind: 'normal', x: 80.0, z: -13.3 }, { kind: 'oak', x: -93.3, z: -13.3 }, { kind: 'willow', x: -60.0, z: 86.7 },
    { kind: 'normal', x: 40.0, z: 66.7 }, { kind: 'oak', x: 100.0, z: 80.0 }, { kind: 'normal', x: 20.0, z: 86.7 },
    { kind: 'normal', x: -6.7, z: -93.3 }, { kind: 'oak', x: 46.7, z: -86.7 }, { kind: 'normal', x: 93.3, z: -66.7 },
    { kind: 'oak', x: -86.7, z: -66.7 }, { kind: 'normal', x: 0.0, z: -66.7 },
    { kind: 'rock', oreTier: 'copper', x: -93.3, z: 33.3 }, { kind: 'rock', oreTier: 'copper', x: -60.0, z: 40.0 },
    { kind: 'rock', oreTier: 'copper', x: -13.3, z: 40.0 }, { kind: 'rock', oreTier: 'copper', x: 26.7, z: 33.3 },
    { kind: 'rock', oreTier: 'copper', x: 66.7, z: 26.7 }, { kind: 'rock', oreTier: 'copper', x: 86.7, z: 46.7 },
    { kind: 'rock', oreTier: 'copper', x: -66.7, z: -33.3 }, { kind: 'rock', oreTier: 'copper', x: 40.0, z: -13.3 },
    { kind: 'rock', oreTier: 'iron', x: -80.0, z: 26.7 }, { kind: 'rock', oreTier: 'iron', x: -26.7, z: 46.7 },
    { kind: 'rock', oreTier: 'iron', x: 13.3, z: 33.3 }, { kind: 'rock', oreTier: 'iron', x: 53.3, z: 30.0 },
    { kind: 'rock', oreTier: 'iron', x: 100.0, z: 53.3 }, { kind: 'rock', oreTier: 'iron', x: 66.7, z: -20.0 },
    { kind: 'rock', oreTier: 'iron', x: 6.7, z: -40.0 }, { kind: 'rock', oreTier: 'iron', x: 86.7, z: -6.7 },
  ];
  for (const filler of transitionFillers) {
    const x = filler.x;
    const z = filler.z;
    const rotation = rng() * TAU;
    const variant = Math.floor(rng() * 3);
    if (filler.kind === 'rock') {
      const oreTier = filler.oreTier ?? 'copper';
      const scale = 0.86 + rng() * 0.28;
      const colRadius = 1.08 * scale;
      if (!clearOfKeyPlaces(x, z, colRadius) || tooClose(x, z, colRadius)) continue;
      rocks.push({
        id: `rock-${oreTier}-${rocks.length + 1}`,
        kind: 'rock',
        oreTier,
        x,
        z,
        scale,
        radius: colRadius,
        rotation,
        maxHits: ORE_INFO[oreTier].hits,
        variant,
      });
    } else {
      const treeKind = filler.kind as TreeKind;
      const scale = treeKind === 'normal' ? 0.86 + rng() * 0.3 : 0.9 + rng() * 0.24;
      const colRadius = (treeKind === 'normal' ? 0.6 : 0.7) * scale;
      if (!clearOfKeyPlaces(x, z, colRadius) || tooClose(x, z, colRadius)) continue;
      trees.push({
        id: `tree-${treeKind}-${trees.length + 1}`,
        kind: treeKind,
        x,
        z,
        scale,
        radius: colRadius,
        rotation,
        maxHits: TREE_INFO[treeKind].hits,
        variant,
      });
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
        radius: 1.08 * scale,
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
