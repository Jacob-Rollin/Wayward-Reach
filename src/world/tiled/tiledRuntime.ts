/**
 * Runtime Tiled map integration.
 *
 * - `tiledResourceLayout()`: harvestable trees and ore rocks come from the
 *   overworld `resources` layer, so painting or removing those tiles in Tiled
 *   changes the real world nodes (harvest, respawn, chunk merging unchanged).
 * - `applyTiledStationOverrides()`: station trigger positions come from the
 *   overworld `stations` object layer (point objects named after a station id).
 * - `attachTiledWorld()`: compares the overworld grid with the generated
 *   baseline. Baseline cells add nothing (the procedural world stays exactly
 *   as before). Edited cells get lightweight instanced 3D pieces plus solid
 *   colliders (structures and deep water). Also adds the optional
 *   `public/models/hero_props.glb` visual overlay (never adds colliders).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GltfActor, hasGltf, type GltfClipState, type GltfKey } from '../../engine/GltfLibrary';
import {
  BOSS_DEFS,
  ENEMY_SPAWNS,
  PASTURE,
  PLAZA_RADIUS,
  SPAWN_POINTS,
  STATIONS,
  VILLAGE_CENTER,
  ZONES,
  type CircleCollider,
  type EnemyKind,
  type EnemySpawnDef,
  type GatherableLayout,
  type StationKind,
  type ZoneId,
} from '../../game/config';
import type { BossId } from '../../game/progression';
import { ORE_INFO, TREE_INFO } from '../../game/simulation/resources';
import type { WorldLayout } from '../chunks/resourceLayout';
import type { World } from '../../game/World';
import { buildOverworldBaseline, type MapBaseline } from './mapBaseline';
import { buildCampfirePrefab } from '../builders/campfirePrefab';
import { ROBOT_BOSS_TILES, ROBOT_ENEMY_TILES } from './robotRoster';
import {
  ORE_TILE_TO_GAME,
  TILE_BY_NAME,
  TILED_TILE_LAYERS,
  tileColorHex,
  type TileDef,
} from './tileCatalog';
import {
  getOverworldMap,
  getTiledObjects,
  tileCenter,
  tileNameAt,
  type TiledMap,
} from './tiledMaps';

export interface TiledWorldStats {
  /** Edited cells that produced a 3D piece. */
  added: number;
  /** Baseline tiles deleted in the map (visual removal is not applied). */
  removed: number;
  /** Colliders pushed onto world.colliders. */
  colliders: number;
  /** InstancedMesh batches created for edited cells. */
  batches: number;
  /** Robot World GLB actors placed for painted robot spawn/boss tiles. */
  robotActors: number;
  /** True once /models/hero_props.glb loaded. */
  heroProps: boolean;
  resourceTrees: number;
  resourceRocks: number;
  /** Always 0: fixed fishing spots were removed in favour of fishing anywhere. */
  extraFishSpots: number;
}

let worldStats: TiledWorldStats | null = null;
let heroPropsLoaded = false;
let heroPropsRequested = false;
let baselineCache: MapBaseline | null = null;

// Tiled-painted guild_gate tiles: closed by default, opened while a player
// has Woodcutting or Mining Lv 15+ (World.setTiledGatesOpen).
let tiledGuildGateOpen = false;
const tiledGuildGateColliders: CircleCollider[] = [];
const tiledGuildGateMeshes: THREE.Object3D[] = [];

/** Opens or closes every Tiled-painted guild gate (colliders + door leaves). */
export function setTiledGatesOpen(open: boolean): void {
  if (tiledGuildGateOpen === open) return;
  tiledGuildGateOpen = open;
  for (const collider of tiledGuildGateColliders) collider.disabled = open;
  for (const mesh of tiledGuildGateMeshes) mesh.visible = !open;
}

/** Cached overworld baseline (also used by the 2D map overlay). */
export function getOverworldBaseline(): MapBaseline {
  if (!baselineCache) baselineCache = buildOverworldBaseline();
  return baselineCache;
}

export function getTiledWorldStats(): TiledWorldStats | null {
  return worldStats;
}

/** Deterministic 0..1 hash for a tile cell (keeps node scales/rotations stable). */
function cellHash(tx: number, ty: number, salt: number): number {
  let h = Math.imul(tx + 374761393, 668265263) ^ Math.imul(ty + 1274126177, 2246822519) ^ Math.imul(salt + 1, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Builds the harvestable tree/rock layout from the overworld `resources`
 * layer. Returns null when no overworld map is loaded.
 */
export function tiledResourceLayout(): WorldLayout | null {
  const map = getOverworldMap();
  if (!map || !map.layers.resources) return null;
  const trees: GatherableLayout[] = [];
  const rocks: GatherableLayout[] = [];
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const name = tileNameAt(map, 'resources', tx, ty);
      if (!name) continue;
      const def = TILE_BY_NAME.get(name);
      if (!def) continue;
      const { x, z } = tileCenter(map, tx, ty);
      if (def.treeKind) {
        const kind = def.treeKind;
        const info = TREE_INFO[kind];
        if (!info) continue;
        const scale = kind === 'normal' ? 0.86 + cellHash(tx, ty, 1) * 0.3 : 0.9 + cellHash(tx, ty, 1) * 0.24;
        const radius = (kind === 'normal' ? 0.6 : kind === 'oak' ? 0.72 : kind === 'magic' ? 0.8 : 0.68) * scale;
        trees.push({
          id: `tree-${kind}-${trees.length + 1}`,
          kind,
          x,
          z,
          scale,
          radius,
          rotation: cellHash(tx, ty, 2) * Math.PI * 2,
          maxHits: info.hits,
          variant: Math.floor(cellHash(tx, ty, 3) * 3),
        });
      } else if (def.oreTier) {
        const tier = ORE_TILE_TO_GAME[def.oreTier];
        const info = ORE_INFO[tier];
        if (!info) continue;
        const scale = 0.86 + cellHash(tx, ty, 4) * 0.28;
        rocks.push({
          id: `rock-${tier}-${rocks.length + 1}`,
          kind: 'rock',
          oreTier: tier,
          x,
          z,
          scale,
          radius: 1.08 * scale,
          rotation: cellHash(tx, ty, 5) * Math.PI * 2,
          maxHits: info.hits,
          variant: Math.floor(cellHash(tx, ty, 6) * 3),
        });
      }
    }
  }
  return { trees, rocks };
}

const stationOverrideMaps = new WeakSet<TiledMap>();

/**
 * Applies world positions from the overworld `stations` object layer to the
 * matching STATIONS entries (named by station id). The generated map holds the
 * same coordinates as the config, so the baseline is unchanged; moving a
 * station point in Tiled moves that trigger.
 */
export function applyTiledStationOverrides(): void {
  const map = getOverworldMap();
  if (!map || stationOverrideMaps.has(map)) return;
  stationOverrideMaps.add(map);
  // Build the baseline from the config coordinates BEFORE any station moves,
  // so the runtime delta check still compares against the generated layout.
  getOverworldBaseline();
  for (const object of getTiledObjects(map, 'stations')) {
    const id = typeof object.properties.id === 'string' ? object.properties.id : object.name;
    if (!id) continue;
    const station = STATIONS.find((entry) => entry.id === id);
    if (!station) continue;
    if (Number.isFinite(object.worldX) && Number.isFinite(object.worldZ)) {
      station.x = object.worldX;
      station.z = object.worldZ;
    }
  }
}

// ---------------------------------------------------------------------------
// Edited-tile 3D geometry (one instanced batch per tile name)
// ---------------------------------------------------------------------------

function tinted(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const name of Object.keys(flat.attributes)) {
    if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
  }
  if (!flat.getAttribute('normal')) flat.computeVertexNormals();
  const position = flat.getAttribute('position');
  const c = new THREE.Color(color);
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  geometry.translate(x, y, z);
  return tinted(geometry, color);
}

/** Box rotated around Y (and optionally Z) before translation. */
function angledBox(w: number, h: number, d: number, x: number, y: number, z: number, color: number, ry = 0, rz = 0): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  if (rz) geometry.rotateZ(rz);
  if (ry) geometry.rotateY(ry);
  geometry.translate(x, y, z);
  return tinted(geometry, color);
}

/** Low-poly humanoid NPC body parts shared by the Tiled NPC marker tiles. */
function humanoidParts(robe: number, accent: number): THREE.BufferGeometry[] {
  const head = new THREE.SphereGeometry(0.21, 8, 6);
  head.translate(0, 1.62, 0);
  return [
    box(0.16, 0.62, 0.18, -0.13, 0.31, 0, darken(robe, 0.55)),
    box(0.16, 0.62, 0.18, 0.13, 0.31, 0, darken(robe, 0.55)),
    box(0.52, 0.62, 0.32, 0, 0.94, 0, robe),
    box(0.68, 0.16, 0.38, 0, 1.24, 0, accent),
    box(0.14, 0.55, 0.16, -0.34, 0.94, 0, darken(robe, 0.78)),
    box(0.14, 0.55, 0.16, 0.34, 0.94, 0, darken(robe, 0.78)),
    tinted(head, 0xd9b38c),
  ];
}

