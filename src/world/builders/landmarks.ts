import * as THREE from 'three';
import {
  ARCHWAYS,
  BOSS_DEFS,
  CALDERA_CLEARING,
  ENEMY_SPAWNS,
  FISHING_SPOTS,
  GUILD_YARD,
  MAP_HALF,
  PASTURE,
  PLAZA_RADIUS,
  ROADS,
  SHORTCUT_GATE,
  SPAWN_POINTS,
  STATIONS,
  VILLAGE_CENTER,
  VILLAGE_WELL,
  ZONES,
  insideBuildingBounds,
} from '../../game/config';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import { distanceToWater, getTerrainHeight, isOnBridge, isOnDock } from '../terrain';
import type { WorldBuilderThis } from './context';
import { ensureRockBoxUV, mulberry32 } from './util';
import { weatheredGraniteMaterial } from '../materials';
import { applyPbrToMaterial, scaleBoxWallUV, scaleCylinderWallUV } from '../pbrTextures';
import { bakedPropGeometry } from '../../engine/GltfLibrary';
import { paintedPropMaterial } from '../propKit';
import { addAssetPropMesh } from './assetPropKit';

// KayKit sculpted rock geometry cache for quarry ledges, pass outcrops, summit
// crags and gap boulders. Tinted with the granite palette (never pitch-black).
const GRANITE_ROCK_TINTS = [0x8e98a6, 0x8e98a6, 0x8e98a6, 0x8e98a6];
const landmarkRockGeos: Array<THREE.BufferGeometry | null> = [];
function getLandmarkRockGeo(variant: number): THREE.BufferGeometry | null {
  const idx = ((variant % 4) + 4) % 4;
  if (landmarkRockGeos[idx] !== undefined) return landmarkRockGeos[idx];
  const keys = ['prop.kaykitRock', 'prop.kaykitRock2', 'prop.kaykitRock3'] as const;
  let geo: THREE.BufferGeometry | null = null;
  try {
    geo = bakedPropGeometry(keys[idx % keys.length], {
      height: 1.0,
      uniformTint: GRANITE_ROCK_TINTS[idx],
      tintStrength: 0.74,
      maxTriangles: 360,
    });
    if (geo) ensureRockBoxUV(geo, 1.0);
  } catch {
    geo = null;
  }
  landmarkRockGeos[idx] = geo;
  return geo;
}

