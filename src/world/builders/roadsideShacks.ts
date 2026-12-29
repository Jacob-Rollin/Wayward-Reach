// Scenic non-enterable roadside shacks along Wayward Reach's main dirt roads.
// Every placement is validated across the full rotated footprint + 2.0 margin:
// clear of roads/bridges, water, landmarks, pasture fences and boss clearings.
import * as THREE from 'three';
import { gameMaterial, shadowMesh } from '../../game/Character';
import {
  BOSS_DEFS,
  FACTION_BUILDINGS,
  PASTURE,
  ROADS,
  STATIONS,
  SUNVALE,
  VILLAGE_BUILDINGS,
  type RoadDef,
} from '../../game/config';
import { distanceToWater, getTerrainHeight, isOnBridge } from '../terrain';
import { chunkIndexAt } from '../chunks/chunkGrid';
import { GAP_LANDMARKS } from './landmarks';
import { pointSegmentDistance } from './util';
import { applyPbrToMaterial, scaleBoxWallUV } from '../pbrTextures';
import { addAssetPropMesh, addChoppingStumpWithAxe, addKaykitModelMesh, addWroughtIronTorch } from './assetPropKit';
import type { WorldBuilderThis } from './context';

export type ShackKind = 'cottage' | 'woodcutter' | 'prospector';

export interface RoadsideShackSpec {
  id: string;
  name: string;
  kind: ShackKind;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
}

interface CandidateRoad {
  roadId: string;
  kind: ShackKind;
  name: string;
}

const MARGIN = 2.0;

function roadById(id: string): RoadDef | undefined {
  return ROADS.find((road) => road.id === id);
}