/** Closed door leaves of a guild gate (hidden while the gate is unlocked). */
function guildGateDoorGeometry(): THREE.BufferGeometry | null {
  return mergeParts([
    box(0.68, 1.72, 0.12, -0.36, 0.92, 0, 0x4a505a),
    box(0.68, 1.72, 0.12, 0.36, 0.92, 0, 0x4a505a),
    box(1.42, 0.14, 0.18, 0, 1.55, 0, 0x30353d),
    box(1.42, 0.14, 0.18, 0, 0.9, 0, 0x30353d),
    box(1.42, 0.14, 0.18, 0, 0.3, 0, 0x30353d),
    box(0.24, 0.24, 0.2, 0, 1.15, 0.08, 0xd8b04a),
  ]);
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const merged = mergeGeometries(parts, false);
  for (const part of parts) if (part !== merged) part.dispose();
  return merged;
}

function darken(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 255) * factor);
  const g = Math.round(((color >> 8) & 255) * factor);
  const b = Math.round((color & 255) * factor);
  return (r << 16) | (g << 8) | b;
}

// ---------------------------------------------------------------------------
// Neighbour-aware organic road and water tiles
// ---------------------------------------------------------------------------
// Tiled edits of dirt_road / river_water read the 8 surrounding cells of the
// same map layer. Each 4-corner shape variant is batched in its own
// InstancedMesh, so curves stay smooth while draw calls stay low.
const SMOOTH_N = 1;
const SMOOTH_E = 2;
const SMOOTH_S = 4;
const SMOOTH_W = 8;
const SMOOTH_NE = 16;
const SMOOTH_SE = 32;
const SMOOTH_SW = 64;
const SMOOTH_NW = 128;
type SmoothKind = 'road' | 'water';
const SMOOTH_ROAD_LINKS = new Set(['dirt_road', 'cobble_plaza', 'bridge', 'dock']);

function smoothKindFor(name: string): SmoothKind | null {
  if (name === 'dirt_road') return 'road';
  if (name === 'river_water') return 'water';
  return null;
}

/** 8-bit neighbour mask: N/E/S/W cardinals plus NE/SE/SW/NW diagonals. */
function smoothNeighborMaskAt(map: TiledMap, kind: SmoothKind, tx: number, ty: number): number {
  const linked = (nx: number, ny: number): boolean => {
    if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) return false;
    if (kind === 'road') {
      const name = tileNameAt(map, 'roads', nx, ny);
      return name !== null && SMOOTH_ROAD_LINKS.has(name);
    }
    return tileNameAt(map, 'water', nx, ny) === 'river_water';
  };
  let mask = 0;
  if (linked(tx, ty - 1)) mask |= SMOOTH_N;
  if (linked(tx + 1, ty)) mask |= SMOOTH_E;
  if (linked(tx, ty + 1)) mask |= SMOOTH_S;
  if (linked(tx - 1, ty)) mask |= SMOOTH_W;
  if (linked(tx + 1, ty - 1)) mask |= SMOOTH_NE;
  if (linked(tx + 1, ty + 1)) mask |= SMOOTH_SE;
  if (linked(tx - 1, ty + 1)) mask |= SMOOTH_SW;
  if (linked(tx - 1, ty - 1)) mask |= SMOOTH_NW;
  return mask;
}

interface OrganicShapeOptions {
  /** Edge reach when the matching cardinal neighbour connects (full tile seam). */
  presentExtent: number;
  /** Edge reach when that cardinal neighbour is absent (pulled in for a soft edge). */
  absentExtent: number;
  /** Corner reach when only the diagonal neighbour connects (overlaps that corner). */
  diagExtent: number;
  /** Corner rounding for an exposed corner (no neighbour on either adjacent side). */
  radiusExposed: number;
  /** Corner rounding when one adjacent side connects and the other is open. */
  radiusOne: number;
  /** Corner rounding toward a diagonal-only neighbour. */
  radiusDiagonal: number;
  /** Corner rounding at a filled inside corner (both adjacent sides connect). */
  radiusFilled: number;
}

const CORNER_DEFS = [
  { sx: 1, sy: 1, bitX: SMOOTH_E, bitV: SMOOTH_N, bitDiag: SMOOTH_NE },
  { sx: -1, sy: 1, bitX: SMOOTH_W, bitV: SMOOTH_N, bitDiag: SMOOTH_NW },
  { sx: -1, sy: -1, bitX: SMOOTH_W, bitV: SMOOTH_S, bitDiag: SMOOTH_SW },
  { sx: 1, sy: -1, bitX: SMOOTH_E, bitV: SMOOTH_S, bitDiag: SMOOTH_SE },
] as const;

/** Rounded corner polygon in shape space (u = east, v = north). */
function organicShape(mask: number, opt: OrganicShapeOptions): THREE.Shape {
  const corners = CORNER_DEFS.map((def) => {
    const px = (mask & def.bitX) !== 0;
    const pv = (mask & def.bitV) !== 0;
    const diag = (mask & def.bitDiag) !== 0;
    const x = def.sx * (px ? opt.presentExtent : !pv && diag ? opt.diagExtent : opt.absentExtent);
    const v = def.sy * (pv ? opt.presentExtent : !px && diag ? opt.diagExtent : opt.absentExtent);
    let radius: number;
    if (px && pv) radius = opt.radiusFilled;
    else if (px || pv) radius = opt.radiusOne;
    else if (diag) radius = opt.radiusDiagonal;
    else radius = opt.radiusExposed;
    return { x, v, radius };
  });
  const shape = new THREE.Shape();
  const n = corners.length;
  for (let i = 0; i < n; i += 1) {
    const c = corners[i];
    const prev = corners[(i + n - 1) % n];
    const next = corners[(i + 1) % n];
    const dPrev = Math.hypot(prev.x - c.x, prev.v - c.v) || 1;
    const dNext = Math.hypot(next.x - c.x, next.v - c.v) || 1;
    const r = Math.min(c.radius, dPrev * 0.45, dNext * 0.45);
    const entryX = c.x + ((prev.x - c.x) / dPrev) * r;
    const entryV = c.v + ((prev.v - c.v) / dPrev) * r;
    const exitX = c.x + ((next.x - c.x) / dNext) * r;
    const exitV = c.v + ((next.v - c.v) / dNext) * r;
    if (i === 0) shape.moveTo(entryX, entryV);
    else shape.lineTo(entryX, entryV);
    if (r > 0.001) shape.quadraticCurveTo(c.x, c.v, exitX, exitV);
  }
  shape.closePath();
  return shape;
}

function organicShapeGeometry(mask: number, opt: OrganicShapeOptions, color: number, y: number): THREE.BufferGeometry {
  const geometry = new THREE.ShapeGeometry(organicShape(mask, opt), 6);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  return tinted(geometry, color);
}

const ROAD_TOP_OPTIONS: OrganicShapeOptions = {
  presentExtent: 1.0,
  absentExtent: 0.84,
  diagExtent: 1.08,
  radiusExposed: 0.56,
  radiusOne: 0.32,
  radiusDiagonal: 0.3,
  radiusFilled: 0.02,
};
const ROAD_SHOULDER_OPTIONS: OrganicShapeOptions = {
  presentExtent: 1.0,
  absentExtent: 0.95,
  diagExtent: 1.1,
  radiusExposed: 0.64,
  radiusOne: 0.38,
  radiusDiagonal: 0.34,
  radiusFilled: 0.02,
};
const WATER_SURFACE_OPTIONS: OrganicShapeOptions = {
  presentExtent: 1.0,
  absentExtent: 0.86,
  diagExtent: 1.08,
  radiusExposed: 0.6,
  radiusOne: 0.34,
  radiusDiagonal: 0.3,
  radiusFilled: 0.02,
};

const smoothGeometryCache = new Map<string, THREE.BufferGeometry>();

/** One cached organic geometry per tile name + neighbour mask. */
function smoothTileGeometry(def: TileDef, kind: SmoothKind, mask: number): THREE.BufferGeometry {
  const key = `${def.name}:${mask}`;
  const cached = smoothGeometryCache.get(key);
  if (cached) return cached;
  const color = tileColorHex(def);
  let geometry: THREE.BufferGeometry;
  if (kind === 'road') {
    // Lower darker shoulder skirt blends the winding path into the grass.
    const shoulder = organicShapeGeometry(mask, ROAD_SHOULDER_OPTIONS, darken(color, 0.72), 0.05);
    const top = organicShapeGeometry(mask, ROAD_TOP_OPTIONS, color, 0.09);
    geometry = mergeParts([shoulder, top]) ?? top;
  } else {
    // Solid opaque water sheet only: no white shoreline foam overlay or edge seams.
    geometry = organicShapeGeometry(mask, WATER_SURFACE_OPTIONS, color, 0.085);
  }
  geometry.computeBoundingSphere();
  smoothGeometryCache.set(key, geometry);
  return geometry;
}

/** Subtle per-cell brightness shift breaks up repeating tile colours. */
function organicTint(tx: number, ty: number): number {
  const h = Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453;
  const f = h - Math.floor(h);
  return 0.93 + f * 0.12;
}

// ---- Final spawn, boss, campfire & vendor tile tables -----------------------
interface EnemySpawnTileInfo {
  /** Live enemy spawned by a painted tile (null = marker only, no Enemy kind yet). */
  model: EnemyKind | null;
  color: number;
  accent: number;
  shape: 'goblin' | 'skeleton' | 'spider' | 'crab' | 'knight' | 'drone' | 'mech';
}