/** Adds one granite-tinted sculpted KayKit rock mesh, grounded at local y = 0. */
function addSculptedRock(
  parent: THREE.Object3D,
  variant: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rotY: number,
): THREE.Mesh | null {
  const geo = getLandmarkRockGeo(variant);
  if (!geo) return null;
  const mesh = new THREE.Mesh(geo, weatheredGraniteMaterial());
  mesh.name = `KaykitLandmarkRock-${variant}`;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------------------
// Gap landmarks: deterministic ruin sites and mossy boulders in the open
// stretches between Goblin Outpost, Ashlands, Whispering Woods and the meadow.
// Shared with resourceLayout.ts so trees and ore never spawn inside them.
// ---------------------------------------------------------------------------

export interface GapRuin {
  x: number;
  z: number;
  rot: number;
}

export interface GapBoulder {
  x: number;
  z: number;
  scale: number;
  h: number;
  r: number;
  variant: number;
  moss: boolean;
}

function gapSegmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  let t = lenSq > 0 ? (wx * vx + wz * vz) / lenSq : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function gapRoadDistance(x: number, z: number): number {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const d = gapSegmentDistance(x, z, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** True when an overworld gap feature fits without touching roads, water, buildings or arenas. */
function gapClearanceOk(x: number, z: number, pad: number): boolean {
  if (Math.abs(x) > MAP_HALF - 6 || Math.abs(z) > MAP_HALF - 6) return false;
  if (gapRoadDistance(x, z) < Math.max(5.5, 5.2 + pad)) return false;
  if (distanceToWater(x, z) < 5.0 + pad) return false;
  if (isOnBridge(x, z, 4.0 + pad) || isOnDock(x, z, 4.0 + pad)) return false;
  for (const station of STATIONS) {
    if (Math.abs(station.x) > 400 || Math.abs(station.z) > 400) continue;
    if (Math.hypot(x - station.x, z - station.z) < station.radius + 4.2 + pad) return false;
  }
  if (insideBuildingBounds(x, z, 2.5 + pad)) return false;
  if (
    Math.abs(x - PASTURE.x) < PASTURE.halfW + 3.6 + pad &&
    Math.abs(z - PASTURE.z) < PASTURE.halfD + 3.6 + pad
  ) {
    return false;
  }
  if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 4.2 + pad) return false;
  if (Math.hypot(x - VILLAGE_WELL.x, z - VILLAGE_WELL.z) < 4.0 + pad) return false;
  if (Math.hypot(x - GUILD_YARD.x, z - GUILD_YARD.z) < GUILD_YARD.radius + 3.0 + pad) return false;
  if (Math.hypot(x - SHORTCUT_GATE.x, z - SHORTCUT_GATE.z) < 4.6 + pad) return false;
  if (Math.hypot(x - CALDERA_CLEARING.x, z - CALDERA_CLEARING.z) <= CALDERA_CLEARING.clearRadius + 1.0) return false;
  for (const arch of ARCHWAYS) {
    if (Math.hypot(x - arch.x, z - arch.z) < 6.5 + pad) return false;
  }
  for (const spawn of SPAWN_POINTS) {
    if (Math.hypot(x - spawn.x, z - spawn.z) < 4.5 + pad) return false;
  }
  for (const boss of BOSS_DEFS) {
    if (Math.abs(boss.x) > 400) continue;
    if (Math.hypot(x - boss.x, z - boss.z) < 10.0 + pad) return false;
  }
  for (const spot of FISHING_SPOTS) {
    if (Math.hypot(x - spot.x, z - spot.z) < 3.2 + pad) return false;
  }
  for (const enemy of ENEMY_SPAWNS) {
    if (Math.hypot(x - enemy.home.x, z - enemy.home.z) < 4.6 + pad) return false;
  }
  return true;
}

export const GAP_LANDMARKS: { ruins: GapRuin[]; boulders: GapBoulder[] } = (() => {
  const ruins: GapRuin[] = [];
  const ruinCandidates: Array<GapRuin & { alt: GapRuin }> = [
    { x: -62, z: -28, rot: -0.55, alt: { x: -68, z: -24, rot: -0.55 } },
    { x: -28, z: -62, rot: 0.35, alt: { x: -24, z: -68, rot: 0.35 } },
    { x: 32, z: -46, rot: 0.95, alt: { x: 34, z: -52, rot: 0.95 } },
    { x: 56, z: -74, rot: -0.2, alt: { x: 50, z: -76, rot: -0.2 } },
    { x: -6, z: -84, rot: 0.15, alt: { x: 2, z: -80, rot: 0.15 } },
    { x: -80, z: -36, rot: -0.35, alt: { x: -78, z: -42, rot: -0.35 } },
  ];
  for (const candidate of ruinCandidates) {
    const site = gapClearanceOk(candidate.x, candidate.z, 2.6)
      ? candidate
      : gapClearanceOk(candidate.alt.x, candidate.alt.z, 2.6)
        ? candidate.alt
        : null;
    if (!site) continue;
    if (ruins.some((ruin) => Math.hypot(ruin.x - site.x, ruin.z - site.z) < 8)) continue;
    ruins.push({ x: site.x, z: site.z, rot: site.rot });
  }

  const boulders: GapBoulder[] = [];
  const rng = mulberry32(0x9e3779b1);
  const gapCenters: Array<[number, number]> = [
    [-70, -34], [-48, -52], [-74, -58], [-36, -26], [-14, -50], [-48, -14],
    [14, -54], [40, -32], [58, -56], [30, -72], [-10, -76], [-62, -8],
    [-56, -64], [66, -44], [-24, -22], [20, -22],
  ];
  const TARGET_BOULDERS = 32;
  for (let attempt = 0; attempt < 9000 && boulders.length < TARGET_BOULDERS; attempt++) {
    const center = gapCenters[Math.floor(rng() * gapCenters.length)];
    const angle = rng() * TAU;
    const radius = Math.sqrt(rng()) * 9.5;
    const x = center[0] + Math.cos(angle) * radius;
    const z = center[1] + Math.sin(angle) * radius;
    const scale = 0.7 + rng() * 1.0;
    const h = 0.7 + rng() * 0.9;
    const r = Math.max(0.55, scale * 0.72);
    const variant = Math.floor(rng() * 3);
    const moss = rng() < 0.55;
    if (!gapClearanceOk(x, z, r * 0.5 + 0.4)) continue;
    if (ruins.some((ruin) => Math.hypot(ruin.x - x, ruin.z - z) < 5.4)) continue;
    if (boulders.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r + 1.3)) continue;
    boulders.push({ x, z, scale, h, r, variant, moss });
  }
  return { ruins, boulders };
})();

/** Glowing red skull marker used for the Ashlands enclosure. */
function addRedSkullMarker(
  world: WorldBuilderThis,
  x: number,
  z: number,
  facing: number,
  scale: number,
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = facing;
  group.scale.setScalar(scale);
  world.root.add(group);
  const stakeMat = world.shared.barkDark ?? gameMaterial(0x2e2422, { roughness: 0.96 });
  const boneMat = gameMaterial(0x3a2a28, { roughness: 0.92 });
  const skullMat = gameMaterial(0xc93a2c, { emissive: 0x9c1d12, emissiveIntensity: 0.95, roughness: 0.78 });
  // Riven stake and crossbar.
  shadowMesh(group, new THREE.CylinderGeometry(0.075, 0.105, 1.95, 5), stakeMat, 0, 0.98, 0);
  shadowMesh(group, new THREE.BoxGeometry(0.95, 0.13, 0.11), stakeMat, 0, 1.5, 0);
  const brace = shadowMesh(group, new THREE.BoxGeometry(0.12, 0.7, 0.1), stakeMat, 0, 1.2, 0.12);
  brace.rotation.x = 0.35;
  // Skull with horns and jaw.
  const skull = shadowMesh(group, new THREE.IcosahedronGeometry(0.27, 1), skullMat, 0, 1.86, 0.04);
  skull.scale.set(0.94, 1.06, 0.88);
  for (const side of [-1, 1]) {
    const horn = shadowMesh(group, new THREE.ConeGeometry(0.085, 0.44, 5), boneMat, side * 0.27, 2.04, 0.02);
    horn.rotation.z = -side * 0.7;
  }
  world.colliders.push({ x, z, radius: 0.35 * scale, tag: 'ashlands-skull' });
}

/** Pile of stones with a burning torch for the summit switchback path. */
function addPassCairn(world: WorldBuilderThis, x: number, z: number, seed: number): void {
  const rng = mulberry32((seed * 2654435761) >>> 0);
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rng() * TAU;
  world.root.add(group);
  const rock = world.shared.rockMats ?? [gameMaterial(0x6d675e, { roughness: 0.96 })];
  const layers: Array<[number, number, number, number]> = [
    [0.46, 0.0, 0.34, 0],
    [0.36, 0.3, 0.3, 0.5],
    [0.29, 0.56, 0.26, 0.4],
    [0.21, 0.78, 0.2, 0.6],
  ];
  for (let i = 0; i < layers.length; i++) {
    const [r, y, h, off] = layers[i];
    const stone = shadowMesh(
      group,
      new THREE.DodecahedronGeometry(r, 0),
      rock[i % rock.length],
      Math.sin(seed + i * 1.7) * off * 0.35,
      y + h * 0.5,
      Math.cos(seed * 0.7 + i * 2.1) * off * 0.35,
    );
    stone.scale.set(1.15, 0.8, 1.05);
  }
  // Torch stake and flame.
  shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.07, 1.25, 5), world.shared.barkDark, 0, 1.42, 0);
  shadowMesh(group, new THREE.CylinderGeometry(0.12, 0.08, 0.2, 6), gameMaterial(0x2f2826, { roughness: 0.9 }), 0, 2.04, 0);
  const flameMat = gameMaterial(0xff8a2e, { emissive: 0xf2541a, emissiveIntensity: 1.05, roughness: 0.6 });
  const flame = shadowMesh(group, new THREE.OctahedronGeometry(0.2, 0), flameMat, 0, 2.28, 0);
  flame.scale.set(0.85, 1.5, 0.85);
  world.colliders.push({ x, z, radius: 0.62, tag: 'summit-cairn' });
}

