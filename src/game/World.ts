import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ARCHWAYS,
  BOSS_DEFS,
  CALDERA_CLEARING,
  CAMPFIRE,
  COBBLE_SPOKES,
  DWARF_CAMPFIRE_POS,
  DWARF_COURTYARD,
  DUNGEON_STATION_IDS,
  ENEMY_SPAWNS,
  FACTION_BUILDINGS,
  FISHING_SPOTS,
  GATE_STATION_IDS,
  GUILD_RESOURCES,
  GUILD_YARD,
  MAP_HALF,
  MAP_SEED,
  NAMED_NPCS,
  NAMED_NPC_BY_STATION,
  PASTURE,
  PASTURE_SOUTH_Z,
  PASTURE_BALE_RADIUS,
  PASTURE_BALES_NORTH,
  PASTURE_MEADOW_TROUGH,
  PASTURE_SHELTER,
  PLAZA_RADIUS,
  RESOURCE_RESPAWN_MS,
  ROADS,
  SPAWN_POINTS,
  SHORTCUT_GATE,
  SUNVALE,
  STATIONS,
  villageStreetLampSpots,
  STATION_BY_ID,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  VILLAGE_STATION_IDS,
  WAYSTATION_HITCH_POS,
  WAYSTATION_PULLOFF_POS,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  ZONES,
  insideBuildingBounds,
  isInsideEnterableBuilding,
  type BuildingDef,
  type CircleCollider,
  type FishingSpotDef,
  type GatherableLayout,
  type RoadDef,
  type RoadKind,
  type StationKind,
  type ZoneDef,
  type ZoneId,
} from './config';
import {
  BOSS_IDS,
  FISH_INFO,
  ORE_INFO,
  TREE_INFO,
  harvestCheck,
  itemDef,
  type BossHitEvent,
  type BossId,
  type BossNetState,
  type FishKind,
  type InventoryKey,
  type OreKind,
  type ResourceSyncState,
  type SkillsState,
  type TreeKind,
  type Upgrades,
} from './progression';
import { DUNGEON_BY_ID, dungeonWalkable, type DungeonId, type DungeonRunMode } from './dungeons';
import { ROBOT_BOUNDS } from './robotLayout';
import { createRobotWorldScene, type RobotScene } from './robotWorld';
import { gameMaterial, shadowMesh } from './Character';
import { Enemy } from './Enemy';
import { Boss } from './Boss';
import { clamp, smoothstep, TAU } from './math';
import {
  CHUNK_COUNT,
  chunkIndexAt as chunkIndexAtCoord,
  type WorldChunk,
} from '../world/chunks/chunkGrid';
import { ChunkStreamer } from '../world/chunks/chunkStreamer';
import {
  generateResourceLayout,
  type ResourceKind,
  type WorldLayout,
} from '../world/chunks/resourceLayout';
import {
  buildMapSquareDefinitions,
  ZONE_MAP_COLORS,
  type MapSquareDefinition,
} from '../world/chunks/mapSquareData';
import { StaticGeometryBuilder, staticWindUniform } from '../engine/StaticGeometryBuilder';
import { InstancedBatchManager } from '../engine/InstancedBatchManager';
import { GLTF_URLS, bakedPropGeometry, bakedTreeParts, type GltfKey } from '../engine/GltfLibrary';
import {
  TREE_PROP_HEIGHT_RANGE,
  fitPropScale,
  propGeometryHeight,
} from '../engine/propGeometry';
import { LivestockHerd, type LivestockAnimal } from './Livestock';
import { WildlifeHerd } from './Wildlife';

import { createWorldMaterials, type WorldSharedMaterials } from '../world/materials';
import type { WorldBuilderThis } from '../world/builders/context';
import { distanceToWater, dockPlacement, getTerrainHeight, inWaterAt, isOnBridge, isOnDock, RIVER_SAMPLES, terrainSurfaceY, WATER_BODIES } from '../world/terrain';
import { getQuarrySlateBumpTexture, getQuarrySlateTexture, getBarkTexture, getLeafTexture, getBarkBumpTexture, getLeafBumpTexture } from '../world/surfaceTextures';
import { composePaintedGeometry, paintedPropMaterial } from '../world/propKit';
import { APRON_Y, CONTACT_SHADOW_Y, DOCK_Y, FLOOR_Y, GROUND_OVERLAY_OFFSET, LAKE_WATER_Y, ROAD_Y, WATER_Y } from '../world/groundLayers';
import {
  getGrassTexture,
  getRoadTexture,
} from '../world/textures';
import { loadGraphicsQuality, type GraphicsQuality } from './graphicsQuality';
import { getBlobShadowGeometry, getBlobShadowMaterial } from '../engine/ContactShadow';
import { applyGroundMacroVariation, applyRoadEdgeFeather, applyRockRoadEdgeFeather } from '../engine/materialNoise';
import { auditNaturalMaterials } from '../engine/materialAudit';
import { applyPbrToMaterial, getPbrTexture } from '../world/pbrTextures';
import { buildBorderDressing } from '../world/builders/groundDressing';
import { ensureRockBoxUV } from '../world/builders/util';
import {
  roadControlLength,
  buildLandmass,
  buildWater,
  buildBridges,
  zoneExitAngles,
  buildCliffs,
  buildStrip,
  buildRoads,
  buildCobblePlaza,
  createPlazaCobbleMaterial,
  PLAZA_COBBLE_COLORS,
  PLAZA_COBBLE_UV_DIV,
  clusterCenter,
  distanceToAnyRoad,
  buildGrassAndFlowers,
} from '../world/builders/environment';
import {
  buildCampfire,
  buildHouse,
  buildFurnaceProp,
  buildAnvilProp,
  buildHearthProp,
  buildAlchemyProp,
  buildQuestGiverProp,
  buildStoreProp,
  buildBountyBoardProp,
  buildMasteryStallProp,
  buildNamedNpcProp,
  attachNamedNpcGltf,
  addNamedNpcFallbackFigure,
  attachUnitK9Gltf,
  buildVillageLamps,
  buildVillageWell,
  buildRangerBankBooth,
  addSparkSource,
  buildTreehouse,
} from '../world/builders/structures';
import { addHearthFire, buildCampfirePrefab } from '../world/builders/campfirePrefab';
import { addAssetPropMesh, addKaykitModelMesh } from '../world/builders/assetPropKit';
import { buildEnterableBuilding, updateEnterableRoofs, type EnterableRoofEntry, type EnterableKind } from '../world/builders/enterable';
import { buildBiomeFoliage, updateBiomeFoliageWind } from '../world/builders/biomeFoliage';
import { buildDungeons, buildDungeonEntrances, updateDungeonTorches } from '../world/builders/dungeons';
import { buildAtlasLandmarks } from '../world/builders/landmarks';
import { buildSunvaleFarmWorld, sunvaleSheepList, sunvaleSpinningWheelRotor, updateSunvaleBarnRoof, type SunvaleSheep } from '../world/builders/sunvaleFarm';
import { buildFrontierRegions, updateFrontierLivestock } from '../world/builders/frontierRegions';
import { StoryPropSystem, buildStoryProps } from '../world/builders/storyProps';
import { buildRoadsideShacks, insideRoadsideShackFootprint } from '../world/builders/roadsideShacks';
import { buildFinalStoryProps, updateFinalStoryMotion } from '../world/builders/finalStory';
import {
  makeWildernessBannerTexture,
  buildWildernessBorder,
  buildArchways,
  buildFireflies,
  updateAmbientParticles,
} from '../world/builders/features';

const ROBOT_ENEMY_KINDS = new Set(['scoutDrone', 'dormantMech', 'cyberHound', 'shieldBot', 'assaultMech', 'eliteAssaultMech', 'laserDrone', 'defenseTurret']);

export type { WorldChunk } from '../world/chunks/chunkGrid';
export type { ResourceKind, WorldLayout } from '../world/chunks/resourceLayout';
export { generateResourceLayout } from '../world/chunks/resourceLayout';
export { ZONE_MAP_COLORS } from '../world/chunks/mapSquareData';
export type { MapSquareDefinition } from '../world/chunks/mapSquareData';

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

function sampleCurve(points: Array<[number, number]>, divisions: number): Array<{ x: number; z: number }> {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5,
  );
  return curve.getSpacedPoints(divisions).map((p) => ({ x: p.x, z: p.z }));
}

const ENTITY_SLEEP_DISTANCE = 40;
const ENTITY_SLEEP_SQ = ENTITY_SLEEP_DISTANCE * ENTITY_SLEEP_DISTANCE;
const INSTANCE_CULL_RADIUS = 40;
const INSTANCE_CULL_SQ = INSTANCE_CULL_RADIUS * INSTANCE_CULL_RADIUS;
const SIM_INTERVAL_MS = 150;
const SIM_STEP = SIM_INTERVAL_MS / 1000;
const CONTACT_SHADOW_CAPACITY = 640;
const CONTACT_SHADOW_RANGE_SQ = 70 * 70;
const COLLIDER_CELL = 10;
const COLLIDER_REACH = 8;
const NODE_CELL = 10;
const NODE_QUERY_PAD = 4;

interface InstanceEntry {
  mesh: THREE.InstancedMesh;
  index: number;
}

interface ResourceSlot {
  mesh: THREE.Mesh;
  start: number;
  count: number;
  mainPos: Float32Array;
  depletedMesh: THREE.Mesh | null;
}

export interface ResourceNode {
  id: string;
  kind: ResourceKind;
  oreTier: OreKind | 'none';
  treeKind: TreeKind | 'none';
  fishKind: FishKind | 'none';
  name: string;
  x: number;
  z: number;
  radius: number;
  anchorY: number;
  hitsLeft: number;
  maxHits: number;
  depleted: boolean;
  respawnAt: number;
  shake: number;
  scale: number;
  chunkIndex: number;
  root: THREE.Group;
  visual: THREE.Group;
  depletedVisual: THREE.Group;
  extraTop: THREE.Object3D | null;
  /** Runtime node placed by the F2 world editor (standalone group, not merged). */
  editorAdded?: boolean;
}

export interface GatherResult {
  resource: 'wood' | 'ore' | 'fish';
  tier: TreeKind | OreKind | FishKind;
  key: InventoryKey;
  amount: number;
  xp: number;
  depleted: boolean;
  name: string;
  nodeId: string;
  anchor: THREE.Vector3;
}

/** Painted campfire or vendor marker that opens an existing station UI. */
export interface TiledInteractable {
  id: string;
  x: number;
  z: number;
  station: StationKind;
  verb: string;
}

/** Interactive reward chest placed by the Tiled `chest_loot` tile. */
export interface TiledLootChest {
  id: string;
  x: number;
  z: number;
  opened: boolean;
  /** Hides the chest instance after it is opened. */
  hide: () => void;
}

export type InteractionTarget =
  | {
      kind: 'tree' | 'rock' | 'fish';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: ResourceNode;
      blocked: string | null;
      station: null;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
    }
  | {
      kind: 'enemy';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: Enemy | null;
      boss: Boss | null;
      livestock?: LivestockAnimal | null;
    }
  | {
      kind: 'station';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: StationKind;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
    }
  | {
      kind: 'livestock';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: null;
      boss: null;
      livestock: LivestockAnimal;
    }
  | {
      kind: 'drop';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
      dropId: string;
    }
  | {
      kind: 'chest';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
      chest: TiledLootChest;
    }
  | {
      kind: 'water';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
      waterX: number;
      waterZ: number;
      waterKind: FishingWaterKind;
    }
  | {
      kind: 'sheep';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
      sheep: SunvaleSheep;
      /** True when holding Shears: Interact shears instead of attacking. */
      shear?: boolean;
    }
  | {
      kind: 'forage';
      verb: string;
      anchor: THREE.Vector3;
      distance: number;
      node: null;
      blocked: null;
      station: null;
      enemy: null;
      boss: null;
      livestock?: LivestockAnimal | null;
      forage: ForageNode;
    };

export interface WorldUpdateOptions {
  playerPos: THREE.Vector3;
  playerAlive: boolean;
  onEnemyStrike: (enemy: Enemy) => void;
  onBossImpact?: (bossId: BossId, event: BossHitEvent) => void;
  bossTargets?: Array<{ x: number; z: number }>;
  hostBoss?: boolean;
  playerCombatLevel?: number;
  lockedEnemy?: Enemy | null;
  /** Camera position for the localized swaying-grass ring (defaults to playerPos). */
  cameraPos?: THREE.Vector3;
  /** Extra pooled contact-shadow emitters (e.g. remote players). */
  contactEmitters?: Array<{ x: number; z: number; diameter: number }>;
}

/**
 * Paints the Ranger Teepee cone texture: hide panels, stitched leather seams,
 * leather patches and the warm ember-lit triangular entrance opening.
 * Canvas top is the cone apex, bottom is the base; front (+Z) face spans u 0..1/6.
 */
let cachedTeepeeConeTexture: THREE.CanvasTexture | null = null;
const loggedTreeGlbKeys = new Set<string>();
function makeTeepeeConeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedTeepeeConeTexture) return cachedTeepeeConeTexture;
  const W = 1024;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const face = W / 6;

  // Six slightly varied sewn warm buckskin-tan hide panels (#a4784e family).
  ctx.fillStyle = '#a4784e';
  ctx.fillRect(0, 0, W, H);
  const panels = ['#ab7f55', '#9e734a', '#a97d52', '#9c7048', '#b0855a', '#a2764c'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = panels[i];
    ctx.fillRect(i * face, 0, face + 1, H);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(255,225,190,0.12)');
  shade.addColorStop(0.55, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Deterministic hide mottling.
  let seed = 0x51f15e;
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 170; i++) {
    const mx = rand() * W;
    const my = rand() * H;
    const mw = 12 + rand() * 48;
    const mh = 5 + rand() * 16;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(35,18,10,0.10)' : 'rgba(235,205,170,0.07)';
    ctx.beginPath();
    ctx.ellipse(mx, my, mw * 0.5, mh * 0.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Base hem band with running stitches.
  ctx.fillStyle = '#5a3c2d';
  ctx.fillRect(0, H - 26, W, 26);
  ctx.strokeStyle = '#c7a06c';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.moveTo(0, H - 21);
  ctx.lineTo(W, H - 21);
  ctx.stroke();
  ctx.setLineDash([]);

  // Horizontal upper leather seam with cross stitches.
  const seamY = H * (1 - 2.86 / 4);
  ctx.strokeStyle = '#3c281f';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, seamY);
  ctx.lineTo(W, seamY);
  ctx.stroke();
  ctx.strokeStyle = '#8a6448';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, seamY - 5);
  ctx.lineTo(W, seamY - 5);
  ctx.stroke();
  ctx.strokeStyle = '#d2ad7a';
  ctx.lineWidth = 3;
  for (let x = 14; x < W; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, seamY - 8);
    ctx.lineTo(x + 12, seamY + 8);
    ctx.stroke();
  }

  // Stitched vertical ridge seams along all six cone corners.
  const drawRidge = (x: number): void => {
    ctx.strokeStyle = '#3b271e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
    ctx.strokeStyle = '#886247';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 4, 0);
    ctx.lineTo(x - 4, H);
    ctx.stroke();
    ctx.strokeStyle = '#d2ad7a';
    ctx.lineWidth = 3;
    for (let y = 24; y < H - 28; y += 46) {
      ctx.beginPath();
      ctx.moveTo(x - 11, y);
      ctx.lineTo(x + 11, y + 7);
      ctx.stroke();
    }
  };
  for (let k = 0; k <= 6; k++) drawRidge(k * face);

  // Stitched leather patches painted flush on the back and two side faces.
  const drawPatch = (cx: number, cy: number, w: number, h: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
    ctx.strokeStyle = '#2e1f18';
    ctx.lineWidth = 6;
    ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
    ctx.setLineDash([9, 7]);
    ctx.strokeStyle = '#c7a06c';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - w / 2 + 9, cy - h / 2 + 9, w - 18, h - 18);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(40,25,18,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - h / 2 + 12);
    ctx.lineTo(cx, cy + h / 2 - 12);
    ctx.stroke();
  };
  drawPatch(W * (7 / 12), H * (1 - 1.05 / 4), 78, 184, '#593c30');
  drawPatch(W * 0.25, H * (1 - 1.25 / 4), 62, 130, '#5c3f31');
  drawPatch(W * 0.75, H * (1 - 1.25 / 4), 62, 130, '#5c3f31');

  // Front doorway on the +Z face (u 0..1/6, centre x = W/12).
  const cx = W / 12;
  const base = H - 8;
  const triangle = (half: number, apexY: number): void => {
    ctx.beginPath();
    ctx.moveTo(cx - half, base);
    ctx.lineTo(cx + half, base);
    ctx.lineTo(cx, apexY);
    ctx.closePath();
  };
  // Outer tan trim triangle.
  triangle(52, H * (1 - 2.82 / 4));
  ctx.fillStyle = '#b39564';
  ctx.fill();
  ctx.strokeStyle = '#4a3527';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Warm ember-lit doorway trim glow along both door edges.
  ctx.save();
  ctx.shadowColor = '#ff8a2a';
  ctx.shadowBlur = 28;
  ctx.strokeStyle = '#ffb45c';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 46, base - 4);
  ctx.lineTo(cx, H * (1 - 2.74 / 4));
  ctx.lineTo(cx + 46, base - 4);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = '#ffd08a';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#ffe2ad';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 46, base - 4);
  ctx.lineTo(cx, H * (1 - 2.74 / 4));
  ctx.lineTo(cx + 46, base - 4);
  ctx.stroke();
  ctx.restore();
  // Trim stitching inside the doorway band.
  ctx.setLineDash([9, 8]);
  ctx.strokeStyle = '#5a3d28';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 40, base - 10);
  ctx.lineTo(cx, H * (1 - 2.64 / 4));
  ctx.lineTo(cx + 40, base - 10);
  ctx.stroke();
  ctx.setLineDash([]);
  // Dark brown flap layer.
  triangle(37, H * (1 - 2.44 / 4));
  ctx.fillStyle = '#593c30';
  ctx.fill();
  ctx.strokeStyle = '#2e1f18';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([8, 7]);
  ctx.strokeStyle = '#b49164';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 32, base - 8);
  ctx.lineTo(cx, H * (1 - 2.36 / 4));
  ctx.lineTo(cx + 32, base - 8);
  ctx.stroke();
  ctx.setLineDash([]);
  // Dark triangular entrance opening with a warm ember glow at the threshold.
  const openApex = H * (1 - 1.96 / 4);
  triangle(25, openApex);
  const opening = ctx.createLinearGradient(0, H, 0, openApex);
  opening.addColorStop(0, '#412416');
  opening.addColorStop(0.35, '#24150f');
  opening.addColorStop(1, '#110c0a');
  ctx.fillStyle = opening;
  ctx.fill();
  ctx.strokeStyle = '#1b120e';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  triangle(25, openApex);
  ctx.clip();
  const ember = ctx.createRadialGradient(cx, base, 2, cx, base, 64);
  ember.addColorStop(0, 'rgba(255,168,78,0.78)');
  ember.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = ember;
  ctx.fillRect(cx - 64, base - 72, 128, 72);
  ctx.restore();
  ctx.save();
  ctx.shadowColor = '#ff8a2a';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = '#ffc06a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 30, base - 3);
  ctx.lineTo(cx + 30, base - 3);
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'RangerTeepeeConeTexture';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  cachedTeepeeConeTexture = texture;
  return texture;
}

function triangleGeometry(points: Array<[number, number, number]>): THREE.BufferGeometry {
  const positions = new Float32Array(points.flat());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

interface RoadPalette {
  terrain: number[];
  path: number[];
}

const ROAD_PALETTES: Record<RoadKind, RoadPalette> = {
  trail: { terrain: [0x5b7d49, 0x668a50, 0x527345, 0x708f58], path: [0xb9a377, 0xa89066, 0xc4ae82, 0x9c845d] },
  dirt: { terrain: [0x9a8a63, 0x8d7e5c, 0xa5946f, 0x84765a], path: [0xc9ae80, 0xbca174, 0xd2b98a, 0xb2966b] },
  marsh: { terrain: [0x4e6b5f, 0x587568, 0x476157, 0x5f7a69], path: [0x7d7a60, 0x8a8469, 0x6e6b56, 0x8f886f] },
  mountain: { terrain: [0x6b625a, 0x786d62, 0x5d554e, 0x85796a], path: [0xa39b8c, 0x938b7c, 0xb4aa99, 0x887f72] },
  cobble: { terrain: [0x777263, 0x6b675a, 0x827c6c], path: [0xa19b8d, 0x8f897d, 0xb0a99a, 0x868074] },
  ash: { terrain: [0x4a3d40, 0x3d3236, 0x56464a, 0x332a2f], path: [0x7a5a52, 0x6a4b46, 0x88665b, 0x5c403d] },
};

const ZONE_GROUND_COLORS: Record<ZoneId, [number, number, number]> = {
  village: [0x8ba95e, 0x5d814c, 0x51f15e],
  woods: [0x527f4c, 0x2f553a, 0x3a7bd5],
  quarry: [0xa39570, 0x6b6657, 0x7b2e91],
  outpost: [0x768353, 0x434b37, 0x9e6a2f],
  fen: [0x5c7868, 0x314c48, 0x2a8f8f],
  summit: [0x5c4e47, 0x2b2424, 0xa34a2a],
  wilderness: [0x4d3f42, 0x2b2226, 0x8a3a3a],
  robot: [0x27323d, 0x1b242d, 0x62e6ff],
};

import {
  applyTiledSpawnOverrides,
  applyTiledStationOverrides,
  attachTiledWorld,
  setTiledGatesOpen as applyTiledGatesOpen,
  tiledResourceLayout,
} from '../world/tiled/tiledRuntime';
import type { FishingWaterKind } from './simulation/fishing';
import type { ForageNode } from './ForageField';
import type { WorldOverrides } from '../editor/worldOverrides';

export interface EditorNodeInfo {
  node: ResourceNode;
  label: string;
  category: 'tree' | 'ore';
  x: number;
  z: number;
  rotY: number;
  y: number;
  addedUid: string | null;
}

export interface EditorPropInfo {
  uid: string;
  prefab: string;
  label: string;
  x: number;
  z: number;
  rotY: number;
  root: THREE.Object3D;
}

interface EditorLocalCollider {
  x: number;
  z: number;
  x2?: number;
  z2?: number;
  r: number;
}

interface EditorPropEntry {
  uid: string;
  prefab: string;
  label: string;
  root: THREE.Group;
  x: number;
  z: number;
  rotY: number;
  localColliders: EditorLocalCollider[];
  colliders: CircleCollider[];
}

export interface WorldOptions {
  /**
   * Builds the raw, unmerged scene graph (one object per building, prop, tree
   * and rock) without batching, streaming or runtime systems. Used only by the
   * editable world.glb exporter.
   */
  editable?: boolean;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeNpcNameplateTexture(name: string, role: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Floating typography only: transparent canvas, no dark rectangular box.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Soft dark drop shadow under both lines for high contrast over any biome.
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;
    ctx.font = '700 46px "Trebuchet MS", Georgia, serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(22, 16, 8, 0.72)';
    ctx.strokeText(name, 256, 48, 466);
    ctx.fillStyle = '#ffe7ae';
    ctx.fillText(name, 256, 48, 466);
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.font = '600 22px "Trebuchet MS", Arial, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10, 14, 20, 0.62)';
    ctx.strokeText(role, 256, 88, 458);
    ctx.fillStyle = '#d9e2ef';
    ctx.fillText(role, 256, 88, 458);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeNpcMarkerTexture(state: 'available' | 'inprogress' | 'ready' | 'none'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const glyph = state === 'available' ? '!' : '?';
    const fill = state === 'available' ? '#ffd24a' : state === 'ready' ? '#5dff7a' : '#d7dde8';
    const stroke = state === 'available' ? '#7a4b00' : state === 'ready' ? '#0f5a22' : '#4a5568';
    const glow = state === 'available' ? 'rgba(255, 196, 62, 0.9)' : state === 'ready' ? 'rgba(93, 255, 122, 0.9)' : 'rgba(190, 205, 225, 0.75)';
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 17, 24, 0.86)';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 88px "Trebuchet MS", Georgia, serif';
    ctx.shadowColor = glow;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 7;
    ctx.strokeStyle = stroke;
    ctx.strokeText(glyph, 64, 70);
    ctx.fillStyle = fill;
    ctx.fillText(glyph, 64, 70);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Exact ore names used by the bottom [F] Interact prompt. */
function orePromptName(tier: OreKind | 'none'): string {
  switch (tier) {
    case 'copper': return 'Copper Ore';
    case 'tin': return 'Tin Ore';
    case 'iron': return 'Iron Ore';
    case 'coal': return 'Coal';
    case 'mithril': return 'Mithril Ore';
    case 'runite': return 'Runite Ore';
    case 'titanium': return 'Titanium Ore';
    case 'aether': return 'Aether Ore';
    default: return 'Copper Ore';
  }
}

/** Exact tree names used by the bottom [F] Interact prompt. */
function treePromptName(kind: TreeKind | 'none'): string {
  switch (kind) {
    case 'normal': return 'Tree';
    case 'oak': return 'Oak Tree';
    case 'willow': return 'Willow Tree';
    case 'birch': return 'Birch Tree';
    case 'pine': return 'Pine Tree';
    case 'magic': return 'Magic Tree';
    case 'yew': return 'Yew Tree';
    default: return 'Tree';
  }
}

export class World {
  readonly scene: THREE.Scene;
  readonly trees: ResourceNode[] = [];
  readonly rocks: ResourceNode[] = [];
  /** Tiled-painted dungeon reward chests (interactive loot once each). */
  readonly tiledChests: TiledLootChest[] = [];
  /** Tiled-painted campfires and vendor counters (open their station UI). */
  readonly tiledInteractables: TiledInteractable[] = [];
  readonly enemies: Enemy[] = [];
  readonly bosses: Boss[] = [];
  readonly herd = new LivestockHerd();
  readonly wildlife = new WildlifeHerd();
  /** Animated GLB props (e.g. the quest NPC) that stay out of the static merge and matrix freeze. */
  readonly gltfDynamicRoots: THREE.Object3D[] = [];
  readonly bossById = new Map<BossId, Boss>();
  readonly colliders: CircleCollider[] = [];

  private readonly nodeById = new Map<string, ResourceNode>();
  private readonly allNodes: ResourceNode[] = [];
  private readonly roadSamples: Array<Array<{ x: number; z: number }>> = [];
  private readonly flames: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  private readonly fireLights: Array<{ light: THREE.PointLight; base: number; phase: number }> = [];
  private readonly fireDistanceScratch = new THREE.Vector3();
  private readonly lanternLightPool: THREE.PointLight[] = [];
  private lanternPoolPositions: Array<{ x: number; y: number; z: number }> = [];
  private ambientParticleMesh: THREE.InstancedMesh | null = null;
  private readonly ambientParticles: Array<{ ax: number; az: number; ay: number; seed: number; speed: number; radius: number; kind: 0 | 1 | 2 }> = [];
  private readonly ambientParticleDummy = new THREE.Object3D();
  private readonly embers: Array<{ mesh: THREE.Mesh; seed: number; speed: number; radius: number }> = [];
  private readonly npcMarkerSprites = new Map<string, { sprite: THREE.Sprite; baseY: number; phase: number }>();
  private readonly npcMarkerMaterials = new Map<string, THREE.SpriteMaterial>();
  private npcLabelsBuilt = false;
  private riftGatePortal: THREE.Group | null = null;
  private riftGateSwirl: THREE.Mesh | null = null;
  private riftGateLight: THREE.PointLight | null = null;
  private riftGateOpen = false;
  private readonly interactionAnchor = new THREE.Vector3();
  private lowPower = false;
  private readonly flagPivots: Array<{ pivot: THREE.Group; base: number; phase: number }> = [];
  private ambientLifeRoot: THREE.Group | null = null;
  private waterwheelPivot: THREE.Object3D | null = null;
  private readonly ambientFish: Array<{ fish: THREE.Object3D; ring: THREE.Mesh; ringMat: THREE.MeshBasicMaterial; x: number; z: number; dx: number; dz: number; phase: number }> = [];
  private readonly ambientFlyers: Array<{ node: THREE.Object3D; kind: 'dragonfly' | 'butterfly' | 'bird'; cx: number; cz: number; y: number; radius: number; speed: number; phase: number }> = [];
  private readonly ambientRuneRings: Array<{ node: THREE.Object3D; speed: number }> = [];
  private readonly ambientSteamPuffs: Array<{ node: THREE.Mesh; x: number; y: number; z: number; phase: number; rise: number; bubble: boolean }> = [];
  private reedWindUniform: { value: number } | null = null;
  private readonly totemEyes: THREE.Mesh[] = [];
  private readonly lavaMats: THREE.MeshLambertMaterial[] = [];
  private readonly wildernessSigns: THREE.Mesh[] = [];
  readonly wildernessGates: Array<{ x: number; z: number; text: string }> = [];
  private guildGateLeft: THREE.Object3D | null = null;
  private guildGateRight: THREE.Object3D | null = null;
  private guildGateCollider: CircleCollider | null = null;
  private guildGateOpen = false;
  private shortcutGatePortal: THREE.Object3D | null = null;
  private shortcutGateBanner: THREE.Object3D | null = null;
  private shortcutGateCollider: CircleCollider | null = null;
  private shortcutGateOpen = false;
  private gateGlowMats: THREE.MeshLambertMaterial[] = [];
  private fireLight!: THREE.PointLight;
  private fireLightBase = 62;
  private flameGroup = new THREE.Group();
  private fireflyPoints!: THREE.Points;
  private fireflyVel!: Float32Array;
  private fireflyLife!: Float32Array;
  private fireflyMaxLife!: Float32Array;
  private fireflyPhase!: Float32Array;
  private fireflyKind!: Uint8Array;
  private ambientRng!: () => number;
  private terrainMat!: THREE.MeshLambertMaterial;
  private overlayMat!: THREE.MeshLambertMaterial;
  private floorOverlayMat!: THREE.Material;
  private graphicsQuality: GraphicsQuality = 'ultra';
  private graphicsPrepared = false;
  private readonly lowStaticMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly lowTreeStaticMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /** Original high-quality material per merged chunk mesh (front vs double-sided). */
  private readonly staticMergedHi = new Map<THREE.Mesh, THREE.Material>();
  private atlasMaterial: THREE.Material | null = null;
  private readonly staticMergedMeshes: THREE.Mesh[] = [];
  private readonly staticPropMeshes: THREE.Mesh[] = [];
  private readonly mapMaterials: Array<{
    material: THREE.Material & { map: THREE.Texture | null; color?: THREE.Color };
    map: THREE.Texture;
    highColor: THREE.Color | null;
    lowColor: THREE.Color | null;
  }> = [];
  private readonly grassSlots: Array<{ mesh: THREE.Mesh; start: number; count: number; mainPos: Float32Array }> = [];
  private readonly foamMeshes: THREE.Mesh[] = [];
  private waterMap: THREE.Texture | null = null;
  private waterHighlightMap: THREE.Texture | null = null;
  waterTimeUniform: { value: number } | null = null;
  private waterFoamMat: THREE.Material | null = null;
  private waterFoamMap: THREE.Texture | null = null;
  private roadMat!: THREE.MeshLambertMaterial;
  private quarryRoadMat!: THREE.MeshLambertMaterial;
  /** Instanced spark emitters (campfire, blacksmith forge) animated in update(). */
  sparkMesh: THREE.InstancedMesh | null = null;
  sparkOffset = 0;
  /** Single pooled InstancedMesh of soft ground contact shadows. */
  private contactShadowMesh: THREE.InstancedMesh | null = null;
  private readonly contactShadowEmitters: Array<{ x: number; z: number; diameter: number }> = [];
  readonly sparkSources: Array<{
    mesh: THREE.InstancedMesh;
    offset: number;
    active: boolean;
    originX: number;
    originY: number;
    originZ: number;
    count: number;
    seed: number;
    spread: number;
    height: number;
    speed: number;
  }> = [];
  private readonly sparkDummy = new THREE.Object3D();
  private root: THREE.Group;
  private readonly editable: boolean = false;
  private terrainRoot = new THREE.Group();
  private readonly globalProps = new THREE.Group();
  /** Four instanced storytelling prop batches, culled by active map square. */
  private storyPropSystem: StoryPropSystem | null = null;
  readonly chunks: WorldChunk[];
  private readonly chunkGroups: THREE.Group[];
  private readonly chunkStreamer: ChunkStreamer;
  // Instanced underground chambers live far away (x >= 2000) and stay hidden
  // while the overworld is active. Enterable building roofs toggle at runtime.
  private readonly dungeonRoot = new THREE.Group();
  private dungeonChambers: Partial<Record<DungeonId, THREE.Group>> = {};
  private activeDungeonId: DungeonId | null = null;
  private readonly robotRoot = new THREE.Group();
  private robotGlowMats: THREE.MeshLambertMaterial[] = [];
  private robotActive = false;
  enterableRoofs: EnterableRoofEntry[] = [];
  /** True while the hero stands inside a walk-in building (roof hidden). */
  playerIndoors = false;
  /** Static per-square data registry keyed by `chunk_x_z`. */
  readonly chunkDefinitions: Record<string, MapSquareDefinition>;
  private readonly instancedBatches = new InstancedBatchManager();
  private readonly nodeBindings = new Map<
    ResourceNode,
    {
      main: InstanceEntry[];
      depleted: InstanceEntry[];
      rotY: number;
      scale: number;
    }
  >();
  private readonly resourceMeta = new Map<
    ResourceNode,
    { chunkIndex: number; rotY: number; scale: number; kind: 'tree' | 'rock'; key: string; base: THREE.Matrix4 }
  >();
  private readonly treeProtos = new Map<string, THREE.BufferGeometry>();
  private readonly treeTrunkProtos = new Map<string, THREE.BufferGeometry>();
  private readonly treeTrunkSlots = new Map<ResourceNode, { mesh: THREE.InstancedMesh; index: number; base: THREE.Matrix4 }>();
  private pendingTreeParts: { trunk: THREE.BufferGeometry | null; leaf: THREE.BufferGeometry | null } | null = null;
  private readonly rockProtos = new Map<string, THREE.BufferGeometry>();
  private readonly rockCrystalProtos = new Map<string, THREE.BufferGeometry>();
  private readonly oreCrystalMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private oreRockMaterial: THREE.MeshStandardMaterial | null = null;
  private oreRubbleMaterial: THREE.MeshStandardMaterial | null = null;
  private oreRubbleGeometry: THREE.BufferGeometry | null = null;
  private readonly oreRockSlots = new Map<ResourceNode, { rocks: THREE.InstancedMesh; crystals: THREE.InstancedMesh; rubble: THREE.InstancedMesh; index: number; base: THREE.Matrix4 }>();
  private readonly rockColliders = new Map<ResourceNode, CircleCollider>();
  private readonly treeProtoAnchor = new Map<string, number>();
  private stumpProto: THREE.BufferGeometry | null = null;
  private rockRubbleProto: THREE.BufferGeometry | null = null;
  private instancedPropMat!: THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;
  private staticPropMat!: THREE.MeshLambertMaterial;
  private simTickCount = 0;
  private simTimer = 0;
  private lastOptions: WorldUpdateOptions | null = null;
  private lastTime = 0;
  private readonly nodeGrid = new Map<number, ResourceNode[]>();
  private nearbyNodes: ResourceNode[] = [];
  private readonly editorOrigins = new Map<ResourceNode, { x: number; z: number; rotY: number }>();
  private readonly treeColliders = new Map<ResourceNode, CircleCollider>();
  private readonly editorHiddenNodes = new Set<ResourceNode>();
  private readonly editorAddedNodes = new Map<string, ResourceNode>();
  private readonly editorAddedNodeUid = new Map<ResourceNode, string>();
  private readonly editorAddedProps = new Map<string, EditorPropEntry>();
  private editorPaused = false;

  /** Number of 150ms simulation steps run since reset (QA helper). */
  get simTicks(): number {
    return this.simTickCount;
  }
  private readonly fenceBuckets: Array<{ posts: THREE.Matrix4[]; caps: THREE.Matrix4[]; rails: THREE.Matrix4[] }> = [];
  private readonly fenceRuns: Array<{ x1: number; z1: number; x2: number; z2: number }> = [];
  private readonly colliderGrid = new Map<number, CircleCollider[]>();
  private readonly creaturePoint = new THREE.Vector3();
  private colliderMaxRadius = 0;
  private colliderQuery = 0;
  private readonly instDummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly resourceMergeMeshes = new Map<THREE.Mesh, ResourceNode>();
  private readonly resourceSlots = new Map<ResourceNode, ResourceSlot>();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);

  private shared!: WorldSharedMaterials;

  constructor(scene: THREE.Scene, options: WorldOptions = {}) {
    this.scene = scene;
    this.editable = options.editable === true;
    this.root = new THREE.Group();
    this.root.name = 'WaywardReachWorld';
    scene.add(this.root);
    // Tiled map station triggers (the generated baseline matches the config coords).
    if (!this.editable) applyTiledStationOverrides();
    // Painted player/enemy/boss spawn tiles override the default spawn layout.
    if (!this.editable) applyTiledSpawnOverrides();
    this.createMaterials();
    // Ground gets its own textured materials so flat overlays can carry
    // polygonOffset without touching the shared prop shader. All maps are
    // procedural 256x256 CanvasTextures generated once at startup.
    // Large ground planes use unlit Basic materials with the procedural
    // canvas maps and baked vertex tints. No per-pixel lighting on the ground.
    const grassMap = getPbrTexture('grassGround') ?? getGrassTexture();
    const sparseGrassMap = getPbrTexture('sparseGrass') ?? grassMap;
    const roadMap = getPbrTexture('mudForest') ?? getRoadTexture();
    // Lambert ground receives the golden-hour sun and its soft shadows; the
    // injected world-space macro noise breaks up repeating tile patterns.
    this.terrainMat = applyGroundMacroVariation(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        map: grassMap,
        color: 0xd4ee9f,
      }),
      { scale: 1, strength: 1, meadow: true, shoreline: true, antiTileGrass: true },
    );
    this.overlayMat = applyGroundMacroVariation(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        map: sparseGrassMap,
        color: 0xd4ee9f,
        ...GROUND_OVERLAY_OFFSET,
      }),
      { scale: 1.2, strength: 1, meadow: true },
    );
    this.roadMat = applyRoadEdgeFeather(
      applyGroundMacroVariation(
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          map: roadMap,
          color: 0xe6cca0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -4,
        }),
        { scale: 1.4, strength: 0.9, warmShift: 0.7 },
      ),
    );
    // Quarry / Highland trail: crushed grey slate-gravel tinted cool mountain
    // stone #949ea8, feathered into the rocky quarry floor instead of meadow.
    const slateMap = getPbrTexture('riverPebbles') ?? getPbrTexture('paving138Color') ?? getPbrTexture('rockyTerrain') ?? roadMap;
    this.quarryRoadMat = applyRockRoadEdgeFeather(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        map: slateMap,
        color: 0x949ea8,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
      getPbrTexture('rockyTerrain'),
    );
    // Shared with the single village plaza disc so doorway aprons use the
    // exact same cobble atlas, 8x8 repeat, UV divisor and tint.
    this.floorOverlayMat = createPlazaCobbleMaterial();
    // Shared vertex-colour material for static props and instanced batches.
    this.staticPropMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    this.instancedPropMat = this.staticPropMat;
    this.terrainRoot.name = 'GlobalTerrain';
    this.globalProps.name = 'GlobalProps';
    this.root.add(this.terrainRoot, this.globalProps);
    this.dungeonRoot.name = 'DungeonRoot';
    this.dungeonRoot.visible = false;
    this.root.add(this.dungeonRoot);
    this.robotRoot.name = 'RobotWorldRoot';
    this.robotRoot.visible = false;
    this.root.add(this.robotRoot);
    if (!this.editable) this.globalProps.add(this.herd.group, this.wildlife.group);
    this.chunkStreamer = new ChunkStreamer(this.root);
    this.chunks = this.chunkStreamer.chunks;
    this.chunkGroups = this.chunkStreamer.groups;
    this.storyPropSystem = new StoryPropSystem();
    for (let i = 0; i < CHUNK_COUNT; i++) this.fenceBuckets.push({ posts: [], caps: [], rails: [] });

    for (const road of ROADS) {
      const length = this.roadControlLength(road);
      const divisions = clamp(Math.round(length / 3.4), 12, 44);
      this.roadSamples.push(sampleCurve(road.points, divisions));
    }

    this.buildLandmass();
    this.buildWater();
    this.buildBridges();
    this.buildCliffs();
    this.buildRoads();
    this.buildQuarryGroundOverlay();
    // Legacy quarry scatter (dark rocks, rubble clusters, floating wall torches) retired.
    if (!this.editable) this.mergeMaterialMeshes(this.overlayMat, 'GroundOverlays', true, -2);
    if (!this.editable) this.mergeMaterialMeshes(this.roadMat, 'RoadPaths', true, -2);
    if (!this.editable)     this.buildGrassAndFlowers();
    if (!this.editable) {
      buildBorderDressing.call(this as unknown as WorldBuilderThis);
    }
    this.buildPasture();
    this.finalizeFences();
    this.buildVillage();
    this.buildFactionVillages();
    this.buildGuildYard();
    this.buildSunvaleHomestead();
    if (!this.editable) buildFrontierRegions.call(this as unknown as WorldBuilderThis);
    this.buildShortcutGate();
    this.buildArchways();
    this.buildBiomeProps();
    buildBiomeFoliage.call(this as unknown as WorldBuilderThis);
    this.buildRuins();
    this.buildWildernessBorder();
    this.buildBuildingFloors();
    if (!this.editable) {
      this.buildRobotWorld();
    this.buildNpcLabels();
      this.buildDungeons();
    }
    this.buildDungeonEntrances();
    this.buildCalderaClearing();
    this.buildAtlasLandmarks();
    buildStoryProps.call(this as unknown as WorldBuilderThis);
    buildRoadsideShacks.call(this as unknown as WorldBuilderThis);
    buildFinalStoryProps.call(this as unknown as WorldBuilderThis);
    if (!this.editable) this.buildAmbientLife();
    if (!this.editable) this.buildRiverbankDressing();

    const layout = this.editable
      ? generateResourceLayout(MAP_SEED)
      : (tiledResourceLayout() ?? generateResourceLayout(MAP_SEED));
    // Final clearance: trees and ore rocks stay at least 5 units from any water
    // and 4 units clear of every dirt road and bridge deck/railing.
    const insideBuildingFootprint = (x: number, z: number, margin = 2.5): boolean => {
      if (insideBuildingBounds(x, z, margin)) return true;
      if (Math.hypot(x - SUNVALE.barn.x, z - SUNVALE.barn.z) < 4.8 + margin) return true;
      if (Math.hypot(x - SUNVALE.windmill.x, z - SUNVALE.windmill.z) < 2.8 + margin) return true;
      return false;
    };
    const resourceAllowed = (x: number, z: number): boolean => {
      if (insideBuildingFootprint(x, z, 2.5)) return false;
      if (insideRoadsideShackFootprint(x, z, 3.0)) return false;
      // Strict global dry-land rule: no tree, rock or prop within 5 units of any water.
      if (distanceToWater(x, z) < 5.0) return false;
      if (isOnBridge(x, z, 4.0) || isOnDock(x, z, 4.0)) return false;
      // Keep both fenced pastures (River Island cow/chicken and Sunvale sheep)
      // completely clear of random rocks and extra trees.
      if (Math.abs(x - PASTURE.x) < PASTURE.halfW + 0.8 && z > PASTURE.z - PASTURE.halfD - 0.8 && z < PASTURE_SOUTH_Z + 0.8) return false;
      if (Math.abs(x - SUNVALE.pasture.x) < SUNVALE.pasture.halfW + 0.8 && Math.abs(z - SUNVALE.pasture.z) < SUNVALE.pasture.halfD + 0.8) return false;
      // Frontier landmarks: Starfall Sanctuary, Mistshore camp/pen, Meadow cow pasture and Highland camp.
      if (Math.hypot(x + 58, z + 154) < 9.4) return false;
      if (Math.hypot(x + 102, z - 121) < 4.4) return false;
      if (Math.hypot(x - 110, z + 50) < 5.8) return false;
      if (Math.abs(x + 112) < 3.4 && Math.abs(z - 124) < 3.4) return false;
      if (Math.abs(x + 15) < 11.2 && Math.abs(z - 132) < 8.8) return false;
      if (this.distanceToAnyRoad(x, z) < 2.25 + 4.0) return false;
      // Strict unobstructed clearing around the Dragon's Caldera portal and stairs.
      if (Math.hypot(x - CALDERA_CLEARING.x, z - CALDERA_CLEARING.z) < CALDERA_CLEARING.clearRadius) return false;
      return true;
    };
    const filteredLayout = {
      trees: layout.trees.filter((tree) => resourceAllowed(tree.x, tree.z)),
      rocks: layout.rocks.filter((rock) => resourceAllowed(rock.x, rock.z)),
    };
    // Pastures stay completely tree-free (fenced enclosures excluded above).
    // Old Watchtower Ruins grove and mineral outcrops (North-Central Frontier).
    filteredLayout.trees.push(
      { id: 'watchtower-yew-1', kind: 'yew', x: 1.8, z: -131.5, scale: 1.0, radius: 0.55, rotation: 0.4, maxHits: 3, variant: 0 },
      { id: 'watchtower-yew-2', kind: 'yew', x: 16.2, z: -130.5, scale: 0.95, radius: 0.55, rotation: 1.3, maxHits: 3, variant: 1 },
    );
    filteredLayout.rocks.push(
      { id: 'watchtower-iron-1', kind: 'rock', oreTier: 'iron', x: 14.5, z: -118.5, scale: 1.0, radius: 1.05, rotation: 0.2, maxHits: 3, variant: 0 },
      { id: 'watchtower-iron-2', kind: 'rock', oreTier: 'iron', x: 17.5, z: -122.5, scale: 0.95, radius: 1.05, rotation: 0.8, maxHits: 3, variant: 1 },
      { id: 'watchtower-copper-1', kind: 'rock', oreTier: 'copper', x: 0.8, z: -118.8, scale: 1.0, radius: 1.05, rotation: 1.1, maxHits: 3, variant: 0 },
      { id: 'watchtower-copper-2', kind: 'rock', oreTier: 'copper', x: -1.6, z: -122.8, scale: 0.95, radius: 1.05, rotation: 1.8, maxHits: 3, variant: 1 },
    );
    this.chunkDefinitions = buildMapSquareDefinitions(filteredLayout);
    for (const tree of filteredLayout.trees) this.buildTree(tree);
    for (const rock of filteredLayout.rocks) this.buildRock(rock);
    // Only the wooden dock scenery stays; fixed fishing-spot nodes are removed.
    for (const spot of FISHING_SPOTS) if (spot.dock) this.buildDock(spot);
    if (!this.editable) this.mergeNodeVisuals();
    this.finalizeResourceInstances();
    this.storyPropSystem?.finalize(this.globalProps);
    // Editable export: stop here. Everything stays unmerged, unstreamed and
    // free of runtime-only systems (enemies, bosses, colliders, spark systems).
    if (this.editable) return;
    this.setupLanternLights();
    this.setupAmbientParticles();
    // Global white-out audit before static merging bakes vertex/material
    // colours: loaded GLB props and every InstancedMesh pool get natural
    // bark/granite/meadow fallbacks instead of uninitialized white.
    auditNaturalMaterials(this.root);
    this.buildContactShadows();
    this.buildWarmHalos();
    this.partitionStaticIntoChunks();

    ENEMY_SPAWNS.forEach((spawn, index) => {
      const enemy = new Enemy(index, spawn);
      this.enemies.push(enemy);
      this.root.add(enemy.root);
      // Quest-gated robot/sci-fi enemies never spawn until the Iron Lattice
      // storyline is accepted by the hero.
      if (ROBOT_ENEMY_KINDS.has(spawn.type)) enemy.root.visible = false;
    });
    for (const def of BOSS_DEFS) {
      const boss = new Boss(def);
      this.bosses.push(boss);
      this.bossById.set(def.id, boss);
      this.root.add(boss.root);
    }
    this.fireflyPoints = this.buildFireflies();
    this.mergeTerrainChunks();
    this.mergeStaticMeshes();
    // All foam rings share one material, so bake them into one transparent draw.
    if (this.waterFoamMat) this.mergeMaterialMeshes(this.waterFoamMat, 'WaterFoam', false, 2);
    // Three.js draws transparent double-sided meshes twice by default. A
    // single pass keeps foam, flames and rings at half the draw calls.
    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Points)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material.transparent && material.side === THREE.DoubleSide) material.forceSinglePass = true;
      }
    });
    attachTiledWorld(this);
    this.clearCalderaPortalTiledEdits();
    this.buildWaterColliders();
    this.buildColliderGrid();
    this.buildNodeGrid();
    this.captureEditorOrigins();
    this.freezeStaticMatrices();
    this.prepareGraphicsToggle();
    this.setGraphicsQuality(loadGraphicsQuality());
    this.updateChunks(SPAWN_POINTS[0].x, SPAWN_POINTS[0].z);
    this.updateNearbyNodes(SPAWN_POINTS[0].x, SPAWN_POINTS[0].z);
    this.simTimer = window.setInterval(() => this.runIntervalTick(), SIM_INTERVAL_MS);
  }

  // ---------------------------------------------------------------------------
  // Sliding 5x5 chunk window streaming: active map squares named chunk_x_z
  // ---------------------------------------------------------------------------

  private chunkIndexAt(x: number, z: number): number {
    return chunkIndexAtCoord(x, z);
  }

  /** Slides the 3x3 map-square window around the player (see ChunkStreamer). */
  updateChunks(x: number, z: number): void {
    if (this.activeDungeonId || this.robotActive) {
      for (const chunk of this.chunks) {
        chunk.active = false;
        chunk.group.visible = false;
      }
      this.storyPropSystem?.updateActiveChunks([]);
      return;
    }
    this.chunkStreamer.update(x, z);
    this.storyPropSystem?.updateActiveChunks(this.chunks);
  }

  get activeDungeon(): DungeonId | null {
    return this.activeDungeonId;
  }

  /** Four real point lights are attached each frame to the nearest lantern posts. */
  private setupLanternLights(): void {
    this.lanternPoolPositions = this.storyPropSystem ? this.storyPropSystem.lanternPositions.map((p) => ({ ...p })) : [];
    for (const spot of villageStreetLampSpots()) {
      this.lanternPoolPositions.push({ x: spot.x, y: getTerrainHeight(spot.x, spot.z), z: spot.z });
    }
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xffaa44, 0, 11, 2);
      light.name = `PooledLanternLight-${i}`;
      light.castShadow = false;
      this.root.add(light);
      this.lanternLightPool.push(light);
    }
  }

  /** Warm embers over fires, golden motes in Whispering Woods and ash sparks on the Summit. */
  private setupAmbientParticles(): void {
    const fireAnchors: Array<[number, number, number]> = [
      [0, 45, 0.4], [-16, 58, 0.6], [16, 32, 0.6], [95.2, 39.4, 0.5], [21, 114, 0.5],
    ];
    for (let i = 0; i < fireAnchors.length; i++) {
      const [x, z, y] = fireAnchors[i];
      for (let j = 0; j < 5; j++) this.ambientParticles.push({ ax: x, az: z, ay: y, seed: i * 17 + j * 2.3, speed: 0.35 + j * 0.05, radius: 0.55, kind: 0 });
    }
    for (let j = 0; j < 42; j++) {
      const a = j * 2.399 + 0.7;
      const r = 4 + ((j * 37) % 29);
      this.ambientParticles.push({ ax: -130 + Math.cos(a) * r, az: 20 + Math.sin(a) * r, ay: 0.7 + (j % 5) * 0.35, seed: j * 1.7, speed: 0.16 + (j % 4) * 0.04, radius: 1.5 + (j % 3) * 0.6, kind: 1 });
    }
    for (let j = 0; j < 36; j++) {
      const a = j * 2.399;
      const r = 6 + ((j * 41) % 25);
      this.ambientParticles.push({ ax: -140 + Math.cos(a) * r, az: -140 + Math.sin(a) * r, ay: 0.5 + (j % 4) * 0.4, seed: j * 2.1, speed: 0.32 + (j % 3) * 0.08, radius: 1.2 + (j % 3) * 0.5, kind: 2 });
    }
    const geo = new THREE.TetrahedronGeometry(0.055, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, this.ambientParticles.length);
    mesh.name = 'BiomeAmbientParticles';
    mesh.frustumCulled = false;
    const color = new THREE.Color();
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const kind = this.ambientParticles[i].kind;
      color.setHex(kind === 0 ? 0xffa24a : kind === 1 ? 0xffdf7a : 0xd6cec2);
      mesh.setColorAt(i, color);
      mesh.setMatrixAt(i, this.zeroMatrix);
    }
    mesh.instanceColor!.needsUpdate = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(mesh);
    this.ambientParticleMesh = mesh;
  }

  private updateAmbientParticles(time: number): void {
    const mesh = this.ambientParticleMesh;
    if (!mesh) return;
    mesh.visible = !this.activeDungeonId && !this.activeRobot;
    if (!mesh.visible) return;
    const dummy = this.ambientParticleDummy;
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const p = this.ambientParticles[i];
      const life = p.kind === 0 ? 1.9 : p.kind === 1 ? 4.6 : 2.7;
      const t = (((time * p.speed + p.seed * 0.31) % life) + life) % life / life;
      const sway = Math.sin(time * (p.kind === 1 ? 0.8 : 2.4) + p.seed) * p.radius * (0.35 + t * 0.35);
      dummy.position.set(
        p.ax + sway,
        p.kind === 0 ? p.ay + t * 2.7 : p.ay + t * 1.5 + Math.sin(time * 1.4 + p.seed) * 0.2,
        p.az + Math.cos(time * 0.9 + p.seed * 1.7) * p.radius * 0.5,
      );
      const fade = Math.sin(Math.PI * t);
      dummy.scale.setScalar(Math.max(0.001, fade * (p.kind === 1 ? 1.25 : 1.0)));
      dummy.rotation.set(time * 1.2 + p.seed, time * 0.9 + p.seed * 2, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private updateLanternLights(x: number, z: number, time: number): void {
    if (this.lanternLightPool.length === 0) return;
    let bestIndex = [-1, -1, -1, -1];
    let bestDist = [Infinity, Infinity, Infinity, Infinity];
    for (let i = 0; i < this.lanternPoolPositions.length; i++) {
      const p = this.lanternPoolPositions[i];
      const dx = p.x - x;
      const dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d >= bestDist[3]) continue;
      let slot = 3;
      while (slot > 0 && d < bestDist[slot - 1]) {
        bestDist[slot] = bestDist[slot - 1];
        bestIndex[slot] = bestIndex[slot - 1];
        slot -= 1;
      }
      bestDist[slot] = d;
      bestIndex[slot] = i;
    }
    for (let k = 0; k < 4; k++) {
      const light = this.lanternLightPool[k];
      const p = bestIndex[k] >= 0 ? this.lanternPoolPositions[bestIndex[k]] : null;
      if (!p) {
        light.intensity = 0;
        continue;
      }
      const flicker = 0.94 + 0.06 * Math.sin(time * 7.3 + k * 1.9);
      light.position.set(p.x, p.y + 2.16, p.z);
      light.intensity = (bestDist[k] < 42 * 42 ? 30 : 0) * flicker;
    }
  }

  /** Planar distance to the closest lit campfire, hearth or furnace for WebAudio ambience. */
  nearestFireDistance(x: number, z: number): number {
    let best = Infinity;
    for (const entry of this.fireLights) {
      entry.light.getWorldPosition(this.fireDistanceScratch);
      const dx = this.fireDistanceScratch.x - x;
      const dz = this.fireDistanceScratch.z - z;
      const d = Math.hypot(dx, dz);
      if (d < best) best = d;
    }
    return best;
  }

  /** Resource nodes near the hero (updated by the 150ms node scan). */
  get activeNearbyNodes(): ResourceNode[] {
    return this.nearbyNodes;
  }

  /**
   * Switches between the overworld and one instanced dungeon chamber. Chunk
   * streaming, terrain and global props hide while underground so only the
   * active chamber renders; the 3x3 chunk window resumes on the surface.
   */
  setActiveDungeon(id: DungeonId | null, mode: DungeonRunMode = 'normal'): void {
    if (this.robotActive) {
      this.robotActive = false;
      this.robotRoot.visible = false;
      this.terrainRoot.visible = true;
      this.globalProps.visible = true;
      for (const roof of this.enterableRoofs) roof.roof.visible = true;
      for (const boss of this.bosses) boss.root.visible = boss.def.region !== 'robot';
    }
    if (this.activeDungeonId === id) return;
    this.activeDungeonId = id;
    const underground = id !== null;
    this.dungeonRoot.visible = underground;
    for (const key of Object.keys(this.dungeonChambers) as DungeonId[]) {
      const group = this.dungeonChambers[key];
      if (group) group.visible = underground && key === id;
    }
    this.terrainRoot.visible = !underground;
    this.globalProps.visible = !underground;
    for (const roof of this.enterableRoofs) roof.roof.visible = !underground;
    if (underground) {
      for (const chunk of this.chunks) {
        chunk.active = false;
        chunk.group.visible = false;
      }
      for (const enemy of this.enemies) enemy.root.visible = false;
      for (const boss of this.bosses) boss.root.visible = false;
    }
    for (const boss of this.bosses) {
      if (underground) boss.root.visible = DUNGEON_BY_ID[id!].bossId === boss.def.id;
      else boss.root.visible = boss.def.region !== 'robot';
    }
    if (underground) {
      const def = DUNGEON_BY_ID[id!];
      const heroic = mode === 'heroic';
      const hpMult = heroic ? 1.75 : 1;
      const dmgMult = heroic ? 1.35 : 1;
      for (const enemy of this.enemies) {
        const home = enemy.home;
        if (home.x >= def.bounds.minX - 2 && home.x <= def.bounds.maxX + 2 && home.z >= def.bounds.minZ - 2 && home.z <= def.bounds.maxZ + 2) {
          enemy.setDifficulty(hpMult, dmgMult);
        }
      }
      for (const boss of this.bosses) {
        if (boss.def.id === def.bossId) boss.setDifficulty(hpMult);
        else if (boss.home.x >= 6000) boss.setDifficulty(1);
      }
    }
    if (!underground) {
      // Restore Normal scaling on all Iron Lattice dungeon enemies and mini-bosses.
      for (const enemy of this.enemies) if (enemy.home.x >= 5900) enemy.setDifficulty(1, 1);
      for (const boss of this.bosses) if (boss.home.x >= 5900) boss.setDifficulty(1);
      for (const chunk of this.chunks) chunk.active = false;
      this.updateChunks(SPAWN_POINTS[0].x, SPAWN_POINTS[0].z);
    }
  }

  get activeRobot(): boolean {
    return this.robotActive;
  }

  /** Active once the hero accepts the Iron Lattice / Act III storyline quest. */
  private robotGateOpen = false;

  setRobotGate(open: boolean): void {
    if (this.robotGateOpen === open) return;
    this.robotGateOpen = open;
    if (!open) {
      for (const enemy of this.enemies) {
        if (ROBOT_ENEMY_KINDS.has(enemy.kind)) enemy.root.visible = false;
      }
    }
  }

  private robotEnemyEnabled(): boolean {
    return this.robotGateOpen || this.robotActive;
  }

  /** Switches between the overworld and The Iron Lattice (x 5000, z 5000). */
  setActiveRobotWorld(active: boolean): void {
    if (this.robotActive === active) return;
    this.robotActive = active;
    this.robotRoot.visible = active;
    this.terrainRoot.visible = !active;
    this.globalProps.visible = !active;
    for (const roof of this.enterableRoofs) roof.roof.visible = !active;
    if (active) {
      this.activeDungeonId = null;
      this.dungeonRoot.visible = false;
      for (const key of Object.keys(this.dungeonChambers) as DungeonId[]) {
        const group = this.dungeonChambers[key];
        if (group) group.visible = false;
      }
    }
    for (const chunk of this.chunks) {
      chunk.active = false;
      chunk.group.visible = false;
    }
    for (const enemy of this.enemies) enemy.root.visible = false;
    for (const boss of this.bosses) {
      boss.root.visible = active ? boss.def.region === 'robot' : boss.def.region !== 'robot';
    }
  }

  /** Floating nameplates and dynamic quest status markers above the ten named NPCs. */
  private buildNpcLabels(): void {
    if (this.npcLabelsBuilt) return;
    this.npcLabelsBuilt = true;
    for (const npc of NAMED_NPCS) {
      const st = STATION_BY_ID.get(npc.station);
      if (!st) continue;
      const parent = npc.station === 'tech_vendor' ? this.robotRoot : this.root;
      const nameTexture = makeNpcNameplateTexture(npc.name, npc.role);
      const nameMat = new THREE.SpriteMaterial({ map: nameTexture, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
      const plate = new THREE.Sprite(nameMat);
      plate.name = `NpcNameplate-${npc.station}`;
      plate.position.set(st.x, npc.anchorY, st.z);
      plate.scale.set(3.3, 0.82, 1);
      plate.renderOrder = 19;
      parent.add(plate);

      const marker = new THREE.Sprite(this.npcMarkerMaterial('available'));
      marker.name = `NpcMarker-${npc.station}`;
      // Sit 0.38 units above the floating nameplate text without overlap.
      const markerBaseY = npc.anchorY + 0.38;
      marker.position.set(st.x, markerBaseY, st.z);
      marker.scale.set(0.92, 0.92, 1);
      marker.renderOrder = 20;
      marker.visible = false;
      parent.add(marker);
      this.npcMarkerSprites.set(npc.station, { sprite: marker, baseY: markerBaseY, phase: Math.random() * TAU });
    }
  }

  private npcMarkerMaterial(state: 'available' | 'inprogress' | 'ready' | 'none'): THREE.SpriteMaterial {
    const cached = this.npcMarkerMaterials.get(state);
    if (cached) return cached;
    const texture = makeNpcMarkerTexture(state);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    this.npcMarkerMaterials.set(state, material);
    return material;
  }

  /** Updates the floating quest marker above each named NPC. */
  setNpcMarkers(states: Record<string, string>): void {
    for (const [stationId, entry] of this.npcMarkerSprites) {
      const raw = states[stationId] ?? 'none';
      const state: 'available' | 'inprogress' | 'ready' | 'none' =
        raw === 'available' || raw === 'inprogress' || raw === 'ready' ? raw : 'none';
      entry.sprite.visible = state !== 'none';
      if (state === 'none') continue;
      entry.sprite.material = this.npcMarkerMaterial(state);
    }
  }

  /** Opens or closes the purple Dimensional Rift Gate at the Stone Ruins pedestal. */
  setRiftGateOpen(open: boolean): void {
    this.riftGateOpen = open;
    if (this.riftGatePortal) this.riftGatePortal.visible = open;
    if (this.riftGateLight) this.riftGateLight.intensity = open ? 34 : 0;
  }

  isRiftGateOpen(): boolean {
    return this.riftGateOpen;
  }

  private buildRiftGateProp(group: THREE.Group): void {
    const stone = this.shared.onyxAltMat;
    const stoneDark = this.shared.onyxAltMat;
    const runeMat = gameMaterial(0xb48cff, { emissive: 0x7a3cff, emissiveIntensity: 0.9, roughness: 0.4 });
    shadowMesh(group, new THREE.CylinderGeometry(1.35, 1.55, 0.2, 12), stoneDark, 0, 0.1, 0);
    shadowMesh(group, new THREE.CylinderGeometry(0.95, 1.15, 0.2, 12), stone, 0, 0.3, 0);
    shadowMesh(group, new THREE.TorusGeometry(1.0, 0.075, 6, 20), runeMat, 0, 0.43, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + Math.PI / 4;
      const px = Math.cos(angle) * 1.25;
      const pz = Math.sin(angle) * 1.25;
      shadowMesh(group, new THREE.BoxGeometry(0.28, 0.78, 0.28), stone, px, 0.6, pz).rotation.y = -angle;
      shadowMesh(group, new THREE.OctahedronGeometry(0.1, 0), runeMat, px, 1.05, pz).scale.set(0.8, 1.25, 0.8);
    }
    const portal = new THREE.Group();
    portal.position.set(0, 1.45, 0);
    portal.visible = false;
    const swirl = new THREE.Mesh(
      new THREE.CircleGeometry(0.92, 24),
      new THREE.MeshBasicMaterial({ color: 0x9a5cff, transparent: true, opacity: 0.62, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
    );
    swirl.name = 'RiftGateSwirl';
    portal.add(swirl);
    const ringMat = gameMaterial(0x9a5cff, { emissive: 0x7a3cff, emissiveIntensity: 1.6, roughness: 0.3 });
    for (const zOff of [-0.04, 0.04]) {
      const ring = shadowMesh(portal, new THREE.TorusGeometry(1.02, 0.085, 6, 26), ringMat, 0, 0, zOff);
      ring.rotation.y = Math.PI / 2;
      ring.rotation.x = Math.PI / 2;
      ring.rotation.set(0, Math.PI / 2, 0);
    }
    const innerRing = shadowMesh(portal, new THREE.TorusGeometry(0.68, 0.045, 5, 22), gameMaterial(0xd0b0ff, { emissive: 0xb48cff, emissiveIntensity: 1.8, roughness: 0.25 }), 0, 0, 0);
    innerRing.rotation.set(0, Math.PI / 2, 0);
    const light = new THREE.PointLight(0xa46cff, 0, 16, 1.7);
    light.position.set(0, 1.5, 0);
    portal.add(light);
    group.add(portal);
    this.riftGatePortal = portal;
    this.riftGateSwirl = swirl;
    this.riftGateLight = light;
    this.riftGateOpen = false;
  }

  /** Visible carved obsidian-and-limestone Trial Obelisk (1.3 x 1.3 x 3.8, box.min.y = 0). */
  private buildTrialObeliskProp(group: THREE.Group): void {
    group.name = 'TrialObelisk';
    const obsidian = this.shared.onyxMat;
    const limestone = gameMaterial(0xb9b2a0, { roughness: 0.88 });
    const runeViolet = gameMaterial(0xb48cff, { emissive: 0x7a3cff, emissiveIntensity: 1.65, roughness: 0.32 });
    const runeCyan = gameMaterial(0x67e8f9, { emissive: 0x0e7fb5, emissiveIntensity: 1.45, roughness: 0.32 });
    // Stepped limestone footing and obsidian plinth (bottom exactly at y = 0).
    shadowMesh(group, new THREE.BoxGeometry(1.3, 0.34, 1.3), limestone, 0, 0.17, 0);
    shadowMesh(group, new THREE.BoxGeometry(1.14, 0.3, 1.14), obsidian, 0, 0.49, 0);
    // Tall carved monolith shaft.
    shadowMesh(group, new THREE.BoxGeometry(0.92, 2.66, 0.92), obsidian, 0, 1.97, 0);
    // Limestone corner trim and rune column strips on all four faces.
    for (const side of [-1, 1] as const) {
      for (const face of [-1, 1] as const) {
        shadowMesh(group, new THREE.BoxGeometry(0.12, 2.72, 0.12), limestone, side * 0.41, 1.97, face * 0.41);
        shadowMesh(group, new THREE.BoxGeometry(0.075, 2.1, 0.045), runeViolet, face * 0.18, 1.98, side * 0.471);
        shadowMesh(group, new THREE.BoxGeometry(0.045, 2.1, 0.075), runeViolet, side * 0.471, 1.98, face * 0.18);
        for (let i = 0; i < 3; i++) {
          const y = 1.2 + i * 0.68;
          shadowMesh(group, new THREE.BoxGeometry(0.24, 0.09, 0.06), runeCyan, -face * 0.08, y, side * 0.476);
          shadowMesh(group, new THREE.BoxGeometry(0.24, 0.09, 0.06), runeCyan, face * 0.08, y + 0.2, side * 0.476);
          shadowMesh(group, new THREE.BoxGeometry(0.06, 0.09, 0.24), runeCyan, side * 0.476, y, -face * 0.08);
          shadowMesh(group, new THREE.BoxGeometry(0.06, 0.09, 0.24), runeCyan, side * 0.476, y + 0.2, face * 0.08);
        }
      }
    }
    // Limestone cap and glowing pyramidion crown reaching y = 3.8.
    shadowMesh(group, new THREE.BoxGeometry(1.06, 0.16, 1.06), limestone, 0, 3.38, 0);
    shadowMesh(group, new THREE.ConeGeometry(0.56, 0.36, 4), obsidian, 0, 3.62, 0).rotation.y = Math.PI / 4;
    shadowMesh(group, new THREE.OctahedronGeometry(0.12, 0), runeCyan, 0, 3.66, 0.36).scale.set(0.8, 1.4, 0.4);
    // Glow accents float just above the carved runes.
    for (const face of [-1, 1] as const) {
      shadowMesh(group, new THREE.OctahedronGeometry(0.085, 0), runeViolet, 0, 2.82, face * 0.54).scale.set(0.9, 1.35, 0.45);
      shadowMesh(group, new THREE.OctahedronGeometry(0.085, 0), runeCyan, face * 0.54, 2.82, 0).scale.set(0.45, 1.35, 0.9);
    }
    this.gateGlowMats.push(runeViolet, runeCyan);
  }

  private buildRobotWorld(): void {
    const scene: RobotScene = createRobotWorldScene();
    this.robotGlowMats = scene.glowMats;
    this.robotRoot.add(scene.group);
    for (const collider of scene.colliders) this.colliders.push(collider);
    // Unit K-9 "Kestrel": friendly Quaternius CyberHound rig with a glowing cyan visor.
    attachUnitK9Gltf.call(this as unknown as WorldBuilderThis, this.robotRoot);
  }

  private buildDungeons(): void { buildDungeons.call(this as unknown as WorldBuilderThis); }

  private buildDungeonEntrances(): void { buildDungeonEntrances.call(this as unknown as WorldBuilderThis); }

  private buildAtlasLandmarks(): void { buildAtlasLandmarks.call(this as unknown as WorldBuilderThis); }

  /** Raw scene root (used by the editable world.glb exporter). */
  get sceneRoot(): THREE.Group {
    return this.root;
  }

  /** Shows or hides the whole world (used by the isolated creator turntable). */
  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /** Number of map squares currently mounted in the scene (QA helper). */
  get mountedChunkCount(): number {
    return this.chunkStreamer.mountedCount;
  }

  get mountedChunkNames(): string[] {
    return this.chunkStreamer.mountedNames;
  }

  get activeChunkIndex(): number {
    return this.chunkStreamer.activeIndex;
  }

  /** Static definition (terrain, buildings, resources, spawns) for one square. */
  getChunkDefinition(key: string): MapSquareDefinition | undefined {
    return this.chunkDefinitions[key];
  }

  /** All 16 static map-square definitions. */
  getChunkDefinitions(): MapSquareDefinition[] {
    return Object.values(this.chunkDefinitions);
  }

  /** True when a world position is inside an active (visible) chunk. */
  private isChunkActiveAt(x: number, z: number): boolean {
    return this.chunks[this.chunkIndexAt(x, z)].active;
  }

  /** Bakes every opaque mesh under a rigid group into one vertex-coloured mesh. */
  private compressRigidGroup(root: THREE.Object3D, name: string): void {
    root.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const meshes: THREE.Mesh[] = [];
    root.traverse((object) => {
      if (object !== root && object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && !Array.isArray(object.material)) {
        const mat = object.material as THREE.MeshLambertMaterial;
        if (mat.userData?.preservePbr === true) return;
        if (!mat.transparent && (mat.opacity ?? 1) >= 0.985) meshes.push(object);
      }
    });
    if (meshes.length === 0) return;
    const bake = new THREE.Color();
    const sourceColor = new THREE.Color();
    const geometries: THREE.BufferGeometry[] = [];
    for (const mesh of meshes) {
      const mat = mesh.material as THREE.MeshLambertMaterial;
      const base = mat.color ?? bake.setRGB(1, 1, 1);
      const emissive = mat.emissive;
      const glow = emissive ? (mat.emissiveIntensity ?? 1) * 0.45 : 0;
      const source = mesh.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      for (const attr of Object.keys(geometry.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'color') geometry.deleteAttribute(attr);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const count = geometry.getAttribute('position').count;
      const existing = geometry.getAttribute('color');
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        let r = base.r, g = base.g, b = base.b;
        if (existing) {
          sourceColor.setRGB(existing.getX(i), existing.getY(i), existing.getZ(i));
          r *= sourceColor.r; g *= sourceColor.g; b *= sourceColor.b;
        }
        colors[i * 3] = Math.min(1, r + (emissive ? emissive.r * glow : 0));
        colors[i * 3 + 1] = Math.min(1, g + (emissive ? emissive.g * glow : 0));
        colors[i * 3 + 2] = Math.min(1, b + (emissive ? emissive.b * glow : 0));
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
      geometries.push(geometry);
    }
    const mergedGeometry = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!mergedGeometry) return;
    const merged = new THREE.Mesh(mergedGeometry, this.staticPropMat);
    merged.name = name;
    merged.castShadow = true;
    merged.receiveShadow = true;
    for (const mesh of meshes) mesh.removeFromParent();
    root.add(merged);
  }

  /**
   * Bakes static props inside each chunk (and global terrain) into one mesh per
   * material. Instanced props, resources, enemies and animated props stay separate.
   */
  /** Bakes the 16 static ground chunks into one terrain mesh (one draw call). */
  private mergeTerrainChunks(): void {
    this.root.updateMatrixWorld(true);
    const pieces: THREE.Mesh[] = [];
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && object.name.startsWith('Land-')) pieces.push(object);
    });
    if (pieces.length < 2) return;
    const geometries: THREE.BufferGeometry[] = [];
    for (const mesh of pieces) {
      const geometry = mesh.geometry.clone();
      for (const key of Object.keys(geometry.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'color' && key !== 'uv') geometry.deleteAttribute(key);
      }
      geometry.applyMatrix4(mesh.matrixWorld);
      geometries.push(geometry);
    }
    const mergedGeometry = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    for (const mesh of pieces) mesh.removeFromParent();
    if (!mergedGeometry) return;
    const terrain = new THREE.Mesh(mergedGeometry, this.terrainMat);
    terrain.name = 'WorldTerrain';
    terrain.receiveShadow = true;
    terrain.frustumCulled = false;
    // Drawn last among ground layers: fragments under opaque water, plaza and
    // road overlays fail the depth test, so each mobile pixel shades once.
    terrain.renderOrder = 1;
    this.terrainRoot.add(terrain);
  }

  private mergeStaticMeshes(): void {
    const exclude = new Set<THREE.Object3D>();
    for (const node of this.allNodes) exclude.add(node.root);
    for (const enemy of this.enemies) exclude.add(enemy.root);
    for (const boss of this.bosses) exclude.add(boss.root);
    for (const root of this.gltfDynamicRoots) exclude.add(root);
    exclude.add(this.flameGroup);
    for (const flag of this.flagPivots) exclude.add(flag.pivot);
    for (const ember of this.embers) exclude.add(ember.mesh);
    for (const eye of this.totemEyes) exclude.add(eye);
    for (const sign of this.wildernessSigns) exclude.add(sign);
    if (this.guildGateLeft) {
      this.compressRigidGroup(this.guildGateLeft, 'GuildGateLeftMesh');
      exclude.add(this.guildGateLeft);
    }
    if (this.guildGateRight) {
      this.compressRigidGroup(this.guildGateRight, 'GuildGateRightMesh');
      exclude.add(this.guildGateRight);
    }
    if (this.shortcutGatePortal) exclude.add(this.shortcutGatePortal);
    if (this.shortcutGateBanner) exclude.add(this.shortcutGateBanner);
    const skipRoots = new Set<THREE.Object3D>([this.terrainRoot, this.globalProps, this.dungeonRoot, this.robotRoot]);
    new StaticGeometryBuilder({
      worldRoot: this.root,
      skipRoots,
      exclude,
      staticMaterial: this.staticPropMat,
      staticParent: this.globalProps,
      onOpaqueMerged: (_chunk, merged, offsets) => this.handleOpaqueMerged(merged, offsets),
    }).build();
  }

  /**
   * Stops Three.js from rebuilding world matrices every frame for static
   * chunks, merged props, instanced trees/rocks/fences and terrain. Only
   * animated entities keep matrixAutoUpdate enabled.
   */
  private freezeStaticMatrices(): void {
    const dynamic = new Set<THREE.Object3D>();
    for (const enemy of this.enemies) dynamic.add(enemy.root);
    for (const boss of this.bosses) dynamic.add(boss.root);
    for (const root of this.gltfDynamicRoots) dynamic.add(root);
    // Rigged livestock actors (cows) and their skeleton bones update every frame.
    dynamic.add(this.herd.group);
    dynamic.add(this.wildlife.group);
    for (const flame of this.flames) dynamic.add(flame.mesh);
    for (const ember of this.embers) dynamic.add(ember.mesh);
    for (const flag of this.flagPivots) dynamic.add(flag.pivot);
    for (const sign of this.wildernessSigns) dynamic.add(sign);
    if (this.guildGateLeft) dynamic.add(this.guildGateLeft);
    if (this.guildGateRight) dynamic.add(this.guildGateRight);
    if (this.shortcutGatePortal) dynamic.add(this.shortcutGatePortal);
    if (this.shortcutGateBanner) dynamic.add(this.shortcutGateBanner);
    this.root.updateMatrixWorld(true);
    const freeze = (object: THREE.Object3D): void => {
      let current: THREE.Object3D | null = object;
      while (current && current !== this.root) {
        if (dynamic.has(current)) return;
        current = current.parent;
      }
      object.matrixAutoUpdate = false;
    };
    this.terrainRoot.matrixAutoUpdate = false;
    this.globalProps.matrixAutoUpdate = false;
    for (const group of this.chunkGroups) group.matrixAutoUpdate = false;
    this.root.traverse(freeze);
  }

  /** Moves every top-level prop into its 70x70 map square. */
  private partitionStaticIntoChunks(): void {
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const keep = new Set<THREE.Object3D>([this.terrainRoot, this.globalProps, this.dungeonRoot, this.robotRoot, ...this.chunkGroups]);
    const children = [...this.root.children];
    for (const child of children) {
      if (keep.has(child)) continue;
      box.setFromObject(child);
      if (box.isEmpty()) continue;
      box.getCenter(center);
      this.chunkGroups[this.chunkIndexAt(center.x, center.z)].add(child);
    }
  }

  /** Water colliders keep enemies and bosses out of the river and lakes (the player is also blocked by canStandAt). */
  private buildWaterColliders(): void {
    for (let i = 0; i < RIVER_SAMPLES.length; i += 2) {
      const sample = RIVER_SAMPLES[i];
      if (Math.abs(sample.x) > MAP_HALF + 1 || Math.abs(sample.z) > MAP_HALF + 1) continue;
      this.colliders.push({ x: sample.x, z: sample.z, radius: sample.halfWidth + 0.05, tag: 'water' });
    }
    for (const body of WATER_BODIES) {
      const long = Math.max(body.rx, body.rz);
      const short = Math.min(body.rx, body.rz);
      const alongZ = body.rz > body.rx;
      const cos = Math.cos(body.rotation);
      const sin = Math.sin(body.rotation);
      // Approximate the ellipse with overlapping circles along its long axis.
      for (const f of [-0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8]) {
        const offset = f * long;
        const r = Math.sqrt(Math.max(0.16, 1 - f * f)) * short + 0.22;
        const wx = body.x + offset * (alongZ ? sin : cos);
        const wz = body.z + offset * (alongZ ? cos : -sin);
        this.colliders.push({ x: wx, z: wz, radius: r, tag: 'water' });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Spatial hash grid for obstacle collision (10-unit cells)
  // ---------------------------------------------------------------------------

  private colliderKey(cx: number, cz: number): number {
    return (cx + 128) * 1000 + (cz + 128);
  }

  private buildColliderGrid(): void {
    this.colliderGrid.clear();
    this.colliderMaxRadius = 0;
    for (const collider of this.colliders) {
      this.colliderMaxRadius = Math.max(this.colliderMaxRadius, collider.radius);
      const x2 = collider.x2 ?? collider.x;
      const z2 = collider.z2 ?? collider.z;
      const minCx = Math.floor((Math.min(collider.x, x2) - collider.radius) / COLLIDER_CELL);
      const maxCx = Math.floor((Math.max(collider.x, x2) + collider.radius) / COLLIDER_CELL);
      const minCz = Math.floor((Math.min(collider.z, z2) - collider.radius) / COLLIDER_CELL);
      const maxCz = Math.floor((Math.max(collider.z, z2) + collider.radius) / COLLIDER_CELL);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = this.colliderKey(cx, cz);
          let list = this.colliderGrid.get(key);
          if (!list) {
            list = [];
            this.colliderGrid.set(key, list);
          }
          list.push(collider);
        }
      }
    }
  }

  /** Number of colliders tested by the last push-out call (QA helper). */
  lastColliderChecks = 0;

  /** Combines each tree or rock's parts by material so a node costs few draws. */
  private mergeNodeVisuals(): void {
    for (const node of this.allNodes) {
      const buckets = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
      for (const child of node.visual.children) {
        if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
        const key = child.material.uuid;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { material: child.material, meshes: [] };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(child);
      }
      for (const bucket of buckets.values()) {
        if (bucket.meshes.length < 2) continue;
        const geometries: THREE.BufferGeometry[] = [];
        for (const mesh of bucket.meshes) {
          mesh.updateMatrix();
          const source = mesh.geometry;
          const geometry = source.index ? source.toNonIndexed() : source.clone();
          for (const name of Object.keys(geometry.attributes)) {
            if (name !== 'position' && name !== 'normal' && name !== 'color') geometry.deleteAttribute(name);
          }
          if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
          geometry.applyMatrix4(mesh.matrix);
          geometries.push(geometry);
        }
        const mergedGeometry = mergeGeometries(geometries, false);
        for (const geometry of geometries) geometry.dispose();
        if (!mergedGeometry) continue;
        const merged = new THREE.Mesh(mergedGeometry, bucket.material);
        merged.name = 'MergedNodePart';
        merged.castShadow = bucket.meshes.some((mesh) => mesh.castShadow);
        merged.receiveShadow = bucket.meshes.some((mesh) => mesh.receiveShadow);
        for (const mesh of bucket.meshes) mesh.removeFromParent();
        node.visual.add(merged);
        if (node.extraTop && bucket.meshes.includes(node.extraTop as THREE.Mesh)) node.extraTop = null;
      }
    }
  }

  /** Shared vertex-colour material for baked GLB tree, rock and prop geometry. */
  private readonly gltfBakedMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  /** Merged GLB tree meshes render double-sided so canopy leaves never look see-through. */
  private readonly gltfTreeMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.FrontSide,
    transparent: false,
    depthWrite: true,
  });

  private createMaterials(): void { this.shared = createWorldMaterials(); }

  private roadControlLength(road: RoadDef): number { return roadControlLength.call(this as unknown as WorldBuilderThis, road); }

  // ---------------------------------------------------------------------------
  // Ground, water, cliffs and roads
  // ---------------------------------------------------------------------------

  private buildLandmass(): void { buildLandmass.call(this as unknown as WorldBuilderThis); }

  /** Textured cracked slate & gravel overlay for Ironridge Quarry + foothills. */
  private buildQuarryGroundOverlay(): void {
    const cx = 122;
    const cz = 24;
    const seg = 44;
    const x0 = cx - 56;
    const x1 = cx + 56;
    const z0 = cz - 54;
    const z1 = cz + 54;
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    for (let iz = 0; iz <= seg; iz++) {
      for (let ix = 0; ix <= seg; ix++) {
        const x = x0 + (ix / seg) * (x1 - x0);
        const z = z0 + (iz / seg) * (z1 - z0);
        positions.push(x, terrainSurfaceY(x, z) + 0.028, z);
        uvs.push(x / 8.5, z / 8.5);
        const nx = (x - cx) / 52;
        const nz = (z - cz) / 50;
        const r = Math.hypot(nx, nz);
        const edge = Math.max(0, Math.min(1, (1 - r) / 0.4));
        const alpha = edge * edge * (3 - 2 * edge);
        colors.push(1.0, 1.0, 1.04, alpha);
      }
    }
    for (let iz = 0; iz < seg; iz++) {
      for (let ix = 0; ix < seg; ix++) {
        const a = iz * (seg + 1) + ix;
        const b = a + 1;
        const c = a + seg + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      map: getPbrTexture('rocksGround') ?? getQuarrySlateTexture(),
      roughnessMap: getPbrTexture('rocksGroundRough'),
      bumpMap: getQuarrySlateBumpTexture(),
      bumpScale: 0.42,
      roughness: 1.0,
      metalness: 0.02,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'QuarrySlateGround';
    mesh.receiveShadow = false;
    mesh.renderOrder = -2;
    this.terrainRoot.add(mesh);
  }

  /** Instanced rubble piles, ore crates and lantern posts on Quarry terraces. */
  private buildQuarryDetails(): void {
    const cx = 122;
    const cz = 24;
    // Asset-First: loaded KayKit sculpted rubble, stone pillars, crates and
    // torch/lantern posts; painted primitives only if a GLB fails to bake.
    const rubbleGeo = bakedPropGeometry('prop.kaykitRubble', {
      height: 0.78,
      uniformTint: 0x7d8794,
      tintStrength: 0.84,
      maxTriangles: 420,
    }) ?? bakedPropGeometry('prop.kaykitRubbleHalf', {
      height: 0.62,
      uniformTint: 0x7d8794,
      tintStrength: 0.8,
      maxTriangles: 320,
    }) ?? composePaintedGeometry([
      { geometry: new THREE.DodecahedronGeometry(0.34, 0), color: 0x7d8794, x: 0, y: 0.18, z: 0 },
      { geometry: new THREE.DodecahedronGeometry(0.24, 0), color: 0x8a94a1, x: 0.34, y: 0.12, z: 0.12 },
      { geometry: new THREE.DodecahedronGeometry(0.2, 0), color: 0x7d8794, x: -0.28, y: 0.1, z: 0.18 },
    ]);
    rubbleGeo.computeBoundingBox();
    const rubbleBox = rubbleGeo.boundingBox;
    const rubbleHalfW = rubbleBox ? (rubbleBox.max.x - rubbleBox.min.x) / 2 : 0.4;
    const rubbleHalfD = rubbleBox ? (rubbleBox.max.z - rubbleBox.min.z) / 2 : 0.4;
    const crateGeo = bakedPropGeometry('prop.kaykitCrate', {
      height: 0.74,
      uniformTint: 0xb08a58,
      tintStrength: 0.78,
      maxTriangles: 420,
    }) ?? composePaintedGeometry([
      { geometry: new THREE.BoxGeometry(0.72, 0.72, 0.72), color: 0x8a6a44, y: 0.36 },
      { geometry: new THREE.BoxGeometry(0.78, 0.12, 0.78), color: 0x4f3d2b, y: 0.66 },
      { geometry: new THREE.BoxGeometry(0.78, 0.12, 0.78), color: 0x4f3d2b, y: 0.08 },
    ]);
    const lanternGeo = bakedPropGeometry('prop.torchMetal', {
      height: 2.1,
      uniformTint: 0xb28350,
      tintStrength: 0.78,
      maxTriangles: 520,
    }) ?? composePaintedGeometry([
      { geometry: new THREE.CylinderGeometry(0.07, 0.11, 2.1, 6), color: 0x4a3829, y: 1.05 },
      { geometry: new THREE.BoxGeometry(0.34, 0.08, 0.34), color: 0x2f2a26, y: 2.1 },
      { geometry: new THREE.BoxGeometry(0.26, 0.32, 0.26), color: 0xffc56a, y: 2.26 },
      { geometry: new THREE.ConeGeometry(0.24, 0.22, 4), color: 0x3b332d, y: 2.53 },
    ]);
    const pillarGeo = bakedPropGeometry('prop.kaykitPillarBroken', {
      height: 1.55,
      uniformTint: 0x7d8794,
      tintStrength: 0.78,
      maxTriangles: 520,
    }) ?? bakedPropGeometry('prop.kaykitPillar', {
      height: 2.1,
      uniformTint: 0x7d8794,
      tintStrength: 0.78,
      maxTriangles: 520,
    });
    const mat = paintedPropMaterial();
    const rubble: THREE.Matrix4[] = [];
    const pillars: THREE.Matrix4[] = [];
    const crates: THREE.Matrix4[] = [];
    const lanterns: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    let seed = 0x91a3c;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pick = (): { x: number; z: number } | null => {
      for (let tries = 0; tries < 24; tries++) {
        const a = rnd() * Math.PI * 2;
        const r = 11 + rnd() * 31;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        if (Math.hypot(x - 122, z - 24) < 8) continue;
        if (Math.hypot(x - 118, z - 54) < 9) continue;
        if (Math.hypot(x - DWARF_COURTYARD.x, z - DWARF_COURTYARD.z) < 8.8) continue;
        if (Math.hypot(x - 142, z - 12) < 13.5) continue;
        if (Math.hypot(x - 136.4, z - 12.2) < 8.5) continue;
        if (distanceToWater(x, z) < 5) continue;
        // Global road exclusion: no quarry rubble, crates or lanterns within 5.5 of a road centreline.
        if (this.distanceToAnyRoad(x, z) < 5.5) continue;
        let insideFaction = false;
        for (const b of FACTION_BUILDINGS) {
          const dx = x - b.x;
          const dz = z - b.z;
          const cos = Math.cos(b.rotation);
          const sin = Math.sin(b.rotation);
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          if (Math.abs(lx) <= (b.width ?? b.radius * 2) / 2 + 2.2 && Math.abs(lz) <= (b.depth ?? b.radius * 2) / 2 + 2.2) {
            insideFaction = true;
            break;
          }
        }
        if (insideFaction) continue;
        return { x, z };
      }
      return null;
    };
    const push = (list: THREE.Matrix4[], x: number, z: number, rot: number, scale: number): void => {
      dummy.position.set(x, getTerrainHeight(x, z) + 0.01, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      list.push(dummy.matrix.clone());
    };
    for (let i = 0; i < 34; i++) {
      const p = pick();
      if (!p) continue;
      const scale = 0.65 + rnd() * 1.1;
      // Drop stray micro-rocks (< 0.6 units) and make every remaining rock solid.
      if (Math.max(rubbleHalfW, rubbleHalfD) * scale * 2 < 0.6) continue;
      push(rubble, p.x, p.z, rnd() * Math.PI * 2, scale);
      this.colliders.push({ x: p.x, z: p.z, radius: Math.max(rubbleHalfW, rubbleHalfD) * scale * 0.85, tag: 'quarry-rubble' });
    }
    if (pillarGeo) {
      for (let i = 0; i < 7; i++) {
        const p = pick();
        if (!p) continue;
        const s = 0.85 + rnd() * 0.5;
        push(pillars, p.x, p.z, rnd() * Math.PI * 2, s);
        pillarGeo.computeBoundingBox();
        const pb = pillarGeo.boundingBox;
        const pr = pb ? Math.max(pb.max.x - pb.min.x, pb.max.z - pb.min.z) * 0.45 * s : 0.5;
        this.colliders.push({ x: p.x, z: p.z, radius: pr, tag: 'quarry-pillar' });
      }
    }
    for (let i = 0; i < 9; i++) {
      const p = pick();
      if (p) push(crates, p.x, p.z, rnd() * Math.PI * 2, 0.8 + rnd() * 0.5);
    }
    for (let i = 0; i < 7; i++) {
      const p = pick();
      if (p) push(lanterns, p.x, p.z, rnd() * Math.PI * 2, 0.92 + rnd() * 0.2);
    }
    const add = (geo: THREE.BufferGeometry, list: THREE.Matrix4[], name: string): void => {
      if (list.length === 0) return;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.name = name;
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      this.globalProps.add(mesh);
    };
    add(rubbleGeo, rubble, 'QuarryRubblePiles');
    if (pillarGeo) add(pillarGeo, pillars, 'QuarryStonePillars');
    add(crateGeo, crates, 'QuarryOreCrates');
    add(lanternGeo, lanterns, 'QuarryLanternPosts');
  }

  private buildWater(): void { buildWater.call(this as unknown as WorldBuilderThis); }

  /** Cattail clusters and smooth shore stones strictly on natural grass-to-water banks. */
  private buildRiverbankDressing(): void {
    const reedGeo = composePaintedGeometry([
      { geometry: new THREE.CylinderGeometry(0.024, 0.032, 1.05, 4), color: 0x5d7d44, y: 0.52, x: -0.12 },
      { geometry: new THREE.CylinderGeometry(0.024, 0.032, 1.25, 4), color: 0x6a8a4a, y: 0.62, x: 0.08, rz: 0.08 },
      { geometry: new THREE.CylinderGeometry(0.022, 0.03, 0.9, 4), color: 0x4f7040, y: 0.45, x: 0.24, rz: -0.1 },
      { geometry: new THREE.CylinderGeometry(0.062, 0.062, 0.28, 6), color: 0x5a3d24, y: 1.04, x: -0.12 },
      { geometry: new THREE.CylinderGeometry(0.066, 0.066, 0.3, 6), color: 0x513621, y: 1.22, x: 0.08 },
      { geometry: new THREE.CylinderGeometry(0.058, 0.058, 0.26, 6), color: 0x5a3d24, y: 0.86, x: 0.24 },
      { geometry: new THREE.ConeGeometry(0.07, 0.86, 3), color: 0x6f8f4a, y: 0.42, x: -0.26, rz: 0.26 },
      { geometry: new THREE.ConeGeometry(0.065, 0.78, 3), color: 0x5f8345, y: 0.38, x: 0.34, rz: -0.24 },
    ]);
    const stoneGeo = ensureRockBoxUV(new THREE.DodecahedronGeometry(0.34, 0));
    const stoneMat = this.shared.rockMats[0];
    const reedSpots: Array<{ x: number; y: number; z: number; rot: number; s: number }> = [];
    const stoneSpots: Array<{ x: number; y: number; z: number; rot: number; sx: number; sy: number; sz: number }> = [];
    const allowed = (x: number, z: number): boolean => {
      if (Math.abs(x) > 172 || Math.abs(z) > 172) return false;
      if (this.distanceToAnyRoad(x, z) < 3.6) return false;
      if (isOnBridge(x, z, 1.3) || isOnDock(x, z, 1.6)) return false;
      const d = distanceToWater(x, z);
      return d >= 0.1 && d <= 1.15;
    };
    const considerShore = (cx: number, cz: number, ox: number, oz: number, seed: number): void => {
      // March outward from open water until the signed distance crosses the shoreline.
      let sx = cx;
      let sz = cz;
      let prev = distanceToWater(cx, cz);
      let found = false;
      for (let step = 1; step <= 36; step++) {
        const px = cx + ox * step * 0.45;
        const pz = cz + oz * step * 0.45;
        const d = distanceToWater(px, pz);
        if (prev < 0.15 && d >= 0.15) {
          sx = px;
          sz = pz;
          found = true;
          break;
        }
        prev = d;
      }
      if (!found || !allowed(sx, sz)) return;
      const hash = Math.abs(Math.sin(seed * 12.9898 + sx * 0.37 + sz * 0.71));
      const y = getTerrainHeight(sx, sz);
      if (hash < 0.64) {
        reedSpots.push({ x: sx, y, z: sz, rot: hash * 6.283, s: 0.72 + (hash * 7 % 1) * 0.45 });
      } else {
        const ox2 = (hash * 13 % 1 - 0.5) * 1.3;
        const oz2 = (hash * 17 % 1 - 0.5) * 1.3;
        const bx = sx + ox2;
        const bz = sz + oz2;
        if (!allowed(bx, bz)) return;
        stoneSpots.push({
          x: bx,
          y: getTerrainHeight(bx, bz),
          z: bz,
          rot: hash * 6.283,
          sx: 0.85 + (hash * 5 % 1) * 0.7,
          sy: 0.45 + (hash * 3 % 1) * 0.25,
          sz: 0.8 + (hash * 11 % 1) * 0.65,
        });
      }
    };
    for (let i = 2; i < RIVER_SAMPLES.length - 2; i += 5) {
      const s = RIVER_SAMPLES[i];
      const a = RIVER_SAMPLES[i - 2];
      const b = RIVER_SAMPLES[i + 2];
      const tx = b.x - a.x;
      const tz = b.z - a.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      for (const side of [-1, 1]) considerShore(s.x, s.z, nx * side, nz * side, i * 2 + side);
    }
    for (let bi = 0; bi < WATER_BODIES.length; bi++) {
      const body = WATER_BODIES[bi];
      if (body.id.startsWith('fen-pool')) continue; // Fen pools already have their own cattails.
      for (let k = 0; k < 8; k++) {
        const angle = (k / 8) * Math.PI * 2 + bi * 0.4;
        const rx = body.rx * Math.cos(angle);
        const rz = body.rz * Math.sin(angle);
        const len = Math.hypot(rx, rz) || 1;
        considerShore(body.x, body.z, rx / len, rz / len, bi * 19 + k);
      }
    }
    const addInstanced = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, name: string): THREE.InstancedMesh | null => {
      if (count === 0) return null;
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.name = name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    };
    const reedMat = paintedPropMaterial();
    const reedWind = { value: 0 };
    this.reedWindUniform = reedWind;
    reedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uReedTime = reedWind;
      shader.vertexShader = `uniform float uReedTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float reedHeight = clamp(transformed.y / 1.35, 0.0, 1.0);
         float reedBend = reedHeight * reedHeight;
         float reedPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
         transformed.x += sin(uReedTime * 1.45 + reedPhase) * 0.075 * reedBend;
         transformed.z += cos(uReedTime * 1.05 + reedPhase * 1.3) * 0.045 * reedBend;`,
      );
    };
    reedMat.customProgramCacheKey = () => 'riverbank-cattail-reed-wind-v1';
    const reeds = addInstanced(reedGeo, reedMat, reedSpots.length, 'RiverbankCattails');
    const dummy = new THREE.Object3D();
    if (reeds) {
      for (let i = 0; i < reedSpots.length; i++) {
        const p = reedSpots[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        reeds.setMatrixAt(i, dummy.matrix);
      }
      reeds.instanceMatrix.needsUpdate = true;
    }
    const stones = addInstanced(stoneGeo, stoneMat, stoneSpots.length, 'RiverbankShoreStones');
    if (stones) {
      const stoneTint = new THREE.Color(1, 1, 1);
      for (let i = 0; i < stoneSpots.length; i++) {
        const p = stoneSpots[i];
        dummy.position.set(p.x, p.y + 0.05 * p.sy, p.z);
        dummy.rotation.set(0.2, p.rot, 0.12);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        stones.setMatrixAt(i, dummy.matrix);
        stones.setColorAt(i, stoneTint);
        const span = 0.34 * 2 * Math.max(p.sx, p.sz);
        if (span > 0.45) {
          this.colliders.push({ x: p.x, z: p.z, radius: 0.34 * Math.max(p.sx, p.sz) * 0.85, tag: 'shore-stone' });
        }
      }
      stones.instanceMatrix.needsUpdate = true;
      if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    }
  }

  private buildBridges(): void { buildBridges.call(this as unknown as WorldBuilderThis); }

  private zoneExitAngles(zone: ZoneDef): number[] { return zoneExitAngles.call(this as unknown as WorldBuilderThis, zone); }

  private buildCliffs(): void { buildCliffs.call(this as unknown as WorldBuilderThis); }

  private buildStrip(samples: Array<{ x: number; z: number }>, width: number, y: number, paletteHex: number[], name: string, seedSalt: number, jitter = 0.16, material?: THREE.Material, uvDiv = 4.5, feather = 0): void { buildStrip.call(this as unknown as WorldBuilderThis, samples, width, y, paletteHex, name, seedSalt, jitter, material, uvDiv, feather); }

  private buildRoads(): void { buildRoads.call(this as unknown as WorldBuilderThis); }

  /** Merges every ground overlay, road strip or foam mesh that shares one material. */
  private mergeMaterialMeshes(material: THREE.Material, name: string, keepColor = true, renderOrder = 0): void {
    const pieces: THREE.Mesh[] = [];
    for (const child of this.globalProps.children) {
      if (child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh) && child.material === material) pieces.push(child);
    }
    if (pieces.length < 2) return;
    const geometries: THREE.BufferGeometry[] = [];
    for (const mesh of pieces) {
      mesh.updateMatrix();
      const source = mesh.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      for (const key of Object.keys(geometry.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(keepColor && key === 'color')) geometry.deleteAttribute(key);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      geometry.applyMatrix4(mesh.matrix);
      geometries.push(geometry);
    }
    const mergedGeometry = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    for (const mesh of pieces) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    if (!mergedGeometry) return;
    const merged = new THREE.Mesh(mergedGeometry, material);
    merged.name = name;
    merged.receiveShadow = true;
    merged.castShadow = false;
    merged.renderOrder = renderOrder;
    this.globalProps.add(merged);
  }

  /**
   * Stone floor aprons in front of each doorway at APRON_Y (0.058). They share
   * the plaza's exact cobble material and world-scale UVs (x/4.5, z/4.5, 8x8).
   */
  private buildBuildingFloors(): void {
    interface ApronItem { x: number; z: number; rot: number; w: number; d: number }
    const dummy = new THREE.Object3D();
    // Shared enterable doorway apron: 2.5 units inward beneath the threshold
    // and interior floor, 3.0 units outward into the plaza / road (5.5 total).
    const APRON_INWARD = 2.5;
    const APRON_OUTWARD = 3.0;
    const APRON_WIDTH = 3.8;
    const enterableItems: ApronItem[] = [];
    const addEnterableApron = (x: number, z: number, rot: number, depth: number): void => {
      const innerLocalZ = depth / 2 - APRON_INWARD;
      const outerLocalZ = depth / 2 + APRON_OUTWARD;
      const localZ = (innerLocalZ + outerLocalZ) / 2;
      enterableItems.push({
        x: x + localZ * Math.sin(rot),
        z: z + localZ * Math.cos(rot),
        rot,
        w: APRON_WIDTH,
        d: outerLocalZ - innerLocalZ,
      });
    };
    for (const b of VILLAGE_BUILDINGS) {
      if (!b.enterable) continue;
      const rot = Math.atan2(VILLAGE_CENTER.x - b.x, VILLAGE_CENTER.z - b.z);
      addEnterableApron(b.x, b.z, rot, b.depth ?? 12);
    }
    const factionBatches: Array<{ name: string; item: ApronItem }> = [];
    for (const b of FACTION_BUILDINGS) {
      if (b.enterable) addEnterableApron(b.x, b.z, b.rotation, b.depth ?? 12);
    }
    // Flat cobble courtyard between the Forge Hall and the Vault Bank, holding the
    // off-road vendor stall and the settlement campfire square.
    factionBatches.push({
      name: 'BuildingFloorAprons-DwarfCourtyard',
      item: { x: DWARF_COURTYARD.x, z: DWARF_COURTYARD.z, rot: 0, w: DWARF_COURTYARD.width, d: DWARF_COURTYARD.depth },
    });
    const villageItems = enterableItems;
    if (villageItems.length === 0 && factionBatches.length === 0) return;
    const makeApronGeometry = (width: number, depth: number): THREE.PlaneGeometry => {
      const geometry = new THREE.PlaneGeometry(width, depth);
      geometry.rotateX(-Math.PI / 2);
      const pos = geometry.getAttribute('position');
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / PLAZA_COBBLE_UV_DIV, pos.getZ(i) / PLAZA_COBBLE_UV_DIV);
      }
      uv.needsUpdate = true;
      // White vertex tint so instance colors multiply exactly like plaza tones.
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3));
      return geometry;
    };
    const apronColor = new THREE.Color(PLAZA_COBBLE_COLORS[0]);
    const addBatch = (name: string, items: ApronItem[]): void => {
      if (items.length === 0) return;
      const geometry = makeApronGeometry(items[0].w, items[0].d);
      const mesh = new THREE.InstancedMesh(geometry, this.floorOverlayMat, items.length);
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = -3;
      items.forEach((item, index) => {
        dummy.position.set(item.x, APRON_Y, item.z);
        dummy.rotation.set(0, item.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, apronColor);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.globalProps.add(mesh);
    };
    addBatch('BuildingFloorAprons', villageItems);
    for (const batch of factionBatches) addBatch(batch.name, [batch.item]);
  }

  /** Lightweight blob contact shadows for trees, rocks and static NPCs. */
  /** One additive Points draw for warm lantern, window, campfire and forge halos. */
  private buildWarmHalos(): void {
    const spots: Array<{ x: number; y: number; z: number; size: number }> = [];
    for (const lamp of villageStreetLampSpots()) {
      spots.push({ x: lamp.x, y: 2.55, z: lamp.z, size: 2.7 });
    }
    spots.push({ x: CAMPFIRE.x, y: 0.95, z: CAMPFIRE.z, size: 3.0 });
    for (const b of VILLAGE_BUILDINGS) {
      spots.push({ x: b.x, y: 1.85, z: b.z, size: 3.2 });
      spots.push({ x: b.x + 1.6, y: 1.55, z: b.z + 1.6, size: 2.4 });
    }
    for (const b of FACTION_BUILDINGS) {
      spots.push({ x: b.x, y: 2.0, z: b.z, size: 3.0 });
    }
    const positions = new Float32Array(spots.length * 3);
    const sizes = new Float32Array(spots.length);
    spots.forEach((s, i) => {
      positions[i * 3] = s.x;
      positions[i * 3 + 1] = s.y;
      positions[i * 3 + 2] = s.z;
      sizes[i] = s.size;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,224,150,1)');
      g.addColorStop(0.28, 'rgba(255,176,84,0.62)');
      g.addColorStop(0.65, 'rgba(255,132,40,0.18)');
      g.addColorStop(1, 'rgba(255,110,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('haloSize', new THREE.BufferAttribute(sizes, 1));
    const material = new THREE.PointsMaterial({
      map: tex,
      color: 0xffd9a0,
      size: 2.8,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float haloSize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * haloSize;');
    };
    material.customProgramCacheKey = () => 'wayward-warm-halo-v1';
    const points = new THREE.Points(geometry, material);
    points.name = 'WarmHalos';
    points.frustumCulled = false;
    points.renderOrder = 5;
    this.globalProps.add(points);
  }

  private buildContactShadows(): void {
    const mesh = new THREE.InstancedMesh(getBlobShadowGeometry(), getBlobShadowMaterial(), CONTACT_SHADOW_CAPACITY);
    mesh.name = 'ContactShadows';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    this.contactShadowMesh = mesh;
    this.globalProps.add(mesh);
  }

  /**
   * Refills the single pooled contact-shadow InstancedMesh every frame with the
   * player, NPCs, animals, enemies, bosses, trees and nearby rocks. Discs sit
   * just above the terrain surface and use polygon offset.
   */
  updateContactShadowPool(
    px: number,
    pz: number,
    extras?: Array<{ x: number; z: number; diameter: number }>,
  ): void {
    const mesh = this.contactShadowMesh;
    if (!mesh) return;
    const items = this.contactShadowEmitters;
    items.length = 0;
    const push = (x: number, z: number, diameter: number): void => {
      if (items.length >= CONTACT_SHADOW_CAPACITY) return;
      const dx = x - px;
      const dz = z - pz;
      if (dx * dx + dz * dz > CONTACT_SHADOW_RANGE_SQ) return;
      items.push({ x, z, diameter });
    };
    for (const node of this.trees) {
      const kindFactor = node.treeKind === 'oak' || node.treeKind === 'magic' ? 3.5 : node.treeKind === 'willow' ? 3.4 : node.treeKind === 'yew' ? 2.5 : 2.9;
      push(node.x, node.z, kindFactor * node.scale * (node.depleted ? 0.4 : 1));
    }
    for (const node of this.rocks) {
      push(node.x, node.z, Math.max(3.0, node.radius * 4.3) * node.scale * (node.depleted ? 0.55 : 1));
    }
    for (const npc of NAMED_NPCS) {
      if (npc.station === 'tech_vendor') continue;
      const st = STATION_BY_ID.get(npc.station);
      if (st) push(st.x, st.z, npc.station === 'quartermaster' ? 1.35 : 1.2);
    }
    for (const animal of this.herd.animals) {
      if (!animal.alive) continue;
      push(animal.x, animal.z, animal.kind === 'cow' ? 1.55 * animal.scale : 0.8 * animal.scale);
    }
    for (const animal of this.wildlife.animals) {
      if (!animal.alive) continue;
      // Deer contact-shadow disc radius ~0.85 (diameter 1.7).
      push(animal.x, animal.z, animal.kind === 'deer' ? 1.7 : 0.98);
    }
    for (const sheep of sunvaleSheepList()) {
      if (sheep.alive) push(sheep.x, sheep.z, 0.95);
    }
    for (const enemy of this.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      push(enemy.root.position.x, enemy.root.position.z, enemy.kind === 'spider' ? 1.85 : enemy.kind === 'rockCrab' ? 1.7 : 1.35);
    }
    for (const boss of this.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      push(boss.root.position.x, boss.root.position.z, Math.max(2.3, boss.bodyRadius * 3.0));
    }
    if (extras) {
      for (const e of extras) push(e.x, e.z, e.diameter);
    }
    const dummy = this.instDummy;
    const count = Math.min(items.length, CONTACT_SHADOW_CAPACITY);
    for (let i = 0; i < count; i++) {
      const item = items[i];
      const y = terrainSurfaceY(item.x, item.z) + 0.025;
      dummy.position.set(item.x, y, item.z);
      dummy.rotation.set(0, (item.x * 1.7 + item.z * 0.9) % Math.PI, 0);
      dummy.scale.set(item.diameter, 1, item.diameter * 0.94);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  private buildCobblePlaza(): void { buildCobblePlaza.call(this as unknown as WorldBuilderThis); }

  private clusterCenter(zone: ZoneDef): { x: number; z: number } { return clusterCenter.call(this as unknown as WorldBuilderThis, zone); }

  private distanceToAnyRoad(x: number, z: number): number { return distanceToAnyRoad.call(this as unknown as WorldBuilderThis, x, z); }

  /** Building interior id when a point is inside an enterable footprint. */
  private interiorBuildingAt(x: number, z: number): string | null {
    for (const roof of this.enterableRoofs) {
      const dx = x - roof.x;
      const dz = z - roof.z;
      const cos = Math.cos(roof.rotation);
      const sin = Math.sin(roof.rotation);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= roof.halfW - 0.35 && Math.abs(lz) <= roof.halfD - 0.35) return roof.id;
    }
    return null;
  }

  /**
   * 2D line-of-sight check used by combat and enemy aggro. Blocks attacks or
   * aggro when the segment crosses a solid building wall collider (doorway gaps
   * are separate open segments) or when one actor is inside a building and the
   * other is outside.
   */
  hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    const insideA = this.interiorBuildingAt(ax, az);
    const insideB = this.interiorBuildingAt(bx, bz);
    if (insideA && insideB) return insideA === insideB;
    if (insideA || insideB) return false;
    for (const collider of this.colliders) {
      const tag = collider.tag ?? '';
      if (!tag.startsWith('building-') || !tag.endsWith('-wall')) continue;
      if (collider.x2 === undefined || collider.z2 === undefined) continue;
      const rx = bx - ax;
      const rz = bz - az;
      const sx = collider.x2 - collider.x;
      const sz = collider.z2 - collider.z;
      const denom = rx * sz - rz * sx;
      if (Math.abs(denom) < 1e-7) continue;
      const qx = collider.x - ax;
      const qz = collider.z - az;
      const t = (qx * sz - qz * sx) / denom;
      const u = (qx * rz - qz * rx) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return false;
    }
    return true;
  }

  /** Nearest point along a blocked segment where it meets a building wall. */
  lineOfSightBlockPoint(ax: number, az: number, bx: number, bz: number): { x: number; z: number; t: number } {
    let bestT = 1;
    const rx = bx - ax;
    const rz = bz - az;
    for (const collider of this.colliders) {
      const tag = collider.tag ?? '';
      if (!tag.startsWith('building-') || !tag.endsWith('-wall')) continue;
      if (collider.x2 === undefined || collider.z2 === undefined) continue;
      const sx = collider.x2 - collider.x;
      const sz = collider.z2 - collider.z;
      const denom = rx * sz - rz * sx;
      if (Math.abs(denom) < 1e-7) continue;
      const qx = collider.x - ax;
      const qz = collider.z - az;
      const t = (qx * sz - qz * sx) / denom;
      const u = (qx * rz - qz * rx) / denom;
      if (t >= 0 && t <= bestT && u >= 0 && u <= 1) bestT = t;
    }
    return { x: ax + rx * bestT, z: az + rz * bestT, t: bestT };
  }

  /** Global placement guard: keeps tents, camp props and treehouses clear of roads and water. */
  private roadSafePoint(x: number, z: number, pad = 6.0, minWater = 3.5): { x: number; z: number } {
    if (this.distanceToAnyRoad(x, z) >= pad && distanceToWater(x, z) >= minWater) return { x, z };
    for (let radius = 1; radius <= 16; radius += 0.75) {
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * TAU;
        const nx = x + Math.cos(angle) * radius;
        const nz = z + Math.sin(angle) * radius;
        if (Math.abs(nx) > 174 || Math.abs(nz) > 174) continue;
        if (this.distanceToAnyRoad(nx, nz) < pad) continue;
        if (distanceToWater(nx, nz) < minWater) continue;
        return { x: nx, z: nz };
      }
    }
    return { x, z };
  }

  // ---------------------------------------------------------------------------
  // Grass, wildflowers, village, campfire and stations
  // ---------------------------------------------------------------------------

  private buildGrassAndFlowers(): void { buildGrassAndFlowers.call(this as unknown as WorldBuilderThis); }

  private buildVillage(): void {
    this.buildCampfire();
    this.buildVillageWell();
    for (const building of VILLAGE_BUILDINGS) this.buildHouse(building);
    this.buildFurnaceProp();
    this.buildAnvilProp();
    this.buildHearthProp();
    this.buildAlchemyProp();
    this.buildStoreProp();
    this.buildQuestGiverProp();
    this.buildNamedNpcProp('garrick');
    this.buildNamedNpcProp('roland');
    this.buildBountyBoardProp();
    this.buildMasteryStallProp();
    this.buildVillageLamps();

    // Village colliders (faction stations add their own in buildFactionVillages).
    for (const station of STATIONS) {
      if (!VILLAGE_STATION_IDS.has(station.id)) continue;
      this.colliders.push({
        x: station.x,
        z: station.z,
        radius: station.radius,
        tag: station.id === 'campfire' ? 'campfire' : `station-${station.id}`,
      });
    }
    for (const building of VILLAGE_BUILDINGS) {
      // Walk-in buildings use wall-segment colliders with an open doorway instead.
      if (building.enterable) continue;
      this.colliders.push({ x: building.x, z: building.z, radius: building.radius, tag: `building-${building.id}` });
    }
    for (const angle of [2.55, 3.95, 5.45]) {
      this.colliders.push({
        x: CAMPFIRE.x + Math.cos(angle) * 2.78,
        z: CAMPFIRE.z + Math.sin(angle) * 2.78,
        radius: 0.62,
        tag: 'fire-seat',
      });
    }
  }

  private buildCampfire(): void { buildCampfire.call(this as unknown as WorldBuilderThis); }

  private buildVillageWell(): void { buildVillageWell.call(this as unknown as WorldBuilderThis); }

  private buildHouse(building: BuildingDef): void { buildHouse.call(this as unknown as WorldBuilderThis, building); }

  private buildFurnaceProp(): void { buildFurnaceProp.call(this as unknown as WorldBuilderThis); }

  private buildAnvilProp(st: (typeof STATIONS)[number] = STATION_BY_ID.get('anvil')!): void { buildAnvilProp.call(this as unknown as WorldBuilderThis, st); }

  private buildHearthProp(): void { buildHearthProp.call(this as unknown as WorldBuilderThis); }

  private buildAlchemyProp(): void { buildAlchemyProp.call(this as unknown as WorldBuilderThis); }


  private buildQuestGiverProp(): void { buildQuestGiverProp.call(this as unknown as WorldBuilderThis); }

  private buildNamedNpcProp(stationId: string): void { buildNamedNpcProp.call(this as unknown as WorldBuilderThis, stationId); }

  private buildStoreProp(): void { buildStoreProp.call(this as unknown as WorldBuilderThis); }

  private buildBountyBoardProp(): void { buildBountyBoardProp.call(this as unknown as WorldBuilderThis); }
  private buildMasteryStallProp(): void { buildMasteryStallProp.call(this as unknown as WorldBuilderThis); }

  private buildFence(x1: number, z1: number, x2: number, z2: number, force = false): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    if (length < 1.4) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    // Pasture perimeter panels are explicit anchors and bypass the prop clearance.
    if (!force) {
      if (distanceToWater(cx, cz) < 5.0 || distanceToWater(x1, z1) < 5.0 || distanceToWater(x2, z2) < 5.0) return;
      if (isOnBridge(cx, cz, 4.0) || isOnBridge(x1, z1, 4.0) || isOnBridge(x2, z2, 4.0)) return;
      if (this.distanceToAnyRoad(cx, cz) < 2.25 + 4.0) return;
    }
    this.fenceRuns.push({ x1, z1, x2, z2 });
    const rotY = Math.atan2(dx, dz);
    const bucket = this.fenceBuckets[this.chunkIndexAt(cx, cz)];
    const dummy = this.instDummy;
    const posts = Math.max(2, Math.round(length / 3.5) + 1);
    for (let i = 0; i < posts; i++) {
      const localZ = -length / 2 + (i / (posts - 1)) * length;
      const wx = cx + Math.sin(rotY) * localZ;
      const wz = cz + Math.cos(rotY) * localZ;
      dummy.position.set(wx, 0.52, wz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bucket.posts.push(dummy.matrix.clone());
      dummy.position.set(wx, 1.1, wz);
      dummy.updateMatrix();
      bucket.caps.push(dummy.matrix.clone());
    }
    for (const y of [0.42, 0.78]) {
      dummy.position.set(cx, y, cz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, length);
      dummy.updateMatrix();
      bucket.rails.push(dummy.matrix.clone());
    }
  }

  private finalizeFences(): void {
    // Asset-First: tile the loaded KayKit wooden fence GLB along every run.
    const fenceGeo = bakedPropGeometry('prop.kaykitFence', {
      height: 1.18,
      uniformTint: 0x9a7448,
      tintStrength: 0.65,
      maxTriangles: 560,
    });
    if (fenceGeo && this.fenceRuns.length > 0) {
      fenceGeo.computeBoundingBox();
      const first = fenceGeo.boundingBox!;
      if (first.max.z - first.min.z > first.max.x - first.min.x) fenceGeo.rotateY(Math.PI / 2);
      fenceGeo.computeBoundingBox();
      const box = fenceGeo.boundingBox!;
      const nativeLen = Math.max(0.1, box.max.x - box.min.x);
      const targetLen = 2.0;
      const matrices: THREE.Matrix4[] = [];
      const dummy = this.instDummy;
      for (const run of this.fenceRuns) {
        const dx = run.x2 - run.x1;
        const dz = run.z2 - run.z1;
        const length = Math.hypot(dx, dz);
        if (length < 0.4) continue;
        const panels = Math.max(1, Math.round(length / targetLen));
        const panelLen = length / panels;
        const rotY = Math.atan2(-dz, dx);
        for (let i = 0; i < panels; i++) {
          const t = (i + 0.5) / panels;
          dummy.position.set(run.x1 + dx * t, 0, run.z1 + dz * t);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(panelLen / nativeLen, 1, 1);
          dummy.updateMatrix();
          matrices.push(dummy.matrix.clone());
        }
      }
      if (matrices.length > 0) {
        this.instancedBatches.create('fence:panels:all', {
          parent: this.globalProps,
          geometry: fenceGeo,
          material: paintedPropMaterial(),
          items: matrices.map((matrix) => ({ matrix })),
          name: 'FencePanels',
          castShadow: true,
          receiveShadow: true,
          frustumCulled: false,
        });
        return;
      }
    }
    const rawPost = new THREE.CylinderGeometry(0.09, 0.11, 1.05, 3, 1, true);
    const rawCap = new THREE.ConeGeometry(0.11, 0.2, 4);
    rawCap.translate(0, 0.58, 0);
    const tint = (geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
      const flat = geo.index ? geo.toNonIndexed() : geo;
      const col = new THREE.Color(hex);
      const count = flat.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return flat;
    };
    const postGeo = mergeGeometries([
      tint(rawPost, this.shared.logMat.color.getHex()),
      tint(rawCap, this.shared.stumpTopMat.color.getHex()),
    ], false) ?? rawPost;
    const railGeo = new THREE.BoxGeometry(0.09, 0.09, 1);
    const posts: THREE.Matrix4[] = [];
    const caps: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    for (const bucket of this.fenceBuckets) {
      posts.push(...bucket.posts);
      caps.push(...bucket.caps);
      rails.push(...bucket.rails);
    }
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], name: string): void => {
      if (matrices.length === 0) return;
      this.instancedBatches.create(`fence:${name}:all`, {
        parent: this.globalProps,
        geometry: geo,
        material: mat,
        items: matrices.map((matrix) => ({ matrix })),
        name,
        castShadow: false,
        receiveShadow: true,
        frustumCulled: false,
      });
    };
    void caps;
    // Wood-textured fence posts (vertex tints preserve the log/cap colours).
    const fencePostMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: this.shared.logMat.map,
      flatShading: true,
    });
    make(postGeo, fencePostMat, posts, 'FencePosts');
    make(railGeo, this.shared.plankMats[1], rails, 'FenceRails');
  }

  private buildVillageFences(): void {
    // Fence lines flank the four main roads as they leave the village.
    const mainRoadIds = ['village-woods', 'village-north', 'village-quarry', 'village-south'];
    for (const roadId of mainRoadIds) {
      const r = ROADS.findIndex((road) => road.id === roadId);
      if (r < 0) continue;
      const samples = this.roadSamples[r];
      const offsets: number[] = [];
      for (let i = 1; i < samples.length - 1; i++) {
        const dist = Math.hypot(samples[i].x - VILLAGE_CENTER.x, samples[i].z - VILLAGE_CENTER.z);
        if (dist < 23 || dist > 32) continue;
        if (distanceToWater(samples[i].x, samples[i].z) < 7) continue;
        if (isOnBridge(samples[i].x, samples[i].z, 4)) continue;
        offsets.push(i);
      }
      if (offsets.length < 2) continue;
      const first = offsets[0];
      const last = offsets[offsets.length - 1];
      for (const side of [-1, 1]) {
        const pts: Array<{ x: number; z: number }> = [];
        for (const idx of [first, last]) {
          const p = samples[idx];
          const prev = samples[Math.max(0, idx - 1)];
          const next = samples[Math.min(samples.length - 1, idx + 1)];
          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
          const nx = -tz;
          const nz = tx;
          const off = ROADS[r].halfWidth + 1.3;
          pts.push({ x: p.x + nx * off * side, z: p.z + nz * off * side });
        }
        const p0 = pts[0];
        const p1 = pts[1];
        const pMid = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
        if (
          distanceToWater(p0.x, p0.z) < 5.0 ||
          distanceToWater(p1.x, p1.z) < 5.0 ||
          distanceToWater(pMid.x, pMid.z) < 5.0
        ) continue;
        if (isOnBridge(p0.x, p0.z, 2) || isOnBridge(p1.x, p1.z, 2)) continue;
        // Split the fence so it reads as two panels with a small gap.
        const mid = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
        const d1 = { x: mid.x - p0.x, z: mid.z - p0.z };
        const d2 = { x: p1.x - mid.x, z: p1.z - mid.z };
        const panels: Array<[number, number, number, number]> = [
          [p0.x, p0.z, p0.x + d1.x * 0.44, p0.z + d1.z * 0.44],
          [mid.x + d2.x * 0.06, mid.z + d2.z * 0.06, mid.x + d2.x * 0.5, mid.z + d2.z * 0.5],
        ];
        for (const [x1, z1, x2, z2] of panels) {
          this.buildFence(x1, z1, x2, z2);
          const len = Math.hypot(x2 - x1, z2 - z1);
          const parts = Math.max(1, Math.ceil(len / 1.8));
          for (let k = 0; k < parts; k++) {
            const t0 = k / parts;
            const t1 = (k + 1) / parts;
            this.colliders.push({
              x: x1 + (x2 - x1) * t0,
              z: z1 + (z2 - z1) * t0,
              x2: x1 + (x2 - x1) * t1,
              z2: z1 + (z2 - z1) * t1,
              radius: 0.22,
              tag: 'village-fence',
            });
          }
        }
      }
    }
    // Transition trails between the regions get single-sided wooden fences.
    const trailIds = ['goblin-road', 'village-pond'];
    for (const id of trailIds) {
      const index = ROADS.findIndex((road) => road.id === id);
      if (index < 0) continue;
      const samples = this.roadSamples[index];
      const side = id === 'goblin-road' ? 1 : -1;
      const off = ROADS[index].halfWidth + 1.0;
      const points: Array<{ x: number; z: number }> = [];
      const from = Math.floor(samples.length * 0.18);
      const to = Math.floor(samples.length * 0.72);
      for (let i = from; i < to; i += 3) {
        const p = samples[i];
        const prev = samples[Math.max(0, i - 1)];
        const next = samples[Math.min(samples.length - 1, i + 1)];
        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        points.push({ x: p.x - tz * off * side, z: p.z + tx * off * side });
      }
      for (let i = 0; i + 1 < points.length; i += 2) {
        if (i % 6 >= 4) continue; // leave field gaps
        const a = points[i];
        const b = points[Math.min(points.length - 1, i + 1)];
        if (Math.abs(a.x) > MAP_HALF - 4 || Math.abs(a.z) > MAP_HALF - 4) continue;
        if (Math.abs(b.x) > MAP_HALF - 4 || Math.abs(b.z) > MAP_HALF - 4) continue;
        this.buildFence(a.x, a.z, b.x, b.z);
      }
    }
    this.finalizeFences();
  }

  /** Stone ruins in the open land between the villages. */
  private buildRuins(): void {
    const stoneMap = getPbrTexture('brokenBrick') ?? this.shared.stoneMats[0].map;
    const mossMap = getPbrTexture('mossyBrick') ?? stoneMap;
    const stone = gameMaterial(0x78828f, { map: stoneMap, roughness: 0.88, metalness: 0.05 });
    const moss = gameMaterial(0x64748b, { map: mossMap, roughness: 0.88, metalness: 0.05 });
    const sites: Array<[number, number, number]> = [
      [-58, 14, -0.7],
      // Shifted 7.0 units north-west off the East dirt road (roadDistance 6.15).
      [63.25, 38.85, 1.1],
      [-78, -40, -0.3],
      [36, -50, 0.9],
    ];
    for (const [cx, cz, rot] of sites) {
      // Global road clearance for all stone ruins, plus a strict 15-unit Sunvale crop-garden exclusion.
      if (this.distanceToAnyRoad(cx, cz) < 6.0) continue;
      if (Math.hypot(cx - SUNVALE.wheatField.x, cz - SUNVALE.wheatField.z) < 15.0) continue;
      const group = new THREE.Group();
      group.position.set(cx, 0, cz);
      group.rotation.y = rot;
      const addBlock = (w: number, h: number, d: number, x: number, y: number, z: number, mat = stone, tilt = 0): void => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z);
        mesh.rotation.z = tilt;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        group.add(mesh);
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const wx = cx + x * cosR + z * sinR;
        const wz = cz - x * sinR + z * cosR;
        this.colliders.push({ x: wx, z: wz, radius: Math.max(w, d) / 2 * 0.85, tag: 'ruin-block' });
      };
      // Broken back wall and two side stubs.
      addBlock(4.6, 2.2, 0.55, 0, 1.1, -2.1);
      addBlock(1.4, 1.7, 0.6, -2.0, 1.7, -2.1);
      addBlock(0.55, 2.0, 2.3, -2.2, 1.0, -0.8);
      addBlock(0.55, 1.2, 1.1, 2.2, 0.6, -1.3);
      // Fallen stones and a mossy plinth.
      addBlock(1.5, 0.55, 0.8, 0.9, 0.28, 0.6, stone, 0.22);
      addBlock(1.0, 0.45, 0.7, -0.8, 0.23, 1.0, moss);
      addBlock(1.9, 0.4, 1.5, 0.2, 0.2, -0.6, moss);
      // A single surviving pillar.
      addBlock(0.7, 2.8, 0.7, 2.0, 1.4, 0.4);
      addBlock(0.9, 0.35, 0.9, 2.0, 2.95, 0.4, moss);
      this.root.add(group);
      this.colliders.push({ x: cx, z: cz - 2.1, radius: 1.9, tag: 'ruin' });
      this.colliders.push({ x: cx, z: cz + 0.4, radius: 0.6, tag: 'ruin' });
    }

    // Central northern crossroads: weathered Stone Ruins with a glowing Prayer Altar.
    const altar = STATION_BY_ID.get('altar');
    if (altar) this.buildPrayerAltar(altar.x, altar.z);
    this.buildOldWatchtowerRuins();
  }

  /** Clean carved limestone Prayer Altar: circular dais, rune-trimmed table, two columns. */
  private buildPrayerAltar(ax: number, az: number): void {
    const stoneMap = this.shared.stoneMats[0].map;
    const stone = gameMaterial(0xb9b2a0, { map: stoneMap, roughness: 0.9 });
    const pale = gameMaterial(0xd0c9b5, { map: stoneMap, roughness: 0.88 });
    const dark = gameMaterial(0x817b6d, { map: stoneMap, roughness: 0.94 });
    const rune = gameMaterial(0x38bdf8, { emissive: 0x0e7fb5, emissiveIntensity: 1.1, roughness: 0.3 });
    const gold = gameMaterial(0xf4c95a, { roughness: 0.35, metalness: 0.55, emissive: 0xc98a1f, emissiveIntensity: 0.85 });
    const group = new THREE.Group();
    group.name = 'PrayerAltar'; group.position.set(ax, 0, az); this.root.add(group);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.receiveShadow = true; group.add(mesh); return mesh;
    };
    const plaza = add(new THREE.CircleGeometry(7.5, 36), gameMaterial(0x9c9688, { map: stoneMap, ...GROUND_OVERLAY_OFFSET }), 0, ROAD_Y + 0.011, 0, -Math.PI / 2);
    plaza.renderOrder = -2;
    // Flat circular dais radius 3.2, height 0.22.
    add(new THREE.CylinderGeometry(3.2, 3.2, 0.22, 24), pale, 0, 0.11, 0);
    // Single carved rectangular altar table 2.2 x 1.2 x 1.1 with recessed cyan rune trim.
    add(new THREE.BoxGeometry(2.2, 1.1, 1.2), stone, 0, 0.77, 0);
    add(new THREE.BoxGeometry(2.3, 0.14, 1.3), pale, 0, 1.39, 0);
    add(new THREE.BoxGeometry(1.78, 0.16, 0.8), dark, 0, 1.17, 0.2);
    add(new THREE.BoxGeometry(1.68, 0.09, 0.7), rune, 0, 1.2, 0.212);
    add(new THREE.BoxGeometry(1.9, 0.07, 0.1), rune, 0, 0.7, 0.61);
    add(new THREE.BoxGeometry(0.1, 0.07, 0.95), rune, 1.11, 0.7, 0);
    add(new THREE.BoxGeometry(0.1, 0.07, 0.95), rune, -1.11, 0.7, 0);
    // Floating golden/cyan star emblem above the table.
    const star = add(new THREE.OctahedronGeometry(0.36, 0), gold, 0, 2.3, 0); star.scale.set(0.8, 1.35, 0.8);
    const halo = add(new THREE.RingGeometry(0.52, 0.66, 24), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.65, toneMapped: false, fog: false, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 2.3, 0, -Math.PI / 2);
    halo.renderOrder = 5; void star;
    // Two neat flanking stone columns.
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.72, 0.28, 0.72), dark, side * 2.15, 0.36, 0);
      add(new THREE.CylinderGeometry(0.26, 0.3, 2.6, 10), pale, side * 2.15, 1.8, 0);
      add(new THREE.BoxGeometry(0.78, 0.24, 0.78), stone, side * 2.15, 3.22, 0);
      this.colliders.push({ x: ax + side * 2.15, z: az, radius: 0.52, tag: 'altar-column' });
    }
    this.colliders.push({ x: ax, z: az, radius: 1.2, tag: 'altar' });
  }

  /** Old Watchtower Ruins at (8,-125): overlook tower, courtyard, chest and brazier. */
  private buildOldWatchtowerRuins(): void {
    const tx = 8;
    const tz = -125;
    const stoneMap = getPbrTexture('brokenBrick') ?? this.shared.stoneMats[0].map;
    const mossMap = getPbrTexture('mossyBrick') ?? stoneMap;
    // Lightened weathered grey-stone tint (#a3adb8) so the tower reads clearly.
    const stoneTint = 0xa3adb8;
    const limestone = gameMaterial(stoneTint, { map: stoneMap, roughness: 0.88, metalness: 0.05 });
    const darkStone = gameMaterial(0x96a2ae, { map: stoneMap, roughness: 0.88, metalness: 0.05 });
    const moss = gameMaterial(stoneTint, { map: mossMap, roughness: 0.88, metalness: 0.05 });
    const group = new THREE.Group();
    group.name = 'OldWatchtowerRuins';
    group.position.set(tx, 0, tz);
    this.root.add(group);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.receiveShadow = true; group.add(mesh); return mesh;
    };
    // Circular mossy cobblestone courtyard radius 8.5.
    const court = add(new THREE.CircleGeometry(8.5, 32), moss, 0, ROAD_Y + 0.012, 0, 0);
    court.rotation.x = -Math.PI / 2; court.renderOrder = -2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      add(new THREE.BoxGeometry(2.0, 0.06, 1.1), i % 2 ? limestone : darkStone, Math.cos(a) * 4.9, ROAD_Y + 0.03, Math.sin(a) * 4.9, -a);
    }
    // Octagonal weathered tower base radius 3.8 height 6.5, with arched doorway facing south.
    add(new THREE.CylinderGeometry(3.8, 4.0, 6.5, 8), limestone, 0, 3.25, 0, Math.PI / 8);
    // Doorway arch and dark oak door recessed flush into the front wall (zero gap).
    const doorOak = gameMaterial(0x3a2415, { roughness: 0.84, metalness: 0.02 });
    const doorPlank = gameMaterial(0x27170d, { roughness: 0.9 });
    add(new THREE.BoxGeometry(1.82, 2.68, 0.18), doorOak, 0, 1.34, 3.68);
    for (const px of [-0.46, 0, 0.46]) add(new THREE.BoxGeometry(0.035, 2.56, 0.035), doorPlank, px, 1.34, 3.785);
    add(new THREE.BoxGeometry(1.62, 0.06, 0.04), doorPlank, 0, 2.52, 3.79);
    add(new THREE.BoxGeometry(1.62, 0.06, 0.04), doorPlank, 0, 0.62, 3.79);
    const ring = add(new THREE.TorusGeometry(0.1, 0.025, 6, 12), gameMaterial(0x4b5563, { roughness: 0.4, metalness: 0.75 }), 0.48, 1.32, 3.82);
    void ring;
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.28, 2.78, 0.46), darkStone, side * 1.06, 1.39, 3.66);
      add(new THREE.BoxGeometry(0.38, 0.2, 0.52), limestone, side * 1.06, 2.78, 3.66);
    }
    const arch = add(new THREE.TorusGeometry(1.05, 0.17, 8, 18, Math.PI), darkStone, 0, 2.78, 3.66);
    arch.scale.y = 1.05;
    add(new THREE.BoxGeometry(0.4, 0.34, 0.52), limestone, 0, 3.92, 3.66);
    add(new THREE.BoxGeometry(2.56, 0.16, 0.56), limestone, 0, 0.08, 3.72);
    // Two dark wrought-iron entrance torch stands with amber flames, grounded at y = 0.
    const standIron = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
    const amberFlame = gameMaterial(0xffb347, { emissive: 0xff7a1a, emissiveIntensity: 1.65, roughness: 0.35 });
    const flameCore = gameMaterial(0xffe8a8, { emissive: 0xffc45c, emissiveIntensity: 1.8, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const sx = side * 1.58;
      const sz = 3.96;
      add(new THREE.BoxGeometry(0.38, 0.12, 0.38), standIron, sx, 0.06, sz);
      add(new THREE.BoxGeometry(0.28, 0.08, 0.28), standIron, sx, 0.16, sz);
      add(new THREE.CylinderGeometry(0.05, 0.075, 1.38, 8), standIron, sx, 0.88, sz);
      add(new THREE.TorusGeometry(0.16, 0.025, 5, 10), standIron, sx, 1.45, sz).rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.2, 0.13, 0.2, 8), standIron, sx, 1.56, sz);
      add(new THREE.CylinderGeometry(0.11, 0.08, 0.14, 7), standIron, sx, 1.7, sz);
      const flame = add(new THREE.ConeGeometry(0.17, 0.46, 7), amberFlame, sx, 1.94, sz);
      flame.scale.set(0.9, 1.15, 0.9);
      add(new THREE.ConeGeometry(0.085, 0.26, 6), flameCore, sx, 1.88, sz);
      this.colliders.push({ x: tx + sx, z: tz + sz, radius: 0.26, tag: 'watchtower-torch-stand' });
    }
    // Broken crenellated battlements on top.
    for (let i = 0; i < 8; i++) {
      if (i === 2 || i === 6) continue;
      const a = (i / 8) * TAU + Math.PI / 8;
      const h = 0.7 + (i % 3) * 0.22;
      add(new THREE.BoxGeometry(1.5, h, 0.55), i % 2 ? limestone : moss, Math.cos(a) * 3.65, 6.5 + h * 0.5, Math.sin(a) * 3.65, -a + Math.PI / 2);
    }
    // Lookout platform, interior stairs and loot chest + ancient brazier.
    add(new THREE.CylinderGeometry(3.5, 3.5, 0.25, 8), limestone, 0, 6.6, 0, Math.PI / 8);
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(1.5, 0.28, 0.55), darkStone, 0.5, 0.5 + i * 0.85, 1.8 - i * 0.48);
    const chest = add(new THREE.BoxGeometry(0.95, 0.62, 0.62), gameMaterial(0x7a4a24, { roughness: 0.75 }), 1.2, 6.98, -1.2);
    add(new THREE.BoxGeometry(0.3, 0.2, 0.08), gameMaterial(0xe6c04a, { roughness: 0.35, metalness: 0.6 }), 1.2, 7.05, -0.86);
    void chest;
    const brazier = add(new THREE.CylinderGeometry(0.42, 0.55, 0.85, 8), darkStone, -1.5, 7.06, -0.8);
    void brazier;
    add(new THREE.ConeGeometry(0.34, 0.8, 6), gameMaterial(0x38bdf8, { emissive: 0x0e7fb5, emissiveIntensity: 1.1, roughness: 0.4 }), -1.5, 7.78, -0.8);
    // Surrounding broken wall segments, fallen pillars and short dirt trail spur.
    for (const [wx, wz, ww, wrot] of [[-6, -4, 3.4, 0.5], [6.6, -2.5, 2.8, -0.4], [5.4, 5.6, 2.4, 1.1], [-5.8, 4.8, 3.0, -0.9]] as const) {
      // Center at height/2 so every ruined low wall has box.min.y = 0.
      const wall = add(new THREE.BoxGeometry(ww, 1.25, 0.55), moss, wx, 0.625, wz, wrot);
      wall.geometry.computeBoundingBox();
      this.colliders.push({ x: tx + wx, z: tz + wz, radius: Math.max(ww, 0.55) / 2 * 0.85, tag: 'watchtower-wall' });
    }
    const fallenPillar = add(new THREE.CylinderGeometry(0.32, 0.36, 2.4, 7), limestone, -5.2, 1.2, -1.6, 0.3);
    fallenPillar.rotation.z = 1.32;
    this.colliders.push({ x: tx - 5.2, z: tz - 1.6, radius: 2.4 / 2 * 0.85, tag: 'watchtower-pillar' });
    const spur = add(new THREE.PlaneGeometry(2.6, 9.0), this.roadMat, 0, ROAD_Y + 0.004, -13.2, 0);
    spur.rotation.x = -Math.PI / 2;
    this.colliders.push({ x: tx, z: tz, radius: 3.9, tag: 'watchtower' });
  }

  /** Legacy stacked-brick Prayer Altar (kept only for reference; unused). */
  private buildLegacyPrayerAltar(ax: number, az: number): void {
    const altarMap = this.shared.stoneMats[0].map;
    const texturedStone = (color: number): THREE.MeshLambertMaterial =>
      gameMaterial(color, { map: altarMap });
    const stone = texturedStone(0xa39c8c);
    const darkStone = texturedStone(0x807a70);
    const paleStone = texturedStone(0xc2baa4);
    const moss = texturedStone(0x6f8260);
    const gold = gameMaterial(0xf4c95a, { roughness: 0.35, metalness: 0.55, emissive: 0xc98a1f, emissiveIntensity: 0.9 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.92, toneMapped: false, fog: false });
    const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false, fog: false });
    const group = new THREE.Group();
    group.name = 'PrayerAltarRuins';
    group.position.set(ax, 0, az);
    this.root.add(group);

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      group.add(mesh);
      return mesh;
    };

    // Round stone shrine plaza (radius 7.5) with a raised two-step circular dais.
    const plazaMat = gameMaterial(0x9c9688, { map: altarMap, ...GROUND_OVERLAY_OFFSET });
    const plaza = add(new THREE.CircleGeometry(7.5, 36), plazaMat, 0, ROAD_Y + 0.011, 0, -Math.PI / 2, 0, 0);
    plaza.receiveShadow = true;
    plaza.renderOrder = -2;
    add(new THREE.CylinderGeometry(3.1, 3.4, 0.22, 12), darkStone, 0, 0.11, 0);
    add(new THREE.CylinderGeometry(2.4, 2.65, 0.2, 12), stone, 0, 0.3, 0);
    // Cracked floor slabs around the dais.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      add(new THREE.BoxGeometry(1.15, 0.14, 0.8), i % 2 ? stone : moss, Math.cos(a) * 2.85, 0.07, Math.sin(a) * 2.85, 0, -a + 0.4, 0);
    }
    // Altar table with a gold-trimmed top slab.
    add(new THREE.BoxGeometry(1.9, 0.85, 1.15), darkStone, 0, 0.82, 0);
    add(new THREE.BoxGeometry(2.15, 0.18, 1.35), paleStone, 0, 1.33, 0);
    add(new THREE.BoxGeometry(2.24, 0.07, 1.44), gold, 0, 1.21, 0);
    add(new THREE.BoxGeometry(1.25, 0.3, 0.72), moss, 0, 1.55, 0);
    // Glowing star relic floating over the altar.
    const star = add(new THREE.OctahedronGeometry(0.34, 0), gold, 0, 2.25, 0);
    star.scale.set(0.8, 1.35, 0.8);
    const halo = add(
      new THREE.RingGeometry(0.5, 0.64, 20),
      new THREE.MeshBasicMaterial({ color: 0xffe29a, transparent: true, opacity: 0.55, toneMapped: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
      0, 2.25, 0, -Math.PI / 2, 0, 0,
    );
    halo.renderOrder = 5;

    // Four weathered pillars, two broken, plus fallen blocks.
    const pillars: Array<[number, number, number, boolean]> = [
      [-2.35, -2.05, 3.0, false],
      [2.35, -2.05, 2.1, true],
      [-2.35, 2.05, 2.5, false],
      [2.35, 2.05, 1.1, true],
    ];
    for (const [px, pz, height, broken] of pillars) {
      add(new THREE.BoxGeometry(0.8, 0.3, 0.8), darkStone, px, 0.15, pz);
      add(new THREE.CylinderGeometry(0.3, 0.34, height, 6), paleStone, px, 0.3 + height / 2, pz);
      if (!broken) add(new THREE.BoxGeometry(0.85, 0.26, 0.85), stone, px, 0.3 + height + 0.13, pz);
      else {
        add(new THREE.BoxGeometry(0.78, 0.5, 0.6), moss, px + 0.36, 0.26, pz + 0.55, 0.2, 0.5, 0.12);
        this.colliders.push({ x: ax + px + 0.3, z: az + pz + 0.5, radius: 0.65, tag: 'ruin' });
      }
      this.colliders.push({ x: ax + px, z: az + pz, radius: 0.5, tag: 'ruin' });
    }
    // Broken north wall and arch stubs behind the altar.
    add(new THREE.BoxGeometry(3.6, 1.7, 0.55), stone, 0, 0.85, -3.1);
    add(new THREE.BoxGeometry(1.5, 0.95, 0.6), moss, -1.25, 1.82, -3.1, 0, 0, 0.06);
    add(new THREE.BoxGeometry(1.1, 1.1, 0.6), stone, 1.35, 0.55, -3.1, 0, 0, -0.09);
    add(new THREE.BoxGeometry(1.3, 0.45, 0.8), paleStone, -2.6, 0.23, -0.6, 0.1, 0.45, 0.08);
    add(new THREE.BoxGeometry(1.0, 0.4, 0.7), moss, 2.7, 0.2, 0.3, -0.08, -0.5, 0.12);
    this.colliders.push({ x: ax, z: az - 3.1, radius: 1.85, tag: 'ruin' });
    this.colliders.push({ x: ax - 2.6, z: az - 0.6, radius: 0.65, tag: 'ruin' });
    this.colliders.push({ x: ax + 2.7, z: az + 0.3, radius: 0.55, tag: 'ruin' });
    this.colliders.push({ x: ax, z: az, radius: 1.15, tag: 'altar' });

    // Two flanking carved-stone braziers with glowing cyan rune fire.
    for (const side of [-1, 1]) {
      const bx = side * 1.95;
      const bz = 0.75;
      add(new THREE.CylinderGeometry(0.34, 0.44, 0.8, 8), darkStone, bx, 0.4, bz);
      add(new THREE.CylinderGeometry(0.46, 0.34, 0.24, 8), stone, bx, 0.9, bz);
      add(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 8), flameMat, bx, 1.04, bz).renderOrder = 5;
      const bf = add(new THREE.ConeGeometry(0.22, 0.55, 6), flameMat, bx, 1.34, bz);
      bf.renderOrder = 5;
      add(new THREE.ConeGeometry(0.1, 0.32, 5), flameCoreMat, bx, 1.26, bz).renderOrder = 5;
    }
    // Four pale-blue prayer candles on the altar corners.
    for (const [cx, cz] of [[-0.78, 0.42], [0.78, 0.42], [-0.78, -0.42], [0.78, -0.42]] as Array<[number, number]>) {
      add(new THREE.CylinderGeometry(0.09, 0.11, 0.34, 6), paleStone, cx, 1.6, cz);
      const flame = add(new THREE.ConeGeometry(0.075, 0.24, 5), flameMat, cx, 1.9, cz);
      flame.renderOrder = 5;
      add(new THREE.ConeGeometry(0.04, 0.14, 5), flameCoreMat, cx, 1.89, cz).renderOrder = 5;
    }
    // Second glowing star on a standing stone flanking the path.
    add(new THREE.CylinderGeometry(0.42, 0.52, 1.25, 6), paleStone, -3.0, 0.62, 2.4, 0, 0.2, 0.04);
    add(new THREE.BoxGeometry(0.62, 0.6, 0.2), stone, -1.4, 0.32, 3.0, 0.35, 0.2, 0.1);
    this.colliders.push({ x: ax - 3.0, z: az + 2.4, radius: 0.65, tag: 'ruin' });
    this.colliders.push({ x: ax - 1.4, z: az + 3.0, radius: 0.55, tag: 'ruin' });
  }

  /** Fenced Livestock Pasture with hay bales, trough, open shelter and roaming animals. */
  private buildPasture(): void {
    const { x: cx, z: cz, halfW, halfD } = PASTURE;
    const { minX, maxX, minZ } = { minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD };
    // South fence pulled 8 units north so the east-west dirt road runs cleanly south of it.
    const maxZ = PASTURE_SOUTH_Z;
    const usedHalfD = maxZ - cz;
    const gateHalf = 2.15;
    // Solid continuous capsule segments along every rail; no gaps except the gate.
    const fenceCollider = (x1: number, z1: number, x2: number, z2: number): void => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const parts = Math.max(1, Math.ceil(len / 1.8));
      for (let i = 0; i < parts; i++) {
        const t0 = i / parts;
        const t1 = (i + 1) / parts;
        this.colliders.push({
          x: x1 + (x2 - x1) * t0,
          z: z1 + (z2 - z1) * t0,
          x2: x1 + (x2 - x1) * t1,
          z2: z1 + (z2 - z1) * t1,
          radius: 0.24,
          tag: 'pasture-fence',
        });
      }
    };

    // Fence perimeter with a south-facing gate gap centred on the pasture.
    const sides: Array<[number, number, number, number]> = [
      [minX, minZ, maxX, minZ], // north
      [minX, minZ, minX, maxZ], // west
      [maxX, minZ, maxX, maxZ], // east
      [minX, maxZ, cx - gateHalf, maxZ], // south-west panel
      [cx + gateHalf, maxZ, maxX, maxZ], // south-east panel
    ];
    for (const [x1, z1, x2, z2] of sides) {
      // Force pasture panels so the widened river clearance never drops the SW rail.
      this.buildFence(x1, z1, x2, z2, true);
      fenceCollider(x1, z1, x2, z2);
    }
    // Gate posts with glowing lantern caps; leaves swing fully open (90°).
    const wood = this.shared.barkDark;
    const gold = gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.5, emissive: 0x8a5c12, emissiveIntensity: 0.35 });
    for (const side of [-1, 1]) {
      const gx = cx + side * gateHalf;
      shadowMesh(this.root, new THREE.BoxGeometry(0.32, 2.1, 0.32), wood, gx, 1.05, maxZ);
      shadowMesh(this.root, new THREE.ConeGeometry(0.28, 0.36, 4), this.shared.plankMats[1], gx, 2.28, maxZ).rotation.y = Math.PI / 4;
      shadowMesh(this.root, new THREE.BoxGeometry(0.2, 0.2, 0.2), gold, gx, 2.02, maxZ + 0.22);
      this.colliders.push({ x: gx, z: maxZ, radius: 0.42, tag: 'pasture-gate' });
      // Swung-open wooden gate leaf hinged on each gatepost.
      const hinge = new THREE.Group();
      hinge.position.set(gx, 0, maxZ);
      // Rotate each gate leaf 90 degrees open along the fence line so the
      // 4.0-unit doorway stays completely clear between the two gateposts.
      hinge.rotation.y = -side * 1.57;
      this.root.add(hinge);
      const leafW = gateHalf;
      for (const y of [0.48, 0.92]) {
        shadowMesh(hinge, new THREE.BoxGeometry(0.09, 0.1, leafW), this.shared.plankMats[1], 0, y, -leafW * 0.5);
      }
      for (const oz of [-0.18, -leafW * 0.5, -leafW + 0.18]) {
        shadowMesh(hinge, new THREE.BoxGeometry(0.1, 1.08, 0.1), wood, 0, 0.56, oz);
      }
      shadowMesh(hinge, new THREE.BoxGeometry(0.12, 0.14, leafW + 0.12), this.shared.plankMats[2], 0, 1.04, -leafW * 0.5);
    }
    // Short 3.5-unit dirt threshold from the open gate south to the bridge landing.
    // It stops at the bank and never crosses the river water.
    const padNorth = 13.6;
    const padLen = padNorth - maxZ;
    const gatePad = new THREE.Mesh(new THREE.PlaneGeometry(3.5, padLen), this.roadMat);
    const gatePadUv = gatePad.geometry.getAttribute('uv');
    for (let i = 0; i < gatePadUv.count; i++) {
      gatePadUv.setXY(i, (cx + (gatePadUv.getX(i) - 0.5) * 3.5) * 0.22, (maxZ + padLen / 2 + (gatePadUv.getY(i) - 0.5) * padLen) * 0.22);
    }
    gatePadUv.needsUpdate = true;
    gatePad.rotation.x = -Math.PI / 2;
    gatePad.position.set(cx, ROAD_Y + 0.002, maxZ + padLen / 2);
    gatePad.name = 'PastureGateThreshold';
    gatePad.receiveShadow = true;
    this.root.add(gatePad);

    // Worn meadow patch and dirt trails inside the fence (unlit baked tints).
    const meadowMat = new THREE.MeshBasicMaterial({
      color: 0xdbe6b8,
      map: this.terrainMat.map,
      ...GROUND_OVERLAY_OFFSET,
    });
    const dirtMat = new THREE.MeshBasicMaterial({
      color: 0xd8c8a8,
      map: this.roadMat.map,
      ...GROUND_OVERLAY_OFFSET,
    });
    const patchGeo = new THREE.PlaneGeometry(halfW * 2 - 0.4, usedHalfD * 2 - 0.4);
    const patchUv = patchGeo.getAttribute('uv');
    for (let i = 0; i < patchUv.count; i++) {
      patchUv.setXY(i, (patchUv.getX(i) * (halfW * 2)) / 7, (patchUv.getY(i) * (usedHalfD * 2)) / 7);
    }
    patchUv.needsUpdate = true;
    const patch = new THREE.Mesh(patchGeo, meadowMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(cx, ROAD_Y, (minZ + maxZ) / 2);
    patch.receiveShadow = true;
    patch.name = 'PastureMeadow';
    patch.renderOrder = -2;
    this.root.add(patch);
    for (const [ox, oz, r] of [[-2.4, 1.2, 2.2], [3.2, -1.6, 1.8], [0.2, 3.4, 1.5]] as Array<[number, number, number]>) {
      const worn = new THREE.Mesh(new THREE.CircleGeometry(r, 10), dirtMat);
      worn.rotation.x = -Math.PI / 2;
      worn.rotation.z = ox;
      worn.position.set(cx + ox, ROAD_Y + 0.014, cz + oz);
      worn.receiveShadow = true;
      worn.renderOrder = -2;
      this.root.add(worn);
    }

    // Loaded GLB round hay bales stacked inside the north-west and north-east corners.
    for (const bale of PASTURE_BALES_NORTH) {
      addAssetPropMesh(this.root, 'hayRound', bale.x, bale.lift, bale.z, bale.rot, 1.0);
    }
    const nwBale = PASTURE_BALES_NORTH[0];
    const neBale = PASTURE_BALES_NORTH[3];
    this.colliders.push({ x: nwBale.x, z: nwBale.z + 0.55, radius: 1.25, tag: 'hay-bale' });
    this.colliders.push({ x: neBale.x, z: neBale.z + 0.55, radius: 1.35, tag: 'hay-bale' });

    // Loaded GLB wooden water trough near the centre-north of the field.
    const troughX = PASTURE_MEADOW_TROUGH.x;
    const troughZ = PASTURE_MEADOW_TROUGH.z;
    addAssetPropMesh(this.root, 'woodTrough', troughX, 0.02, troughZ, 0, 1.0);
    this.colliders.push({ x: troughX, z: troughZ, radius: 1.15, tag: 'trough' });

    // Open-sided timber shelter set well inside the north fence.
    const shelterX = PASTURE_SHELTER.x;
    const shelterZ = PASTURE_SHELTER.z;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        shadowMesh(this.root, new THREE.CylinderGeometry(0.09, 0.11, 1.85, 5), this.shared.weatheredTimberMat, shelterX + sx * 1.25, 0.925, shelterZ + sz * 0.85);
      }
    }
    const roof = shadowMesh(this.root, new THREE.BoxGeometry(3.3, 0.16, 2.5), this.shared.roofThatch, shelterX, 1.92, shelterZ);
    roof.rotation.z = 0.07;
    shadowMesh(this.root, new THREE.BoxGeometry(3.1, 0.16, 0.2), this.shared.weatheredTimberMat, shelterX, 1.68, shelterZ - 0.85);
    shadowMesh(this.root, new THREE.BoxGeometry(0.2, 0.16, 2.2), this.shared.weatheredTimberMat, shelterX - 1.2, 1.68, shelterZ);
    shadowMesh(this.root, new THREE.BoxGeometry(0.2, 0.16, 2.2), this.shared.weatheredTimberMat, shelterX + 1.2, 1.68, shelterZ);
    addAssetPropMesh(this.root, 'hayRect', shelterX - 0.5, 0.02, shelterZ, 0.04, 1.5);
    addAssetPropMesh(this.root, 'hayRect', shelterX + 0.52, 0.02, shelterZ, -0.05, 1.5);
  }

  private buildVillageLamps(): void { buildVillageLamps.call(this as unknown as WorldBuilderThis); }

  // ---------------------------------------------------------------------------
  // Archways, biome landmarks and fireflies
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // Fishing spots
  // ---------------------------------------------------------------------------

  /** Wooden fishing docks stay as scenery; fixed fishing-spot nodes are removed. */
  private buildDock(spot: FishingSpotDef): void {
    const placement = dockPlacement(spot);
    if (placement) {
      const root = new THREE.Group();
      root.position.set(spot.x, 0, spot.z);
      root.rotation.y = spot.facing;
      root.name = spot.id;
      this.root.add(root);
      // Start the deck right at the bank and run it out over the water.
      const dock = new THREE.Group();
      dock.name = `${spot.id}-Dock`;
      // Deck top sits at DOCK_Y (0.14); planks are built 0.15 above the group origin.
      dock.position.set(placement.x, DOCK_Y - 0.15, placement.z);
      dock.rotation.y = placement.angle;
      this.root.add(dock);
      const ironMat = gameMaterial(0x3a4148, { roughness: 0.42, metalness: 0.65 });
      // Landward timber ramp slopes from the dry grass bank (1.5+ units inland)
      // up onto the dock deck, with two short pilings bedded into the bank.
      const ramp = shadowMesh(dock, new THREE.BoxGeometry(1.3, 0.07, 1.28), this.shared.weatheredTimberMat, 0.65, 0.05, 0);
      ramp.rotation.z = -0.102;
      for (const rz of [-0.5, 0.5]) {
        shadowMesh(dock, new THREE.BoxGeometry(1.18, 0.09, 0.1), this.shared.logMat, 0.62, 0.015, rz).rotation.z = -0.102;
      }
      for (const pz of [-0.64, 0.64]) {
        shadowMesh(dock, new THREE.CylinderGeometry(0.08, 0.1, 1.15, 5), this.shared.logMat, 0.38, -0.24, pz);
      }
      const dockPosts: Array<[number, number]> = [];
      // Seven planks extend the dock a full 6+ units out over the lake.
      for (let i = 0; i < 7; i++) {
        const px = -0.5 - i * 0.99;
        const plank = shadowMesh(dock, new THREE.BoxGeometry(0.88, 0.1, 1.3), this.shared.weatheredTimberMat, px, 0.1, 0);
        plank.rotation.y = i % 2 ? 0.03 : -0.03;
        // Iron brackets and bolts holding each deck plank to the cross-beams.
        for (const bz of [-0.48, 0.48]) {
          shadowMesh(dock, new THREE.BoxGeometry(0.18, 0.045, 0.24), ironMat, px, 0.172, bz);
          shadowMesh(dock, new THREE.BoxGeometry(0.07, 0.06, 0.07), ironMat, px, 0.195, bz).rotation.y = Math.PI / 4;
        }
      }
      // Cross-beams under the planks plus an iron end bracket.
      for (const bx of [-1.18, -2.46, -3.9, -5.3, -6.3]) {
        shadowMesh(dock, new THREE.BoxGeometry(0.18, 0.15, 1.44), this.shared.logMat, bx, 0.025, 0);
      }
      shadowMesh(dock, new THREE.BoxGeometry(0.16, 0.12, 1.4), this.shared.logMat, -6.72, 0.02, 0);
      shadowMesh(dock, new THREE.BoxGeometry(0.12, 0.18, 0.28), ironMat, -6.66, 0.14, 0);
      const dockCos = Math.cos(dock.rotation.y);
      const dockSin = Math.sin(dock.rotation.y);
      for (const pz of [-0.67, 0.67]) {
        for (const px of [-0.72, -2.05, -3.9, -5.3, -6.35]) {
          shadowMesh(dock, new THREE.CylinderGeometry(0.085, 0.11, 1.25, 5), this.shared.logMat, px, -0.22, pz);
          shadowMesh(dock, new THREE.BoxGeometry(0.24, 0.07, 0.24), ironMat, px, 0.16, pz);
          const postWx = dock.position.x + px * dockCos + pz * dockSin;
          const postWz = dock.position.z - px * dockSin + pz * dockCos;
          // Foam only where the post actually meets the river waterline.
          if (distanceToWater(postWx, postWz) <= 0.6) dockPosts.push([px, pz]);
        }
      }
      // Foam collars around every dock post at the waterline (shared foam material).
      if (this.waterFoamMat && dockPosts.length > 0) {
        const fPos: number[] = [];
        const fUv: number[] = [];
        // Vertices stay in dock-local space (the mesh is a child of the dock
        // group), with the waterline converted to the dock's local height.
        const foamY = LAKE_WATER_Y + 0.006 - dock.position.y;
        for (const [px, pz] of dockPosts) {
          const segs = 8;
          const inner = 0.14;
          const outer = 0.44;
          for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * Math.PI * 2;
            const a1 = ((i + 1) / segs) * Math.PI * 2;
            const ix0 = px + Math.cos(a0) * inner;
            const iz0 = pz + Math.sin(a0) * inner;
            const ox0 = px + Math.cos(a0) * outer;
            const oz0 = pz + Math.sin(a0) * outer;
            const ix1 = px + Math.cos(a1) * inner;
            const iz1 = pz + Math.sin(a1) * inner;
            const ox1 = px + Math.cos(a1) * outer;
            const oz1 = pz + Math.sin(a1) * outer;
            fPos.push(ix0, foamY, iz0, ox0, foamY, oz0, ix1, foamY, iz1, ix1, foamY, iz1, ox0, foamY, oz0, ox1, foamY, oz1);
            const u0 = i / segs;
            const u1 = (i + 1) / segs;
            fUv.push(u0, 0.12, u0, 0.88, u1, 0.12, u1, 0.12, u0, 0.88, u1, 0.88);
          }
        }
        const dockFoamGeo = new THREE.BufferGeometry();
        dockFoamGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
        dockFoamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
        dockFoamGeo.computeVertexNormals();
        const dockFoam = new THREE.Mesh(dockFoamGeo, this.waterFoamMat as THREE.Material);
        dockFoam.name = `${spot.id}-DockFoam`;
        dockFoam.renderOrder = 1;
        dock.add(dockFoam);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Faction villages: Highland Dwarf Outpost and Sylvan Ranger Camp
  // ---------------------------------------------------------------------------

  private buildFactionVillages(): void {
    for (const building of FACTION_BUILDINGS) {
      if (building.enterable) {
        const enterableKinds: Partial<Record<string, EnterableKind>> = {
          dwarfHall: 'dwarfHall', dwarfBank: 'dwarfBank', dwarfProvision: 'dwarfProvision',
          dwarfWorkshop: 'dwarfWorkshop', rangerShed: 'fletching', tavern: 'tavern', crossroadsHall: 'dwarfHall',
        };
        const kind = enterableKinds[building.kind] ?? 'dwarfHall';
        buildEnterableBuilding.call(this as unknown as WorldBuilderThis, {
          id: building.id,
          kind,
          x: building.x,
          z: building.z,
          rotation: building.rotation,
          width: building.width ?? 14,
          depth: building.depth ?? 12,
        });
        continue;
      }
      const campStructure = building.kind === 'treehouse' || building.kind === 'tent' || building.kind === 'slayerTent';
      const spot = campStructure ? this.roadSafePoint(building.x, building.z, 6.0) : { x: building.x, z: building.z };
      if (building.kind === 'treehouse') this.buildTreehouse(spot.x, spot.z, building.radius, building.rotation);
      else this.buildTentProp(spot.x, spot.z, building.rotation);
      this.colliders.push({
        x: spot.x,
        z: spot.z,
        radius: building.kind === 'treehouse' ? 1.5 : building.radius,
        tag: `faction-${building.id}`,
      });
    }
    this.buildOutpostRoadsideProps();
    for (const station of STATIONS) {
      if (Math.abs(station.x) > 400 || Math.abs(station.z) > 400) continue;
      if (VILLAGE_STATION_IDS.has(station.id) || GATE_STATION_IDS.has(station.id) || station.id === 'altar') continue;
      if (DUNGEON_STATION_IDS.has(station.id)) {
        // Dungeon entrances/exits are built by buildDungeonEntrances()/buildDungeons().
        if (station.id !== 'relic_altar') {
          const isEntrance = station.id.startsWith('enter_');
          this.colliders.push({ x: station.x, z: station.z, radius: isEntrance ? 1.35 : 0.8, tag: `station-${station.id}` });
        }
        continue;
      }
      this.buildFactionStationProp(station);
      this.colliders.push({
        x: station.x,
        z: station.z,
        radius: station.id === 'trial_obelisk' ? station.radius : station.radius + 0.35,
        tag: `station-${station.id}`,
      });
    }
  }

  /**
   * Open-air Adventurers' Guild courtyard around Guildmaster Thorne: no spiked
   * fence, a PavingStones070 circular apron (radius 5.5), feathered dirt path
   * south to the nearest bridge road, north arch + purple banner flanked by
   * iron-bracket braziers, west notice board, east weapon rack + crate, and a
   * completely clear 3.5-unit centre.
   */
  private buildGuildYard(): void {
    const { x, z, radius } = GUILD_YARD;
    const stone = this.shared.stoneMats;
    const ironMat = gameMaterial(0x334155, { roughness: 0.4, metalness: 0.7 });
    const goldMat = gameMaterial(0xf2c65c, { emissive: 0xc98a1f, emissiveIntensity: 0.85, roughness: 0.4, metalness: 0.4 });
    this.gateGlowMats.push(goldMat);

    // Circular PavingStones070 cobblestone apron (radius 5.5).
    const pavingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getPbrTexture('paving070Color', 3, 3) ?? undefined,
      normalMap: getPbrTexture('paving070Normal', 3, 3) ?? undefined,
      roughnessMap: getPbrTexture('paving070Rough', 3, 3) ?? undefined,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const apron = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), pavingMat);
    apron.name = 'GuildCourtyardApron';
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(x, 0.064, z);
    apron.receiveShadow = true;
    this.root.add(apron);
    const apronTrim = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.18, radius, 48),
      gameMaterial(0x8e98a6, { roughness: 0.86, ...GROUND_OVERLAY_OFFSET }),
    );
    apronTrim.name = 'GuildCourtyardTrim';
    apronTrim.rotation.x = -Math.PI / 2;
    apronTrim.position.set(x, 0.067, z);
    apronTrim.receiveShadow = true;
    this.root.add(apronTrim);

    // Short feathered dirt footpath south from the courtyard edge to the nearest road.
    const start = { x, z: z + radius - 0.3 };
    let end = { x, z: z + radius + 6.5 };
    let bestRoad = Infinity;
    for (const road of ROADS) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const ax = road.points[i][0];
        const az = road.points[i][1];
        const bx = road.points[i + 1][0];
        const bz = road.points[i + 1][1];
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz || 1;
        let t = ((start.x - ax) * vx + (start.z - az) * vz) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const px = ax + vx * t;
        const pz = az + vz * t;
        const d = Math.hypot(px - start.x, pz - start.z);
        if (d < bestRoad && d < 40) {
          bestRoad = d;
          end = { x: px, z: pz };
        }
      }
    }
    {
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const offsets = [-1.55, -1.05, -0.55, 0.55, 1.05, 1.55];
      const cols: Array<[number, number, number]> = [
        [0.37, 0.48, 0.28],
        [0.62, 0.55, 0.38],
        [0.80, 0.70, 0.48],
        [0.80, 0.70, 0.48],
        [0.62, 0.55, 0.38],
        [0.37, 0.48, 0.28],
      ];
      const segs = 10;
      const pos: number[] = [];
      const col: number[] = [];
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const cx = start.x + dx * t;
        const cz = start.z + dz * t;
        for (let c = 0; c < offsets.length; c++) {
          const off = offsets[c];
          pos.push(cx + nx * off, 0.032, cz + nz * off);
          col.push(cols[c][0], cols[c][1], cols[c][2]);
        }
      }
      const idx: number[] = [];
      const stride = offsets.length;
      for (let s = 0; s < segs; s++) {
        for (let c = 0; c < stride - 1; c++) {
          const a = s * stride + c;
          const b = a + 1;
          const d = a + stride;
          const e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      }
      const pathGeo = new THREE.BufferGeometry();
      pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      pathGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      pathGeo.setIndex(idx);
      pathGeo.computeVertexNormals();
      const pathMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.01,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      });
      const pathMesh = new THREE.Mesh(pathGeo, pathMat);
      pathMesh.name = 'GuildCourtyardFootpath';
      pathMesh.receiveShadow = true;
      this.root.add(pathMesh);
    }

    // North edge: stone Guild Archway with purple banner, flanked by two iron-bracket braziers.
    const archZ = z - 4.65;
    const purpleMat = gameMaterial(0x7a3fa8, { roughness: 0.8 });
    for (const side of [-1, 1]) {
      const px = x + side * 1.6;
      shadowMesh(this.root, new THREE.BoxGeometry(0.82, 0.55, 0.82), stone[1], px, 0.275, archZ);
      shadowMesh(this.root, new THREE.BoxGeometry(0.6, 2.85, 0.6), stone[0], px, 1.75, archZ);
      shadowMesh(this.root, new THREE.BoxGeometry(0.84, 0.26, 0.84), stone[2], px, 3.25, archZ);
      shadowMesh(this.root, new THREE.OctahedronGeometry(0.16, 0), goldMat, px, 2.35, archZ + 0.36);
      this.colliders.push({ x: px, z: archZ, radius: 0.48, tag: 'guild-arch-post' });
    }
    shadowMesh(this.root, new THREE.BoxGeometry(4.1, 0.55, 0.72), stone[0], x, 3.55, archZ);
    shadowMesh(this.root, new THREE.BoxGeometry(4.5, 0.22, 0.86), stone[2], x, 3.92, archZ);
    const banner = shadowMesh(this.root, new THREE.BoxGeometry(1.9, 0.82, 0.08), purpleMat, x, 2.68, archZ + 0.44);
    banner.name = 'GuildBanner';
    shadowMesh(this.root, new THREE.BoxGeometry(2.04, 0.09, 0.11), goldMat, x, 3.1, archZ + 0.46);
    shadowMesh(this.root, new THREE.BoxGeometry(2.04, 0.09, 0.11), goldMat, x, 2.26, archZ + 0.46);

    // Two warm iron-bracket braziers flanking the archway.
    const flameCore = gameMaterial(0xffdd8a, { emissive: 0xffb43a, emissiveIntensity: 2.2, roughness: 0.4 });
    const flameEdge = gameMaterial(0xff7a24, { emissive: 0xff4a12, emissiveIntensity: 1.8, roughness: 0.5 });
    for (const side of [-1, 1] as const) {
      const bx = x + side * 2.62;
      const bz = archZ + 0.28;
      shadowMesh(this.root, new THREE.CylinderGeometry(0.26, 0.36, 0.18, 8), ironMat, bx, 0.09, bz);
      shadowMesh(this.root, new THREE.CylinderGeometry(0.07, 0.1, 1.35, 6), ironMat, bx, 0.86, bz);
      shadowMesh(this.root, new THREE.BoxGeometry(0.42, 0.1, 0.1), ironMat, bx - side * 0.18, 1.22, bz);
      shadowMesh(this.root, new THREE.CylinderGeometry(0.4, 0.24, 0.3, 8), ironMat, bx, 1.55, bz);
      const flame = shadowMesh(this.root, new THREE.ConeGeometry(0.26, 0.82, 5), flameEdge, bx, 2.08, bz);
      shadowMesh(this.root, new THREE.ConeGeometry(0.14, 0.5, 5), flameCore, bx, 1.98, bz);
      this.flames.push({ mesh: flame, baseY: 2.08, phase: side * 1.3 });
      this.colliders.push({ x: bx, z: bz, radius: 0.45, tag: 'guild-brazier' });
    }

    // West edge: wooden Guild Contract / Notice Board.
    const boardX = x - 4.55;
    const boardZ = z + 0.15;
    const timber = gameMaterial(0x6b4a2f, { roughness: 0.92 });
    const timberDark = gameMaterial(0x3f2a1c, { roughness: 0.95 });
    for (const oz of [-0.72, 0.72]) {
      shadowMesh(this.root, new THREE.BoxGeometry(0.16, 2.25, 0.16), timberDark, boardX, 1.12, boardZ + oz);
    }
    shadowMesh(this.root, new THREE.BoxGeometry(0.14, 1.02, 1.72), timber, boardX, 1.5, boardZ);
    shadowMesh(this.root, new THREE.BoxGeometry(0.84, 0.1, 1.95), timberDark, boardX, 2.25, boardZ);
    for (let i = 0; i < 3; i++) {
      shadowMesh(this.root, new THREE.BoxGeometry(0.04, 0.26, 0.34), gameMaterial(0xe8dcc0, { roughness: 0.9 }), boardX + 0.09, 1.55, boardZ - 0.52 + i * 0.52);
    }
    this.colliders.push({ x: boardX, z: boardZ, radius: 0.62, tag: 'guild-notice-board' });

    // East edge: tidy weapon rack and supply crate.
    const rackX = x + 4.5;
    const rackZ = z - 0.35;
    shadowMesh(this.root, new THREE.BoxGeometry(1.25, 0.14, 0.38), timberDark, rackX, 0.62, rackZ);
    shadowMesh(this.root, new THREE.BoxGeometry(1.25, 0.14, 0.38), timberDark, rackX, 1.42, rackZ);
    for (const oz of [-0.56, 0.56]) {
      shadowMesh(this.root, new THREE.BoxGeometry(0.16, 1.7, 0.16), timber, rackX, 0.85, rackZ + oz);
    }
    const steel = gameMaterial(0x94a3b8, { roughness: 0.28, metalness: 0.75 });
    for (let i = 0; i < 3; i++) {
      const oz = -0.34 + i * 0.34;
      shadowMesh(this.root, new THREE.BoxGeometry(0.07, 1.18, 0.11), steel, rackX + 0.04, 1.38, rackZ + oz);
      shadowMesh(this.root, new THREE.BoxGeometry(0.24, 0.08, 0.14), timberDark, rackX + 0.04, 0.76, rackZ + oz);
    }
    this.colliders.push({ x: rackX, z: rackZ, radius: 0.62, tag: 'guild-weapon-rack' });
    const crateX = x + 4.15;
    const crateZ = z + 1.0;
    shadowMesh(this.root, new THREE.BoxGeometry(0.78, 0.72, 0.78), gameMaterial(0x8a6a44, { roughness: 0.9 }), crateX, 0.36, crateZ);
    shadowMesh(this.root, new THREE.BoxGeometry(0.84, 0.11, 0.84), timberDark, crateX, 0.68, crateZ);
    shadowMesh(this.root, new THREE.BoxGeometry(0.84, 0.11, 0.84), timberDark, crateX, 0.08, crateZ);
    this.colliders.push({ x: crateX, z: crateZ, radius: 0.5, tag: 'guild-supply-crate' });
  }

  /** Sunvale Homestead & Wool Farm: barn, windmill, wheat field, spinning wheel and sheep pasture. */
  private buildSunvaleHomestead(): void {
    buildSunvaleFarmWorld(this.root, this.colliders, this.gltfDynamicRoots);
    const rotor = sunvaleSpinningWheelRotor();
    if (rotor) this.gltfDynamicRoots.push(rotor);
  }

  private buildShortcutGate(): void {
    const { x, z } = SHORTCUT_GATE;
    const group = new THREE.Group();
    group.name = 'ShortcutGate';
    group.position.set(x, 0, z);
    this.root.add(group);
    const stone = this.shared.stoneMats;
    const wood = gameMaterial(0x6b4a2f, { roughness: 0.9 });
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.9, 0.45, 0.9), stone[1], side * 1.65, 0.22, 0);
      shadowMesh(group, new THREE.BoxGeometry(0.66, 2.8, 0.66), stone[0], side * 1.65, 1.8, 0);
      shadowMesh(group, new THREE.BoxGeometry(0.86, 0.26, 0.86), stone[2], side * 1.65, 3.3, 0);
      this.colliders.push({ x: x + side * 1.65, z, radius: 0.55, tag: 'shortcut-post' });
    }
    shadowMesh(group, new THREE.BoxGeometry(4.4, 0.55, 0.85), stone[0], 0, 3.6, 0);
    shadowMesh(group, new THREE.BoxGeometry(4.9, 0.25, 1.0), stone[2], 0, 3.95, 0);
    const lockMat = gameMaterial(0xff5a4a, { emissive: 0xc42f22, emissiveIntensity: 0.9, roughness: 0.45 });
    this.gateGlowMats.push(lockMat);
    const lock = shadowMesh(group, new THREE.OctahedronGeometry(0.28, 0), lockMat, 0, 3.6, 0.5);
    lock.scale.set(0.85, 1.2, 0.4);
    // Wooden barred gate (hidden when unlocked).
    const bars = new THREE.Group();
    bars.name = 'ShortcutGateBars';
    group.add(bars);
    for (const px of [-0.9, -0.3, 0.3, 0.9]) {
      shadowMesh(bars, new THREE.BoxGeometry(0.13, 2.55, 0.12), wood, px, 1.55, 0);
    }
    for (const py of [0.55, 1.55, 2.55]) {
      shadowMesh(bars, new THREE.BoxGeometry(2.25, 0.13, 0.16), wood, 0, py, 0);
    }
    this.shortcutGateBanner = bars;
    // Portal disc (shown when unlocked).
    const portal = new THREE.Group();
    portal.name = 'ShortcutGatePortal';
    portal.position.set(0, 1.62, 0);
    group.add(portal);
    const portalMat = new THREE.MeshBasicMaterial({ color: 0x62e6ff, transparent: true, opacity: 0.72, toneMapped: false, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), portalMat);
    disc.scale.set(1.0, 1.25, 1.0);
    portal.add(disc);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0.8, toneMapped: false, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 5, 26), ringMat);
    ring.scale.set(1.0, 1.25, 1.0);
    portal.add(ring);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.05, 4, 22), ringMat);
    innerRing.scale.set(1.0, 1.25, 1.0);
    portal.add(innerRing);
    portal.visible = false;
    this.shortcutGatePortal = portal;
    this.shortcutGateCollider = { x, z, radius: 1.35, tag: 'shortcut-gate', disabled: false };
    this.colliders.push(this.shortcutGateCollider);
    // Warning sign beside the gate.
    shadowMesh(group, new THREE.CylinderGeometry(0.06, 0.08, 1.6, 5), this.shared.logMat, 2.9, 0.8, 0.7);
    const sign = shadowMesh(group, new THREE.BoxGeometry(1.1, 0.62, 0.08), this.shared.plankMats[1], 2.9, 1.55, 0.7);
    sign.rotation.y = -0.2;
  }

  setGuildGateOpen(open: boolean): void {
    if (this.guildGateOpen === open) return;
    this.guildGateOpen = open;
    if (this.guildGateCollider) this.guildGateCollider.disabled = open;
  }

  isGuildGateOpen(): boolean {
    return this.guildGateOpen;
  }

  /** Opens/closes Tiled-painted guild gate tiles (Woodcutting or Mining Lv 15+). */
  setTiledGatesOpen(open: boolean): void {
    applyTiledGatesOpen(open);
  }

  setShortcutGateOpen(open: boolean): void {
    if (this.shortcutGateOpen === open) return;
    this.shortcutGateOpen = open;
    if (this.shortcutGatePortal) this.shortcutGatePortal.visible = open;
    if (this.shortcutGateBanner) this.shortcutGateBanner.visible = !open;
    if (this.shortcutGateCollider) this.shortcutGateCollider.disabled = open;
  }

  isShortcutGateOpen(): boolean {
    return this.shortcutGateOpen;
  }

  private buildTreehouse(x: number, z: number, radius: number, rotation: number): void { buildTreehouse.call(this as unknown as WorldBuilderThis, x, z, radius, rotation); }

  private buildFactionStationProp(station: (typeof STATIONS)[number]): void {
    if (station.id === 'campfire_dwarf' || station.id === 'campfire_ranger' || station.id === 'campfire_waystation') {
      this.buildFactionCampfire(station.x, station.z);
      return;
    }
    if (station.id === 'dwarf_anvil' || station.id === 'waystation_anvil') {
      this.buildAnvilProp(station);
      return;
    }
    if (station.id === 'trailhead_hearth') {
      buildHearthProp.call(this as unknown as WorldBuilderThis, station);
      return;
    }
    if (station.id === 'trailhead_bank') {
      buildRangerBankBooth.call(this as unknown as WorldBuilderThis, station.x, station.z, 'trailhead_bank');
      return;
    }
    if (station.id === 'garrick' || station.id === 'roland' || station.id === 'maren' || station.id === 'thrain' || station.id === 'archivist' || station.id === 'farmer_barnaby' || station.id === 'bank_dwarf' || station.id === 'dwarf_provisioner' || station.id === 'trailhead_keeper' || station.id === 'waystation_smith' || station.id === 'astral_lyra' || station.id === 'fisherman_pike' || station.id === 'prospector_durnik') {
      this.buildNamedNpcProp(station.id);
      return;
    }
    const group = new THREE.Group();
    group.position.set(station.x, 0, station.z);
    group.name = `FactionStation-${station.id}`;
    this.root.add(group);
    if (station.id === 'rift_gate') {
      // Quarter-turn the portal so its archway faces South toward the main road.
      group.rotation.y = Math.PI / 2;
      this.buildRiftGateProp(group);
      return;
    }
    if (station.id === 'trial_obelisk') {
      this.buildTrialObeliskProp(group);
      return;
    }
    if (station.id === 'smelter' || station.id === 'waystation_furnace') {
      // Large stone Smelting Furnace & Chimney: dual arched mouths, glowing coal lips
      // and a tall capped flue, built flush against the Forge Hall north wall.
      const darkStone = gameMaterial(0x2a2523, { roughness: 0.98 });
      shadowMesh(group, new THREE.BoxGeometry(3.3, 0.26, 2.05), this.shared.stoneMats[1], 0, 0.13, 0);
      shadowMesh(group, new THREE.BoxGeometry(3.1, 1.55, 1.72), this.shared.stoneMats[0], 0, 1.05, 0);
      shadowMesh(group, new THREE.BoxGeometry(3.2, 0.18, 1.82), this.shared.stoneMats[2], 0, 1.84, 0);
      shadowMesh(group, new THREE.BoxGeometry(2.55, 1.22, 1.46), this.shared.stoneMats[1], 0, 2.42, -0.06);
      shadowMesh(group, new THREE.BoxGeometry(2.7, 0.18, 1.6), this.shared.stoneMats[2], 0, 3.05, -0.06);
      for (const side of [-1, 1]) {
        shadowMesh(group, new THREE.BoxGeometry(0.5, 1.85, 0.82), this.shared.stoneMats[2], side * 1.62, 1.02, 0.08);
        shadowMesh(group, new THREE.BoxGeometry(1.04, 1.06, 0.16), darkStone, side * 0.7, 1.04, 0.87);
        shadowMesh(group, new THREE.BoxGeometry(0.78, 0.78, 0.12), this.shared.glowOrange, side * 0.7, 0.98, 0.96);
        shadowMesh(group, new THREE.BoxGeometry(0.54, 0.52, 0.08), this.shared.glowWarm, side * 0.7, 0.92, 1.02);
        shadowMesh(group, new THREE.BoxGeometry(1.12, 0.2, 0.28), this.shared.stoneMats[2], side * 0.7, 1.62, 0.9);
        shadowMesh(group, new THREE.BoxGeometry(0.88, 0.14, 0.3), this.shared.glowOrange, side * 0.7, 0.55, 1.02);
        for (let i = 0; i < 3; i++) {
          shadowMesh(group, new THREE.DodecahedronGeometry(0.09 + i * 0.015, 0), i % 2 === 0 ? this.shared.glowOrange : this.shared.glowWarm, side * (0.42 + i * 0.27), 0.63, 1.12);
        }
      }
      shadowMesh(group, new THREE.BoxGeometry(0.3, 1.25, 0.3), this.shared.stoneMats[2], 0, 1.08, 0.9);
      // Central hood and tall stone chimney.
      shadowMesh(group, new THREE.BoxGeometry(1.55, 1.1, 1.35), this.shared.stoneMats[0], 0, 3.2, -0.28);
      shadowMesh(group, new THREE.CylinderGeometry(0.66, 0.88, 2.6, 8), this.shared.stoneMats[2], 0, 4.55, -0.3);
      shadowMesh(group, new THREE.CylinderGeometry(0.88, 0.72, 0.42, 8), this.shared.stoneMats[1], 0, 6.02, -0.3);
      shadowMesh(group, new THREE.CylinderGeometry(0.55, 0.55, 0.12, 8), darkStone, 0, 6.25, -0.3);
      shadowMesh(group, new THREE.OctahedronGeometry(0.2, 0), this.shared.glowOrange, 0, 6.38, -0.3).scale.set(1, 1.5, 1);
      // Burning-log fire in both furnace mouths (charred logs + #ea580c coal bed).
      for (const side of [-1, 1] as const) {
        const mouthFire = new THREE.Group();
        mouthFire.position.set(side * 0.7, 0.45, 0.94);
        mouthFire.scale.setScalar(0.56);
        group.add(mouthFire);
        addHearthFire(this as unknown as WorldBuilderThis, mouthFire, 1.1 + side * 0.37);
      }
      addSparkSource(this as unknown as WorldBuilderThis, station.x, 1.3, station.z + 1.15, 14, 0.3, 2.0, 0.75, 2.2);
    } else if (station.id === 'quartermaster') {
      // Quartermaster stall with a dwarf smith and a shield rack.
      shadowMesh(group, new THREE.BoxGeometry(2.1, 0.85, 0.7), this.shared.plankMats[0], 0, 0.44, 0.9);
      shadowMesh(group, new THREE.BoxGeometry(2.3, 0.12, 0.86), this.shared.plankMats[1], 0, 0.92, 0.9);
      for (const side of [-1, 1]) shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.1, 2.4, 5), this.shared.logMat, side * 1.05, 1.2, 1.15);
      shadowMesh(group, new THREE.BoxGeometry(2.55, 0.14, 1.2), this.shared.roofThatch, 0, 2.42, 0.95);
      const face = gameMaterial(0x9aa6b2, { roughness: 0.5, metalness: 0.45 });
      for (const side of [-1, 1]) {
        const sh = shadowMesh(group, new THREE.CylinderGeometry(0.34, 0.34, 0.09, 9), face, side * 1.55, 1.4, 0.2);
        sh.rotation.x = Math.PI / 2;
        sh.rotation.z = side * 0.15;
        shadowMesh(group, new THREE.OctahedronGeometry(0.13, 0), this.shared.glowWarm, side * 1.55, 1.4, 0.28).scale.set(0.8, 1.1, 0.4);
      }
      // Real rigged KayKit dwarf forge vendor (no primitive box-man).
      {
        const qm = new THREE.Group();
        qm.position.set(0, 0, 0.4);
        group.add(qm);
        const qmFallback = addNamedNpcFallbackFigure(qm, 'quartermaster', 0, 0);
        attachNamedNpcGltf.call(this as unknown as WorldBuilderThis, qm, 'quartermaster', 0, 0, qmFallback);
      }
    } else if (station.id === 'fletching' || station.id === 'trailhead_fletching') {
      if (station.id === 'trailhead_fletching') {
        // Clean stone footing under the outdoor Fletching & Repair Workbench.
        shadowMesh(group, new THREE.BoxGeometry(2.6, 0.09, 1.75), this.shared.stoneMats[1], 0, 0.045, 0);
        shadowMesh(group, new THREE.BoxGeometry(2.3, 0.05, 0.1), this.shared.stoneMats[2], 0, 0.1, 0.82);
      }
      // Fletching bench with a bow vice, log pile and shavings.
      shadowMesh(group, new THREE.BoxGeometry(1.9, 0.14, 0.85), this.shared.plankMats[0], 0, 0.92, 0);
      for (const side of [-1, 1]) shadowMesh(group, new THREE.BoxGeometry(0.18, 0.88, 0.74), this.shared.plankMats[1], side * 0.74, 0.44, 0);
      shadowMesh(group, new THREE.BoxGeometry(1.5, 0.08, 0.52), this.shared.plankMats[2], 0, 0.34, 0);
      const bowArc = shadowMesh(group, new THREE.TorusGeometry(0.44, 0.04, 4, 10, Math.PI), this.shared.plankMats[0], 0, 1.34, 0);
      bowArc.rotation.z = Math.PI / 2;
      bowArc.scale.y = 1.45;
      shadowMesh(group, new THREE.CylinderGeometry(0.014, 0.014, 1.28, 4), gameMaterial(0xe8dfc4, { roughness: 0.9 }), 0, 1.34, 0);
      shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.11, 0.6, 5), this.shared.logMat, 0, 1.18, 0.1).rotation.x = Math.PI / 2;
      for (const [lx, lz] of [[1.35, 0.5], [1.3, 0.1], [1.62, 0.3]] as const) {
        const log = shadowMesh(group, new THREE.CylinderGeometry(0.13, 0.13, 0.9, 6), this.shared.logMat, lx, 0.15, lz);
        log.rotation.z = Math.PI / 2;
        log.rotation.y = lx + lz;
      }
      const signPost = shadowMesh(group, new THREE.CylinderGeometry(0.075, 0.09, 2.4, 5), this.shared.logMat, -1.25, 1.2, -0.45);
      signPost.rotation.y = 0.4;
      shadowMesh(group, new THREE.BoxGeometry(0.9, 0.62, 0.08), this.shared.plankMats[1], -1.25, 2.1, -0.45).rotation.y = 0.4;
      if (station.id === 'trailhead_fletching') {
        // Repair tools: whetstone, hand hammer, leather roll and spare bowstrings.
        shadowMesh(group, new THREE.BoxGeometry(0.42, 0.12, 0.26), this.shared.stoneMats[2], 0.48, 1.05, 0.14);
        const repairHammer = new THREE.Group();
        repairHammer.position.set(-0.48, 0.99, 0.2);
        repairHammer.rotation.set(0.1, 0.5, Math.PI / 2);
        group.add(repairHammer);
        shadowMesh(repairHammer, new THREE.CylinderGeometry(0.03, 0.035, 0.58, 5), this.shared.logMat, 0, 0, 0);
        shadowMesh(repairHammer, new THREE.BoxGeometry(0.22, 0.12, 0.13), gameMaterial(0x7c8792, { roughness: 0.45, metalness: 0.55 }), 0, 0.33, 0);
        shadowMesh(group, new THREE.CylinderGeometry(0.11, 0.11, 0.62, 8), gameMaterial(0x6b4426, { roughness: 0.9 }), 0.15, 1.06, -0.2).rotation.z = Math.PI / 2;
        for (let i = 0; i < 3; i++) {
          shadowMesh(group, new THREE.TorusGeometry(0.13, 0.025, 4, 10), gameMaterial(0xd9c9a0, { roughness: 0.9 }), -0.7, 1.04, -0.18 + i * 0.05).rotation.x = Math.PI / 2;
        }
      }
    } else if (station.id === 'slayer') {
      // Vespera: real KayKit Ranger rig in crimson/charcoal slayer gear with dual blades,
      // beside her contract board. The procedural figure stays as the fallback.
      const fallback = addNamedNpcFallbackFigure(group, 'slayer');
      attachNamedNpcGltf.call(this as unknown as WorldBuilderThis, group, 'slayer', 0, 0, fallback);
      shadowMesh(group, new THREE.CylinderGeometry(0.075, 0.09, 2.1, 5), this.shared.logMat, 1.25, 1.05, 0.15);
      const board = shadowMesh(group, new THREE.BoxGeometry(1.0, 1.25, 0.1), this.shared.plankMats[1], 1.25, 1.95, 0.25);
      board.rotation.y = -0.25;
      for (let i = 0; i < 3; i++) {
        const paper = shadowMesh(group, new THREE.BoxGeometry(0.62, 0.22, 0.03), gameMaterial(0xe9dcc0, { roughness: 0.9 }), 1.2 + i * 0.03, 2.32 - i * 0.32, 0.32);
        paper.rotation.y = -0.25;
        paper.rotation.z = (i - 1) * 0.06;
      }
    }
  }

  /** Gravel pull-off, hitching post and outpost dressing beside the northern road. */
  private buildOutpostRoadsideProps(): void {
    const { x: gx, z: gz } = WAYSTATION_PULLOFF_POS;
    const gravel = new THREE.Mesh(
      new THREE.CircleGeometry(1, 30),
      gameMaterial(0x716b5f, { roughness: 0.98 }),
    );
    gravel.name = 'WaystationGravelPullOff';
    gravel.rotation.x = -Math.PI / 2;
    gravel.rotation.z = 0.37;
    gravel.position.set(gx, APRON_Y + 0.004, gz);
    gravel.scale.set(3.0, 4.5, 1);
    gravel.receiveShadow = true;
    this.root.add(gravel);
    // Handful of flat stone and pebble dressing so the gravel reads as a worn pull-off.
    for (let i = 0; i < 20; i++) {
      const a = i * 2.399 + 0.4;
      const rr = 0.35 + ((i * 37) % 10) / 10 * 3.0;
      const px = gx + Math.cos(a) * rr * 0.55 + Math.sin(a) * rr * 0.28;
      const pz = gz + Math.sin(a) * rr * 0.85 + Math.cos(a) * rr * 0.2;
      const pebble = shadowMesh(this.root, new THREE.DodecahedronGeometry(0.11 + (i % 3) * 0.035, 0), this.shared.stoneMats[i % 3], px, APRON_Y + 0.07, pz);
      pebble.scale.y = 0.38;
      pebble.rotation.y = i * 0.7;
    }
    const hitch = new THREE.Group();
    hitch.name = 'WaystationHitchingPost';
    hitch.position.set(WAYSTATION_HITCH_POS.x, 0, WAYSTATION_HITCH_POS.z);
    hitch.rotation.y = 0.35;
    this.root.add(hitch);
    const wood = this.shared.logMat;
    const woodDark = this.shared.plankMats[1];
    const iron = gameMaterial(0x4b555e, { roughness: 0.42, metalness: 0.62 });
    for (const side of [-1, 1]) {
      shadowMesh(hitch, new THREE.CylinderGeometry(0.13, 0.16, 1.55, 6), woodDark, side * 1.15, 0.72, 0);
      shadowMesh(hitch, new THREE.CylinderGeometry(0.19, 0.22, 0.12, 6), this.shared.stoneMats[2], side * 1.15, 0.06, 0);
      const ring = shadowMesh(hitch, new THREE.TorusGeometry(0.16, 0.035, 5, 10), iron, side * 0.82, 1.02, 0.06);
      ring.rotation.y = Math.PI / 2;
      this.colliders.push({ x: WAYSTATION_HITCH_POS.x + side * 1.15 * Math.cos(0.35), z: WAYSTATION_HITCH_POS.z - side * 1.15 * Math.sin(0.35), radius: 0.34, tag: 'outpost-hitch' });
    }
    shadowMesh(hitch, new THREE.BoxGeometry(2.75, 0.17, 0.17), wood, 0, 1.34, 0);
    shadowMesh(hitch, new THREE.BoxGeometry(2.45, 0.09, 0.09), woodDark, 0, 0.92, 0.02);
    const rope = shadowMesh(hitch, new THREE.CylinderGeometry(0.035, 0.035, 1.6, 5), gameMaterial(0xc2a36b, { roughness: 0.95 }), 0, 1.01, 0.12);
    rope.rotation.z = Math.PI / 2;
    const trough = shadowMesh(hitch, new THREE.BoxGeometry(1.15, 0.42, 0.55), woodDark, 0, 0.25, -0.52);
    trough.rotation.y = 0.08;
    shadowMesh(hitch, new THREE.BoxGeometry(0.95, 0.06, 0.38), gameMaterial(0x4d7f8a, { roughness: 0.3, metalness: 0.1 }), 0, 0.47, -0.52).rotation.y = 0.08;
  }

  private buildFactionCampfire(x: number, z: number): void {
    // Shared lit animated Campfire Prefab: ember bed, crossed logs with heat
    // cracks, five organic flame wisps, smoke, sparks and a flickering light.
    buildCampfirePrefab(this as unknown as WorldBuilderThis, x, z, {
      name: 'FactionCampfire',
      seed: Math.abs(x * 0.31 + z * 0.17 + 2.1),
    });
  }

  // ---------------------------------------------------------------------------
  // Wilderness border: warning ditch, red posts and PvP banners
  // ---------------------------------------------------------------------------

  private makeWildernessBannerTexture(): THREE.CanvasTexture { return makeWildernessBannerTexture.call(this as unknown as WorldBuilderThis); }

  /** Removes any Tiled map edits (wall ruins, obelisk, loot chest, stray path tiles)
   *  that still sit inside the Dragon's Caldera portal clearing. */
  private clearCalderaPortalTiledEdits(): void {
    const { x, z, clearRadius } = CALDERA_CLEARING;
    const radius = clearRadius + 0.6;
    const editGroup = this.root.getObjectByName('TiledEdits');
    if (editGroup) {
      const matrix = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      for (const child of editGroup.children) {
        if (!(child instanceof THREE.InstancedMesh)) continue;
        if (!/(dungeon_wall|trial_obelisk|chest_loot|dirt_road|stone_path|ruin)/.test(child.name)) continue;
        let removed = 0;
        for (let i = 0; i < child.count; i++) {
          child.getMatrixAt(i, matrix);
          pos.setFromMatrixPosition(matrix);
          if (Math.hypot(pos.x - x, pos.z - z) <= radius) {
            matrix.makeScale(0, 0, 0);
            child.setMatrixAt(i, matrix);
            removed += 1;
          }
        }
        if (removed > 0) child.instanceMatrix.needsUpdate = true;
      }
    }
    for (let i = this.colliders.length - 1; i >= 0; i -= 1) {
      const collider = this.colliders[i];
      if (!collider.tag.startsWith('tiled-')) continue;
      if (Math.hypot(collider.x - x, collider.z - z) <= radius) this.colliders.splice(i, 1);
    }
    if (this.tiledChests?.length) {
      const kept = this.tiledChests.filter((chest) => chest.opened || Math.hypot(chest.x - x, chest.z - z) > radius);
      this.tiledChests.splice(0, this.tiledChests.length, ...kept);
    }
    if (this.tiledInteractables?.length) {
      const kept = this.tiledInteractables.filter((entry) => Math.hypot(entry.x - x, entry.z - z) > radius);
      this.tiledInteractables.splice(0, this.tiledInteractables.length, ...kept);
    }
  }

  /**
   * Clean volcanic sanctuary clearing around the Dragon's Caldera surface portal:
   * dark circular stone platform connected to the approach path, sunk volcanic
   * crags framing the back rim >= 7 units behind the arch, and twin fire braziers.
   */
  private buildCalderaClearing(): void {
    const { x, z, platformRadius, y, clearRadius } = CALDERA_CLEARING;
    const overlay = { ...GROUND_OVERLAY_OFFSET };
    // Paved PavingStones070 stone courtyard floor instead of bare grass.
    const basalt = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getPbrTexture('paving070Color', 3, 3) ?? undefined,
      normalMap: getPbrTexture('paving070Normal', 3, 3) ?? undefined,
      roughnessMap: getPbrTexture('paving070Rough', 3, 3) ?? undefined,
      roughness: 0.9,
      metalness: 0.02,
      ...overlay,
    });
    const basaltRim = gameMaterial(0x64748b, { roughness: 0.9, ...overlay });

    const platform = new THREE.Mesh(new THREE.CircleGeometry(platformRadius, 40), basalt);
    platform.name = 'CalderaPortalPlatform';
    platform.rotation.x = -Math.PI / 2;
    platform.position.set(x, y, z);
    platform.receiveShadow = true;
    platform.castShadow = false;
    this.root.add(platform);

    const rim = new THREE.Mesh(new THREE.RingGeometry(platformRadius - 0.55, platformRadius, 40), basaltRim);
    rim.name = 'CalderaPortalPlatformRim';
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(x, y + 0.002, z);
    rim.receiveShadow = true;
    rim.castShadow = false;
    this.root.add(rim);

    // Dark stone approach strip from the platform edge toward the summit trail
    // (south-east of the portal toward the Scorched Summit clearing).
    const dirX = 5 / Math.hypot(5, 8);
    const dirZ = 8 / Math.hypot(5, 8);
    const halfW = 2.1;
    const perpX = -dirZ;
    const perpZ = dirX;
    const t0 = 0;
    const t1 = 13.0;
    const corners: Array<[number, number]> = [
      [x + dirX * t0 + perpX * halfW, z + dirZ * t0 + perpZ * halfW],
      [x + dirX * t0 - perpX * halfW, z + dirZ * t0 - perpZ * halfW],
      [x + dirX * t1 - perpX * halfW, z + dirZ * t1 - perpZ * halfW],
      [x + dirX * t1 + perpX * halfW, z + dirZ * t1 + perpZ * halfW],
    ];
    const pathGeo = new THREE.BufferGeometry();
    const pathPositions = new Float32Array([
      corners[0][0], 0.045, corners[0][1],
      corners[1][0], 0.045, corners[1][1],
      corners[2][0], 0.045, corners[2][1],
      corners[0][0], 0.045, corners[0][1],
      corners[2][0], 0.045, corners[2][1],
      corners[3][0], 0.045, corners[3][1],
    ]);
    pathGeo.setAttribute('position', new THREE.BufferAttribute(pathPositions, 3));
    pathGeo.computeVertexNormals();
    const approach = new THREE.Mesh(pathGeo, gameMaterial(0x3c3331, { roughness: 0.96, ...overlay }));
    approach.name = 'CalderaApproachPath';
    approach.receiveShadow = true;
    approach.castShadow = false;
    this.root.add(approach);

    // Weathered U-shaped shrine walls: stacked brick lightened with #94a3b8.
    const shrineWall = applyPbrToMaterial(gameMaterial(0x94a3b8, { roughness: 0.9 }), {
      color: 'stackedBrick',
      tint: 0x94a3b8,
      repeatX: 2,
      repeatY: 1,
    });
    const wallH = 2.5;
    const wallT = 0.72;
    const placeShrineWall = (w: number, d: number, wx: number, wz: number, rotY: number, tag: string): void => {
      const geo = new THREE.BoxGeometry(w, wallH, d);
      const mesh = new THREE.Mesh(geo, shrineWall);
      mesh.position.set(wx, wallH / 2, wz);
      mesh.rotation.y = rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'CalderaShrineWall';
      this.root.add(mesh);
      this.colliders.push({ x: wx, z: wz, radius: Math.max(w, d) * 0.42, tag });
    };
    const backX = x - dirX * 4.25;
    const backZ = z - dirZ * 4.25;
    placeShrineWall(5.4, wallT, backX, backZ, Math.atan2(-perpZ, perpX), 'caldera-shrine-wall');
    const sideRot = Math.atan2(-dirZ, dirX);
    for (const side of [-1, 1] as const) {
      const sx = backX + dirX * 1.55 + perpX * side * 2.35;
      const sz = backZ + dirZ * 1.55 + perpZ * side * 2.35;
      placeShrineWall(3.1, wallT, sx, sz, sideRot, 'caldera-shrine-wall');
    }

    // Ornate Dragon-Crest Treasure Chest along the back corner inside the shrine.
    {
      const cx = backX + dirX * 1.15 + perpX * 1.25;
      const cz = backZ + dirZ * 1.15 + perpZ * 1.25;
      const chest = new THREE.Group();
      chest.name = 'CalderaDragonCrestChest';
      chest.position.set(cx, 0, cz);
      chest.rotation.y = Math.atan2(dirX, dirZ);
      this.root.add(chest);
      const wood = gameMaterial(0x5b3a22, { roughness: 0.82 });
      const gold = gameMaterial(0xe7bf55, { roughness: 0.32, metalness: 0.78, emissive: 0x6e4a10, emissiveIntensity: 0.25 });
      const crest = gameMaterial(0x8b5cf6, { roughness: 0.35, metalness: 0.5, emissive: 0x5b21b6, emissiveIntensity: 0.45 });
      shadowMesh(chest, new THREE.BoxGeometry(1.02, 0.58, 0.66), wood, 0, 0.29, 0);
      shadowMesh(chest, new THREE.BoxGeometry(1.04, 0.16, 0.68), wood, 0, 0.66, -0.03).rotation.x = -0.12;
      for (const ox of [-0.38, 0.38]) shadowMesh(chest, new THREE.BoxGeometry(0.11, 0.68, 0.7), gold, ox, 0.36, 0);
      shadowMesh(chest, new THREE.BoxGeometry(1.06, 0.1, 0.7), gold, 0, 0.56, 0);
      shadowMesh(chest, new THREE.BoxGeometry(1.08, 0.08, 0.72), gold, 0, 0.06, 0);
      // Dragon-crest emblem on the lid front.
      const emblem = shadowMesh(chest, new THREE.OctahedronGeometry(0.17, 0), crest, 0, 0.68, 0.32);
      emblem.scale.set(1.2, 0.8, 0.35);
      shadowMesh(chest, new THREE.BoxGeometry(0.14, 0.14, 0.06), gold, 0, 0.42, 0.35);
      this.colliders.push({ x: cx, z: cz, radius: 0.6, tag: 'caldera-chest' });
    }

    // Sunk volcanic crags framing the BACK rim (>= 7 units behind the portal).
    const cragMats = [
      gameMaterial(0x78828f, { roughness: 0.88, metalness: 0.05 }),
      gameMaterial(0x64748b, { roughness: 0.88, metalness: 0.05 }),
      gameMaterial(0x6f7b88, { roughness: 0.88, metalness: 0.05 }),
    ];
    const backAngle = Math.atan2(-dirZ, -dirX);
    const cragOffsets: Array<[number, number, number]> = [
      [-0.95, 8.0, 1.0], [-0.5, 7.6, 1.25], [0, 9.0, 1.6], [0.5, 7.7, 1.3], [0.95, 8.2, 1.05],
    ];
    cragOffsets.forEach(([angleOffset, radius, size], i) => {
      const a = backAngle + angleOffset;
      const cx = x + Math.cos(a) * radius;
      const cz = z + Math.sin(a) * radius;
      if (Math.hypot(cx - x, cz - z) < clearRadius) return;
      const heightScale = 0.85 + (i % 3) * 0.22;
      const crag = shadowMesh(
        this.root,
        new THREE.DodecahedronGeometry(1, 0),
        cragMats[i % cragMats.length],
        cx,
        heightScale * 0.94 - 0.25,
        cz,
      );
      crag.scale.set(size * 1.35, heightScale, size * 1.15);
      crag.rotation.set((i - 2) * 0.06, i * 1.2 + 0.4, (i % 2 === 0 ? 1 : -1) * 0.08);
      crag.name = 'CalderaCrag';
      this.colliders.push({ x: cx, z: cz, radius: Math.max(size * 1.35, size * 1.15) * 0.85, tag: 'caldera-crag' });
    });

    // Twin fire braziers flanking the portal archway.
    const stoneMat = this.shared.stoneMats[1];
    const ironMat = gameMaterial(0x334155, { roughness: 0.4, metalness: 0.7 });
    const flameCore = gameMaterial(0xffdd8a, { emissive: 0xffb43a, emissiveIntensity: 2.2, roughness: 0.4 });
    const flameEdge = gameMaterial(0xff7a24, { emissive: 0xff4a12, emissiveIntensity: 1.8, roughness: 0.5 });
    for (const side of [-1, 1] as const) {
      const bx = x + side * 3.35;
      const bz = z + 1.7;
      const group = new THREE.Group();
      group.name = 'CalderaBrazier';
      group.position.set(bx, 0, bz);
      this.root.add(group);
      shadowMesh(group, new THREE.CylinderGeometry(0.46, 0.58, 0.28, 8), stoneMat, 0, 0.14, 0);
      shadowMesh(group, new THREE.CylinderGeometry(0.17, 0.24, 1.15, 6), stoneMat, 0, 0.83, 0);
      const bowl = shadowMesh(group, new THREE.CylinderGeometry(0.5, 0.28, 0.34, 8), ironMat, 0, 1.5, 0);
      bowl.userData.keepDetail = true;
      const flame = shadowMesh(group, new THREE.ConeGeometry(0.3, 0.95, 5), flameEdge, 0, 2.1, 0);
      flame.userData.keepDetail = true;
      const core = shadowMesh(group, new THREE.ConeGeometry(0.16, 0.6, 5), flameCore, 0, 1.98, 0);
      core.userData.keepDetail = true;
      this.flames.push({ mesh: flame, baseY: 2.1, phase: side * 1.7 + 0.4 });
      this.colliders.push({ x: bx, z: bz, radius: 0.55, tag: 'caldera-brazier' });
    }
  }

  private buildWildernessBorder(): void { buildWildernessBorder.call(this as unknown as WorldBuilderThis); }

  private buildArchways(): void { buildArchways.call(this as unknown as WorldBuilderThis); }

  private buildBiomeProps(): void {
    const rng = mulberry32(MAP_SEED ^ 0x3b9a51);
    const zoneOf = (id: ZoneId): ZoneDef => ZONES.find((z) => z.id === id)!;

    // Whispering Woods: giant mushrooms.
    const woods = zoneOf('woods');
    const mushroomSpots = [
      [woods.x - 23, woods.z - 12], [woods.x + 20, woods.z + 17], [woods.x - 17, woods.z + 22],
      [woods.x + 24, woods.z - 14], [woods.x - 27, woods.z + 6], [woods.x + 9, woods.z - 25],
    ] as const;
    for (const [mx, mz] of mushroomSpots) {
      const group = new THREE.Group();
      group.position.set(mx, 0, mz);
      this.root.add(group);
      const s = 0.8 + rng() * 0.5;
      group.scale.setScalar(s);
      group.rotation.y = rng() * TAU;
      shadowMesh(group, new THREE.CylinderGeometry(0.17, 0.27, 1.15, 6), gameMaterial(0xe2d4b8, { roughness: 0.92 }), 0, 0.58, 0);
      const cap = shadowMesh(group, new THREE.SphereGeometry(0.62, 8, 4, 0, TAU, 0, Math.PI / 2), gameMaterial(0xb8483a, { roughness: 0.82 }), 0, 1.08, 0);
      cap.scale.set(1.05, 0.72, 1.05);
      shadowMesh(group, new THREE.CircleGeometry(0.52, 10), gameMaterial(0xf2e2c4, { roughness: 0.9 }), 0, 1.1, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.4;
        const spot = shadowMesh(group, new THREE.OctahedronGeometry(0.095, 0), gameMaterial(0xf6ecd4, { roughness: 0.85 }), Math.cos(a) * 0.36, 1.36 - (i % 2) * 0.06, Math.sin(a) * 0.36);
        spot.scale.set(1, 0.35, 1);
      }
    }
    // Small blue glowing mushrooms near the boss.
    for (let i = 0; i < 5; i++) {
      const a = rng() * TAU;
      const r = 7 + rng() * 4;
      const group = new THREE.Group();
      group.position.set(BOSS_DEFS[0].x + Math.cos(a) * r, 0, BOSS_DEFS[0].z + Math.sin(a) * r);
      group.scale.setScalar(0.45 + rng() * 0.2);
      this.root.add(group);
      shadowMesh(group, new THREE.CylinderGeometry(0.1, 0.14, 0.6, 5), gameMaterial(0x9fb7b0, { roughness: 0.9 }), 0, 0.3, 0);
      const cap = shadowMesh(group, new THREE.SphereGeometry(0.32, 7, 4, 0, TAU, 0, Math.PI / 2), gameMaterial(0x4ab6d6, { emissive: 0x1d6c8f, emissiveIntensity: 0.7, roughness: 0.5 }), 0, 0.58, 0);
      cap.scale.y = 0.7;
    }

    // Ironridge Quarry: stray grey wedge pillars and the broken roadside ore cart are removed.

    // Goblin Outpost: palisade, tents, banners, totem and skull spikes.
    // Every stake/banner/totem stays at least 4.5 units from the river so the
    // palisade never cuts across the blue water channel.
    const outpost = zoneOf('outpost');
    const CAMP_WATER_CLEAR = 4.5;
    const palisadeAngles: Array<[number, number]> = [[-3.05, -1.55], [2.85, 3.12]];
    for (const [start, end] of palisadeAngles) {
      const steps = Math.ceil((end - start) / 0.105);
      let prevPost: { x: number; z: number } | null = null;
      for (let i = 0; i <= steps; i++) {
        const a = start + ((end - start) * i) / steps;
        const px = outpost.x + Math.cos(a) * 20.5;
        const pz = outpost.z + Math.sin(a) * 20.5;
        if (distanceToWater(px, pz) < CAMP_WATER_CLEAR) {
          prevPost = null;
          continue;
        }
        const postH = 2.5 + ((i % 3) - 1) * 0.22;
        const post = shadowMesh(this.root, new THREE.CylinderGeometry(0.19, 0.24, postH, 6), i % 2 === 0 ? this.shared.logMat : this.shared.barkDark, px, postH / 2, pz);
        post.rotation.y = i;
        const tip = shadowMesh(this.root, new THREE.ConeGeometry(0.2, 0.42, 5), this.shared.stumpTopMat, px, postH + 0.18, pz);
        tip.rotation.y = i * 0.5;
        if (i % 6 === 2) {
          const rope = shadowMesh(this.root, new THREE.TorusGeometry(0.24, 0.045, 4, 7), gameMaterial(0x8a6a46, { roughness: 0.96 }), px, 1.65, pz);
          rope.rotation.x = Math.PI / 2;
          if (prevPost) {
            this.colliders.push({ x: prevPost.x, z: prevPost.z, x2: px, z2: pz, radius: 0.28, tag: 'palisade' });
          }
        }
        prevPost = { x: px, z: pz };
      }
    }
    // Global road + water guard: every camp prop stays at least 5.5 units from dirt roads
    // and at least 4.5 units from river/lake water.
    const tentA = this.roadSafePoint(outpost.x + 10, outpost.z - 12, 6.0, CAMP_WATER_CLEAR);
    const tentB = this.roadSafePoint(outpost.x + 6, outpost.z + 13, 6.0, CAMP_WATER_CLEAR);
    this.buildTentProp(tentA.x, tentA.z, 0.92);
    this.buildTentProp(tentB.x, tentB.z, -0.9);
    this.colliders.push({ x: tentA.x, z: tentA.z, radius: 2.1, tag: 'outpost-tent' });
    this.colliders.push({ x: tentB.x, z: tentB.z, radius: 2.1, tag: 'outpost-tent' });
    const bannerA = this.roadSafePoint(outpost.x - 14, outpost.z + 4, 5.5, CAMP_WATER_CLEAR);
    const bannerB = this.roadSafePoint(outpost.x + 2, outpost.z - 16, 5.5, CAMP_WATER_CLEAR);
    this.buildBannerProp(bannerA.x, bannerA.z, -1, 0.4);
    this.buildBannerProp(bannerB.x, bannerB.z, 1, 2.2);
    this.colliders.push({ x: bannerA.x, z: bannerA.z, radius: 0.4, tag: 'outpost-banner' });
    this.colliders.push({ x: bannerB.x, z: bannerB.z, radius: 0.4, tag: 'outpost-banner' });
    const totem = this.roadSafePoint(outpost.x - 4, outpost.z - 15, 5.5, CAMP_WATER_CLEAR);
    this.buildTotemProp(totem.x, totem.z);
    this.colliders.push({ x: totem.x, z: totem.z, radius: 0.65, tag: 'outpost-totem' });
    for (const [sx, sz, h] of [[outpost.x - 15, outpost.z - 4, 2.1], [outpost.x - 6, outpost.z - 14, 2.0], [outpost.x + 4, outpost.z + 12, 2.2], [outpost.x - 16, outpost.z + 8, 1.9]] as const) {
      const spike = this.roadSafePoint(sx, sz, 5.5, CAMP_WATER_CLEAR);
      this.buildSkullSpikeProp(spike.x, spike.z, h);
    }

    // Murkwater Fen: dark pools, lily pads and reeds.
    const fen = zoneOf('fen');
    // Reuse the exact collidable water-body positions so no pool is ever walkable.
    const pools = WATER_BODIES.filter((body) => body.id.startsWith('fen-pool')).map((body) => ({
      x: body.x,
      z: body.z,
      r: Math.min(body.rx, body.rz),
    }));
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0x4f9998,
      map: this.waterMap ?? undefined,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const fenFoamPositions: number[] = [];
    const fenFoamUvs: number[] = [];
    let fenFoamCount = 0;
    for (const pool of pools) {
      const poolGeo = new THREE.CircleGeometry(pool.r, 18);
      const poolUv = poolGeo.getAttribute('uv');
      for (let i = 0; i < poolUv.count; i++) {
        poolUv.setXY(i, poolUv.getX(i) * pool.r * 0.62, poolUv.getY(i) * pool.r * 0.62);
      }
      poolUv.needsUpdate = true;
      const mesh = new THREE.Mesh(poolGeo, poolMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pool.x, WATER_Y, pool.z);
      mesh.receiveShadow = true;
      mesh.renderOrder = -3;
      this.root.add(mesh);
      // The pool gets a patchy foam ring from the same shared foam material.
      if (this.waterFoamMat) {
        const segs = 20;
        for (let s = 0; s < segs; s++) {
          const a0 = (s / segs) * TAU;
          const a1 = ((s + 1) / segs) * TAU;
          const p0i = [pool.x + Math.cos(a0) * pool.r * 0.92, pool.z + Math.sin(a0) * pool.r * 0.92] as const;
          const p0o = [pool.x + Math.cos(a0) * pool.r * 1.03, pool.z + Math.sin(a0) * pool.r * 1.03] as const;
          const p1i = [pool.x + Math.cos(a1) * pool.r * 0.92, pool.z + Math.sin(a1) * pool.r * 0.92] as const;
          const p1o = [pool.x + Math.cos(a1) * pool.r * 1.03, pool.z + Math.sin(a1) * pool.r * 1.03] as const;
          const u0 = (s / segs) * 2;
          const u1 = ((s + 1) / segs) * 2;
          const y = WATER_Y + 0.004;
          const quad: Array<[number, number, number, number]> = [
            [p0i[0], p0i[1], u0, 0], [p0o[0], p0o[1], u0, 1], [p1i[0], p1i[1], u1, 0],
            [p1i[0], p1i[1], u1, 0], [p0o[0], p0o[1], u0, 1], [p1o[0], p1o[1], u1, 1],
          ];
          for (const [fx, fz, fu, fv] of quad) {
            fenFoamPositions.push(fx, y, fz);
            fenFoamUvs.push(fu, fv);
          }
        }
        fenFoamCount += 1;
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + rng() * 0.4;
        const rx = pool.x + Math.cos(a) * pool.r;
        const rz = pool.z + Math.sin(a) * pool.r;
        const rimR = 0.3 + rng() * 0.2;
        const rim = shadowMesh(this.root, ensureRockBoxUV(new THREE.DodecahedronGeometry(rimR, 0)), this.shared.rockMats[1], rx, 0.14, rz);
        rim.scale.set(1.2, 0.55, 1.0);
        rim.rotation.y = rng() * TAU;
        if (rimR * 2 * 1.2 > 0.45) {
          this.colliders.push({ x: rx, z: rz, radius: rimR * 1.2 * 0.85, tag: 'scatter-rock' });
        }
      }
      for (let i = 0; i < 4; i++) {
        const a = rng() * TAU;
        const rr = rng() * pool.r * 0.68;
        const pad = shadowMesh(this.root, new THREE.CylinderGeometry(0.28 + rng() * 0.16, 0.28, 0.035, 7), gameMaterial(0x4f8554, { roughness: 0.9 }), pool.x + Math.cos(a) * rr, WATER_Y + 0.014, pool.z + Math.sin(a) * rr);
        pad.scale.z = 0.9;
      }
      for (let i = 0; i < 3; i++) {
        const a = rng() * TAU;
        const rx = pool.x + Math.cos(a) * (pool.r + 0.3);
        const rz = pool.z + Math.sin(a) * (pool.r + 0.3);
        for (let j = 0; j < 3; j++) {
          const reed = shadowMesh(this.root, new THREE.ConeGeometry(0.035, 0.8 + rng() * 0.4, 4), gameMaterial(0x6d8a55, { roughness: 0.95 }), rx + (j - 1) * 0.13, 0.48, rz + (j % 2) * 0.1);
          reed.rotation.z = (rng() - 0.5) * 0.2;
        }
      }
    }
    if (fenFoamCount > 0 && this.waterFoamMat && fenFoamPositions.length > 0) {
      const foamGeo = new THREE.BufferGeometry();
      foamGeo.setAttribute('position', new THREE.Float32BufferAttribute(fenFoamPositions, 3));
      foamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fenFoamUvs, 2));
      foamGeo.computeVertexNormals();
      const fenFoam = new THREE.Mesh(foamGeo, this.waterFoamMat);
      fenFoam.name = 'FenPoolFoam';
      fenFoam.renderOrder = 1;
      this.root.add(fenFoam);
    }
    // A broken canoe by the reed beds.
    {
      const canoe = new THREE.Group();
      canoe.position.set(fen.x - 24, 0, fen.z + 16);
      canoe.rotation.y = 0.5;
      this.root.add(canoe);
      shadowMesh(canoe, new THREE.BoxGeometry(1.1, 0.32, 3.0), this.shared.plankMats[1], 0, 0.22, 0);
      shadowMesh(canoe, new THREE.BoxGeometry(0.85, 0.2, 2.6), this.shared.logMat, 0, 0.3, 0);
      shadowMesh(canoe, new THREE.ConeGeometry(0.55, 0.9, 4), this.shared.plankMats[0], 0, 0.2, 1.85).rotation.x = Math.PI / 2;
    }

    // Scorched Summit: lava pools, obsidian spires and ember stones.
    const summit = zoneOf('summit');
    const lavaMat = gameMaterial(0xff5a1f, { emissive: 0xe03c10, emissiveIntensity: 1.35, roughness: 0.6, ...GROUND_OVERLAY_OFFSET });
    const lavaMat2 = gameMaterial(0xffa23f, { emissive: 0xd95712, emissiveIntensity: 1.1, roughness: 0.65, ...GROUND_OVERLAY_OFFSET });
    this.lavaMats.push(lavaMat, lavaMat2);
    const lavaPools = [
      { x: summit.x - 24, z: summit.z + 12, r: 2.2 }, { x: summit.x + 22, z: summit.z - 14, r: 2.6 },
      { x: summit.x - 20, z: summit.z - 16, r: 2.0 }, { x: summit.x + 25, z: summit.z + 10, r: 1.8 },
    ];
    for (const pool of lavaPools) {
      const poolMesh = new THREE.Mesh(new THREE.CircleGeometry(pool.r, 12), lavaMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(pool.x, ROAD_Y, pool.z);
      this.root.add(poolMesh);
      const core = new THREE.Mesh(new THREE.CircleGeometry(pool.r * 0.5, 10), lavaMat2);
      core.rotation.x = -Math.PI / 2;
      core.position.set(pool.x + 0.2, ROAD_Y + 0.004, pool.z - 0.1);
      this.root.add(core);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + rng() * 0.3;
        const rim = shadowMesh(this.root, new THREE.DodecahedronGeometry(0.32 + rng() * 0.2, 0), gameMaterial(0x2c2624, { roughness: 0.98 }), pool.x + Math.cos(a) * pool.r, 0.14, pool.z + Math.sin(a) * pool.r);
        rim.scale.set(1.15, 0.62, 1.0);
        rim.rotation.y = rng() * TAU;
      }
    }
    const obsidianSpots = [[summit.x - 24, summit.z + 2], [summit.x + 20, summit.z - 8], [summit.x - 6, summit.z + 18]] as const;
    for (const [sx, sz] of obsidianSpots) {
      const group = new THREE.Group();
      group.position.set(sx, 0, sz);
      this.root.add(group);
      const mat = gameMaterial(0x221f22, { roughness: 0.55, metalness: 0.35 });
      const spire = shadowMesh(group, new THREE.ConeGeometry(0.95, 4.2 + rng() * 1.2, 5), mat, 0, 2.1, 0);
      spire.rotation.y = rng() * 2;
      spire.rotation.z = (rng() - 0.5) * 0.2;
      shadowMesh(group, new THREE.ConeGeometry(0.55, 2.4, 5), mat, 0.75, 1.2, 0.25).rotation.z = -0.32;
      shadowMesh(group, new THREE.OctahedronGeometry(0.2, 0), this.shared.glowOrange, 0.1, 1.5, 0.55).scale.set(0.5, 1.6, 0.5);
      this.colliders.push({ x: sx, z: sz, radius: 1.25, tag: 'obsidian-spire' });
    }
    // Scattered glowing ember stones.
    for (let i = 0; i < 8; i++) {
      const a = rng() * TAU;
      const r = 8 + rng() * 18;
      const sx = summit.x + Math.cos(a) * r;
      const sz = summit.z + Math.sin(a) * r;
      if (this.distanceToAnyRoad(sx, sz) < 5) continue;
      if (Math.hypot(sx - CALDERA_CLEARING.x, sz - CALDERA_CLEARING.z) <= CALDERA_CLEARING.clearRadius) continue;
      const ember = shadowMesh(this.root, new THREE.DodecahedronGeometry(0.2 + rng() * 0.18, 0), i % 2 === 0 ? lavaMat : this.shared.glowOrange, sx, 0.12, sz);
      ember.scale.y = 0.55;
      ember.rotation.y = rng() * TAU;
    }
  }

  /** Lightweight animated ambient props: waterwheel, fish, critters, birds, steam, rune rings. */
  private buildAmbientLife(): void {
    const root = new THREE.Group();
    root.name = 'AmbientLife';
    this.root.add(root);
    this.ambientLifeRoot = root;
    const wood = gameMaterial(0x8b5a2b, { roughness: 0.88 });
    const darkWood = gameMaterial(0x6b4223, { roughness: 0.92 });
    // --- Rotating wooden waterwheel on the Emberwood east river bank beside the Blacksmith.
    {
      const wheelGroup = new THREE.Group();
      wheelGroup.name = 'EmberwoodWaterwheel';
      wheelGroup.position.set(46.6, 0, 29.0);
      wheelGroup.rotation.y = Math.PI / 2;
      root.add(wheelGroup);
      for (const side of [-1, 1]) {
        shadowMesh(wheelGroup, new THREE.BoxGeometry(0.18, 3.0, 0.18), darkWood, side * 0.86, 1.45, -1.25).rotation.x = 0.32;
        shadowMesh(wheelGroup, new THREE.BoxGeometry(0.18, 3.0, 0.18), darkWood, side * 0.86, 1.45, 1.25).rotation.x = -0.32;
      }
      shadowMesh(wheelGroup, new THREE.BoxGeometry(2.1, 0.16, 0.16), darkWood, 0, 2.85, 0);
      const pivot = new THREE.Group();
      pivot.position.set(0, 1.25, 0);
      pivot.name = 'WaterwheelPivot';
      wheelGroup.add(pivot);
      this.waterwheelPivot = pivot;
      const rimMat = wood;
      for (const x of [-0.34, 0.34]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.085, 5, 20), rimMat);
        rim.position.x = x;
        rim.castShadow = true;
        pivot.add(rim);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.0, 0.09), wood);
        spoke.rotation.x = a;
        pivot.add(spoke);
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.1), darkWood);
        paddle.position.set(0, Math.sin(a) * 1.55, Math.cos(a) * 1.55);
        paddle.rotation.x = a;
        paddle.castShadow = true;
        pivot.add(paddle);
      }
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.3, 7), darkWood);
      axle.rotation.z = Math.PI / 2;
      pivot.add(axle);
    }
    // --- Leaping silver fish + expanding white splash ripples at every fishing spot.
    const silver = new THREE.MeshStandardMaterial({ color: 0xd8e4ec, metalness: 0.65, roughness: 0.24 });
    for (let i = 0; i < FISHING_SPOTS.length; i++) {
      const spot = FISHING_SPOTS[i];
      const fish = new THREE.Group();
      fish.name = `LeapingFish-${spot.id}`;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), silver);
      body.scale.set(1.75, 0.62, 0.5);
      fish.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 5), silver);
      tail.position.x = -0.32;
      tail.rotation.z = -Math.PI / 2;
      fish.add(tail);
      fish.visible = false;
      root.add(fish);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 14), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(spot.x, 0.08, spot.z);
      ring.renderOrder = 2;
      root.add(ring);
      const a = spot.facing ?? 0;
      this.ambientFish.push({ fish, ring, ringMat, x: spot.x, z: spot.z, dx: Math.sin(a), dz: Math.cos(a), phase: i * 1.37 });
    }
    // --- Blue dragonflies above riverbank reeds.
    const dragonBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.4, roughness: 0.4 });
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xd9f4ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const dragonSpots: Array<[number, number]> = [[47, 8], [51, 29], [47, 49], [37, 71], [-49, 12], [-48, 38], [-43, 59], [-66, 101]];
    for (let i = 0; i < dragonSpots.length; i++) {
      const [dx, dz] = dragonSpots[i];
      const fly = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.34, 5), dragonBlue);
      body.rotation.z = Math.PI / 2;
      fly.add(body);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.09), wingMat);
        wing.position.set(0.02, 0.04, side * 0.13);
        wing.rotation.x = side * 0.25;
        fly.add(wing);
      }
      root.add(fly);
      this.ambientFlyers.push({ node: fly, kind: 'dragonfly', cx: dx, cz: dz, y: 0.85 + (i % 3) * 0.16, radius: 1.5 + (i % 2) * 0.7, speed: 1.5 + (i % 3) * 0.3, phase: i * 1.9 });
    }
    // --- Golden-white meadow butterflies over Sunvale crops and wildflowers.
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd75e, side: THREE.DoubleSide, toneMapped: false });
    const creamMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, side: THREE.DoubleSide, toneMapped: false });
    for (let i = 0; i < 12; i++) {
      const fly = new THREE.Group();
      const mat = i % 2 === 0 ? goldMat : creamMat;
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.12), mat);
        wing.position.z = side * 0.075;
        wing.rotation.x = side * 0.55;
        fly.add(wing);
      }
      root.add(fly);
      const bx = SUNVALE.x - 22 + (i * 5.3) % 44;
      const bz = SUNVALE.z - 22 + (i * 7.1) % 36;
      this.ambientFlyers.push({ node: fly, kind: 'butterfly', cx: bx, cz: bz, y: 0.95 + (i % 3) * 0.28, radius: 1.0 + (i % 3) * 0.45, speed: 0.8 + (i % 3) * 0.22, phase: i * 1.3 });
    }
    // --- 3-4 high-circling birds gliding slowly overhead.
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2b3440, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.34), birdMat);
        wing.position.x = side * 0.62;
        wing.rotation.z = side * 0.22;
        bird.add(wing);
      }
      root.add(bird);
      this.ambientFlyers.push({ node: bird, kind: 'bird', cx: i < 2 ? 0 : 55, cz: i < 2 ? 45 : 120, y: 24 + i * 2.5, radius: 15 + i * 4.5, speed: 0.11 + i * 0.025, phase: i * 1.7 });
    }
    // --- Hearth cauldron steam and bubbles at Village Tavern and Forest Wayfarer Inn.
    const steamSpots: Array<[number, number]> = [[-16, 58], [-63, 40]];
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
    for (let s = 0; s < steamSpots.length; s++) {
      const [sx, sz] = steamSpots[s];
      for (let i = 0; i < 7; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), steamMat);
        puff.name = 'HearthSteam';
        root.add(puff);
        this.ambientSteamPuffs.push({ node: puff, x: sx + ((i % 3) - 1) * 0.18, y: 2.05, z: sz + ((i * 7) % 3 - 1) * 0.16, phase: i / 7, rise: 2.4, bubble: false });
      }
      for (let i = 0; i < 3; i++) {
        const bub = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), bubbleMat);
        bub.name = 'HearthBubble';
        root.add(bub);
        this.ambientSteamPuffs.push({ node: bub, x: sx + (i - 1) * 0.22, y: 1.72, z: sz + 0.12, phase: i * 0.33, rise: 0.5, bubble: true });
      }
    }
    // --- Counter-rotating rune rings + rising arcane motes at shrine / obelisk / rift sites.
    const runeSpecs = [
      { x: STATION_BY_ID.get('trial_obelisk')?.x ?? 0, z: STATION_BY_ID.get('trial_obelisk')?.z ?? 0, color: 0x67e8f9 },
      { x: STATION_BY_ID.get('altar')?.x ?? 0, z: STATION_BY_ID.get('altar')?.z ?? 0, color: 0xc084fc },
    ];
    for (const spec of runeSpecs) {
      const base = new THREE.Group();
      base.position.set(spec.x, 1.25, spec.z);
      base.name = 'ShrineRuneRings';
      root.add(base);
      for (let r = 0; r < 2; r++) {
        const ring = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false });
        const torus = new THREE.Mesh(new THREE.TorusGeometry(1.25 + r * 0.42, 0.035, 5, 22), mat);
        torus.rotation.x = Math.PI / 2;
        ring.add(torus);
        for (let m = 0; m < 5; m++) {
          const a = (m / 5) * Math.PI * 2;
          const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), mat);
          mote.position.set(Math.cos(a) * (1.25 + r * 0.42), 0.15 + r * 0.28, Math.sin(a) * (1.25 + r * 0.42));
          ring.add(mote);
        }
        base.add(ring);
        this.ambientRuneRings.push({ node: ring, speed: r === 0 ? 0.55 : -0.38 });
      }
    }
  }

  private updateAmbientLife(time: number, dt: number): void {
    const root = this.ambientLifeRoot;
    if (!root) return;
    const hidden = Boolean(this.activeDungeonId || this.activeRobot);
    root.visible = !hidden;
    if (hidden) return;
    if (this.waterwheelPivot) this.waterwheelPivot.rotation.z -= dt * 0.9;
    for (const f of this.ambientFish) {
      const period = 4.2;
      const cycle = ((time + f.phase) % period + period) % period;
      const t = cycle / period;
      const leap = t < 0.28 ? Math.sin((t / 0.28) * Math.PI) : 0;
      f.fish.visible = leap > 0.01;
      if (f.fish.visible) {
        f.fish.position.set(f.x + f.dx * (t / 0.28) * 2.4, 0.1 + leap * 1.15, f.z + f.dz * (t / 0.28) * 2.4);
        f.fish.rotation.y = Math.atan2(f.dx, f.dz) - Math.PI / 2;
        f.fish.rotation.z = Math.cos((t / 0.28) * Math.PI) * 0.55;
      }
      const ringLife = t < 0.65 ? 1 - t / 0.65 : 0;
      f.ring.visible = ringLife > 0.01;
      if (f.ring.visible) {
        const sc = 0.45 + t * 4.2;
        f.ring.scale.setScalar(sc);
        f.ringMat.opacity = ringLife * 0.7;
      }
    }
    for (const fly of this.ambientFlyers) {
      if (fly.kind === 'bird') {
        const a = time * fly.speed + fly.phase;
        fly.node.position.set(fly.cx + Math.cos(a) * fly.radius, fly.y + Math.sin(time * 0.5 + fly.phase) * 0.8, fly.cz + Math.sin(a) * fly.radius);
        fly.node.rotation.y = -a;
      } else {
        const a = time * fly.speed + fly.phase;
        const rx = fly.radius;
        const rz = fly.radius * 0.7;
        fly.node.position.set(
          fly.cx + Math.cos(a) * rx + Math.sin(a * 2.3) * 0.35,
          fly.y + Math.sin(time * 2.4 + fly.phase) * (fly.kind === 'dragonfly' ? 0.14 : 0.22),
          fly.cz + Math.sin(a * 0.85) * rz,
        );
        fly.node.rotation.y = a * 1.3;
      }
    }
    for (const ring of this.ambientRuneRings) ring.node.rotation.y = time * ring.speed;
    for (const puff of this.ambientSteamPuffs) {
      const t = ((time * (puff.bubble ? 0.55 : 0.36) + puff.phase) % 1 + 1) % 1;
      puff.node.position.set(
        puff.x + Math.sin(time * 1.2 + puff.phase * 9) * (puff.bubble ? 0.04 : 0.16 * t),
        puff.y + t * puff.rise,
        puff.z + Math.cos(time * 0.9 + puff.phase * 7) * (puff.bubble ? 0.04 : 0.12 * t),
      );
      const sc = puff.bubble ? 0.6 + t * 0.6 : 0.25 + Math.sin(Math.PI * t) * 1.0;
      puff.node.scale.setScalar(sc);
    }
  }

  private buildTentProp(x: number, z: number, rotationToCentre: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotationToCentre;
    this.root.add(group);
    // Prefer the sculpted KayKit tent mesh, grounded flush at y = 0 and tinted
    // warm buckskin tan so it matches the ranger camp palette.
    const sculptedTent = addKaykitModelMesh(group, 'prop.kaykitTent', 2.75, 0, 0, 0, 0, 'KaykitRangerTent');
    if (sculptedTent) {
      const buckskin = new THREE.Color(0xa4784e);
      sculptedTent.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          if (std && std.color) {
            std.color.lerp(buckskin, 0.5);
            std.needsUpdate = true;
          }
        }
      });
      return;
    }
    const boneMat = gameMaterial(0xe2d4b8, { roughness: 0.8 });

    const coneRadius = 2.4;
    const coneHeight = 4.0;
    const coneSlope = Math.atan2(coneRadius, coneHeight);
    const coneSegments = 6;
    // Hex cone with flat faces centred on +Z (front) and -Z (back); solving the
    // circumradius from cos(30°) makes each face apothem exactly coneRadius.
    // thetaStart = -30° places the UV seam on a vertex so the front doorway sits
    // cleanly inside the first texture panel.
    const circumRadius = coneRadius / Math.cos(Math.PI / coneSegments);
    const surfaceZ = (y: number): number =>
      coneRadius * (1 - Math.min(coneHeight, Math.max(0, y)) / coneHeight);

    // Doorway, stitched seams and leather patches are painted straight onto the
    // cone canvas texture so nothing floats off the tapering surface.
    const hideTexture = makeTeepeeConeTexture();
    const hideMat = gameMaterial(hideTexture ? 0xffffff : 0xa4784e, {
      roughness: 0.97,
      side: THREE.DoubleSide,
      map: hideTexture ?? undefined,
    });
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(circumRadius, coneHeight, coneSegments, 1, true, -Math.PI / coneSegments),
      hideMat,
    );
    body.name = 'RangerTeepeeBody';
    body.userData.noStaticMerge = true;
    body.position.set(0, coneHeight / 2, 0);
    body.scale.set(1.08, 1, 1.0);
    body.castShadow = false;
    body.receiveShadow = false;
    group.add(body);

    // Shortened warm cedar-oak poles terminate cleanly inside the upper peak.
    const poleMat = gameMaterial(0x8b5a2b, { roughness: 0.86 });
    const poleCenterY = coneHeight - 0.62;
    for (let i = 0; i < 3; i++) {
      const azimuth = (i / 3) * Math.PI * 2 + 0.45;
      const pole = shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.065, 1.45, 5), poleMat, 0, poleCenterY, 0);
      pole.rotation.x = Math.sin(azimuth) * 0.22;
      pole.rotation.z = Math.cos(azimuth) * 0.22;
    }

    // Skull and charms sit on the front canvas face instead of floating free.
    const skullY = 3.3;
    const skull = shadowMesh(group, new THREE.IcosahedronGeometry(0.21, 1), boneMat, 0, skullY, surfaceZ(skullY) + 0.12);
    skull.scale.set(0.9, 1.05, 0.88);
    for (const side of [-1, 1] as const) {
      const charmY = 1.65;
      const charm = shadowMesh(
        group,
        new THREE.CylinderGeometry(0.035, 0.02, 0.6, 5),
        boneMat,
        side * 0.62,
        charmY,
        surfaceZ(charmY) + 0.04,
      );
      charm.rotation.x = -coneSlope;
      charm.rotation.z = side * 0.12;
    }
  }

  private buildBannerProp(x: number, z: number, side: number, phase: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    this.root.add(group);
    shadowMesh(group, new THREE.CylinderGeometry(0.075, 0.095, 3.55, 6), this.shared.logMat, 0, 1.78, 0);
    shadowMesh(group, new THREE.ConeGeometry(0.12, 0.36, 5), gameMaterial(0xc7b58e, { roughness: 0.6, metalness: 0.2 }), 0, 3.72, 0);
    shadowMesh(group, new THREE.DodecahedronGeometry(0.2, 0), this.shared.rockMats[1], 0, 0.14, 0).scale.set(1.2, 0.6, 1.1);
    shadowMesh(group, new THREE.IcosahedronGeometry(0.2, 1), gameMaterial(0xe2d4b8, { roughness: 0.8 }), 0, 3.43, 0.1).scale.set(0.9, 1.05, 0.85);
    const pivot = new THREE.Group();
    pivot.position.set(0, 3.16, 0.06);
    pivot.scale.x = side;
    group.add(pivot);
    const flagMat = new THREE.MeshLambertMaterial({ color: 0xa63a30, side: THREE.DoubleSide, flatShading: true });
    const flagGeo = triangleGeometry([[0.03, 0, 0], [1.18, -0.2, 0.05], [0.97, -0.64, 0.08], [0.58, -0.54, 0.04], [0.42, -0.88, 0.06], [0.03, -0.82, 0]]);
    flagGeo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
    shadowMesh(pivot, flagGeo, flagMat, 0, 0, 0);
    shadowMesh(pivot, new THREE.OctahedronGeometry(0.14, 0), gameMaterial(0xe2d4b8, { roughness: 0.8 }), 0.52, -0.43, 0.07).scale.set(0.9, 1.0, 0.28);
    this.flagPivots.push({ pivot, base: 0, phase });
  }

  private buildTotemProp(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = 0.45;
    this.root.add(group);
    const paintRed = gameMaterial(0x933d31, { roughness: 0.9 });
    const paintTeal = gameMaterial(0x3f7d77, { roughness: 0.9 });
    const boneMat = gameMaterial(0xe2d4b8, { roughness: 0.8 });
    shadowMesh(group, new THREE.DodecahedronGeometry(0.56, 0), this.shared.rockMats[1], 0, 0.24, 0).scale.set(1.25, 0.62, 1.15);
    shadowMesh(group, new THREE.CylinderGeometry(0.27, 0.36, 2.15, 6), this.shared.logMat, 0, 1.31, 0);
    shadowMesh(group, new THREE.TorusGeometry(0.31, 0.07, 4, 7), paintTeal, 0, 1.52, 0).rotation.x = Math.PI / 2;
    shadowMesh(group, new THREE.TorusGeometry(0.28, 0.06, 4, 7), paintRed, 0, 0.96, 0).rotation.x = Math.PI / 2;
    shadowMesh(group, new THREE.BoxGeometry(0.66, 0.64, 0.5), paintRed, 0, 2.52, 0.03);
    shadowMesh(group, new THREE.BoxGeometry(0.5, 0.16, 0.56), this.shared.logMat, 0, 2.9, 0.05);
    shadowMesh(group, new THREE.BoxGeometry(0.32, 0.17, 0.58), boneMat, 0, 2.15, 0.06);
    for (const side of [-1, 1] as const) {
      const horn = shadowMesh(group, new THREE.ConeGeometry(0.11, 0.62, 5), boneMat, side * 0.42, 2.95, 0.02);
      horn.rotation.z = -side * 0.72;
      const eyeMat = new THREE.MeshLambertMaterial({ color: 0xff6b3c, emissive: 0xff4a1a, emissiveIntensity: 1.7 });
      const eye = shadowMesh(group, new THREE.OctahedronGeometry(0.075, 0), eyeMat, side * 0.15, 2.58, 0.3);
      eye.scale.set(1.2, 0.8, 0.5);
      this.totemEyes.push(eye);
    }
    for (let i = -1; i <= 1; i++) {
      const tooth = shadowMesh(group, new THREE.ConeGeometry(0.04, 0.13, 4), boneMat, i * 0.11, 2.29, 0.32);
      tooth.rotation.x = Math.PI;
    }
  }

  private buildSkullSpikeProp(x: number, z: number, height: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    this.root.add(group);
    shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.075, height, 5), this.shared.logMat, 0, height / 2, 0);
    const skull = shadowMesh(group, new THREE.IcosahedronGeometry(0.18, 1), gameMaterial(0xe2d4b8, { roughness: 0.8 }), 0, height + 0.06, 0.02);
    skull.scale.set(0.9, 1.05, 0.85);
    skull.rotation.y = x;
  }

  private buildFireflies(): THREE.Points { return buildFireflies.call(this as unknown as WorldBuilderThis); }

  // ---------------------------------------------------------------------------
  // Trees and ore boulders
  // ---------------------------------------------------------------------------

  private bakeColoredGeometry(group: THREE.Group): THREE.BufferGeometry {
    group.updateMatrixWorld(true);
    const geometries: THREE.BufferGeometry[] = [];
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = Array.isArray(object.material) ? object.material[0] : object.material;
      const color = (material as THREE.MeshLambertMaterial).color ?? new THREE.Color(1, 1, 1);
      object.updateMatrixWorld(true);
      const source = object.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      const keepsColor = Boolean(geometry.getAttribute('color'));
      for (const name of Object.keys(geometry.attributes)) {
        if (name !== 'position' && name !== 'normal' && !(keepsColor && name === 'color')) geometry.deleteAttribute(name);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      geometry.applyMatrix4(object.matrixWorld);
      if (!keepsColor) {
        const count = geometry.getAttribute('position').count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          colors[i * 3] = color.r;
          colors[i * 3 + 1] = color.g;
          colors[i * 3 + 2] = color.b;
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      geometries.push(geometry);
    });
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    const result = merged ?? new THREE.BufferGeometry();
    result.computeBoundingBox();
    result.computeBoundingSphere();
    return result;
  }

  /**
   * Baked CC0 tree mesh (Quaternius) recoloured into the game's biome palette.
   * Returns the gameplay anchor height, or null so the procedural tree is used.
   */
  private buildGltfTreeVisual(treeKind: TreeKind, visual: THREE.Group, variant = 0): number | null {
    const shared = this.shared;
    const specs: Record<TreeKind, { key: GltfKey; height: number; trunk: number; leaf: number }> = {
      normal: { key: 'prop.kaykitTree', height: 5.05, trunk: 0x6b4423, leaf: 0x3d8c2e },
      oak: { key: 'prop.kaykitTreeOak', height: 5.25, trunk: 0x6b4423, leaf: 0x3d8c2e },
      birch: { key: 'prop.kaykitTreeBirch', height: 5.7, trunk: 0xd8d2c4, leaf: 0x62a83a },
      pine: { key: 'prop.kaykitTreePine', height: 5.5, trunk: 0x6b4423, leaf: 0x2f7a24 },
      willow: { key: 'prop.kaykitTreeWillow', height: 5.1, trunk: 0x6b4423, leaf: 0x55a630 },
      yew: { key: 'prop.kaykitTreeBirch', height: 6.05, trunk: 0x6b4423, leaf: 0x2f7a24 },
      magic: { key: 'prop.kaykitTreeMagic', height: 6.35, trunk: 0x6b4423, leaf: 0x7c3aed },
    };
    const spec = specs[treeKind];
    if (!spec) return null;
    // Triangle budget per kind: the CC0 trees have 350-2900 triangles each and
    // hundreds are merged into the chunk meshes, so they are simplified to a
    // stylised low-poly count that keeps phones at 60 FPS.
    const budgets: Record<TreeKind, number> = { normal: 300, oak: 340, birch: 300, pine: 280, willow: 320, yew: 240, magic: 300 };
    // Bright natural forest foliage per prototype; Magic trees stay vivid violet.
    const leaf = new THREE.Color(spec.leaf);
    const v = ((variant % 4) + 4) % 4;
    const targets = treeKind === 'magic'
      ? [0x7c3aed, 0x7c3aed, 0x7c3aed, 0x7c3aed]
      : [0x3d8c2e, 0x2f7a24, 0x55a630, 0x3d8c2e];
    if (treeKind === 'birch') leaf.setHex(0x76b943);
    leaf.lerp(new THREE.Color(targets[v]), treeKind === 'magic' ? 0.85 : 0.55);
    const parts = bakedTreeParts(spec.key, {
      height: spec.height,
      leafColor: leaf.getHex(),
      maxTriangles: budgets[treeKind],
    });
    if (parts?.leaf) {
      if (!loggedTreeGlbKeys.has(spec.key)) {
        loggedTreeGlbKeys.add(spec.key);
        console.info(`[Wayward Reach] KayKit Forest Nature tree loaded: ${GLTF_URLS[spec.key]}`);
      }
      this.pendingTreeParts = parts;
      return spec.height;
    }
    const geometry = bakedPropGeometry(spec.key, {
      height: spec.height,
      trunkColor: spec.trunk,
      leafColor: leaf.getHex(),
      maxTriangles: budgets[treeKind],
    });
    if (!geometry) return null;
    const mesh = new THREE.Mesh(geometry, this.gltfTreeMat);
    mesh.name = `GltfTree-${treeKind}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    visual.add(mesh);
    return spec.height;
  }

  private buildTreePrototype(treeKind: TreeKind, variant: number, visual: THREE.Group, depletedVisual: THREE.Group): number {
    // Loaded KayKit Forest Nature GLTF trees only (Oak/Pine/Birch/Willow/Magic).
    // No procedural sphere/box/cone tree generators remain.
    this.pendingTreeParts = null;
    const anchorY = this.buildGltfTreeVisual(treeKind, visual, variant) ?? 5.05;

    // Chopped stump left behind while the tree regrows: sculpted KayKit Forest
    // Nature cut-tree stump model, tinted bark brown and grounded at y = 0.
    let stumpGeo: THREE.BufferGeometry | null = null;
    try {
      stumpGeo = bakedPropGeometry('prop.kaykitTreeCut', {
        height: 0.72,
        uniformTint: 0x7a5634,
        tintStrength: 0.86,
        maxTriangles: 360,
      });
    } catch {
      stumpGeo = null;
    }
    if (stumpGeo) {
      const stump = new THREE.Mesh(stumpGeo, paintedPropMaterial());
      stump.name = `KaykitStump-${treeKind}`;
      stump.castShadow = true;
      stump.receiveShadow = true;
      depletedVisual.add(stump);
    } else {
      shadowMesh(depletedVisual, new THREE.CylinderGeometry(0.32, 0.44, 0.58, 6), this.shared.trunkMat, 0, 0.29, 0);
      shadowMesh(depletedVisual, new THREE.CylinderGeometry(0.29, 0.32, 0.065, 6), this.shared.stumpTopMat, 0, 0.6, 0);
    }
    depletedVisual.visible = false;

    return anchorY;
  }

  /**
   * Organic, multi-faceted craggy ore boulder (~1.45 wide x 1.05 tall x 1.18 deep)
   * grounded flush at box.min.y = 0. Built from a faceted icosahedron displaced
   * by deterministic ridge noise so it never reads as a hexagonal wall block.
   */
  private makeOreBoulderGeometry(): THREE.BufferGeometry {
    const source = new THREE.IcosahedronGeometry(1, 2);
    const geo = source.index ? source.toNonIndexed() : source;
    if (geo !== source) source.dispose();
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const len = Math.hypot(x, y, z) || 1;
      const nx = x / len;
      const ny = y / len;
      const nz = z / len;
      const phi = Math.atan2(nz, nx);
      // Craggy faceted ridges: broad angular lobes plus finer rock fractures.
      const ridge =
        0.105 * Math.sin(phi * 3 + ny * 2.6) +
        0.07 * Math.cos(phi * 5 - ny * 4.1 + 0.7) +
        0.055 * Math.sin(nx * 4.3 + ny * 5.1 + nz * 3.7) +
        0.04 * Math.cos(nz * 6.1 - nx * 4.7 + ny * 2.9);
      const r = 1 + ridge;
      // Squat the lower third slightly so the boulder sits heavy on the ground.
      const lower = ny < -0.35 ? 0.84 : 1;
      pos.setXYZ(i, nx * r * 0.725, ny * r * 0.525 * lower, nz * r * 0.60);
    }
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const w = Math.max(0.01, box.max.x - box.min.x);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const d = Math.max(0.01, box.max.z - box.min.z);
    geo.scale(1.45 / w, 1.05 / h, 1.18 / d);
    geo.computeBoundingBox();
    const nb = geo.boundingBox!;
    geo.translate(-(nb.min.x + nb.max.x) / 2, -nb.min.y, -(nb.min.z + nb.max.z) / 2);
    geo.deleteAttribute('color');
    geo.deleteAttribute('uv');
    // Non-indexed faces share flat normals, giving crisp multi-faceted crags;
    // box-projected UVs keep Rocks011 colour/normal/roughness maps crisp.
    geo.computeVertexNormals();
    ensureRockBoxUV(geo, 1.0);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  /**
   * Broad, angular, low-profile metallic mineral veins embedded flush in the
   * granite face: 4 faceted slabs (~0.45 wide x 0.20 thick) oriented tangent
   * to the boulder surface normal and sunk ~60% into the rock.
   */
  private makeOreCrystalGeometry(oreTier: OreKind): THREE.BufferGeometry {
    const slabs: THREE.BufferGeometry[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const rx = 0.725;
    const ry = 0.525;
    const rz = 0.60;
    const cy = 0.525;
    const clusterDirs: Array<[number, number, number]> = [
      [0.06, 1.0, 0.1],
      [0.64, 0.6, 0.58],
      [0.7, 0.46, -0.52],
      [-0.6, 0.56, -0.56],
      [-0.64, 0.54, 0.5],
    ];
    const seed = oreTier.length * 1.37;
    // 4 broad veins per boulder.
    for (let c = 0; c < 4; c++) {
      const dir = new THREE.Vector3(clusterDirs[c][0], clusterDirs[c][1], clusterDirs[c][2]).normalize();
      // Center sits just inside the ellipsoid (60% of the 0.20 slab thickness buried).
      const center = new THREE.Vector3(dir.x * rx * 0.94, cy + dir.y * ry * 0.94, dir.z * rz * 0.94);
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(up, c * 1.1 + Math.sin(seed + c) * 0.35));
      const slab = new THREE.CylinderGeometry(0.5, 0.43, 1, 5, 1);
      slab.scale(0.45, 0.2, 0.34);
      slab.applyMatrix4(new THREE.Matrix4().compose(center, q, new THREE.Vector3(1, 1, 1)));
      slabs.push(slab);
    }
    const merged = mergeGeometries(slabs, false) ?? slabs[0];
    for (const slab of slabs) if (slab !== merged) slab.dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  /** Low cracked granite rubble mound (~1.25 wide x 0.32 tall) for depleted veins. */
  private makeOreRubbleGeometry(): THREE.BufferGeometry {
    if (this.oreRubbleGeometry) return this.oreRubbleGeometry;
    const parts: THREE.BufferGeometry[] = [];
    const chunks: Array<[number, number, number, number, number, number, number]> = [
      [0, 0.14, 0, 0.44, 0.78, 0.42, 0.3],
      [-0.38, 0.1, 0.12, 0.3, 0.82, 0.32, 1.1],
      [0.36, 0.1, -0.1, 0.33, 0.72, 0.3, 2.0],
      [-0.12, 0.09, -0.32, 0.3, 0.8, 0.28, 2.7],
      [0.2, 0.08, 0.32, 0.27, 0.76, 0.26, 3.4],
      [-0.48, 0.06, -0.2, 0.22, 0.82, 0.22, 4.1],
      [0.5, 0.06, 0.2, 0.22, 0.78, 0.22, 4.8],
    ];
    for (const [x, y, z, sx, sy, sz, rot] of chunks) {
      const g = new THREE.DodecahedronGeometry(1, 0);
      g.scale(sx, sy, sz);
      g.rotateY(rot);
      g.translate(x, y, z);
      parts.push(g);
    }
    let merged = mergeGeometries(parts, false) ?? parts[0];
    for (const part of parts) if (part !== merged) part.dispose();
    merged.computeBoundingBox();
    const box = merged.boundingBox!;
    const w = Math.max(0.01, box.max.x - box.min.x);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const d = Math.max(0.01, box.max.z - box.min.z);
    merged.scale(1.25 / w, 0.32 / h, 1.02 / d);
    merged.computeBoundingBox();
    const nb = merged.boundingBox!;
    merged.translate(-(nb.min.x + nb.max.x) / 2, -nb.min.y, -(nb.min.z + nb.max.z) / 2);
    merged.deleteAttribute('color');
    merged.deleteAttribute('uv');
    merged = merged.index ? merged.toNonIndexed() : merged;
    merged.computeVertexNormals();
    ensureRockBoxUV(merged, 1.0);
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    this.oreRubbleGeometry = merged;
    return merged;
  }

  private oreRockPbrMaterial(): THREE.MeshStandardMaterial {
    if (this.oreRockMaterial) return this.oreRockMaterial;
    const colorMap = getPbrTexture('rocks011Color');
    const normalMap = getPbrTexture('rocks011Normal');
    const roughMap = getPbrTexture('rocks011Rough');
    const material = new THREE.MeshStandardMaterial({
      color: 0x8c96a4,
      map: colorMap ?? undefined,
      normalMap: normalMap ?? undefined,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: roughMap ?? undefined,
      roughness: 0.85,
      metalness: 0.03,
      vertexColors: false,
      flatShading: true,
    });
    if (colorMap) colorMap.colorSpace = THREE.SRGBColorSpace;
    material.name = 'OreBoulderRocks011';
    this.oreRockMaterial = material;
    return material;
  }

  /** Darker weathered granite #64748b rubble material for mined-out veins. */
  private oreRubblePbrMaterial(): THREE.MeshStandardMaterial {
    if (this.oreRubbleMaterial) return this.oreRubbleMaterial;
    const colorMap = getPbrTexture('rocks011Color');
    const normalMap = getPbrTexture('rocks011Normal');
    const roughMap = getPbrTexture('rocks011Rough');
    const material = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: colorMap ?? undefined,
      normalMap: normalMap ?? undefined,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: roughMap ?? undefined,
      roughness: 0.85,
      metalness: 0.03,
      vertexColors: false,
      flatShading: true,
    });
    if (colorMap) colorMap.colorSpace = THREE.SRGBColorSpace;
    material.name = 'OreRubbleRocks011';
    this.oreRubbleMaterial = material;
    return material;
  }

  private oreCrystalMaterial(oreTier: OreKind): THREE.MeshStandardMaterial {
    const existing = this.oreCrystalMaterials.get(oreTier);
    if (existing) return existing;
    const styles: Record<string, { color: number; emissive?: number; emissiveIntensity?: number; roughness: number; metalness: number }> = {
      copper: { color: 0xd97706, roughness: 0.32, metalness: 0.65 },
      tin: { color: 0xcbd5e1, roughness: 0.3, metalness: 0.7 },
      iron: { color: 0x9a3412, roughness: 0.36, metalness: 0.55 },
      coal: { color: 0x334155, roughness: 0.16, metalness: 0.42 },
      mithril: { color: 0x68b5f8, emissive: 0x2f78b8, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.8 },
      runite: { color: 0x14b8a6, emissive: 0x0f766e, emissiveIntensity: 0.45, roughness: 0.24, metalness: 0.5 },
      titanium: { color: 0xf1f5f9, roughness: 0.22, metalness: 0.75 },
      aether: { color: 0xa855f7, emissive: 0xa855f7, emissiveIntensity: 0.75, roughness: 0.24, metalness: 0.4 },
      overclocked_core: { color: 0xffb347, emissive: 0xff7a1a, emissiveIntensity: 1.1, roughness: 0.24, metalness: 0.45 },
    };
    const style = styles[oreTier as string] ?? styles.copper;
    const material = new THREE.MeshStandardMaterial({
      color: style.color,
      roughness: style.roughness,
      metalness: style.metalness,
      emissive: style.emissive ?? 0x000000,
      emissiveIntensity: style.emissiveIntensity ?? 0,
      flatShading: true,
    });
    material.name = `OreCrystal-${oreTier}`;
    this.oreCrystalMaterials.set(oreTier, material);
    return material;
  }

  private buildRockPrototype(oreTier: OreKind, _variant: number, visual: THREE.Group, depletedVisual: THREE.Group): void {
    const boulder = new THREE.Mesh(this.makeOreBoulderGeometry(), this.oreRockPbrMaterial());
    boulder.name = `OreBoulder-${oreTier}`;
    visual.add(boulder);
    depletedVisual.visible = false;
  }

  /** Builds (once per kind/variant) the baked tree canopy + trunk prototypes. */
  private ensureTreeProto(treeKind: TreeKind, variant: number): string {
    // Four baked colour variants per tree kind give natural per-tree foliage variation.
    const key = `${treeKind}:${((variant % 4) + 4) % 4}`;
    if (this.treeProtos.has(key)) return key;
    const protoVisual = new THREE.Group();
    const protoDepleted = new THREE.Group();
    const anchor = this.buildTreePrototype(treeKind, variant, protoVisual, protoDepleted);
    const parts = this.pendingTreeParts;
    if (parts?.leaf) {
      // Canopy stays a clean stylised green/violet mesh; bark lives on the
      // separate trunk/branch geometry rendered through dedicated PBR bark.
      const leafGeo = parts.leaf;
      leafGeo.translate(0, -0.15, 0);
      leafGeo.computeBoundingBox();
      leafGeo.computeBoundingSphere();
      this.treeProtos.set(key, leafGeo);
      if (parts.trunk) {
        const trunkGeo = parts.trunk;
        trunkGeo.translate(0, -0.15, 0);
        trunkGeo.computeBoundingBox();
        trunkGeo.computeBoundingSphere();
        this.treeTrunkProtos.set(key, trunkGeo);
      }
    } else {
      const protoGeo = this.bakeColoredGeometry(protoVisual);
      // Sink every trunk 0.15 units into the terrain so nothing floats.
      protoGeo.translate(0, -0.15, 0);
      protoGeo.computeBoundingBox();
      protoGeo.computeBoundingSphere();
      this.treeProtos.set(key, protoGeo);
    }
    this.treeProtoAnchor.set(key, anchor);
    if (!this.stumpProto) this.stumpProto = this.bakeColoredGeometry(protoDepleted);
    return key;
  }

  private buildTree(layout: GatherableLayout): void {
    const treeKind = layout.kind as TreeKind;
    const key = this.ensureTreeProto(treeKind, layout.variant);
    const info = TREE_INFO[treeKind];
    const root = new THREE.Group();
    root.name = layout.id;
    const visual = new THREE.Group();
    const depletedVisual = new THREE.Group();
    const anchorY = this.treeProtoAnchor.get(key) ?? 5.0;
    const node: ResourceNode = {
      id: layout.id,
      kind: treeKind,
      oreTier: 'none',
      treeKind,
      fishKind: 'none',
      name: info.name,
      x: layout.x,
      z: layout.z,
      radius: layout.radius,
      anchorY: anchorY * layout.scale,
      hitsLeft: layout.maxHits,
      maxHits: layout.maxHits,
      depleted: false,
      respawnAt: 0,
      shake: 0,
      scale: layout.scale,
      chunkIndex: this.chunkIndexAt(layout.x, layout.z),
      root,
      visual,
      depletedVisual,
      extraTop: null,
    };
    this.trees.push(node);
    this.allNodes.push(node);
    this.nodeById.set(node.id, node);
    // Solid trunk collider in the shared player/entity obstacle solver so no
    // hero, wild animal or enemy can ever walk through a tree trunk.
    const treeCollider: CircleCollider = { x: layout.x, z: layout.z, radius: 0.65, tag: 'tree-trunk' };
    this.colliders.push(treeCollider);
    this.treeColliders.set(node, treeCollider);
    this.registerResourceInstance(node, 'tree', key, layout.rotation, layout.scale);
  }

  private buildRock(layout: GatherableLayout): void {
    const oreTier = layout.oreTier ?? 'copper';
    const key: string = oreTier;
    if (!this.rockProtos.has(key)) {
      this.rockProtos.set(key, this.makeOreBoulderGeometry());
      this.rockCrystalProtos.set(key, this.makeOreCrystalGeometry(oreTier));
    }
    const info = ORE_INFO[oreTier];
    const root = new THREE.Group();
    root.name = layout.id;
    const visual = new THREE.Group();
    const depletedVisual = new THREE.Group();
    const node: ResourceNode = {
      id: layout.id,
      kind: 'rock',
      oreTier,
      treeKind: 'none',
      fishKind: 'none',
      name: info.name,
      x: layout.x,
      z: layout.z,
      radius: layout.radius,
      anchorY: 1.55 * layout.scale,
      hitsLeft: layout.maxHits,
      maxHits: layout.maxHits,
      depleted: false,
      respawnAt: 0,
      shake: 0,
      scale: layout.scale,
      chunkIndex: this.chunkIndexAt(layout.x, layout.z),
      root,
      visual,
      depletedVisual,
      extraTop: null,
    };
    this.rocks.push(node);
    this.allNodes.push(node);
    this.nodeById.set(node.id, node);
    const collider: CircleCollider = { x: node.x, z: node.z, radius: 0.68, tag: 'ore-rock' };
    this.colliders.push(collider);
    this.rockColliders.set(node, collider);
    this.registerResourceInstance(node, 'rock', key, layout.rotation, layout.scale);
  }

  private registerResourceInstance(node: ResourceNode, kind: 'tree' | 'rock', key: string, rotY: number, scale: number): void {
    const protoGeometry = kind === 'tree' ? this.treeProtos.get(key) : this.rockProtos.get(key);
    const bakedHeight = propGeometryHeight(protoGeometry);
    // Ore boulders use a slightly lower height band so their wide 1.25-high
    // craggy silhouette stays low and heavy instead of being upscaled.
    const visualScale = kind === 'rock'
      ? 1.0
      : fitPropScale(bakedHeight, scale, TREE_PROP_HEIGHT_RANGE);
    if (bakedHeight > 1e-6) node.anchorY = bakedHeight * visualScale;
    const base = new THREE.Matrix4().compose(
      new THREE.Vector3(node.x, getTerrainHeight(node.x, node.z), node.z),
      new THREE.Quaternion().setFromAxisAngle(this.yAxis, rotY),
      new THREE.Vector3(visualScale, visualScale, visualScale),
    );
    this.resourceMeta.set(node, { chunkIndex: node.chunkIndex, rotY, scale: visualScale, kind, key, base });
    this.nodeBindings.set(node, { main: [], depleted: [], rotY, scale: visualScale });
  }

  /**
   * Adds one temporary tree/rock mesh per node in its chunk. StaticGeometryBuilder
   * merges all of them into that chunk's single static mesh, so every active
   * chunk costs one draw call instead of dozens of per-type batches.
   */
  private finalizeResourceInstances(): void {
    this.resourceMergeMeshes.clear();
    this.resourceSlots.clear();
    this.treeTrunkSlots.clear();
    const rockGroups = new Map<string, Array<{ node: ResourceNode; meta: { rotY: number; scale: number; key: string; base: THREE.Matrix4 } }>>();
    for (const [node, meta] of this.resourceMeta) {
      if (meta.kind === 'rock') {
        let list = rockGroups.get(meta.key);
        if (!list) {
          list = [];
          rockGroups.set(meta.key, list);
        }
        list.push({ node, meta });
        continue;
      }
      const geometry = this.treeProtos.get(meta.key);
      if (!geometry) continue;
      // Trees use the double-sided canopy material so merged leaves never look
      // inside-out; rocks keep the shared single-sided prop material.
      const mesh = new THREE.Mesh(geometry, meta.kind === 'tree' ? this.gltfTreeMat : this.instancedPropMat);
      mesh.name = this.editable ? node.id : `Resource-${meta.kind}-${meta.key}`;
      if (meta.kind === 'tree') {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      mesh.position.set(node.x, getTerrainHeight(node.x, node.z), node.z);
      mesh.quaternion.setFromAxisAngle(this.yAxis, meta.rotY);
      mesh.scale.setScalar(meta.scale);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      this.chunkGroups[node.chunkIndex].add(mesh);
      this.resourceMergeMeshes.set(mesh, node);
    }
    // Distant/merged canopy batches stay as before; bark gets one instanced
    // batch per tree prototype so all trunks share a handful of draw calls.
    const trunkGroups = new Map<string, Array<{ node: ResourceNode; meta: { rotY: number; scale: number; key: string; base: THREE.Matrix4 } }>>();
    for (const [node, meta] of this.resourceMeta) {
      if (meta.kind !== 'tree' || !this.treeTrunkProtos.has(meta.key)) continue;
      let list = trunkGroups.get(meta.key);
      if (!list) {
        list = [];
        trunkGroups.set(meta.key, list);
      }
      list.push({ node, meta });
    }
    for (const [key, entries] of trunkGroups) {
      const geometry = this.treeTrunkProtos.get(key);
      if (!geometry || entries.length === 0) continue;
      const treeKind = key.split(':')[0] as TreeKind;
      const material = this.barkMaterialFor(treeKind);
      const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
      mesh.name = `TreeTrunks-${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      const barkTint = new THREE.Color(1, 1, 1);
      for (let i = 0; i < entries.length; i++) {
        const base = entries[i].meta.base;
        mesh.setMatrixAt(i, base);
        // White instance tint keeps the warm bark colour exact (no dark fallback).
        mesh.setColorAt(i, barkTint);
        this.treeTrunkSlots.set(entries[i].node, { mesh, index: i, base });
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.root.add(mesh);
    }
    this.finalizeOreRockBatches(rockGroups);
  }

  private barkMaterialFor(treeKind: TreeKind): THREE.Material {
    switch (treeKind) {
      case 'normal': return this.shared.barkNormal;
      case 'oak': return this.shared.barkOak;
      case 'pine': return this.shared.barkPine;
      case 'willow': return this.shared.barkWillow;
      case 'birch': return this.shared.barkBirch;
      case 'magic': return this.shared.barkMagic;
      case 'yew': return this.shared.barkOak;
      default: return this.shared.barkNormal;
    }
  }

  /**
   * Ore boulders render through dedicated per-tier InstancedMeshes with the
   * Rocks011 PBR material (stone) and metallic crystal material, keeping the
   * textured cones to 16 draw calls instead of one-off atlas merges.
   */
  private finalizeOreRockBatches(
    groups: Map<string, Array<{ node: ResourceNode; meta: { rotY: number; scale: number; key: string; base: THREE.Matrix4 } }>>,
  ): void {
    this.oreRockSlots.clear();
    const rockMat = this.oreRockPbrMaterial();
    const rubbleMat = this.oreRubblePbrMaterial();
    const rubbleGeo = this.makeOreRubbleGeometry();
    const white = new THREE.Color(1, 1, 1);
    for (const [tier, entries] of groups) {
      const rockGeo = this.rockProtos.get(tier);
      const crystalGeo = this.rockCrystalProtos.get(tier);
      if (!rockGeo || !crystalGeo || entries.length === 0) continue;
      const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, entries.length);
      rockMesh.name = `OreBoulders-${tier}`;
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;
      rockMesh.frustumCulled = false;
      const crystalMesh = new THREE.InstancedMesh(crystalGeo, this.oreCrystalMaterial(tier as OreKind), entries.length);
      crystalMesh.name = `OreCrystals-${tier}`;
      crystalMesh.castShadow = true;
      crystalMesh.receiveShadow = true;
      crystalMesh.frustumCulled = false;
      const rubbleMesh = new THREE.InstancedMesh(rubbleGeo, rubbleMat, entries.length);
      rubbleMesh.name = `OreRubble-${tier}`;
      rubbleMesh.castShadow = true;
      rubbleMesh.receiveShadow = true;
      rubbleMesh.frustumCulled = false;
      entries.forEach(({ node, meta }, index) => {
        rockMesh.setMatrixAt(index, meta.base);
        rockMesh.setColorAt(index, white);
        crystalMesh.setMatrixAt(index, meta.base);
        // Rubble instances start hidden until this vein is mined out.
        rubbleMesh.setMatrixAt(index, this.zeroMatrix);
        this.oreRockSlots.set(node, {
          rocks: rockMesh,
          crystals: crystalMesh,
          rubble: rubbleMesh,
          index,
          base: meta.base.clone(),
        });
      });
      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
      crystalMesh.instanceMatrix.needsUpdate = true;
      rubbleMesh.instanceMatrix.needsUpdate = true;
      this.globalProps.add(rockMesh, crystalMesh, rubbleMesh);
    }
  }

  /**
   * Records merged static meshes plus the vertex ranges of trees/rocks and
   * grass tufts. Harvest and the graphics toggle can hide/show those ranges
   * by editing positions in place, with no scene rebuild or reload.
   */
  private handleOpaqueMerged(merged: THREE.Mesh, offsets: Map<THREE.Mesh, { start: number; count: number }>): void {
    merged.castShadow = true;
    merged.receiveShadow = true;
    this.staticMergedMeshes.push(merged);
    this.staticMergedHi.set(merged, merged.material as THREE.Material);
    this.atlasMaterial = Array.isArray(merged.material) ? merged.material[0] : merged.material;
    const pos = merged.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos || !(pos.array instanceof Float32Array)) return;
    const arr = pos.array;
    for (const [source, range] of offsets) {
      const node = this.resourceMergeMeshes.get(source);
      if (node) {
        const start = range.start * 3;
        const end = start + range.count * 3;
        this.resourceSlots.set(node, {
          mesh: merged,
          start: range.start,
          count: range.count,
          mainPos: arr.slice(start, end),
          depletedMesh: null,
        });
        this.resourceMergeMeshes.delete(source);
        continue;
      }
      if (source.name === 'ClutterMeadow') {
        const start = range.start * 3;
        this.grassSlots.push({
          mesh: merged,
          start: range.start,
          count: range.count,
          mainPos: arr.slice(start, start + range.count * 3),
        });
      }
    }
  }

  get quality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  /** Collects materials/meshes that the Low/Medium/Ultra presets swap in place. */
  private prepareGraphicsToggle(): void {
    if (this.graphicsPrepared) return;
    this.graphicsPrepared = true;
    const seen = new Set<THREE.Material>();
    const skipName = (name: string): boolean =>
      name.includes('ContactShadow') || name.includes('WildernessBanner');
    const consider = (mesh: THREE.Mesh, material: THREE.Material, name: string): void => {
      if (material === this.atlasMaterial) return;
      if (material === this.waterFoamMat) {
        this.foamMeshes.push(mesh);
      }
      const m = material as THREE.Material & { map?: THREE.Texture | null; color?: THREE.Color };
      if (!m.map || seen.has(material) || skipName(name)) return;
      seen.add(material);
      const highColor = m.color ? m.color.clone() : null;
      // Plaza colour was a texture brightener; bring it back to a clean flat tint.
      const lowColor = (name === 'VillageCobblePlaza' || name.startsWith('BuildingFloorAprons')) && m.color
        ? new THREE.Color(1.08, 1.04, 0.96)
        : name.startsWith('RangerTeepee') && m.color
          ? new THREE.Color(0x6f4d3d)
          : highColor;
      this.mapMaterials.push({ material: m as THREE.Material & { map: THREE.Texture | null; color?: THREE.Color }, map: m.map, highColor, lowColor });
    };
    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Points)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        if (object instanceof THREE.Mesh) {
          if (material === this.staticPropMat) {
            if (!this.staticPropMeshes.includes(object)) this.staticPropMeshes.push(object);
          }
          consider(object, material, object.name);
        }
      }
    });
  }

  /** Switches world visuals: Low = flat clean colours, Medium = HD textures, Ultra = textures + grass + animated water. */
  setGraphicsQuality(quality: GraphicsQuality): void {
    if (!this.graphicsPrepared) this.prepareGraphicsToggle();
    this.graphicsQuality = quality;
    const low = quality === 'low';
    const ultra = quality === 'ultra';
    for (const entry of this.mapMaterials) {
      const material = entry.material;
      material.map = low ? null : entry.map;
      if (material.color && entry.highColor && entry.lowColor) {
        material.color.copy(low ? entry.lowColor : entry.highColor);
      }
      material.needsUpdate = true;
    }
    const highStatic = this.atlasMaterial ?? this.staticPropMat;
    for (const mesh of this.staticMergedMeshes) {
      const high = this.staticMergedHi.get(mesh) ?? highStatic;
      mesh.material = low ? (high.side === THREE.DoubleSide ? this.lowTreeStaticMat : this.lowStaticMat) : high;
    }
    for (const mesh of this.staticPropMeshes) {
      mesh.material = low ? this.lowStaticMat : this.staticPropMat;
    }
    for (const slot of this.resourceSlots.values()) {
      if (slot.depletedMesh) slot.depletedMesh.material = low ? this.lowStaticMat : this.staticPropMat;
    }
    this.instancedPropMat = low ? this.lowStaticMat : this.staticPropMat;
    for (const slot of this.grassSlots) {
      const pos = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      if (!ultra) arr.fill(0, slot.start * 3, (slot.start + slot.count) * 3);
      else arr.set(slot.mainPos, slot.start * 3);
      pos.needsUpdate = true;
    }
    for (const mesh of this.foamMeshes) {
      mesh.visible = !low;
    }
    if (low) {
      if (this.waterMap) this.waterMap.offset.set(0, 0);
      if (this.waterHighlightMap) this.waterHighlightMap.offset.set(0, 0);
      if (this.waterFoamMat) (this.waterFoamMat as THREE.MeshBasicMaterial).opacity = 0.62;
    }
  }

  /** Instanced tree/rock buffers are static after startup; no runtime shake uploads. */
  private applyNodeShake(node: ResourceNode, angle: number): void {
    if (this.nodeBindings.has(node)) return;
    node.root.rotation.z = angle;
  }

  private nodeGridKey(cx: number, cz: number): number {
    return (cx + 256) * 2048 + (cz + 256);
  }

  private buildNodeGrid(): void {
    this.nodeGrid.clear();
    for (const node of this.allNodes) {
      const cx = Math.floor(node.x / NODE_CELL);
      const cz = Math.floor(node.z / NODE_CELL);
      const key = this.nodeGridKey(cx, cz);
      let list = this.nodeGrid.get(key);
      if (!list) {
        list = [];
        this.nodeGrid.set(key, list);
      }
      list.push(node);
    }
  }

  /** Visits resource nodes near a point using the spatial grid (no full-array scan). */
  private forEachNodeNear(x: number, z: number, radius: number, fn: (node: ResourceNode) => void): void {
    const reach = radius + NODE_QUERY_PAD;
    const minCx = Math.floor((x - reach) / NODE_CELL);
    const maxCx = Math.floor((x + reach) / NODE_CELL);
    const minCz = Math.floor((z - reach) / NODE_CELL);
    const maxCz = Math.floor((z + reach) / NODE_CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = this.nodeGrid.get(this.nodeGridKey(cx, cz));
        if (!list) continue;
        for (const node of list) {
          if (this.editorHiddenNodes.has(node)) continue;
          fn(node);
        }
      }
    }
  }

  /** Collects the 40-unit active node list via the spatial grid; no buffer writes. */
  private updateNearbyNodes(px: number, pz: number): void {
    const nearby: ResourceNode[] = [];
    this.forEachNodeNear(px, pz, INSTANCE_CULL_RADIUS, (node) => {
      if (!this.chunks[node.chunkIndex].active) return;
      const dx = node.x - px;
      const dz = node.z - pz;
      if (dx * dx + dz * dz <= INSTANCE_CULL_SQ) nearby.push(node);
    });
    this.nearbyNodes = nearby;
  }

  // ---------------------------------------------------------------------------
  // Walkable area, collision and gathering
  // ---------------------------------------------------------------------------

  /** True anywhere on the continuous 280 x 280 landmass, except in water (bridges and docks are walkable). */
  canStandAt(x: number, z: number, margin = 0): boolean {
    if (this.activeDungeonId) {
      return dungeonWalkable(DUNGEON_BY_ID[this.activeDungeonId], x, z, 0.45 + margin);
    }
    if (this.robotActive) {
      return (
        x >= ROBOT_BOUNDS.minX + 2 + margin &&
        x <= ROBOT_BOUNDS.maxX - 2 - margin &&
        z >= ROBOT_BOUNDS.minZ + 2 + margin &&
        z <= ROBOT_BOUNDS.maxZ - 2 - margin
      );
    }
    const limit = MAP_HALF - 2 - margin;
    if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
    if (!inWaterAt(x, z, 0.25 + margin)) return true;
    return isOnBridge(x, z, 0.05) || isOnDock(x, z, 0.05);
  }

  /** Public walkability check used by the game and QA helpers. */
  canWalk(x: number, z: number): boolean {
    return this.canStandAt(x, z, 0);
  }

  private pushOutOfColliders(position: THREE.Vector3, radius: number, skipCampfire: boolean): void {
    // Only test obstacles near the hero (8-unit reach, spatial grid buckets).
    const reach = COLLIDER_REACH + radius;
    const minCx = Math.floor((position.x - reach) / COLLIDER_CELL);
    const maxCx = Math.floor((position.x + reach) / COLLIDER_CELL);
    const minCz = Math.floor((position.z - reach) / COLLIDER_CELL);
    const maxCz = Math.floor((position.z + reach) / COLLIDER_CELL);
    const query = ++this.colliderQuery;
    let checks = 0;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = this.colliderGrid.get(this.colliderKey(cx, cz));
        if (!list) continue;
        for (const collider of list) {
          if (collider.disabled) continue;
          if (collider.stamp === query) continue;
          collider.stamp = query;
          if (skipCampfire && collider.tag === 'campfire') continue;
          if (collider.tag === 'water' && (isOnBridge(position.x, position.z, 0.12) || isOnDock(position.x, position.z, 0.12))) continue;
          checks++;
          // Circle colliders use their centre; fence rails are capsule segments.
          const ax = collider.x;
          const az = collider.z;
          const vx = (collider.x2 ?? ax) - ax;
          const vz = (collider.z2 ?? az) - az;
          const lenSq = vx * vx + vz * vz;
          let px = ax;
          let pz = az;
          if (lenSq > 1e-8) {
            const t = clamp(((position.x - ax) * vx + (position.z - az) * vz) / lenSq, 0, 1);
            px = ax + vx * t;
            pz = az + vz * t;
          }
          const dx = position.x - px;
          const dz = position.z - pz;
          const minDist = collider.radius + radius;
          const distSq = dx * dx + dz * dz;
          if (distSq >= minDist * minDist) continue;
          if (distSq > (COLLIDER_REACH + collider.radius + radius) ** 2) continue;
          const dist = Math.sqrt(distSq);
          if (dist < 0.0001) {
            if (lenSq > 1e-8) {
              const len = Math.sqrt(lenSq);
              position.x = px - (vz / len) * minDist;
              position.z = pz + (vx / len) * minDist;
            } else {
              position.x = ax + minDist;
            }
          } else {
            const push = (minDist - dist) / dist;
            position.x += dx * push;
            position.z += dz * push;
          }
        }
      }
    }
    this.lastColliderChecks = checks;
  }

  /** Moves a hero with road, boundary and collider constraints. */
  resolveMovement(position: THREE.Vector3, dx: number, dz: number, radius = 0.42, skipCampfire = false): void {
    const limit = 178;
    const margin = 0.25;
    // Substep large moves so fast frames can never tunnel through fences or rails.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35));
    const stepX = dx / steps;
    const stepZ = dz / steps;
    for (let i = 0; i < steps; i++) {
      const startX = position.x;
      const startZ = position.z;
      if (this.activeDungeonId) {
        position.x += stepX;
        position.z += stepZ;
      } else if (this.robotActive) {
        position.x = clamp(position.x + stepX, ROBOT_BOUNDS.minX + 1, ROBOT_BOUNDS.maxX - 1);
        position.z = clamp(position.z + stepZ, ROBOT_BOUNDS.minZ + 1, ROBOT_BOUNDS.maxZ - 1);
      } else {
        position.x = clamp(position.x + stepX, -limit, limit);
        position.z = clamp(position.z + stepZ, -limit, limit);
      }
      if (!this.canStandAt(position.x, position.z, margin)) {
        if (this.canStandAt(position.x, startZ, margin)) {
          position.z = startZ;
        } else if (this.canStandAt(startX, position.z, margin)) {
          position.x = startX;
        } else {
          position.x = startX;
          position.z = startZ;
        }
      }
      this.pushOutOfColliders(position, radius, skipCampfire);
    }
  }

  /** Collider-only resolver handed to enemies and bosses. */
  private resolveCircle = (position: THREE.Vector3, radius: number): void => {
    this.pushOutOfColliders(position, radius, false);
  };

  /** Shared wildlife/mob collision radius. */
  static readonly CREATURE_RADIUS = 0.65;
  /** Shared boss collision radius (larger bosses keep their bigger body radius). */
  static readonly BOSS_ENTITY_RADIUS = 1.1;

  /** Enemies use the exact same solid building/wall/fence/rock/tree/water colliders as the player. */
  private resolveMobCircle = (position: THREE.Vector3, _radius: number): void => {
    this.pushOutOfColliders(position, World.CREATURE_RADIUS, false);
  };

  private resolveBossCircle = (position: THREE.Vector3, radius: number): void => {
    this.pushOutOfColliders(position, Math.max(World.BOSS_ENTITY_RADIUS, radius), false);
  };

  /** True when a circle at (x, z) overlaps any solid collider in the shared player array. */
  private colliderBlockedAt(x: number, z: number, radius: number): boolean {
    if (Math.abs(x) > 177 || Math.abs(z) > 177) return true;
    const reach = COLLIDER_REACH + radius;
    const minCx = Math.floor((x - reach) / COLLIDER_CELL);
    const maxCx = Math.floor((x + reach) / COLLIDER_CELL);
    const minCz = Math.floor((z - reach) / COLLIDER_CELL);
    const maxCz = Math.floor((z + reach) / COLLIDER_CELL);
    const query = ++this.colliderQuery;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = this.colliderGrid.get(this.colliderKey(cx, cz));
        if (!list) continue;
        for (const collider of list) {
          if (collider.disabled) continue;
          if (collider.stamp === query) continue;
          collider.stamp = query;
          const ax = collider.x;
          const az = collider.z;
          const vx = (collider.x2 ?? ax) - ax;
          const vz = (collider.z2 ?? az) - az;
          const lenSq = vx * vx + vz * vz;
          let px = ax;
          let pz = az;
          if (lenSq > 1e-8) {
            const t = clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
            px = ax + vx * t;
            pz = az + vz * t;
          }
          const dx = x - px;
          const dz = z - pz;
          const minDist = collider.radius + radius;
          if (dx * dx + dz * dz < minDist * minDist) return true;
        }
      }
    }
    return false;
  }

  /**
   * Shared wildlife/livestock step: casts a 1.8-unit forward obstacle probe against the
   * solid collider array; if blocked, steers ±75° parallel along the obstacle, then
   * pushes the resulting position cleanly outside every solid collider.
   */
  stepCreature = (
    x: number,
    z: number,
    radius: number,
    dirX: number,
    dirZ: number,
    distance: number,
  ): { x: number; z: number; dirX: number; dirZ: number; blocked: boolean } => {
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.0001 || distance <= 0) {
      this.creaturePoint.set(x, 0, z);
      this.pushOutOfColliders(this.creaturePoint, radius, false);
      return { x: this.creaturePoint.x, z: this.creaturePoint.z, dirX: 0, dirZ: 0, blocked: false };
    }
    const bx = dirX / len;
    const bz = dirZ / len;
    const steerAngles = [0, Math.PI * 5 / 12, -Math.PI * 5 / 12]; // 0°, +75°, -75°
    // 1.8-unit forward obstacle probe sampled along the ray so thin walls/fences cannot be tunnelled.
    const probeDistances = [0.3, 0.6, 0.9, 1.2, 1.5, 1.8];
    let chosenX = bx;
    let chosenZ = bz;
    let found = false;
    for (const angle of steerAngles) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const rx = bx * cos - bz * sin;
      const rz = bx * sin + bz * cos;
      let clear = true;
      for (const d of probeDistances) {
        if (this.colliderBlockedAt(x + rx * d, z + rz * d, radius)) {
          clear = false;
          break;
        }
      }
      if (clear) {
        chosenX = rx;
        chosenZ = rz;
        found = true;
        break;
      }
    }
    if (!found) {
      this.creaturePoint.set(x, 0, z);
      this.pushOutOfColliders(this.creaturePoint, radius, false);
      return { x: this.creaturePoint.x, z: this.creaturePoint.z, dirX: 0, dirZ: 0, blocked: true };
    }
    this.creaturePoint.set(clamp(x + chosenX * distance, -177, 177), 0, clamp(z + chosenZ * distance, -177, 177));
    this.pushOutOfColliders(this.creaturePoint, radius, false);
    return { x: this.creaturePoint.x, z: this.creaturePoint.z, dirX: chosenX, dirZ: chosenZ, blocked: false };
  };

  nearestLivingEnemy(position: THREE.Vector3, maxDist = 2.9): Enemy | null {
    let best: Enemy | null = null;
    let bestDist = maxDist;
    for (const enemy of this.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      const dist = Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z);
      if (dist < bestDist) {
        best = enemy;
        bestDist = dist;
      }
    }
    return best;
  }

  nearestLivestock(position: THREE.Vector3, maxDist = 3.2): LivestockAnimal | null {
    let best: LivestockAnimal | null = null;
    let bestDist = maxDist;
    for (const animal of this.herd.animals) {
      if (!animal.alive) continue;
      const dist = Math.hypot(animal.x - position.x, animal.z - position.z);
      if (dist < bestDist) {
        best = animal;
        bestDist = dist;
      }
    }
    return best;
  }

  nearestLivingBoss(position: THREE.Vector3, maxDist = 3.4): Boss | null {
    let best: Boss | null = null;
    let bestGap = maxDist;
    for (const boss of this.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      const dist = Math.hypot(boss.root.position.x - position.x, boss.root.position.z - position.z) - boss.bodyRadius;
      if (dist < bestGap) {
        best = boss;
        bestGap = dist;
      }
    }
    return best;
  }

  getBoss(id: BossId): Boss | undefined {
    return this.bossById.get(id);
  }

  findNode(id: string): ResourceNode | undefined {
    return this.nodeById.get(id);
  }

  getBossNetStates(): Record<BossId, BossNetState> {
    const result = {} as Record<BossId, BossNetState>;
    for (const id of BOSS_IDS) {
      const boss = this.bossById.get(id);
      if (boss) result[id] = boss.getNetState();
    }
    return result;
  }

  applyBossNetState(id: BossId, state: BossNetState): void {
    const boss = this.bossById.get(id);
    if (boss) boss.setRemoteNet(state);
  }

  /** Snapshot of depleted resource nodes for room sync (respawnAt is ms remaining). */
  getResourceStates(nowMs: number): Record<string, ResourceSyncState> {
    const result: Record<string, ResourceSyncState> = {};
    for (const node of this.allNodes) {
      if (!node.depleted) continue;
      result[node.id] = {
        hitsLeft: 0,
        depleted: true,
        respawnAt: Math.max(250, Math.round(node.respawnAt - nowMs)),
      };
    }
    return result;
  }

  /** Applies host resource states to a client world. */
  applyResourceStates(states: Record<string, ResourceSyncState>, nowMs: number): void {
    for (const node of this.allNodes) {
      const state = states[node.id];
      if (state && state.depleted) {
        const remaining = clamp(Math.round(Number(state.respawnAt) || this.resourceRespawnMs(node)), 250, 120000);
        const respawnAt = nowMs + remaining;
        node.hitsLeft = 0;
        if (!node.depleted || Math.abs(node.respawnAt - respawnAt) > 450) {
          node.respawnAt = respawnAt;
        }
        this.setNodeDepleted(node, true);
      } else if (node.depleted) {
        node.hitsLeft = node.maxHits;
        node.depleted = false;
        node.respawnAt = 0;
        this.setNodeDepleted(node, false);
      } else {
        node.hitsLeft = node.maxHits;
      }
    }
  }

  private setNodeDepleted(node: ResourceNode, depleted: boolean): void {
    const changed = node.depleted !== depleted;
    node.depleted = depleted;
    const hiddenByEditor = this.editorHiddenNodes.has(node);
    node.visual.visible = !depleted && !hiddenByEditor;
    node.depletedVisual.visible = false;
    if (depleted) node.shake = 0;
    // Active ore boulders block the player and enemies; mined-out rocks release the collider.
    const rockCollider = this.rockColliders.get(node);
    if (rockCollider) rockCollider.disabled = depleted || hiddenByEditor;
    if (node.editorAdded) {
      node.visual.visible = !depleted && !hiddenByEditor;
      node.depletedVisual.visible = depleted && !hiddenByEditor && node.depletedVisual.children.length > 0;
      return;
    }
    const oreSlot = this.oreRockSlots.get(node);
    if (oreSlot) {
      // Depleted state: hide crystals and the full boulder via zero-scale
      // instance matrices and reveal the low cracked rubble mound (0.32 tall).
      const showRock = !depleted && !hiddenByEditor;
      oreSlot.crystals.setMatrixAt(oreSlot.index, showRock ? oreSlot.base : this.zeroMatrix);
      oreSlot.rocks.setMatrixAt(oreSlot.index, showRock ? oreSlot.base : this.zeroMatrix);
      oreSlot.rubble.setMatrixAt(oreSlot.index, !hiddenByEditor && depleted ? oreSlot.base : this.zeroMatrix);
      oreSlot.crystals.instanceMatrix.needsUpdate = true;
      oreSlot.rocks.instanceMatrix.needsUpdate = true;
      oreSlot.rubble.instanceMatrix.needsUpdate = true;
      return;
    }
    const trunkSlot = this.treeTrunkSlots.get(node);
    if (trunkSlot) {
      trunkSlot.mesh.setMatrixAt(trunkSlot.index, depleted ? this.zeroMatrix : trunkSlot.base);
      trunkSlot.mesh.instanceMatrix.needsUpdate = true;
    }
    const slot = this.resourceSlots.get(node);
    const meta = this.resourceMeta.get(node);
    if (hiddenByEditor) {
      if (slot) {
        const hiddenPos = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        (hiddenPos.array as Float32Array).fill(0, slot.start * 3, (slot.start + slot.count) * 3);
        hiddenPos.needsUpdate = true;
        if (slot.depletedMesh) slot.depletedMesh.visible = false;
      }
      if (trunkSlot) {
        trunkSlot.mesh.setMatrixAt(trunkSlot.index, this.zeroMatrix);
        trunkSlot.mesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    if (!slot || !meta || !changed) return;
    // Event-driven only: collapse/restore this tree or rock's vertex range in
    // the chunk mesh, and swap in a small stump/rubble mesh while depleted.
    const pos = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    if (depleted) {
      arr.fill(0, slot.start * 3, (slot.start + slot.count) * 3);
      // Trees leave a small stump; mined ore rocks vanish completely (zero scale
      // in the batched mesh) with no leftover boulder mesh.
      if (meta.kind === 'tree' && this.stumpProto && !slot.depletedMesh) {
        const stump = new THREE.Mesh(this.stumpProto, this.instancedPropMat);
        stump.name = `Depleted-${node.id}`;
        stump.position.set(node.x, 0, node.z);
        stump.rotation.y = meta.rotY;
        stump.scale.setScalar(meta.scale);
        stump.updateMatrix();
        stump.matrixAutoUpdate = false;
        stump.frustumCulled = false;
        this.chunkGroups[node.chunkIndex].add(stump);
        slot.depletedMesh = stump;
      }
    } else {
      arr.set(slot.mainPos, slot.start * 3);
      if (slot.depletedMesh) {
        slot.depletedMesh.removeFromParent();
        slot.depletedMesh = null;
      }
    }
    pos.needsUpdate = true;
  }

  /** Marks a Tiled reward chest as opened and hides its 3D instance. */
  openTiledChest(chest: TiledLootChest): void {
    if (chest.opened) return;
    chest.opened = true;
    chest.hide();
  }

  findInteraction(position: THREE.Vector3, skills: SkillsState, upgrades: Upgrades): InteractionTarget | null {
    let best: InteractionTarget | null = null;
    let bestGap = Infinity;
    const range = 3.0;

    for (const station of STATIONS) {
      const dist = Math.hypot(position.x - station.x, position.z - station.z);
      // Iron Lattice dungeon entrances win over nearby side terminals at the bunker.
      const reach = station.radius + (station.id.startsWith('enter_robot_') ? 0.8 : 0);
      const gap = dist - reach;
      if (gap > range || gap >= bestGap) continue;
      bestGap = gap;
      best = {
        kind: 'station',
        verb: station.verb,
        anchor: this.interactionAnchor.set(station.x, station.anchorY, station.z),
        distance: dist,
        node: null,
        blocked: null,
        station: station.id,
        enemy: null,
        boss: null,
        livestock: null,
      };
    }

    for (const interactable of this.tiledInteractables) {
      const dist = Math.hypot(position.x - interactable.x, position.z - interactable.z);
      const gap = dist - 0.95;
      if (gap > range || gap >= bestGap) continue;
      bestGap = gap;
      best = {
        kind: 'station',
        verb: interactable.verb,
        anchor: this.interactionAnchor.set(interactable.x, 1.15, interactable.z),
        distance: dist,
        node: null,
        blocked: null,
        station: interactable.station,
        enemy: null,
        boss: null,
        livestock: null,
      };
    }

    for (const chest of this.tiledChests) {
      const dist = Math.hypot(position.x - chest.x, position.z - chest.z);
      const gap = dist - 0.7;
      if (gap > range || gap >= bestGap) continue;
      bestGap = gap;
      best = {
        kind: 'chest',
        verb: chest.opened ? 'Search Chest' : 'Open Chest',
        anchor: this.interactionAnchor.set(chest.x, 1.15, chest.z),
        distance: dist,
        node: null,
        blocked: null,
        station: null,
        enemy: null,
        boss: null,
        chest,
      };
    }

    // Only nearby resource nodes are checked (spatial grid, 8-unit bucket scan).
    // Depleted ore/tree nodes still show a prompt so players know why they wait.
    this.forEachNodeNear(position.x, position.z, 8, (node) => {
      if (node.kind === 'fish' && node.depleted) return;
      const nodeRange = node.kind === 'fish' ? 4.2 : range;
      const dist = Math.hypot(position.x - node.x, position.z - node.z);
      const gap = dist - node.radius;
      if (gap > nodeRange || gap >= bestGap) return;
      let blocked: string | null = null;
      let kind: 'rock' | 'tree' | 'fish' = 'tree';
      let verb = 'Chop';
      if (node.kind === 'rock') {
        kind = 'rock';
        const oreName = orePromptName(node.oreTier);
        verb = node.depleted ? `${oreName} (Depleted)` : `Mine ${oreName}`;
        if (!node.depleted && node.oreTier !== 'none') blocked = harvestCheck('ore', node.oreTier, skills, upgrades).blocked;
      } else if (node.kind === 'fish') {
        kind = 'fish';
        verb = 'Fish';
        if (node.fishKind !== 'none') blocked = harvestCheck('fish', node.fishKind, skills, upgrades).blocked;
      } else {
        kind = 'tree';
        const treeName = treePromptName(node.treeKind);
        verb = node.depleted ? `${treeName} (Stump)` : `Chop ${treeName}`;
        if (!node.depleted && node.treeKind !== 'none') blocked = harvestCheck('tree', node.treeKind, skills, upgrades).blocked;
      }
      bestGap = gap;
      best = {
        kind,
        verb,
        anchor: this.interactionAnchor.set(node.x, node.anchorY, node.z),
        distance: dist,
        node,
        blocked,
        station: null,
        enemy: null,
        boss: null,
        livestock: null,
      };
    });

    for (const animal of this.herd.animals) {
      if (!animal.alive) continue;
      const dist = Math.hypot(animal.x - position.x, animal.z - position.z);
      const gap = dist - animal.radius - 0.18;
      if (gap > range || gap >= bestGap) continue;
      // Keep a little separation from the gate so a cow does not block it.
      bestGap = gap;
      best = {
        kind: 'livestock',
        verb: 'Attack',
        anchor: this.interactionAnchor.set(animal.x, animal.height ?? 1.4, animal.z),
        distance: dist,
        node: null,
        blocked: null,
        station: null,
        enemy: null,
        boss: null,
        livestock: animal,
      };
    }

    for (const enemy of this.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      const dist = Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z);
      const gap = dist - 0.62;
      if (gap > range || gap >= bestGap) continue;
      bestGap = gap;
      best = {
        kind: 'enemy',
        verb: 'Attack',
        anchor: this.interactionAnchor.set(enemy.root.position.x, 1.75, enemy.root.position.z),
        distance: dist,
        node: null,
        blocked: null,
        station: null,
        enemy,
        boss: null,
        livestock: null,
      };
    }

    for (const boss of this.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      const dist = Math.hypot(boss.root.position.x - position.x, boss.root.position.z - position.z);
      const gap = dist - boss.bodyRadius - 0.35;
      if (gap > range + 0.5 || gap >= bestGap) continue;
      bestGap = gap;
      best = {
        kind: 'enemy',
        verb: 'Attack',
        anchor: this.interactionAnchor.set(boss.root.position.x, boss.def.scale * 2.15, boss.root.position.z),
        distance: dist,
        node: null,
        blocked: null,
        station: null,
        enemy: null,
        boss,
        livestock: null,
      };
    }

    return best;
  }

  /** RuneScape-style per-tier node respawn timers. */
  private resourceRespawnMs(node: ResourceNode): number {
    if (node.kind === 'rock') return 120000;
    if (node.kind !== 'fish') {
      const tree = String(node.treeKind);
      if (tree === 'yew' || tree === 'magic') return 45000;
      if (tree === 'oak' || tree === 'willow') return 24000;
      return 14000;
    }
    return RESOURCE_RESPAWN_MS;
  }

  /** Applies one harvest hit and returns the gathered item, or null if depleted. */
  harvest(node: ResourceNode, nowMs: number): GatherResult | null {
    if (node.depleted || node.hitsLeft <= 0) return null;
    const domain: 'tree' | 'ore' | 'fish' = node.kind === 'rock' ? 'ore' : node.kind === 'fish' ? 'fish' : 'tree';
    let key: InventoryKey;
    let tier: TreeKind | OreKind | FishKind;
    let xp: number;
    let name: string;
    if (domain === 'ore') {
      const ore = node.oreTier === 'none' ? 'copper' : node.oreTier;
      const info = ORE_INFO[ore];
      key = info.ore;
      tier = ore;
      xp = info.xp;
      name = info.name;
    } else if (domain === 'fish') {
      const fish = node.fishKind === 'none' ? 'shrimp' : node.fishKind;
      const info = FISH_INFO[fish];
      key = info.item;
      tier = fish;
      xp = info.xp;
      name = info.spotName;
    } else {
      const tree = node.treeKind === 'none' ? 'normal' : node.treeKind;
      const info = TREE_INFO[tree];
      key = info.log;
      tier = tree;
      xp = info.xp;
      name = info.name;
    }
    node.hitsLeft -= 1;
    node.shake = 0.4;
    const depleted = node.hitsLeft <= 0;
    if (depleted) {
      node.respawnAt = nowMs + this.resourceRespawnMs(node);
      this.setNodeDepleted(node, true);
    }
    return {
      resource: domain === 'tree' ? 'wood' : domain === 'ore' ? 'ore' : 'fish',
      tier,
      key,
      amount: 1,
      xp,
      depleted,
      name,
      nodeId: node.id,
      anchor: new THREE.Vector3(node.x, node.anchorY, node.z),
    };
  }

  /** Applies a synced node state received from the host (three hits then gone). */
  applyRemoteHarvest(nodeId: string, hitsLeft: number, depleted: boolean, nowMs: number): void {
    const node = this.nodeById.get(nodeId);
    if (!node) return;
    node.hitsLeft = clamp(hitsLeft, 0, node.maxHits);
    node.shake = 0.4;
    if (depleted) {
      node.respawnAt = nowMs + this.resourceRespawnMs(node);
      this.setNodeDepleted(node, true);
    } else if (node.depleted) {
      this.setNodeDepleted(node, false);
    } else {
      node.visual.visible = true;
      node.depletedVisual.visible = false;
    }
  }

  /**
   * Low-power fallback for very slow GPUs. The look stays identical: lit
   * materials, shadows and decorations are kept. Only the renderer refreshes
   * the sun shadow less often (see SceneRenderer.render).
   */
  setLowPowerMode(enabled: boolean): void {
    this.lowPower = enabled;
  }

  resetAll(): void {
    this.simTickCount = 0;
    for (const node of this.allNodes) {
      node.hitsLeft = node.maxHits;
      node.respawnAt = 0;
      node.shake = 0;
      node.root.rotation.z = 0;
      this.setNodeDepleted(node, false);
      if (this.nodeBindings.has(node)) this.applyNodeShake(node, 0);
    }
    for (const enemy of this.enemies) {
      enemy.reset();
      if (!this.robotEnemyEnabled() && ROBOT_ENEMY_KINDS.has(enemy.kind)) enemy.root.visible = false;
    }
    for (const boss of this.bosses) boss.reset();
    this.herd.reset();
    this.wildlife.reset();
  }

  // ---------------------------------------------------------------------------
  // Per-frame animation and world simulation
  // ---------------------------------------------------------------------------

  /** 150ms tick: resource respawn timers, enemy/boss AI, herd movement and 40-unit culling. */
  private runIntervalTick(): void {
    if (this.editorPaused) return;
    const options = this.lastOptions;
    if (!options) return;
    const px = options.playerPos.x;
    const pz = options.playerPos.z;
    this.simTickCount += 1;
    this.updateNearbyNodes(px, pz);
    this.runSimulationTick(SIM_STEP, options);
  }

  /** Per-frame fauna update: smooth dt movement, turning and AnimationMixer steps. */
  tickFauna(dt: number, time: number, px: number, pz: number, sneaking = false): void {
    if (this.editorPaused) return;
    const step = Math.min(Math.max(dt, 0), 0.05);
    this.herd.update(step, time, px, pz, this.stepCreature);
    this.wildlife.update(step, time, px, pz, sneaking, this.stepCreature, (ax, az, bx, bz) => this.hasLineOfSight(ax, az, bx, bz));
  }

  /** Fixed 150ms tick: only entities within 40 units of the hero are simulated. */
  private runSimulationTick(step: number, options: WorldUpdateOptions): void {
    const nowMs = performance.now();
    this.forEachNodeNear(options.playerPos.x, options.playerPos.z, ENTITY_SLEEP_DISTANCE, (node) => {
      if (!this.chunks[node.chunkIndex].active) return;
      const ndx = node.x - options.playerPos.x;
      const ndz = node.z - options.playerPos.z;
      if (ndx * ndx + ndz * ndz > ENTITY_SLEEP_SQ) return;
      if (node.depleted && nowMs >= node.respawnAt) {
        node.hitsLeft = node.maxHits;
        node.respawnAt = 0;
        this.setNodeDepleted(node, false);
      }
    });

    for (const enemy of this.enemies) {
      if (!this.robotEnemyEnabled() && ROBOT_ENEMY_KINDS.has(enemy.kind)) {
        enemy.sleep();
        if (enemy.root.visible) enemy.root.visible = false;
        continue;
      }
      const ex = enemy.root.position.x - options.playerPos.x;
      const ez = enemy.root.position.z - options.playerPos.z;
      if (ex * ex + ez * ez > ENTITY_SLEEP_SQ) {
        enemy.sleep();
        continue;
      }
      enemy.wake();
      enemy.simulationTick(
        step,
        options.playerPos,
        options.playerAlive,
        options.onEnemyStrike,
        this.resolveMobCircle,
        // Enemies can never see, aggro or attack a player standing inside any enterable building.
        (ax, az, bx, bz) => !isInsideEnterableBuilding(bx, bz, 0.25) && this.hasLineOfSight(ax, az, bx, bz),
      );
    }

    // Bosses: host runs the AI at 10Hz, clients replay snapshots every frame.
    for (const boss of this.bosses) {
      const bx = boss.root.position.x - options.playerPos.x;
      const bz = boss.root.position.z - options.playerPos.z;
      if (bx * bx + bz * bz > ENTITY_SLEEP_SQ) {
        boss.sleep();
        continue;
      }
      boss.wake();
      if (options.hostBoss) {
        // Bosses only acquire targets they can actually see (no aggro through
        // solid building walls or across interior/exterior boundaries).
        const visibleTargets = (options.bossTargets ?? []).filter((target) =>
          !isInsideEnterableBuilding(target.x, target.z, 0.25) &&
          this.hasLineOfSight(boss.root.position.x, boss.root.position.z, target.x, target.z),
        );
        boss.simulationTick(
          step,
          visibleTargets,
          this.resolveBossCircle,
          (event) => options.onBossImpact?.(boss.def.id, event),
        );
      }
    }
  }

  update(dt: number, time: number, options: WorldUpdateOptions): void {
    // Keep the latest frame state for the 150ms simulation interval.
    this.lastOptions = options;
    this.lastTime = time;
    // Advance the time-sliced chunk queue once per rAF (max 1 enter per frame).
    this.updateChunks(options.playerPos.x, options.playerPos.z);
    // Simulation states are authoritative now; no interpolation offset.
    const alpha = 1;

    // Pooled contact shadows under every nearby grounded entity and tree.
    this.updateContactShadowPool(options.playerPos.x, options.playerPos.z, options.contactEmitters);
    // Resource shake and fish bob animation (40-unit active list only).
    const nearby = this.nearbyNodes;
    for (let index = 0; index < nearby.length; index++) {
      const node = nearby[index];
      if (node.shake > 0) {
        node.shake = Math.max(0, node.shake - dt);
        const angle = Math.sin(time * 52 + index * 1.7) * 0.05 * (node.shake / 0.4);
        // Instanced tree/rock buffers never upload at runtime; only non-instanced
        // props (fish bobbers) use direct rotation.
        if (!this.nodeBindings.has(node)) node.root.rotation.z = angle;
      } else if (node.root.rotation.z !== 0 && !this.nodeBindings.has(node)) {
        node.root.rotation.z = 0;
      }
      if (node.kind === 'fish' && node.extraTop && !node.depleted) {
        const pulse = 1 + 0.14 * Math.sin(time * 4.2 + node.x * 0.7);
        node.extraTop.scale.setScalar(pulse);
        node.extraTop.rotation.y += dt * 0.9;
      }
    }

    this.updateLanternLights(options.playerPos.x, options.playerPos.z, time);
    this.updateAmbientParticles(time);

    // Campfire flames, embers and light.
    for (const flame of this.flames) {
      const flicker = 0.9 + 0.2 * Math.sin(time * 9 + flame.phase) + 0.07 * Math.sin(time * 23 + flame.phase * 1.7);
      flame.mesh.scale.set(0.9 + 0.12 * Math.sin(time * 13 + flame.phase), flicker, 0.9 + 0.1 * Math.cos(time * 11 + flame.phase));
      flame.mesh.position.y = flame.baseY + 0.035 * Math.sin(time * 14 + flame.phase);
      flame.mesh.rotation.y = flame.phase + time * 0.6;
    }
    if (this.fireLight) {
      this.fireLight.intensity = this.fireLightBase * (0.86 + 0.1 * Math.sin(time * 11) + 0.06 * Math.sin(time * 23 + 1.3));
    }
    for (const entry of this.fireLights) {
      entry.light.intensity = entry.base * (0.86 + 0.1 * Math.sin(time * 11 + entry.phase) + 0.06 * Math.sin(time * 23 + 1.3 + entry.phase));
    }
    for (const ember of this.embers) {
      const cycle = 2.4;
      const t = (((time * ember.speed + ember.seed) % cycle) + cycle) % cycle / cycle;
      const angle = ember.seed * 7 + t * 2.4;
      ember.mesh.position.set(
        Math.cos(angle) * ember.radius * (1 - t * 0.55),
        0.55 + t * 3.1,
        Math.sin(angle) * ember.radius * (1 - t * 0.55),
      );
      const s = Math.max(0.01, (1 - t) * 1.25);
      ember.mesh.scale.setScalar(s);
      ember.mesh.rotation.x = time * 2 + ember.seed;
      ember.mesh.rotation.y = time * 1.4 + ember.seed;
    }

    // Water: simple UV offset scrolling only. No vertex displacement, bump
    // map work or per-frame buffer uploads; foam stays a gentle alpha pulse.
    // Only Ultra animates water and foam; Low and Medium stay clean and static.
    if (this.waterTimeUniform) this.waterTimeUniform.value = time;
    if (this.graphicsQuality === 'ultra') {
      if (this.waterMap) {
        // Scroll ripple normal/bump along the river centreline v only at 0.18 u/s.
        // River UV v follows channel arc length; scrolling v flows downstream.
        this.waterMap.offset.x = 0;
        this.waterMap.offset.y = (-time * 0.18) % 1;
      }
      if (this.waterHighlightMap) {
        // Keep the subtle #38bdf8 ripple highlights in sync with the river surface.
        this.waterHighlightMap.offset.x = 0;
        this.waterHighlightMap.offset.y = (-time * 0.18) % 1;
      }
      if (this.waterFoamMap) {
        // Foam UV u runs along the bank, so scroll along x to follow the current.
        this.waterFoamMap.offset.x = (-time * 0.18) % 1;
        this.waterFoamMap.offset.y = 0;
      }
      if (this.waterFoamMat) {
        (this.waterFoamMat as THREE.MeshBasicMaterial).opacity = 0.62 + 0.09 * Math.sin(time * 1.8);
      }
    }

    // Animate the portal swirl and floating NPC quest markers (10 sprites max).
    if (this.riftGatePortal && this.riftGateOpen) {
      this.riftGatePortal.rotation.z = time * 0.35;
      if (this.riftGateSwirl) {
        const pulse = 0.94 + 0.06 * Math.sin(time * 4.2);
        this.riftGateSwirl.scale.setScalar(pulse);
        (this.riftGateSwirl.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.16 * Math.sin(time * 3.1);
      }
      if (this.riftGateLight) this.riftGateLight.intensity = 30 + 8 * Math.sin(time * 4.4);
    }
    for (const entry of this.npcMarkerSprites.values()) {
      if (!entry.sprite.visible) continue;
      const pulse = 0.92 + 0.08 * Math.sin(time * 3.2 + entry.phase);
      entry.sprite.scale.set(pulse, pulse, 1);
      entry.sprite.position.y = entry.baseY + 0.06 * Math.sin(time * 2.1 + entry.phase);
    }

    // Rising spark particles: all emitters share one global InstancedMesh.
    const sparkDummy = this.sparkDummy;
    const px = options.playerPos.x;
    const pz = options.playerPos.z;
    // Gentle wind sway on instanced biome foliage and merged choppable tree canopies.
    updateBiomeFoliageWind(time);
    updateFrontierLivestock(time);
    staticWindUniform.value = time;
    if (this.reedWindUniform) this.reedWindUniform.value = time;
    updateFinalStoryMotion.call(this as unknown as WorldBuilderThis, time);
    this.updateAmbientLife(time, dt);
    // Walk-in building roofs hide while the hero stands inside.
    updateEnterableRoofs.call(this as unknown as WorldBuilderThis, px, pz);
    updateSunvaleBarnRoof(px, pz);
    // Torch flames flicker only in the active dungeon chamber.
    if (this.activeDungeonId) updateDungeonTorches(this as unknown as WorldBuilderThis, time);
    let anySparkNear = false;
    let sparkDirty = false;
    for (const source of this.sparkSources) {
      const sdx = source.originX - px;
      const sdz = source.originZ - pz;
      const near = sdx * sdx + sdz * sdz <= ENTITY_SLEEP_SQ;
      if (source.active !== near) {
        source.active = near;
        if (!near) {
          for (let i = 0; i < source.count; i++) source.mesh.setMatrixAt(source.offset + i, this.zeroMatrix);
          sparkDirty = true;
        }
      }
      if (!near) continue;
      anySparkNear = true;
      for (let i = 0; i < source.count; i++) {
        const cycle = 1.5 + (i % 3) * 0.32;
        const t = ((((time * source.speed + i * 0.37 + source.seed) % cycle) + cycle) % cycle) / cycle;
        const angle = source.seed + i * 2.399 + t * 1.7;
        const ring = source.spread * (0.24 + 0.76 * (((i * 37) % 11) / 10)) * (1 - t * 0.45);
        sparkDummy.position.set(
          source.originX + Math.cos(angle) * ring + Math.sin(time * 2.1 + i) * 0.08 * t,
          source.originY + t * source.height,
          source.originZ + Math.sin(angle) * ring + Math.cos(time * 1.7 + i * 1.3) * 0.08 * t,
        );
        const s = Math.max(0.001, (1 - t * t) * (0.65 + (((i * 13) % 7) / 7) * 0.65));
        sparkDummy.scale.setScalar(s);
        sparkDummy.rotation.set(time * 2.4 + i, time * 1.8 + i * 0.7, 0);
        sparkDummy.updateMatrix();
        source.mesh.setMatrixAt(source.offset + i, sparkDummy.matrix);
      }
      sparkDirty = true;
    }
    if (this.sparkMesh) {
      if (this.sparkMesh.visible !== anySparkNear) this.sparkMesh.visible = anySparkNear;
      if (sparkDirty) this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // Goblin banners.
    for (const flag of this.flagPivots) {
      flag.pivot.rotation.z = Math.sin(time * 2.6 + flag.phase) * 0.14;
      flag.pivot.rotation.y = Math.sin(time * 1.7 + flag.phase) * 0.2;
    }

    // Skill Guild gate doors swing open for Lv 15+ gatherers.
    const gateTarget = this.guildGateOpen ? 1.28 : 0;
    if (this.guildGateLeft) {
      this.guildGateLeft.rotation.y += (gateTarget - this.guildGateLeft.rotation.y) * Math.min(1, dt * 6);
    }
    if (this.guildGateRight) {
      this.guildGateRight.rotation.y += (-gateTarget - this.guildGateRight.rotation.y) * Math.min(1, dt * 6);
    }
    if (this.shortcutGatePortal && this.shortcutGatePortal.visible) {
      this.shortcutGatePortal.rotation.z = time * 0.8;
      const pulse = 1 + 0.06 * Math.sin(time * 4.6);
      this.shortcutGatePortal.scale.set(pulse, pulse, 1);
    }
    for (let i = 0; i < this.gateGlowMats.length; i++) {
      this.gateGlowMats[i].emissiveIntensity = 0.75 + 0.32 * Math.sin(time * 3.4 + i * 1.4);
    }

    // Totem eyes.
    for (let i = 0; i < this.totemEyes.length; i++) {
      const eye = this.totemEyes[i];
      const material = eye.material as THREE.MeshLambertMaterial;
      material.emissiveIntensity = 1.25 + 0.7 * Math.sin(time * 4.5 + i * 1.7);
    }

    // Lava glow.
    if (this.lavaMats.length >= 2) {
      this.lavaMats[0].emissiveIntensity = 1.2 + 0.28 * Math.sin(time * 2.1);
      this.lavaMats[1].emissiveIntensity = 1.0 + 0.34 * Math.sin(time * 2.7 + 1);
    }

    if (this.robotActive) {
      for (let i = 0; i < this.robotGlowMats.length; i++) {
        this.robotGlowMats[i].emissiveIntensity = 1.35 + 0.35 * Math.sin(time * 3.1 + i * 1.7);
      }
    }

    // World-anchored 120-particle ambient system; individual particles drift in
    // world space and only respawn near the camera when their lifetime ends.
    updateAmbientParticles.call(
      this as unknown as WorldBuilderThis,
      dt,
      time,
      options.playerPos.x,
      options.playerPos.z,
      Boolean(this.activeDungeonId) && !this.robotActive,
      this.robotActive,
    );

    // Pasture herd movement and respawns run on the 150ms interval tick.

    // Per-frame visuals for nearby entities.
    for (const enemy of this.enemies) {
      if (!this.robotEnemyEnabled() && ROBOT_ENEMY_KINDS.has(enemy.kind)) {
        enemy.sleep();
        if (enemy.root.visible) enemy.root.visible = false;
        continue;
      }
      const ex = enemy.root.position.x - options.playerPos.x;
      const ez = enemy.root.position.z - options.playerPos.z;
      if (ex * ex + ez * ez > ENTITY_SLEEP_SQ) {
        enemy.sleep();
        continue;
      }
      enemy.wake();
      enemy.setOverheadContext(options.playerCombatLevel ?? 1, options.lockedEnemy === enemy);
      enemy.updateVisual(dt, alpha);
    }

    for (const boss of this.bosses) {
      const bx = boss.root.position.x - options.playerPos.x;
      const bz = boss.root.position.z - options.playerPos.z;
      if (bx * bx + bz * bz > ENTITY_SLEEP_SQ) {
        boss.sleep();
        continue;
      }
      boss.wake();
      if (options.hostBoss) boss.updateVisual(dt, time, alpha);
      else boss.updateRemote(dt, time);
    }
  }

  // ---------------------------------------------------------------------------
  // F2 World Override Editor support
  // ---------------------------------------------------------------------------

  setEditorPaused(paused: boolean): void {
    this.editorPaused = paused;
  }

  private captureEditorOrigins(): void {
    for (const [node, meta] of this.resourceMeta) {
      this.editorOrigins.set(node, { x: node.x, z: node.z, rotY: meta.rotY });
    }
  }

  private composeEditorBase(x: number, z: number, rotY: number, scale: number): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, getTerrainHeight(x, z), z),
      new THREE.Quaternion().setFromAxisAngle(this.yAxis, rotY),
      new THREE.Vector3(scale, scale, scale),
    );
  }

  /** Rebuilds spatial hashes after editor moves/additions/removals. */
  refreshEditorSpatialIndexes(): void {
    this.buildColliderGrid();
    this.buildNodeGrid();
  }

  private removeCollider(collider: CircleCollider): void {
    const index = this.colliders.indexOf(collider);
    if (index >= 0) this.colliders.splice(index, 1);
  }

  private editorMaterial(hex: number, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color: hex, emissive, emissiveIntensity, flatShading: true });
  }

  getEditorNodeInfos(): EditorNodeInfo[] {
    const out: EditorNodeInfo[] = [];
    for (const node of this.allNodes) {
      if (node.kind === 'fish') continue;
      if (this.editorHiddenNodes.has(node)) continue;
      const rotY = node.editorAdded
        ? node.root.rotation.y
        : (this.resourceMeta.get(node)?.rotY ?? 0);
      out.push({
        node,
        label: node.name,
        category: node.kind === 'rock' ? 'ore' : 'tree',
        x: node.x,
        z: node.z,
        rotY,
        y: getTerrainHeight(node.x, node.z) + node.anchorY * 0.55,
        addedUid: this.editorAddedNodeUid.get(node) ?? null,
      });
    }
    return out;
  }

  editorAddedPropInfos(): EditorPropInfo[] {
    return Array.from(this.editorAddedProps.values()).map((entry) => ({
      uid: entry.uid,
      prefab: entry.prefab,
      label: entry.label,
      x: entry.x,
      z: entry.z,
      rotY: entry.rotY,
      root: entry.root,
    }));
  }

  editorOriginalTransform(node: ResourceNode): { x: number; z: number; rotY: number } | null {
    const origin = this.editorOrigins.get(node);
    return origin ? { ...origin } : null;
  }

  editorIsHidden(node: ResourceNode): boolean {
    return this.editorHiddenNodes.has(node);
  }

  editorNodeTransform(node: ResourceNode): { x: number; z: number; rotY: number } {
    const rotY = node.editorAdded
      ? node.root.rotation.y
      : (this.resourceMeta.get(node)?.rotY ?? 0);
    return { x: node.x, z: node.z, rotY };
  }

  /** Moves/rotates an existing merged node (re-bakes its slice) or an added group. */
  editorMoveNode(node: ResourceNode, x: number, z: number, rotY: number): void {
    const oldX = node.x;
    const oldZ = node.z;
    const col = this.treeColliders.get(node) ?? this.rockColliders.get(node);
    if (node.editorAdded) {
      node.x = x;
      node.z = z;
      node.root.position.set(x, getTerrainHeight(x, z), z);
      node.root.rotation.y = rotY;
      if (col) {
        col.x = x;
        col.z = z;
      }
      return;
    }
    const meta = this.resourceMeta.get(node);
    if (!meta) return;
    const oldRot = meta.rotY;
    const hidden = this.editorHiddenNodes.has(node);
    node.x = x;
    node.z = z;
    meta.rotY = rotY;
    const newBase = this.composeEditorBase(x, z, rotY, meta.scale);
    meta.base = newBase;

    // Re-bake merged canopy/rock vertex slice with delta rotation + new ground height.
    const slot = this.resourceSlots.get(node);
    if (slot) {
      const rot = rotY - oldRot;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const oldY = getTerrainHeight(oldX, oldZ);
      const newY = getTerrainHeight(x, z);
      const src = slot.mainPos;
      const next = new Float32Array(src.length);
      for (let i = 0; i < src.length; i += 3) {
        const dx = src[i] - oldX;
        const dz = src[i + 2] - oldZ;
        next[i] = x + dx * cos + dz * sin;
        next[i + 1] = src[i + 1] + (newY - oldY);
        next[i + 2] = z - dx * sin + dz * cos;
      }
      slot.mainPos = next;
      const pos = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      if (!node.depleted && !hidden) arr.set(next, slot.start * 3);
      else arr.fill(0, slot.start * 3, (slot.start + slot.count) * 3);
      pos.needsUpdate = true;
      if (slot.depletedMesh) {
        slot.depletedMesh.position.set(x, 0, z);
        slot.depletedMesh.rotation.y = rotY;
        slot.depletedMesh.updateMatrix();
      }
    }

    const trunkSlot = this.treeTrunkSlots.get(node);
    if (trunkSlot) {
      trunkSlot.base = newBase;
      trunkSlot.mesh.setMatrixAt(trunkSlot.index, hidden || node.depleted ? this.zeroMatrix : newBase);
      trunkSlot.mesh.instanceMatrix.needsUpdate = true;
    }

    const oreSlot = this.oreRockSlots.get(node);
    if (oreSlot) {
      oreSlot.base = newBase;
      const showRock = !node.depleted && !hidden;
      oreSlot.rocks.setMatrixAt(oreSlot.index, showRock ? newBase : this.zeroMatrix);
      oreSlot.crystals.setMatrixAt(oreSlot.index, showRock ? newBase : this.zeroMatrix);
      oreSlot.rubble.setMatrixAt(oreSlot.index, !hidden && node.depleted ? newBase : this.zeroMatrix);
      oreSlot.rocks.instanceMatrix.needsUpdate = true;
      oreSlot.crystals.instanceMatrix.needsUpdate = true;
      oreSlot.rubble.instanceMatrix.needsUpdate = true;
    }

    if (col) {
      col.x = x;
      col.z = z;
    }
  }

  /** Hides or restores an existing node's merged visuals and colliders. */
  editorSetHidden(node: ResourceNode, hidden: boolean): void {
    if (hidden) this.editorHiddenNodes.add(node);
    else this.editorHiddenNodes.delete(node);
    if (node.editorAdded) {
      node.root.visible = !hidden;
      const col = this.treeColliders.get(node) ?? this.rockColliders.get(node);
      if (col) col.disabled = hidden || node.depleted;
      return;
    }
    const depleted = node.depleted;
    const slot = this.resourceSlots.get(node);
    if (slot) {
      const pos = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      if (hidden || depleted) arr.fill(0, slot.start * 3, (slot.start + slot.count) * 3);
      else arr.set(slot.mainPos, slot.start * 3);
      pos.needsUpdate = true;
      if (slot.depletedMesh) slot.depletedMesh.visible = !hidden && depleted;
    }
    const trunkSlot = this.treeTrunkSlots.get(node);
    if (trunkSlot) {
      trunkSlot.mesh.setMatrixAt(trunkSlot.index, hidden || depleted ? this.zeroMatrix : trunkSlot.base);
      trunkSlot.mesh.instanceMatrix.needsUpdate = true;
    }
    const oreSlot = this.oreRockSlots.get(node);
    if (oreSlot) {
      const showRock = !hidden && !depleted;
      oreSlot.rocks.setMatrixAt(oreSlot.index, showRock ? oreSlot.base : this.zeroMatrix);
      oreSlot.crystals.setMatrixAt(oreSlot.index, showRock ? oreSlot.base : this.zeroMatrix);
      oreSlot.rubble.setMatrixAt(oreSlot.index, !hidden && depleted ? oreSlot.base : this.zeroMatrix);
      oreSlot.rocks.instanceMatrix.needsUpdate = true;
      oreSlot.crystals.instanceMatrix.needsUpdate = true;
      oreSlot.rubble.instanceMatrix.needsUpdate = true;
    }
    const rockCollider = this.rockColliders.get(node);
    if (rockCollider) rockCollider.disabled = hidden || depleted;
    const treeCollider = this.treeColliders.get(node);
    if (treeCollider) treeCollider.disabled = hidden;
  }

  /** Resets an existing node to its unmodified base-world position/rotation. */
  editorResetNode(node: ResourceNode): void {
    const origin = this.editorOrigins.get(node);
    if (!origin) return;
    if (this.editorHiddenNodes.has(node)) this.editorSetHidden(node, false);
    this.editorMoveNode(node, origin.x, origin.z, origin.rotY);
  }

  private addEditorTree(uid: string, treeKind: TreeKind, x: number, z: number, rotY: number): ResourceNode {
    const key = this.ensureTreeProto(treeKind, 0);
    const protoGeo = this.treeProtos.get(key)!;
    const trunkGeo = this.treeTrunkProtos.get(key);
    const info = TREE_INFO[treeKind];
    const visualScale = fitPropScale(propGeometryHeight(protoGeo), 1, TREE_PROP_HEIGHT_RANGE);
    const root = new THREE.Group();
    root.name = `editor-${uid}`;
    const visual = new THREE.Group();
    const depletedVisual = new THREE.Group();
    const canopy = new THREE.Mesh(protoGeo, this.gltfTreeMat);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    visual.add(canopy);
    if (trunkGeo) {
      const trunk = new THREE.Mesh(trunkGeo, this.barkMaterialFor(treeKind));
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      visual.add(trunk);
    }
    if (this.stumpProto) {
      const stump = new THREE.Mesh(this.stumpProto, this.instancedPropMat);
      stump.name = `Stump-${uid}`;
      stump.castShadow = true;
      stump.receiveShadow = true;
      depletedVisual.add(stump);
    } else {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.58, 6), this.shared.trunkMat);
      stump.position.y = 0.29;
      depletedVisual.add(stump);
    }
    visual.scale.setScalar(visualScale);
    depletedVisual.scale.setScalar(visualScale);
    depletedVisual.visible = false;
    root.add(visual, depletedVisual);
    root.position.set(x, getTerrainHeight(x, z), z);
    root.rotation.y = rotY;
    this.root.add(root);
    const node: ResourceNode = {
      id: `editor-${uid}`,
      kind: treeKind,
      oreTier: 'none',
      treeKind,
      fishKind: 'none',
      name: info.name,
      x,
      z,
      radius: 0.55,
      anchorY: propGeometryHeight(protoGeo) * visualScale,
      hitsLeft: info.hits,
      maxHits: info.hits,
      depleted: false,
      respawnAt: 0,
      shake: 0,
      scale: 1,
      chunkIndex: this.chunkIndexAt(x, z),
      root,
      visual,
      depletedVisual,
      extraTop: null,
      editorAdded: true,
    };
    const collider: CircleCollider = { x, z, radius: 0.65, tag: 'tree-trunk' };
    this.colliders.push(collider);
    this.treeColliders.set(node, collider);
    this.trees.push(node);
    this.allNodes.push(node);
    this.nodeById.set(node.id, node);
    this.editorAddedNodes.set(uid, node);
    this.editorAddedNodeUid.set(node, uid);
    return node;
  }

  private addEditorRock(uid: string, oreTier: OreKind, x: number, z: number, rotY: number): ResourceNode {
    const key: string = oreTier;
    if (!this.rockProtos.has(key)) {
      this.rockProtos.set(key, this.makeOreBoulderGeometry());
      this.rockCrystalProtos.set(key, this.makeOreCrystalGeometry(oreTier));
    }
    const info = ORE_INFO[oreTier];
    const root = new THREE.Group();
    root.name = `editor-${uid}`;
    const visual = new THREE.Group();
    const depletedVisual = new THREE.Group();
    const boulder = new THREE.Mesh(this.rockProtos.get(key)!, this.oreRockPbrMaterial());
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    visual.add(boulder);
    const crystals = new THREE.Mesh(this.rockCrystalProtos.get(key)!, this.oreCrystalMaterial(oreTier));
    crystals.castShadow = true;
    visual.add(crystals);
    const rubble = new THREE.Mesh(this.makeOreRubbleGeometry(), this.oreRubblePbrMaterial());
    rubble.castShadow = true;
    rubble.receiveShadow = true;
    depletedVisual.add(rubble);
    depletedVisual.visible = false;
    root.add(visual, depletedVisual);
    root.position.set(x, getTerrainHeight(x, z), z);
    root.rotation.y = rotY;
    this.root.add(root);
    const node: ResourceNode = {
      id: `editor-${uid}`,
      kind: 'rock',
      oreTier,
      treeKind: 'none',
      fishKind: 'none',
      name: info.name,
      x,
      z,
      radius: 1.05,
      anchorY: 1.55,
      hitsLeft: info.hits,
      maxHits: info.hits,
      depleted: false,
      respawnAt: 0,
      shake: 0,
      scale: 1,
      chunkIndex: this.chunkIndexAt(x, z),
      root,
      visual,
      depletedVisual,
      extraTop: null,
      editorAdded: true,
    };
    const collider: CircleCollider = { x, z, radius: 0.68, tag: 'ore-rock' };
    this.colliders.push(collider);
    this.rockColliders.set(node, collider);
    this.rocks.push(node);
    this.allNodes.push(node);
    this.nodeById.set(node.id, node);
    this.editorAddedNodes.set(uid, node);
    this.editorAddedNodeUid.set(node, uid);
    return node;
  }

  private buildEditorProp(uid: string, prefab: string, x: number, z: number, rotY: number): boolean {
    const group = new THREE.Group();
    group.name = `EditorProp-${uid}`;
    let label = 'Prop';
    let localColliders: EditorLocalCollider[] = [];

    const markShadows = (): void => {
      group.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = true;
      });
    };

    switch (prefab) {
      case 'fence': {
        label = 'Fence';
        const wood = this.editorMaterial(0x7b5636);
        for (const px of [-1.15, 1.15]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), wood);
          post.position.set(px, 0.55, 0);
          group.add(post);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 4), wood);
          cap.position.set(px, 1.18, 0);
          cap.rotation.y = Math.PI / 4;
          group.add(cap);
        }
        for (const py of [0.45, 0.85]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 0.1), wood);
          rail.position.set(0, py, 0);
          group.add(rail);
        }
        localColliders = [{ x: -1.1, z: 0, x2: 1.1, z2: 0, r: 0.28 }];
        break;
      }
      case 'lamp': {
        label = 'Streetlamp';
        const iron = this.editorMaterial(0x2f3a42);
        const glow = this.editorMaterial(0xffc766, 0xffb347, 0.95);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.24, 8), iron);
        base.position.y = 0.12;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.0, 8), iron);
        post.position.y = 1.68;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), iron);
        arm.position.set(0.22, 3.18, 0);
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.3), glow);
        lantern.position.set(0.46, 3.0, 0);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 4), iron);
        cap.position.set(0.46, 3.32, 0);
        cap.rotation.y = Math.PI / 4;
        group.add(base, post, arm, lantern, cap);
        localColliders = [{ x: 0, z: 0, r: 0.24 }];
        break;
      }
      case 'bridge': {
        label = 'Bridge (decorative)';
        const deckMat = this.editorMaterial(0x8a623e);
        const plankMat = this.editorMaterial(0x9d7449);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.18, 6.0), deckMat);
        deck.position.y = 0.14;
        group.add(deck);
        for (let i = 0; i < 10; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.05, 0.42), plankMat);
          plank.position.set(0, 0.245, -2.7 + i * 0.6);
          group.add(plank);
        }
        for (const px of [-1.55, 1.55]) {
          for (const pz of [-2.7, -0.9, 0.9, 2.7]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.16), deckMat);
            post.position.set(px, 0.52, pz);
            group.add(post);
          }
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 5.8), plankMat);
          rail.position.set(px, 1.02, 0);
          group.add(rail);
        }
        localColliders = [
          { x: -1.55, z: -3.0, x2: -1.55, z2: 3.0, r: 0.22 },
          { x: 1.55, z: -3.0, x2: 1.55, z2: 3.0, r: 0.22 },
        ];
        break;
      }
      case 'prop:crate':
        label = 'Crate';
        addAssetPropMesh(group, 'crate', 0, 0, 0, 0, 1.05);
        localColliders = [{ x: 0, z: 0, r: 0.48 }];
        break;
      case 'prop:barrel':
        label = 'Barrel';
        addAssetPropMesh(group, 'barrel', 0, 0, 0, 0, 1);
        localColliders = [{ x: 0, z: 0, r: 0.45 }];
        break;
      case 'prop:bench':
        label = 'Bench';
        addAssetPropMesh(group, 'bench', 0, 0, 0, 0, 1.1);
        localColliders = [{ x: 0, z: 0, r: 0.55 }];
        break;
      case 'prop:chest':
        label = 'Chest';
        addAssetPropMesh(group, 'chest', 0, 0, 0, 0, 1);
        localColliders = [{ x: 0, z: 0, r: 0.5 }];
        break;
      case 'prop:tent':
        label = 'Tent';
        addAssetPropMesh(group, 'tent', 0, 0, 0, 0, 1);
        localColliders = [{ x: 0, z: 0, r: 1.55 }];
        break;
      case 'prop:signpost':
        label = 'Signpost';
        addAssetPropMesh(group, 'signpost', 0, 0, 0, 0, 1);
        localColliders = [{ x: 0, z: 0, r: 0.35 }];
        break;
      case 'prop:pillar':
        label = 'Stone Pillar';
        addAssetPropMesh(group, 'stonePillar', 0, 0, 0, 0, 1);
        localColliders = [{ x: 0, z: 0, r: 0.48 }];
        break;
      case 'prop:well':
        label = 'Well';
        addKaykitModelMesh(group, 'prop.kaykitWell', 3.15, 0, 0, 0, 0, 'EditorWell');
        localColliders = [{ x: 0, z: 0, r: 1.35 }];
        break;
      default:
        return false;
    }
    markShadows();
    group.position.set(x, getTerrainHeight(x, z), z);
    group.rotation.y = rotY;
    const colliders: CircleCollider[] = [];
    for (const lc of localColliders) {
      const collider: CircleCollider = { x, z, radius: lc.r, tag: 'editor-prop' };
      this.colliders.push(collider);
      colliders.push(collider);
    }
    const entry: EditorPropEntry = {
      uid,
      prefab,
      label,
      root: group,
      x,
      z,
      rotY,
      localColliders,
      colliders,
    };
    this.editorAddedProps.set(uid, entry);
    this.root.add(group);
    this.applyEditorPropTransform(entry, x, z, rotY);
    return true;
  }

  private applyEditorPropTransform(entry: EditorPropEntry, x: number, z: number, rotY: number): void {
    entry.x = x;
    entry.z = z;
    entry.rotY = rotY;
    entry.root.position.set(x, getTerrainHeight(x, z), z);
    entry.root.rotation.y = rotY;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const rotate = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
    for (let i = 0; i < entry.colliders.length; i++) {
      const lc = entry.localColliders[i];
      const collider = entry.colliders[i];
      const [ax, az] = rotate(lc.x, lc.z);
      collider.x = ax;
      collider.z = az;
      if (lc.x2 !== undefined && lc.z2 !== undefined) {
        const [bx, bz] = rotate(lc.x2, lc.z2);
        collider.x2 = bx;
        collider.z2 = bz;
      } else {
        delete collider.x2;
        delete collider.z2;
      }
      collider.radius = lc.r;
    }
  }

  /** Adds one editor prefab (trees, ore and props; bushes are owned by ForageField). */
  editorAddPrefab(uid: string, prefab: string, x: number, z: number, rotY: number): boolean {
    if (prefab.startsWith('tree:')) {
      const kind = prefab.slice(5) as TreeKind;
      if (!(kind in TREE_INFO)) return false;
      this.addEditorTree(uid, kind, x, z, rotY);
      this.refreshEditorSpatialIndexes();
      return true;
    }
    if (prefab.startsWith('ore:')) {
      const tier = prefab.slice(4) as OreKind;
      if (!(tier in ORE_INFO)) return false;
      this.addEditorRock(uid, tier, x, z, rotY);
      this.refreshEditorSpatialIndexes();
      return true;
    }
    if (this.buildEditorProp(uid, prefab, x, z, rotY)) {
      this.refreshEditorSpatialIndexes();
      return true;
    }
    return false;
  }

  /** Moves/rotates an editor-added resource node or prop (caller refreshes indexes on commit). */
  editorMoveAdded(uid: string, x: number, z: number, rotY: number): boolean {
    const node = this.editorAddedNodes.get(uid);
    if (node) {
      this.editorMoveNode(node, x, z, rotY);
      return true;
    }
    const prop = this.editorAddedProps.get(uid);
    if (prop) {
      this.applyEditorPropTransform(prop, x, z, rotY);
      return true;
    }
    return false;
  }

  /** Permanently removes an editor-added resource node or prop. */
  editorRemoveAdded(uid: string): boolean {
    const node = this.editorAddedNodes.get(uid);
    if (node) {
      node.root.removeFromParent();
      for (const list of [this.trees, this.rocks, this.allNodes]) {
        const index = list.indexOf(node);
        if (index >= 0) list.splice(index, 1);
      }
      this.nodeById.delete(node.id);
      const treeCollider = this.treeColliders.get(node);
      if (treeCollider) {
        this.removeCollider(treeCollider);
        this.treeColliders.delete(node);
      }
      const rockCollider = this.rockColliders.get(node);
      if (rockCollider) {
        this.removeCollider(rockCollider);
        this.rockColliders.delete(node);
      }
      this.editorAddedNodes.delete(uid);
      this.editorAddedNodeUid.delete(node);
      this.refreshEditorSpatialIndexes();
      return true;
    }
    const prop = this.editorAddedProps.get(uid);
    if (prop) {
      for (const collider of prop.colliders) this.removeCollider(collider);
      prop.root.removeFromParent();
      this.editorAddedProps.delete(uid);
      this.refreshEditorSpatialIndexes();
      return true;
    }
    return false;
  }

  /** Applies `/maps/world_overrides.json` (plus local draft) at world startup. */
  applyWorldOverrides(overrides: WorldOverrides): void {
    for (const [id, transform] of Object.entries(overrides.moved)) {
      const node = this.nodeById.get(id);
      if (!node || node.editorAdded) continue;
      this.editorMoveNode(node, transform.x, transform.z, transform.rotY);
    }
    for (const id of overrides.hidden) {
      const node = this.nodeById.get(id);
      if (!node || node.editorAdded) continue;
      this.editorSetHidden(node, true);
    }
    for (const item of overrides.added) {
      if (item.prefab.startsWith('bush:')) continue;
      if (item.prefab.startsWith('tree:')) {
        const kind = item.prefab.slice(5) as TreeKind;
        if (kind in TREE_INFO) this.addEditorTree(item.uid, kind, item.x, item.z, item.rotY);
      } else if (item.prefab.startsWith('ore:')) {
        const tier = item.prefab.slice(4) as OreKind;
        if (tier in ORE_INFO) this.addEditorRock(item.uid, tier, item.x, item.z, item.rotY);
      } else {
        this.buildEditorProp(item.uid, item.prefab, item.x, item.z, item.rotY);
      }
    }
    this.refreshEditorSpatialIndexes();
  }

  dispose(): void {
    if (this.simTimer !== 0) {
      window.clearInterval(this.simTimer);
      this.simTimer = 0;
    }
    this.wildlife.dispose();
    this.herd.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        geometries.add(object.geometry);
        if (Array.isArray(object.material)) object.material.forEach((m) => materials.add(m));
        else materials.add(object.material);
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.root.removeFromParent();
  }
}