const ENEMY_SPAWN_TILES: Record<string, EnemySpawnTileInfo> = {
  spawn_goblin: { model: 'goblinScout', color: 0x5fa848, accent: 0xe0c060, shape: 'goblin' },
  spawn_skeleton: { model: 'skeleton', color: 0xd9d4c2, accent: 0x8a8f9a, shape: 'skeleton' },
  spawn_spider: { model: 'spider', color: 0x6d4696, accent: 0xc79bf0, shape: 'spider' },
  spawn_rock_crab: { model: 'rockCrab', color: 0xb8794a, accent: 0xffc27a, shape: 'crab' },
  spawn_dark_knight: { model: 'darkKnight', color: 0x4a3a63, accent: 0xe05a6a, shape: 'knight' },
  spawn_drone: { model: null, color: 0x5f8fa0, accent: 0x7df3ff, shape: 'drone' },
  spawn_mech: { model: null, color: 0x7a7a88, accent: 0xff9a4a, shape: 'mech' },
};

interface BossSpawnTileInfo {
  /** Live Boss moved by a painted tile (null = marker only boss). */
  id: BossId | null;
  color: number;
  accent: number;
}

const BOSS_SPAWN_TILES: Record<string, BossSpawnTileInfo> = {
  boss_goblin_warlord: { id: 'goblinWarlord', color: 0xff7a5a, accent: 0xff6b4a },
  boss_moss_giant: { id: 'mossGiant', color: 0x7dff8a, accent: 0x7db35c },
  boss_stone_golem: { id: 'stoneGolem', color: 0xffb347, accent: 0xb9a57a },
  boss_swamp_lich: { id: 'swampLich', color: 0xb07bff, accent: 0x6de3c1 },
  boss_ember_dragon: { id: 'emberDragon', color: 0xff6a3a, accent: 0xff7a2f },
  boss_chaos_titan: { id: 'chaosTitan', color: 0xff5a6a, accent: 0x9b4dff },
  boss_overlord_prime: { id: null, color: 0x7df3ff, accent: 0x5a8ad6 },
};

interface RobotTileActorInfo {
  key: GltfKey;
  height: number;
  clips: Partial<Record<GltfClipState, string[]>>;
}

/** Robot World spawn/boss tiles drawn with the Quaternius sci-fi GLB models. */
const ROBOT_TILE_ACTORS: Record<string, RobotTileActorInfo> = {
  spawn_cyber_hound: {
    key: ROBOT_ENEMY_TILES.spawn_cyber_hound.model,
    height: ROBOT_ENEMY_TILES.spawn_cyber_hound.height,
    clips: { idle: ['Idle'], walk: ['Walk'], run: ['Run'], attack: ['Attack'], block: ['Charge'], die: ['TurnOff'], hit: ['Hit'] },
  },
  spawn_shield_bot: {
    key: ROBOT_ENEMY_TILES.spawn_shield_bot.model,
    height: ROBOT_ENEMY_TILES.spawn_shield_bot.height,
    clips: { idle: ['Idle', 'Look'], walk: ['Walk'], run: ['Run'], attack: ['Attack'], block: ['Charging'], die: ['TurnOff'], hit: ['Hit'] },
  },
  boss_arc_warden: {
    key: ROBOT_BOSS_TILES.boss_arc_warden.model,
    height: ROBOT_BOSS_TILES.boss_arc_warden.height,
    clips: { idle: ['Idle'], walk: ['Walk'], run: ['Run'], attack: ['Attack', 'AttackAuto'], die: ['TurnOff'], hit: ['Hit'] },
  },
};

interface VendorTileInfo {
  station: StationKind;
  robe: number;
  accent: number;
  hat: 'cap' | 'helm' | 'hood' | 'visor';
}

const VENDOR_TILES: Record<string, VendorTileInfo> = {
  npc_vendor_general: { station: 'store', robe: 0x3b7dd8, accent: 0xffd45e, hat: 'cap' },
  npc_vendor_dwarf: { station: 'quartermaster', robe: 0x8a5a32, accent: 0xe8b878, hat: 'helm' },
  npc_vendor_ranger: { station: 'fletching', robe: 0x2e7a4f, accent: 0x8fe08a, hat: 'hood' },
  npc_vendor_tech: { station: 'store', robe: 0x2a6a7a, accent: 0x7df3ff, hat: 'visor' },
};

const SPAWN_OVERRIDE_NAMES = new Set<string>([
  'player_spawn',
  ...Object.keys(ENEMY_SPAWN_TILES),
  ...Object.keys(BOSS_SPAWN_TILES),
]);

const BUILDING_TILES = new Set([
  'bank_hall',
  'blacksmith',
  'tavern',
  'general_store',
  'fletching_lodge',
  'dwarf_forge',
  'cyber_forge',
]);

function playerSpawnGeometry(): THREE.BufferGeometry | null {
  const disc = new THREE.CircleGeometry(0.86, 20);
  disc.rotateX(-Math.PI / 2);
  disc.translate(0, 0.035, 0);
  const ring = new THREE.TorusGeometry(0.68, 0.06, 8, 22);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.09, 0);
  const star = new THREE.OctahedronGeometry(0.18, 0);
  star.translate(0, 0.34, 0);
  return mergeParts([
    tinted(disc, 0x203a2a),
    tinted(ring, 0x7dffb0),
    box(0.12, 2.1, 0.12, 0, 1.05, 0, 0xc9a44a),
    angledBox(0.72, 0.46, 0.08, 0.4, 1.9, 0, 0x4fd98a),
    tinted(star, 0xffe27a),
  ]);
}

/** 3D marker for one specific enemy spawn tile. */
function enemySpawnTileGeometry(info: EnemySpawnTileInfo): THREE.BufferGeometry | null {
  const base = new THREE.CylinderGeometry(0.82, 0.9, 0.1, 12);
  base.translate(0, 0.05, 0);
  const ring = new THREE.TorusGeometry(0.6, 0.055, 6, 18);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.12, 0);
  const parts: THREE.BufferGeometry[] = [tinted(base, 0x262b24), tinted(ring, info.accent)];
  if (info.shape === 'spider') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        parts.push(angledBox(0.1, 0.08, 0.72, side * 0.3, 0.28, -0.22 + i * 0.22, info.color, side * 0.55));
      }
    }
    const body = new THREE.SphereGeometry(0.32, 8, 6);
    body.scale(1, 0.8, 1.15);
    body.translate(0, 0.46, 0);
    const head = new THREE.SphereGeometry(0.18, 8, 6);
    head.translate(0, 0.44, 0.34);
    parts.push(tinted(body, info.color), tinted(head, darken(info.color, 0.8)));
    parts.push(box(0.08, 0.08, 0.08, -0.09, 0.48, 0.48, info.accent), box(0.08, 0.08, 0.08, 0.09, 0.48, 0.48, info.accent));
  } else if (info.shape === 'crab') {
    const shell = new THREE.SphereGeometry(0.38, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    shell.translate(0, 0.16, 0);
    parts.push(tinted(shell, info.color));
    parts.push(box(0.26, 0.16, 0.34, -0.5, 0.3, 0.2, info.color), box(0.26, 0.16, 0.34, 0.5, 0.3, 0.2, info.color));
    parts.push(box(0.1, 0.1, 0.1, -0.18, 0.46, 0.28, info.accent), box(0.1, 0.1, 0.1, 0.18, 0.46, 0.28, info.accent));
  } else if (info.shape === 'drone') {
    const body = new THREE.SphereGeometry(0.3, 8, 6);
    body.scale(1.1, 0.7, 1.1);
    body.translate(0, 0.82, 0);
    parts.push(tinted(body, info.color));
    for (const side of [-1, 1]) {
      parts.push(box(0.62, 0.07, 0.09, side * 0.36, 0.96, 0, darken(info.color, 0.7)));
      parts.push(box(0.34, 0.05, 0.14, side * 0.58, 1.04, 0, info.accent));
    }
    parts.push(box(0.22, 0.1, 0.08, 0, 0.86, 0.32, info.accent), box(0.1, 0.26, 0.1, 0, 0.56, 0, 0x3a4a52));
  } else if (info.shape === 'mech') {
    parts.push(box(0.84, 0.72, 0.56, 0, 0.62, 0, info.color));
    parts.push(box(0.3, 0.42, 0.5, -0.6, 0.82, 0, darken(info.color, 0.7)), box(0.3, 0.42, 0.5, 0.6, 0.82, 0, darken(info.color, 0.7)));
    parts.push(box(0.42, 0.3, 0.36, 0, 1.22, 0.04, darken(info.color, 0.82)));
    parts.push(box(0.3, 0.1, 0.08, 0, 1.24, 0.24, info.accent), box(0.1, 0.36, 0.1, 0.24, 1.56, 0, info.accent));
    parts.push(box(0.2, 0.22, 0.2, -0.24, 0.2, 0, 0x44444c), box(0.2, 0.22, 0.2, 0.24, 0.2, 0, 0x44444c));
  } else if (info.shape === 'skeleton') {
    const skull = new THREE.SphereGeometry(0.24, 8, 6);
    skull.translate(0, 1.18, 0);
    parts.push(tinted(skull, 0xe6dcc6), box(0.12, 0.68, 0.12, 0, 0.66, 0, 0xd9d4c2));
    for (let i = 0; i < 3; i++) parts.push(box(0.46 - i * 0.06, 0.07, 0.12, 0, 0.94 - i * 0.2, 0, info.color));
    parts.push(angledBox(0.09, 1.1, 0.07, -0.36, 0.82, 0, 0xd9dde2, 0, 0.35));
    parts.push(box(0.08, 0.08, 0.08, -0.09, 1.2, 0.2, 0x1a1414), box(0.08, 0.08, 0.08, 0.09, 1.2, 0.2, 0x1a1414));
  } else if (info.shape === 'knight') {
    parts.push(box(0.5, 0.66, 0.36, 0, 0.66, 0, info.color));
    const helm = new THREE.SphereGeometry(0.24, 8, 6);
    helm.translate(0, 1.18, 0);
    parts.push(tinted(helm, darken(info.color, 0.8)), box(0.34, 0.1, 0.1, 0, 1.22, 0.18, info.accent));
    parts.push(box(0.12, 0.3, 0.12, -0.26, 1.44, 0, info.accent), box(0.12, 0.3, 0.12, 0.26, 1.44, 0, info.accent));
    parts.push(angledBox(0.09, 1.15, 0.07, 0.42, 0.86, 0, 0xd9dde2, 0, -0.25));
    parts.push(box(0.1, 0.2, 0.1, -0.42, 0.8, 0.16, info.accent));
  } else {
    // Goblin: short humanoid with pointy ears, eyes and a club.
    parts.push(box(0.46, 0.56, 0.34, 0, 0.56, 0, info.color));
    parts.push(box(0.16, 0.42, 0.18, -0.14, 0.2, 0, darken(info.color, 0.6)), box(0.16, 0.42, 0.18, 0.14, 0.2, 0, darken(info.color, 0.6)));
    const head = new THREE.SphereGeometry(0.22, 8, 6);
    head.translate(0, 1.02, 0);
    parts.push(tinted(head, darken(info.color, 1.25)));
    parts.push(angledBox(0.08, 0.26, 0.08, -0.24, 1.14, 0, info.color, 0, 0.5), angledBox(0.08, 0.26, 0.08, 0.24, 1.14, 0, info.color, 0, -0.5));
    parts.push(box(0.07, 0.07, 0.07, -0.08, 1.04, 0.2, info.accent), box(0.07, 0.07, 0.07, 0.08, 1.04, 0.2, info.accent));
    parts.push(angledBox(0.12, 0.8, 0.12, 0.36, 0.78, 0.06, 0x6b4f2c, 0, -0.3));
  }
  return mergeParts(parts);
}

