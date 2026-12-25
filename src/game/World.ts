import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ARCHWAYS,
  BOSS_DEFS,
  CAMPFIRE,
  COBBLE_SPOKES,
  ENEMY_SPAWNS,
  FACTION_BUILDINGS,
  FISHING_SPOTS,
  GATE_STATION_IDS,
  GUILD_RESOURCES,
  GUILD_YARD,
  MAP_HALF,
  MAP_SEED,
  PASTURE,
  RESOURCE_RESPAWN_MS,
  ROADS,
  SPAWN_POINTS,
  SHORTCUT_GATE,
  STATIONS,
  STATION_BY_ID,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  VILLAGE_STATION_IDS,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  ZONES,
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
import { StaticGeometryBuilder } from '../engine/StaticGeometryBuilder';
import { InstancedBatchManager } from '../engine/InstancedBatchManager';
import { LivestockHerd, type LivestockAnimal } from './Livestock';

import { createWorldMaterials } from '../world/materials';
import type { WorldBuilderThis } from '../world/builders/context';
import { distanceToWater, dockPlacement, inWaterAt, isOnBridge, isOnDock, RIVER_SAMPLES, WATER_BODIES } from '../world/terrain';
import { CONTACT_SHADOW_Y, DOCK_Y, FLOOR_Y, GROUND_OVERLAY_OFFSET, ROAD_Y, WATER_Y } from '../world/groundLayers';
import {
  getCobbleTexture,
  getGrassTexture,
  getRoadTexture,
} from '../world/textures';
import { loadGraphicsQuality, type GraphicsQuality } from './graphicsQuality';
import { getBlobShadowGeometry, getBlobShadowMaterial } from '../engine/ContactShadow';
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
  buildBankChestProp,
  buildQuestGiverProp,
  buildStoreProp,
  buildBountyBoardProp,
  buildVillageLamps,
  buildDwarfHall,
  buildDwarfStore,
  buildTreehouse,
} from '../world/builders/structures';
import {
  makeWildernessBannerTexture,
  buildWildernessBorder,
  buildArchways,
  buildFireflies,
} from '../world/builders/features';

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
    };

export interface WorldUpdateOptions {
  playerPos: THREE.Vector3;
  playerAlive: boolean;
  onEnemyStrike: (enemy: Enemy) => void;
  onBossImpact?: (bossId: BossId, event: BossHitEvent) => void;
  bossTargets?: Array<{ x: number; z: number }>;
  hostBoss?: boolean;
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
};

export class World {
  readonly scene: THREE.Scene;
  readonly trees: ResourceNode[] = [];
  readonly rocks: ResourceNode[] = [];
  readonly fishingSpots: ResourceNode[] = [];
  readonly enemies: Enemy[] = [];
  readonly bosses: Boss[] = [];
  readonly herd = new LivestockHerd();
  readonly bossById = new Map<BossId, Boss>();
  readonly colliders: CircleCollider[] = [];

  private readonly nodeById = new Map<string, ResourceNode>();
  private readonly allNodes: ResourceNode[] = [];
  private readonly roadSamples: Array<Array<{ x: number; z: number }>> = [];
  private readonly flames: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  private readonly embers: Array<{ mesh: THREE.Mesh; seed: number; speed: number; radius: number }> = [];
  private readonly interactionAnchor = new THREE.Vector3();
  private lowPower = false;
  private readonly flagPivots: Array<{ pivot: THREE.Group; base: number; phase: number }> = [];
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
  private fireflyBase!: Float32Array;
  private terrainMat!: THREE.MeshBasicMaterial;
  private overlayMat!: THREE.MeshBasicMaterial;
  private floorOverlayMat!: THREE.MeshBasicMaterial;
  private graphicsQuality: GraphicsQuality = 'high';
  private graphicsPrepared = false;
  private readonly lowStaticMat = new THREE.MeshBasicMaterial({ vertexColors: true });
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
  private waterFoamMat: THREE.Material | null = null;
  private waterFoamMap: THREE.Texture | null = null;
  private roadMat!: THREE.MeshBasicMaterial;
  /** Instanced spark emitters (campfire, blacksmith forge) animated in update(). */
  sparkMesh: THREE.InstancedMesh | null = null;
  sparkOffset = 0;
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
  private terrainRoot = new THREE.Group();
  private readonly globalProps = new THREE.Group();
  readonly chunks: WorldChunk[];
  private readonly chunkGroups: THREE.Group[];
  private readonly chunkStreamer: ChunkStreamer;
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
  private readonly rockProtos = new Map<string, THREE.BufferGeometry>();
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