/**
 * Atlas landmarks for the overworld:
 * - curved red skull ring enclosing the Ashlands and Chaos Titan
 * - carved stone stairs and the rocky plateau ledge on the east quarry road
 * - stone cairns, torch posts and rock outcrops along the north-west switchbacks
 * - basalt rim and glowing lava cracks around the Scorched Summit
 * - a small crossroads signpost north of Emberwood Village
 * Static geometry only: the World static-merge step folds these into chunk draws.
 */
export function buildAtlasLandmarks(this: WorldBuilderThis): void {
  const world: WorldBuilderThis = this;
  const rng = mulberry32(0x5a7b17 ^ 0xa711a5);
  const rock = world.shared.rockMats ?? [gameMaterial(0x6d675e, { roughness: 0.96 })];
  // Global road clearance: no atlas landmark ever comes closer than 5.5 to a road centreline.
  const roadClearance = (x: number, z: number, min: number): boolean => world.distanceToAnyRoad(x, z) >= Math.max(5.5, min);
  const insideMap = (x: number, z: number, pad = 3): boolean =>
    Math.abs(x) <= MAP_HALF - pad && Math.abs(z) <= MAP_HALF - pad;

  // -------------------------------------------------------------------------
  // 1. Ashlands red skull ring (north-east wilderness)
  // -------------------------------------------------------------------------
  const titan = { x: 108, z: -100 };
  const innerRingRadius = 17;
  // Curved ring around the Chaos Titan arena with a gap on the south-west arc
  // (140..200 degrees) where the Ashlands road reaches the arena.
  const gapStart = (140 * Math.PI) / 180;
  const gapEnd = (200 * Math.PI) / 180;
  const innerCount = 13;
  for (let i = 0; i < innerCount; i++) {
    const angle = gapEnd + ((TAU - gapEnd + gapStart) * (i + 0.5)) / innerCount;
    const x = titan.x + Math.cos(angle) * innerRingRadius;
    const z = titan.z + Math.sin(angle) * innerRingRadius;
    if (!insideMap(x, z, 3)) continue;
    if (!roadClearance(x, z, 3.4)) continue;
    if (distanceToWater(x, z) < 1.4) continue;
    addRedSkullMarker(world, x, z, Math.atan2(titan.x - x, titan.z - z), 1.05 + rng() * 0.16);
  }
  // Outer curved arc along the wilderness boundary facing the map centre.
  const ash = ZONES.find((zone) => zone.id === 'wilderness') ?? { x: 78, z: -98, radius: 38 };
  const outerRadius = 32.5;
  const outerStart = (185 * Math.PI) / 180;
  const outerEnd = (345 * Math.PI) / 180;
  const outerCount = 13;
  for (let i = 0; i < outerCount; i++) {
    const angle = outerStart + ((outerEnd - outerStart) * i) / (outerCount - 1);
    const x = ash.x + Math.cos(angle) * outerRadius;
    const z = ash.z + Math.sin(angle) * outerRadius;
    if (!insideMap(x, z, 3)) continue;
    if (!roadClearance(x, z, 4.6)) continue;
    if (distanceToWater(x, z) < 1.6) continue;
    // Never place a boundary skull inside the Chaos Titan arena or the inner ring.
    if (Math.hypot(x - titan.x, z - titan.z) < innerRingRadius + 2.0) continue;
    addRedSkullMarker(world, x, z, Math.atan2(ash.x - x, ash.z - z), 0.95 + rng() * 0.14);
  }

  // -------------------------------------------------------------------------
  // 2. East plateau: carved stone stairs on the Quarry Road + ledge band
  // -------------------------------------------------------------------------
  const quarryRoad = ROADS.find((entry) => entry.id === 'village-quarry');
  if (quarryRoad) {
    // Road climbs onto the plateau past (81,-13) -> (84,-18) -> (88,-28). The
    // flight sits on the straight climb just below the quarry rim, clear of
    // the Ashlands fork that runs parallel on the west at x ~ 80.
    const stairCenter = { x: 89.09, z: -32.35 };
    const dir = { x: 0.2054, z: -0.9787 }; // unit vector along the road climb
    const perp = { x: 0.9787, z: 0.2054 }; // unit vector across the road
    const along = (t: number, p = 0): { x: number; z: number } => ({
      x: stairCenter.x + dir.x * t + perp.x * p,
      z: stairCenter.z + dir.z * t + perp.z * p,
    });
    const rotY = Math.atan2(dir.x, dir.z);
    const stairMatA = world.shared.stoneMats?.[1] ?? gameMaterial(0x8f897d, { roughness: 0.95 });
    const stairMatB = world.shared.stoneMats?.[2] ?? gameMaterial(0xa19b8d, { roughness: 0.95 });
    const trimMat = world.shared.barkDark ?? gameMaterial(0x4c3a2c, { roughness: 0.95 });
    const stepCount = 8;
    const stepDepth = 0.6;
    for (let i = 0; i < stepCount; i++) {
      const t = (i - (stepCount - 1) / 2) * (stepDepth + 0.02);
      const p = along(t);
      const top = 0.06 + i * 0.032;
      const step = shadowMesh(
        world.root,
        new THREE.BoxGeometry(6.6, 0.16, stepDepth),
        i % 2 === 0 ? stairMatA : stairMatB,
        p.x,
        top - 0.08,
        p.z,
      );
      step.rotation.y = rotY;
    }
    // Carved flanking retaining walls and newel pillars (colliders keep the
    // hero on the walkable stair flight).
    const wallSpan = stepCount * (stepDepth + 0.02) + 1.0;
    for (const side of [-1, 1]) {
      const wallP = along(0, side * 3.85);
      const wall = shadowMesh(world.root, new THREE.BoxGeometry(0.62, 1.2, wallSpan), stairMatA, wallP.x, 0.6, wallP.z);
      wall.rotation.y = rotY;
      const cap = shadowMesh(world.root, new THREE.BoxGeometry(0.74, 0.16, wallSpan + 0.12), stairMatB, wallP.x, 1.28, wallP.z);
      cap.rotation.y = rotY;
      // Carved rune band inset on the outer face of each retaining wall.
      const bandP = along(0, side * (3.85 + 0.34));
      const band = shadowMesh(
        world.root,
        new THREE.BoxGeometry(0.06, 0.22, wallSpan - 0.5),
        gameMaterial(0x5f4b38, { roughness: 0.9 }),
        bandP.x,
        0.72,
        bandP.z,
      );
      band.rotation.y = rotY;
      for (const end of [-1, 1]) {
        const post = along(end * (wallSpan / 2), side * 3.85);
        shadowMesh(world.root, new THREE.BoxGeometry(0.92, 1.55, 0.92), stairMatB, post.x, 0.78, post.z);
        const capStone = shadowMesh(world.root, new THREE.ConeGeometry(0.62, 0.5, 4), stairMatA, post.x, 1.8, post.z);
        capStone.rotation.y = Math.PI / 4;
        const rune = shadowMesh(
          world.root,
          new THREE.OctahedronGeometry(0.17, 0),
          world.shared.glowOrange ?? gameMaterial(0xffa64d, { emissive: 0xd96a1a, emissiveIntensity: 0.8 }),
          post.x,
          1.58,
          post.z,
        );
        rune.scale.set(0.6, 1.1, 0.6);
      }
      const a = along(-wallSpan / 2, side * 3.85);
      const b = along(wallSpan / 2, side * 3.85);
      world.colliders.push({ x: a.x, z: a.z, x2: b.x, z2: b.z, radius: 0.42, tag: 'plateau-wall' });
    }
    // Rocky ledge band running out from both stair walls so the quarry reads
    // as a raised plateau. Road gaps are skipped (the Ashlands fork passes on
    // the west), and colliders stay clear of the walkable road surface.
    for (const ridgeSide of [-1, 1]) {
      for (let d = 5.2; d <= 24; d += 2.5) {
        const t = (rng() - 0.5) * 2.0;
        const p = along(t, ridgeSide * d);
        if (!insideMap(p.x, p.z, 4)) continue;
        if (!roadClearance(p.x, p.z, 4.3)) continue;
        if (distanceToWater(p.x, p.z) < 5.0) continue;
        const s = 0.95 + rng() * 0.85;
        const h = 1.1 + rng() * 1.9;
        let rockMesh = addSculptedRock(
          world.root,
          Math.floor(rng() * 3),
          p.x,
          getTerrainHeight(p.x, p.z),
          p.z,
          s * 1.1,
          h * 0.9,
          s * 1.0,
          rng() * TAU,
        );
        if (!rockMesh) {
          rockMesh = shadowMesh(world.root, new THREE.DodecahedronGeometry(1, 0), rock[Math.floor(rng() * rock.length)], p.x, h * 0.42, p.z);
          rockMesh.scale.set(s * 1.15, h * 0.62, s * 1.05);
          rockMesh.rotation.set((rng() - 0.5) * 0.2, rng() * TAU, (rng() - 0.5) * 0.18);
        }
        rockMesh.geometry.computeBoundingBox();
        const rbox = rockMesh.geometry.boundingBox;
        const rhw = rbox ? ((rbox.max.x - rbox.min.x) / 2) * rockMesh.scale.x : s * 1.15;
        const rhd = rbox ? ((rbox.max.z - rbox.min.z) / 2) * rockMesh.scale.z : s * 1.05;
        world.colliders.push({ x: p.x, z: p.z, radius: Math.max(rhw, rhd) * 0.85, tag: 'plateau-ledge' });
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. North-west switchback pass to the Scorched Summit
  // -------------------------------------------------------------------------
  const passRoad = ROADS.find((entry) => entry.id === 'outpost-summit');
  if (passRoad) {
    const pts = passRoad.points;
    // Hairpins: control points 1..6 zigzag between the outpost and the summit.
    // Search nearby shoulder offsets so each cairn clears every road segment.
    for (let i = 1; i <= 6 && i < pts.length - 1; i++) {
      const [px, pz] = pts[i];
      const outward = px < -126 ? -1 : 1;
      const xs = [outward * 3.4, outward * 3.0, -outward * 3.4, -outward * 3.0];
      const zs = [0, -2.4, 2.4, -3.0, 3.0, -3.6, 3.6];
      let spot: { x: number; z: number } | null = null;
      for (const ox of xs) {
        for (const oz of zs) {
          const x = px + ox;
          const z = pz + oz;
          if (spot) break;
          if (!insideMap(x, z, 3)) continue;
          if (!roadClearance(x, z, 3.2)) continue;
          if (distanceToWater(x, z) < 5.0) continue;
          spot = { x, z };
        }
        if (spot) break;
      }
      if (!spot) continue;
      addPassCairn(world, spot.x, spot.z, i + 11);
    }
    // Rock outcrops flanking the pass away from the road surface.
    for (let i = 1; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      for (const side of [-1, 1]) {
        if (rng() < 0.35) continue;
        const off = 4.2 + rng() * 2.2;
        const x = (ax + bx) / 2 + nx * off * side;
        const z = (az + bz) / 2 + nz * off * side;
        if (!insideMap(x, z, 4)) continue;
        if (!roadClearance(x, z, 3.8)) continue;
        if (distanceToWater(x, z) < 5.0) continue;
        const s = 0.9 + rng() * 0.9;
        const h = 1.0 + rng() * 1.6;
        let outcrop = addSculptedRock(world.root, Math.floor(rng() * 3), x, getTerrainHeight(x, z), z, s * 1.2, h * 0.95, s * 1.0, rng() * TAU);
        if (!outcrop) {
          outcrop = shadowMesh(world.root, new THREE.DodecahedronGeometry(1, 0), rock[Math.floor(rng() * rock.length)], x, h * 0.36, z);
          outcrop.scale.set(s * 1.25, h * 0.58, s * 1.0);
          outcrop.rotation.set((rng() - 0.5) * 0.24, rng() * TAU, (rng() - 0.5) * 0.2);
        }
        outcrop.geometry.computeBoundingBox();
        const obox = outcrop.geometry.boundingBox;
        const ohw = obox ? ((obox.max.x - obox.min.x) / 2) * outcrop.scale.x : s * 1.25;
        const ohd = obox ? ((obox.max.z - obox.min.z) / 2) * outcrop.scale.z : s * 1.0;
        world.colliders.push({ x, z, radius: Math.max(ohw, ohd) * 0.85, tag: 'pass-rock' });
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. Scorched Summit volcanic outcrops (kept outside the portal clearing)
  // -------------------------------------------------------------------------
  {
    const portal = { x: CALDERA_CLEARING.x, z: CALDERA_CLEARING.z };
    const basalt = gameMaterial(0x78828f, { roughness: 0.88, metalness: 0.05 });
    const basaltLight = gameMaterial(0x64748b, { roughness: 0.88, metalness: 0.05 });
    // Distant rim crags ring the summit well outside the 8-unit portal clearing
    // and have no glowing bases; World.buildCalderaClearing builds the close
    // sunken back-rim crags and braziers.
    const rimCount = 8;
    for (let i = 0; i < rimCount; i++) {
      const angle = (205 + i * 18) * (Math.PI / 180);
      const rr = 16 + (i % 3) * 1.8;
      const x = portal.x + Math.cos(angle) * rr;
      const z = portal.z + Math.sin(angle) * rr;
      if (!insideMap(x, z, 3.5)) continue;
      if (!roadClearance(x, z, 4.2)) continue;
      if (distanceToWater(x, z) < 5.0) continue;
      if (Math.hypot(x - portal.x, z - portal.z) <= CALDERA_CLEARING.clearRadius + 3.0) continue;
      const s = 1.15 + rng() * 0.85;
      const h = 1.7 + rng() * 1.8;
      let crag = addSculptedRock(world.root, i % 3, x, getTerrainHeight(x, z), z, s * 1.2, h * 1.05, s * 1.05, rng() * TAU);
      if (!crag) {
        crag = shadowMesh(world.root, new THREE.DodecahedronGeometry(1, 0), i % 3 === 0 ? basaltLight : basalt, x, h * 0.55 - 0.25, z);
        crag.scale.set(s * 1.25, h * 0.62, s * 1.1);
        crag.rotation.set((rng() - 0.5) * 0.16, rng() * TAU, (rng() - 0.5) * 0.14);
      }
      crag.geometry.computeBoundingBox();
      const cbox = crag.geometry.boundingBox;
      const chw = cbox ? ((cbox.max.x - cbox.min.x) / 2) * crag.scale.x : s * 1.25;
      const chd = cbox ? ((cbox.max.z - cbox.min.z) / 2) * crag.scale.z : s * 1.1;
      world.colliders.push({ x, z, radius: Math.max(chw, chd) * 0.85, tag: 'summit-basalt' });
    }
  }

  // -------------------------------------------------------------------------
  // 5. Central crossroads wooden signpost north of Emberwood Village
  // -------------------------------------------------------------------------
  {
    const sx = 4.6;
    const sz = 25.5;
    if (roadClearance(sx, sz, 3.6)) {
      const group = new THREE.Group();
      group.position.set(sx, 0, sz);
      group.rotation.y = -0.25;
      world.root.add(group);
      // Sculpted KayKit log/plank composite signpost (no primitive box/cone).
      addAssetPropMesh(group, 'signpost', 0, 0, 0, 0, 0.86);
      world.colliders.push({ x: sx, z: sz, radius: 0.34, tag: 'crossroads-sign' });
    }
  }

  // -------------------------------------------------------------------------
  // 6. Open-gap fill: weathered stone ruins and mossy boulders that break up
  //    the grassy stretches between the outpost, woods, Ashlands and meadow.
  // -------------------------------------------------------------------------
  {
    const stoneMat = applyPbrToMaterial(gameMaterial(0x8a8d8f, { roughness: 0.9 }), { color: 'japaneseStone', tint: 0x9a9a92, repeatX: 1, repeatY: 1 });
    const stoneDark = applyPbrToMaterial(gameMaterial(0x8c96a4, { roughness: 0.92 }), { color: 'brokenBrick', tint: 0x8c96a4, repeatX: 1, repeatY: 1 });
    const mossMat = applyPbrToMaterial(gameMaterial(0x78836c, { roughness: 0.94 }), { color: 'mossyBrick', tint: 0x9aa88a, repeatX: 1, repeatY: 1 });
    const stoneRock = [stoneMat, stoneDark, mossMat];
    for (const ruin of GAP_LANDMARKS.ruins) {
      const group = new THREE.Group();
      group.position.set(ruin.x, 0, ruin.z);
      group.rotation.y = ruin.rot;
      world.root.add(group);
      const cosR = Math.cos(ruin.rot);
      const sinR = Math.sin(ruin.rot);
      const toWorldPoint = (lx: number, lz: number): { x: number; z: number } => ({
        x: ruin.x + lx * cosR + lz * sinR,
        z: ruin.z - lx * sinR + lz * cosR,
      });
      const block = (
        w: number,
        h: number,
        d: number,
        lx: number,
        ly: number,
        lz: number,
        mat: THREE.Material = stoneMat,
        tilt = 0,
      ): void => {
        const geometry = new THREE.BoxGeometry(w, h, d);
        scaleBoxWallUV(geometry, w, h, d, 3.0);
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.position.set(lx, ly, lz);
        mesh.rotation.z = tilt;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        group.add(mesh);
        const p = toWorldPoint(lx, lz);
        world.colliders.push({ x: p.x, z: p.z, radius: Math.max(w, d) / 2 * 0.85, tag: 'gap-ruin' });
      };
      // Broken back wall and side stubs.
      block(4.6, 2.2, 0.55, 0, 1.1, -2.1);
      block(1.4, 1.7, 0.6, -2.0, 1.7, -2.1, stoneDark);
      block(0.55, 2.0, 2.3, -2.2, 1.0, -0.8);
      block(0.55, 1.2, 1.1, 2.2, 0.6, -1.3, stoneDark);
      // Fallen stones and mossy plinth blocks.
      block(1.5, 0.55, 0.8, 0.9, 0.28, 0.6, stoneMat, 0.22);
      block(1.0, 0.45, 0.7, -0.8, 0.23, 1.0, mossMat);
      block(1.9, 0.4, 1.5, 0.2, 0.2, -0.6, mossMat);
      // Toppled column drum.
      const columnGeo = new THREE.CylinderGeometry(0.36, 0.34, 2.2, 8);
      scaleCylinderWallUV(columnGeo, 0.35, 2.2, 3.0);
      const fallenColumn = shadowMesh(group, columnGeo, stoneDark, 1.25, 0.36, 1.25);
      fallenColumn.rotation.z = Math.PI / 2;
      fallenColumn.rotation.y = 0.5;
      const drumPoint = toWorldPoint(1.25, 1.25);
      world.colliders.push({ x: drumPoint.x, z: drumPoint.z, radius: 2.2 / 2 * 0.85, tag: 'gap-ruin' });
      // Surviving broken pillar with a mossy cap.
      block(0.7, 2.8, 0.7, 2.0, 1.4, 0.4);
      block(0.9, 0.35, 0.9, 2.0, 2.95, 0.4, mossMat);
      const wallA = toWorldPoint(-2.2, -2.1);
      const wallB = toWorldPoint(2.2, -2.1);
      world.colliders.push({ x: wallA.x, z: wallA.z, x2: wallB.x, z2: wallB.z, radius: 0.55, tag: 'gap-ruin' });
    }

    const boulderRng = mulberry32(0x51f0a7 ^ (GAP_LANDMARKS.boulders.length * 977));
    for (const boulder of GAP_LANDMARKS.boulders) {
      const baseMat = boulder.moss ? mossMat : stoneRock[boulder.variant % stoneRock.length];
      let body = addSculptedRock(
        world.root,
        boulder.moss ? 3 : boulder.variant,
        boulder.x,
        getTerrainHeight(boulder.x, boulder.z),
        boulder.z,
        boulder.scale * 1.1,
        boulder.h * 0.92,
        boulder.scale * 1.0,
        boulderRng() * TAU,
      );
      if (!body) {
        body = shadowMesh(world.root, new THREE.DodecahedronGeometry(1, 0), baseMat, boulder.x, boulder.h * 0.42, boulder.z);
        body.scale.set(boulder.scale * 1.16, boulder.h * 0.66, boulder.scale * 1.05);
      }
      body.geometry.computeBoundingBox();
      const bbox = body.geometry.boundingBox;
      const halfW = bbox ? ((bbox.max.x - bbox.min.x) / 2) * Math.abs(body.scale.x) : boulder.scale * 1.16;
      const halfD = bbox ? ((bbox.max.z - bbox.min.z) / 2) * Math.abs(body.scale.z) : boulder.scale * 1.05;
      world.colliders.push({ x: boulder.x, z: boulder.z, radius: Math.max(halfW, halfD) * 0.85, tag: 'gap-boulder' });
    }
  }
}
