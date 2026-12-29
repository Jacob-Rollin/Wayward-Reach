import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HeroTheme } from './config';
import {
  BOW_INFO,
  DEFAULT_APPEARANCE,
  GEAR_TIERS,
  HAIR_COLORS,
  PANTS_COLORS,
  SHIELD_INFO,
  SHIRT_COLORS,
  SKIN_TONES,
  sanitizeAppearance,
  type BowKind,
  type CharacterAppearance,
  type GearTier,
  type ShieldTier,
} from './progression';
import { SlashTrail } from './SlashTrail';
import { clamp, easeInOutCubic, easeOutCubic, lerp, TAU } from './math';
import { HUMANOID_SOURCE_HEIGHT, HUMANOID_WORLD_SCALE } from './humanoidScale';
import { lowPolyGeometry } from '../engine/lowPoly';
import {
  createGltfPalette,
  type GltfPalette,
  type GltfPaletteOverrides,
} from '../engine/GltfPalette';
import {
  GltfActor,
  cloneGltfModel,
  getGltf,
  hasGltf,
  tintGltfObject,
  type GltfClipState,
  type GltfKey,
} from '../engine/GltfLibrary';
import type { AnimState } from './types';

/** Lower-body movement states. Movement runs independently from actions. */
export const MOVE_STATE = {
  IDLE: 'idle',
  RUNNING: 'running',
} as const;
export type MoveState = (typeof MOVE_STATE)[keyof typeof MOVE_STATE];

/** Upper-body action states. Each runs its own timer without stopping movement. */
export const ACTION_STATE = {
  NONE: 'none',
  ATTACKING: 'attacking',
  BLOCKING: 'blocking',
  INTERACTING: 'interacting',
} as const;
export type ActionState = (typeof ACTION_STATE)[keyof typeof ACTION_STATE];

export type MaterialOptions = THREE.MeshLambertMaterialParameters & {
  roughness?: number;
  metalness?: number;
  bumpMap?: THREE.Texture;
  bumpScale?: number;
  envMapIntensity?: number;
};

export function gameMaterial(color: number, options: MaterialOptions = {}): THREE.MeshLambertMaterial {
  // Strip PBR-only options so the lightweight Lambert shader never emits
  // unsupported-property warnings or pays for per-pixel PBR lighting.
  const {
    roughness: _roughness,
    metalness: _metalness,
    bumpMap: _bumpMap,
    bumpScale: _bumpScale,
    envMapIntensity: _envMapIntensity,
    ...lambert
  } = options;
  void _roughness;
  void _metalness;
  void _bumpMap;
  void _bumpScale;
  void _envMapIntensity;
  return new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    ...lambert,
  });
}

export function shadowMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(lowPolyGeometry(geometry), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

/**
 * Adds a low-poly part without the generic prop geometry clamp, so the hero
 * keeps its own deliberate faceting (octagonal head, six-sided limbs).
 */
function partMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

/** Colour-code every cape type by item key; mastery capes get skill themes and gold trim. */
function capeStyle(key: string): { body: number; trim: number; metalness: number } {
  const lower = key.toLowerCase();
  if (lower === 'rangercloak' || lower === 'capeforest') return { body: 0x2f7a3e, trim: 0x4a2f1c, metalness: 0.02 };
  if (lower.includes('obsidian')) return { body: 0x1f1b2b, trim: 0x7b6a8f, metalness: 0.24 };
  if (lower.includes('aether')) return { body: 0xa855f7, trim: 0xe9d5ff, metalness: 0.46 };
  if (lower.includes('vanguard')) return { body: 0x8b2f2f, trim: 0xd9b25f, metalness: 0.24 };
  if (lower.includes('woodcutting')) return { body: 0x2f8a4f, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('mining')) return { body: 0x4f6f8f, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('fishing')) return { body: 0x2f8f9a, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('crafting')) return { body: 0x8a5a32, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('combat') || lower.includes('attack')) return { body: 0x9b2c2c, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('ranged')) return { body: 0x2f6a4a, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('prayer') || lower.includes('magic')) return { body: 0x3c8fb0, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('smithing')) return { body: 0x7a6238, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('cooking')) return { body: 0xb5652e, trim: 0xe8c15a, metalness: 0.28 };
  if (lower.includes('dragon') || lower.includes('slayer')) return { body: 0x2a1d18, trim: 0xf97316, metalness: 0.18 };
  if (lower === 'capered') return { body: 0xa52d2d, trim: 0xd9b25f, metalness: 0.18 };
  if (lower === 'capeblue') return { body: 0x2f4f8f, trim: 0xd9b25f, metalness: 0.18 };
  if (lower === 'capegold') return { body: 0xb98a3a, trim: 0xf3d98a, metalness: 0.38 };
  if (lower === 'caperenown') return { body: 0xa8324a, trim: 0xe6ecf5, metalness: 0.32 };
  if (lower === 'capeheroic') return { body: 0x1c2a44, trim: 0x7df3ff, metalness: 0.32 };
  if (lower.includes('drone')) return { body: 0x27404f, trim: 0x7df3ff, metalness: 0.34 };
  return { body: toneColor(gearColor(key), 0.82), trim: 0xc8b06a, metalness: 0.22 };
}

/** Tapered cape panel with a centre fold and slight backward curve, pivoted at the shoulder clasp line. */
function makeCapeGeometry(): THREE.BufferGeometry {
  // Wider shoulder drape and a subtle 12-degree backward flare toward the hem.
  const flare = Math.tan((12 * Math.PI) / 180);
  const rows: Array<[number, number, number]> = [
    [0.0, 0.28, 0.0],
    [-0.22, 0.315, -0.22 * flare],
    [-0.52, 0.355, -0.52 * flare],
    [-0.86, 0.4, -0.86 * flare],
  ];
  const columns = [-1, -0.36, 0.36, 1];
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [y, half, z] of rows) {
    for (const u of columns) {
      // Centre columns pull slightly toward the back for a soft cloth fold.
      const fold = (1 - Math.abs(u)) * 0.022;
      positions.push(u * half, y, z + fold);
    }
  }
  const cols = columns.length;
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      indices.push(a, d, b, b, d, e, b, d, a, e, d, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Kite (heater) shield outline used for the face, rim and back panels. */
const KITE_OUTLINE: Array<[number, number]> = [
  [0, 0.31],
  [0.23, 0.275],
  [0.29, 0.11],
  [0.225, -0.11],
  [0, -0.39],
  [-0.225, -0.11],
  [-0.29, 0.11],
  [-0.23, 0.275],
];

function kitePath(points: Array<[number, number]>, scale: number, path: THREE.Path | THREE.Shape, move: boolean): void {
  points.forEach(([px, py], index) => {
    if (index === 0 && move) path.moveTo(px * scale, py * scale);
    else path.lineTo(px * scale, py * scale);
  });
  path.closePath();
}

/** Extruded kite panel; when `inset` is set the panel is a raised border ring. */
function makeKitePanel(scale: number, inset: number | null, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  kitePath(KITE_OUTLINE, scale, shape, true);
  if (inset !== null) {
    const hole = new THREE.Path();
    kitePath(KITE_OUTLINE, scale * inset, hole, true);
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

/** Scales a colour in linear space so bright gear keeps its hue in full sunlight. */
function toneColor(color: number, factor: number): number {
  return new THREE.Color(color).multiplyScalar(factor).getHex();
}

/** Darkens bright metal gear colours so armor stays readable in full sunlight. */
function gearTint(key: string): number {
  const metal = metalPbrFor(key);
  if (metal) return metal.color;
  return toneColor(gearColor(key), 0.82);
}

const GEAR_COLOR_BY_PREFIX: Array<[string, number]> = [
  ['hardLeather', 0x7a5234],
  ['dragonhide', 0x3f7a52],
  ['leather', 0xa9744a],
  ['wooden', 0xb98a52],
  ['bronze', 0xd97706],
  ['iron', 0x94a3b8],
  ['steel', 0xcbd5e1],
  ['mithril', 0x68b5f8],
  ['runite', 0x14b8a6],
  ['dragon', 0xdc2626],
  ['titanium', 0xf8fafc],
  ['aether', 0xa855f7],
  ['capeRed', 0xb63a32],
  ['capeBlue', 0x3b5fa8],
  ['capeForest', 0x2f7a4d],
  ['capeGold', 0xc79a3a],
  ['capeMasteryWoodcutting', 0x3f8a4a],
  ['capeMasteryMining', 0x5d7d99],
  ['capeMasteryFishing', 0x2f8f9a],
  ['capeMasteryCrafting', 0x8a5a32],
  ['capeMasteryCombat', 0x8f2f2f],
  ['capeMasteryRanged', 0x2f6a4a],
  ['capeMasteryPrayer', 0x5b3fa0],
  ['capeMasterySmithing', 0x8c6a3a],
  ['capeMasteryCooking', 0xb5652e],
  ['capeRenown', 0xa8324a],
  ['capeHeroic', 0x1c2a44],
];

function gearColor(key: string): number {
  for (const [prefix, color] of GEAR_COLOR_BY_PREFIX) {
    if (key.startsWith(prefix)) return color;
  }
  return 0x9a8b76;
}

function gearTierOf(key: string): 'bronze' | 'iron' | 'steel' | 'mithril' | 'titanium' | null {
  for (const tier of ['bronze', 'iron', 'steel', 'mithril', 'titanium'] as const) {
    if (key.startsWith(tier)) return tier;
  }
  return null;
}

function isHideGear(key: string): boolean {
  return key.includes('Leather') || key.includes('Dragonhide');
}

/** Plate / metal body & leg pieces use the KayKit Knight armor rig. */
function isPlateGear(key: string): boolean {
  const lower = key.toLowerCase();
  if (!lower) return false;
  if (/leather|dragonhide|hide|robe|cloth/.test(lower)) return false;
  return /plate|cuirass|greave|chain|mail/.test(lower);
}

function isMageGearKey(key: string): boolean {
  return /robe|wizard|mage|witch|arcane/i.test(key);
}

function isLeatherGearKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (!lower || isMageGearKey(lower)) return false;
  return /leather|dragonhide|hide|ranger|tunic|chaps/.test(lower);
}

/** Default colours for every tint skin role (armor, helmet, cape). */
const ROLE_DEFAULTS: Record<string, number> = {
  armorMain: 0xb0703f,
  armorTrim: 0xe9c66a,
  armorBelt: 0x3c2c22,
  helmMain: 0xb0703f,
  helmTrim: 0xd9b25f,
  helmVisor: 0x18202a,
  helmCrest: 0xa4432f,
  capeMain: 0x1d4b43,
  capeTrim: 0xd9b25f,
  shirtMain: 0x2f7f6b,
  shirtDark: 0x225b4d,
  cowl: 0x1d4b43,
  pants: 0x3b4058,
  swordBlade: 0xc9854f,
  swordEdge: 0xe9c66a,
  swordGuard: 0x8a6a3a,
  swordGrip: 0x5a3d28,
  bowWood: 0xb98a52,
  bowString: 0xe6dcc0,
  shieldFace: 0xb9c4ce,
  shieldRim: 0xe8f1f8,
  shieldBack: 0x221b19,
  // Base clothing accessories (part of the tunic skin, hidden under body armor).
  baseBelt: 0x5a3f2c,
  baseStrap: 0x6b4a33,
  baseTrim: 0xc9a04e,
};

export interface WornVisuals {
  head?: string | null;
  body?: string | null;
  legs?: string | null;
  cape?: string | null;
  mainhand?: string | null;
  offhand?: string | null;
}

type HelmetTierKey = 'bronze' | 'iron' | 'steel' | 'mithril' | 'titanium';
type BeardKey = '' | 'short' | 'long' | 'goatee';

interface RoleRange {
  role: string;
  start: number;
  count: number;
}

interface RoleSkin {
  attr: THREE.BufferAttribute;
  ranges: RoleRange[];
}

/** Hip height of the rig (model units, before the 0.94 world scale). */
const HIP_Y = 1.0;
/** Shoulder / upper-arm pivot distance from the body centre line. */
const SHOULDER_X = 0.335;
/** Upper-arm length and elbow pivot height below the shoulder. */
const ARM_PIVOT_Y = 0.5;
const ELBOW_Y = -0.32;
/** Head group height on the torso (torso origin sits at HIP_Y). */
const NECK_Y = 0.68;
/** Helmet tiers are modelled on a larger head and scaled onto the slender skull. */
const HELM_SCALE = 0.66;
const HELM_Y = 0.185;
/** Tiered PBR metal palette (metalness 0.72 / roughness 0.32; Mithril 0.80 / 0.22). */
const METAL_PBR: Record<string, number> = {
  bronze: 0xd97706,
  iron: 0x94a3b8,
  steel: 0xcbd5e1,
  mithril: 0x68b5f8,
  runite: 0x14b8a6,
  titanium: 0xf8fafc,
  dragonscale: 0xdc2626,
  aether: 0xa855f7,
};

function metalPbrFor(key: string): { tier: string; color: number } | null {
  const lower = key.toLowerCase();
  if (lower.includes('aether')) return { tier: 'aether', color: METAL_PBR.aether };
  if (lower.includes('dragon')) return { tier: 'dragonscale', color: METAL_PBR.dragonscale };
  if (lower.includes('runite')) return { tier: 'runite', color: METAL_PBR.runite };
  for (const tier of ['bronze', 'iron', 'steel', 'mithril', 'titanium'] as const) {
    if (gearTierOf(key) === tier) return { tier, color: METAL_PBR[tier] };
  }
  return null;
}

/** Classifies head gear into the sculpted KayKit mesh that should represent it. */
function headgearKind(key: string): 'helm' | 'cowl' | 'mage' {
  const lower = key.toLowerCase();
  if (lower.includes('mage') || lower.includes('wizard') || lower.includes('witch')) return 'mage';
  if (lower.includes('cowl') || lower.includes('hood') || lower.includes('ranger')) return 'cowl';
  return 'helm';
}

/** Clones a real sculpted rigid submesh from a loaded KayKit GLB. */
function cloneSculptedPart(gltfKey: GltfKey, nodeName: string): THREE.Object3D | null {
  const source = getGltf(gltfKey)?.scene.getObjectByName(nodeName);
  if (!source) return null;
  const part = source.clone(true);
  part.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = false;
    child.receiveShadow = false;
    child.material = Array.isArray(child.material)
      ? child.material.map((material) => material.clone())
      : child.material.clone();
  });
  return part;
}

/** Applies a tiered metallic PBR tint to every cloned gear material. */
function applyMetalPbr(object: THREE.Object3D, tier: string): void {
  const hex = METAL_PBR[tier] ?? METAL_PBR.bronze;
  tintGltfObject(object, hex, 1);
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of mats) {
      const standard = material as THREE.MeshStandardMaterial;
      if (!standard || !('metalness' in standard)) continue;
      // Mithril is polished silver-sky steel; other tiers share a satin metal finish.
      standard.metalness = tier === 'mithril' ? 0.8 : 0.72;
      standard.roughness = tier === 'mithril' ? 0.22 : 0.32;
      if ((tier === 'aether' || tier === 'dragonscale') && standard.emissive) {
        standard.emissive.setHex(tier === 'aether' ? 0xa855f7 : 0xdc2626);
        standard.emissiveIntensity = tier === 'aether' ? 0.72 : 0.32;
      }
      standard.needsUpdate = true;
    }
  });
}