  /** Number of 150ms simulation steps run since reset (QA helper). */
  get simTicks(): number {
    return this.simTickCount;
  }
  private readonly fenceBuckets: Array<{ posts: THREE.Matrix4[]; caps: THREE.Matrix4[]; rails: THREE.Matrix4[] }> = [];
  private readonly colliderGrid = new Map<number, CircleCollider[]>();
  private colliderMaxRadius = 0;
  private colliderQuery = 0;
  private readonly instDummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly resourceMergeMeshes = new Map<THREE.Mesh, ResourceNode>();
  private readonly resourceSlots = new Map<ResourceNode, ResourceSlot>();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);

  private shared!: {
    trunkMat: THREE.MeshLambertMaterial;
    barkDark: THREE.MeshLambertMaterial;
    pineMats: THREE.MeshLambertMaterial[];
    oakMats: THREE.MeshLambertMaterial[];
    willowMats: THREE.MeshLambertMaterial[];
    yewMats: THREE.MeshLambertMaterial[];
    magicMats: THREE.MeshLambertMaterial[];
    magicBark: THREE.MeshLambertMaterial;
    stumpTopMat: THREE.MeshLambertMaterial;
    rockMats: THREE.MeshLambertMaterial[];
    crystalMats: Record<OreKind, THREE.MeshLambertMaterial>;
    logMat: THREE.MeshLambertMaterial;
    plankMats: THREE.MeshLambertMaterial[];
    stoneMats: THREE.MeshLambertMaterial[];
    roofSlate: THREE.MeshLambertMaterial;
    roofThatch: THREE.MeshLambertMaterial;
    roofShingle: THREE.MeshLambertMaterial;
    plaster: THREE.MeshLambertMaterial;
    glowWarm: THREE.MeshLambertMaterial;
    glowOrange: THREE.MeshLambertMaterial;
    cobbleMats: THREE.MeshLambertMaterial[];
  };

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'WaywardReachWorld';
    scene.add(this.root);
    this.createMaterials();
    // Ground gets its own textured materials so flat overlays can carry
    // polygonOffset without touching the shared prop shader. All maps are
    // procedural 256x256 CanvasTextures generated once at startup.
    // Large ground planes use unlit Basic materials with the procedural
    // canvas maps and baked vertex tints. No per-pixel lighting on the ground.
    const grassMap = getGrassTexture();
    this.terrainMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      map: grassMap,
      color: 0xf2f7e8,
    });
    this.overlayMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      map: grassMap,
      color: 0xf2f7e8,
      ...GROUND_OVERLAY_OFFSET,
    });
    this.roadMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      map: getRoadTexture(),
      color: 0xf2eee2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.floorOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xe8e4d8,
      map: getCobbleTexture(),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    // Shared vertex-colour material for static props and instanced batches.
    this.staticPropMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.instancedPropMat = this.staticPropMat;
    this.terrainRoot.name = 'GlobalTerrain';
    this.globalProps.name = 'GlobalProps';
    this.root.add(this.terrainRoot, this.globalProps);
    this.globalProps.add(this.herd.group);
    this.chunkStreamer = new ChunkStreamer(this.root);
    this.chunks = this.chunkStreamer.chunks;
    this.chunkGroups = this.chunkStreamer.groups;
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
    this.mergeMaterialMeshes(this.overlayMat, 'GroundOverlays', true, -2);
    this.mergeMaterialMeshes(this.roadMat, 'RoadPaths', true, -2);
    this.buildGrassAndFlowers();
    this.buildPasture();
    this.buildVillage();
    this.buildFactionVillages();
    this.buildGuildYard();
    this.buildShortcutGate();
    this.buildArchways();
    this.buildBiomeProps();
    this.buildRuins();
    this.buildWildernessBorder();
    this.buildBuildingFloors();

    const layout = generateResourceLayout(MAP_SEED);
    this.chunkDefinitions = buildMapSquareDefinitions(layout);
    for (const tree of layout.trees) this.buildTree(tree);
    for (const rock of layout.rocks) this.buildRock(rock);
    for (const spot of FISHING_SPOTS) this.buildFishSpot(spot);
    this.mergeNodeVisuals();
    this.finalizeResourceInstances();
    this.buildContactShadows();
    this.partitionStaticIntoChunks();

    ENEMY_SPAWNS.forEach((spawn, index) => {
      const enemy = new Enemy(index, spawn);
      this.enemies.push(enemy);
      this.root.add(enemy.root);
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
    this.buildWaterColliders();
    this.buildColliderGrid();
    this.buildNodeGrid();
    this.freezeStaticMatrices();
    this.prepareGraphicsToggle();
    this.setGraphicsQuality(loadGraphicsQuality());
    this.updateChunks(SPAWN_POINTS[0].x, SPAWN_POINTS[0].z);
    this.updateNearbyNodes(SPAWN_POINTS[0].x, SPAWN_POINTS[0].z);
    this.simTimer = window.setInterval(() => this.runIntervalTick(), SIM_INTERVAL_MS);
  }

  // ---------------------------------------------------------------------------
  // Sliding 3x3 map-square streaming: modular 70x70 squares named chunk_x_z
  // ---------------------------------------------------------------------------

  private chunkIndexAt(x: number, z: number): number {
    return chunkIndexAtCoord(x, z);
  }

  /** Slides the 3x3 map-square window around the player (see ChunkStreamer). */
  updateChunks(x: number, z: number): void {
    this.chunkStreamer.update(x, z);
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
    merged.castShadow = false;
    merged.receiveShadow = true;
    for (const mesh of meshes) mesh.removeFromParent();
    root.add(merged);
  }

  /** Collapses a fishing spot's visual into ONE glowing shimmering mesh. */
  private compressFishVisual(visual: THREE.Group): void {
    const geometries: THREE.BufferGeometry[] = [];
    const originals: THREE.Mesh[] = [];
    const bake = new THREE.Color();
    let ringCount = 0;
    for (const child of [...visual.children]) {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
      const mat = child.material as THREE.Material & { color?: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number };
      child.updateMatrix();
      const source = child.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      for (const attr of Object.keys(geometry.attributes)) {
        if (attr !== 'position' && attr !== 'normal') geometry.deleteAttribute(attr);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      geometry.applyMatrix4(child.matrix);
      const base = mat.color ?? bake.setRGB(1, 1, 1);
      const emissive = mat.emissive;
      const glow = emissive ? (mat.emissiveIntensity ?? 0) * 0.4 : 0;
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      if (mat.transparent) {
        // Outer ring bright, inner ring dimmer (matches the original two opacities).
        const dim = ringCount === 0 ? 1 : 0.7;
        for (let i = 0; i < count; i++) {
          colors[i * 3] = base.r * dim;
          colors[i * 3 + 1] = base.g * dim;
          colors[i * 3 + 2] = base.b * dim;
        }
        ringCount++;
      } else {
        for (let i = 0; i < count; i++) {
          colors[i * 3] = Math.min(1, base.r * 0.82 + (emissive ? emissive.r * glow : 0));
          colors[i * 3 + 1] = Math.min(1, base.g * 0.82 + (emissive ? emissive.g * glow : 0));
          colors[i * 3 + 2] = Math.min(1, base.b * 0.82 + (emissive ? emissive.b * glow : 0));
        }
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometries.push(geometry);
      originals.push(child);
    }
    if (geometries.length === 0) return;
    const mergedGeometry = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!mergedGeometry) return;
    const glowMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const merged = new THREE.Mesh(mergedGeometry, glowMat);
    merged.name = 'FishVisual';
    merged.renderOrder = 4;
    for (const mesh of originals) mesh.removeFromParent();
    visual.add(merged);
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
    for (const node of this.allNodes) {
      if (node.kind === 'fish') {
        exclude.add(node.visual);
        exclude.add(node.depletedVisual);
      } else {
        exclude.add(node.root);
      }
    }
    for (const enemy of this.enemies) exclude.add(enemy.root);
    for (const boss of this.bosses) exclude.add(boss.root);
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
    const skipRoots = new Set<THREE.Object3D>([this.terrainRoot, this.globalProps]);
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
    for (const spot of this.fishingSpots) dynamic.add(spot.root);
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
    const keep = new Set<THREE.Object3D>([this.terrainRoot, this.globalProps, ...this.chunkGroups]);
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

  private oreProtoCrystalMat = gameMaterial(0xffffff, { roughness: 0.38, metalness: 0.15 });

  private createMaterials(): void { this.shared = createWorldMaterials(); }

  private roadControlLength(road: RoadDef): number { return roadControlLength.call(this as unknown as WorldBuilderThis, road); }

  // ---------------------------------------------------------------------------
  // Ground, water, cliffs and roads
  // ---------------------------------------------------------------------------

  private buildLandmass(): void { buildLandmass.call(this as unknown as WorldBuilderThis); }

  private buildWater(): void { buildWater.call(this as unknown as WorldBuilderThis); }

  private buildBridges(): void { buildBridges.call(this as unknown as WorldBuilderThis); }

  private zoneExitAngles(zone: ZoneDef): number[] { return zoneExitAngles.call(this as unknown as WorldBuilderThis, zone); }

  private buildCliffs(): void { buildCliffs.call(this as unknown as WorldBuilderThis); }

  private buildStrip(samples: Array<{ x: number; z: number }>, width: number, y: number, paletteHex: number[], name: string, seedSalt: number, jitter = 0.16, material?: THREE.Material): void { buildStrip.call(this as unknown as WorldBuilderThis, samples, width, y, paletteHex, name, seedSalt, jitter, material); }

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

  /** Stone floor aprons in front of each doorway, sitting at FLOOR_Y. */
  private buildBuildingFloors(): void {
    const dummy = new THREE.Object3D();
    const items: Array<{ x: number; z: number; rot: number; w: number; d: number; color: number }> = [];
    for (const b of VILLAGE_BUILDINGS) {
      const rot = Math.atan2(VILLAGE_CENTER.x - b.x, VILLAGE_CENTER.z - b.z);
      const doorOffset = b.id === 'bank' ? 4.5 : 4.6;
      const localX = -0.4;
      const localZ = doorOffset / 2 + 0.55;
      const x = b.x + localX * Math.cos(rot) + localZ * Math.sin(rot);
      const z = b.z - localX * Math.sin(rot) + localZ * Math.cos(rot);
      const color = b.id === 'forge' ? 0x85827a : b.id === 'tavern' ? 0xa38c6a : b.id === 'bank' ? 0x9a968b : 0x9b917f;
      items.push({ x, z, rot, w: 2.55, d: 1.05, color });
    }
    for (const b of FACTION_BUILDINGS) {
      if (b.kind === 'dwarfHall') {
        const localZ = 2.4 + 0.58;
        items.push({
          x: b.x + localZ * Math.sin(b.rotation),
          z: b.z + localZ * Math.cos(b.rotation),
          rot: b.rotation,
          w: 3.1,
          d: 1.05,
          color: 0x8d8a80,
        });
      } else if (b.kind === 'dwarfStore') {
        const localZ = 1.9 + 0.55;
        items.push({
          x: b.x + localZ * Math.sin(b.rotation),
          z: b.z + localZ * Math.cos(b.rotation),
          rot: b.rotation,
          w: 2.7,
          d: 0.95,
          color: 0x8d8a80,
        });
      }
    }
    if (items.length === 0) return;
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geometry, this.floorOverlayMat, items.length);
    mesh.name = 'BuildingFloorAprons';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = -3;
    const color = new THREE.Color();
    items.forEach((item, index) => {
      dummy.position.set(item.x, FLOOR_Y, item.z);
      dummy.rotation.set(0, item.rot, 0);
      dummy.scale.set(item.w, 1, item.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, color.setHex(item.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.globalProps.add(mesh);
  }

  /** Lightweight blob contact shadows for trees, rocks and static NPCs. */
  private buildContactShadows(): void {
    const items: Array<{ x: number; z: number; rot: number; diameter: number }> = [];
    for (const node of this.trees) {
      const kindFactor = node.treeKind === 'oak' || node.treeKind === 'magic' ? 3.5 : node.treeKind === 'willow' ? 3.4 : node.treeKind === 'yew' ? 2.5 : 2.9;
      items.push({ x: node.x, z: node.z, rot: (node.x * 1.7 + node.z * 0.9) % Math.PI, diameter: kindFactor * node.scale });
    }
    for (const node of this.rocks) {
      items.push({ x: node.x, z: node.z, rot: (node.x * 0.7 - node.z * 1.3) % Math.PI, diameter: Math.max(3.0, node.radius * 4.3) * node.scale });
    }
    const quests = STATION_BY_ID.get('quests');
    if (quests) items.push({ x: quests.x, z: quests.z, rot: 0.3, diameter: 1.25 });
    const quartermaster = STATION_BY_ID.get('quartermaster');
    if (quartermaster) {
      items.push({ x: quartermaster.x, z: quartermaster.z + 0.4, rot: 0.1, diameter: 1.35 });
    }
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(getBlobShadowGeometry(), getBlobShadowMaterial(), items.length);
    mesh.name = 'ContactShadows';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    const dummy = this.instDummy;
    items.forEach((item, index) => {
      dummy.position.set(item.x, CONTACT_SHADOW_Y, item.z);
      dummy.rotation.set(0, item.rot, 0);
      dummy.scale.set(item.diameter, 1, item.diameter * 0.94);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.globalProps.add(mesh);
  }

  private buildCobblePlaza(): void { buildCobblePlaza.call(this as unknown as WorldBuilderThis); }

  private clusterCenter(zone: ZoneDef): { x: number; z: number } { return clusterCenter.call(this as unknown as WorldBuilderThis, zone); }

  private distanceToAnyRoad(x: number, z: number): number { return distanceToAnyRoad.call(this as unknown as WorldBuilderThis, x, z); }

  // ---------------------------------------------------------------------------
  // Grass, wildflowers, village, campfire and stations
  // ---------------------------------------------------------------------------

  private buildGrassAndFlowers(): void { buildGrassAndFlowers.call(this as unknown as WorldBuilderThis); }

  private buildVillage(): void {
    this.buildCampfire();
    for (const building of VILLAGE_BUILDINGS) this.buildHouse(building);
    this.buildFurnaceProp();
    this.buildAnvilProp();
    this.buildHearthProp();
    this.buildAlchemyProp();
    this.buildStoreProp();
    this.buildBankChestProp(STATION_BY_ID.get('bank')!);
    this.buildQuestGiverProp();
    this.buildBountyBoardProp();
    this.buildVillageFences();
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

  private buildHouse(building: BuildingDef): void { buildHouse.call(this as unknown as WorldBuilderThis, building); }

  private buildFurnaceProp(): void { buildFurnaceProp.call(this as unknown as WorldBuilderThis); }

  private buildAnvilProp(st: (typeof STATIONS)[number] = STATION_BY_ID.get('anvil')!): void { buildAnvilProp.call(this as unknown as WorldBuilderThis, st); }

  private buildHearthProp(): void { buildHearthProp.call(this as unknown as WorldBuilderThis); }

  private buildAlchemyProp(): void { buildAlchemyProp.call(this as unknown as WorldBuilderThis); }

  private buildBankChestProp(st: (typeof STATIONS)[number]): void { buildBankChestProp.call(this as unknown as WorldBuilderThis, st); }

  private buildQuestGiverProp(): void { buildQuestGiverProp.call(this as unknown as WorldBuilderThis); }

  private buildStoreProp(): void { buildStoreProp.call(this as unknown as WorldBuilderThis); }

  private buildBountyBoardProp(): void { buildBountyBoardProp.call(this as unknown as WorldBuilderThis); }

  private buildFence(x1: number, z1: number, x2: number, z2: number): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    if (length < 1.4) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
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
    const mainRoadIds = ['village-woods', 'village-outpost', 'village-quarry', 'village-south'];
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
        if (distanceToWater(p0.x, p0.z) < 2.5 || distanceToWater(p1.x, p1.z) < 2.5) continue;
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
    const trailIds = ['woods-quarry', 'outpost-fen'];
    for (const id of trailIds) {
      const index = ROADS.findIndex((road) => road.id === id);
      if (index < 0) continue;
      const samples = this.roadSamples[index];
      const side = id === 'woods-quarry' ? 1 : -1;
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
    const stoneMap = this.shared.stoneMats[0].map;
    const stone = gameMaterial(0x9c9689, { map: stoneMap });
    const moss = gameMaterial(0x6f8060, { map: stoneMap });
    const sites: Array<[number, number, number]> = [
      [-58, 14, -0.7],
      [60, 54, 1.1],
      [76, 96, 0.2],
      [-106, -14, -0.3],
      [36, -50, 0.9],
    ];
    for (const [cx, cz, rot] of sites) {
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
  }

  /** Weathered stone ruins and interactive Prayer Altar at the northern crossroads. */
  private buildPrayerAltar(ax: number, az: number): void {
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

    // Two-step circular dais.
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
    const { minX, maxX, minZ, maxZ } = { minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD, maxZ: cz + halfD };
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
      this.buildFence(x1, z1, x2, z2);
      fenceCollider(x1, z1, x2, z2);
    }
    // Gate posts with glowing lantern caps.
    const wood = this.shared.barkDark;
    const gold = gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.5, emissive: 0x8a5c12, emissiveIntensity: 0.35 });
    for (const side of [-1, 1]) {
      const gx = cx + side * gateHalf;
      shadowMesh(this.root, new THREE.BoxGeometry(0.32, 2.1, 0.32), wood, gx, 1.05, maxZ);
      shadowMesh(this.root, new THREE.ConeGeometry(0.28, 0.36, 4), this.shared.plankMats[1], gx, 2.28, maxZ).rotation.y = Math.PI / 4;
      shadowMesh(this.root, new THREE.BoxGeometry(0.2, 0.2, 0.2), gold, gx, 2.02, maxZ + 0.22);
      this.colliders.push({ x: gx, z: maxZ, radius: 0.42, tag: 'pasture-gate' });
    }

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
    const patchGeo = new THREE.PlaneGeometry(halfW * 2 - 0.4, halfD * 2 - 0.4);
    const patchUv = patchGeo.getAttribute('uv');
    for (let i = 0; i < patchUv.count; i++) {
      patchUv.setXY(i, (patchUv.getX(i) * (halfW * 2)) / 7, (patchUv.getY(i) * (halfD * 2)) / 7);
    }
    patchUv.needsUpdate = true;
    const patch = new THREE.Mesh(patchGeo, meadowMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(cx, ROAD_Y, cz);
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

    // Hay bales stacked along the west and north edges.
    const hay = gameMaterial(0xd9b75c, { roughness: 0.95 });
    const hayDark = gameMaterial(0xb38f3f, { roughness: 0.95 });
    const baleGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 8);
    const bales: Array<[number, number, number, number]> = [
      [minX + 1.3, minZ + 1.5, 0, 0],
      [minX + 1.35, minZ + 2.65, 0.1, 0],
      [minX + 1.3, minZ + 1.5, 1.0, 0.9],
      [maxX - 1.5, minZ + 1.4, 0, 0],
      [maxX - 2.65, minZ + 1.5, 0.08, 0],
      [maxX - 1.55, minZ + 1.4, 1.0, 0.8],
    ];
    for (const [bx, bz, by, rot] of bales) {
      const bale = shadowMesh(this.root, baleGeo, hay, bx, 0.57 + by, bz);
      bale.rotation.z = Math.PI / 2;
      bale.rotation.y = rot;
      const band = shadowMesh(this.root, new THREE.CylinderGeometry(0.57, 0.57, 0.14, 8), hayDark, bx, 0.57 + by, bz);
      band.rotation.z = Math.PI / 2;
      band.rotation.y = rot;
    }
    this.colliders.push({ x: minX + 1.35, z: minZ + 2.0, radius: 1.25, tag: 'hay-bale' });
    this.colliders.push({ x: maxX - 2.0, z: minZ + 1.5, radius: 1.35, tag: 'hay-bale' });

    // Water trough near the centre-north of the field.
    const troughX = cx + 2.2;
    const troughZ = cz - 3.3;
    shadowMesh(this.root, new THREE.BoxGeometry(2.3, 0.55, 0.85), this.shared.plankMats[0], troughX, 0.34, troughZ);
    shadowMesh(this.root, new THREE.BoxGeometry(2.0, 0.08, 0.58), gameMaterial(0x4d7f8a, { roughness: 0.3, metalness: 0.1 }), troughX, 0.62, troughZ);
    for (const sx of [-1, 1]) {
      shadowMesh(this.root, new THREE.BoxGeometry(0.18, 0.18, 0.95), this.shared.logMat, troughX + sx * 0.96, 0.07, troughZ);
    }
    this.colliders.push({ x: troughX, z: troughZ, radius: 1.15, tag: 'trough' });

    // Open-sided timber shelter along the north fence.
    const shelterX = cx - 2.6;
    const shelterZ = minZ + 2.25;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        shadowMesh(this.root, new THREE.CylinderGeometry(0.09, 0.11, 1.85, 5), this.shared.logMat, shelterX + sx * 1.25, 0.92, shelterZ + sz * 0.85);
      }
    }
    const roof = shadowMesh(this.root, new THREE.BoxGeometry(3.3, 0.16, 2.5), this.shared.roofThatch, shelterX, 1.92, shelterZ);
    roof.rotation.z = 0.07;
    shadowMesh(this.root, new THREE.BoxGeometry(3.1, 0.16, 0.2), this.shared.logMat, shelterX, 1.68, shelterZ - 0.85);
    shadowMesh(this.root, new THREE.BoxGeometry(0.2, 0.16, 2.2), this.shared.logMat, shelterX - 1.2, 1.68, shelterZ);
    shadowMesh(this.root, new THREE.BoxGeometry(0.2, 0.16, 2.2), this.shared.logMat, shelterX + 1.2, 1.68, shelterZ);
    shadowMesh(this.root, new THREE.BoxGeometry(2.6, 0.3, 1.5), hayDark, shelterX, 0.17, shelterZ);
  }

  private buildVillageLamps(): void { buildVillageLamps.call(this as unknown as WorldBuilderThis); }

  // ---------------------------------------------------------------------------
  // Archways, biome landmarks and fireflies
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // Fishing spots
  // ---------------------------------------------------------------------------

  private buildFishSpot(spot: FishingSpotDef): void {
    const info = FISH_INFO[spot.fish];
    const root = new THREE.Group();
    root.position.set(spot.x, 0, spot.z);
    root.rotation.y = spot.facing;
    root.name = spot.id;
    this.root.add(root);
    const visual = new THREE.Group();
    const depletedVisual = new THREE.Group();
    root.add(visual, depletedVisual);

    const placement = dockPlacement(spot);
    if (placement) {
      // Start the deck right at the bank and run it out over the water.
      const dock = new THREE.Group();
      dock.name = `${spot.id}-Dock`;
      // Deck top sits at DOCK_Y (0.14); planks are built 0.15 above the group origin.
      dock.position.set(placement.x, DOCK_Y - 0.15, placement.z);
      dock.rotation.y = placement.angle;
      this.root.add(dock);
      const ironMat = gameMaterial(0x3a4148, { roughness: 0.42, metalness: 0.65 });
      const dockPosts: Array<[number, number]> = [];
      for (let i = 0; i < 4; i++) {
        const px = -0.5 - i * 0.99;
        const plank = shadowMesh(dock, new THREE.BoxGeometry(0.88, 0.1, 1.15), i % 2 ? this.shared.plankMats[0] : this.shared.plankMats[1], px, 0.1, 0);
        plank.rotation.y = i % 2 ? 0.03 : -0.03;
        // Iron brackets and bolts holding each deck plank to the cross-beams.
        for (const bz of [-0.43, 0.43]) {
          shadowMesh(dock, new THREE.BoxGeometry(0.18, 0.045, 0.24), ironMat, px, 0.172, bz);
          shadowMesh(dock, new THREE.BoxGeometry(0.07, 0.06, 0.07), ironMat, px, 0.195, bz).rotation.y = Math.PI / 4;
        }
      }
      // Cross-beams under the planks plus an iron end bracket.
      for (const bx of [-1.18, -2.46, -3.34]) {
        shadowMesh(dock, new THREE.BoxGeometry(0.18, 0.15, 1.28), this.shared.logMat, bx, 0.025, 0);
      }
      shadowMesh(dock, new THREE.BoxGeometry(0.16, 0.12, 1.25), this.shared.logMat, -3.86, 0.02, 0);
      shadowMesh(dock, new THREE.BoxGeometry(0.12, 0.18, 0.28), ironMat, -3.8, 0.14, 0);
      const dockCos = Math.cos(dock.rotation.y);
      const dockSin = Math.sin(dock.rotation.y);
      for (const pz of [-0.62, 0.62]) {
        for (const px of [-0.72, -2.05, -3.72]) {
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
        const foamY = WATER_Y + 0.006;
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

    const ringMat = new THREE.MeshBasicMaterial({
      color: info.color,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.06, 22), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    ring.renderOrder = 4;
    visual.add(ring);
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xc8fff8, transparent: true, opacity: 0.55, toneMapped: false, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 16), innerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.13;
    inner.renderOrder = 4;
    visual.add(inner);

    const fishMat = gameMaterial(info.color, { roughness: 0.48, metalness: 0.2, emissive: info.color, emissiveIntensity: 0.25 });
    const fish = shadowMesh(visual, new THREE.OctahedronGeometry(0.3, 0), fishMat, 0.05, 0.44, 0);
    fish.scale.set(0.32, 0.58, 1.0);
    fish.rotation.set(0.45, 0.4, 0);
    const tail = shadowMesh(visual, new THREE.ConeGeometry(0.14, 0.3, 4), fishMat, 0.05, 0.55, -0.36);
    tail.rotation.x = -1.1;
    for (const side of [-1, 1]) {
      shadowMesh(visual, new THREE.ConeGeometry(0.055, 0.42, 4), fishMat, 0.05 + side * 0.14, 0.57, 0.13).rotation.z = side * 0.9;
    }
    for (let i = 0; i < 4; i++) {
      const a = 0.9 + i * 0.5;
      const reed = shadowMesh(visual, new THREE.ConeGeometry(0.035, 0.72 + (i % 2) * 0.24, 4), gameMaterial(0x6d8a55, { roughness: 0.95 }), Math.cos(a) * 1.04, 0.4, Math.sin(a) * 1.04);
      reed.rotation.z = (i % 2 ? 1 : -1) * 0.1;
    }

    this.compressFishVisual(visual);

    const dryRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.84, 18),
      new THREE.MeshLambertMaterial({ color: 0x74949a, transparent: true, opacity: 0.35 }),
    );
    dryRing.rotation.x = -Math.PI / 2;
    dryRing.position.y = 0.11;
    depletedVisual.add(dryRing);
    depletedVisual.visible = false;

    const node: ResourceNode = {
      id: spot.id,
      kind: 'fish',
      oreTier: 'none',
      treeKind: 'none',
      fishKind: info.kind,
      name: info.spotName,
      x: spot.x,
      z: spot.z,
      radius: 0.95,
      anchorY: 1.25,
      hitsLeft: 1,
      maxHits: 1,
      depleted: false,
      respawnAt: 0,
      shake: 0,
      scale: 1,
      chunkIndex: this.chunkIndexAt(spot.x, spot.z),
      root,
      visual,
      depletedVisual,
      extraTop: ring,
    };
    this.fishingSpots.push(node);
    this.allNodes.push(node);
    this.nodeById.set(node.id, node);
  }

  // ---------------------------------------------------------------------------
  // Faction villages: Highland Dwarf Outpost and Sylvan Ranger Camp
  // ---------------------------------------------------------------------------

  private buildFactionVillages(): void {
    for (const building of FACTION_BUILDINGS) {
      if (building.kind === 'dwarfHall') this.buildDwarfHall(building.x, building.z, building.rotation);
      else if (building.kind === 'dwarfStore') this.buildDwarfStore(building.x, building.z, building.rotation);
      else if (building.kind === 'treehouse') this.buildTreehouse(building.x, building.z, building.radius, building.rotation);
      else this.buildTentProp(building.x, building.z, building.rotation);
      if (building.kind === 'dwarfHall' || building.kind === 'dwarfStore' || building.kind === 'rangerShed') {
        // Solid wall capsule along the building's long local X axis.
        const half = building.radius * 0.55;
        const dx = Math.cos(building.rotation) * half;
        const dz = -Math.sin(building.rotation) * half;
        this.colliders.push({
          x: building.x - dx,
          z: building.z - dz,
          x2: building.x + dx,
          z2: building.z + dz,
          radius: building.radius * 0.8,
          tag: `faction-${building.id}`,
        });
      } else {
        this.colliders.push({
          x: building.x,
          z: building.z,
          radius: building.kind === 'treehouse' ? 1.5 : building.radius,
          tag: `faction-${building.id}`,
        });
      }
    }
    for (const station of STATIONS) {
      if (VILLAGE_STATION_IDS.has(station.id) || GATE_STATION_IDS.has(station.id) || station.id === 'altar') continue;
      this.buildFactionStationProp(station);
      this.colliders.push({ x: station.x, z: station.z, radius: station.radius + 0.35, tag: `station-${station.id}` });
    }
  }

  private buildGuildYard(): void {
    const { x: cx, z: cz, radius, gateX, gateZ } = GUILD_YARD;
    const gateAngle = -Math.PI / 2;
    const posts = 28;
    const gapHalf = 0.205;
    // Earth and cobble floor inside the fence.
    const floorMat = this.shared.cobbleMats[1].clone();
    floorMat.polygonOffset = true;
    floorMat.polygonOffsetFactor = -2;
    floorMat.polygonOffsetUnits = -6;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.4, 28), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, FLOOR_Y, cz);
    floor.receiveShadow = true;
    floor.name = 'GuildYardFloor';
    this.root.add(floor);

    const ringPoints: Array<{ x: number; z: number; a: number }> = [];
    for (let i = 0; i < posts; i++) {
      const a = (i / posts) * TAU - Math.PI / 2 + Math.PI / posts;
      const delta = Math.atan2(Math.sin(a - gateAngle), Math.cos(a - gateAngle));
      if (Math.abs(delta) < gapHalf) continue;
      const px = cx + Math.cos(a) * radius;
      const pz = cz + Math.sin(a) * radius;
      ringPoints.push({ x: px, z: pz, a });
      const post = shadowMesh(this.root, new THREE.CylinderGeometry(0.13, 0.17, 1.55, 5), this.shared.barkDark, px, 0.77, pz);
      post.rotation.y = a;
      shadowMesh(this.root, new THREE.ConeGeometry(0.17, 0.28, 4), gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.5 }), px, 1.68, pz).rotation.y = a * 2;
      this.colliders.push({ x: px, z: pz, radius: 0.5, tag: 'guild-fence' });
    }
    for (let i = 0; i < ringPoints.length; i++) {
      const a = ringPoints[i];
      const b = ringPoints[(i + 1) % ringPoints.length];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      // Skip the wrap-around pair across the gate opening.
      const angleGap = Math.abs(Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a)));
      if (dist > radius * 0.9 || dist < 0.4 || angleGap > (TAU / posts) * 1.5) continue;
      const midX = (a.x + b.x) / 2;
      const midZ = (a.z + b.z) / 2;
      const rail = shadowMesh(this.root, new THREE.BoxGeometry(0.09, 0.09, dist), this.shared.plankMats[1], midX, 0.62, midZ);
      rail.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      const rail2 = shadowMesh(this.root, new THREE.BoxGeometry(0.09, 0.09, dist), this.shared.plankMats[1], midX, 1.08, midZ);
      rail2.rotation.y = rail.rotation.y;
      // Continuous solid rail collider between the two posts.
      const parts = Math.max(1, Math.ceil(dist / 1.6));
      for (let p = 0; p < parts; p++) {
        const t0 = p / parts;
        const t1 = (p + 1) / parts;
        this.colliders.push({
          x: a.x + (b.x - a.x) * t0,
          z: a.z + (b.z - a.z) * t0,
          x2: a.x + (b.x - a.x) * t1,
          z2: a.z + (b.z - a.z) * t1,
          radius: 0.26,
          tag: 'guild-fence',
        });
      }
    }
    // Two stone gate posts with gold runes and a hanging guild banner.
    for (const side of [-1, 1]) {
      const gx = gateX + side * 1.75;
      shadowMesh(this.root, new THREE.BoxGeometry(0.85, 0.5, 0.85), this.shared.stoneMats[1], gx, 0.25, gateZ);
      shadowMesh(this.root, new THREE.BoxGeometry(0.62, 2.9, 0.62), this.shared.stoneMats[0], gx, 1.9, gateZ);
      shadowMesh(this.root, new THREE.BoxGeometry(0.82, 0.28, 0.82), this.shared.stoneMats[2], gx, 3.45, gateZ);
      const runeMat = gameMaterial(0xf2c65c, { emissive: 0xc98a1f, emissiveIntensity: 0.85, roughness: 0.4, metalness: 0.4 });
      this.gateGlowMats.push(runeMat);
      const rune = shadowMesh(this.root, new THREE.OctahedronGeometry(0.17, 0), runeMat, gx, 2.5, gateZ + 0.3);
      rune.scale.set(0.8, 1.5, 0.35);
      const rune2 = shadowMesh(this.root, new THREE.OctahedronGeometry(0.11, 0), runeMat, gx, 1.65, gateZ + 0.3);
      rune2.scale.set(0.8, 1.2, 0.35);
      this.colliders.push({ x: gx, z: gateZ, radius: 0.55, tag: 'guild-post' });
    }
    const bannerMat = new THREE.MeshLambertMaterial({ color: 0x2d6f8e, side: THREE.DoubleSide, emissive: 0x0f3344, emissiveIntensity: 0.35 });
    const banner = shadowMesh(this.root, new THREE.PlaneGeometry(1.6, 0.85), bannerMat, gateX, 3.25, gateZ + 0.36);
    banner.name = 'GuildGateBanner';
    shadowMesh(this.root, new THREE.BoxGeometry(2.0, 0.12, 0.12), this.shared.barkDark, gateX, 3.72, gateZ + 0.34);

    // Swinging gate doors (kept out of the static merge so they can open).
    const woodMat = gameMaterial(0x73512f, { roughness: 0.88 });
    const ironMat = gameMaterial(0x4b5964, { roughness: 0.42, metalness: 0.55 });
    const goldMat = gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.5, emissive: 0x8a5c12, emissiveIntensity: 0.35 });
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'GuildGateLeft' : 'GuildGateRight';
      pivot.position.set(gateX + side * 1.46, 0, gateZ);
      this.root.add(pivot);
      const inner = -side;
      for (const px of [0.12, 0.52, 0.92, 1.3]) {
        shadowMesh(pivot, new THREE.BoxGeometry(0.11, 1.9, 0.09), woodMat, inner * px, 1.12, 0);
      }
      for (const py of [0.4, 1.15, 1.86]) {
        shadowMesh(pivot, new THREE.BoxGeometry(1.42, 0.13, 0.13), woodMat, inner * 0.71, py, 0);
      }
      for (const py of [0.62, 1.62]) {
        shadowMesh(pivot, new THREE.BoxGeometry(1.36, 0.08, 0.15), ironMat, inner * 0.71, py, 0);
      }
      const gem = shadowMesh(pivot, new THREE.OctahedronGeometry(0.13, 0), goldMat, inner * 1.24, 1.15, 0.08);
      gem.scale.z = 0.5;
      if (side === -1) this.guildGateLeft = pivot;
      else this.guildGateRight = pivot;
    }
    this.guildGateCollider = { x: gateX, z: gateZ, radius: 1.5, tag: 'guild-gate', disabled: false };
    this.colliders.push(this.guildGateCollider);
    // Hint sign just outside the gate.
    shadowMesh(this.root, new THREE.CylinderGeometry(0.06, 0.08, 1.6, 5), this.shared.logMat, gateX - 2.9, 0.8, gateZ + 1.1);
    const sign = shadowMesh(this.root, new THREE.BoxGeometry(1.2, 0.62, 0.08), this.shared.plankMats[0], gateX - 2.9, 1.55, gateZ + 1.1);
    sign.rotation.y = 0.2;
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

  private buildDwarfHall(x: number, z: number, rotation: number): void { buildDwarfHall.call(this as unknown as WorldBuilderThis, x, z, rotation); }

  private buildDwarfStore(x: number, z: number, rotation: number): void { buildDwarfStore.call(this as unknown as WorldBuilderThis, x, z, rotation); }

  private buildTreehouse(x: number, z: number, radius: number, rotation: number): void { buildTreehouse.call(this as unknown as WorldBuilderThis, x, z, radius, rotation); }

  private buildFactionStationProp(station: (typeof STATIONS)[number]): void {
    if (station.id === 'campfire_dwarf' || station.id === 'campfire_ranger') {
      this.buildFactionCampfire(station.x, station.z);
      return;
    }
    if (station.id === 'dwarf_anvil') {
      this.buildAnvilProp(station);
      return;
    }
    if (station.id === 'bank_dwarf') {
      this.buildBankChestProp(station);
      return;
    }
    const group = new THREE.Group();
    group.position.set(station.x, 0, station.z);
    group.name = `FactionStation-${station.id}`;
    this.root.add(group);
    if (station.id === 'smelter') {
      // Advanced Smeltery: squat stone furnace with a tall glowing chimney.
      shadowMesh(group, new THREE.BoxGeometry(2.4, 1.4, 2.0), this.shared.stoneMats[0], 0, 0.7, 0);
      shadowMesh(group, new THREE.BoxGeometry(2.0, 1.4, 1.7), this.shared.stoneMats[1], 0, 1.9, 0);
      shadowMesh(group, new THREE.CylinderGeometry(0.66, 0.9, 2.7, 7), this.shared.stoneMats[2], 0, 3.7, -0.25);
      shadowMesh(group, new THREE.CylinderGeometry(0.86, 0.72, 0.4, 7), this.shared.stoneMats[1], 0, 5.05, -0.25);
      shadowMesh(group, new THREE.BoxGeometry(1.05, 0.72, 0.14), this.shared.glowOrange, 0, 1.0, 1.0);
      shadowMesh(group, new THREE.BoxGeometry(1.4, 0.2, 0.5), this.shared.glowWarm, 0, 0.72, 1.1);
      shadowMesh(group, new THREE.OctahedronGeometry(0.2, 0), this.shared.glowOrange, 0, 5.32, -0.25).scale.set(1, 1.5, 1);
      for (const [cx, cz] of [[1.5, 0.7], [1.82, 0.2], [1.4, 0.1]] as const) shadowMesh(group, new THREE.DodecahedronGeometry(0.3, 0), gameMaterial(0x2b2626, { roughness: 1 }), cx, 0.22, cz);
      const anvil = shadowMesh(group, new THREE.BoxGeometry(0.9, 0.28, 0.45), this.shared.stoneMats[2], -1.55, 0.72, 0.65);
      anvil.rotation.y = 0.4;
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
      // Dwarf quartermaster: short, broad and bearded.
      shadowMesh(group, new THREE.CylinderGeometry(0.3, 0.36, 0.75, 6), gameMaterial(0x6b3c2c, { roughness: 0.9 }), 0, 1.28, 0.4);
      shadowMesh(group, new THREE.BoxGeometry(0.62, 0.58, 0.44), gameMaterial(0x7a4a2e, { roughness: 0.88 }), 0, 0.62, 0.4);
      shadowMesh(group, new THREE.IcosahedronGeometry(0.29, 1), gameMaterial(0xd9a47e, { roughness: 0.86 }), 0, 1.86, 0.42);
      const helmet = shadowMesh(group, new THREE.SphereGeometry(0.32, 7, 4, 0, TAU, 0, Math.PI / 2), gameMaterial(0x7c8792, { roughness: 0.5, metalness: 0.45 }), 0, 2.0, 0.4);
      helmet.scale.set(1.0, 0.78, 1.0);
      const beard = shadowMesh(group, new THREE.ConeGeometry(0.24, 0.6, 5), gameMaterial(0xc99a58, { roughness: 0.95 }), 0, 1.48, 0.62);
      beard.rotation.x = 0.1;
      for (const side of [-1, 1]) shadowMesh(group, new THREE.BoxGeometry(0.26, 0.44, 0.28), gameMaterial(0x5b3a2a, { roughness: 0.9 }), side * 0.2, 0.22, 0.4);
    } else if (station.id === 'fletching') {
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
    } else if (station.id === 'slayer') {
      // Hooded Slayer Master beside a small contract board.
      shadowMesh(group, new THREE.CylinderGeometry(0.3, 0.46, 1.35, 6), gameMaterial(0x2e4a3a, { roughness: 0.92 }), 0, 0.76, 0);
      shadowMesh(group, new THREE.CylinderGeometry(0.25, 0.32, 0.56, 6), gameMaterial(0x3a5d49, { roughness: 0.9 }), 0, 1.55, 0);
      shadowMesh(group, new THREE.IcosahedronGeometry(0.25, 1), gameMaterial(0xd7a47a, { roughness: 0.88 }), 0, 2.02, 0.05);
      const hood = shadowMesh(group, new THREE.ConeGeometry(0.4, 0.6, 6, 1, true), gameMaterial(0x243a2e, { roughness: 0.95, side: THREE.DoubleSide }), 0, 2.28, -0.02);
      hood.rotation.y = 0.5;
      for (const side of [-1, 1]) shadowMesh(group, new THREE.BoxGeometry(0.2, 0.5, 0.24), gameMaterial(0x24332a, { roughness: 0.9 }), side * 0.39, 1.55, 0.08).rotation.z = side * 0.2;
      const cape = shadowMesh(group, new THREE.ConeGeometry(0.52, 1.45, 6, 1, true), gameMaterial(0x1d3026, { roughness: 0.96, side: THREE.DoubleSide }), 0, 1.0, -0.22);
      cape.rotation.x = -0.1;
      const bow = shadowMesh(group, new THREE.TorusGeometry(0.36, 0.03, 4, 10, Math.PI), this.shared.plankMats[0], 0.18, 1.7, -0.42);
      bow.rotation.z = Math.PI / 2;
      bow.scale.y = 1.35;
      // Contract board.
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

  private buildFactionCampfire(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.name = 'FactionCampfire';
    this.root.add(group);
    const stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const stoneMats = [this.shared.rockMats[0], this.shared.rockMats[1], this.shared.rockMats[2]];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const stone = shadowMesh(group, stoneGeo, stoneMats[i % 3], Math.cos(a) * 0.94, 0.14, Math.sin(a) * 0.94);
      stone.scale.set(1.0 + (i % 3) * 0.1, 0.78 + (i % 2) * 0.12, 1.08);
      stone.rotation.set(0.2 * i, a * 1.3, 0.1 * i);
    }
    const ash = new THREE.Mesh(new THREE.CircleGeometry(0.78, 12), new THREE.MeshLambertMaterial({ color: 0x2c2725 }));
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = 0.06;
    group.add(ash);
    shadowMesh(group, new THREE.CircleGeometry(0.56, 10), gameMaterial(0xff7d2e, { emissive: 0xff4b12, emissiveIntensity: 0.85, roughness: 0.9 }), 0, 0.075, 0).rotation.x = -Math.PI / 2;
    const logGeo = new THREE.CylinderGeometry(0.095, 0.12, 1.05, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.35;
      const log = shadowMesh(group, logGeo, i % 2 === 0 ? this.shared.logMat : gameMaterial(0x392a23, { roughness: 1 }), Math.cos(a) * 0.23, 0.39, Math.sin(a) * 0.23);
      log.rotation.z = 0.55;
      log.rotation.y = a + 0.4;
    }
  }

  // ---------------------------------------------------------------------------
  // Wilderness border: warning ditch, red posts and PvP banners
  // ---------------------------------------------------------------------------

  private makeWildernessBannerTexture(): THREE.CanvasTexture { return makeWildernessBannerTexture.call(this as unknown as WorldBuilderThis); }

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

    // Ironridge Quarry: rock spires and a broken ore cart.
    const quarry = zoneOf('quarry');
    const spireSpots = [
      [quarry.x - 32, quarry.z - 12], [quarry.x + 24, quarry.z - 18], [quarry.x - 22, quarry.z + 26],
      [quarry.x + 18, quarry.z - 24],
    ] as const;
    for (const [sx, sz] of spireSpots) {
      const group = new THREE.Group();
      group.position.set(sx, 0, sz);
      this.root.add(group);
      const h = 3.2 + rng() * 2.2;
      const lower = shadowMesh(group, new THREE.CylinderGeometry(1.1, 1.7, h * 0.62, 6), this.shared.rockMats[rng() < 0.5 ? 0 : 2], 0, h * 0.31, 0);
      lower.rotation.y = rng() * 1.4;
      const upper = shadowMesh(group, new THREE.DodecahedronGeometry(1.15, 0), this.shared.rockMats[1], 0.18, h * 0.78, 0.1);
      upper.scale.set(0.9, 1.35, 0.9);
      upper.rotation.set(rng(), rng() * 2, rng() * 0.4);
      const tip = shadowMesh(group, new THREE.ConeGeometry(0.55, 1.5, 5), this.shared.rockMats[0], 0.1, h * 1.0 + 0.5, 0);
      tip.rotation.z = (rng() - 0.5) * 0.4;
      const vein = shadowMesh(group, new THREE.OctahedronGeometry(0.24, 0), this.shared.crystalMats.iron, 0.46, h * 0.66, 0.5);
      vein.scale.set(0.7, 1.5, 0.6);
      this.colliders.push({ x: sx, z: sz, radius: 1.5, tag: 'quarry-spire' });
    }
    // Abandoned mine cart near the quarry road.
    {
      const cart = new THREE.Group();
      cart.position.set(quarry.x - 10, 0, quarry.z + 12);
      cart.rotation.y = 0.6;
      this.root.add(cart);
      shadowMesh(cart, new THREE.BoxGeometry(1.35, 0.75, 0.95), this.shared.plankMats[1], 0, 0.72, 0);
      shadowMesh(cart, new THREE.BoxGeometry(1.2, 0.2, 0.8), this.shared.stoneMats[1], 0, 0.4, 0);
      for (const sx of [-0.46, 0.46]) {
        for (const sz of [-0.32, 0.32]) {
          const wheel = shadowMesh(cart, new THREE.CylinderGeometry(0.26, 0.26, 0.12, 8), gameMaterial(0x3a3d40, { roughness: 0.6, metalness: 0.5 }), sx, 0.26, sz);
          wheel.rotation.z = Math.PI / 2;
        }
      }
      for (const [ox, oy, oz, s] of [[-0.2, 1.15, 0.1, 0.25], [0.2, 1.12, -0.12, 0.22], [0.05, 1.18, 0.2, 0.18]] as const) {
        shadowMesh(cart, new THREE.DodecahedronGeometry(s, 0), this.shared.crystalMats.iron, ox, oy, oz);
      }
    }

    // Goblin Outpost: palisade, tents, banners, totem and skull spikes.
    const outpost = zoneOf('outpost');
    const palisadeAngles: Array<[number, number]> = [[-3.05, -1.55], [2.85, 3.12]];
    for (const [start, end] of palisadeAngles) {
      const steps = Math.ceil((end - start) / 0.105);
      for (let i = 0; i <= steps; i++) {
        const a = start + ((end - start) * i) / steps;
        const px = outpost.x + Math.cos(a) * 26.5;
        const pz = outpost.z + Math.sin(a) * 26.5;
        const postH = 2.5 + ((i % 3) - 1) * 0.22;
        const post = shadowMesh(this.root, new THREE.CylinderGeometry(0.19, 0.24, postH, 6), i % 2 === 0 ? this.shared.logMat : this.shared.barkDark, px, postH / 2, pz);
        post.rotation.y = i;
        const tip = shadowMesh(this.root, new THREE.ConeGeometry(0.2, 0.42, 5), this.shared.stumpTopMat, px, postH + 0.18, pz);
        tip.rotation.y = i * 0.5;
        if (i % 6 === 2) {
          const rope = shadowMesh(this.root, new THREE.TorusGeometry(0.24, 0.045, 4, 7), gameMaterial(0x8a6a46, { roughness: 0.96 }), px, 1.65, pz);
          rope.rotation.x = Math.PI / 2;
          if (i > 0) {
            const pa = start + ((end - start) * (i - 1)) / steps;
            const ax = outpost.x + Math.cos(pa) * 26.5;
            const az = outpost.z + Math.sin(pa) * 26.5;
            this.colliders.push({ x: ax, z: az, x2: px, z2: pz, radius: 0.28, tag: 'palisade' });
          }
        }
      }
      if (steps > 0) {
        const pa = start + ((end - start) * Math.max(0, steps - 1)) / steps;
        const lastX = outpost.x + Math.cos(end) * 26.5;
        const lastZ = outpost.z + Math.sin(end) * 26.5;
        const prevX = outpost.x + Math.cos(pa) * 26.5;
        const prevZ = outpost.z + Math.sin(pa) * 26.5;
        this.colliders.push({ x: prevX, z: prevZ, x2: lastX, z2: lastZ, radius: 0.28, tag: 'palisade' });
      }
    }
    this.buildTentProp(outpost.x - 20, outpost.z + 12, 0.92);
    this.buildTentProp(outpost.x + 19, outpost.z + 10, -0.9);
    this.colliders.push({ x: outpost.x - 20, z: outpost.z + 12, radius: 2.1, tag: 'outpost-tent' });
    this.colliders.push({ x: outpost.x + 19, z: outpost.z + 10, radius: 2.1, tag: 'outpost-tent' });
    this.buildBannerProp(outpost.x - 14, outpost.z + 6, -1, 0.4);
    this.buildBannerProp(outpost.x + 13, outpost.z + 5, 1, 2.2);
    this.colliders.push({ x: outpost.x - 14, z: outpost.z + 6, radius: 0.4, tag: 'outpost-banner' });
    this.colliders.push({ x: outpost.x + 13, z: outpost.z + 5, radius: 0.4, tag: 'outpost-banner' });
    this.buildTotemProp(outpost.x, outpost.z - 22);
    this.colliders.push({ x: outpost.x, z: outpost.z - 22, radius: 0.65, tag: 'outpost-totem' });
    for (const [sx, sz, h] of [[outpost.x - 10, outpost.z - 20, 2.1], [outpost.x + 10, outpost.z - 21, 2.0], [outpost.x + 20, outpost.z - 4, 2.2], [outpost.x - 21, outpost.z - 2, 1.9]] as const) {
      this.buildSkullSpikeProp(sx, sz, h);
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
        const rim = shadowMesh(this.root, new THREE.DodecahedronGeometry(0.3 + rng() * 0.2, 0), this.shared.rockMats[1], rx, 0.14, rz);
        rim.scale.set(1.2, 0.55, 1.0);
        rim.rotation.y = rng() * TAU;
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
    const obsidianSpots = [[summit.x - 29, summit.z + 2], [summit.x + 28, summit.z - 2], [summit.x - 8, summit.z + 26]] as const;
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
      const ember = shadowMesh(this.root, new THREE.DodecahedronGeometry(0.2 + rng() * 0.18, 0), i % 2 === 0 ? lavaMat : this.shared.glowOrange, sx, 0.12, sz);
      ember.scale.y = 0.55;
      ember.rotation.y = rng() * TAU;
    }
  }

  private buildTentProp(x: number, z: number, rotationToCentre: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotationToCentre;
    this.root.add(group);
    const hide = gameMaterial(0x6f4d3d, { roughness: 0.97, side: THREE.DoubleSide });
    const hideDark = gameMaterial(0x593c30, { roughness: 0.97, side: THREE.DoubleSide });
    const trimMat = gameMaterial(0xb39564, { roughness: 0.9 });
    const body = shadowMesh(group, new THREE.ConeGeometry(2.4, 4.0, 6, 1, true), hide, 0, 2.0, 0);
    body.rotation.y = Math.PI / 6;
    body.scale.set(1.08, 1, 1.0);
    shadowMesh(group, new THREE.BoxGeometry(1.05, 0.8, 0.08), hideDark, -0.55, 1.0, -1.72).rotation.set(0.08, -0.42, 0.12);
    shadowMesh(group, triangleGeometry([[-0.78, 0.03, 2.09], [0.78, 0.03, 2.09], [0, 2.35, 0.82]]), trimMat, 0, 0, 0.025);
    shadowMesh(group, triangleGeometry([[-0.58, 0.04, 2.13], [0.58, 0.04, 2.13], [0, 2.05, 0.99]]), hideDark, 0, 0, 0.04);
    const opening = new THREE.Mesh(
      triangleGeometry([[-0.5, 0.05, 2.15], [0.5, 0.05, 2.15], [0, 1.88, 1.05]]),
      new THREE.MeshLambertMaterial({ color: 0x1c1513, side: THREE.DoubleSide }),
    );
    opening.position.z = 0.05;
    group.add(opening);
    for (const side of [-1, 1] as const) {
      const pole = shadowMesh(group, new THREE.CylinderGeometry(0.06, 0.075, 1.85, 5), this.shared.logMat, side * 0.22, 4.35, 0.04);
      pole.rotation.z = side * 0.42;
      pole.rotation.x = 0.06;
    }
    const skull = shadowMesh(group, new THREE.IcosahedronGeometry(0.21, 1), gameMaterial(0xe2d4b8, { roughness: 0.8 }), 0.48, 4.95, 0.08);
    skull.scale.set(0.9, 1.05, 0.88);
    for (const side of [-1, 1] as const) {
      const charm = shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.02, 0.6, 5), gameMaterial(0xe2d4b8, { roughness: 0.8 }), side * 0.62, 1.6, 1.38);
      charm.rotation.z = side * 0.18;
      charm.rotation.x = 0.2;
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
      object.updateMatrix();
      const source = object.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      for (const name of Object.keys(geometry.attributes)) {
        if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      geometry.applyMatrix4(object.matrixWorld);
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometries.push(geometry);
    });
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    return merged ?? new THREE.BufferGeometry();
  }

  private buildTreePrototype(treeKind: TreeKind, variant: number, visual: THREE.Group, depletedVisual: THREE.Group): number {
    let anchorY = 5.05;
    let extraTop: THREE.Object3D | null = null;

    if (treeKind === 'normal') {
      const trunk = shadowMesh(visual, new THREE.CylinderGeometry(0.16, 0.35, 1.85, 5), this.shared.trunkMat, 0, 0.92, 0);
      trunk.rotation.y = variant * 0.4;
      const c1 = shadowMesh(visual, new THREE.ConeGeometry(1.44, 1.9, 4), this.shared.pineMats[0], 0, 2.25, 0);
      c1.rotation.y = variant * 0.33;
      const c2 = shadowMesh(visual, new THREE.ConeGeometry(1.1, 1.62, 4), this.shared.pineMats[1], 0, 3.16, 0);
      c2.rotation.y = variant * 0.5 + 0.3;
      const c3 = shadowMesh(visual, new THREE.ConeGeometry(0.76, 1.42, 4), this.shared.pineMats[2], 0, 4.0, 0);
      c3.rotation.y = variant * 0.2 + 0.6;
      extraTop = c3;
      anchorY = 5.05;
    } else if (treeKind === 'oak') {
      const trunk = shadowMesh(visual, new THREE.CylinderGeometry(0.3, 0.48, 2.35, 5), this.shared.trunkMat, 0, 1.17, 0);
      trunk.rotation.y = variant * 0.33;
      const crownMain = shadowMesh(visual, new THREE.IcosahedronGeometry(1.28, 0), this.shared.oakMats[0], 0, 3.46, 0);
      crownMain.scale.set(1.3, 1.06, 1.22);
      crownMain.rotation.y = variant * 0.7;
      const crownRight = shadowMesh(visual, new THREE.IcosahedronGeometry(0.98, 0), this.shared.oakMats[1], 1.0, 3.12, 0.26);
      crownRight.scale.set(1.08, 0.95, 1.02);
      crownRight.rotation.y = 0.6 + variant;
      const crownLeft = shadowMesh(visual, new THREE.IcosahedronGeometry(0.94, 0), this.shared.oakMats[2], -0.98, 3.02, -0.24);
      crownLeft.scale.set(1.05, 0.92, 1.0);
      crownLeft.rotation.y = 1.4 + variant;
      extraTop = crownMain;
      anchorY = 5.25;
    } else if (treeKind === 'willow') {
      const trunk = shadowMesh(visual, new THREE.CylinderGeometry(0.24, 0.4, 2.7, 5), gameMaterial(0x7a6950, { roughness: 0.96 }), 0, 1.35, 0);
      trunk.rotation.y = variant * 0.3;
      trunk.rotation.z = 0.05;
      const crownMain = shadowMesh(visual, new THREE.IcosahedronGeometry(1.24, 0), this.shared.willowMats[0], 0, 3.56, 0);
      crownMain.scale.set(1.24, 0.86, 1.18);
      crownMain.rotation.y = variant * 0.6;
      const crownA = shadowMesh(visual, new THREE.IcosahedronGeometry(0.88, 0), this.shared.willowMats[1], 0.98, 3.34, 0.22);
      crownA.scale.set(1.06, 0.8, 0.96);
      const crownB = shadowMesh(visual, new THREE.IcosahedronGeometry(0.86, 0), this.shared.willowMats[2], -0.96, 3.3, -0.18);
      crownB.scale.set(1.02, 0.8, 0.94);
      extraTop = crownMain;
      // Two drooping willow fronds keep the silhouette light.
      const frondMat = gameMaterial(0x9cbc86, { roughness: 0.94 });
      const frondSpecs: Array<[number, number, number, number]> = [
        [0.9, 3.0, 0.5, 1.4], [-0.95, 2.95, -0.4, 1.5],
      ];
      for (const [fx, fy, fz, len] of frondSpecs) {
        const frond = shadowMesh(visual, new THREE.ConeGeometry(0.16, len, 4), frondMat, fx, fy - len * 0.42, fz);
        frond.rotation.x = Math.PI + Math.sin(fx * 5) * 0.18;
        frond.rotation.z = Math.cos(fz * 5) * 0.16;
        frond.scale.z = 0.62;
      }
      anchorY = 5.1;
    } else if (treeKind === 'yew') {
      // Yew: dark, dense columnar crown with red berries.
      const trunk = shadowMesh(visual, new THREE.CylinderGeometry(0.26, 0.42, 2.45, 5), this.shared.barkDark, 0, 1.22, 0);
      trunk.rotation.y = variant * 0.33;
      const layerSpecs: Array<[number, number, number]> = [[1.18, 1.65, 2.95], [1.02, 1.55, 3.85], [0.82, 1.42, 4.66], [0.6, 1.25, 5.38]];
      layerSpecs.forEach(([r, h, y], i) => {
        const layer = shadowMesh(visual, new THREE.ConeGeometry(r, h, 4), this.shared.yewMats[i % 3], 0, y, 0);
        layer.rotation.y = variant * 0.4 + i * 0.55;
        if (i === layerSpecs.length - 1) extraTop = layer;
      });
      const berryMat = gameMaterial(0xd63b2f, { emissive: 0x6e150e, emissiveIntensity: 0.55, roughness: 0.45 });
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * TAU + variant * 0.4;
        const y = 2.9 + (i % 2) * 0.62;
        const r = 1.05 - (i % 2) * 0.18;
        shadowMesh(visual, new THREE.OctahedronGeometry(0.085, 0), berryMat, Math.cos(a) * r, y, Math.sin(a) * r);
      }
      anchorY = 6.05;
    } else {
      // Magic Tree: pale silver bark, teal-violet crown and glowing stars.
      const trunk = shadowMesh(visual, new THREE.CylinderGeometry(0.27, 0.44, 2.65, 5), this.shared.magicBark, 0, 1.32, 0);
      trunk.rotation.y = variant * 0.33;
      const crownMain = shadowMesh(visual, new THREE.IcosahedronGeometry(1.38, 0), this.shared.magicMats[0], 0, 3.58, 0);
      crownMain.scale.set(1.18, 1.0, 1.15);
      crownMain.rotation.y = variant * 0.55;
      const crownA = shadowMesh(visual, new THREE.IcosahedronGeometry(0.95, 0), this.shared.magicMats[1], 1.02, 3.42, 0.28);
      crownA.scale.set(1.04, 0.86, 0.98);
      const crownB = shadowMesh(visual, new THREE.IcosahedronGeometry(0.92, 0), this.shared.magicMats[2], -1.0, 3.36, -0.22);
      crownB.scale.set(1.02, 0.84, 0.96);
      const crownC = shadowMesh(visual, new THREE.IcosahedronGeometry(0.86, 0), this.shared.magicMats[1], 0.1, 4.42, -0.1);
      crownC.rotation.y = variant;
      extraTop = crownC;
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xa8fff4, transparent: true, opacity: 0.92, toneMapped: false, fog: false });
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * TAU + variant * 0.5;
        const y = 2.95 + (i % 2) * 0.62;
        const r = 1.32 - (i % 2) * 0.18;
        const star = shadowMesh(visual, new THREE.OctahedronGeometry(0.09, 0), glowMat, Math.cos(a) * r, y, Math.sin(a) * r);
        star.scale.set(0.8, 1.35, 0.8);
      }
      const violetMat = new THREE.MeshBasicMaterial({ color: 0xd7b3ff, transparent: true, opacity: 0.9, toneMapped: false, fog: false });
      shadowMesh(visual, new THREE.OctahedronGeometry(0.075, 0), violetMat, Math.cos(0.5) * 0.86, 4.0, Math.sin(0.5) * 0.86);
      anchorY = 6.35;
    }

    // Chopped stump left behind while the tree regrows.
    shadowMesh(depletedVisual, new THREE.CylinderGeometry(0.32, 0.44, 0.58, 6), this.shared.trunkMat, 0, 0.29, 0);
    shadowMesh(depletedVisual, new THREE.CylinderGeometry(0.29, 0.32, 0.065, 6), this.shared.stumpTopMat, 0, 0.6, 0);
    const sprout = shadowMesh(depletedVisual, new THREE.ConeGeometry(0.16, 0.48, 5), this.shared.pineMats[2], 0.13, 0.83, 0.05);
    sprout.rotation.z = -0.2;
    depletedVisual.visible = false;

    return anchorY;
  }

  private buildRockPrototype(oreTier: OreKind, variant: number, visual: THREE.Group, depletedVisual: THREE.Group): void {
    const stoneA = this.shared.rockMats[(variant + 1) % 3];
    const stoneB = this.shared.rockMats[(variant + 2) % 3];
    // Each ore tier bakes its own coloured vein material into the prototype,
    // then every tier is drawn as its own InstancedMesh batch.
    const crystalMat = this.shared.crystalMats[oreTier] ?? this.oreProtoCrystalMat;
    const main = shadowMesh(visual, new THREE.DodecahedronGeometry(0.98, 0), stoneA, 0, 0.62, 0);
    main.scale.set(1.12, 0.9, 1.04);
    main.rotation.set(0.25, 0.7, 0.12);
    void stoneB;

    // Every ore vein crystal is a cheap 8-triangle octahedron.
    const crystalGeo = new THREE.OctahedronGeometry(1, 0);
    const baseSpecs: Array<[number, number, number, number, number, number]> = [
      [0.24, 1.12, 0.06, 0.24, 0.64, 0.05],
      [-0.38, 0.98, 0.22, 0.18, 0.48, -0.24],
      [0.06, 1.24, -0.32, 0.2, 0.52, 0.16],
      [-0.12, 0.96, -0.08, 0.14, 0.36, -0.08],
    ];
    // Tier-specific vein layouts: copper gets warm clustered shards, tin small
    // rounded nuggets, iron chunky dark-blooded spikes, mithril tall crystal
    // spires and runite a dense crown of large shards.
    const specs = oreTier === 'runite'
      ? [...baseSpecs, [0.42, 0.84, 0.34, 0.19, 0.52, 0.3], [-0.32, 1.24, -0.12, 0.18, 0.56, -0.32]]
      : oreTier === 'mithril'
        ? [...baseSpecs, [0.42, 0.84, 0.34, 0.17, 0.48, 0.3], [-0.3, 1.24, -0.12, 0.16, 0.52, -0.32]]
        : oreTier === 'iron'
          ? [...baseSpecs, [0.48, 0.88, 0.22, 0.21, 0.54, 0.36]]
          : oreTier === 'tin'
            ? [...baseSpecs, [0.46, 0.76, 0.38, 0.15, 0.26, 0.32]]
            : baseSpecs;
    specs.forEach(([cx, cy, cz, sx, sy, rz], i) => {
      const crystal = shadowMesh(visual, crystalGeo, crystalMat, cx, cy, cz);
      crystal.scale.set(sx, sy, sx);
      crystal.rotation.set(0.12 * (i - 1), i * 0.7, rz);
    });

    const rubbleMat = this.shared.rockMats[1];
    for (const [rx, ry, rz, s] of [[0.2, 0.18, 0.12, 0.34], [-0.35, 0.15, -0.1, 0.28], [0.05, 0.13, -0.38, 0.24]] as const) {
      const chunk = shadowMesh(depletedVisual, new THREE.IcosahedronGeometry(s, 0), rubbleMat, rx, ry, rz);
      chunk.rotation.set(rx * 3, rz * 4, ry * 5);
      chunk.scale.y = 0.72;
    }
    const dullCrystal = shadowMesh(depletedVisual, crystalGeo, gameMaterial(0x8ba7a6, { roughness: 0.75 }), 0.16, 0.45, -0.1);
    dullCrystal.scale.set(0.12, 0.24, 0.12);
    depletedVisual.visible = false;

  }

  private buildTree(layout: GatherableLayout): void {
    const treeKind = layout.kind as TreeKind;
    const key: string = treeKind;
    if (!this.treeProtos.has(key)) {
      const protoVisual = new THREE.Group();
      const protoDepleted = new THREE.Group();
      const anchor = this.buildTreePrototype(treeKind, layout.variant, protoVisual, protoDepleted);
      this.treeProtos.set(key, this.bakeColoredGeometry(protoVisual));
      this.treeProtoAnchor.set(key, anchor);
      if (!this.stumpProto) this.stumpProto = this.bakeColoredGeometry(protoDepleted);
    }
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
    this.registerResourceInstance(node, 'tree', key, layout.rotation, layout.scale);
  }

  private buildRock(layout: GatherableLayout): void {
    const oreTier = layout.oreTier ?? 'copper';
    const key: string = oreTier;
    if (!this.rockProtos.has(key)) {
      const protoVisual = new THREE.Group();
      const protoDepleted = new THREE.Group();
      this.buildRockPrototype(oreTier, 0, protoVisual, protoDepleted);
      this.rockProtos.set(key, this.bakeColoredGeometry(protoVisual));
      if (!this.rockRubbleProto) this.rockRubbleProto = this.bakeColoredGeometry(protoDepleted);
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
      anchorY: 2.05 * layout.scale,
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
    this.registerResourceInstance(node, 'rock', key, layout.rotation, layout.scale);
  }

  private registerResourceInstance(node: ResourceNode, kind: 'tree' | 'rock', key: string, rotY: number, scale: number): void {
    const base = new THREE.Matrix4().compose(
      new THREE.Vector3(node.x, 0, node.z),
      new THREE.Quaternion().setFromAxisAngle(this.yAxis, rotY),
      new THREE.Vector3(scale, scale, scale),
    );
    this.resourceMeta.set(node, { chunkIndex: node.chunkIndex, rotY, scale, kind, key, base });
    this.nodeBindings.set(node, { main: [], depleted: [], rotY, scale });
  }

  /**
   * Adds one temporary tree/rock mesh per node in its chunk. StaticGeometryBuilder
   * merges all of them into that chunk's single static mesh, so every active
   * chunk costs one draw call instead of dozens of per-type batches.
   */
  private finalizeResourceInstances(): void {
    this.resourceMergeMeshes.clear();
    this.resourceSlots.clear();
    for (const [node, meta] of this.resourceMeta) {
      const geometry = meta.kind === 'tree' ? this.treeProtos.get(meta.key) : this.rockProtos.get(meta.key);
      if (!geometry) continue;
      const mesh = new THREE.Mesh(geometry, this.instancedPropMat);
      mesh.name = `Resource-${meta.kind}-${meta.key}`;
      mesh.position.set(node.x, 0, node.z);
      mesh.quaternion.setFromAxisAngle(this.yAxis, meta.rotY);
      mesh.scale.setScalar(meta.scale);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      this.chunkGroups[node.chunkIndex].add(mesh);
      this.resourceMergeMeshes.set(mesh, node);
    }
  }

  /**
   * Records merged static meshes plus the vertex ranges of trees/rocks and
   * grass tufts. Harvest and the graphics toggle can hide/show those ranges
   * by editing positions in place, with no scene rebuild or reload.
   */
  private handleOpaqueMerged(merged: THREE.Mesh, offsets: Map<THREE.Mesh, { start: number; count: number }>): void {
    this.staticMergedMeshes.push(merged);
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

  /** Collects materials/meshes that the Low/High toggle swaps in place. */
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
      const lowColor = name === 'VillageCobblePlaza' && m.color ? new THREE.Color(1.08, 1.04, 0.96) : highColor;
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

  /** Switches world visuals between clean vertex-colour Low and textured High. */
  setGraphicsQuality(quality: GraphicsQuality): void {
    if (!this.graphicsPrepared) this.prepareGraphicsToggle();
    this.graphicsQuality = quality;
    const low = quality === 'low';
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
      mesh.material = low ? this.lowStaticMat : highStatic;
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
      if (low) arr.fill(0, slot.start * 3, (slot.start + slot.count) * 3);
      else arr.set(slot.mainPos, slot.start * 3);
      pos.needsUpdate = true;
    }
    for (const mesh of this.foamMeshes) {
      mesh.visible = !low;
    }
    if (low) {
      if (this.waterMap) this.waterMap.offset.set(0, 0);
      if (this.waterFoamMat) (this.waterFoamMat as THREE.MeshBasicMaterial).opacity = 0.76;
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
        for (const node of list) fn(node);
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
    const limit = MAP_HALF - 1;
    const margin = 0.25;
    // Substep large moves so fast frames can never tunnel through fences or rails.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35));
    const stepX = dx / steps;
    const stepZ = dz / steps;
    for (let i = 0; i < steps; i++) {
      const startX = position.x;
      const startZ = position.z;
      position.x = clamp(position.x + stepX, -limit, limit);
      position.z = clamp(position.z + stepZ, -limit, limit);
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

  nearestLivingEnemy(position: THREE.Vector3, maxDist = 2.9): Enemy | null {
    let best: Enemy | null = null;
    let bestDist = maxDist;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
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
        const remaining = clamp(Math.round(Number(state.respawnAt) || RESOURCE_RESPAWN_MS), 250, RESOURCE_RESPAWN_MS);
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
    node.visual.visible = !depleted;
    node.depletedVisual.visible = depleted;
    if (depleted) node.shake = 0;
    const slot = this.resourceSlots.get(node);
    const meta = this.resourceMeta.get(node);
    if (!slot || !meta || !changed) return;
    // Event-driven only: collapse/restore this tree or rock's vertex range in
    // the chunk mesh, and swap in a small stump/rubble mesh while depleted.
    const pos = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    if (depleted) {
      arr.fill(0, slot.start * 3, (slot.start + slot.count) * 3);
      const proto = meta.kind === 'tree' ? this.stumpProto : this.rockRubbleProto;
      if (proto && !slot.depletedMesh) {
        const stump = new THREE.Mesh(proto, this.instancedPropMat);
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

  findInteraction(position: THREE.Vector3, skills: SkillsState, upgrades: Upgrades): InteractionTarget | null {
    let best: InteractionTarget | null = null;
    let bestGap = Infinity;
    const range = 3.0;

    for (const station of STATIONS) {
      const dist = Math.hypot(position.x - station.x, position.z - station.z);
      const gap = dist - station.radius;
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

    // Only nearby resource nodes are checked (spatial grid, 8-unit bucket scan).
    this.forEachNodeNear(position.x, position.z, 8, (node) => {
      if (node.depleted) return;
      const nodeRange = node.kind === 'fish' ? 4.2 : range;
      const dist = Math.hypot(position.x - node.x, position.z - node.z);
      const gap = dist - node.radius;
      if (gap > nodeRange || gap >= bestGap) return;
      let blocked: string | null = null;
      let kind: 'rock' | 'tree' | 'fish' = 'tree';
      let verb = 'Chop';
      if (node.kind === 'rock') {
        kind = 'rock';
        verb = 'Mine';
        if (node.oreTier !== 'none') blocked = harvestCheck('ore', node.oreTier, skills, upgrades).blocked;
      } else if (node.kind === 'fish') {
        kind = 'fish';
        verb = 'Fish';
        if (node.fishKind !== 'none') blocked = harvestCheck('fish', node.fishKind, skills, upgrades).blocked;
      } else if (node.treeKind !== 'none') {
        blocked = harvestCheck('tree', node.treeKind, skills, upgrades).blocked;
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
      if (!enemy.alive) continue;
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
      node.respawnAt = nowMs + RESOURCE_RESPAWN_MS;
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
      node.respawnAt = nowMs + RESOURCE_RESPAWN_MS;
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
    for (const enemy of this.enemies) enemy.reset();
    for (const boss of this.bosses) boss.reset();
    this.herd.reset();
  }

  // ---------------------------------------------------------------------------
  // Per-frame animation and world simulation
  // ---------------------------------------------------------------------------

  /** 150ms tick: resource respawn timers, enemy/boss AI, herd movement and 40-unit culling. */
  private runIntervalTick(): void {
    const options = this.lastOptions;
    if (!options) return;
    const px = options.playerPos.x;
    const pz = options.playerPos.z;
    this.simTickCount += 1;
    this.updateChunks(px, pz);
    this.updateNearbyNodes(px, pz);
    this.runSimulationTick(SIM_STEP, options);
    this.herd.update(SIM_STEP, this.lastTime, px, pz);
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
      const ex = enemy.root.position.x - options.playerPos.x;
      const ez = enemy.root.position.z - options.playerPos.z;
      if (ex * ex + ez * ez > ENTITY_SLEEP_SQ) {
        enemy.sleep();
        continue;
      }
      enemy.wake();
      enemy.simulationTick(step, options.playerPos, options.playerAlive, options.onEnemyStrike, this.resolveCircle);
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
        boss.simulationTick(
          step,
          options.bossTargets ?? [],
          this.resolveCircle,
          (event) => options.onBossImpact?.(boss.def.id, event),
        );
      }
    }
  }

  update(dt: number, time: number, options: WorldUpdateOptions): void {
    // Keep the latest frame state for the 150ms simulation interval.
    this.lastOptions = options;
    this.lastTime = time;
    // Simulation states are authoritative now; no interpolation offset.
    const alpha = 1;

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

    // Fishing spot visuals only draw near the player (far spots sleep).
    if (Number.isFinite(options.playerPos.x)) {
      for (const spot of this.fishingSpots) {
        const dx = spot.x - options.playerPos.x;
        const dz = spot.z - options.playerPos.z;
        spot.root.visible = dx * dx + dz * dz < 30 * 30;
      }
    }

    // Water: simple UV offset scrolling only. No vertex displacement, bump
    // map work or per-frame buffer uploads; foam stays a gentle alpha pulse.
    // Low mode freezes water and hides foam for a clean static look.
    if (this.graphicsQuality === 'high') {
      if (this.waterMap) {
        this.waterMap.offset.x = (time * 0.022) % 1;
        this.waterMap.offset.y = (time * 0.03) % 1;
      }
      if (this.waterFoamMap) {
        this.waterFoamMap.offset.x = (time * 0.085) % 1;
        this.waterFoamMap.offset.y = 0.02 * Math.sin(time * 1.1);
      }
      if (this.waterFoamMat) {
        (this.waterFoamMat as THREE.MeshBasicMaterial).opacity = 0.76 + 0.1 * Math.sin(time * 1.8);
      }
    }

    // Rising spark particles: all emitters share one global InstancedMesh.
    const sparkDummy = this.sparkDummy;
    const px = options.playerPos.x;
    const pz = options.playerPos.z;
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

    // Fireflies.
    if (this.fireflyPoints) {
      // Fireflies only belong to the damp green regions; dry regions skip the draw.
      let nearestZone = ZONES[0];
      let nearestSq = Infinity;
      for (const zone of ZONES) {
        const zdx = zone.x - options.playerPos.x;
        const zdz = zone.z - options.playerPos.z;
        const dsq = zdx * zdx + zdz * zdz;
        if (dsq < nearestSq) {
          nearestSq = dsq;
          nearestZone = zone;
        }
      }
      const showFireflies = nearestSq <= ENTITY_SLEEP_SQ
        && nearestZone.id !== 'quarry'
        && nearestZone.id !== 'summit'
        && nearestZone.id !== 'wilderness';
      if (this.fireflyPoints.visible !== showFireflies) this.fireflyPoints.visible = showFireflies;
      if (showFireflies) {
        const attr = this.fireflyPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        const array = attr.array as Float32Array;
        const count = array.length / 3;
        for (let i = 0; i < count; i++) {
          const bx = this.fireflyBase[i * 3];
          const by = this.fireflyBase[i * 3 + 1];
          const bz = this.fireflyBase[i * 3 + 2];
          array[i * 3] = bx + Math.sin(time * 0.55 + i * 1.7) * 0.9;
          array[i * 3 + 1] = by + Math.sin(time * 0.9 + i * 2.3) * 0.42;
          array[i * 3 + 2] = bz + Math.cos(time * 0.47 + i * 0.9) * 0.9;
        }
        attr.needsUpdate = true;
      }
    }

    // Pasture herd movement and respawns run on the 150ms interval tick.

    // Per-frame visuals for nearby entities.
    for (const enemy of this.enemies) {
      const ex = enemy.root.position.x - options.playerPos.x;
      const ez = enemy.root.position.z - options.playerPos.z;
      if (ex * ex + ez * ez > ENTITY_SLEEP_SQ) {
        enemy.sleep();
        continue;
      }
      enemy.wake();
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

  dispose(): void {
    if (this.simTimer !== 0) {
      window.clearInterval(this.simTimer);
      this.simTimer = 0;
    }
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