/** 3D boss arena spawn marker (arena disc, braziers, banner pillar and skull crest). */
function bossSpawnTileGeometry(info: BossSpawnTileInfo): THREE.BufferGeometry | null {
  const disc = new THREE.CircleGeometry(0.92, 20);
  disc.rotateX(-Math.PI / 2);
  disc.translate(0, 0.035, 0);
  const ring = new THREE.TorusGeometry(0.74, 0.07, 8, 24);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.1, 0);
  const parts: THREE.BufferGeometry[] = [tinted(disc, 0x241418), tinted(ring, info.color)];
  for (const side of [-1, 1]) {
    parts.push(box(0.14, 0.9, 0.14, side * 0.62, 0.45, -0.52, darken(info.color, 0.55)));
    const flame = new THREE.ConeGeometry(0.14, 0.36, 6);
    flame.translate(side * 0.62, 1.08, -0.52);
    parts.push(tinted(flame, info.accent));
  }
  parts.push(box(0.58, 0.28, 0.34, 0, 0.16, 0.34, darken(info.color, 0.7)));
  parts.push(box(0.16, 1.24, 0.16, 0, 0.72, 0.34, 0x3a2626));
  const skull = new THREE.SphereGeometry(0.24, 8, 6);
  skull.translate(0, 1.46, 0.34);
  parts.push(tinted(skull, 0xe6dcc6));
  for (const side of [-1, 1]) {
    parts.push(angledBox(0.12, 0.46, 0.12, side * 0.3, 1.72, 0.34, info.accent, 0, -side * 0.55));
    parts.push(box(0.08, 0.07, 0.07, side * 0.1, 1.48, 0.54, 0x1a1414));
  }
  return mergeParts(parts);
}

/** Merchant figure placed behind a shop counter by an npc_vendor_* tile. */
function vendorTileGeometry(info: VendorTileInfo): THREE.BufferGeometry | null {
  const parts = humanoidParts(info.robe, info.accent);
  parts.push(box(0.56, 0.42, 0.1, 0, 0.92, 0.18, info.accent));
  if (info.hat === 'cap') {
    parts.push(box(0.56, 0.14, 0.6, 0, 1.86, 0, info.robe));
    parts.push(box(0.16, 0.16, 0.08, 0, 1.56, 0.28, 0xffd45e));
  } else if (info.hat === 'helm') {
    const helm = new THREE.SphereGeometry(0.28, 8, 6);
    helm.scale(1, 0.8, 1);
    helm.translate(0, 1.78, 0);
    parts.push(tinted(helm, 0x9a9a8a));
    parts.push(box(0.34, 0.3, 0.16, 0, 1.36, 0.2, 0xc9c2b0));
  } else if (info.hat === 'hood') {
    const hood = new THREE.ConeGeometry(0.34, 0.6, 7);
    hood.translate(0, 2.04, 0);
    parts.push(tinted(hood, info.robe));
    parts.push(angledBox(0.08, 1.2, 0.08, 0.36, 1.05, -0.2, 0x8a6a3f, 0, -0.25));
  } else {
    parts.push(box(0.42, 0.12, 0.1, 0, 1.66, 0.22, 0x7df3ff));
    parts.push(box(0.1, 0.28, 0.1, 0.24, 1.9, -0.1, 0x7df3ff));
  }
  return mergeParts(parts);
}

/** Procedural stand-ins used only when a Robot World GLB failed to load. */
function cyberHoundFallbackGeometry(): THREE.BufferGeometry | null {
  const body = new THREE.BoxGeometry(0.62, 0.38, 1.02);
  body.translate(0, 0.58, 0);
  const parts: THREE.BufferGeometry[] = [
    box(0.98, 0.04, 0.98, 0, 0.03, 0, 0x263845),
    tinted(body, 0x4f7a94),
    box(0.46, 0.18, 0.4, 0, 0.84, -0.16, 0x8fa3b5),
    box(0.44, 0.28, 0.44, 0, 0.56, 0.6, 0x3d5a70),
    box(0.34, 0.09, 0.08, 0, 0.64, 0.84, 0xb8f4ff),
    angledBox(0.12, 0.46, 0.12, 0.08, 0.86, -0.56, 0x4f7a94, 0.6),
  ];
  for (const side of [-1, 1]) {
    for (const zPos of [-0.38, 0.38]) {
      parts.push(angledBox(0.13, 0.46, 0.13, side * 0.4, 0.28, zPos, 0x2f4658, 0, side * 0.18));
    }
  }
  return mergeParts(parts);
}

function shieldBotFallbackGeometry(): THREE.BufferGeometry | null {
  const dome = new THREE.SphereGeometry(0.5, 12, 8);
  dome.scale(1, 0.72, 1);
  dome.translate(0, 0.9, -0.08);
  const eye = new THREE.CircleGeometry(0.19, 14);
  eye.translate(0, 0.9, 0.43);
  const plate = new THREE.BoxGeometry(1.18, 1.24, 0.14);
  plate.translate(0, 0.78, 0.6);
  const rim = new THREE.TorusGeometry(0.62, 0.06, 8, 4);
  rim.rotateZ(Math.PI / 4);
  rim.translate(0, 0.78, 0.65);
  return mergeParts([
    box(1.4, 0.08, 1.4, 0, 0.04, 0, 0x2a3440),
    tinted(dome, 0x6d869e),
    tinted(eye, 0x7df3ff),
    tinted(plate, 0x8ea4b8),
    tinted(rim, 0x5c7a94),
  ]);
}

function arcWardenFallbackGeometry(): THREE.BufferGeometry | null {
  const base = new THREE.CylinderGeometry(0.94, 1.04, 0.16, 12);
  base.translate(0, 0.08, 0);
  const outer = new THREE.TorusGeometry(0.78, 0.06, 8, 26);
  outer.rotateX(Math.PI / 2);
  outer.translate(0, 0.19, 0);
  const shell = new THREE.CylinderGeometry(0.44, 0.58, 1.5, 8);
  shell.translate(0, 1.02, 0);
  const crest = new THREE.ConeGeometry(0.36, 0.6, 8);
  crest.translate(0, 2.04, 0);
  const core = new THREE.OctahedronGeometry(0.22, 0);
  core.translate(0, 1.56, 0.44);
  const parts: THREE.BufferGeometry[] = [
    tinted(base, 0x2a2244),
    tinted(outer, 0x7df3ff),
    tinted(shell, 0x6b5bd0),
    tinted(crest, 0x4a3a8a),
    tinted(core, 0xe6dcff),
    box(1.9, 0.03, 0.06, 0, 0.045, 0, 0xff6a8a),
  ];
  for (const side of [-1, 1]) {
    parts.push(angledBox(0.16, 1.1, 0.16, side * 0.7, 0.72, 0, 0x4f3aa8, side * 0.22));
    const pylon = new THREE.OctahedronGeometry(0.2, 0);
    pylon.translate(side * 0.74, 1.42, 0);
    parts.push(tinted(pylon, side < 0 ? 0xd9a6ff : 0x7df3ff));
  }
  return mergeParts(parts);
}

