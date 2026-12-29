import * as THREE from 'three';
import {
  CALDERA_CLEARING,
  FACTION_BUILDINGS,
  PASTURE,
  PASTURE_BALE_RADIUS,
  PASTURE_BALES_SOUTH,
  PASTURE_STORY_TROUGH,
  PLAZA_RADIUS,
  ROADS,
  SPAWN_POINTS,
  STATIONS,
  SUNVALE,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  localToWorld,
  type RoadDef,
} from '../../game/config';
import { DUNGEON_BY_ID } from '../../game/dungeons';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import {
  BRIDGES,
  WATER_BODIES,
  distanceToWater,
  getTerrainHeight,
  isOnBridge,
  isOnDock,
  riverSignedDistance,
} from '../terrain';
import { CHUNK_COUNT, chunkIndexAt } from '../chunks/chunkGrid';
import { composePaintedGeometry, paintedGlowMaterial, paintedPropMaterial } from '../propKit';
import type { WorldBuilderThis } from './context';
import { mulberry32, pointSegmentDistance } from './util';
import { ASSET_PROP_FAMILIES, addAssetPropMesh, assetPropGeometry, pbrPropMaterial, type AssetPropFamily } from './assetPropKit';
import { normalizePropGeometry } from '../../engine/propGeometry';
import { insideRoadsideShackFootprint } from './roadsideShacks';

export type StoryBatchFamily = 'lantern' | 'crystal' | AssetPropFamily;

export interface StoryBatchOptions {
  rotY?: number;
  rx?: number;
  rz?: number;
  scale?: number;
  tint?: number;
}

interface StoryBatchEntry {
  matrix: THREE.Matrix4;
  chunkIndex: number;
  tint?: number;
}

const BATCH_FAMILIES: StoryBatchFamily[] = [...ASSET_PROP_FAMILIES, 'lantern', 'crystal'];

/** KayKit barrel/crate geometry, kept behind the shared Box3 pivot helper. */
function barrelGeometry(): THREE.BufferGeometry {
  return assetPropGeometry('barrel');
}

function crateGeometry(): THREE.BufferGeometry {
  return assetPropGeometry('crate');
}
function emptyStoryEntries(): Record<StoryBatchFamily, StoryBatchEntry[]> {
  const out = {} as Record<StoryBatchFamily, StoryBatchEntry[]>;
  for (const family of BATCH_FAMILIES) out[family] = [];
  return out;
}

function lanternGeometry(): THREE.BufferGeometry {
  return composePaintedGeometry([
    { geometry: new THREE.CylinderGeometry(0.16, 0.22, 0.2, 6), color: 0x747a78, y: 0.1 },
    { geometry: new THREE.CylinderGeometry(0.07, 0.1, 2.15, 6), color: 0x44392e, y: 1.26 },
    { geometry: new THREE.BoxGeometry(0.46, 0.16, 0.14), color: 0x3f352b, y: 2.36, x: 0.14 },
    { geometry: new THREE.BoxGeometry(0.32, 0.4, 0.32), color: 0xffd27a, y: 2.16, x: 0.32 },
    { geometry: new THREE.ConeGeometry(0.28, 0.2, 4), color: 0x353d45, y: 2.46, x: 0.32, ry: Math.PI / 4 },
    { geometry: new THREE.BoxGeometry(0.38, 0.07, 0.38), color: 0x44392e, y: 1.94, x: 0.32 },
  ]);
}

function lanternGlowGeometry(): THREE.BufferGeometry {
  // Just the glass core: rendered in its own emissive instanced batch so every
  // lantern catches UnrealBloomPass (#ffb74d, intensity 1.65).
  const geometry = new THREE.BoxGeometry(0.32, 0.4, 0.32);
  geometry.translate(0.32, 2.16, 0);
  geometry.computeVertexNormals();
  return geometry;
}

function crystalGeometry(): THREE.BufferGeometry {
  return composePaintedGeometry([
    { geometry: new THREE.OctahedronGeometry(0.24, 0), color: 0xffffff, y: 0.58, sx: 0.9, sy: 1.9, sz: 0.9, rz: 0.12 },
    { geometry: new THREE.OctahedronGeometry(0.19, 0), color: 0xd9f2ff, x: 0.26, y: 0.38, sx: 0.9, sy: 1.5, sz: 0.9, rz: -0.38 },
    { geometry: new THREE.OctahedronGeometry(0.17, 0), color: 0xc6e8ff, x: -0.24, y: 0.34, sx: 0.85, sy: 1.3, sz: 0.85, rz: 0.4 },
    { geometry: new THREE.DodecahedronGeometry(0.3, 0), color: 0x555e66, y: 0.1, sy: 0.45 },
  ]);
}

/**
 * Four world-spanning InstancedMesh batches for repeated decorative props.
 * Each batch is ONE draw call; chunk visibility is baked into the instance
 * buffer on chunk-window changes so inactive map squares cost nothing.
 */
export class StoryPropSystem {
  private entries: Record<StoryBatchFamily, StoryBatchEntry[]> = emptyStoryEntries();
  private batches: Array<{ mesh: THREE.InstancedMesh; entries: StoryBatchEntry[] }> = [];
  readonly lanternPositions: Array<{ x: number; y: number; z: number }> = [];
  readonly group = new THREE.Group();
  private lastSignature = '';
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly dummy = new THREE.Object3D();
  private finalized = false;

  constructor() {
    this.group.name = 'StoryPropInstances';
  }

  add(family: StoryBatchFamily, x: number, y: number, z: number, options: StoryBatchOptions = {}): void {
    if (family === 'lantern') this.lanternPositions.push({ x, y, z });
    const scale = options.scale ?? 1;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(options.rx ?? 0, options.rotY ?? 0, options.rz ?? 0);
    this.dummy.scale.setScalar(scale);
    this.dummy.updateMatrix();
    this.entries[family].push({
      matrix: this.dummy.matrix.clone(),
      chunkIndex: chunkIndexAt(x, z),
      tint: options.tint,
    });
  }