/**
 * Low-poly OSRS-style adventurer assembled from Three.js primitives. Every
 * animated part is its own pivot group, so the rig can be posed procedurally.
 * Armor, helmet and cape colors live on vertex-colour "role" ranges so each
 * gear piece stays ONE draw call while still tinting dynamically.
 */
/** Unit +Y axis reused when aiming the held fishing rod toward the water. */
const ROD_UP = new THREE.Vector3(0, 1, 0);

/** Tapered oak fishing rod with cork grip and brass line rings, built along +Y. */
function buildFishingRodModel(rod: THREE.Group, tip: THREE.Object3D): void {
  const oak = new THREE.MeshLambertMaterial({ color: 0x9a6a3c, flatShading: true });
  const oakDark = new THREE.MeshLambertMaterial({ color: 0x6f4826, flatShading: true });
  const cork = new THREE.MeshLambertMaterial({ color: 0xc99b63, flatShading: true });
  const brass = new THREE.MeshLambertMaterial({ color: 0xd9a441, emissive: 0x3a2604, emissiveIntensity: 0.35, flatShading: true });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    rod.add(mesh);
    return mesh;
  };

  // Cork grip with a brass butt cap and winding check.
  add(new THREE.CylinderGeometry(0.052, 0.06, 0.34, 8), cork, 0.17);
  add(new THREE.CylinderGeometry(0.064, 0.058, 0.045, 8), brass, -0.01);
  add(new THREE.CylinderGeometry(0.045, 0.052, 0.045, 8), brass, 0.36);
  // Tapered oak pole from the grip to the tip.
  add(new THREE.CylinderGeometry(0.018, 0.048, 1.4, 8), oak, 1.04);
  add(new THREE.CylinderGeometry(0.012, 0.018, 0.16, 8), oakDark, 1.8);
  // Brass line rings spaced up the pole.
  const ringYs = [0.62, 0.98, 1.32, 1.62];
  const ringRadii = [0.047, 0.039, 0.031, 0.024];
  for (let i = 0; i < ringYs.length; i++) {
    const ring = add(new THREE.TorusGeometry(ringRadii[i], 0.011, 5, 8), brass, ringYs[i]);
    ring.rotation.x = Math.PI / 2;
  }
  add(new THREE.TorusGeometry(0.022, 0.01, 5, 8), brass, 1.87).rotation.x = Math.PI / 2;
  // Anchor at the rod tip where the white fishing line starts.
  tip.position.set(0, 1.88, 0);
  tip.name = 'FishingRodTip';
  rod.add(tip);
  rod.name = 'FishingRod';
}

export class PlayerCharacter {
  readonly root = new THREE.Group();
  readonly rig = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  readonly sword = new THREE.Group();
  readonly bow = new THREE.Group();
  readonly shield = new THREE.Group();
  readonly cloak = new THREE.Group();