/** Tile-local geometry (centred on the 2 x 2 cell, y = world height). */
function tileGeometry(def: TileDef): THREE.BufferGeometry | null {
  const color = tileColorHex(def);
  if (def.category === 'ground') {
    if (def.name === 'stairs_ramp') {
      const ramp = new THREE.BoxGeometry(2.3, 0.14, 2);
      ramp.rotateZ(Math.atan2(0.6, 2));
      ramp.translate(0, 0.3, 0);
      return tinted(ramp, color);
    }
    const top = Math.max(def.elevation ?? 0, 0.02);
    const height = Math.max(0.05, top + 0.06);
    const geometry = new THREE.BoxGeometry(2, height, 2);
    geometry.translate(0, top - height / 2, 0);
    return tinted(geometry, color);
  }
  if (def.name === 'dirt_road' || def.name === 'cobble_plaza' || def.name === 'bridge' || def.name === 'dock') {
    const deck = def.name === 'bridge' || def.name === 'dock';
    const size = def.name === 'bridge' ? 2.25 : 2;
    const geometry = new THREE.BoxGeometry(size, 0.06, size);
    geometry.translate(0, deck ? 0.16 : 0.06, 0);
    return tinted(geometry, color);
  }
  if (def.name === 'fence') {
    return mergeParts([
      box(0.16, 1.1, 0.16, -0.7, 0.55, 0, 0x8a6a3f),
      box(0.16, 1.1, 0.16, 0.7, 0.55, 0, 0x8a6a3f),
      box(1.55, 0.12, 0.1, 0, 0.78, 0, 0x6b4f2c),
      box(1.55, 0.12, 0.1, 0, 0.42, 0, 0x6b4f2c),
      box(2.0, 0.09, 0.2, 0, 0.1, 0, 0x7a5a32),
    ]);
  }
  if (def.name === 'cliff_wall') {
    return mergeParts([
      box(1.95, 2.4, 1.95, 0, 1.2, 0, color),
      box(2.05, 0.22, 2.05, 0, 2.45, 0, 0x8b8b86),
      box(1.3, 0.45, 1.3, 0.25, 2.8, 0.1, 0x7d7d78),
    ]);
  }
  if (def.name === 'dungeon_wall') {
    return mergeParts([
      box(1.95, 2.8, 1.95, 0, 1.4, 0, color),
      box(2.05, 0.2, 2.05, 0, 2.85, 0, 0x4f4b5c),
      box(1.2, 0.45, 0.4, 0, 1.7, 1.05, 0x2b2833),
    ]);
  }
  if (BUILDING_TILES.has(def.name)) {
    const roof = new THREE.ConeGeometry(1.62, 1.15, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(0, 2.98, 0);
    return mergeParts([
      box(1.85, 2.4, 1.85, 0, 1.2, 0, color),
      tinted(roof, darken(color, 0.5)),
      box(0.52, 0.95, 0.12, 0, 0.48, 0.94, 0x3a2516),
      box(0.86, 0.14, 0.2, 0, 2.44, 0.84, darken(color, 0.7)),
    ]);
  }
  if (def.name === 'prayer_altar') {
    const dais = new THREE.CylinderGeometry(0.85, 0.95, 0.25, 8);
    dais.translate(0, 0.125, 0);
    const star = new THREE.OctahedronGeometry(0.2, 0);
    star.translate(0, 1.05, 0);
    return mergeParts([
      tinted(dais, 0x9c9689),
      box(0.95, 0.5, 0.55, 0, 0.5, 0, color),
      box(0.6, 0.25, 0.4, 0, 0.82, 0, 0x807a70),
      tinted(star, 0xf4c95a),
    ]);
  }
  if (def.name === 'rift_portal') {
    const ring = new THREE.TorusGeometry(0.72, 0.13, 8, 18);
    ring.translate(0, 1.25, 0);
    const core = new THREE.CircleGeometry(0.58, 16);
    core.translate(0, 1.25, 0);
    const base = new THREE.CylinderGeometry(0.5, 0.62, 0.18, 8);
    base.translate(0, 0.09, 0);
    return mergeParts([tinted(ring, color), tinted(core, 0x2a0a3a), tinted(base, 0x4a3d63)]);
  }
  if (def.name === 'dungeon_entrance') {
    const mound = new THREE.DodecahedronGeometry(1.15, 0);
    mound.scale(1.25, 1.05, 0.85);
    mound.translate(0, 0.95, 0);
    return mergeParts([tinted(mound, color), box(0.95, 1.35, 0.35, 0, 0.68, 0.86, 0x140f0c)]);
  }
  if (def.name === 'exit_ladder') {
    const parts = [
      box(0.09, 2.1, 0.09, -0.3, 1.05, 0, color),
      box(0.09, 2.1, 0.09, 0.3, 1.05, 0, color),
    ];
    for (let i = 0; i < 4; i++) parts.push(box(0.62, 0.08, 0.08, 0, 0.35 + i * 0.45, 0, darken(color, 0.65)));
    return mergeParts(parts);
  }
  // ---- Added tiles ---------------------------------------------------------
  if (def.name === 'scrap_pile') {
    const hull = new THREE.SphereGeometry(0.56, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    hull.scale(1.15, 0.78, 0.95);
    hull.translate(-0.18, 0.2, 0.06);
    const gear = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 8);
    gear.rotateZ(Math.PI / 2);
    gear.translate(0.48, 0.56, -0.24);
    return mergeParts([
      box(1.24, 0.34, 1.02, -0.1, 0.17, 0.05, 0x7a4a2c),
      tinted(hull, 0x8a5130),
      box(0.52, 0.24, 0.36, 0.42, 0.12, 0.34, 0x5a3320),
      tinted(gear, 0x9aa0a6),
      angledBox(0.13, 0.95, 0.13, 0.44, 0.86, 0.26, 0x6b3a22, 0, -0.5),
      box(0.14, 0.14, 0.1, 0.06, 0.56, 0.55, 0xff6a4a),
    ]);
  }
  if (def.name === 'plasma_crystal') {
    const shard = (r: number, h: number, x: number, z: number, tiltZ: number, tiltX: number, partColor: number): THREE.BufferGeometry => {
      const geometry = new THREE.OctahedronGeometry(r, 0);
      geometry.scale(1, h / r, 1);
      geometry.rotateZ(tiltZ);
      geometry.rotateX(tiltX);
      geometry.translate(x, h * 0.72, z);
      return tinted(geometry, partColor);
    };
    return mergeParts([
      box(0.95, 0.16, 0.95, 0, 0.08, 0, 0x3a2a52),
      shard(0.3, 1.5, 0, 0, 0, 0, 0xb04dff),
      shard(0.2, 0.95, -0.36, 0.18, 0.32, 0.08, 0x7a2bd6),
      shard(0.18, 0.85, 0.34, -0.16, -0.36, -0.1, 0xd9a6ff),
      shard(0.14, 0.6, 0.12, 0.36, -0.2, 0.42, 0x9b3df0),
    ]);
  }
  if (def.name === 'bounty_board') {
    return mergeParts([
      box(0.16, 1.45, 0.16, -0.72, 0.72, 0, 0x6b4a2a),
      box(0.16, 1.45, 0.16, 0.72, 0.72, 0, 0x6b4a2a),
      box(1.86, 0.98, 0.14, 0, 1.38, 0, 0x8a6538),
      box(1.64, 0.76, 0.16, 0, 1.38, 0.02, 0xc9a46a),
      box(0.42, 0.46, 0.06, -0.46, 1.44, 0.1, 0xf2e6c4),
      box(0.42, 0.36, 0.06, 0.06, 1.4, 0.1, 0xffd9e2),
      box(0.34, 0.4, 0.06, 0.5, 1.42, 0.1, 0xdfe8ff),
      box(2.08, 0.12, 0.32, 0, 1.94, 0, 0x5c4024),
    ]);
  }
  if (def.name === 'wooden_gate') {
    // Walkable pasture gate: two posts with leaves swung open to the sides.
    return mergeParts([
      box(0.22, 1.25, 0.22, -0.84, 0.62, 0, 0x8a6a3f),
      box(0.22, 1.25, 0.22, 0.84, 0.62, 0, 0x8a6a3f),
      angledBox(0.1, 0.6, 0.95, -0.7, 0.62, 0.4, 0x9c7a4c, 0.95),
      angledBox(0.1, 0.6, 0.95, 0.7, 0.62, 0.4, 0x9c7a4c, -0.95),
      box(1.74, 0.1, 0.16, 0, 1.18, -0.02, 0x6b4f2c),
    ]);
  }
  if (def.name === 'guild_gate') {
    // Stone/iron frame; door leaves are a separate instanced batch.
    return mergeParts([
      box(0.3, 1.9, 0.34, -0.84, 0.95, 0, 0x6c7480),
      box(0.3, 1.9, 0.34, 0.84, 0.95, 0, 0x6c7480),
      box(2.08, 0.32, 0.4, 0, 2.02, 0, 0x59606b),
      box(1.4, 0.22, 0.3, 0, 2.3, 0, 0x7c8794),
      box(2.2, 0.08, 0.62, 0, 0.04, 0, 0x555b66),
    ]);
  }
  if (def.name === 'npc_slayer') {
    const parts = humanoidParts(0x8b2e2e, 0x3a2a22);
    parts.push(angledBox(0.09, 1.15, 0.07, -0.02, 1.15, -0.26, 0xd9dde2, 0, 0.5));
    parts.push(angledBox(0.28, 0.09, 0.1, -0.3, 1.7, -0.26, 0x3a2a22, 0, 0.5));
    parts.push(box(0.34, 0.14, 0.34, 0, 1.82, 0, 0x3a2a22));
    return mergeParts(parts);
  }
  if (def.name === 'npc_archivist') {
    const parts = humanoidParts(0x5b3fa0, 0xc9a44a);
    const hat = new THREE.ConeGeometry(0.36, 0.62, 6);
    hat.translate(0, 2.02, 0);
    parts.push(tinted(hat, 0x3f2c80));
    parts.push(box(0.42, 0.1, 0.32, 0, 1.12, 0.44, 0x7a2bd6));
    parts.push(box(0.34, 0.07, 0.26, 0, 1.18, 0.44, 0xf0e6c8));
    return mergeParts(parts);
  }
  if (def.name === 'npc_quest') {
    const parts = humanoidParts(0x2f6fb0, 0xe0b84c);
    parts.push(box(0.48, 0.16, 0.48, 0, 1.82, 0, 0xe0b84c));
    parts.push(box(0.12, 0.34, 0.12, 0.42, 0.95, 0.28, 0xf0e6c8));
    return mergeParts(parts);
  }
  if (def.name === 'trial_obelisk') {
    // Distinct carved obsidian-and-limestone Aether rune monolith
    // (footprint 1.3 x 1.3, total height 3.8, grounded at y = 0).
    const parts: THREE.BufferGeometry[] = [];
    const limestoneDark = 0x686257;
    const limestone = 0x938b7c;
    const obsidian = 0x1d1a2b;
    const obsidianMid = 0x2b2740;
    parts.push(box(1.3, 0.24, 1.3, 0, 0.12, 0, limestoneDark));
    parts.push(box(1.12, 0.2, 1.12, 0, 0.34, 0, limestone));
    const shaft = new THREE.CylinderGeometry(0.47, 0.62, 2.86, 4);
    shaft.rotateY(Math.PI / 4);
    shaft.translate(0, 1.87, 0);
    parts.push(tinted(shaft, obsidian));
    parts.push(box(1.0, 0.14, 1.0, 0, 3.34, 0, limestoneDark));
    const tip = new THREE.ConeGeometry(0.44, 0.46, 4);
    tip.rotateY(Math.PI / 4);
    tip.translate(0, 3.57, 0);
    parts.push(tinted(tip, obsidianMid));
    // Glowing violet-cyan Aether rune strips carved into all four faces.
    const runeColors = [0x67e8f9, 0xa99cff, 0x7df3ff, 0xc4b5fd, 0x67e8f9, 0xa99cff];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const y = 1.02 + i * 0.48;
        parts.push(box(0.11, 0.32, 0.05, 0, y, side * 0.53, runeColors[i % runeColors.length]));
        parts.push(box(0.05, 0.32, 0.11, side * 0.53, y, 0, runeColors[(i + 2) % runeColors.length]));
      }
      const eye = new THREE.OctahedronGeometry(0.15, 0);
      eye.scale(1, 1.25, 0.28);
      eye.translate(0, 2.86, side * 0.5);
      parts.push(tinted(eye, 0xd9fbff));
      parts.push(box(0.12, 0.12, 0.06, 0, 3.58, side * 0.16, 0x7df3ff));
    }
    return mergeParts(parts);
  }
  // ---- Final traversal & dungeon tiles -------------------------------------
  if (def.name === 'ladder_up') {
    const parts = [
      box(0.09, 2.3, 0.09, -0.3, 1.15, -0.48, color),
      box(0.09, 2.3, 0.09, 0.3, 1.15, -0.48, color),
      box(1.15, 0.12, 0.6, 0, 2.26, -0.32, 0x8b8b86),
    ];
    for (let i = 0; i < 5; i++) parts.push(box(0.62, 0.08, 0.08, 0, 0.32 + i * 0.44, -0.48, 0x6b4f2c));
    return mergeParts(parts);
  }
  if (def.name === 'ladder_down') {
    const parts = [
      box(1.36, 0.14, 1.36, 0, 0.07, 0, 0x6b6558),
      box(0.96, 0.15, 0.96, 0, 0.08, 0, 0x14110f),
      box(0.08, 0.62, 0.08, -0.2, 0.36, 0.24, 0xc49a5e),
      box(0.08, 0.62, 0.08, 0.2, 0.36, 0.24, 0xc49a5e),
    ];
    for (let i = 0; i < 3; i++) parts.push(box(0.42, 0.07, 0.07, 0, 0.24 + i * 0.18, 0.24, 0x8a6a3f));
    return mergeParts(parts);
  }
  if (def.name === 'stairs_up') {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      parts.push(box(1.8, 0.22, 0.5, 0, 0.11 + i * 0.22, 0.75 - i * 0.5, i % 2 ? darken(color, 0.88) : color));
    }
    parts.push(box(0.16, 0.9, 2.0, -0.94, 0.45, 0, darken(color, 0.7)));
    parts.push(box(0.16, 0.9, 2.0, 0.94, 0.45, 0, darken(color, 0.7)));
    return mergeParts(parts);
  }
  if (def.name === 'stairs_down') {
    return mergeParts([
      box(1.8, 0.2, 0.5, 0, 0.7, -0.75, color),
      box(1.8, 0.2, 0.5, 0, 0.52, -0.25, darken(color, 0.9)),
      box(1.8, 0.2, 0.5, 0, 0.34, 0.25, color),
      box(1.8, 0.2, 0.5, 0, 0.16, 0.75, darken(color, 0.9)),
      box(0.14, 0.84, 1.8, -0.93, 0.4, 0, darken(color, 0.68)),
      box(0.14, 0.84, 1.8, 0.93, 0.4, 0, darken(color, 0.68)),
    ]);
  }
  if (def.name === 'portal_pad') {
    const base = new THREE.CylinderGeometry(0.88, 0.98, 0.14, 16);
    base.translate(0, 0.07, 0);
    const ring = new THREE.TorusGeometry(0.62, 0.07, 8, 22);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, 0.2, 0);
    const disc = new THREE.CircleGeometry(0.54, 18);
    disc.rotateX(-Math.PI / 2);
    disc.translate(0, 0.155, 0);
    const core = new THREE.OctahedronGeometry(0.2, 0);
    core.translate(0, 0.48, 0);
    return mergeParts([tinted(base, 0x3a3552), tinted(ring, 0x7df3ff), tinted(disc, 0x5b2bd6), tinted(core, 0xd8b3ff)]);
  }
  if (def.name === 'wilderness_ditch') {
    const parts = [
      box(2.0, 0.1, 0.72, 0, 0.05, 0, 0x1c1516),
      box(2.0, 0.14, 0.2, 0, 0.07, -0.46, 0x4a3d33),
      box(2.0, 0.14, 0.2, 0, 0.07, 0.46, 0x4a3d33),
    ];
    for (const side of [-1, 1]) {
      parts.push(box(0.13, 0.78, 0.13, side * 0.66, 0.39, -0.72, 0x5a4a3c));
      parts.push(box(0.42, 0.08, 0.2, side * 0.66, 0.14, -0.72, 0xb83a3a));
      const skull = new THREE.SphereGeometry(0.19, 8, 6);
      skull.translate(side * 0.66, 0.92, -0.72);
      parts.push(tinted(skull, 0xe6dcc6));
      parts.push(box(0.08, 0.06, 0.06, side * 0.66 - 0.07, 0.95, -0.56, 0x1a1414));
      parts.push(box(0.08, 0.06, 0.06, side * 0.66 + 0.07, 0.95, -0.56, 0x1a1414));
    }
    return mergeParts(parts);
  }
  if (def.name === 'chest_loot') {
    return mergeParts([
      box(1.0, 0.5, 0.62, 0, 0.27, 0, 0x7a4a24),
      box(1.06, 0.22, 0.66, 0, 0.63, 0, 0x8f5c2c),
      box(0.12, 0.76, 0.68, -0.3, 0.4, 0, 0x4a4f57),
      box(0.12, 0.76, 0.68, 0.3, 0.4, 0, 0x4a4f57),
      box(0.22, 0.24, 0.08, 0, 0.52, 0.35, 0xe6c04a),
    ]);
  }
  if (def.name === 'boss_spawn') {
    const disc = new THREE.CircleGeometry(0.9, 20);
    disc.rotateX(-Math.PI / 2);
    disc.translate(0, 0.035, 0);
    const ring = new THREE.TorusGeometry(0.66, 0.06, 8, 22);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, 0.09, 0);
    const skull = new THREE.SphereGeometry(0.26, 8, 6);
    skull.translate(0, 1.28, 0);
    return mergeParts([
      tinted(disc, 0x2a1418),
      tinted(ring, 0xc23a3a),
      box(0.16, 1.1, 0.16, 0, 0.55, 0, 0x3a2626),
      tinted(skull, 0xe6dcc6),
      angledBox(0.14, 0.42, 0.14, -0.3, 1.5, 0, 0xb83a3a, 0, 0.55),
      angledBox(0.14, 0.42, 0.14, 0.3, 1.5, 0, 0xb83a3a, 0, -0.55),
      box(0.1, 0.08, 0.08, -0.1, 1.31, 0.22, 0x1a1414),
      box(0.1, 0.08, 0.08, 0.1, 1.31, 0.22, 0x1a1414),
    ]);
  }
  // ---- Final spawn, campfire & vendor tiles --------------------------------
  if (def.name === 'player_spawn') return playerSpawnGeometry();
  if (def.name === 'campfire_cook') return null;
  const enemyInfo = ENEMY_SPAWN_TILES[def.name];
  if (enemyInfo) return enemySpawnTileGeometry(enemyInfo);
  const bossInfo = BOSS_SPAWN_TILES[def.name];
  if (bossInfo) return bossSpawnTileGeometry(bossInfo);
  const vendorInfo = VENDOR_TILES[def.name];
  if (vendorInfo) return vendorTileGeometry(vendorInfo);
  // ---- Robot World GLB tiles (fallback marker only when the GLB is missing) --
  const robotActor = ROBOT_TILE_ACTORS[def.name];
  if (robotActor) {
    if (hasGltf(robotActor.key)) return null;
    if (def.name === 'spawn_cyber_hound') return cyberHoundFallbackGeometry();
    if (def.name === 'spawn_shield_bot') return shieldBotFallbackGeometry();
    return arcWardenFallbackGeometry();
  }
  return null;
}