function distanceToRoadSegment(x: number, z: number, road: RoadDef): number {
  let best = Infinity;
  for (let i = 0; i < road.points.length - 1; i++) {
    const a = road.points[i];
    const b = road.points[i + 1];
    const d = pointSegmentDistance(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function distanceToAnyRoad(x: number, z: number): number {
  let best = Infinity;
  for (const road of ROADS) {
    const d = distanceToRoadSegment(x, z, road);
    if (d < best) best = d;
  }
  return best;
}

function samplePoint(x: number, z: number, rotation: number, lx: number, lz: number): { x: number; z: number } {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return { x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos };
}

/** Full rotated footprint samples: center, four corners and four edge midpoints. */
export function shackFootprintSamples(spec: Pick<RoadsideShackSpec, 'x' | 'z' | 'rotation' | 'width' | 'depth'>, pad = MARGIN): Array<{ x: number; z: number }> {
  const hw = spec.width / 2 + pad;
  const hd = spec.depth / 2 + pad;
  const local: Array<[number, number]> = [
    [0, 0], [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
    [0, -hd], [hw, 0], [0, hd], [-hw, 0],
  ];
  return local.map(([lx, lz]) => samplePoint(spec.x, spec.z, spec.rotation, lx, lz));
}

function landmarkClear(x: number, z: number, halfExtent: number): boolean {
  const need = halfExtent + 16.0;
  for (const b of [...VILLAGE_BUILDINGS, ...FACTION_BUILDINGS]) {
    if (Math.hypot(x - b.x, z - b.z) < need + Math.max(b.width ?? 0, b.depth ?? 0) / 2) return false;
  }
  for (const s of STATIONS) {
    if (Math.hypot(x - s.x, z - s.z) < need + s.radius) return false;
  }
  for (const ruin of GAP_LANDMARKS.ruins) {
    if (Math.hypot(x - ruin.x, z - ruin.z) < need + 3.0) return false;
  }
  for (const boss of BOSS_DEFS) {
    if (Math.hypot(x - boss.x, z - boss.z) < need + 10.0) return false;
  }
  for (const b of [SUNVALE.barn, SUNVALE.windmill]) {
    if (Math.hypot(x - b.x, z - b.z) < need + 5.0) return false;
  }
  // Fenced pastures: distance to the rectangle (not just its center).
  for (const p of [
    { x: PASTURE.x, z: (PASTURE.z - PASTURE.halfD + PASTURE.z + PASTURE.halfD) / 2, halfW: PASTURE.halfW, halfD: PASTURE.halfD },
    { x: SUNVALE.pasture.x, z: SUNVALE.pasture.z, halfW: SUNVALE.pasture.halfW, halfD: SUNVALE.pasture.halfD },
  ]) {
    const dx = Math.max(Math.abs(x - p.x) - p.halfW, 0);
    const dz = Math.max(Math.abs(z - p.z) - p.halfD, 0);
    if (Math.hypot(dx, dz) < need) return false;
  }
  return true;
}

function candidateValid(spec: RoadsideShackSpec): boolean {
  const hw = spec.width / 2 + MARGIN;
  const hd = spec.depth / 2 + MARGIN;
  const halfExtent = Math.max(hw, hd);
  const samples = shackFootprintSamples(spec, MARGIN);
  for (const p of samples) {
    if (Math.abs(p.x) > 170 || Math.abs(p.z) > 170) return false;
    if (isOnBridge(p.x, p.z, halfExtent + 1.0)) return false;
    if (distanceToWater(p.x, p.z) < halfExtent + 3.5) return false;
    if (distanceToAnyRoad(p.x, p.z) < halfExtent + 3.0) return false;
  }
  if (distanceToAnyRoad(spec.x, spec.z) < halfExtent + 3.0) return false;
  if (isOnBridge(spec.x, spec.z, halfExtent + 2.0)) return false;
  if (!landmarkClear(spec.x, spec.z, halfExtent)) return false;
  return true;
}

function findShack(kind: ShackKind, roadId: string, width: number, depth: number, name: string, index: number, taken: RoadsideShackSpec[]): RoadsideShackSpec | null {
  const road = roadById(roadId);
  if (!road) return null;
  const segments: Array<{ ax: number; az: number; bx: number; bz: number; len: number }> = [];
  let total = 0;
  for (let i = 0; i < road.points.length - 1; i++) {
    const [ax, az] = road.points[i];
    const [bx, bz] = road.points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    segments.push({ ax, az, bx, bz, len });
    total += len;
  }
  const halfExtent = Math.max(width / 2 + MARGIN, depth / 2 + MARGIN);
  // Try several positions along the road, both sides, stepping 3.0 further out on retries.
  for (let step = 0; step < 240; step++) {
    const t = (0.05 + ((step * 0.0617 + index * 0.23) % 0.9)) * total;
    let walked = 0;
    let ax = road.points[0][0], az = road.points[0][1], bx = ax, bz = az;
    for (const seg of segments) {
      if (t <= walked + seg.len || seg === segments[segments.length - 1]) {
        const u = seg.len > 0 ? Math.max(0, Math.min(1, (t - walked) / seg.len)) : 0;
        ax = seg.ax; az = seg.az; bx = seg.bx; bz = seg.bz;
        const px = ax + (bx - ax) * u;
        const pz = az + (bz - az) * u;
        const dirX = bx - ax, dirZ = bz - az;
        const dl = Math.hypot(dirX, dirZ) || 1;
        const nx = -dirZ / dl, nz = dirX / dl;
        const halfDepthPadded = depth / 2 + MARGIN;
        for (const side of [1, -1]) {
          for (let retry = 0; retry <= 3; retry++) {
            // Keep the whole padded footprint at least halfExtent + 3.0 off the road.
            const off = halfDepthPadded + halfExtent + 3.15 + retry * 3.0;
            const x = px + nx * side * off;
            const z = pz + nz * side * off;
            const rotation = Math.atan2(px - x, pz - z);
            const spec: RoadsideShackSpec = {
              id: `${kind}-${index + 1}`, name, kind, x, z, rotation, width, depth,
            };
            if (!candidateValid(spec)) continue;
            if (taken.some((other) => Math.hypot(other.x - x, other.z - z) < 2 * halfExtent + 12)) continue;
            return spec;
          }
        }
        break;
      }
      walked += seg.len;
    }
  }
  return null;
}

function buildShackList(): RoadsideShackSpec[] {
  const plan: Array<{ kind: ShackKind; name: string; roads: string[] }> = [
    { kind: 'cottage', name: 'Riverbend Cottage', roads: ['south-fen-road', 'south-lake-road', 'south-road'] },
    { kind: 'cottage', name: 'Meadowbrook Cottage', roads: ['south-fen-road', 'south-road', 'south-lake-road'] },
    { kind: 'woodcutter', name: 'Mossy Hollow Woodcutter Shack', roads: ['west-road', 'goblin-road', 'east-road'] },
    { kind: 'woodcutter', name: 'Timberline Woodcutter Shack', roads: ['goblin-road', 'west-road', 'north-road'] },
    { kind: 'prospector', name: 'Copperstone Prospector Hut', roads: ['east-road', 'north-road', 'west-road'] },
    { kind: 'prospector', name: 'Northroad Prospector Hut', roads: ['north-road', 'east-road', 'goblin-road'] },
  ];
  const out: RoadsideShackSpec[] = [];
  let cottage = 0, wood = 0, hut = 0;
  for (const entry of plan) {
    const dims: [number, number] = entry.kind === 'cottage' ? [5.2, 4.4] : entry.kind === 'woodcutter' ? [4.8, 4.0] : [4.6, 4.2];
    const idx = entry.kind === 'cottage' ? cottage++ : entry.kind === 'woodcutter' ? wood++ : hut++;
    for (const roadId of entry.roads) {
      const spec = findShack(entry.kind, roadId, dims[0], dims[1], entry.name, idx, out);
      if (spec) {
        if (!out.some((existing) => existing.name === spec.name)) out.push(spec);
        break;
      }
    }
  }
  return out;
}

/** Deterministic validated shack placements (6 when every biome finds clear ground). */
export const ROADSIDE_SHACKS: RoadsideShackSpec[] = buildShackList();

/** True when a point lies inside any shack footprint plus stilted roof/eave margin. */
export function insideRoadsideShackFootprint(x: number, z: number, extra = 2.6): boolean {
  for (const s of ROADSIDE_SHACKS) {
    const dx = x - s.x;
    const dz = z - s.z;
    const cos = Math.cos(s.rotation);
    const sin = Math.sin(s.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= s.width / 2 + extra && Math.abs(lz) <= s.depth / 2 + extra) return true;
  }
  return false;
}

/** Builds all roadside shacks with solid footprint colliders, windows and micro-props. */
export function buildRoadsideShacks(this: WorldBuilderThis): number {
  const world = this;
  const stone = world.shared.stoneMats;
  const wood = world.shared.plankMats;
  const glowWarm = gameMaterial(0xffc76b, { emissive: 0xffa62b, emissiveIntensity: 1.5, roughness: 0.38 });
  const timber = gameMaterial(0x6b4a30, { roughness: 0.93 });
  const timberDark = gameMaterial(0x3f2a1c, { roughness: 0.95 });
  const stoneWall = applyPbrToMaterial(gameMaterial(0x7d7a72, { roughness: 0.97 }), { color: 'stackedBrick', repeatX: 1, repeatY: 1 });
  const cottageWall = applyPbrToMaterial(gameMaterial(0xb9ae9a, { roughness: 0.97 }), { color: 'whitewashedBrick', repeatX: 1, repeatY: 1 });
  const timberWall = applyPbrToMaterial(gameMaterial(0x8a6548, { roughness: 0.95 }), { color: 'medievalRedBrick', repeatX: 1, repeatY: 1 });
  const stoneDark = gameMaterial(0x5b5953, { roughness: 0.97 });
  const roofWood = gameMaterial(0x5b3426, { roughness: 0.93 });
  const roofMoss = gameMaterial(0x4c5b36, { roughness: 0.96 });
  const roofSlate = gameMaterial(0x4a4f55, { roughness: 0.94 });
  const iron = gameMaterial(0x3d444c, { roughness: 0.42, metalness: 0.55 });
  for (const spec of ROADSIDE_SHACKS) {
    const y = getTerrainHeight(spec.x, spec.z);
    const group = new THREE.Group();
    group.name = `RoadsideShack-${spec.id}`;
    group.position.set(spec.x, y, spec.z);
    group.rotation.y = spec.rotation;
    const w = spec.width;
    const d = spec.depth;
    const doorW = 1.05;
    // Closed plank door + lit windows are now delivered by the sculpted
    // KayKit Medieval Hexagon shell below (no primitive box-and-cone house).
    // Asset-First: sculpted KayKit Medieval Hexagon house (5.5-6.5 tall,
    // castShadow + receiveShadow, grounded at box.min.y = 0).
    const houseKey = spec.kind === 'cottage' ? 'prop.kaykitHomeA' : spec.kind === 'woodcutter' ? 'prop.kaykitHomeB' : 'prop.kaykitHomeC';
    const houseHeight = spec.kind === 'prospector' ? 5.6 : 5.85;
    const shell = addKaykitModelMesh(group, houseKey, houseHeight, 0, 0, 0, 0, `KaykitRoadsideShack-${spec.id}`);
    if (!shell) {
      // Emergency fallback only if the sculpted GLB failed to load.
      const wallH = 2.65;
      const wallMat = spec.kind === 'prospector' ? stoneWall : spec.kind === 'cottage' ? cottageWall : timberWall;
      const roofMat = spec.kind === 'woodcutter' ? roofMoss : spec.kind === 'prospector' ? roofSlate : roofWood;
      const wallGeo = new THREE.BoxGeometry(w, wallH, d);
      scaleBoxWallUV(wallGeo, w, wallH, d, 3.0);
      shadowMesh(group, wallGeo, wallMat, 0, 0.22 + wallH / 2, 0);
      const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.65, 4);
      const roofMesh = shadowMesh(group, roofGeo, roofMat, 0, 0.22 + wallH + 0.8, 0);
      roofMesh.rotation.y = Math.PI / 4;
    }
    // Warm lantern glow beside the doorway.
    shadowMesh(group, new THREE.BoxGeometry(0.2, 0.26, 0.2), glowWarm, doorW / 2 + 0.55, 1.65, d / 2 + 0.32);
    shadowMesh(group, new THREE.BoxGeometry(0.28, 0.07, 0.28), iron, doorW / 2 + 0.55, 1.83, d / 2 + 0.32);

    // Biome micro-props around the shack.
    const propX = w / 2 + 1.3;
    if (spec.kind === 'cottage') {
      addAssetPropMesh(group, 'logStack', -propX - 0.15, 0, d * 0.22, 0.18, 0.95);
      addAssetPropMesh(group, 'barrel', propX, 0, d * 0.28 - 0.2, 0.2, 0.95);
      addWroughtIronTorch(group, doorW / 2 + 0.55, 0, d / 2 + 0.34, 0, 0.9);
      addAssetPropMesh(group, 'wheelbarrow', propX + 0.15, 0, -d * 0.1, 0.5, 0.95);
    } else if (spec.kind === 'woodcutter') {
      addAssetPropMesh(group, 'logStack', propX + 0.1, 0, d * 0.22, Math.PI / 2, 0.95);
      // Chopping stump + fallen log + forged-steel axe embedded into the stump top.
      addChoppingStumpWithAxe(group, -propX + 0.15, 0, d * 0.32 + 0.12, 0.3, 1.0);
      addWroughtIronTorch(group, -doorW / 2 - 0.55, 0, d / 2 + 0.34, 0, 0.9);
    } else {
      addAssetPropMesh(group, 'crate', propX + 0.15, 0, d * 0.3, 0.14, 0.95);
      addAssetPropMesh(group, 'crate', propX + 0.24, 0, d * 0.3 - 0.82, -0.12, 0.85);
      addAssetPropMesh(group, 'barrel', propX + 0.75, 0, d * 0.02, 0.4, 0.9);
      // Hitching post: sculpted KayKit timber rail for the prospector's pack mule.
      addAssetPropMesh(group, 'log', -propX - 0.3, 1.0, -0.1, Math.PI / 2, 2.3);
      const signA = addAssetPropMesh(group, 'signpost', doorW / 2 + 0.65, 0, d / 2 + 0.72, 0.12, 0.74);
      void signA;
    }

    const index = Math.max(0, Math.min(world.chunkGroups.length - 1, chunkIndexAt(spec.x, spec.z)));
    world.chunkGroups[index]?.add(group);
    if (!world.chunkGroups[index]) world.root.add(group);
    // Solid rectangular footprint colliders: perimeter segments seal the exact
    // rotated footprint, with a grid of circles filling the interior.
    const corners = [
      samplePoint(spec.x, spec.z, spec.rotation, -w / 2, -d / 2),
      samplePoint(spec.x, spec.z, spec.rotation, w / 2, -d / 2),
      samplePoint(spec.x, spec.z, spec.rotation, w / 2, d / 2),
      samplePoint(spec.x, spec.z, spec.rotation, -w / 2, d / 2),
    ];
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % corners.length];
      world.colliders.push({
        x: a.x, z: a.z, x2: b.x, z2: b.z, radius: 0.22,
        tag: `roadside-shack-${spec.kind}-footprint`,
      });
    }
    const cols = 3, rows = 2;
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        const lx = (ix - (cols - 1) / 2) * (w / cols);
        const lz = (iz - (rows - 1) / 2) * (d / rows);
        const p = samplePoint(spec.x, spec.z, spec.rotation, lx, lz);
        world.colliders.push({
          x: p.x,
          z: p.z,
          radius: Math.max(w / cols, d / rows) * 0.56,
          tag: `roadside-shack-${spec.kind}`,
        });
      }
    }
  }
  return ROADSIDE_SHACKS.length;
}