  weaponTier: GearTier = 'none';
  bowKind: BowKind = 'none';
  shieldTier: ShieldTier = 'none';
  guarding = false;
  private swordTintMaterial!: THREE.MeshLambertMaterial;
  private skinMat!: THREE.MeshLambertMaterial;
  private hairMat!: THREE.MeshLambertMaterial;
  private tunicDarkMat!: THREE.MeshLambertMaterial;
  private accentMat!: THREE.MeshLambertMaterial;
  private darkMat!: THREE.MeshLambertMaterial;
  private baseCloakColor = 0x1d4b43;
  private hairStyles: THREE.Group[] = [];
  private bodyDetails: THREE.Group | null = null;
  private beardGroups: Record<string, THREE.Group> = {};
  private beardOverride: boolean | null = null;
  private readonly skinRanges: Array<{ mesh: THREE.Mesh; color: THREE.Color; start: number; count: number }> = [];
  private appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };
  private appearanceKey = '';
  private helmetGroup = new THREE.Group();
  private helmetTiers: Record<HelmetTierKey, THREE.Group> = {
    bronze: new THREE.Group(),
    iron: new THREE.Group(),
    steel: new THREE.Group(),
    mithril: new THREE.Group(),
    titanium: new THREE.Group(),
  };
  private bodyArmor = new THREE.Group();
  private armArmorL = new THREE.Group();
  private armArmorR = new THREE.Group();
  private vambraceL = new THREE.Group();
  private vambraceR = new THREE.Group();
  private forearmL = new THREE.Group();
  private forearmR = new THREE.Group();
  private legArmorL = new THREE.Group();
  private legArmorR = new THREE.Group();
  private shieldStyleTier: ShieldTier = 'none';
  private hasHelmet = false;
  private torsoClothMesh: THREE.Mesh | null = null;
  private legClothL: THREE.Mesh | null = null;
  private legClothR: THREE.Mesh | null = null;
  private readonly roleMarker: THREE.MeshLambertMaterial;
  private readonly tintMaterial: THREE.MeshLambertMaterial;
  private readonly roleColors: Record<string, number> = { ...ROLE_DEFAULTS };
  private readonly roleSkins: RoleSkin[] = [];
  private readonly tintSkinByGroup = new Map<THREE.Object3D, THREE.Mesh>();
  private capeRest = 0.14;

  /** Lower-body locomotion state, driven by movement input every frame. */
  moveState: MoveState = MOVE_STATE.IDLE;
  /** Upper-body action state, driven by independent action timers. */
  actionState: ActionState = ACTION_STATE.NONE;
  locomotion: 'idle' | 'run' = 'idle';
  attackClock = 0;
  attackDuration = 0.52;
  hitTime = 0.25;
  downed = false;
  /** Remaining dodge-roll animation time and relative roll direction. */
  private dodgeClock = 0;
  private dodgeDuration = 0.32;
  private dodgeDirection: 'forward' | 'left' | 'right' | 'backward' = 'forward';
  private dodgePitchFallback = false;

  get rolling(): boolean {
    return this.dodgeClock > 0;
  }

  /** Starts the KayKit Dodge_* clip at 1.4×; falls back to Jump or a procedural roll pitch. */
  playDodge(direction: 'forward' | 'left' | 'right' | 'backward', duration = 0.32): void {
    this.dodgeDirection = direction;
    this.dodgeClock = duration;
    this.dodgeDuration = Math.max(0.05, duration);
    this.dodgePitchFallback = false;
    this.gltfAttackPending = false;
  }
  private swing: 'attacking' | 'interacting' | null = null;
  /** Loaded GLB Axe/Pickaxe attached to handslot.r during Woodcutting/Mining. */
  private gltfGatherTool: THREE.Object3D | null = null;
  private gatherToolKind: 'axe' | 'pickaxe' | null = null;
  private gatherToolTier: GearTier = 'bronze';

  get isAttacking(): boolean {
    return this.swing !== null;
  }

  readonly trail: SlashTrail;

  /** Tier-tinted translucent crescent: pass null to restore the hero theme colours. */
  setTrailColors(colorA: number | null, colorB = colorA ?? 0xffffff): void {
    if (colorA === null) this.trail.resetColors();
    else this.trail.setColors(colorA, colorB);
  }

  private time = 0;
  private runPhase = 0;
  private downedBlend = 0;
  private trailEnabled = true;

  // Real rigged GLB hero (KayKit) layered over the procedural fallback rig.
  private readonly gltfRoot = new THREE.Group();
  private gltf?: GltfActor;
  private gltfModelKey: GltfKey | '' = '';
  private gltfGearKey = '';
  private gltfWorn: WornVisuals = {};
  private gltfAttackPending = false;
  /** Equipped weapon family drives the KayKit attack combo clips. */
  private gltfAttackStyle: '1h' | '2h' | 'bow' | 'staff' = '1h';
  private gltfComboIndex = 0;
  private gltfPendingHeavy = false;
  private gltfPendingCrit = false;
  private gltfFlinchClock = 0;
  private gltfCheerClock = 0;
  private gltfBlockHitClock = 0;
  /** Per-actor palette recolourer for skin, hair, tunic and pants swatches. */
  private gltfPalette: GltfPalette | null = null;
  /** Modular GLB-bone meshes: 6 hair styles and 4 torso-only shirt styles. */
  private gltfHairGroups: THREE.Group[] = [];
  private gltfHairMat: THREE.MeshLambertMaterial | null = null;
  private gltfOutfitGroups: THREE.Group[] = [];
  private gltfOutfitMats: THREE.MeshLambertMaterial[] = [];
  private gltfGear: {
    sword?: THREE.Object3D;
    bow?: THREE.Object3D;
    shield?: THREE.Object3D;
    helmet?: THREE.Object3D;
  } = {};
  private gltfCape: THREE.Group | null = null;
  /** Temporary 3D fishing rod held in handslot.r while fishing is active. */
  private readonly fishingRod = new THREE.Group();
  private readonly fishingRodTip = new THREE.Object3D();
  private fishingRodActive = false;
  private readonly rodDir = new THREE.Vector3();
  private readonly rodWorldQuat = new THREE.Quaternion();
  private readonly rodParentQuat = new THREE.Quaternion();
  private gltfCapeBaseTilt = 0.02;
  private gltfBaseMaps: Array<{ material: THREE.MeshStandardMaterial; map: THREE.Texture | null }> = [];

  private readonly vGuard = new THREE.Vector3();
  private readonly vTip = new THREE.Vector3();

  constructor(scene: THREE.Scene, theme: HeroTheme, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
    this.root.name = 'HeroRig';
    this.root.scale.setScalar(HUMANOID_WORLD_SCALE);
    this.root.add(this.rig);
    buildFishingRodModel(this.fishingRod, this.fishingRodTip);
    this.fishingRod.visible = false;

    this.trail = new SlashTrail(scene, theme.trailA, theme.trailB);

    this.roleMarker = gameMaterial(0xffffff);
    this.tintMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const noneInfo = GEAR_TIERS.none;
    this.swordTintMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      emissive: noneInfo.bladeEmissive,
      emissiveIntensity: 0.4,
    });
    this.tunicDarkMat = gameMaterial(theme.tunicDark);
    this.accentMat = gameMaterial(theme.accent, { roughness: 0.55, metalness: 0.25 });
    const tunicDarkMat = this.tunicDarkMat;
    const accentMat = this.accentMat;
    const leatherMat = gameMaterial(theme.leather, { roughness: 0.9 });
    this.baseCloakColor = theme.cloak;
    this.skinMat = gameMaterial(theme.skin, { roughness: 0.88 });
    const skinMat = this.skinMat;
    this.hairMat = gameMaterial(theme.hair, { roughness: 0.95 });
    const hairMat = this.hairMat;
    const bootsMat = gameMaterial(theme.boots, { roughness: 0.9 });
    this.darkMat = gameMaterial(0x221b19, { roughness: 1 });
    const darkMat = this.darkMat;
    const eyeWhiteMat = gameMaterial(0xf4efe4, { roughness: 0.65 });
    void this.baseCloakColor;

    // ---- Legs: slender tapered thigh/shin with knee joint and cuffed boot ----
    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.115, HIP_Y, 0);
      // Trousers (tint skin, hidden when plate leg armor is equipped).
      this.rolePart(leg, new THREE.CylinderGeometry(0.105, 0.082, 0.44, 6), 'pants', 0, -0.22, 0);
      this.rolePart(leg, new THREE.IcosahedronGeometry(0.085, 0), 'pants', 0, -0.45, 0.008);
      this.rolePart(leg, new THREE.CylinderGeometry(0.082, 0.064, 0.34, 6), 'pants', 0, -0.605, 0.008);
      // Knee strap and booted lower leg.
      partMesh(leg, new THREE.CylinderGeometry(0.091, 0.088, 0.045, 6), leatherMat, 0, -0.4, 0.006);
      partMesh(leg, new THREE.CylinderGeometry(0.09, 0.08, 0.21, 6), bootsMat, 0, -0.855, 0.012);
      // Folded boot cuff with a small brass stud.
      partMesh(leg, new THREE.CylinderGeometry(0.108, 0.098, 0.085, 6), bootsMat, 0, -0.75, 0.012);
      partMesh(leg, new THREE.BoxGeometry(0.05, 0.04, 0.025), accentMat, 0, -0.75, 0.108);
      // Foot, rounded toe cap and sole.
      partMesh(leg, new THREE.BoxGeometry(0.155, 0.075, 0.25), bootsMat, 0, -0.9625, 0.05);
      partMesh(leg, new THREE.BoxGeometry(0.15, 0.062, 0.085), bootsMat, 0, -0.945, 0.158);
      partMesh(leg, new THREE.BoxGeometry(0.168, 0.045, 0.3), leatherMat, 0, -0.9775, 0.05);
      return leg;
    };
    this.legL = buildLeg(-1);
    this.legR = buildLeg(1);
    this.legL.name = 'LegLeft';
    this.legR.name = 'LegRight';
    this.rig.add(this.legL, this.legR);

    // ---- Torso: V-tapered chest, trim waist, belt and tunic skirt ----------
    this.torso.name = 'Torso';
    this.torso.position.set(0, HIP_Y, 0);
    this.rig.add(this.torso);

    const skirt = this.rolePart(this.torso, new THREE.CylinderGeometry(0.235, 0.3, 0.36, 6), 'shirtDark', 0, -0.1, 0);
    skirt.scale.z = 0.74;
    const chest = this.rolePart(this.torso, new THREE.CylinderGeometry(0.3, 0.215, 0.46, 6), 'shirtMain', 0, 0.31, 0);
    chest.scale.z = 0.76;
    const yoke = this.rolePart(this.torso, new THREE.CylinderGeometry(0.305, 0.285, 0.12, 6), 'shirtMain', 0, 0.52, 0);
    yoke.scale.z = 0.76;
    const midriff = this.rolePart(this.torso, new THREE.CylinderGeometry(0.235, 0.225, 0.15, 6), 'shirtDark', 0, 0.135, 0);
    midriff.scale.z = 0.76;
    const cowl = this.rolePart(this.torso, new THREE.TorusGeometry(0.165, 0.052, 4, 8), 'cowl', 0, 0.585, 0);
    cowl.rotation.x = Math.PI / 2;
    cowl.scale.z = 0.86;

    // Neck stays visible; collar trim, tunic hem, belt and baldric join the tunic skin
    // so equipping body armor hides every cloth accessory cleanly.
    partMesh(this.torso, new THREE.CylinderGeometry(0.066, 0.086, 0.19, 6), skinMat, 0, 0.62, 0.005);
    const collarTrim = this.rolePart(this.torso, new THREE.TorusGeometry(0.17, 0.018, 4, 8), 'baseTrim', 0, 0.618, 0.005);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.scale.z = 0.86;
    this.rolePart(this.torso, new THREE.CylinderGeometry(0.296, 0.306, 0.035, 6), 'baseTrim', 0, -0.272, 0).scale.z = 0.74;
    this.rolePart(this.torso, new THREE.CylinderGeometry(0.238, 0.246, 0.085, 6), 'baseBelt', 0, 0.055, 0).scale.z = 0.77;
    this.rolePart(this.torso, new THREE.BoxGeometry(0.09, 0.078, 0.03), 'baseTrim', 0, 0.055, 0.186);
    this.rolePart(this.torso, new THREE.BoxGeometry(0.046, 0.042, 0.022), 'baseBelt', 0, 0.055, 0.202);
    for (const side of [-1, 1] as const) {
      const pouch = this.rolePart(this.torso, new THREE.BoxGeometry(0.095, 0.105, 0.06), 'baseBelt', side * 0.18, 0.02, 0.13);
      pouch.rotation.y = side * 0.55;
      this.rolePart(this.torso, new THREE.OctahedronGeometry(0.02, 0), 'baseTrim', side * 0.196, 0.035, 0.16).scale.z = 0.6;
    }
    // V-neck trim and lacing, plus the leather baldric across the chest.
    for (const side of [-1, 1] as const) {
      const lapel = this.rolePart(this.torso, new THREE.BoxGeometry(0.026, 0.2, 0.018), 'baseTrim', side * 0.05, 0.455, 0.2);
      lapel.rotation.z = side * 0.4;
      lapel.rotation.x = -0.2;
    }
    const lace = this.rolePart(this.torso, new THREE.BoxGeometry(0.075, 0.016, 0.016), 'baseTrim', 0, 0.385, 0.212);
    lace.rotation.x = -0.16;
    const baldric = this.rolePart(this.torso, new THREE.BoxGeometry(0.055, 0.6, 0.028), 'baseStrap', -0.03, 0.33, 0.193);
    baldric.rotation.z = -0.72;
    baldric.rotation.x = -0.16;
    this.rolePart(this.torso, new THREE.BoxGeometry(0.055, 0.05, 0.03), 'baseTrim', 0.055, 0.305, 0.212).rotation.z = -0.72;
    const baldricBack = this.rolePart(this.torso, new THREE.BoxGeometry(0.055, 0.6, 0.028), 'baseStrap', -0.03, 0.33, -0.178);
    baldricBack.rotation.z = -0.72;
    baldricBack.rotation.x = 0.16;

    // ---- Cloak (dedicated shoulder-clasp pivot behind the upper back) -----
    this.cloak.name = 'CapeMount';
    this.cloak.position.set(0, 0.55, -0.24);
    this.cloak.rotation.x = this.capeRest;
    const capePanel = this.rolePart(this.cloak, makeCapeGeometry(), 'capeMain', 0, 0, 0);
    capePanel.receiveShadow = false;
    for (const side of [-1, 1] as const) {
      const edge = this.rolePart(this.cloak, new THREE.BoxGeometry(0.045, 0.8, 0.03), 'capeTrim', side * 0.312, -0.435, -0.04);
      edge.rotation.z = side * 0.15;
      edge.rotation.x = 0.05;
      // Shoulder clasp discs anchoring the cape at both shoulders.
      const clasp = this.rolePart(this.cloak, new THREE.OctahedronGeometry(0.062, 0), 'capeTrim', side * 0.215, 0.015, 0.03);
      clasp.scale.set(1, 1, 0.55);
    }
    this.torso.add(this.cloak);
    this.cloak.visible = false;

    // ---- Head: faceted octagonal skull on a defined neck -------------------
    this.head.name = 'Head';
    this.head.position.set(0, NECK_Y, 0.015);
    this.torso.add(this.head);

    const skull = partMesh(this.head, new THREE.SphereGeometry(0.175, 8, 6), skinMat, 0, 0.17, 0.01);
    skull.scale.set(0.97, 1.12, 0.96);
    // Narrow tapered jaw and a faceted chin: slim jawline below the cheekbones.
    const jaw = partMesh(this.head, new THREE.CylinderGeometry(0.132, 0.062, 0.18, 6), skinMat, 0, 0.035, 0.032);
    jaw.scale.z = 0.86;
    const chin = partMesh(this.head, new THREE.OctahedronGeometry(0.05, 0), skinMat, 0, -0.052, 0.092);
    chin.scale.set(0.82, 0.62, 0.8);

    // Five selectable hair styles, toggled by setAppearance().
    const buildHairStyle = (index: number): THREE.Group => {
      const g = new THREE.Group();
      g.name = `HairStyle${index}`;
      const coneGeo = new THREE.ConeGeometry(0.05, 0.13, 4);
      const addCap = () => {
        // Hair shell sits 0.03 units outside the scaled scalp ellipsoid
        // (0.175 * 0.97 / 1.12 / 0.96): 0.2 * 1.0 / 1.13 / 0.99 radii.
        const cap = partMesh(g, new THREE.SphereGeometry(0.2, 8, 4, 0, TAU, 0, 1.42), hairMat, 0, 0.17, 0.01);
        cap.scale.set(1.0, 1.13, 0.99);
      };
      if (index === 0) {
        // Short crop
        addCap();
        partMesh(g, new THREE.BoxGeometry(0.3, 0.23, 0.1), hairMat, 0, 0.105, -0.125);
        partMesh(g, new THREE.BoxGeometry(0.03, 0.12, 0.05), hairMat, -0.174, 0.1, 0.035);
        partMesh(g, new THREE.BoxGeometry(0.03, 0.12, 0.05), hairMat, 0.174, 0.1, 0.035);
        for (const [bx, by, bz, rz, sc] of [
          [-0.085, 0.295, 0.13, 0.26, 0.92],
          [0.0, 0.318, 0.142, 0.02, 1.02],
          [0.085, 0.295, 0.13, -0.26, 0.92],
        ] as const) {
          const bang = partMesh(g, coneGeo, hairMat, bx, by, bz);
          bang.rotation.x = Math.PI;
          bang.rotation.z = rz;
          bang.scale.setScalar(sc);
        }
      } else if (index === 1) {
        // Side sweep
        addCap();
        partMesh(g, new THREE.BoxGeometry(0.29, 0.23, 0.1), hairMat, 0, 0.105, -0.125);
        const sweep = partMesh(g, new THREE.BoxGeometry(0.3, 0.095, 0.1), hairMat, 0.025, 0.325, 0.1);
        sweep.rotation.z = -0.2;
        const lock = partMesh(g, new THREE.BoxGeometry(0.07, 0.19, 0.075), hairMat, 0.155, 0.12, 0.065);
        lock.rotation.z = 0.08;
        partMesh(g, new THREE.BoxGeometry(0.03, 0.12, 0.05), hairMat, -0.174, 0.1, 0.035);
      } else if (index === 2) {
        // Long locks
        addCap();
        partMesh(g, new THREE.BoxGeometry(0.31, 0.5, 0.11), hairMat, 0, -0.03, -0.13);
        const sideL = partMesh(g, new THREE.BoxGeometry(0.065, 0.38, 0.09), hairMat, -0.168, -0.05, 0.015);
        sideL.rotation.z = 0.05;
        const sideR = partMesh(g, new THREE.BoxGeometry(0.065, 0.38, 0.09), hairMat, 0.168, -0.05, 0.015);
        sideR.rotation.z = -0.05;
        const fringe = partMesh(g, coneGeo, hairMat, 0, 0.31, 0.14);
        fringe.rotation.x = Math.PI;
        fringe.scale.setScalar(1.02);
      } else if (index === 3) {
        // Top knot
        addCap();
        const bun = partMesh(g, new THREE.IcosahedronGeometry(0.1, 1), hairMat, 0, 0.4, -0.035);
        bun.scale.set(1.05, 0.82, 1.05);
        partMesh(g, new THREE.BoxGeometry(0.14, 0.03, 0.14), accentMat, 0, 0.35, -0.035);
        partMesh(g, new THREE.BoxGeometry(0.27, 0.24, 0.1), hairMat, 0, 0.105, -0.125);
        partMesh(g, new THREE.BoxGeometry(0.03, 0.12, 0.05), hairMat, -0.174, 0.1, 0.035);
        partMesh(g, new THREE.BoxGeometry(0.03, 0.12, 0.05), hairMat, 0.174, 0.1, 0.035);
        const bang = partMesh(g, coneGeo, hairMat, 0.025, 0.3, 0.138);
        bang.rotation.x = Math.PI;
        bang.scale.setScalar(0.9);
      }
      // index 4: bald (no hair meshes)
      g.visible = false;
      this.head.add(g);
      return g;
    };
    for (let i = 0; i < 5; i++) this.hairStyles.push(buildHairStyle(i));

    // Optional beards matched to selected hair styles (hidden under helmets).
    const buildBeard = (key: Exclude<BeardKey, ''>): THREE.Group => {
      const g = new THREE.Group();
      g.name = `Beard-${key}`;
      if (key === 'short') {
        partMesh(g, new THREE.BoxGeometry(0.21, 0.1, 0.075), hairMat, 0, 0.028, 0.125);
        partMesh(g, new THREE.BoxGeometry(0.14, 0.12, 0.06), hairMat, 0, -0.045, 0.15);
        partMesh(g, new THREE.BoxGeometry(0.05, 0.13, 0.06), hairMat, -0.115, 0.075, 0.09);
        partMesh(g, new THREE.BoxGeometry(0.05, 0.13, 0.06), hairMat, 0.115, 0.075, 0.09);
        partMesh(g, new THREE.BoxGeometry(0.075, 0.024, 0.03), hairMat, -0.037, 0.076, 0.163).rotation.z = 0.16;
        partMesh(g, new THREE.BoxGeometry(0.075, 0.024, 0.03), hairMat, 0.037, 0.076, 0.163).rotation.z = -0.16;
      } else if (key === 'long') {
        partMesh(g, new THREE.BoxGeometry(0.22, 0.11, 0.08), hairMat, 0, 0.025, 0.125);
        const braid = partMesh(g, new THREE.ConeGeometry(0.075, 0.3, 5), hairMat, 0, -0.13, 0.155);
        braid.rotation.x = Math.PI;
        partMesh(g, new THREE.BoxGeometry(0.085, 0.035, 0.085), accentMat, 0, -0.13, 0.158);
        partMesh(g, new THREE.BoxGeometry(0.085, 0.035, 0.085), accentMat, 0, -0.225, 0.148);
        for (const side of [-1, 1] as const) {
          partMesh(g, new THREE.BoxGeometry(0.075, 0.024, 0.03), hairMat, side * 0.037, 0.076, 0.163).rotation.z = -side * 0.16;
          partMesh(g, new THREE.BoxGeometry(0.05, 0.15, 0.06), hairMat, side * 0.12, 0.055, 0.09);
        }
      } else {
        // Goatee
        partMesh(g, new THREE.BoxGeometry(0.09, 0.15, 0.055), hairMat, 0, -0.05, 0.15);
        const tip = partMesh(g, new THREE.ConeGeometry(0.045, 0.09, 4), hairMat, 0, -0.165, 0.15);
        tip.rotation.x = Math.PI;
        for (const side of [-1, 1] as const) {
          partMesh(g, new THREE.BoxGeometry(0.075, 0.024, 0.03), hairMat, side * 0.037, 0.076, 0.163).rotation.z = -side * 0.2;
        }
      }
      g.visible = false;
      this.head.add(g);
      return g;
    };
    this.beardGroups = {
      short: buildBeard('short'),
      long: buildBeard('long'),
      goatee: buildBeard('goatee'),
    };

    // Crisp geometric face: faceted almond eyes, dark diamond irises and brow shards.
    // No painted textures and no blocky mouth: the sculpted jaw carries the face.
    for (const side of [-1, 1] as const) {
      const ear = partMesh(this.head, new THREE.IcosahedronGeometry(0.042, 0), skinMat, side * 0.166, 0.16, 0.0);
      ear.scale.set(0.42, 1.1, 0.65);
      const eyeWhite = partMesh(this.head, new THREE.OctahedronGeometry(0.036, 0), eyeWhiteMat, side * 0.064, 0.174, 0.171);
      eyeWhite.scale.set(1.12, 0.62, 0.36);
      const iris = partMesh(this.head, new THREE.OctahedronGeometry(0.02, 0), darkMat, side * 0.06, 0.174, 0.18);
      iris.scale.set(1.0, 0.95, 0.45);
      const brow = partMesh(this.head, new THREE.OctahedronGeometry(0.05, 0), hairMat, side * 0.066, 0.2, 0.177);
      brow.scale.set(1.5, 0.34, 0.4);
      brow.rotation.z = -side * 0.14;
    }
    const noseBridge = partMesh(this.head, new THREE.OctahedronGeometry(0.045, 0), skinMat, 0, 0.152, 0.172);
    noseBridge.scale.set(0.42, 2.1, 0.6);
    noseBridge.rotation.x = -0.18;
    const nose = partMesh(this.head, new THREE.ConeGeometry(0.032, 0.085, 4), skinMat, 0, 0.118, 0.176);
    nose.rotation.x = Math.PI / 2 - 0.25;

    // ---- Tiered helmets (modelled large, scaled onto the slender skull) ----
    this.helmetGroup.name = 'WornHelmet';
    this.helmetGroup.visible = false;
    this.head.add(this.helmetGroup);
    this.buildHelmets();

    // ---- Arms (shoulder -> elbow -> forearm/hand) ------------------------
    this.buildArmSide(1, this.armL, this.forearmL);
    this.buildArmSide(-1, this.armR, this.forearmR);
    this.armL.name = 'ArmLeft';
    this.armR.name = 'ArmRight';
    this.forearmL.name = 'ForearmLeft';
    this.forearmR.name = 'ForearmRight';
    this.armL.add(this.forearmL);
    this.armR.add(this.forearmR);
    this.torso.add(this.armL, this.armR);

    // ---- Sword (separate pivot in the right hand) ------------------------
    this.sword.name = 'RightHandSword';
    this.sword.position.set(0, -0.4, 0.075);
    this.forearmR.add(this.sword);

    this.rolePart(this.sword, new THREE.CylinderGeometry(0.034, 0.038, 0.24, 6), 'swordGrip', 0, 0.02, 0);
    for (const gy of [-0.04, 0.02, 0.08]) {
      const wrap = this.rolePart(this.sword, new THREE.TorusGeometry(0.036, 0.01, 4, 7), 'swordGuard', 0, gy, 0);
      wrap.rotation.x = Math.PI / 2;
    }
    const pommelRing = this.rolePart(this.sword, new THREE.TorusGeometry(0.046, 0.014, 4, 8), 'swordGuard', 0, -0.115, 0);
    pommelRing.rotation.x = Math.PI / 2;
    this.rolePart(this.sword, new THREE.IcosahedronGeometry(0.058, 0), 'swordGuard', 0, -0.12, 0);
    // Crossguard bar with angled quillons and langets.
    this.rolePart(this.sword, new THREE.BoxGeometry(0.28, 0.055, 0.075), 'swordGuard', 0, 0.16, 0);
    for (const side of [-1, 1] as const) {
      const quillon = this.rolePart(this.sword, new THREE.BoxGeometry(0.11, 0.045, 0.06), 'swordGuard', side * 0.175, 0.172, 0);
      quillon.rotation.z = side * 0.42;
      this.rolePart(this.sword, new THREE.OctahedronGeometry(0.032, 0), 'swordGuard', side * 0.228, 0.193, 0);
      this.rolePart(this.sword, new THREE.BoxGeometry(0.04, 0.12, 0.045), 'swordGuard', side * 0.045, 0.23, 0);
    }
    this.rolePart(this.sword, new THREE.OctahedronGeometry(0.042, 0), 'swordEdge', 0, 0.16, 0.055).scale.z = 0.55;
    // Tapered blade with a raised centre edge.
    const blade = this.rolePart(this.sword, new THREE.CylinderGeometry(0.058, 0.068, 0.8, 4), 'swordBlade', 0, 0.6, 0);
    blade.rotation.y = Math.PI / 4;
    blade.scale.z = 0.26;
    const tip = this.rolePart(this.sword, new THREE.ConeGeometry(0.058, 0.24, 4), 'swordBlade', 0, 1.12, 0);
    tip.rotation.y = Math.PI / 4;
    tip.scale.z = 0.26;
    this.rolePart(this.sword, new THREE.BoxGeometry(0.02, 0.62, 0.028), 'swordEdge', 0, 0.6, 0.02);
    this.rolePart(this.sword, new THREE.BoxGeometry(0.014, 0.54, 0.036), 'swordEdge', 0, 0.58, 0);

    // ---- Bow (right hand, shown while a bow is equipped) ----------------
    this.bow.name = 'RightHandBow';
    this.bow.position.set(0.0, -0.39, 0.1);
    this.bow.rotation.set(0.12, 0.2, 0);
    this.forearmR.add(this.bow);
    const bowLimbs = this.rolePart(this.bow, new THREE.TorusGeometry(0.425, 0.026, 4, 10, Math.PI), 'bowWood', 0.068, 0, 0);
    bowLimbs.rotation.z = Math.PI / 2;
    bowLimbs.scale.y = 1.5;
    // Recurved tips and wrapped leather grip.
    for (const side of [-1, 1] as const) {
      const recurve = this.rolePart(this.bow, new THREE.CylinderGeometry(0.027, 0.019, 0.17, 5), 'bowWood', 0.128, side * 0.638, 0);
      recurve.rotation.z = side * 0.55;
      const hornTip = this.rolePart(this.bow, new THREE.OctahedronGeometry(0.042, 0), 'bowWood', 0.085, side * 0.706, 0);
      hornTip.scale.set(0.6, 1.2, 0.6);
    }
    const bowGrip = this.rolePart(this.bow, new THREE.CylinderGeometry(0.038, 0.042, 0.19, 5), 'swordGrip', -0.357, 0, 0);
    bowGrip.rotation.x = Math.PI / 2;
    for (const gy of [-0.06, 0, 0.06]) {
      const band = this.rolePart(this.bow, new THREE.TorusGeometry(0.042, 0.01, 4, 7), 'bowWood', -0.357, gy, 0);
      band.rotation.y = Math.PI / 2;
    }
    this.rolePart(this.bow, new THREE.CylinderGeometry(0.01, 0.01, 1.41, 4), 'bowString', 0.085, 0, 0);
    const bowTipA = this.rolePart(this.bow, new THREE.OctahedronGeometry(0.046, 0), 'bowWood', 0.068, 0.638, 0);
    const bowTipB = this.rolePart(this.bow, new THREE.OctahedronGeometry(0.046, 0), 'bowWood', 0.068, -0.638, 0);
    bowTipA.scale.set(0.6, 1, 0.6);
    bowTipB.scale.set(0.6, 1, 0.6);
    this.bow.visible = false;

    // ---- Kite shield (left forearm, shown while a shield is equipped) ----
    this.shield.name = 'LeftArmShield';
    this.shield.position.set(0.005, -0.27, 0.15);
    this.shield.rotation.set(0.1, 0, 0);
    this.forearmL.add(this.shield);
    const shieldBack = this.rolePart(this.shield, makeKitePanel(0.93, null, 0.035), 'shieldBack', 0, -0.02, -0.035);
    shieldBack.renderOrder = 0;
    const shieldFace = this.rolePart(this.shield, makeKitePanel(0.94, null, 0.04), 'shieldFace', 0, -0.02, 0.015);
    shieldFace.renderOrder = 1;
    const shieldRim = this.rolePart(this.shield, makeKitePanel(1.0, 0.86, 0.075), 'shieldRim', 0, -0.02, 0.03);
    shieldRim.renderOrder = 2;
    // Raised central boss and four rim rivets on the shield face.
    this.rolePart(this.shield, new THREE.OctahedronGeometry(0.085, 0), 'shieldRim', 0, 0.01, 0.07).scale.set(0.9, 1.15, 0.5);
    for (const [rx, ry] of [[0.0, 0.245], [0.17, 0.06], [0.0, -0.24]] as const) {
      this.rolePart(this.shield, new THREE.OctahedronGeometry(0.03, 0), 'shieldRim', rx, ry, 0.07).scale.z = 0.5;
    }

    // ---- Visible 3D armor: chestplate, arm armor, leg armor ---------------
    this.buildBodyArmor();
    this.buildArmArmor();
    this.buildLegArmor();

    this.setAppearance(appearance);
    this.setWeaponTier('none');
    this.setBowKind('none');
    this.setShieldTier('none');
    this.sword.visible = false;
    this.bow.visible = false;
    this.shield.visible = false;
    this.resetPose();
    this.mergeRigidSkins();
    this.buildBodyDetails();
    this.collectClothingMeshes();
    this.applyShoulderWidth(false);
    this.applyCapePose();
    // Ground contact shadows come from the single pooled World InstancedMesh.
    this.attachGltfHero();
  }

  /**
   * Swaps the procedural body for a real rigged KayKit model. Ranger for the
   * unarmored tunic, Knight once body armor is worn. When the GLB files are not
   * available the procedural rig stays visible and animated.
   */
  /** Chooses Knight plate, Ranger leather or Mage robes from the worn body/legs. */
  private desiredHeroModel(): GltfKey {
    const body = this.gltfWorn.body ?? '';
    const legs = this.gltfWorn.legs ?? '';
    if (isPlateGear(body) || isPlateGear(legs)) return 'char.knight';
    if (isMageGearKey(body) || isMageGearKey(legs)) return 'char.mage';
    if (isLeatherGearKey(body) || isLeatherGearKey(legs)) return 'char.ranger';
    const styleRigs: GltfKey[] = ['char.knight', 'char.ranger', 'char.mage', 'char.barbarian', 'char.rogue'];
    return styleRigs[this.appearance.shirtStyle] ?? 'char.ranger';
  }

  /** Subtle female brow/lash variation on the procedural fallback head. */
  private buildBodyDetails(): void {
    if (this.bodyDetails) return;
    const group = new THREE.Group();
    group.name = 'BodyDetails';
    const lashMat = new THREE.MeshLambertMaterial({ color: 0x1a1310 });
    for (const side of [-1, 1] as const) {
      const lash = partMesh(group, new THREE.BoxGeometry(0.085, 0.014, 0.014), lashMat, side * 0.077, 0.205, 0.186);
      lash.rotation.z = -side * 0.24;
      const lower = partMesh(group, new THREE.BoxGeometry(0.055, 0.01, 0.012), lashMat, side * 0.082, 0.166, 0.185);
      lower.rotation.z = side * 0.12;
    }
    group.visible = false;
    this.head.add(group);
    this.bodyDetails = group;
  }

  private disposeGltfActor(): void {
    this.gltfPalette?.dispose();
    this.gltfPalette = null;
    for (const group of this.gltfHairGroups) group.removeFromParent();
    for (const group of this.gltfOutfitGroups) group.removeFromParent();
    this.gltfHairGroups = [];
    this.gltfOutfitGroups = [];
    this.gltfHairMat?.dispose();
    this.gltfHairMat = null;
    for (const mat of this.gltfOutfitMats) mat.dispose();
    this.gltfOutfitMats = [];
    this.clearGltfCape();
    this.gltfBaseMaps = [];
    if (this.gltf) {
      for (const gear of Object.values(this.gltfGear)) this.gltf.detachGear(gear ?? null);
      this.gltf.dispose();
      this.gltf = undefined;
      this.gltfGear = {};
    }
  }

  private attachGltfHero(): void {
    this.gltfRoot.name = 'HeroGltf';
    this.root.add(this.gltfRoot);
    this.setGltfHeroModel(this.desiredHeroModel());
  }

  /**
   * Loads the selected KayKit class model for both the creator preview and the
   * in-world hero. Skin, hair, tunic and pants presets are applied as palette
   * swatch recolouring on the actor's cloned atlas texture.
   */
  private setGltfHeroModel(key: GltfKey): void {
    if (this.gltfModelKey === key) return;
    if (!hasGltf(key)) return;
    this.disposeGltfActor();
    try {
      const actor = new GltfActor(key, { height: HUMANOID_SOURCE_HEIGHT, name: `HeroGltf-${key}`, hideBuiltIn: 'all' });
      // The hero (and worn gear) casts a real soft sun shadow.
      actor.group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      this.gltfRoot.add(actor.group);
      this.gltf = actor;
      this.gltfModelKey = key;
      this.gltfGearKey = '';
      // The GLB actor renders the hero everywhere (creator turntable + world);
      // the procedural rig only appears when no GLB could be loaded.
      this.rig.visible = false;
      this.gltfRoot.visible = true;
      // Save the untouched KayKit atlas so equip changes can rebuild the tinted
      // palette cleanly without compounding earlier overrides.
      this.gltfBaseMaps = actor.materials.map((material) => ({ material, map: material.map }));
      this.gltfPalette = createGltfPalette(actor, this.appearance, this.gltfPaletteOverrides());
      this.applyGltfArmorTint(actor);
      this.rebuildGltfGear();
    } catch {
      this.gltf = undefined;
      this.gltfModelKey = '';
      this.rig.visible = true;
      this.gltfRoot.visible = false;
    }
  }

  private gltfPaletteOverrides(): GltfPaletteOverrides | undefined {
    const overrides: GltfPaletteOverrides = {};
    const body = this.gltfWorn.body ?? '';
    const legs = this.gltfWorn.legs ?? '';
    // Plate uses the Knight's armor mesh tint; leather/ranger and mage robes
    // dye the Ranger/Mage cloth swatches to the equipped set colour.
    if (body) overrides.shirt = gearTint(body);
    if (legs) overrides.pants = gearTint(legs);
    const head = this.gltfWorn.head ?? '';
    if (head && headgearKind(head) !== 'mage') overrides.eraseBakedHair = true;
    return Object.keys(overrides).length > 0 ? overrides : undefined;
  }

  /** Rebuilds the atlas tint after armour changes so plate/legs always match the tier. */
  private refreshGltfPalette(): void {
    const actor = this.gltf;
    if (!actor) return;
    const previous = this.gltfPalette;
    for (const entry of this.gltfBaseMaps) {
      if (entry.material.map !== entry.map) {
        entry.material.map = entry.map;
        entry.material.needsUpdate = true;
      }
    }
    previous?.dispose();
    this.gltfPalette = createGltfPalette(actor, this.appearance, this.gltfPaletteOverrides());
    this.applyGltfArmorTint(actor);
  }

  /** Keeps the sculpted Knight plate visibly tinted even on low-chroma atlas swatches. */
  private applyGltfArmorTint(actor: GltfActor): void {
    const body = this.gltfWorn.body ?? '';
    const legs = this.gltfWorn.legs ?? '';
    const key = body || legs;
    const plateKey = isPlateGear(body) ? body : isPlateGear(legs) ? legs : '';
    const plateTier = plateKey ? metalPbrFor(plateKey) : null;
    const actorMats = (actor as unknown as { materials?: THREE.MeshStandardMaterial[] }).materials ?? [];
    for (const material of actorMats) {
      const base = (material.userData.__platePbrBase as { metalness: number; roughness: number } | undefined)
        ?? (material.userData.__platePbrBase = { metalness: material.metalness, roughness: material.roughness });
      if (plateTier) {
        material.metalness = plateTier.tier === 'mithril' ? 0.8 : 0.72;
        material.roughness = plateTier.tier === 'mithril' ? 0.22 : 0.32;
      } else {
        material.metalness = base.metalness;
        material.roughness = base.roughness;
      }
      material.needsUpdate = true;
    }
    if (!key) {
      actor.setTint(0xffffff, 0);
      return;
    }
    const plate = Boolean(plateKey);
    const leatherOrMage = isLeatherGearKey(key) || isMageGearKey(key);
    actor.setTint(gearTint(key), plate ? 0.44 : leatherOrMage ? 0.26 : body ? 0.34 : 0.18);
  }

  /** Reattaches a sculpted rigid mesh to a bone with its original local fit. */
  private attachSculptedPart(actor: GltfActor, part: THREE.Object3D, socket: string[]): boolean {
    const bone = actor.findSocket(socket);
    if (!bone) return false;
    part.name = `${part.name || 'SculptedGear'}-Socketed`;
    bone.add(part);
    bone.updateWorldMatrix(false, true);
    return true;
  }

  /** Detachable sculpted headgear, weapons, shields, bows and capes on skeleton sockets. */
  private rebuildGltfGear(): void {
    const actor = this.gltf;
    if (!actor) return;
    const previousHelmet = this.gltfGear.helmet;
    if (previousHelmet) {
      previousHelmet.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of mats) material.dispose();
      });
    }
    for (const gear of Object.values(this.gltfGear)) actor.detachGear(gear ?? null);
    this.gltfGear = {};
    const gear = this.gltfWorn;
    const main = gear.mainhand ?? '';
    if (/bow$/i.test(main)) {
      const bow = cloneGltfModel('bow.wooden');
      if (bow) {
        tintGltfObject(bow, main.startsWith('willow') ? 0xd9b25f : main.startsWith('oak') ? 0xb98a52 : 0xa9744a, 0.7, /darkwood|lightwood|wood/i);
        actor.attachGear(['handslot.l', 'Palm.L'], bow, { rotation: [0, 0, Math.PI / 2], fit: 1.12 });
        this.gltfGear.bow = bow;
      }
    } else if (main) {
      const tier = metalPbrFor(main) ?? { tier: 'bronze', color: METAL_PBR.bronze };
      const isDagger = /dagger/i.test(main);
      const isStaff = /staff/i.test(main);
      const isPickaxe = /pickaxe/i.test(main);
      const isHatchet = /hatchet|axe/i.test(main);
      const isTwoHanded = /2h|twohand|claymore|greatsword/i.test(main);
      const key: GltfKey = isStaff ? 'weapon.staff' : isPickaxe ? 'prop.kaykitPickaxe' : isHatchet ? 'prop.kaykitAxe' : isDagger ? 'weapon.dagger' : isTwoHanded ? 'weapon.sword2h' : 'weapon.sword1h';
      const sword = cloneGltfModel(key);
      if (sword) {
        applyMetalPbr(sword, tier.tier);
        const fit = isStaff ? 1.46 : isPickaxe ? 1.0 : isHatchet ? 0.92 : isDagger ? 0.56 : isTwoHanded ? 1.48 : 1.0;
        actor.attachGear(['handslot.r', 'Palm.R'], sword, { fit, rotation: isPickaxe || isHatchet ? [0, 0, Math.PI / 2] : [0, 0, 0] });
        this.gltfGear.sword = sword;
      }
    }
    const offhand = gear.offhand ?? '';
    if (offhand.endsWith('Shield')) {
      const tier = metalPbrFor(offhand) ?? { tier: 'iron', color: METAL_PBR.iron };
      const key: GltfKey = tier.tier === 'mithril' ? 'shield.badge' : tier.tier === 'steel' ? 'shield.square' : 'shield.round';
      const shield = cloneGltfModel(key);
      if (shield) {
        applyMetalPbr(shield, tier.tier);
        actor.attachGear(['handslot.l', 'Palm.L'], shield, { fit: key === 'shield.square' ? 0.86 : key === 'shield.badge' ? 0.74 : 0.66 });
        this.gltfGear.shield = shield;
      }
    }
    this.attachGltfCape(actor);
    const head = gear.head ?? '';
    if (head) {
      const kind = headgearKind(head);
      let headgear: THREE.Object3D | null = null;
      if (kind === 'mage') {
        // Sculpted KayKit Mage pointed hat (cloned straight from the loaded GLB).
        headgear = cloneSculptedPart('char.mage', 'Mage_Hat');
        if (headgear) {
          tintGltfObject(headgear, 0x43327a, 0.8);
          headgear.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const mat = child.material as THREE.MeshStandardMaterial;
            if (mat.roughness !== undefined) mat.roughness = 0.82;
          });
        }
      } else if (kind === 'cowl') {
        // KayKit Ranger has no separate rigid hood node; the sculpted Knight
        // helmet shell gives the hood silhouette and is dyed forest leather.
        headgear = cloneSculptedPart('char.knight', 'Knight_Helmet');
        if (headgear) {
          tintGltfObject(headgear, 0x2e6f32, 0.86);
          headgear.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const mat = child.material as THREE.MeshStandardMaterial;
            if ('roughness' in mat) mat.roughness = 0.88;
            if ('metalness' in mat) mat.metalness = 0.05;
          });
        }
      } else {
        // Sculpted KayKit Knight visor helmet, tier-tinted Bronze -> Aether.
        headgear = cloneSculptedPart('char.knight', 'Knight_Helmet');
        if (headgear) {
          const tier = metalPbrFor(head) ?? (gearTierOf(head) ? { tier: gearTierOf(head)!, color: METAL_PBR[gearTierOf(head)!] } : { tier: 'bronze', color: METAL_PBR.bronze });
          applyMetalPbr(headgear, tier.tier);
          if (tier.tier === 'dragonscale') {
            headgear.traverse((child) => {
              if (!(child instanceof THREE.Mesh)) return;
              const mat = child.material as THREE.MeshStandardMaterial;
              if ('metalness' in mat) mat.metalness = 0.35;
              if ('roughness' in mat) mat.roughness = 0.5;
            });
          }
        }
      }
      if (headgear && this.attachSculptedPart(actor, headgear, ['head', 'Head'])) {
        this.gltfGear.helmet = headgear;
      }
    }
    this.syncFishingRodAttachment();
    this.attachGatherTool();
  }

  /**
   * Swaps the right-hand visual to the loaded GLB Axe or Pickaxe while the hero
   * chops a tree or mines an ore boulder, tinted with the tool's metal tier.
   */
  setGatherTool(kind: 'axe' | 'pickaxe' | null, tier: GearTier = 'bronze'): void {
    if (this.gatherToolKind === kind && this.gatherToolTier === tier) return;
    this.gatherToolKind = kind;
    this.gatherToolTier = tier;
    this.attachGatherTool();
    this.syncGatherToolVisibility();
  }

  private attachGatherTool(): void {
    const actor = this.gltf;
    if (this.gltfGatherTool) {
      actor?.detachGear(this.gltfGatherTool);
      this.gltfGatherTool.removeFromParent();
      this.gltfGatherTool = null;
    }
    if (!actor || !this.gatherToolKind) return;
    const key: GltfKey = this.gatherToolKind === 'axe' ? 'prop.kaykitAxe' : 'prop.kaykitPickaxe';
    if (!hasGltf(key)) return;
    const tool = cloneGltfModel(key);
    if (!tool) return;
    applyMetalPbr(tool, this.gatherToolTier);
    tool.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    const fit = this.gatherToolKind === 'axe' ? 0.92 : 1.0;
    if (!actor.attachGear(['handslot.r', 'Palm.R'], tool, { fit, rotation: [0, 0, Math.PI / 2] })) {
      tool.removeFromParent();
      return;
    }
    this.gltfGatherTool = tool;
  }

  private syncGatherToolVisibility(): void {
    const showTool = this.gatherToolKind !== null && this.swing === 'interacting' && !this.fishingRodActive;
    if (this.gltfGatherTool) this.gltfGatherTool.visible = showTool;
    if (this.gltfGear.sword) this.gltfGear.sword.visible = !showTool && !this.fishingRodActive;
    if (this.gltfGear.bow) this.gltfGear.bow.visible = !showTool && !this.fishingRodActive;
  }

  /** Shows or hides the temporary fishing rod and swaps out equipped weapons. */
  setFishingRodActive(active: boolean): void {
    if (this.fishingRodActive === active) {
      if (active) this.orientFishingRod();
      return;
    }
    this.fishingRodActive = active;
    this.syncFishingRodAttachment();
  }

  /** Attaches the rod to handslot.r and hides combat weapons while fishing. */
  private syncFishingRodAttachment(): void {
    const rod = this.fishingRod;
    const active = this.fishingRodActive;
    if (this.gltfGear.sword) this.gltfGear.sword.visible = !active && this.gltfGatherTool?.visible !== true;
    if (this.gltfGear.bow) this.gltfGear.bow.visible = !active && this.gltfGatherTool?.visible !== true;
    if (!this.gltf) this.sword.visible = !active && Boolean(this.gltfWorn.mainhand);
    if (active) {
      let attached = false;
      const actor = this.gltf;
      if (actor) attached = actor.attachGear(['handslot.r', 'Palm.R'], rod, { fit: 1.75 });
      if (!attached) {
        rod.removeFromParent();
        rod.position.set(0, -0.335, 0.07);
        rod.scale.setScalar(0.994);
        this.forearmR.add(rod);
      }
      rod.visible = true;
      rod.name = 'FishingRod';
      this.orientFishingRod();
    } else {
      rod.removeFromParent();
      rod.visible = false;
    }
  }

  /** Aims the rod forward toward the water with the hand socket as its pivot. */
  private orientFishingRod(): void {
    const rod = this.fishingRod;
    const parent = rod.parent;
    if (!parent || !rod.visible) return;
    const yaw = this.root.rotation.y;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // Tip points forward toward the water, lifted slightly with a small right-hand cant.
    const dir = this.rodDir.set(fx * 0.9 + fz * 0.14, 0.34, fz * 0.9 - fx * 0.14).normalize();
    this.rodWorldQuat.setFromUnitVectors(ROD_UP, dir);
    parent.getWorldQuaternion(this.rodParentQuat);
    rod.quaternion.copy(this.rodParentQuat.invert()).multiply(this.rodWorldQuat);
    rod.updateWorldMatrix(false, true);
  }

  /** World-space rod tip for the fishing line; false when the rod is not held. */
  getFishingRodTip(out: THREE.Vector3): boolean {
    if (!this.fishingRodActive || !this.fishingRod.parent) return false;
    this.orientFishingRod();
    this.fishingRodTip.getWorldPosition(out);
    return true;
  }

  /** Removes/frees the bone-attached hero cape mesh. */
  private clearGltfCape(): void {
    const cape = this.gltfCape;
    if (!cape) return;
    cape.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => mat.dispose());
    });
    cape.removeFromParent();
    this.gltfCape = null;
  }

  /** Builds and attaches the DoubleSide cloth cape to the chest/spine bone. */
  private attachGltfCape(actor: GltfActor): void {
    this.clearGltfCape();
    const capeKey = this.gltfWorn.cape ?? '';
    if (!capeKey) return;
    const bone = actor.findSocket(['chest', 'spine', 'Chest', 'Spine']);
    if (!bone) return;
    const style = capeStyle(capeKey);
    const cape = new THREE.Group();
    cape.name = `HeroCape-${capeKey}`;
    // 0.10 units further behind the Knight platebody rear surface, zero clipping.
    cape.position.set(0, 0.06, -0.32);
    cape.rotation.x = this.gltfCapeBaseTilt;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: style.body,
      roughness: 0.85,
      metalness: style.metalness,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: style.trim,
      roughness: 0.72,
      metalness: 0.32,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(makeCapeGeometry(), bodyMat);
    panel.name = 'HeroCapePanel';
    panel.castShadow = false;
    panel.receiveShadow = false;
    cape.add(panel);
    // Clean tapered cloth silhouette: no horizontal scroll-dowel bars; just
    // twin shoulder clasp studs anchoring the drape.
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), trimMat);
      clasp.position.set(side * 0.23, 0.025, 0.055);
      clasp.scale.set(1, 1, 0.55);
      cape.add(clasp);
    }
    cape.traverse((child) => {
      child.castShadow = false;
      child.receiveShadow = false;
    });
    bone.add(cape);
    this.gltfCape = cape;
  }

  /** Flows the attached cape in the render loop with speed-scaled cloth flutter. */
  private updateGltfCape(planarSpeed: number, maxSpeed: number): void {
    const cape = this.gltfCape;
    if (!cape) return;
    const speedRatio = clamp(planarSpeed / Math.max(0.1, maxSpeed), 0, 1.5);
    const rolling = this.dodgeClock > 0;
    const flutter = Math.sin(this.time * 6) * (0.028 + speedRatio * 0.13) + Math.sin(this.time * 11.5 + 1.3) * 0.025 * speedRatio;
    const lift = this.gltfCapeBaseTilt + speedRatio * 0.42 + (rolling ? 0.34 : 0) + flutter;
    cape.rotation.x = clamp(lift, 0.0, 1.08);
    cape.rotation.z = Math.sin(this.time * 4.5) * 0.055 * speedRatio + (rolling ? Math.sin(this.time * 16) * 0.08 : 0);
    cape.rotation.y = Math.sin(this.time * 3.2) * 0.035 * speedRatio;
  }

  /** Drives the GLB mixer from the same states as the procedural rig. */
  private updateGltfPose(planarSpeed = 0, maxSpeed = 5.2): void {
    const actor = this.gltf;
    if (!actor || !this.gltfRoot.visible) return;
    if (this.downed) {
      this.gltfRoot.rotation.x = 0;
      actor.play('die', { fade: 0.25 });
      return;
    }
    if (this.dodgeClock > 0) {
      const state =
        this.dodgeDirection === 'backward'
          ? 'dodgeBackward'
          : this.dodgeDirection === 'left'
            ? 'dodgeLeft'
            : this.dodgeDirection === 'right'
              ? 'dodgeRight'
              : 'dodgeForward';
      const played = actor.play(state, { fade: 0.05, restart: this.gltfAttackPending, timeScale: 1.4 });
      if (played) {
        this.gltfRoot.rotation.x = 0;
        this.dodgePitchFallback = false;
      } else if (actor.play('jump', { fade: 0.05, restart: this.gltfAttackPending, timeScale: 1.4 })) {
        this.gltfRoot.rotation.x = 0;
        this.dodgePitchFallback = false;
      } else {
        this.dodgePitchFallback = true;
        const t = 1 - this.dodgeClock / this.dodgeDuration;
        this.gltfRoot.rotation.x = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * Math.PI * 2;
      }
      this.gltfAttackPending = false;
      return;
    }
    this.gltfRoot.rotation.x = 0;
    // Reaction clips: Cheer on skill level-up and Block_Hit on shield impacts.
    if (this.gltfCheerClock > 0) {
      if (actor.play('cheer', { fade: 0.1, restart: false })) return;
    }
    if (this.gltfBlockHitClock > 0) {
      if (actor.play('blockHit', { fade: 0.05, restart: false })) return;
    }
    if (this.swing === 'attacking') {
      if (this.gltfAttackPending) {
        this.gltfAttackPending = false;
        const heavy = this.gltfPendingHeavy || this.gltfPendingCrit;
        let state: GltfClipState = 'attack';
        if (this.gltfAttackStyle === 'bow') {
          state = 'rangedShoot';
        } else if (this.gltfAttackStyle === 'staff') {
          state = heavy ? (this.gltfPendingCrit ? 'spellRaise' : 'spellLong') : 'spellShoot';
        } else if (this.gltfAttackStyle === '2h') {
          state = heavy ? 'attack2hSpin' : this.gltfComboIndex++ % 2 === 0 ? 'attack2hSlice' : 'attack2hChop';
        } else {
          state = heavy ? 'attackChop' : this.gltfComboIndex++ % 2 === 0 ? 'attack1hDiag' : 'attack1hHoriz';
        }
        // Fall back to the generic attack clip if a specific KayKit clip is absent.
        if (!actor.play(state, { fade: 0.08, restart: true })) {
          actor.play('attack', { fade: 0.08, restart: true });
        }
      }
      return;
    }
    if (this.swing === 'interacting') {
      actor.play('attack', { fade: 0.12, restart: false, timeScale: 0.8 });
      return;
    }
    // Brief Hit_A flinch without locking movement or locomotion.
    if (this.gltfFlinchClock > 0) {
      if (actor.play('hit', { fade: 0.04, restart: false })) return;
    }
    if (this.guarding) {
      if (planarSpeed < 0.1 && this.moveState !== MOVE_STATE.RUNNING) {
        actor.play('block', { fade: 0.15 });
        return;
      }
      // Moving with guard held: keep stepping in a slowed Walk/Run clip with the shield up.
      const guardClip = this.moveState === MOVE_STATE.RUNNING && planarSpeed > 2.8 ? 'run' : 'walk';
      actor.play(guardClip, { fade: 0.12, timeScale: 0.65 });
      return;
    }
    if (this.moveState === MOVE_STATE.RUNNING) {
      // Match stride playback to ground speed: 1.0 at walk/run speed, up to
      // 1.45 while Shift-sprinting, so feet never glide over the terrain.
      const runScale = clamp(planarSpeed / Math.max(0.1, maxSpeed), 1, 1.45);
      actor.play('run', { fade: 0.16, timeScale: runScale });
    } else if (this.gltfAttackStyle === '2h' && actor.play('idle2h', { fade: 0.22, timeScale: 1 })) {
      // 2H greatswords and battleaxes hold the two-handed combat idle.
    } else {
      actor.play('idle', { fade: 0.22, timeScale: 1 });
    }
  }

  /** Creates a vertex-colour role part that is merged into its group's tint skin. */
  private rolePart(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    role: string,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh {
    const mesh = partMesh(parent, geometry, this.roleMarker, x, y, z);
    mesh.userData.tintRole = role;
    return mesh;
  }

  private buildArmSide(side: -1 | 1, arm: THREE.Group, forearm: THREE.Group): void {
    arm.position.set(side * SHOULDER_X, ARM_PIVOT_Y, 0);
    const leatherMat = gameMaterial(0x6b4a33, { roughness: 0.9 });
    const tunicDark = this.tunicDarkMat;
    const accent = this.accentMat;
    const skin = this.skinMat;
    // Rounded leather shoulder cap with tunic seam and brass stud.
    const pad = partMesh(arm, new THREE.IcosahedronGeometry(0.105, 0), leatherMat, side * 0.005, -0.01, 0);
    pad.scale.set(1.08, 0.92, 1.05);
    const seam = partMesh(arm, new THREE.BoxGeometry(0.15, 0.05, 0.15), tunicDark, side * 0.015, 0.055, 0);
    seam.rotation.z = -side * 0.28;
    partMesh(arm, new THREE.OctahedronGeometry(0.024, 0), accent, side * 0.05, 0.075, 0);
    // Slender tapered upper-arm sleeve and elbow joint.
    const upper = partMesh(arm, new THREE.CylinderGeometry(0.078, 0.07, 0.3, 6), tunicDark, 0, -0.165, 0);
    upper.scale.z = 1.04;
    const elbow = partMesh(arm, new THREE.IcosahedronGeometry(0.068, 0), leatherMat, 0, -0.32, 0.005);
    elbow.scale.set(0.95, 0.9, 1.0);
    // Forearm group (fixed bend pivot for hand, weapon, shield and vambrace).
    forearm.position.set(0, ELBOW_Y, 0);
    const fore = partMesh(forearm, new THREE.CylinderGeometry(0.07, 0.055, 0.3, 6), leatherMat, 0, -0.15, 0.03);
    fore.scale.z = 1.04;
    // Cuffed leather bracer.
    partMesh(forearm, new THREE.CylinderGeometry(0.082, 0.078, 0.065, 6), accent, 0, -0.245, 0.05);
    partMesh(forearm, new THREE.CylinderGeometry(0.076, 0.072, 0.045, 6), leatherMat, 0, -0.09, 0.04);
    // Low-poly hand: palm, fingers and thumb.
    const palm = partMesh(forearm, new THREE.IcosahedronGeometry(0.062, 1), skin, 0, -0.335, 0.07);
    palm.scale.set(0.9, 1.0, 1.05);
    for (const fx of [-0.034, 0, 0.034] as const) {
      partMesh(forearm, new THREE.BoxGeometry(0.032, 0.065, 0.05), skin, fx, -0.39, 0.08);
    }
    partMesh(forearm, new THREE.BoxGeometry(0.034, 0.06, 0.04), skin, -side * 0.062, -0.34, 0.092).rotation.z = side * 0.4;
    forearm.rotation.set(-0.18, 0, 0);
  }

  /** Sculpted KayKit torso/pauldron armour is selected in desiredHeroModel(). */
  private buildBodyArmor(): void {
    this.bodyArmor.name = 'WornChestplate';
    this.bodyArmor.visible = false;
    this.torso.add(this.bodyArmor);
  }

  /** Sculpted KayKit arm armour follows the base Knight rig. */
  private buildArmArmor(): void {
    this.armArmorL.name = 'WornArmArmorLeft';
    this.armArmorR.name = 'WornArmArmorRight';
    this.vambraceL.name = 'WornVambraceLeft';
    this.vambraceR.name = 'WornVambraceRight';
    for (const group of [this.armArmorL, this.armArmorR, this.vambraceL, this.vambraceR]) group.visible = false;
    this.armL.add(this.armArmorL);
    this.armR.add(this.armArmorR);
    this.forearmL.add(this.vambraceL);
    this.forearmR.add(this.vambraceR);
  }

  /** Sculpted KayKit plate legs are part of the base Knight rig. */
  private buildLegArmor(): void {
    this.legArmorL.name = 'WornLegArmorLeft';
    this.legArmorR.name = 'WornLegArmorRight';
    this.legArmorL.visible = false;
    this.legArmorR.visible = false;
    this.legL.add(this.legArmorL);
    this.legR.add(this.legArmorR);
  }

  /** Headgear is cloned from the sculpted KayKit GLBs in rebuildGltfGear(). */
  private buildHelmets(): void {
    // Keep the role groups available for the procedural fallback path; no raw
    // primitives are used for helmets anymore.
    for (const key of Object.keys(this.helmetTiers) as HelmetTierKey[]) {
      this.helmetTiers[key].visible = false;
    }
  }

  /** Applies a dynamic colour to every tint-skin vertex range using `role`. */
  private setRoleColor(role: string, color: number): void {
    this.roleColors[role] = color;
    const tint = new THREE.Color(color);
    for (const skin of this.roleSkins) {
      let touched = false;
      for (const range of skin.ranges) {
        if (range.role !== role) continue;
        for (let i = range.start; i < range.start + range.count; i++) {
          skin.attr.setXYZ(i, tint.r, tint.g, tint.b);
        }
        touched = true;
      }
      if (touched) skin.attr.needsUpdate = true;
    }
  }

  /** Applies body, skin tone, hair style/color, shirt style/color and pants color. */
  setAppearance(raw: CharacterAppearance): void {
    const next = sanitizeAppearance(raw);
    const key = JSON.stringify(next);
    if (key === this.appearanceKey) return;
    this.appearanceKey = key;
    this.appearance = next;
    // Subtle female fit variation on the KayKit rig and procedural fallback.
    this.gltfRoot.scale.x = next.body === 1 ? 0.97 : 1;
    if (this.bodyDetails) this.bodyDetails.visible = next.body === 1 && !this.hasHelmet;
    this.applyShoulderWidth(Boolean(this.gltfWorn.body));
    this.skinMat.color.setHex(SKIN_TONES[next.skin] ?? SKIN_TONES[1]);
    this.hairMat.color.setHex(HAIR_COLORS[next.hairColor] ?? HAIR_COLORS[1]);
    const shirt = SHIRT_COLORS[next.shirt] ?? SHIRT_COLORS[0];
    const shirtDark = new THREE.Color(shirt).multiplyScalar(0.72).getHex();
    this.setRoleColor('shirtMain', toneColor(shirt, 0.86));
    this.setRoleColor('shirtDark', toneColor(shirtDark, 0.88));
    this.setRoleColor('cowl', toneColor(this.baseCloakColor, 0.9));
    this.setRoleColor('pants', toneColor(PANTS_COLORS[next.pants] ?? PANTS_COLORS[0], 0.88));
    this.tunicDarkMat.color.setHex(shirtDark);
    this.syncHeadGear();
    this.refreshSkinColors();
    // Keep the live GLB hero in sync: swap the class model when needed, then
    // retint its palette swatches for skin, hair, tunic and pants.
    const wanted = this.desiredHeroModel();
    if (this.gltf && this.gltfModelKey !== wanted && hasGltf(wanted)) {
      this.setGltfHeroModel(wanted);
    } else if (!this.gltf && hasGltf(wanted)) {
      this.setGltfHeroModel(wanted);
    } else if (this.gltfPalette) {
      this.gltfPalette.apply(next);
    }
  }

  /** Optional beard override: true/false forces it, null picks a beard from the hair style. */
  setBeard(enabled: boolean | null): void {
    this.beardOverride = enabled;
    this.syncHeadGear();
  }

  private beardKey(): BeardKey {
    if (this.beardOverride === false) return '';
    if (this.beardOverride === true) {
      const style = this.appearance.hairStyle;
      return style === 2 ? 'long' : style === 3 ? 'goatee' : 'short';
    }
    const byStyle: BeardKey[] = ['', 'short', 'long', 'goatee', ''];
    return byStyle[this.appearance.hairStyle] ?? '';
  }

  private syncHeadGear(): void {
    const style = this.appearance.hairStyle;
    this.hairStyles.forEach((group, index) => {
      group.visible = !this.hasHelmet && index === style;
    });
    const beard = this.beardKey();
    for (const [key, group] of Object.entries(this.beardGroups)) {
      group.visible = !this.hasHelmet && key === beard;
    }
    if (this.bodyDetails) this.bodyDetails.visible = this.appearance.body === 1 && !this.hasHelmet;
  }

  /** Re-tints the vertex-coloured skin/tunic/pants ranges after an appearance change. */
  private refreshSkinColors(): void {
    for (const range of this.skinRanges) {
      const attr = range.mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (!attr) continue;
      const { r, g, b } = range.color;
      for (let i = range.start; i < range.start + range.count; i++) attr.setXYZ(i, r, g, b);
      attr.needsUpdate = true;
    }
  }

  get appearanceState(): CharacterAppearance {
    return { ...this.appearance };
  }

  /** Shows or hides visible 3D armor, capes, weapons and shields. */
  setWornGear(gear: WornVisuals): void {
    this.gltfWorn = { ...gear };
    const gltfKey = `${gear.head ?? ''}|${gear.body ?? ''}|${gear.legs ?? ''}|${gear.cape ?? ''}|${gear.mainhand ?? ''}|${gear.offhand ?? ''}`;
    if (gltfKey !== this.gltfGearKey) {
      this.gltfGearKey = gltfKey;
      const wantedModel = this.desiredHeroModel();
      if ((this.gltf && this.gltfModelKey !== wantedModel) || (!this.gltf && hasGltf(wantedModel))) {
        this.setGltfHeroModel(wantedModel);
      } else if (this.gltf) {
        this.rebuildGltfGear();
        this.refreshGltfPalette();
      } else {
        this.refreshGltfPalette();
      }
    }
    // ---- Helmet: replaces hair/beard and picks a tiered visor/crest ------
    this.hasHelmet = Boolean(gear.head);
    this.helmetGroup.visible = this.hasHelmet;
    if (gear.head) {
      const tier: HelmetTierKey = gearTierOf(gear.head) ?? 'bronze';
      for (const key of Object.keys(this.helmetTiers) as HelmetTierKey[]) {
        this.helmetTiers[key].visible = key === tier;
      }
      this.setRoleColor('helmMain', gearTint(gear.head));
      this.setRoleColor('helmTrim', tier === 'mithril' ? 0xe2c06a : tier === 'steel' ? 0xc9ad5c : 0xb18a48);
      this.setRoleColor('helmVisor', tier === 'mithril' ? 0x8fe8f2 : tier === 'steel' ? 0x26323f : 0x18202a);
      this.setRoleColor('helmCrest', toneColor(tier === 'mithril' ? 0x2aa79b : tier === 'steel' ? 0x3f63a8 : 0xa4432f, 0.66));
    }
    this.syncHeadGear();

    // ---- Body armor: hides the base shirt and shows chest + arm armor -----
    const hasBody = Boolean(gear.body);
    this.bodyArmor.visible = hasBody;
    this.armArmorL.visible = hasBody;
    this.armArmorR.visible = hasBody;
    this.vambraceL.visible = hasBody;
    this.vambraceR.visible = hasBody;
    if (this.torsoClothMesh) this.torsoClothMesh.visible = !(hasBody && Boolean(this.gltf));
    this.applyShoulderWidth(hasBody);
    if (gear.body) {
      const hide = isHideGear(gear.body);
      this.setRoleColor('armorMain', gearTint(gear.body));
      this.setRoleColor('armorTrim', hide ? 0x6b4f36 : 0xe2c06a);
      this.setRoleColor('armorBelt', hide ? 0x34251a : 0x3c2c22);
    }

    // ---- Leg armor: hides the base pants and shows plate legs -----------
    const hasLegs = Boolean(gear.legs);
    this.legArmorL.visible = hasLegs;
    this.legArmorR.visible = hasLegs;
    if (this.legClothL) this.legClothL.visible = !(hasLegs && Boolean(this.gltf));
    if (this.legClothR) this.legClothR.visible = !(hasLegs && Boolean(this.gltf));
    if (gear.legs) {
      this.setRoleColor('armorMain', gearTint(gear.legs));
      const hide = isHideGear(gear.legs);
      this.setRoleColor('armorTrim', hide ? 0x6b4f36 : 0xe2c06a);
    }

    // ---- Cape: shoulder-clasp mount behind the back/chest armor ---------
    const restZ = hasBody ? -0.4 : -0.34;
    this.capeRest = 0.02;
    this.cloak.position.set(0, 0.55, restZ);
    this.cloak.rotation.x = this.capeRest;
    if (gear.cape) {
      const style = capeStyle(gear.cape);
      this.cloak.visible = true;
      this.setRoleColor('capeMain', style.body);
      this.setRoleColor('capeTrim', style.trim);
      const scale = gear.cape === 'capeGold' ? 1.07 : 1.0;
      this.cloak.scale.set(scale, gear.cape === 'capeGold' ? 1.05 : 1.0, 1);
    } else {
      this.cloak.visible = false;
      this.cloak.scale.set(1, 1, 1);
    }
    this.applyCapePose();

    // Main-hand weapon or bow
    this.setWeaponItem(gear.mainhand ?? null);
    // Off-hand shield
    const offhand = gear.offhand ?? null;
    if (offhand && /shield$/i.test(offhand)) {
      const tier = gearTierOf(offhand) ?? 'iron';
      this.setShieldTier(tier);
    } else {
      this.setShieldTier('none');
    }
  }

  /** Clamps the cape so it only ever billows backward (never forward into the body). */
  private applyCapePose(extra = 0, roll = 0): void {
    const tilt = clamp(this.capeRest + extra, this.capeRest, 0.86);
    this.cloak.rotation.set(tilt, 0, clamp(roll, -0.11, 0.11));
  }

  /**
   * Collapses the many small rigid meshes of each body group into one
   * vertex-coloured mesh per group. Armor/helmet/cape "role" parts merge into
   * ONE tint skin per group (recoloured through vertex ranges), while weapons,
   * shield, cowl and hair keep their own dynamic materials.
   */
  private mergeRigidSkins(): void {
    const dynamic = new Set<THREE.Material>([this.hairMat]);
    const skinMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const color = new THREE.Color();
    const groups: THREE.Object3D[] = [];
    this.root.traverse((object) => {
      if (object !== this.root) groups.push(object);
    });
    for (const group of groups) {
      // ---- 1. Role parts merge into a single tint skin -------------------
      const roleMeshes: THREE.Mesh[] = [];
      for (const child of group.children) {
        if (child instanceof THREE.Mesh && typeof child.userData.tintRole === 'string') roleMeshes.push(child);
      }
      if (roleMeshes.length > 0) {
        const geometries: THREE.BufferGeometry[] = [];
        const ranges: RoleRange[] = [];
        let start = 0;
        for (const mesh of roleMeshes) {
          const role = mesh.userData.tintRole as string;
          const source = mesh.geometry;
          const geometry = source.index ? source.toNonIndexed() : source.clone();
          for (const name of Object.keys(geometry.attributes)) {
            if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
          }
          if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
          const position = geometry.getAttribute('position');
          const hex = this.roleColors[role] ?? 0xffffff;
          color.setHex(hex);
          const colors = new Float32Array(position.count * 3);
          for (let i = 0; i < position.count; i++) {
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
          }
          const colorAttr = new THREE.BufferAttribute(colors, 3);
          geometry.setAttribute('color', colorAttr);
          mesh.updateMatrix();
          geometry.applyMatrix4(mesh.matrix);
          geometries.push(geometry);
          ranges.push({ role, start, count: position.count });
          start += position.count;
        }
        const mergedGeometry = mergeGeometries(geometries, false);
        for (const geometry of geometries) geometry.dispose();
        if (mergedGeometry) {
          const merged = new THREE.Mesh(
            mergedGeometry,
            group === this.sword ? this.swordTintMaterial : this.tintMaterial,
          );
          merged.name = 'TintSkin';
          merged.castShadow = true;
          merged.receiveShadow = false;
          for (const mesh of roleMeshes) mesh.removeFromParent();
          group.add(merged);
          this.tintSkinByGroup.set(group, merged);
          const attr = mergedGeometry.getAttribute('color') as THREE.BufferAttribute;
          this.roleSkins.push({ attr, ranges });
        }
      }

      // ---- 2. Base body parts merge into one vertex-coloured skin --------
      const meshes: THREE.Mesh[] = [];
      for (const child of group.children) {
        if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
        if (Array.isArray(child.material)) continue;
        if (typeof child.userData.tintRole === 'string') continue;
        if (child.material === this.tintMaterial || child.material === this.swordTintMaterial) continue;
        if (dynamic.has(child.material)) continue;
        if (!(child.material as THREE.MeshLambertMaterial).color) continue;
        meshes.push(child);
      }
      if (meshes.length > 0) {
        const geometries: THREE.BufferGeometry[] = [];
        const ranges: Array<{ color: THREE.Color; start: number; count: number }> = [];
        let start = 0;
        for (const mesh of meshes) {
          const mat = mesh.material as THREE.MeshLambertMaterial;
          color.copy(mat.color);
          const source = mesh.geometry;
          const geometry = source.index ? source.toNonIndexed() : source.clone();
          for (const name of Object.keys(geometry.attributes)) {
            if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
          }
          if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
          const position = geometry.getAttribute('position');
          const colors = new Float32Array(position.count * 3);
          for (let i = 0; i < position.count; i++) {
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          mesh.updateMatrix();
          geometry.applyMatrix4(mesh.matrix);
          geometries.push(geometry);
          ranges.push({ color: mat.color, start, count: position.count });
          start += position.count;
        }
        const mergedGeometry = mergeGeometries(geometries, false);
        for (const geometry of geometries) geometry.dispose();
        if (mergedGeometry) {
          const merged = new THREE.Mesh(mergedGeometry, skinMat);
          merged.name = 'MergedSkin';
          merged.castShadow = true;
          merged.receiveShadow = false;
          for (const range of ranges) {
            this.skinRanges.push({ mesh: merged, color: range.color, start: range.start, count: range.count });
          }
          for (const mesh of meshes) mesh.removeFromParent();
          group.add(merged);
        }
      }

      // ---- 3. Remaining same-material dynamic meshes (hair, brows) -------
      const matBuckets = new Map<THREE.Material, THREE.Mesh[]>();
      for (const child of group.children) {
        if (!(child instanceof THREE.Mesh) || !dynamic.has(child.material as THREE.Material)) continue;
        const mat = child.material as THREE.Material;
        const list = matBuckets.get(mat) ?? [];
        list.push(child);
        matBuckets.set(mat, list);
      }
      for (const [mat, parts] of matBuckets) {
        if (parts.length < 2) continue;
        const partGeos: THREE.BufferGeometry[] = [];
        for (const part of parts) {
          const source = part.geometry;
          const geometry = source.index ? source.toNonIndexed() : source.clone();
          for (const name of Object.keys(geometry.attributes)) {
            if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
          }
          part.updateMatrix();
          geometry.applyMatrix4(part.matrix);
          partGeos.push(geometry);
        }
        const mergedPart = mergeGeometries(partGeos, false);
        for (const geometry of partGeos) geometry.dispose();
        if (!mergedPart) continue;
        const partMeshResult = new THREE.Mesh(mergedPart, mat);
        partMeshResult.castShadow = true;
        partMeshResult.receiveShadow = false;
        for (const part of parts) part.removeFromParent();
        group.add(partMeshResult);
      }
    }
  }

  /**
   * Unarmored starter tunic silhouette: the cloth torso and shoulder pivots are
   * 25% narrower than the plated armor. Equipping body armor restores the full
   * armored width so the Mithril set keeps its silhouette.
   */
  private applyShoulderWidth(armored: boolean): void {
    const fit = this.appearance.body === 1 ? 0.72 : 0.75;
    const shoulderX = armored ? SHOULDER_X : SHOULDER_X * fit;
    this.armL.position.x = shoulderX;
    this.armR.position.x = -shoulderX;
    if (this.torsoClothMesh) this.torsoClothMesh.scale.x = armored ? 1 : fit;
  }

  /** After merging, remembers the base cloth skins so armor can hide them cleanly. */
  private collectClothingMeshes(): void {
    this.torsoClothMesh = this.tintSkinByGroup.get(this.torso) ?? null;
    this.legClothL = this.tintSkinByGroup.get(this.legL) ?? null;
    this.legClothR = this.tintSkinByGroup.get(this.legR) ?? null;
  }

  /** Right-hand weapon visuals: wooden sword, dagger, metal sword, bow or fists. */
  setWeaponItem(key: string | null): void {
    if (!key) {
      this.sword.visible = false;
      this.bow.visible = false;
      this.gltfAttackStyle = '1h';
      return;
    }
    // Classify the equipped weapon family for the KayKit attack combo clips.
    this.gltfAttackStyle = /bow$/i.test(key)
      ? 'bow'
      : /(staff|wand|rod|tome|orb|scepter)/i.test(key)
        ? 'staff'
        : /(greatsword|battleaxe|warhammer|maul|halberd|2h|greataxe)/i.test(key)
          ? '2h'
          : '1h';
    if (/bow$/i.test(key)) {
      this.sword.visible = false;
      const kind: BowKind = key.startsWith('willow') ? 'willow' : key.startsWith('oak') ? 'oak' : 'wooden';
      this.setBowKind(kind);
      return;
    }
    this.bow.visible = false;
    this.sword.visible = true;
    if (key === 'woodenSword') {
      this.setRoleColor('swordBlade', toneColor(0xb98a52, 0.85));
      this.setRoleColor('swordEdge', toneColor(0xf0d8a8, 0.8));
      this.setRoleColor('swordGuard', toneColor(0x6e4a2c, 0.9));
      this.setRoleColor('swordGrip', 0x5a3d28);
      this.swordTintMaterial.emissive.setHex(0x3a2812);
      this.swordTintMaterial.emissiveIntensity = 0.3;
      this.sword.scale.setScalar(0.86);
      return;
    }
    if (key === 'bronzeDagger') {
      this.setWeaponTier('bronze');
      this.sword.scale.set(0.9, 0.72, 0.9);
      return;
    }
    if (/runite/i.test(key)) {
      // Runite is an awakened weapon tier; tint with its teal-cyan PBR color.
      this.setRoleColor('swordBlade', METAL_PBR.runite);
      this.setRoleColor('swordEdge', toneColor(METAL_PBR.runite, 1.25));
      this.setRoleColor('swordGuard', toneColor(METAL_PBR.runite, 0.55));
      this.setRoleColor('swordGrip', 0x5a3d28);
      this.swordTintMaterial.emissive.setHex(0x0b6f66);
      this.swordTintMaterial.emissiveIntensity = 0.9;
      this.sword.scale.setScalar(1.08);
      return;
    }
    const tier = gearTierOf(key) ?? 'bronze';
    this.setWeaponTier(tier);
    this.sword.visible = true;
  }

  /** Shows the bow and hides the sword while a bow is equipped. */
  setBowKind(kind: BowKind): void {
    this.bowKind = kind;
    const info = BOW_INFO[kind] ?? BOW_INFO.none;
    this.bow.visible = kind !== 'none';
    if (kind !== 'none') {
      this.sword.visible = false;
      this.setRoleColor('bowWood', toneColor(info.wood, 0.82));
      this.setRoleColor('bowString', toneColor(info.string, 0.85));
      const scale = kind === 'willow' ? 1.12 : kind === 'oak' ? 1.06 : 1.0;
      this.bow.scale.setScalar(scale);
    }
  }

  /** Shows the shield and colours it for the equipped Iron or Steel tier. */
  setShieldTier(tier: ShieldTier): void {
    this.shieldTier = tier;
    const info = SHIELD_INFO[tier] ?? SHIELD_INFO.none;
    this.shield.visible = tier !== 'none';
    if (tier !== 'none') {
      const metal = METAL_PBR[tier] ?? info.face;
      this.setRoleColor('shieldFace', metal);
      this.setRoleColor('shieldRim', toneColor(metal, 0.62));
      this.shield.scale.setScalar(tier === 'titanium' ? 1.2 : tier === 'steel' ? 1.1 : 1.0);
    }
  }

  setGuarding(active: boolean): void {
    this.guarding = active;
    this.syncActionState();
  }

  /** Changes the sword's colour and size to match the equipped tier. */
  setWeaponTier(tier: GearTier): void {
    const info = GEAR_TIERS[tier] ?? GEAR_TIERS.none;
    this.weaponTier = tier;
    const metal = METAL_PBR[tier] ?? info.blade;
    this.setRoleColor('swordBlade', metal);
    this.setRoleColor('swordEdge', toneColor(metal, 1.22));
    this.setRoleColor('swordGuard', toneColor(metal, 0.62));
    this.setRoleColor('swordGrip', 0x5a3d28);
    this.swordTintMaterial.emissive.setHex(info.bladeEmissive);
    this.swordTintMaterial.emissiveIntensity = tier === 'titanium' ? 1.1 : tier === 'mithril' ? 0.95 : tier === 'steel' ? 0.6 : 0.4;
    this.sword.scale.setScalar(info.scale);
  }

  setLocomotion(anim: 'idle' | 'run'): void {
    this.locomotion = anim;
    this.moveState = anim === 'run' ? MOVE_STATE.RUNNING : MOVE_STATE.IDLE;
  }

  get animationState(): AnimState {
    return this.isAttacking ? 'attack' : this.locomotion;
  }

  /** Swing/interaction takes priority over block; otherwise block shows while guarded. */
  private syncActionState(): void {
    if (this.swing === 'attacking') this.actionState = ACTION_STATE.ATTACKING;
    else if (this.swing === 'interacting') this.actionState = ACTION_STATE.INTERACTING;
    else if (this.guarding) this.actionState = ACTION_STATE.BLOCKING;
    else this.actionState = ACTION_STATE.NONE;
  }

  setDowned(value: boolean): void {
    this.downed = value;
    if (value) {
      this.dodgeClock = 0;
      this.gltfRoot.rotation.x = 0;
      this.swing = null;
      this.guarding = false;
      this.trailEnabled = false;
      this.trail.clear();
      this.syncActionState();
    }
  }

  /** Starts an upper-body swing. Pass 'interacting' for gather animations. */
  attack(
    withTrail = true,
    action: 'attacking' | 'interacting' = 'attacking',
    options?: { heavy?: boolean; critical?: boolean },
  ): void {
    if (this.downed) return;
    this.swing = action;
    this.attackClock = 0;
    this.gltfAttackPending = true;
    this.gltfPendingHeavy = Boolean(options?.heavy);
    this.gltfPendingCrit = Boolean(options?.critical);
    this.trailEnabled = withTrail;
    this.trail.clear();
    this.syncActionState();
  }

  /** Brief Hit_A flinch without locking movement. */
  hitFlinch(): void {
    if (this.downed) return;
    this.gltfFlinchClock = 0.32;
  }

  /** Block_Hit recoil when a guarded blow lands on the equipped shield. */
  playBlockHit(): void {
    if (this.downed) return;
    this.gltfBlockHitClock = 0.3;
  }

  /** Cheer clip when a skill levels up. */
  playCheer(): void {
    if (this.downed) return;
    this.gltfCheerClock = 1.05;
  }

  /** Clears any swing/interaction timer without touching movement. */
  cancelAction(): void {
    this.swing = null;
    this.attackClock = 0;
    this.trailEnabled = false;
    this.trail.clear();
    this.syncActionState();
  }

  private resetPose(): void {
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0.015, 0, 0);
    this.torso.position.set(0, HIP_Y, 0);
    this.torso.rotation.set(0.03, 0, 0);
    this.head.rotation.set(-0.02, 0, 0);
    this.legL.rotation.set(0, 0, -0.03);
    this.legR.rotation.set(0, 0, 0.03);
    this.armL.rotation.set(0.06, 0, 0.12);
    this.armR.rotation.set(-0.38, 0, -0.12);
    this.sword.rotation.set(1.12, 0, 0.14);
    this.applyCapePose();
  }

  update(dt: number, planarSpeed: number, maxSpeed = 5.2): void {
    this.time += dt;
    const step = Math.min(dt, 0.05);

    // Lower body always follows movement, including during attack, block and interact.
    this.poseLocomotion(step, planarSpeed, maxSpeed);

    // Upper-body action layer runs on its own timer and never stops locomotion.
    if (this.swing) {
      this.attackClock += step;
      const t = clamp(this.attackClock / this.attackDuration, 0, 1);
      this.poseAttack(t);
      if (this.attackClock >= this.attackDuration) {
        this.swing = null;
        this.syncActionState();
        if (this.guarding) this.poseGuard();
      }
    } else if (this.guarding) {
      this.poseGuard();
    }

    const targetDown = this.downed ? 1 : 0;
    this.downedBlend += (targetDown - this.downedBlend) * (1 - Math.exp(-10 * step));
    if (this.downedBlend > 0.001) {
      this.rig.rotation.z = -1.35 * this.downedBlend;
      this.rig.position.y -= 0.12 * this.downedBlend;
      this.rig.rotation.x *= 1 - this.downedBlend * 0.6;
    }

    this.trail.update(step);
    if (!this.gltf && hasGltf(this.desiredHeroModel())) this.setGltfHeroModel(this.desiredHeroModel());
    this.updateGltfPose(planarSpeed, maxSpeed);
    this.syncGatherToolVisibility();
    this.updateGltfCape(planarSpeed, maxSpeed);
    if (this.fishingRodActive) this.orientFishingRod();
    if (this.gltfFlinchClock > 0) this.gltfFlinchClock = Math.max(0, this.gltfFlinchClock - step);
    if (this.gltfCheerClock > 0) this.gltfCheerClock = Math.max(0, this.gltfCheerClock - step);
    if (this.gltfBlockHitClock > 0) this.gltfBlockHitClock = Math.max(0, this.gltfBlockHitClock - step);
    if (this.dodgeClock > 0) this.dodgeClock = Math.max(0, this.dodgeClock - step);
    if (this.dodgeClock <= 0 && !this.dodgePitchFallback) this.gltfRoot.rotation.x = 0;
  }

  private poseLocomotion(dt: number, planarSpeed: number, maxSpeed: number): void {
    const speedRatio = clamp(planarSpeed / maxSpeed, 0, 1);
    const running = this.moveState === MOVE_STATE.RUNNING;
    const stride = running ? speedRatio : 0;

    if (running) {
      this.runPhase += dt * (4.8 + speedRatio * 8.2);
    } else {
      // Keep the phase moving gently so restarting a run blends cleanly.
      this.runPhase += dt * 1.2;
    }

    const sp = Math.sin(this.runPhase);
    const idleT = this.time;
    const breathe = Math.sin(idleT * 2.05);
    const idleWeight = 1 - clamp(stride * 2.2, 0, 1);

    this.rig.position.set(0, Math.abs(sp) * 0.06 * stride + breathe * 0.012 * idleWeight, 0);
    this.rig.rotation.set(0.015 + 0.09 * stride, 0, 0);

    this.torso.position.y = HIP_Y;
    this.torso.rotation.set(0.03 + 0.055 * stride, sp * 0.105 * stride, 0);
    this.torso.scale.set(1, 1 + breathe * 0.012 * idleWeight, 1 + breathe * 0.018 * idleWeight);

    this.head.rotation.set(
      -0.02 - 0.06 * stride,
      -sp * 0.055 * stride + Math.sin(idleT * 0.65) * 0.13 * idleWeight,
      0,
    );

    this.legL.rotation.set(-sp * 0.86 * stride, 0, -0.03);
    this.legR.rotation.set(sp * 0.86 * stride, 0, 0.03);

    this.armL.rotation.set(
      0.06 + sp * 0.78 * stride + Math.sin(idleT * 2.05 + 0.6) * 0.035 * idleWeight,
      0,
      0.12 + 0.06 * stride,
    );
    this.armR.rotation.set(
      -0.38 - sp * 0.48 * stride + Math.sin(idleT * 2.05 + 1.1) * 0.055 * idleWeight,
      -0.02,
      -0.12 - 0.07 * stride,
    );
    this.sword.rotation.set(
      1.12 + Math.sin(idleT * 1.7) * 0.045 + Math.sin(idleT * 2.05 + 1.6) * 0.025 + sp * 0.05 * stride,
      0,
      0.14 - Math.sin(idleT * 1.3 + 0.5) * 0.045,
    );

    // Cape only billows backward (positive tilt) and is clamped at rest.
    this.applyCapePose(
      stride * (0.3 + Math.abs(sp) * 0.08) + breathe * 0.02 * idleWeight,
      sp * 0.04 * stride,
    );
  }

  /** Upper-body guard stance only; the legs keep their locomotion cycle. */
  private poseGuard(): void {
    this.armL.rotation.set(-1.22, -0.12, 0.3);
    this.armR.rotation.set(-0.72, 0.12, -0.22);
    this.sword.rotation.set(0.72, 0, 0.42);
    this.torso.rotation.x = 0.09;
  }

  private poseAttack(t: number): void {
    const wind = easeOutCubic(clamp(t / 0.16, 0, 1));
    const slash = easeInOutCubic(clamp((t - 0.15) / 0.26, 0, 1));
    const recover = easeInOutCubic(clamp((t - 0.54) / 0.46, 0, 1));

    // swing: +1 at wind-up, sweeps through 0 to -1 at follow-through.
    const swing = (wind * (1 - slash) - slash) * (1 - recover);
    const raised = wind * (1 - recover);

    // Upper-body slash only: rig bobbing and leg cycle stay on the locomotion layer.
    this.torso.position.y = HIP_Y;
    this.torso.rotation.set(0.03 + 0.085 * raised, -0.5 * swing, -0.025 * raised);
    this.head.rotation.set(-0.02 - 0.06 * raised, 0.36 * swing, 0);

    this.armR.rotation.set(lerp(-0.38, -1.3, raised), -1.08 * swing, lerp(-0.12, -0.26, raised));
    this.sword.rotation.set(lerp(1.12, 1.28, raised), 0, lerp(0.14, 0.06, raised));
    this.armL.rotation.set(0.06 - 0.2 * raised - 0.24 * swing, 0, 0.12 + 0.4 * raised);

    this.applyCapePose(0.44 * raised + 0.16 * Math.max(0, -swing), -0.07 * swing);

    if (this.trailEnabled && this.sword.visible && t > 0.105 && t < 0.58) {
      this.root.updateMatrixWorld(true);
      this.vGuard.set(0, 0.26, 0);
      this.vTip.set(0, 1.18, 0);
      this.sword.localToWorld(this.vGuard);
      this.sword.localToWorld(this.vTip);
      this.trail.addSample(this.vGuard, this.vTip);
    }
  }

  dispose(): void {
    this.trail.dispose();
    this.disposeGltfActor();
    this.gltfRoot.removeFromParent();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry);
        if (Array.isArray(object.material)) object.material.forEach((m) => materials.add(m));
        else materials.add(object.material);
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.root.parent?.remove(this.root);
  }
}