function tileMaterial(def: TileDef): THREE.Material {
  // Plasma crystals and portal pads glow: unlit vertex colours keep them bright in any light.
  if (def.name === 'plasma_crystal' || def.name === 'portal_pad') {
    return new THREE.MeshBasicMaterial({ vertexColors: true });
  }
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}

interface EditBucket {
  def: TileDef;
  matrices: THREE.Matrix4[];
  smoothKind: SmoothKind | null;
  mask: number;
  tints: number[];
}

function addTileColliders(def: TileDef, cx: number, cz: number, world: World): number {
  let pushed = 0;
  if (def.layer === 'water' && def.name === 'river_water') {
    world.colliders.push({ x: cx, z: cz, radius: 0.98, tag: 'tiled-water' });
    pushed += 1;
  } else if (def.name === 'guild_gate') {
    // Unlockable gate: colliders start closed and follow World.setTiledGatesOpen.
    const a: CircleCollider = { x: cx, z: cz - 0.45, radius: 0.9, tag: 'tiled-guild-gate', disabled: tiledGuildGateOpen };
    const b: CircleCollider = { x: cx, z: cz + 0.45, radius: 0.9, tag: 'tiled-guild-gate', disabled: tiledGuildGateOpen };
    world.colliders.push(a, b);
    tiledGuildGateColliders.push(a, b);
    pushed += 2;
  } else if (def.name === 'campfire_cook') {
    world.colliders.push({ x: cx, z: cz, radius: 0.72, tag: 'tiled-campfire' });
    pushed += 1;
  } else if (VENDOR_TILES[def.name]) {
    world.colliders.push({ x: cx, z: cz, radius: 0.55, tag: 'tiled-vendor' });
    pushed += 1;
  } else if (def.layer === 'structures' && def.solid) {
    world.colliders.push({ x: cx, z: cz - 0.45, radius: 0.9, tag: 'tiled-structure' });
    world.colliders.push({ x: cx, z: cz + 0.45, radius: 0.9, tag: 'tiled-structure' });
    pushed += 2;
  }
  return pushed;
}