  /** Builds one instanced mesh per prop family and attaches them under globalProps. */
  finalize(parent: THREE.Object3D): void {
    if (this.finalized) return;
    this.finalized = true;
    const definitions = {} as Record<StoryBatchFamily, { geometry: THREE.BufferGeometry; material: THREE.Material; cast: boolean; name: string }>;
    for (const family of ASSET_PROP_FAMILIES) {
      definitions[family] = {
        geometry: assetPropGeometry(family),
        material: pbrPropMaterial(family),
        cast: true,
        name: `StoryProp-${family}`,
      };
    }
    definitions.barrel = { geometry: normalizePropGeometry(barrelGeometry(), 1.0), material: pbrPropMaterial('barrel'), cast: true, name: 'StoryPropBarrels' };
    definitions.crate = { geometry: normalizePropGeometry(crateGeometry(), 1.0), material: paintedPropMaterial(), cast: true, name: 'StoryPropCrates' };
    definitions.lantern = { geometry: lanternGeometry(), material: paintedPropMaterial(), cast: true, name: 'StoryPropLanterns' };
    definitions.crystal = { geometry: crystalGeometry(), material: paintedGlowMaterial(), cast: false, name: 'StoryPropCrystals' };
    for (const family of BATCH_FAMILIES) {
      const list = this.entries[family];
      const def = definitions[family];
      const mesh = new THREE.InstancedMesh(def.geometry, def.material, Math.max(1, list.length));
      mesh.name = def.name;
      mesh.castShadow = def.cast;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.matrixAutoUpdate = false;
      mesh.count = list.length;
      if (list.length === 0) mesh.visible = false;
      const color = new THREE.Color();
      for (let i = 0; i < list.length; i++) {
        mesh.setMatrixAt(i, this.zeroMatrix);
        if (family === 'crystal') {
          color.setHex(list[i].tint ?? 0x6fffe0);
          mesh.setColorAt(i, color);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      this.batches.push({ mesh, entries: list });
    }
    const lanternList = this.entries.lantern;
    if (lanternList.length > 0) {
      const glowMat = new THREE.MeshLambertMaterial({
        color: 0xffb74d,
        emissive: 0xffb74d,
        emissiveIntensity: 1.65,
      });
      const glowMesh = new THREE.InstancedMesh(lanternGlowGeometry(), glowMat, lanternList.length);
      glowMesh.name = 'StoryPropLanternGlow';
      glowMesh.castShadow = false;
      glowMesh.receiveShadow = false;
      glowMesh.frustumCulled = false;
      glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      glowMesh.matrixAutoUpdate = false;
      glowMesh.count = lanternList.length;
      for (let i = 0; i < lanternList.length; i++) glowMesh.setMatrixAt(i, this.zeroMatrix);
      glowMesh.instanceMatrix.needsUpdate = true;
      this.group.add(glowMesh);
      this.batches.push({ mesh: glowMesh, entries: lanternList });
    }
    parent.add(this.group);
    this.lastSignature = '';
  }

  /** Hides props on inactive map squares (and everything when underground/robot). */
  updateActiveChunks(activeChunks: Array<{ index: number; active: boolean }>): void {
    if (!this.finalized) return;
    let signature = '';
    for (const chunk of activeChunks) if (chunk.active) signature += `${chunk.index},`;
    if (signature === this.lastSignature) return;
    this.lastSignature = signature;
    const active = new Set<number>();
    for (const chunk of activeChunks) if (chunk.active) active.add(chunk.index);
    for (const batch of this.batches) {
      for (let i = 0; i < batch.entries.length; i++) {
        const entry = batch.entries[i];
        batch.mesh.setMatrixAt(i, active.has(entry.chunkIndex) ? entry.matrix : this.zeroMatrix);
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

interface OverworldBuilding {
  id: string;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
}

interface Placed {
  x: number;
  z: number;
  r: number;
}

function roadProjection(road: RoadDef, x: number, z: number): { px: number; pz: number; nx: number; nz: number } {
  let best = Infinity;
  let px = road.points[0][0];
  let pz = road.points[0][1];
  let tx = 1;
  let tz = 0;
  for (let i = 0; i < road.points.length - 1; i++) {
    const a = road.points[i];
    const b = road.points[i + 1];
    const vx = b[0] - a[0];
    const vz = b[1] - a[1];
    const lenSq = vx * vx + vz * vz || 1;
    let t = ((x - a[0]) * vx + (z - a[1]) * vz) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const qx = a[0] + vx * t;
    const qz = a[1] + vz * t;
    const d = Math.hypot(x - qx, z - qz);
    if (d < best) {
      best = d;
      px = qx;
      pz = qz;
      const len = Math.hypot(vx, vz) || 1;
      tx = vx / len;
      tz = vz / len;
    }
  }
  return { px, pz, nx: -tz, nz: tx };
}

/**
 * Overworld storytelling props: roadside signposts and lanterns, building
 * apron lanterns, firewood, flower/shrub clusters, pasture extras, quarry
 * rails/carts, ranger targets, fen rowboats/cattails and Ashlands border ruins.
 */
export function buildStoryProps(this: WorldBuilderThis): void {
  const world = this;
  const story = world.storyPropSystem as StoryPropSystem | undefined;
  const rng = mulberry32(0x57a7c0de);
  const placed: Placed[] = [];

  const allBuildings: OverworldBuilding[] = [
    ...VILLAGE_BUILDINGS.map((b) => ({
      id: b.id,
      x: b.x,
      z: b.z,
      rotation: Math.atan2(VILLAGE_CENTER.x - b.x, VILLAGE_CENTER.z - b.z),
      width: b.width ?? 14,
      depth: b.depth ?? 12,
    })),
    ...FACTION_BUILDINGS.filter((b) => b.enterable).map((b) => ({
      id: b.id,
      x: b.x,
      z: b.z,
      rotation: b.rotation,
      width: b.width ?? 14,
      depth: b.depth ?? 12,
    })),
  ];

  const addCollider = (x: number, z: number, radius: number, tag: string): void => {
    world.colliders.push({ x, z, radius, tag: `story-${tag}` });
  };

  const addChunkProp = (x: number, y: number, z: number, build: (group: THREE.Group) => void): THREE.Group => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    build(group);
    const index = Math.max(0, Math.min(CHUNK_COUNT - 1, chunkIndexAt(x, z)));
    world.chunkGroups[index].add(group);
    return group;
  };

  const inBuilding = (lx: number, lz: number, b: OverworldBuilding, pad: number): boolean =>
    Math.abs(lx) <= b.width / 2 + pad && Math.abs(lz) <= b.depth / 2 + pad;

  const buildingLocal = (b: OverworldBuilding, x: number, z: number): { lx: number; lz: number } => {
    const dx = x - b.x;
    const dz = z - b.z;
    const cos = Math.cos(b.rotation);
    const sin = Math.sin(b.rotation);
    return { lx: dx * cos - dz * sin, lz: dx * sin + dz * cos };
  };

  interface ClearOptions {
    roadPad?: number;
    waterPad?: number;
    buildingPad?: number;
    doorPad?: number;
    stationPad?: number;
    plazaPad?: number;
    reserve?: number;
    allowNearWater?: boolean;
    skipRoad?: boolean;
    skipWater?: boolean;
  }

  const clearExterior = (x: number, z: number, options: ClearOptions = {}): boolean => {
    const roadPad = options.roadPad ?? 4.0;
    const waterPad = options.waterPad ?? 5.0;
    const buildingPad = options.buildingPad ?? 0.45;
    const doorPad = options.doorPad ?? 3.0;
    const stationPad = options.stationPad ?? 3.0;
    const plazaPad = options.plazaPad ?? 0.8;
    const reserve = options.reserve ?? 0.5;
    if (Math.abs(x) > 176 || Math.abs(z) > 176) return false;
    if (Math.hypot(x - CALDERA_CLEARING.x, z - CALDERA_CLEARING.z) <= CALDERA_CLEARING.clearRadius) return false;
    if (insideRoadsideShackFootprint(x, z, 1.0)) return false;
    if (!options.skipRoad && world.distanceToAnyRoad(x, z) < Math.max(5.5, 2.25 + roadPad)) return false;
    if (!options.skipWater && !options.allowNearWater && distanceToWater(x, z) < Math.max(5.0, waterPad)) return false;
    if (isOnBridge(x, z, 2.6) || isOnDock(x, z, 2.2)) return false;
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + plazaPad) return false;
    for (const spawn of SPAWN_POINTS) {
      if (Math.hypot(x - spawn.x, z - spawn.z) < 3.2 + reserve) return false;
    }
    for (const building of allBuildings) {
      const local = buildingLocal(building, x, z);
      if (inBuilding(local.lx, local.lz, building, buildingPad)) return false;
      const door = localToWorld(building.x, building.z, building.rotation, 0, building.depth / 2 + 0.2);
      if (Math.hypot(x - door.x, z - door.z) < doorPad) return false;
    }
    // Never place a lantern post or prop inside a doorway cobble apron.
    // Shared apron spans 2.5 units inward and 3.0 units outward (3.8 wide).
    const apronLocal = (b: { x: number; z: number; rotation: number; width?: number; depth?: number }, bx: number, bz: number, rot: number): boolean => {
      const dx = bx - b.x;
      const dz = bz - b.z;
      const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
      const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
      const depth = b.depth ?? 12;
      const inApronWidth = Math.abs(lx) <= 1.9 + 0.35;
      return inApronWidth && lz >= depth / 2 - 2.5 - 0.35 && lz <= depth / 2 + 3.0 + 0.35;
    };
    for (const b of VILLAGE_BUILDINGS) {
      const rot = Math.atan2(VILLAGE_CENTER.x - b.x, VILLAGE_CENTER.z - b.z);
      if (apronLocal(b, x, z, rot)) return false;
    }
    for (const b of FACTION_BUILDINGS) {
      if (b.enterable && apronLocal(b, x, z, b.rotation)) return false;
    }
    for (const station of STATIONS) {
      if (Math.abs(station.x) > 400 || Math.abs(station.z) > 400) continue;
      if (Math.hypot(x - station.x, z - station.z) < station.radius + stationPad) return false;
    }
    for (const item of placed) {
      if (Math.hypot(x - item.x, z - item.z) < item.r + reserve + 0.12) return false;
    }
    return true;
  };

  const reserve = (x: number, z: number, r: number): void => {
    placed.push({ x, z, r });
  };

  // -------------------------------------------------------------------------
  // 1. Instanced lane lanterns: bridge entrances and building aprons
  // -------------------------------------------------------------------------
  const addLantern = (x: number, z: number, rotY: number, scale = 1, roadPad = 0.5): boolean => {
    if (!clearExterior(x, z, { roadPad, waterPad: 4.5, reserve: 0.3 })) return false;
    const y = getTerrainHeight(x, z);
    story?.add('lantern', x, y, z, { rotY, scale });
    reserve(x, z, 0.28);
    addCollider(x, z, 0.24, 'lantern');
    return true;
  };

  // Dedicated walkway / bridge / doorway lamp posts: keep strict road clearance
  // (>= roadHalfWidth 2.25 + 0.65) but allow them close to bridges, aprons and
  // landmark entrances where clearExterior's wider prop padding would reject them.
  const laneLamps: Array<{ x: number; z: number }> = [];
  const insideAnyBuilding = (x: number, z: number): boolean => {
    for (const b of allBuildings) {
      const local = buildingLocal(b, x, z);
      if (inBuilding(local.lx, local.lz, b, 0.8)) return true;
    }
    return false;
  };
  const addLaneLamp = (x: number, z: number, rotY = 0, scale = 1.0): boolean => {
    if (Math.abs(x) > 176 || Math.abs(z) > 176) return false;
    // Keep streetlamps strictly off the Sunvale tilled crop garden and its shoulder.
    if (
      Math.abs(x - SUNVALE.wheatField.x) < SUNVALE.wheatField.halfW + 1.6 &&
      Math.abs(z - SUNVALE.wheatField.z) < SUNVALE.wheatField.halfD + 1.6
    ) return false;
    if (world.distanceToAnyRoad(x, z) < 2.25 + 0.65) return false;
    if (distanceToWater(x, z) < 0.9) return false;
    if (isOnBridge(x, z, 0.25) || isOnDock(x, z, 0.25)) return false;
    if (insideAnyBuilding(x, z)) return false;
    if (landmarkLaneLamps.some((p) => Math.hypot(p.x - x, p.z - z) < 3.1)) return false;
    if (existingLaneLamps.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) return false;
    const y = getTerrainHeight(x, z);
    story?.add('lantern', x, y, z, { rotY, scale });
    landmarkLaneLamps.push({ x, z });
    addCollider(x, z, 0.24, 'lantern');
    return true;
  };
  const existingLaneLamps: Array<{ x: number; z: number }> = [];
  const landmarkLaneLamps: Array<{ x: number; z: number }> = [];
  const tryLaneLamp = (x: number, z: number, faceX = x, faceZ = z, scale = 1.0): boolean => {
    const ok = addLaneLamp(x, z, Math.atan2(faceX - x, faceZ - z), scale);
    if (ok) existingLaneLamps.push({ x, z });
    return ok;
  };

  for (const bridge of BRIDGES) {
    const alongX = Math.sin(bridge.angle);
    const alongZ = Math.cos(bridge.angle);
    const perpX = Math.cos(bridge.angle);
    const perpZ = -Math.sin(bridge.angle);
    for (const end of [-1, 1]) {
      for (const side of [-1, 1]) {
        const ax = bridge.x + alongX * end * (bridge.length / 2 + 0.9);
        const az = bridge.z + alongZ * end * (bridge.length / 2 + 0.9);
        const lx = ax + perpX * side * (bridge.width / 2 + 0.72);
        const lz = az + perpZ * side * (bridge.width / 2 + 0.72);
        if (isOnBridge(lx, lz, 0.15)) continue;
        if (isOnBridge(lx, lz, -1.0)) continue;
        if (!addLantern(lx, lz, Math.atan2(bridge.x - lx, bridge.z - lz), 0.96, 0.42)) {
          tryLaneLamp(lx, lz, bridge.x, bridge.z, 0.96);
        }
      }
    }
  }

  // Landmark entrances: Sunvale Homestead, Highland Dwarf Settlement,
  // Sylvan Trailhead Outpost and Ashlands Crossroads Waystation. Each landmark
  // tries a ring of candidates and keeps the ones that clear roads, water and
  // building footprints so each entrance gets at least a pair of lit posts.
  const landmarkCenters: Array<[number, number]> = [
    [SUNVALE.barn.x + 4, SUNVALE.barn.z - 8],
    [SUNVALE.windmill.x - 3, SUNVALE.windmill.z - 4],
    [93, 36],
    [-63, 40],
    [WILDERNESS_CENTER.x, WILDERNESS_CENTER.z],
  ];
  for (const [cx, cz] of landmarkCenters) {
    let placed = 0;
    for (const radius of [7.5, 9.5, 11.5]) {
      for (let k = 0; k < 12 && placed < 3; k++) {
        const a = (k / 12) * TAU + radius * 0.3;
        const x = cx + Math.cos(a) * radius;
        const z = cz + Math.sin(a) * radius;
        if (tryLaneLamp(x, z, cx, cz, 1.0)) placed += 1;
      }
      if (placed >= 3) break;
    }
  }

  // Plaza outer stone border and main town footpaths: a complete lantern ring
  // around Emberwood Plaza, automatically skipping roads, aprons and buildings.
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU + 0.2;
    const radius = PLAZA_RADIUS + 1.3;
    tryLaneLamp(
      VILLAGE_CENTER.x + Math.cos(a) * radius,
      VILLAGE_CENTER.z + Math.sin(a) * radius,
      VILLAGE_CENTER.x,
      VILLAGE_CENTER.z,
      1.0,
    );
  }
  // Major crossroads: Stone Ruins junction, south lake fork and fen crossroad.
  for (const [cx, cz] of [[0, -42], [4, 102], [66, 114]] as Array<[number, number]>) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.35;
      const x = cx + Math.cos(a) * 5.2;
      const z = cz + Math.sin(a) * 5.2;
      if (tryLaneLamp(x, z, cx, cz, 1.0)) break;
    }
  }

  for (const building of allBuildings) {
    for (const side of [-1, 1]) {
      let added = false;
      for (const [lx, lz] of [
        [side * 3.15, building.depth / 2 + 1.35],
        [side * 3.65, building.depth / 2 + 1.05],
        [side * 3.6, building.depth / 2 + 1.75],
      ] as Array<[number, number]>) {
        const p = localToWorld(building.x, building.z, building.rotation, lx, lz);
        const rot = Math.atan2(building.x - p.x, building.z - p.z);
        if (addLantern(p.x, p.z, rot, 1.0, 0.42) || tryLaneLamp(p.x, p.z, building.x, building.z, 1.0)) {
          added = true;
          break;
        }
      }
      if (!added) continue;
    }
  }

  // -------------------------------------------------------------------------
  // 2. Wooden directional signposts at road crossroads
  // -------------------------------------------------------------------------
  const addSignpost = (x: number, z: number, rotation: number, roadPad = 0.85): boolean => {
    if (!clearExterior(x, z, { roadPad, waterPad: 5.0, reserve: 0.75 })) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rotation;
      // Sculpted KayKit log/plank composite signpost with three directional boards.
      const post = addAssetPropMesh(group, 'signpost', 0, 0, 0, 0, 0.88);
      post.name = 'KaykitRoadSignpost';
      post.userData.keepDetail = true;
    });
    reserve(x, z, 0.55);
    addCollider(x, z, 0.28, 'signpost');
    return true;
  };

  const signCandidates: Array<{ roadId: string; x: number; z: number; side: number }> = [
    { roadId: 'south-road', x: 0, z: 60.5, side: 1 },
    { roadId: 'south-road', x: 0, z: 94.5, side: -1 },
    { roadId: 'east-road', x: 14, z: 46, side: 1 },
    { roadId: 'east-road', x: 67, z: 59, side: -1 },
    { roadId: 'west-road', x: -26, z: 45, side: -1 },
    { roadId: 'north-road', x: 0, z: 33.5, side: 1 },
    { roadId: 'north-road', x: 24, z: -18, side: 1 },
    { roadId: 'goblin-road', x: -42, z: -60, side: 1 },
    { roadId: 'wilderness-road', x: 37, z: -57, side: -1 },
  ];
  for (const candidate of signCandidates) {
    const road = ROADS.find((r) => r.id === candidate.roadId);
    if (!road) continue;
    const proj = roadProjection(road, candidate.x, candidate.z);
    const offset = road.halfWidth + 1.05;
    const sx = proj.px + proj.nx * candidate.side * offset;
    const sz = proj.pz + proj.nz * candidate.side * offset;
    const rot = Math.atan2(candidate.x - sx, candidate.z - sz);
    if (addSignpost(sx, sz, rot + 0.35 * candidate.side)) continue;
    // Flip to the other side of the road if the preferred shoulder is blocked.
    const fx = proj.px - proj.nx * candidate.side * offset;
    const fz = proj.pz - proj.nz * candidate.side * offset;
    addSignpost(fx, fz, rot - 0.35 * candidate.side);
  }
  // Directional signpost beside the Fletching Lodge road-to-apron junction.
  addSignpost(-100.4, 39.8, Math.atan2(-104.0 - -100.4, 42.0 - 39.8));

  // -------------------------------------------------------------------------
  // 3. Stacked firewood and flower/shrub clusters outside building walls
  // -------------------------------------------------------------------------
  const addFirewood = (x: number, z: number, rotation: number, scale = 1): boolean => {
    if (!clearExterior(x, z, { roadPad: 4.0, buildingPad: 0.35, waterPad: 5.0, reserve: 0.55 })) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rotation;
      group.scale.setScalar(scale);
      // Sculpted KayKit Forest Nature stacked log pile (no primitive cylinders).
      const stack = addAssetPropMesh(group, 'logStack', 0, 0, 0, 0, 1.05);
      stack.name = 'KaykitFirewoodStack';
      stack.rotation.y = Math.PI / 2;
    });
    reserve(x, z, 0.62);
    addCollider(x, z, 0.58, 'firewood');
    return true;
  };

  const addFlowerCluster = (x: number, z: number, scale: number): boolean => {
    if (!clearExterior(x, z, { roadPad: 4.0, buildingPad: 2.5, waterPad: 5.0, reserve: 0.34 })) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rng() * TAU;
      group.scale.setScalar(scale);
      const leafMats = [
        gameMaterial(0x3e7a39, { roughness: 0.95 }),
        gameMaterial(0x4f8b42, { roughness: 0.95 }),
        gameMaterial(0x356a35, { roughness: 0.95 }),
      ];
      const petalMats = [
        gameMaterial(0xf2c84b, { roughness: 0.8 }),
        gameMaterial(0xe86f7a, { roughness: 0.8 }),
        gameMaterial(0xb78cf0, { roughness: 0.8 }),
        gameMaterial(0xf6efe0, { roughness: 0.85 }),
      ];
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * TAU;
        const shrub = shadowMesh(
          group,
          new THREE.IcosahedronGeometry(0.34, 0),
          leafMats[i % leafMats.length],
          Math.cos(angle) * 0.3,
          0.21,
          Math.sin(angle) * 0.3,
        );
        shrub.scale.set(1.05, 0.78 + (i % 2) * 0.16, 1.0);
        shrub.userData.keepDetail = true;
      }
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * TAU + 0.4;
        const rad = 0.18 + (i % 3) * 0.16;
        const stem = shadowMesh(group, new THREE.CylinderGeometry(0.022, 0.028, 0.34, 4), leafMats[1], Math.cos(angle) * rad, 0.38, Math.sin(angle) * rad);
        stem.userData.keepDetail = true;
        const petal = shadowMesh(
          group,
          new THREE.OctahedronGeometry(0.105, 0),
          petalMats[i % petalMats.length],
          Math.cos(angle) * rad,
          0.59 + (i % 2) * 0.05,
          Math.sin(angle) * rad,
        );
        petal.scale.set(1.15, 0.65, 1.15);
        petal.userData.keepDetail = true;
      }
    });
    reserve(x, z, 0.48);
    return true;
  };

  for (const building of allBuildings) {
    const sideX = building.width / 2 + 0.78;
    const firewoodSpots: Array<[number, number]> = [
      [-sideX, -2.4],
      [sideX, -2.2],
      [-sideX, 2.1],
      [sideX, 2.3],
    ];
    let firewoodCount = 0;
    for (const [lx, lz] of firewoodSpots) {
      if (firewoodCount >= 2) break;
      const p = localToWorld(building.x, building.z, building.rotation, lx, lz);
      const rot = building.rotation + Math.PI / 2;
      if (addFirewood(p.x, p.z, rot, 0.96)) firewoodCount += 1;
    }

    const flowerSpots: Array<[number, number]> = [
      [-sideX + 0.18, -4.1],
      [sideX - 0.18, -4.0],
      [-sideX + 0.2, 0.1],
      [sideX - 0.2, 0.2],
      [-sideX + 0.25, 4.0],
      [sideX - 0.25, 4.1],
      [-4.6, -(building.depth / 2 + 0.62)],
      [0, -(building.depth / 2 + 0.62)],
      [4.6, -(building.depth / 2 + 0.62)],
    ];
    for (const [lx, lz] of flowerSpots) {
      if (rng() < 0.22) continue;
      const p = localToWorld(building.x, building.z, building.rotation, lx, lz);
      addFlowerCluster(p.x, p.z, 0.88 + rng() * 0.28);
    }
  }

  // -------------------------------------------------------------------------
  // 4. Livestock Pasture extras: hay bales and a second water trough
  // -------------------------------------------------------------------------
  {
    const baleGeo = assetPropGeometry('hayRound');
    const troughGeo = assetPropGeometry('woodTrough');
    for (const bale of PASTURE_BALES_SOUTH) {
      const y = getTerrainHeight(bale.x, bale.z);
      addChunkProp(bale.x, y, bale.z, (group) => {
        const mesh = new THREE.Mesh(baleGeo, paintedPropMaterial());
        mesh.name = 'PastureGLBHayBale';
        mesh.position.set(0, bale.lift, 0);
        mesh.rotation.y = bale.rot;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      });
      if (bale.lift === 0) {
        addCollider(bale.x, bale.z, 0.68, 'pasture-bale');
        reserve(bale.x, bale.z, 0.72);
      }
    }

    const troughX = PASTURE_STORY_TROUGH.x;
    const troughZ = PASTURE_STORY_TROUGH.z;
    const troughY = getTerrainHeight(troughX, troughZ);
    addChunkProp(troughX, troughY, troughZ, (group) => {
      const mesh = new THREE.Mesh(troughGeo, paintedPropMaterial());
      mesh.name = 'PastureGLBWaterTrough';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    addCollider(troughX, troughZ, 1.05, 'pasture-trough');
  }

  // -------------------------------------------------------------------------
  // 5. Quarry: minecart rails and ore carts outside Dwarven Deep Mine
  // -------------------------------------------------------------------------
  {
    const mine = DUNGEON_BY_ID.dwarvenDeepMine;
    if (mine) {
      const ox = mine.entrance.x;
      const oz = mine.entrance.z;
      // Mine entrance yaw -pi/2 points local +z toward world -x.
      const startX = ox - 2.9;
      const endX = ox - 10.2;
      const mineYard = Math.abs((startX + endX) / 2 - ox) <= 10.5;
      if ((mineYard || world.distanceToAnyRoad((startX + endX) / 2, oz) >= 5.5) && distanceToWater((startX + endX) / 2, oz) > 1.4) {
        const midX = (startX + endX) / 2;
        const railY = getTerrainHeight(midX, oz);
        const railLen = startX - endX;
        addChunkProp(midX, railY, oz, (group) => {
          const metal = gameMaterial(0x7a838a, { roughness: 0.42, metalness: 0.62 });
          const wood = world.shared.logMat;
          for (const side of [-1, 1]) {
            shadowMesh(group, new THREE.BoxGeometry(railLen, 0.09, 0.09), metal, 0, 0.1, side * 0.55);
          }
          for (let i = 0; i < 10; i++) {
            const x = -railLen / 2 + 0.3 + i * ((railLen - 0.6) / 9);
            shadowMesh(group, new THREE.BoxGeometry(0.18, 0.08, 1.7), wood, x, 0.04, 0);
          }
        });
        reserve(midX, oz, 2.2);
        const cartSpots: Array<[number, number, number]> = [
          [ox - 5.9, oz + 0.02, 0.04],
          [ox - 8.6, oz - 0.03, -0.06],
        ];
        for (const [cx, cz, tilt] of cartSpots) {
          if (Math.hypot(cx - ox, cz - oz) < 3.1) continue;
          if (distanceToWater(cx, cz) < 0.8) continue;
          if (Math.hypot(cx - ox, cz - oz) > 8.5 && world.distanceToAnyRoad(cx, cz) < 5.5) continue;
          const cy = getTerrainHeight(cx, cz);
          addChunkProp(cx, cy, cz, (group) => {
            group.rotation.z = tilt;
            // Asset-First: sculpted KayKit wheelbarrow/ore cart, loaded ore chunks.
            const cart = addAssetPropMesh(group, 'wheelbarrow', 0, 0, 0, 0.25, 1.35);
            cart.name = 'KaykitOreCart';
            const ore = gameMaterial(0x7d8588, { roughness: 0.85 });
            for (let i = 0; i < 4; i++) {
              const lump = shadowMesh(group, new THREE.DodecahedronGeometry(0.15 + (i % 2) * 0.03, 0), ore, -0.34 + (i % 2) * 0.58, 0.74 + Math.floor(i / 2) * 0.1, -0.16 + (i % 2) * 0.3);
              lump.rotation.y = i * 0.8;
            }
          });
          addCollider(cx, cz, 0.86, 'ore-cart');
          reserve(cx, cz, 0.95);
        }
        // Glowing crystal outcrops flanking the mine mouth (instanced crystal batch).
        const crystalTints = [0x6fffe0, 0xc07bff, 0x5be8de, 0xffc46a];
        const crystalSpots: Array<[number, number]> = [
          [ox - 0.9, oz - 4.6],
          [ox - 0.9, oz + 4.6],
          [ox + 0.7, oz - 5.3],
          [ox + 0.7, oz + 5.3],
        ];
        crystalSpots.forEach(([cx, cz], i) => {
          if (story && clearExterior(cx, cz, { roadPad: 4.0, waterPad: 5.0, reserve: 0.7 })) {
            story.add('crystal', cx, getTerrainHeight(cx, cz), cz, {
              rotY: 0.6 + i * 1.4,
              scale: 0.92 + (i % 2) * 0.22,
              tint: crystalTints[i % crystalTints.length],
            });
            addCollider(cx, cz, 0.42, 'crystal');
            reserve(cx, cz, 0.7);
          }
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // 6. Sylvan Camp archery targets
  // -------------------------------------------------------------------------
  const addArcheryTarget = (x: number, z: number, facingX: number, facingZ: number): boolean => {
    if (!clearExterior(x, z, { roadPad: 4.0, waterPad: 5.0, reserve: 0.7 })) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = Math.atan2(facingX - x, facingZ - z);
      const wood = world.shared.logMat;
      for (const sx of [-0.42, 0.42]) {
        shadowMesh(group, new THREE.BoxGeometry(0.14, 1.45, 0.14), wood, sx, 0.72, 0.1);
        shadowMesh(group, new THREE.BoxGeometry(0.16, 0.14, 0.6), wood, sx, 0.07, 0.1);
      }
      shadowMesh(group, new THREE.CylinderGeometry(0.56, 0.56, 0.2, 14), gameMaterial(0xc9a35c, { roughness: 0.95 }), 0, 1.35, 0.14).rotation.x = Math.PI / 2;
      const rings: Array<[number, number, number]> = [
        [0.45, 0.9, 0xf2ead4],
        [0.32, 0.85, 0xd95b45],
        [0.18, 0.85, 0xf2ead4],
        [0.08, 0.9, 0xd95b45],
      ];
      for (const [r, shade, color] of rings) {
        const disc = shadowMesh(
          group,
          new THREE.CylinderGeometry(r, r, 0.04, 14),
          gameMaterial(Math.round(color * shade), { roughness: 0.9 }),
          0,
          1.35,
          0.26,
        );
        disc.rotation.x = Math.PI / 2;
        disc.userData.keepDetail = true;
      }
    });
    addCollider(x, z, 0.46, 'archery-target');
    reserve(x, z, 0.7);
    return true;
  };

  const targetCandidates: Array<[number, number]> = [
    [-96, 36.5],
    [-101.5, 35.5],
    [-90.6, 35.8],
    [-103, 64],
  ];
  for (const [tx, tz] of targetCandidates) addArcheryTarget(tx, tz, tx + 2, tz + 12);

  // -------------------------------------------------------------------------
  // 7. Murkwater Fen: sunken rowboats and cattail clusters
  // -------------------------------------------------------------------------
  const fenWaterOk = (x: number, z: number): boolean => {
    if (Math.abs(x) > 176 || Math.abs(z) > 176) return false;
    if (world.distanceToAnyRoad(x, z) < 5.5) return false;
    if (riverSignedDistance(x, z) < 2.8) return false;
    if (isOnBridge(x, z, 3.5) || isOnDock(x, z, 2.5)) return false;
    return true;
  };

  const addRowboat = (x: number, z: number, rotation: number, scale = 1): boolean => {
    if (!fenWaterOk(x, z)) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rotation;
      group.rotation.z = 0.09;
      group.scale.setScalar(scale);
      const hullWood = gameMaterial(0x604635, { roughness: 0.95 });
      const trim = gameMaterial(0x7c5d43, { roughness: 0.92 });
      const dark = gameMaterial(0x30251f, { roughness: 0.98 });
      // Low open rowboat: keel, angled sides, bow/stern wedges and thwarts.
      shadowMesh(group, new THREE.BoxGeometry(0.95, 0.16, 2.5), dark, 0, 0.15, 0);
      for (const side of [-1, 1]) {
        const plank = shadowMesh(group, new THREE.BoxGeometry(0.16, 0.46, 2.65), hullWood, side * 0.55, 0.36, 0);
        plank.rotation.z = side * 0.28;
      }
      for (const end of [-1, 1]) {
        const wedge = shadowMesh(group, new THREE.ConeGeometry(0.52, 0.95, 4), trim, 0, 0.32, end * 1.58);
        wedge.rotation.x = end * Math.PI / 2;
        wedge.rotation.y = Math.PI / 4;
      }
      for (const seatZ of [-0.5, 0.55]) {
        shadowMesh(group, new THREE.BoxGeometry(0.88, 0.1, 0.32), trim, 0, 0.45, seatZ);
      }
      const oar = shadowMesh(group, new THREE.CylinderGeometry(0.04, 0.045, 1.9, 5), world.shared.logMat, 0.25, 0.52, 0.15);
      oar.rotation.x = 0.95;
      oar.rotation.z = 0.18;
      oar.userData.keepDetail = true;
      const waterline = shadowMesh(group, new THREE.BoxGeometry(1.0, 0.04, 2.2), gameMaterial(0x4f9998, { roughness: 0.35, emissive: 0x1c4d52, emissiveIntensity: 0.2 }), 0, 0.2, 0);
      waterline.userData.keepDetail = true;
    });
    reserve(x, z, 1.4);
    return true;
  };

  addRowboat(86.0, 136.2, 0.72, 1.0);
  addRowboat(138.6, 141.1, -0.55, 0.95);
  addRowboat(119.0, 123.6, 1.1, 0.9);

  const addCattailCluster = (x: number, z: number, scale: number): boolean => {
    if (!fenWaterOk(x, z)) return false;
    if (distanceToWater(x, z) > 2.2) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rng() * TAU;
      group.scale.setScalar(scale);
      const stemMat = gameMaterial(0x5b7d43, { roughness: 0.95 });
      const headMat = gameMaterial(0x5b3c24, { roughness: 0.98 });
      const leafMat = gameMaterial(0x6f8f4a, { roughness: 0.95 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rng() * 0.3;
        const r = 0.14 + rng() * 0.34;
        const height = 1.05 + rng() * 0.65;
        const stem = shadowMesh(group, new THREE.CylinderGeometry(0.022, 0.03, height, 4), stemMat, Math.cos(a) * r, height / 2, Math.sin(a) * r);
        stem.rotation.z = (rng() - 0.5) * 0.16;
        stem.userData.keepDetail = true;
        const head = shadowMesh(group, new THREE.CylinderGeometry(0.065, 0.065, 0.3, 6), headMat, Math.cos(a) * r, height * 0.96, Math.sin(a) * r);
        head.userData.keepDetail = true;
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 1.6 + 0.4;
        const blade = shadowMesh(group, new THREE.ConeGeometry(0.07, 0.95, 3), leafMat, Math.cos(a) * 0.28, 0.45, Math.sin(a) * 0.28);
        blade.rotation.z = Math.cos(a) * 0.24;
        blade.rotation.x = Math.sin(a) * 0.24;
        blade.userData.keepDetail = true;
      }
    });
    reserve(x, z, 0.45);
    return true;
  };

  for (const body of WATER_BODIES) {
    if (!body.id.startsWith('fen-')) continue;
    const rings = [1.02, 1.16];
    for (let ringIndex = 0; ringIndex < rings.length; ringIndex++) {
      const ringScale = rings[ringIndex];
      const count = ringIndex === 0 ? 9 : 7;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TAU + ringIndex * 0.35 + rng() * 0.2;
        const lx = Math.cos(angle) * body.rx * ringScale;
        const lz = Math.sin(angle) * body.rz * ringScale;
        const cos = Math.cos(body.rotation);
        const sin = Math.sin(body.rotation);
        const x = body.x + lx * cos - lz * sin;
        const z = body.z + lx * sin + lz * cos;
        addCattailCluster(x, z, 0.86 + rng() * 0.34);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 8. Ashlands Wilderness border: charred skulls and ruined pillars
  // -------------------------------------------------------------------------
  const addBorderPillar = (x: number, z: number, height: number, rotation: number): boolean => {
    if (!clearExterior(x, z, { roadPad: 4.0, waterPad: 5.0, reserve: 0.85 })) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rotation;
      group.rotation.z = (rng() - 0.5) * 0.08;
      const charStone = gameMaterial(0x4a4442, { roughness: 0.97 });
      const ashStone = gameMaterial(0x625651, { roughness: 0.94 });
      const ember = gameMaterial(0xff6c3a, { emissive: 0xd23612, emissiveIntensity: 0.8, roughness: 0.7 });
      shadowMesh(group, new THREE.BoxGeometry(1.05, 0.28, 1.05), charStone, 0, 0.14, 0);
      const shaft = shadowMesh(group, new THREE.CylinderGeometry(0.34, 0.42, height, 7), ashStone, 0, height / 2 + 0.25, 0);
      shaft.scale.x = 0.92;
      shadowMesh(group, new THREE.BoxGeometry(0.86, 0.2, 0.86), charStone, 0, height + 0.3, 0).rotation.y = 0.3;
      const broken = shadowMesh(group, new THREE.ConeGeometry(0.34, 0.7, 6), charStone, 0.16, height + 0.62, 0.08);
      broken.rotation.z = -0.18;
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + rotation;
        shadowMesh(group, new THREE.BoxGeometry(0.28, 0.16, 0.22), charStone, Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72).rotation.y = a;
      }
      shadowMesh(group, new THREE.BoxGeometry(0.14, 0.38, 0.05), ember, 0.34, height * 0.62, 0.22).rotation.y = 0.4;
    });
    addCollider(x, z, 0.62, 'ruined-pillar');
    reserve(x, z, 0.9);
    return true;
  };

  const addCharredSkull = (x: number, z: number, rotation: number): boolean => {
    if (!clearExterior(x, z, { roadPad: 4.0, waterPad: 5.0, reserve: 0.42 })) return false;
    const y = getTerrainHeight(x, z);
    addChunkProp(x, y, z, (group) => {
      group.rotation.y = rotation;
      const char = gameMaterial(0x2c2826, { roughness: 0.98 });
      const bone = gameMaterial(0x9d9482, { roughness: 0.95 });
      shadowMesh(group, new THREE.CylinderGeometry(0.08, 0.11, 0.82, 5), char, 0, 0.41, 0);
      const skull = shadowMesh(group, new THREE.DodecahedronGeometry(0.22, 0), bone, 0, 0.9, 0);
      skull.scale.set(0.92, 1.0, 1.08);
      shadowMesh(group, new THREE.ConeGeometry(0.08, 0.2, 4), char, -0.12, 1.1, 0).rotation.z = 0.5;
      shadowMesh(group, new THREE.ConeGeometry(0.08, 0.2, 4), char, 0.12, 1.1, 0).rotation.z = -0.5;
      const eyeMat = gameMaterial(0xff7a3a, { emissive: 0xe04318, emissiveIntensity: 1.0, roughness: 0.5 });
      for (const ex of [-0.08, 0.08]) {
        shadowMesh(group, new THREE.BoxGeometry(0.055, 0.045, 0.04), eyeMat, ex, 0.93, 0.2).userData.keepDetail = true;
      }
      // Small ash mound at the base.
      const mound = shadowMesh(group, new THREE.ConeGeometry(0.34, 0.18, 6), gameMaterial(0x514a48, { roughness: 0.99 }), 0, 0.08, 0);
      mound.scale.z = 0.85;
    });
    reserve(x, z, 0.46);
    return true;
  };

  const borderRng = mulberry32(0xa541a4d);
  const borderCount = 28;
  for (let i = 0; i < borderCount; i++) {
    const angle = (i / borderCount) * TAU + 0.1;
    const radius = WILDERNESS_RADIUS + (i % 3 === 0 ? -1.4 : 0.6);
    const x = WILDERNESS_CENTER.x + Math.cos(angle) * radius;
    const z = WILDERNESS_CENTER.z + Math.sin(angle) * radius;
    if (Math.hypot(x - 135, z + 135) < 22) continue;
    if (i % 4 === 0) {
      addBorderPillar(x, z, 1.8 + borderRng() * 1.1, borderRng() * TAU);
    } else if (i % 2 === 0) {
      addCharredSkull(x, z, Math.atan2(WILDERNESS_CENTER.x - x, WILDERNESS_CENTER.z - z) + (borderRng() - 0.5) * 0.8);
    } else {
      addBorderPillar(x, z, 1.1 + borderRng() * 0.6, borderRng() * TAU);
    }
  }

  // -------------------------------------------------------------------------
  // 9. Polished Quaternius / KayKit asset props (instanced + 5x5 chunk culled)
  // -------------------------------------------------------------------------
  if (story) {
    const interiorPlans: Record<string, AssetPropFamily[]> = {
      bank: ['bookcase', 'workbench', 'weaponStand', 'shieldWooden'],
      forge: ['anvil', 'workbench', 'weaponStand', 'pickaxe', 'axe', 'torchMetal'],
      tavern: ['torchMetal', 'workbench', 'bookcase', 'barrel'],
      store: ['bookcase', 'crate', 'barrel', 'torchMetal'],
      fletching: ['weaponRack', 'weaponStand', 'workbench', 'swordBronze', 'shieldWooden', 'torchMetal'],
      // Dwarven buildings are hand-furnished only, strictly around the perimeter.
      'dwarf-hall': [],
      'dwarf-vault': [],
      'dwarf-provision': [],
      'dwarf-workshop': [],
      'ranger-shed': ['weaponRack', 'weaponStand', 'shieldWooden', 'swordBronze', 'workbench', 'pickaxe', 'torchMetal'],
    };
    const propRadius: Partial<Record<AssetPropFamily, number>> = {
      workbench: 0.72, stallEmpty: 0.9, weaponStand: 0.45, weaponRack: 0.58,
      bookcase: 0.58, anvil: 0.48, barrel: 0.48, crate: 0.48, torchMetal: 0.38,
    };
    const colliders = world.colliders as Array<{ x: number; z: number; x2?: number; z2?: number; radius: number; tag?: string }>;
    const clearOfColliders = (wx: number, wz: number, r: number): boolean => {
      for (const c of colliders) {
        // Building wall colliders are skipped: wall-flush furniture is allowed right against them.
        if (c.tag && c.tag.endsWith('-wall')) continue;
        if (c.x2 !== undefined && c.z2 !== undefined) {
          const vx = c.x2 - c.x;
          const vz = c.z2 - c.z;
          const l2 = vx * vx + vz * vz || 1;
          const t = Math.max(0, Math.min(1, ((wx - c.x) * vx + (wz - c.z) * vz) / l2));
          if (Math.hypot(wx - (c.x + vx * t), wz - (c.z + vz * t)) < c.radius + r + 0.4) return false;
        } else if (Math.hypot(wx - c.x, wz - c.z) < c.radius + r + 0.4) return false;
      }
      return true;
    };
    for (const b of allBuildings) {
      const plan = interiorPlans[b.id];
      if (!plan || plan.length === 0) continue;
      const ink = getTerrainHeight(b.x, b.z) + 0.085;
      // Global interior rule: decorative props only on perimeter wall slots, never in the
      // center walkway or doorway zone. Wall inset 0.92 puts every prop within 1.5 units
      // of an interior wall (interior wall face sits 0.28 inside the footprint).
      const wallInset = 0.92;
      const wallX = b.width / 2 - wallInset;
      const wallZ = b.depth / 2 - wallInset;
      const candidates: Array<{ lx: number; lz: number; wallRot: number }> = [];
      // The Village Tavern's tall bookcase sits flush on its north-west wall
      // (local +X wall), clear of the central floor and door lane.
      if (b.id === 'tavern') candidates.push({ lx: wallX, lz: -1.6, wallRot: -Math.PI / 2 });
      for (let lx = -wallX + 0.35; lx <= wallX - 0.35 + 1e-6; lx += 1.15) {
        candidates.push({ lx, lz: -wallZ, wallRot: 0 });
        if (Math.abs(lx) > 2.85) candidates.push({ lx, lz: wallZ, wallRot: Math.PI });
      }
      for (let lz = -wallZ + 0.8; lz <= wallZ - 0.8 + 1e-6; lz += 1.15) {
        candidates.push({ lx: -wallX, lz, wallRot: Math.PI / 2 });
        candidates.push({ lx: wallX, lz, wallRot: -Math.PI / 2 });
      }
      const chosen: Array<{ wx: number; wz: number; r: number }> = [];
      let budget = plan.length;
      const orderedPlan = b.id === 'tavern' ? ['bookcase' as AssetPropFamily, ...plan.filter((family) => family !== 'bookcase')] : plan;
      for (const family of orderedPlan) {
        if (budget <= 0) break;
        const r = propRadius[family] ?? 0.42;
        let placedSpot = false;
        for (const { lx, lz, wallRot } of candidates) {
          if (Math.abs(lx) < 2.45 && lz > b.depth / 2 - 3.2) continue;
          const p = localToWorld(b.x, b.z, b.rotation, lx, lz);
          if (!clearOfColliders(p.x, p.z, r)) continue;
          if (chosen.some((c) => Math.hypot(c.wx - p.x, c.wz - p.z) < c.r + r + 0.75)) continue;
          const rot = b.rotation + wallRot + (family === 'bookcase' ? Math.PI : 0);
          story.add(family, p.x, ink, p.z, { rotY: rot, scale: family === 'stallEmpty' ? 0.86 : 1 });
          chosen.push({ wx: p.x, wz: p.z, r });
          placedSpot = true;
          budget -= 1;
          break;
        }
        if (!placedSpot) continue;
      }
    }

    // Sunvale Farm props are hand-built inside sunvaleFarm.ts (clean porch and courtyard).

    // Old Watchtower Ruins courtyard at (8,-125).
    const ruinTx = 8;
    const ruinTz = -125;
    const addRuinProp = (family: AssetPropFamily, lx: number, lz: number, rotY: number, scale = 1): void => {
      const wx = ruinTx + lx;
      const wz = ruinTz + lz;
      story.add(family, wx, getTerrainHeight(wx, wz) + 0.05, wz, { rotY, scale });
    };
    addRuinProp('weaponStand', 6.2, 0.8, -Math.PI / 2);
    addRuinProp('workbench', -6.3, 1.9, Math.PI / 2);
    addRuinProp('shieldWooden', 6.4, 3.6, -Math.PI / 2);
    addRuinProp('swordBronze', 6.9, 3.15, -Math.PI / 2 - 0.25);
    addRuinProp('barrel', -6.6, -2.6, 0.3);
    addRuinProp('crate', 6.7, -2.4, -0.2);
    addRuinProp('wallWindow', -3.6, 6.9, Math.PI / 2 + 0.4, 0.9);
  }
}