/**
 * Applies painted spawn / boss / player-spawn tiles to the live config arrays
 * BEFORE the World spawns enemies, bosses and the player:
 * - a painted `player_spawn` tile becomes the starter and respawn point
 *   (SPAWN_POINTS[0]);
 * - painted enemy spawn tiles replace ENEMY_SPAWNS with one spawn per tile
 *   (zones derived from the nearest region, drone/mech stay markers only);
 * - painted boss tiles move the matching BOSS_DEFS entry to the tile centre.
 * Baseline maps hold none of these tiles, so the default layout is unchanged.
 */
export function applyTiledSpawnOverrides(): void {
  const map = getOverworldMap();
  if (!map) return;
  const baseline = getOverworldBaseline();
  let playerSpawn: { x: number; z: number } | null = null;
  const enemyCells: Array<{ info: EnemySpawnTileInfo; x: number; z: number }> = [];
  const bossCells: Array<{ info: BossSpawnTileInfo; x: number; z: number }> = [];
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const name = tileNameAt(map, 'structures', tx, ty);
      if (!name || !SPAWN_OVERRIDE_NAMES.has(name)) continue;
      if (name === (baseline.layers.structures[ty]?.[tx] ?? null)) continue;
      const { x, z } = tileCenter(map, tx, ty);
      if (name === 'player_spawn') {
        if (!playerSpawn) playerSpawn = { x, z };
      } else if (ENEMY_SPAWN_TILES[name]) {
        enemyCells.push({ info: ENEMY_SPAWN_TILES[name], x, z });
      } else if (BOSS_SPAWN_TILES[name]) {
        bossCells.push({ info: BOSS_SPAWN_TILES[name], x, z });
      }
    }
  }
  if (playerSpawn) {
    SPAWN_POINTS[0].x = playerSpawn.x;
    SPAWN_POINTS[0].z = playerSpawn.z;
  }
  if (enemyCells.length > 0) {
    const defs: EnemySpawnDef[] = [];
    for (const cell of enemyCells) {
      if (!cell.info.model) continue;
      let bestZone: ZoneId = ZONES[0].id;
      let best = Infinity;
      for (const zone of ZONES) {
        const gap = Math.hypot(cell.x - zone.x, cell.z - zone.z) - zone.radius;
        if (gap < best) {
          best = gap;
          bestZone = zone.id;
        }
      }
      defs.push({
        type: cell.info.model,
        home: { x: cell.x, z: cell.z },
        patrol: [
          { x: cell.x - 1.4, z: cell.z - 1.4 },
          { x: cell.x + 1.4, z: cell.z - 1.4 },
          { x: cell.x + 1.4, z: cell.z + 1.4 },
          { x: cell.x - 1.4, z: cell.z + 1.4 },
        ],
        zone: bestZone,
        leash: 10,
      });
    }
    if (defs.length > 0) ENEMY_SPAWNS.splice(0, ENEMY_SPAWNS.length, ...defs);
  }
  const seenBosses = new Set<BossId>();
  for (const cell of bossCells) {
    if (!cell.info.id || seenBosses.has(cell.info.id)) continue;
    seenBosses.add(cell.info.id);
    const def = BOSS_DEFS.find((entry) => entry.id === cell.info.id);
    if (def) {
      def.x = cell.x;
      def.z = cell.z;
    }
  }
}

/**
 * Applies Tiled map edits to a freshly built World:
 * - edited cells -> instanced 3D pieces + colliders (baseline cells: nothing)
 * - optional hero_props.glb overlay (visual only, no colliders)
 */
export function attachTiledWorld(world: World): TiledWorldStats | null {
  const map = getOverworldMap();
  if (!map) {
    worldStats = null;
    return null;
  }
  const baseline = getOverworldBaseline();
  tiledGuildGateColliders.length = 0;
  tiledGuildGateMeshes.length = 0;
  tiledGuildGateOpen = false;
  const stats: TiledWorldStats = {
    added: 0,
    removed: 0,
    colliders: 0,
    batches: 0,
    robotActors: 0,
    heroProps: heroPropsLoaded,
    resourceTrees: world.trees.length,
    resourceRocks: world.rocks.length,
    extraFishSpots: 0,
  };
  worldStats = stats;

  const buckets = new Map<string, EditBucket>();
  const guildGateDoors: THREE.Matrix4[] = [];
  const chestCells: Array<{ id: string; x: number; z: number }> = [];
  const robotCells: Array<{ name: string; x: number; z: number }> = [];
  const geometryByName = new Map<string, THREE.BufferGeometry | null>();
  const geometryFor = (def: TileDef): THREE.BufferGeometry | null => {
    if (!geometryByName.has(def.name)) geometryByName.set(def.name, tileGeometry(def));
    return geometryByName.get(def.name) ?? null;
  };
  const geometryForBucket = (bucket: EditBucket): THREE.BufferGeometry | null =>
    bucket.smoothKind ? smoothTileGeometry(bucket.def, bucket.smoothKind, bucket.mask) : geometryFor(bucket.def);
  const matrix = new THREE.Matrix4();
  const placeAt = (
    def: TileDef,
    cx: number,
    cz: number,
    bucketKey: string,
    smoothKind: SmoothKind | null,
    mask: number,
    tint: number,
  ): void => {
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = { def, matrices: [], smoothKind, mask, tints: [] };
      buckets.set(bucketKey, bucket);
    }
    bucket.matrices.push(matrix.clone().makeTranslation(cx, 0, cz));
    bucket.tints.push(tint);
  };

  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      for (const layer of TILED_TILE_LAYERS) {
        const name = tileNameAt(map, layer, tx, ty);
        const baseName = baseline.layers[layer][ty]?.[tx] ?? null;
        if (name === baseName) continue;
        const def = name ? TILE_BY_NAME.get(name) : undefined;
        // Harvestable resources (trees, ores, fishing spots) are authoritative
        // and become real nodes; prop tiles painted on the resources layer
        // (scrap_pile, plasma_crystal) still get instanced 3D visuals below.
        if (layer === 'resources' && !def?.propKind) continue;
        if (!def || def.layer !== layer) {
          if (!name && layer !== 'resources') stats.removed += 1;
          continue;
        }
        const { x: cx, z: cz } = tileCenter(map, tx, ty);
        // Giant grey Tiled cliff boxes are retired: natural coastal/mountain borders only.
        if (def.name === 'cliff_wall') continue;
        // Legacy square river_water segments are completely retired: the smooth
        // curved spline ribbon is the only river surface and is fully opaque.
        if (def.name === 'river_water') continue;
        // Sunvale's West Pasture gate path is one clean 3.2-wide road ribbon;
        // old square Tiled dirt_road edits around the gate are retired.
        if (def.name === 'dirt_road' && cx >= 24 && cx <= 50 && cz >= 109 && cz <= 146) continue;
        // The old Prayer-Altar Trial Obelisk cell is retired; the moved obelisk is built at its station.
        if (def.name === 'trial_obelisk' && Math.hypot(cx - 1, cz + 49) < 2.5) continue;
        // Station campfires already build the shared prefab at the station position; avoid a duplicate.
        if (
          def.name === 'campfire_cook' &&
          STATIONS.some((station) => station.tab === 'campfire' && Math.hypot(cx - station.x, cz - station.z) < 2.5)
        ) {
          continue;
        }
        // River Island pasture gate opening stays completely clear of fence collisions.
        if (
          (def.name === 'fence' || def.name === 'wooden_gate') &&
          Math.abs(cx - PASTURE.x) <= 2.6 &&
          Math.abs(cz - (PASTURE.z + PASTURE.halfD)) <= 2.5
        ) {
          continue;
        }
        // Emberwood Village's circular plaza is generated as one runtime mesh
        // (radius 13.5, y 0.06) with roads tucked underneath. Old Tiled road /
        // cobble edits around this disc would stack flat duplicate tiles above
        // it, so skip them and keep a single clean stone circle.
        if (
          def.layer === 'roads' &&
          (def.name === 'cobble_plaza' || def.name === 'dirt_road') &&
          Math.hypot(cx - VILLAGE_CENTER.x, cz - VILLAGE_CENTER.z) <= PLAZA_RADIUS + map.unitsPerTile
        ) {
          continue;
        }
        stats.added += 1;
        if (layer === 'water' || layer === 'structures') {
          let onDeck = false;
          if (layer === 'water') {
            const road = tileNameAt(map, 'roads', tx, ty);
            onDeck = road === 'bridge' || road === 'dock';
          }
          if (!onDeck) stats.colliders += addTileColliders(def, cx, cz, world);
        }
        if (def.name === 'campfire_cook') {
          // Every Tiled campfire uses the shared lit animated Campfire Prefab.
          buildCampfirePrefab(world as unknown as Parameters<typeof buildCampfirePrefab>[0], cx, cz, {
            name: `TiledCampfire-${tx}-${ty}`,
            seed: 0.4 + tx * 0.37 + ty * 0.23,
          });
          world.tiledInteractables.push({ id: `tiled-campfire-${tx}-${ty}`, x: cx, z: cz, station: 'campfire', verb: 'Cook' });
        }
        const robotActor = ROBOT_TILE_ACTORS[def.name];
        if (robotActor && hasGltf(robotActor.key)) {
          robotCells.push({ name: def.name, x: cx, z: cz });
        } else {
          const smoothKind = smoothKindFor(def.name);
          if (smoothKind || geometryFor(def)) {
            const mask = smoothKind ? smoothNeighborMaskAt(map, smoothKind, tx, ty) : 0;
            const bucketKey = smoothKind ? `${def.name}:${mask}` : def.name;
            placeAt(def, cx, cz, bucketKey, smoothKind, mask, organicTint(tx, ty));
            if (def.name === 'guild_gate') guildGateDoors.push(matrix.clone().makeTranslation(cx, 0, cz));
          if (def.name === 'chest_loot') chestCells.push({ id: `chest-${tx}-${ty}`, x: cx, z: cz });
          if (def.name === 'campfire_cook') {
            world.tiledInteractables.push({ id: `tiled-campfire-${tx}-${ty}`, x: cx, z: cz, station: 'campfire', verb: 'Cook' });
          } else if (VENDOR_TILES[def.name]) {
            world.tiledInteractables.push({
              id: `tiled-vendor-${tx}-${ty}`,
              x: cx,
              z: cz,
              station: VENDOR_TILES[def.name].station,
              verb: 'Trade',
            });
          }
          }
        }
      }
    }
  }

  if (buckets.size > 0) {
    const editGroup = new THREE.Group();
    editGroup.name = 'TiledEdits';
    editGroup.matrixAutoUpdate = false;
    for (const bucket of buckets.values()) {
      const geometry = geometryForBucket(bucket);
      if (!geometry) continue;
      const material = tileMaterial(bucket.def);
      const mesh = new THREE.InstancedMesh(geometry, material, bucket.matrices.length);
      mesh.name = bucket.smoothKind ? `TiledEdit-${bucket.def.name}-m${bucket.mask}` : `TiledEdit-${bucket.def.name}`;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      const color = new THREE.Color();
      for (let i = 0; i < bucket.matrices.length; i++) {
        mesh.setMatrixAt(i, bucket.matrices[i]);
        if (bucket.smoothKind) {
          color.setRGB(bucket.tints[i], bucket.tints[i], bucket.tints[i]);
          mesh.setColorAt(i, color);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      editGroup.add(mesh);
      stats.batches += 1;
    }
    if (guildGateDoors.length > 0) {
      const doorGeometry = guildGateDoorGeometry();
      if (doorGeometry) {
        const doors = new THREE.InstancedMesh(
          doorGeometry,
          new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
          guildGateDoors.length,
        );
        doors.name = 'TiledEdit-guild_gate_doors';
        doors.frustumCulled = false;
        doors.castShadow = false;
        doors.receiveShadow = true;
        doors.matrixAutoUpdate = false;
        for (let i = 0; i < guildGateDoors.length; i++) doors.setMatrixAt(i, guildGateDoors[i]);
        doors.instanceMatrix.needsUpdate = true;
        doors.visible = !tiledGuildGateOpen;
        editGroup.add(doors);
        tiledGuildGateMeshes.push(doors);
        stats.batches += 1;
      }
    }
    if (editGroup.children.length > 0) {
      const globalProps = world.sceneRoot.getObjectByName('GlobalProps') ?? world.sceneRoot;
      globalProps.add(editGroup);
    }
    const chestMesh = editGroup.getObjectByName('TiledEdit-chest_loot');
    if (chestMesh instanceof THREE.InstancedMesh) {
      const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
      chestCells.forEach((cell, index) => {
        world.tiledChests.push({
          id: cell.id,
          x: cell.x,
          z: cell.z,
          opened: false,
          hide: () => {
            chestMesh.setMatrixAt(index, hidden);
            chestMesh.instanceMatrix.needsUpdate = true;
          },
        });
      });
    }
  }

  if (robotCells.length > 0) {
    const modelGroup = new THREE.Group();
    modelGroup.name = 'TiledRobotModels';
    modelGroup.matrixAutoUpdate = false;
    for (const cell of robotCells) {
      const spec = ROBOT_TILE_ACTORS[cell.name];
      try {
        const actor = new GltfActor(spec.key, {
          height: spec.height,
          clips: spec.clips,
          name: `TiledRobot-${cell.name}-${stats.robotActors + 1}`,
        });
        actor.group.position.set(cell.x, 0, cell.z);
        actor.play('idle', { fade: 0, restart: true });
        modelGroup.add(actor.group);
        stats.robotActors += 1;
      } catch (error) {
        console.warn(`[tiled] robot model ${spec.key} failed for ${cell.name}.`, error);
      }
    }
    if (modelGroup.children.length > 0) {
      const globalProps = world.sceneRoot.getObjectByName('GlobalProps') ?? world.sceneRoot;
      globalProps.add(modelGroup);
    }
  }

  attachHeroPropsOverlay(world);
  return stats;
}

/**
 * Loads the optional custom landmarks overlay (`/models/hero_props.glb`, e.g.
 * authored in the three.js editor). Visual only: no colliders, no gameplay.
 */
export function attachHeroPropsOverlay(world: World): void {
  if (heroPropsRequested) return;
  heroPropsRequested = true;
  void import('three/examples/jsm/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) => {
      const loader = new GLTFLoader();
      loader.load(
        '/models/hero_props.glb',
        (gltf) => {
          const group = new THREE.Group();
          group.name = 'HeroPropsOverlay';
          group.add(gltf.scene);
          group.matrixAutoUpdate = false;
          world.sceneRoot.add(group);
          heroPropsLoaded = true;
          if (worldStats) worldStats.heroProps = true;
        },
        undefined,
        (error) => {
          console.warn('[tiled] hero_props.glb overlay was not loaded (visual overlay skipped).', error);
        },
      );
    })
    .catch((error: unknown) => {
      console.warn('[tiled] GLTFLoader unavailable for the hero_props.glb overlay.', error);
    });
}
