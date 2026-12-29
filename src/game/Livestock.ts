import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FRONTIER_COW_PASTURE, PASTURE, PASTURE_SOUTH_Z } from './config';
import { GltfActor, hasGltf } from '../engine/GltfLibrary';
import { distanceToWater } from '../world/terrain';

export type LivestockKind = 'cow' | 'chicken' | 'deer' | 'wolf' | 'direWolf';

/** Farm animals keep a wider dry-land clearance than enemies (2.2-unit look-ahead probe). */
export const ANIMAL_WATER_CLEARANCE = 4.5;
export const ANIMAL_WATER_LOOKAHEAD = 2.2;

/** Shared solid-collider step callback supplied by World (1.8-unit probe, ±75° steering, push-out). */
export type CreatureStepper = (
  x: number,
  z: number,
  radius: number,
  dirX: number,
  dirZ: number,
  distance: number,
) => { x: number; z: number; dirX: number; dirZ: number; blocked: boolean };

/** True when a point is inside water (or outside the playable world) within the given clearance. */
export function isWaterAt(x: number, z: number, clearance = ANIMAL_WATER_CLEARANCE): boolean {
  return Math.abs(x) > 178 || Math.abs(z) > 178 || distanceToWater(x, z) < clearance;
}

/** Same 2.2-unit water look-ahead probe used by enemies, with dry-land clearance. */
export function probeWaterAhead(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  clearance = ANIMAL_WATER_CLEARANCE,
  lookahead = ANIMAL_WATER_LOOKAHEAD,
): boolean {
  if (isWaterAt(x, z, clearance)) return true;
  const length = Math.hypot(dirX, dirZ);
  if (length < 0.0001) return false;
  const probeX = x + (dirX / length) * lookahead;
  const probeZ = z + (dirZ / length) * lookahead;
  return isWaterAt(probeX, probeZ, clearance);
}

/** Finds the nearest dry point with distanceToWater >= clearance inside the given bounds. */
export function nearestDryLand(
  x: number,
  z: number,
  clearance: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): { x: number; z: number } {
  const clampX = (v: number): number => Math.min(maxX, Math.max(minX, v));
  const clampZ = (v: number): number => Math.min(maxZ, Math.max(minZ, v));
  let cx = clampX(x);
  let cz = clampZ(z);
  if (distanceToWater(cx, cz) >= clearance) return { x: cx, z: cz };
  // Gradient ascent first: walks directly up the distance-to-water field.
  for (let i = 0; i < 96; i++) {
    const eps = 0.6;
    const gx = distanceToWater(cx + eps, cz) - distanceToWater(cx - eps, cz);
    const gz = distanceToWater(cx, cz + eps) - distanceToWater(cx, cz - eps);
    const gl = Math.hypot(gx, gz);
    if (gl > 0.0001) {
      cx = clampX(cx + (gx / gl) * 0.55);
      cz = clampZ(cz + (gz / gl) * 0.55);
    } else {
      break;
    }
    if (distanceToWater(cx, cz) >= clearance) return { x: cx, z: cz };
  }
  // Radial fallback searches outward in rings for the closest dry grass bank.
  const ox = clampX(x);
  const oz = clampZ(z);
  for (let r = 0.5; r <= 32; r += 0.5) {
    let best: { x: number; z: number; d: number } | null = null;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const nx = clampX(ox + Math.cos(a) * r);
      const nz = clampZ(oz + Math.sin(a) * r);
      const d = distanceToWater(nx, nz);
      if (d < clearance) continue;
      if (!best || d > best.d) best = { x: nx, z: nz, d };
    }
    if (best) return { x: best.x, z: best.z };
  }
  return { x: cx, z: cz };
}

export interface LivestockAnimal {
  id: string;
  kind: LivestockKind;
  name: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  wait: number;
  speed: number;
  /** Speed when startled into fleeing (uses Gallop/Run and never the calm walk). */
  runSpeed: number;
  /** Seconds left in the startled flee state. */
  startled: number;
  /** Point the animal flees away from. */
  threatX: number;
  threatZ: number;
  /** Frame-smoothed steering velocity. */
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawn: number;
  flash: number;
  phase: number;
  walkPhase: number;
  stride: number;
  scale: number;
  height: number;
  radius: number;
  /** Coat/plumage palette: cows 0 = chestnut, 1 = black-and-white dairy; chickens 0 = white, 1 = russet. */
  coat?: number;
  /** Index inside the animal's coat-coloured InstancedMesh batch. */
  coatSlot?: number;
  /** Fenced pen bounds for this animal (defaults to the central pasture). */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/** Small deterministic PRNG so the herd looks the same in every session. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tinted(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const col = new THREE.Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

interface PartSpec {
  geo: THREE.BufferGeometry;
  color: number;
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

function mergeParts(parts: PartSpec[]): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const built: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    euler.set(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0);
    quat.setFromEuler(euler);
    pos.set(part.x ?? 0, part.y ?? 0, part.z ?? 0);
    scale.set(part.sx ?? 1, part.sy ?? 1, part.sz ?? 1);
    matrix.compose(pos, quat, scale);
    const g = tinted(part.geo.clone(), part.color);
    g.applyMatrix4(matrix);
    built.push(g);
    part.geo.dispose();
  }
  const merged = mergeGeometries(built, false) ?? built[0];
  for (const g of built) if (g !== merged) g.dispose();
  return merged;
}

function buildCowGeometry(coat: 'chestnut' | 'dairy' = 'chestnut'): THREE.BufferGeometry {
  const chestnut = coat === 'chestnut';
  // Warm chestnut-brown (#7c4a27) or classic black-and-white dairy (#1e293b + white).
  const hide = chestnut ? 0x7c4a27 : 0xf8fafc;
  const patch = chestnut ? 0x5c3418 : 0x1e293b;
  const horn = 0xe9dcc0;
  const snout = chestnut ? 0xc98d6e : 0xf1c5ba;
  return mergeParts([
    // Faceted barrel body, chest and shoulder hump.
    { geo: new THREE.IcosahedronGeometry(0.6, 1), color: hide, y: 0.94, z: -0.05, sx: 0.98, sy: 0.86, sz: 1.4 },
    { geo: new THREE.IcosahedronGeometry(0.48, 0), color: hide, y: 1.0, z: 0.58, sx: 1.02, sy: 0.96, sz: 0.95 },
    { geo: new THREE.IcosahedronGeometry(0.34, 0), color: hide, y: 1.36, z: -0.16, sx: 1.0, sy: 0.62, sz: 1.1 },
    // Dark hide patches hugging the back, shoulder and flanks.
    { geo: new THREE.IcosahedronGeometry(0.27, 0), color: patch, x: 0.33, y: 1.34, z: -0.3, sx: 0.78, sy: 0.36, sz: 1.0 },
    { geo: new THREE.IcosahedronGeometry(0.24, 0), color: patch, x: -0.3, y: 1.37, z: 0.3, sx: 0.8, sy: 0.36, sz: 0.85 },
    { geo: new THREE.IcosahedronGeometry(0.25, 0), color: patch, x: 0.555, y: 1.02, z: 0.18, sx: 0.26, sy: 0.86, sz: 1.0 },
    { geo: new THREE.IcosahedronGeometry(0.25, 0), color: patch, x: -0.55, y: 0.98, z: -0.36, sx: 0.26, sy: 0.86, sz: 0.95 },
    // Udder under the rear belly with teats (tail is an animated instanced pivot).
    { geo: new THREE.IcosahedronGeometry(0.2, 0), color: snout, y: 0.49, z: -0.25, sx: 1.0, sy: 0.75, sz: 1.25 },
    { geo: new THREE.ConeGeometry(0.035, 0.11, 5), color: snout, x: 0.08, y: 0.36, z: -0.2 },
    { geo: new THREE.ConeGeometry(0.035, 0.11, 5), color: snout, x: -0.08, y: 0.36, z: -0.3 },
    // Neck, faceted head and six-sided muzzle.
    { geo: new THREE.CylinderGeometry(0.27, 0.34, 0.56, 8), color: hide, y: 1.17, z: 0.84, rx: 0.6 },
    { geo: new THREE.IcosahedronGeometry(0.32, 0), color: hide, y: 1.31, z: 1.18, sx: 0.95, sy: 0.9, sz: 1.12 },
    { geo: new THREE.CylinderGeometry(0.185, 0.24, 0.28, 6), color: snout, y: 1.16, z: 1.46, rx: Math.PI / 2 - 0.12 },
    { geo: new THREE.OctahedronGeometry(0.035, 0), color: 0x3a2622, x: 0.09, y: 1.17, z: 1.6, sz: 0.6 },
    { geo: new THREE.OctahedronGeometry(0.035, 0), color: 0x3a2622, x: -0.09, y: 1.17, z: 1.6, sz: 0.6 },
    // Eyes.
    { geo: new THREE.OctahedronGeometry(0.055, 0), color: 0x1c1714, x: 0.19, y: 1.38, z: 1.385, sx: 1, sy: 0.9, sz: 0.6 },
    { geo: new THREE.OctahedronGeometry(0.055, 0), color: 0x1c1714, x: -0.19, y: 1.38, z: 1.385, sx: 1, sy: 0.9, sz: 0.6 },
    // Faceted ears with pink inner ear and a tuft of forelock.
    { geo: new THREE.IcosahedronGeometry(0.12, 0), color: hide, x: 0.35, y: 1.41, z: 1.09, sx: 1.25, sy: 0.5, sz: 0.75, rz: -0.45 },
    { geo: new THREE.IcosahedronGeometry(0.075, 0), color: snout, x: 0.385, y: 1.39, z: 1.15, sx: 1.0, sy: 0.45, sz: 0.75, rz: -0.45 },
    { geo: new THREE.IcosahedronGeometry(0.12, 0), color: hide, x: -0.35, y: 1.41, z: 1.09, sx: 1.25, sy: 0.5, sz: 0.75, rz: 0.45 },
    { geo: new THREE.IcosahedronGeometry(0.075, 0), color: snout, x: -0.385, y: 1.39, z: 1.15, sx: 1.0, sy: 0.45, sz: 0.75, rz: 0.45 },
    { geo: new THREE.IcosahedronGeometry(0.13, 0), color: hide, y: 1.54, z: 1.13, sx: 0.95, sy: 0.55, sz: 0.75 },
    // Two-part curved horns sweeping out and then up.
    { geo: new THREE.CylinderGeometry(0.045, 0.065, 0.22, 5), color: horn, x: 0.25, y: 1.56, z: 1.14, rz: -0.95, rx: -0.15 },
    { geo: new THREE.ConeGeometry(0.045, 0.26, 5), color: horn, x: 0.42, y: 1.67, z: 1.11, rz: 0.35, rx: -0.22 },
    { geo: new THREE.CylinderGeometry(0.045, 0.065, 0.22, 5), color: horn, x: -0.25, y: 1.56, z: 1.14, rz: 0.95, rx: -0.15 },
    { geo: new THREE.ConeGeometry(0.045, 0.26, 5), color: horn, x: -0.42, y: 1.67, z: 1.11, rz: -0.35, rx: -0.22 },
  ]);
}

/** Cow tail pivot at the rump; swings with a swishing motion. */
function buildCowTailGeometry(coat: 'chestnut' | 'dairy' = 'chestnut'): THREE.BufferGeometry {
  const chestnut = coat === 'chestnut';
  const base = chestnut ? 0x5c3418 : 0xf8fafc;
  const tuft = chestnut ? 0x3a2c22 : 0x1e293b;
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.05, 0.032, 0.56, 6), color: base, y: -0.28, rx: 0.18 },
    { geo: new THREE.IcosahedronGeometry(0.115, 0), color: base, y: -0.58, z: -0.1 },
    { geo: new THREE.ConeGeometry(0.085, 0.2, 5), color: tuft, y: -0.7, z: -0.13, rx: 0.2 },
  ]);
}

function buildChickenGeometry(plumage: 'white' | 'russet' = 'white'): THREE.BufferGeometry {
  const russet = plumage === 'russet';
  // Crisp farm-white (#f8fafc) or warm russet-brown (#9a5b32), both with a red comb.
  const feather = russet ? 0x9a5b32 : 0xf8fafc;
  const wing = russet ? 0x7d4725 : 0xe2e8f0;
  const beak = 0xf0a43a;
  const comb = 0xdc2626;
  return mergeParts([
    // Plump faceted body and puffed breast.
    { geo: new THREE.IcosahedronGeometry(0.35, 1), color: feather, y: 0.42, sx: 0.92, sy: 0.9, sz: 1.25 },
    { geo: new THREE.IcosahedronGeometry(0.22, 0), color: feather, y: 0.47, z: 0.22, sx: 0.95, sy: 0.95, sz: 0.9 },
    // Layered wing pair: faceted shoulder and trailing feather cones.
    { geo: new THREE.IcosahedronGeometry(0.22, 0), color: wing, x: 0.31, y: 0.45, z: -0.02, sx: 0.3, sy: 0.95, sz: 1.3, rz: 0.2 },
    { geo: new THREE.ConeGeometry(0.07, 0.24, 4), color: wing, x: 0.34, y: 0.36, z: -0.2, rx: -1.0, rz: 0.3 },
    { geo: new THREE.ConeGeometry(0.06, 0.2, 4), color: feather, x: 0.35, y: 0.4, z: -0.26, rx: -1.05, rz: 0.45 },
    { geo: new THREE.IcosahedronGeometry(0.22, 0), color: wing, x: -0.31, y: 0.45, z: -0.02, sx: 0.3, sy: 0.95, sz: 1.3, rz: -0.2 },
    { geo: new THREE.ConeGeometry(0.07, 0.24, 4), color: wing, x: -0.34, y: 0.36, z: -0.2, rx: -1.0, rz: -0.3 },
    { geo: new THREE.ConeGeometry(0.06, 0.2, 4), color: feather, x: -0.35, y: 0.4, z: -0.26, rx: -1.05, rz: -0.45 },
    // Fanned tail feathers.
    { geo: new THREE.ConeGeometry(0.16, 0.42, 5), color: wing, y: 0.64, z: -0.46, rx: -0.85 },
    { geo: new THREE.ConeGeometry(0.08, 0.34, 4), color: feather, y: 0.72, z: -0.44, rx: -1.05, rz: 0.42 },
    { geo: new THREE.ConeGeometry(0.08, 0.34, 4), color: feather, y: 0.72, z: -0.44, rx: -1.05, rz: -0.42 },
    { geo: new THREE.ConeGeometry(0.07, 0.26, 4), color: wing, y: 0.56, z: -0.5, rx: -0.6 },
    // Tapered neck, faceted head, three-lobe red comb, beak, wattle and eyes.
    { geo: new THREE.CylinderGeometry(0.115, 0.165, 0.26, 6), color: feather, y: 0.63, z: 0.25, rx: 0.35 },
    { geo: new THREE.IcosahedronGeometry(0.17, 1), color: feather, y: 0.84, z: 0.35 },
    { geo: new THREE.IcosahedronGeometry(0.07, 0), color: comb, y: 1.02, z: 0.44 },
    { geo: new THREE.IcosahedronGeometry(0.08, 0), color: comb, y: 1.07, z: 0.34 },
    { geo: new THREE.IcosahedronGeometry(0.075, 0), color: comb, y: 1.02, z: 0.23 },
    { geo: new THREE.ConeGeometry(0.075, 0.22, 4), color: beak, y: 0.83, z: 0.57, rx: Math.PI / 2 },
    { geo: new THREE.ConeGeometry(0.05, 0.12, 4), color: beak, y: 0.78, z: 0.54, rx: Math.PI / 2 + 0.35 },
    { geo: new THREE.IcosahedronGeometry(0.055, 0), color: comb, y: 0.69, z: 0.51 },
    { geo: new THREE.OctahedronGeometry(0.033, 0), color: 0x1b1512, x: 0.115, y: 0.89, z: 0.47, sz: 0.6 },
    { geo: new THREE.OctahedronGeometry(0.033, 0), color: 0x1b1512, x: -0.115, y: 0.89, z: 0.47, sz: 0.6 },
    // Legs are separate instanced pivots so they can swing while walking.
  ]);
}

/** Single cow leg pivoting at the hip (origin at the top of the leg). */
function buildCowLegGeometry(coat: 'chestnut' | 'dairy' = 'chestnut'): THREE.BufferGeometry {
  const chestnut = coat === 'chestnut';
  const hide = chestnut ? 0x6e4122 : 0xf8fafc;
  const lower = chestnut ? 0x5c3418 : 0xe2e8f0;
  const hoof = chestnut ? 0x2c2320 : 0x1e293b;
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.12, 0.09, 0.4, 6), color: hide, y: -0.2 },
    { geo: new THREE.IcosahedronGeometry(0.095, 0), color: hide, y: -0.4, z: 0.01 },
    { geo: new THREE.CylinderGeometry(0.08, 0.062, 0.22, 6), color: lower, y: -0.52, z: 0.005 },
    { geo: new THREE.CylinderGeometry(0.092, 0.105, 0.12, 6), color: hoof, y: -0.605, z: 0.02 },
  ]);
}

/** Single chicken leg and three-toed foot pivoting at the hip. */
function buildChickenLegGeometry(): THREE.BufferGeometry {
  const leg = 0xe7a03c;
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.028, 0.036, 0.16, 5), color: leg, y: -0.08 },
    { geo: new THREE.IcosahedronGeometry(0.036, 0), color: leg, y: -0.16, z: 0.008 },
    { geo: new THREE.CylinderGeometry(0.022, 0.028, 0.12, 5), color: leg, y: -0.215 },
    // Three forward toes and a rear spur.
    { geo: new THREE.ConeGeometry(0.028, 0.16, 4), color: leg, y: -0.27, z: 0.085, rx: Math.PI / 2 },
    { geo: new THREE.ConeGeometry(0.024, 0.13, 4), color: leg, x: 0.055, y: -0.27, z: 0.045, rx: Math.PI / 2, ry: 0.6 },
    { geo: new THREE.ConeGeometry(0.024, 0.13, 4), color: leg, x: -0.055, y: -0.27, z: 0.045, rx: Math.PI / 2, ry: -0.6 },
    { geo: new THREE.ConeGeometry(0.022, 0.09, 4), color: leg, y: -0.27, z: -0.05, rx: Math.PI / 2, ry: Math.PI },
  ]);
}

const COW_LEG_PIVOTS = [
  { x: -0.36, z: 0.54, hipY: 0.66, sign: 1 }, // front-left
  { x: 0.36, z: 0.54, hipY: 0.66, sign: -1 }, // front-right
  { x: -0.36, z: -0.54, hipY: 0.66, sign: -1 }, // back-left
  { x: 0.36, z: -0.54, hipY: 0.66, sign: 1 }, // back-right
];
const CHICKEN_LEG_PIVOTS = [
  { x: -0.12, z: 0.02, hipY: 0.29, sign: 1 },
  { x: 0.12, z: 0.02, hipY: 0.29, sign: -1 },
];

/** Instanced low-poly cows and chickens roaming inside the fenced pasture. */
export class LivestockHerd {
  readonly group = new THREE.Group();
  readonly animals: LivestockAnimal[] = [];
  private readonly cowMesh: THREE.InstancedMesh;
  private readonly cowDairyMesh: THREE.InstancedMesh;
  private readonly chickenMesh: THREE.InstancedMesh;
  private readonly chickenRussetMesh: THREE.InstancedMesh;
  private readonly cowLegMesh: THREE.InstancedMesh;
  private readonly cowDairyLegMesh: THREE.InstancedMesh;
  private readonly cowTailMesh: THREE.InstancedMesh;
  private readonly cowDairyTailMesh: THREE.InstancedMesh;
  private readonly chickenLegMesh: THREE.InstancedMesh;
  private readonly instancedMeshes: THREE.InstancedMesh[] = [];
  /** Real rigged Quaternius cows and chickens (one actor each); empty when unavailable. */
  private readonly cowActors: Array<GltfActor | null> = [];
  private readonly chickenActors: Array<GltfActor | null> = [];
  private readonly dummy = new THREE.Object3D();
  private readonly legDummy = new THREE.Object3D();
  private readonly legMatrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly cows: LivestockAnimal[] = [];
  private readonly chickens: LivestockAnimal[] = [];
  private readonly minX = PASTURE.x - PASTURE.halfW + 2.1;
  private readonly maxX = PASTURE.x + PASTURE.halfW - 2.1;
  private readonly minZ = PASTURE.z - PASTURE.halfD + 2.1;
  private readonly maxZ = PASTURE_SOUTH_Z - 2.1;
  private readonly centerZ = (this.minZ + this.maxZ) / 2;
  /** Inner wandering bounds for the 5 interactive meadow cows. */
  private readonly meadowMinX = FRONTIER_COW_PASTURE.x - FRONTIER_COW_PASTURE.halfW + 2.4;
  private readonly meadowMaxX = FRONTIER_COW_PASTURE.x + FRONTIER_COW_PASTURE.halfW - 2.4;
  private readonly meadowMinZ = FRONTIER_COW_PASTURE.z - FRONTIER_COW_PASTURE.halfD + 2.4;
  private readonly meadowMaxZ = FRONTIER_COW_PASTURE.z + FRONTIER_COW_PASTURE.halfD - 2.4;

  constructor() {
    this.group.name = 'LivestockPasture';
    this.group.visible = false;
    const rng = mulberry32(0x51a7c0de);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const cowGeo = buildCowGeometry('chestnut');
    const cowDairyGeo = buildCowGeometry('dairy');
    const chickenGeo = buildChickenGeometry('white');
    const chickenRussetGeo = buildChickenGeometry('russet');
    const cowLegGeo = buildCowLegGeometry('chestnut');
    const cowDairyLegGeo = buildCowLegGeometry('dairy');
    const cowTailGeo = buildCowTailGeometry('chestnut');
    const cowDairyTailGeo = buildCowTailGeometry('dairy');
    const chickenLegGeo = buildChickenLegGeometry();
    const pastureCowCount = 5;
    const meadowCowCount = 5;
    const cowCount = pastureCowCount + meadowCowCount;
    const chickenCount = 8;
    this.cowMesh = new THREE.InstancedMesh(cowGeo, mat, cowCount);
    this.cowDairyMesh = new THREE.InstancedMesh(cowDairyGeo, mat, cowCount);
    this.chickenMesh = new THREE.InstancedMesh(chickenGeo, mat, chickenCount);
    this.chickenRussetMesh = new THREE.InstancedMesh(chickenRussetGeo, mat, chickenCount);
    this.cowLegMesh = new THREE.InstancedMesh(cowLegGeo, mat, cowCount * COW_LEG_PIVOTS.length);
    this.cowDairyLegMesh = new THREE.InstancedMesh(cowDairyLegGeo, mat, cowCount * COW_LEG_PIVOTS.length);
    this.cowTailMesh = new THREE.InstancedMesh(cowTailGeo, mat, cowCount);
    this.cowDairyTailMesh = new THREE.InstancedMesh(cowDairyTailGeo, mat, cowCount);
    this.chickenLegMesh = new THREE.InstancedMesh(chickenLegGeo, mat, chickenCount * CHICKEN_LEG_PIVOTS.length);
    this.instancedMeshes.push(
      this.cowMesh,
      this.cowDairyMesh,
      this.chickenMesh,
      this.chickenRussetMesh,
      this.cowLegMesh,
      this.cowDairyLegMesh,
      this.cowTailMesh,
      this.cowDairyTailMesh,
      this.chickenLegMesh,
    );
    for (const mesh of this.instancedMeshes) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.count = 0;
      this.group.add(mesh);
    }

    const pickSpot = (marginX: number, marginZ: number): { x: number; z: number } => {
      for (let attempt = 0; attempt < 30; attempt++) {
        const x = PASTURE.x + (rng() * 2 - 1) * (PASTURE.halfW - marginX);
        const z = this.centerZ + (rng() * 2 - 1) * ((PASTURE_SOUTH_Z - PASTURE.z) / 2 - marginZ);
        // Keep the south gate lane open and never spawn an animal in or near water.
        if (Math.abs(x - PASTURE.x) < 3.2 && z > PASTURE_SOUTH_Z - 3.6) continue;
        if (distanceToWater(x, z) < ANIMAL_WATER_CLEARANCE) {
          const dry = nearestDryLand(x, z, ANIMAL_WATER_CLEARANCE, this.minX, this.maxX, this.minZ, this.maxZ);
          if (distanceToWater(dry.x, dry.z) >= ANIMAL_WATER_CLEARANCE) return dry;
          continue;
        }
        return { x, z };
      }
      return { x: PASTURE.x, z: PASTURE.z };
    };
    const cowSlots: Array<[number, number]> = [[-0.55, -0.45], [0.5, -0.48], [-0.55, 0.42], [0.5, 0.42], [0.0, -0.05]];
    const chickenSlots: Array<[number, number]> = [[-0.8, 0.0], [0.78, 0.05], [-0.72, -0.68], [0.05, -0.82], [0.68, -0.68], [-0.48, 0.78], [0.42, 0.78], [0.0, 0.36]];
    const coatCounts: Record<'cow' | 'chicken', [number, number]> = { cow: [0, 0], chicken: [0, 0] };
    const addAnimal = (kind: LivestockKind, index: number): LivestockAnimal => {
      const isCow = kind === 'cow';
      // Alternate coats so the herd shows both variants side by side.
      const coat = index % 2;
      const coatSlot = coatCounts[isCow ? 'cow' : 'chicken'][coat]++;
      const marginX = isCow ? 2.6 : 1.8;
      const marginZ = isCow ? 2.5 : 1.7;
      // Stratified jittered slots spread the herd across the whole pasture.
      const slots = isCow ? cowSlots : chickenSlots;
      const slot = slots[index % slots.length];
      const spanX = PASTURE.halfW - marginX;
      const spanZ = (PASTURE_SOUTH_Z - PASTURE.z) / 2 - marginZ;
      let spot = pickSpot(marginX, marginZ);
      if (slot) {
        spot.x = PASTURE.x + slot[0] * spanX + (rng() - 0.5) * 1.8;
        spot.z = this.centerZ + slot[1] * spanZ + (rng() - 0.5) * 1.4;
      }
      if (distanceToWater(spot.x, spot.z) < ANIMAL_WATER_CLEARANCE) {
        spot = nearestDryLand(spot.x, spot.z, ANIMAL_WATER_CLEARANCE, this.minX, this.maxX, this.minZ, this.maxZ);
      }
      const animal: LivestockAnimal = {
        id: `${kind}-${index + 1}`,
        kind,
        name: isCow ? 'Cow' : 'Chicken',
        x: spot.x,
        z: spot.z,
        homeX: spot.x,
        homeZ: spot.z,
        yaw: rng() * Math.PI * 2,
        targetX: spot.x,
        targetZ: spot.z,
        wait: rng() * 2.2,
        // Calm pasture wandering is a slow ~1.2 u/s walk; cows and sheep use Walk
        // at timeScale 0.75, while chickens scurry at a matching slow pace.
        speed: (isCow ? 1.2 : 1.0) * (0.9 + rng() * 0.2),
        runSpeed: isCow ? 3.3 : 2.6,
        startled: 0,
        threatX: spot.x,
        threatZ: spot.z,
        vx: 0,
        vz: 0,
        hp: isCow ? 10 : 5,
        maxHp: isCow ? 10 : 5,
        alive: true,
        respawn: 0,
        flash: 0,
        phase: rng() * Math.PI * 2,
        walkPhase: rng() * Math.PI * 2,
        stride: 0,
        scale: isCow ? 1.0 + rng() * 0.12 : 0.95 + rng() * 0.18,
        height: isCow ? 1.65 : 1.05,
        radius: isCow ? 0.8 : 0.38,
        coat,
        coatSlot,
        bounds: isCow
          ? { minX: this.minX, maxX: this.maxX, minZ: this.minZ, maxZ: this.maxZ }
          : { minX: this.minX, maxX: this.maxX, minZ: this.minZ, maxZ: this.maxZ },
      };
      this.animals.push(animal);
      if (isCow) this.cows.push(animal);
      else this.chickens.push(animal);
      return animal;
    };
    for (let i = 0; i < pastureCowCount; i++) addAnimal('cow', i);
    for (let i = 0; i < chickenCount; i++) addAnimal('chicken', i);

    // Five real combat-targetable cows inside the South-West Meadow pen
    // (mix of chestnut-brown and black-and-white dairy coats).
    const meadowSpots: Array<[number, number, number]> = [
      [-4.4, 2.2, 0],
      [-1.8, 4.2, 1],
      [1.6, 0.9, 0],
      [4.4, 3.8, 1],
      [-3.0, -1.8, 0],
    ];
    for (let i = 0; i < meadowCowCount; i++) {
      const [lx, lz, coat] = meadowSpots[i];
      const x = FRONTIER_COW_PASTURE.x + lx;
      const z = FRONTIER_COW_PASTURE.z + lz;
      const coatSlot = coatCounts.cow[coat]++;
      const animal: LivestockAnimal = {
        id: `meadow-cow-${i + 1}`,
        kind: 'cow',
        name: 'Cow',
        x,
        z,
        homeX: x,
        homeZ: z,
        yaw: rng() * Math.PI * 2,
        targetX: x,
        targetZ: z,
        wait: rng() * 2.2,
        speed: 1.2 * (0.9 + rng() * 0.2),
        runSpeed: 3.3,
        startled: 0,
        threatX: x,
        threatZ: z,
        vx: 0,
        vz: 0,
        hp: 10,
        maxHp: 10,
        alive: true,
        respawn: 0,
        flash: 0,
        phase: rng() * Math.PI * 2,
        walkPhase: rng() * Math.PI * 2,
        stride: 0,
        scale: 1.0 + rng() * 0.12,
        height: 1.65,
        radius: 0.8,
        coat,
        coatSlot,
        bounds: {
          minX: this.meadowMinX,
          maxX: this.meadowMaxX,
          minZ: this.meadowMinZ,
          maxZ: this.meadowMaxZ,
        },
      };
      this.animals.push(animal);
      this.cows.push(animal);
    }
    this.cowMesh.count = coatCounts.cow[0];
    this.cowDairyMesh.count = coatCounts.cow[1];
    this.chickenMesh.count = coatCounts.chicken[0];
    this.chickenRussetMesh.count = coatCounts.chicken[1];
    this.cowLegMesh.count = coatCounts.cow[0] * COW_LEG_PIVOTS.length;
    this.cowDairyLegMesh.count = coatCounts.cow[1] * COW_LEG_PIVOTS.length;
    this.cowTailMesh.count = coatCounts.cow[0];
    this.cowDairyTailMesh.count = coatCounts.cow[1];
    this.chickenLegMesh.count = this.chickens.length * CHICKEN_LEG_PIVOTS.length;
    for (const mesh of this.instancedMeshes) {
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, this.color.setHex(0xffffff));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.attachGltfLivestock();
  }

  /**
   * Recolours a rigged Quaternius cow into a chestnut or black-and-white dairy coat.
   * The merged rig bakes its palette into vertex colours, so each cow clones its
   * geometry and remaps those baked colours role by role.
   */
  private applyCowCoat(actor: GltfActor, coat: number): void {
    const dairy = coat === 1;
    // Warm chestnut-brown (#7c4a27) or classic black-and-white dairy (#1e293b + white).
    const main = new THREE.Color(dairy ? 0x1e293b : 0x7c4a27);
    const light = new THREE.Color(dairy ? 0xf8fafc : 0xa9713f);
    const hooves = new THREE.Color(dairy ? 0x111827 : 0x3a2c22);
    const muzzle = new THREE.Color(dairy ? 0xf1c5ba : 0xc98d6e);
    const horns = new THREE.Color(dairy ? 0xe5dcc0 : 0xe9dcc0);
    // Original linear palette baked from the Quaternius Cow.gltf materials.
    const srcMain = [0.23955, 0.10864, 0.02715] as const;
    const srcLight = [0.47699, 0.39906, 0.29124] as const;
    const srcHooves = [0.17335, 0.0989, 0.03106] as const;
    const srcMuzzle = [0.42922, 0.1783, 0.08114] as const;
    const srcHorns = [0.41093, 0.35644, 0.17647] as const;
    const near = (r: number, g: number, b: number, src: readonly [number, number, number]): boolean =>
      Math.abs(r - src[0]) < 0.035 && Math.abs(g - src[1]) < 0.035 && Math.abs(b - src[2]) < 0.035;
    // Keep the material white so the new coat colours are not multiplied dark.
    for (const material of actor.materials) material.color.setHex(0xffffff);
    actor.model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = mesh.geometry as THREE.BufferGeometry;
      const colors = source.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (!colors) return;
      // Clone per cow so each animal keeps its own coat while sharing the rig.
      const geometry = source.clone();
      const attr = geometry.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const r = attr.getX(i);
        const g = attr.getY(i);
        const b = attr.getZ(i);
        let target: THREE.Color | null = null;
        if (near(r, g, b, srcMain)) target = main;
        else if (near(r, g, b, srcLight)) target = light;
        else if (near(r, g, b, srcHooves)) target = hooves;
        else if (near(r, g, b, srcMuzzle)) target = muzzle;
        else if (near(r, g, b, srcHorns)) target = horns;
        if (target) attr.setXYZ(i, target.r, target.g, target.b);
      }
      attr.needsUpdate = true;
      mesh.geometry = geometry;
    });
  }

  /**
   * Clones the animated Quaternius Cow and Chicken rigs onto every animal in
   * the herd. The procedural InstancedMesh batches stay as the fallback and
   * are hidden only when the real models loaded.
   */
  private attachGltfLivestock(): void {
    if (hasGltf('cow')) {
      let attached = 0;
      this.cows.forEach((animal, index) => {
        try {
          const actor = new GltfActor('cow', { height: 1.5, name: `CowGltf-${animal.id}` });
          this.applyCowCoat(actor, animal.coat === 1 ? 1 : 0);
          actor.group.scale.setScalar(animal.scale);
          actor.group.position.set(animal.x, 0, animal.z);
          actor.group.rotation.y = animal.yaw;
          actor.play('idle', { fade: 0, restart: true });
          this.group.add(actor.group);
          this.cowActors[index] = actor;
          attached += 1;
        } catch {
          this.cowActors[index] = null;
        }
      });
      if (attached > 0) {
        this.cowMesh.visible = false;
        this.cowDairyMesh.visible = false;
        this.cowLegMesh.visible = false;
        this.cowDairyLegMesh.visible = false;
        this.cowTailMesh.visible = false;
        this.cowDairyTailMesh.visible = false;
      }
    }
    // Farm chickens ALWAYS use the procedural legged Hen/Chicken rig below.
    // Never load the cartoon Blob/Chicken.gltf asset for any farm animal.
    this.chickenMesh.visible = true;
    this.chickenLegMesh.visible = true;
  }

  /** Bounds for the pen this animal lives in (central pasture by default). */
  private boundsFor(animal: LivestockAnimal): { minX: number; maxX: number; minZ: number; maxZ: number } {
    return animal.bounds ?? { minX: this.minX, maxX: this.maxX, minZ: this.minZ, maxZ: this.maxZ };
  }

  private pickTarget(animal: LivestockAnimal, rng: () => number): void {
    const area = this.boundsFor(animal);
    for (let attempt = 0; attempt < 6; attempt++) {
      const tx = area.minX + rng() * (area.maxX - area.minX);
      const tz = area.minZ + rng() * (area.maxZ - area.minZ);
      if (isWaterAt(tx, tz, ANIMAL_WATER_CLEARANCE)) continue;
      animal.targetX = tx;
      animal.targetZ = tz;
      return;
    }
    animal.targetX = animal.homeX;
    animal.targetZ = animal.homeZ;
  }

  update(
    dt: number,
    time: number,
    playerX: number,
    playerZ: number,
    stepCreature?: CreatureStepper,
  ): void {
    // Only animate the herd when any animal (central pasture or meadow pen)
    // is within 40 units of the hero; skip it completely beyond that.
    const near = this.animals.some((animal) => {
      const dxp = animal.x - playerX;
      const dzp = animal.z - playerZ;
      return dxp * dxp + dzp * dzp < 40 * 40;
    });
    if (this.group.visible !== near) this.group.visible = near;
    if (!near) return;

    // Clamp frame delta for stable 144 FPS motion and hitches. The world tick can
    // hand us a 150 ms step; split it into <=0.05 s substeps so motion speed stays
    // correct while every per-frame update remains clamped.
    const raw = Math.min(Math.max(dt, 0), 0.25);
    if (raw > 0.0501) {
      const count = Math.ceil(raw / 0.05);
      const sub = raw / count;
      for (let i = 0; i < count; i++) this.update(sub, time - raw + sub * (i + 1), playerX, playerZ, stepCreature);
      return;
    }
    const step = raw;
    for (const animal of this.animals) {
      const area = this.boundsFor(animal);
      const clampX = (value: number): number => Math.min(area.maxX, Math.max(area.minX, value));
      const clampZ = (value: number): number => Math.min(area.maxZ, Math.max(area.minZ, value));
      let desiredVx = 0;
      let desiredVz = 0;
      if (!animal.alive) {
        animal.respawn -= step;
        animal.vx = 0;
        animal.vz = 0;
        if (animal.respawn <= 0) {
          animal.alive = true;
          animal.hp = animal.maxHp;
          animal.x = clampX(animal.homeX);
          animal.z = clampZ(animal.homeZ);
          animal.wait = 1;
          animal.targetX = animal.homeX;
          animal.targetZ = animal.homeZ;
          animal.flash = 0;
          animal.stride = 0;
          animal.startled = 0;
          animal.walkPhase = animal.phase;
        }
      } else {
        if (animal.flash > 0) animal.flash = Math.max(0, animal.flash - step);
        if (animal.startled > 0) {
          // Startled/fleeing: run directly away from the threat, still fenced in.
          animal.startled = Math.max(0, animal.startled - step);
          animal.wait = 0;
          let fx = animal.x - animal.threatX;
          let fz = animal.z - animal.threatZ;
          const fl = Math.hypot(fx, fz);
          if (fl > 0.001) {
            fx /= fl;
            fz /= fl;
          } else {
            fx = Math.sin(animal.yaw);
            fz = Math.cos(animal.yaw);
          }
          const tryFlee = (dirX: number, dirZ: number): { x: number; z: number; d: number } => {
            const tx = clampX(animal.x + dirX * 7);
            const tz = clampZ(animal.z + dirZ * 7);
            return { x: tx, z: tz, d: Math.hypot(tx - animal.x, tz - animal.z) };
          };
          // If a fence blocks the direct escape, slide along the nearest open side.
          let flee = tryFlee(fx, fz);
          if (flee.d < 1.0) {
            const left = tryFlee(-fz, fx);
            const right = tryFlee(fz, -fx);
            if (left.d > flee.d) flee = left;
            if (right.d > flee.d) flee = right;
          }
          animal.targetX = flee.x;
          animal.targetZ = flee.z;
          if (flee.d > 0.05) {
            desiredVx = ((flee.x - animal.x) / flee.d) * animal.runSpeed;
            desiredVz = ((flee.z - animal.z) / flee.d) * animal.runSpeed;
          }
        } else if (animal.wait > 0) {
          animal.wait -= step;
        } else {
          const dx = animal.targetX - animal.x;
          const dz = animal.targetZ - animal.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.3) {
            // Deterministic-ish wandering from position + time; no global RNG churn.
            const seed = Math.sin(time * 1.7 + animal.phase * 13.1 + animal.homeX * 3.3) * 43758.5453;
            const r = seed - Math.floor(seed);
            animal.targetX = area.minX + r * (area.maxX - area.minX);
            animal.targetZ = area.minZ + ((r * 7.13) % 1) * (area.maxZ - area.minZ);
            // Rarely, return toward home so the herd stays spread out.
            if (r > 0.78) {
              animal.targetX = clampX(animal.homeX);
              animal.targetZ = clampZ(animal.homeZ);
            }
            animal.wait = 1.4 + r * 3.4;
          } else {
            // Calm wander speed (~1.2 u/s for cows/sheep) with smooth steering.
            desiredVx = (dx / dist) * animal.speed;
            desiredVz = (dz / dist) * animal.speed;
          }
        }
      }
      // Frame-rate-independent velocity integration with a clamped delta.
      const response = 1 - Math.exp(-(animal.startled > 0 ? 10 : 5) * step);
      animal.vx += (desiredVx - animal.vx) * response;
      animal.vz += (desiredVz - animal.vz) * response;
      if (Math.abs(animal.vx) < 0.015) animal.vx = 0;
      if (Math.abs(animal.vz) < 0.015) animal.vz = 0;
      const nextX = clampX(animal.x + animal.vx * step);
      const nextZ = clampZ(animal.z + animal.vz * step);
      // Look-ahead: never walk into water (or within 2.2 units of it) or through the fence.
      const moveLen = Math.hypot(animal.vx, animal.vz);
      const moveDirX = moveLen > 0.0001 ? animal.vx / moveLen : 0;
      const moveDirZ = moveLen > 0.0001 ? animal.vz / moveLen : 0;
      let stepped = false;
      if (animal.alive && moveLen > 0.0001) {
        const probes = [0, 0.55, -0.55, 1.05, -1.05, 1.6, -1.6, 2.3, -2.3, Math.PI];
        const stepDist = moveLen * step;
        for (const offset of probes) {
          const cos = Math.cos(offset);
          const sin = Math.sin(offset);
          const dirX = moveDirX * cos - moveDirZ * sin;
          const dirZ = moveDirX * sin + moveDirZ * cos;
          let cx: number;
          let cz: number;
          let outX = dirX;
          let outZ = dirZ;
          if (stepCreature) {
            // Shared player collider solver + ±75° obstacle-avoidance probe (1.8u forward).
            const res = stepCreature(animal.x, animal.z, 0.65, dirX, dirZ, stepDist);
            if (res.blocked) continue;
            cx = clampX(res.x);
            cz = clampZ(res.z);
            outX = res.dirX;
            outZ = res.dirZ;
          } else {
            cx = clampX(animal.x + dirX * stepDist);
            cz = clampZ(animal.z + dirZ * stepDist);
          }
          if (isWaterAt(cx, cz, ANIMAL_WATER_CLEARANCE)) continue;
          if (probeWaterAhead(cx, cz, outX, outZ, ANIMAL_WATER_CLEARANCE)) continue;
          animal.x = cx;
          animal.z = cz;
          animal.vx = outX * moveLen;
          animal.vz = outZ * moveLen;
          stepped = true;
          break;
        }
        if (!stepped) {
          animal.vx = 0;
          animal.vz = 0;
          animal.wait = 1.2 + (animal.phase % 1.2);
          animal.targetX = animal.homeX;
          animal.targetZ = animal.homeZ;
        }
      } else if (animal.alive) {
        animal.x = nextX;
        animal.z = nextZ;
      }
      // Push every living animal cleanly outside solid building/wall/fence/rock/tree colliders each frame.
      if (animal.alive && stepCreature) {
        const settled = stepCreature(animal.x, animal.z, 0.65, 0, 0, 0);
        animal.x = clampX(settled.x);
        animal.z = clampZ(settled.z);
      }
      // Immediate dry-bank push whenever any animal overlaps or gets too close to water.
      if (animal.alive && distanceToWater(animal.x, animal.z) < 3.5) {
        const dry = nearestDryLand(animal.x, animal.z, ANIMAL_WATER_CLEARANCE, area.minX, area.maxX, area.minZ, area.maxZ);
        animal.x = dry.x;
        animal.z = dry.z;
        animal.vx = 0;
        animal.vz = 0;
        animal.targetX = dry.x;
        animal.targetZ = dry.z;
        animal.wait = 0.8;
      }
      const planarSpeed = Math.hypot(animal.vx, animal.vz);
      const moving = planarSpeed > 0.08;
      if (moving) {
        const targetYaw = Math.atan2(animal.vx, animal.vz);
        const yawDelta = Math.atan2(Math.sin(targetYaw - animal.yaw), Math.cos(targetYaw - animal.yaw));
        animal.yaw += yawDelta * Math.min(1, step * (animal.startled > 0 ? 11 : 7));
      }
      if (moving) {
        animal.stride = Math.min(1, animal.stride + step * 8);
        const gait = animal.startled > 0 ? (animal.kind === 'cow' ? 10.5 : 15) : animal.kind === 'cow' ? 5.4 : 12;
        animal.walkPhase += step * gait;
      } else {
        animal.stride = Math.max(0, animal.stride - step * 5);
      }

      const isCow = animal.kind === 'cow';
      const coat = animal.coat === 1 ? 1 : 0;
      const list = isCow ? this.cows : this.chickens;
      const listIndex = list.indexOf(animal);
      if (listIndex < 0) continue;
      // Coat-coloured batch slot: cows (chestnut/dairy), chickens (white/russet).
      const index = animal.coatSlot ?? listIndex;
      const mesh = isCow
        ? (coat === 1 ? this.cowDairyMesh : this.cowMesh)
        : (coat === 1 ? this.chickenRussetMesh : this.chickenMesh);
      const legMesh = isCow
        ? (coat === 1 ? this.cowDairyLegMesh : this.cowLegMesh)
        : this.chickenLegMesh;
      const tailMesh = isCow ? (coat === 1 ? this.cowDairyTailMesh : this.cowTailMesh) : null;
      const legIndex = isCow ? index : listIndex;
      // Cows may use their rigged GLB; chickens always render the legged procedural rig.
      const actor = isCow ? this.cowActors[listIndex] : null;
      if (!animal.alive) {
        if (actor) {
          actor.group.visible = false;
          actor.play('die', { fade: 0.15 });
        }
        this.dummy.position.set(animal.x, -5, animal.z);
        this.dummy.rotation.set(0, animal.yaw, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix);
        const hiddenPivots = isCow ? COW_LEG_PIVOTS.length : CHICKEN_LEG_PIVOTS.length;
        for (let k = 0; k < hiddenPivots; k++) legMesh.setMatrixAt(legIndex * hiddenPivots + k, this.dummy.matrix);
        if (tailMesh) tailMesh.setMatrixAt(index, this.dummy.matrix);
        continue;
      }
      const hop = animal.kind === 'chicken' ? Math.abs(Math.sin(time * 6.5 + animal.phase)) * 0.07 : Math.abs(Math.sin(time * 3 + animal.phase)) * 0.015;
      const flashScale = animal.flash > 0 ? 1 + animal.flash * 0.6 : 1;
      if (actor) {
        actor.group.visible = true;
        actor.group.position.set(animal.x, hop, animal.z);
        actor.group.rotation.y = animal.yaw;
        if (animal.startled > 0) {
          // Startled/fleeing animals use the faster Gallop/Run clip.
          actor.play('run', { fade: 0.12, timeScale: 1.0 });
        } else if (moving) {
          // Calm wander uses Walk at timeScale 0.75 synced to ~1.2 u/s; never
          // Gallop/Run unless startled. If a rig lacks Walk, hold Idle instead.
          if (!actor.play('walk', { fade: 0.2, timeScale: 0.75 })) actor.play('idle', { fade: 0.2 });
        } else {
          actor.play('idle', { fade: 0.22 });
        }
        actor.setFlash(animal.flash > 0.1, 0xff9a86, 1.6);
      }
      this.dummy.position.set(animal.x, hop, animal.z);
      this.dummy.rotation.set(0, animal.yaw, animal.kind === 'chicken' ? Math.sin(time * 6.5 + animal.phase) * 0.05 : 0);
      this.dummy.scale.setScalar(animal.scale * flashScale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(index, this.dummy.matrix);
      this.color.setHex(animal.flash > 0 ? 0xff9a86 : 0xffffff);
      mesh.setColorAt(index, this.color);

      // Procedural leg swing: diagonal pairs alternate so cows walk and chickens scurry.
      const pivots = isCow ? COW_LEG_PIVOTS : CHICKEN_LEG_PIVOTS;
      const swing = Math.sin(animal.walkPhase) * (isCow ? 0.5 : 0.72) * animal.stride;
      for (let k = 0; k < pivots.length; k++) {
        const pivot = pivots[k];
        this.legDummy.position.set(pivot.x, pivot.hipY, pivot.z);
        this.legDummy.rotation.set(swing * pivot.sign, 0, 0);
        this.legDummy.scale.set(1, 1, 1);
        this.legDummy.updateMatrix();
        this.legMatrix.multiplyMatrices(this.dummy.matrix, this.legDummy.matrix);
        legMesh.setMatrixAt(legIndex * pivots.length + k, this.legMatrix);
        legMesh.setColorAt(legIndex * pivots.length + k, this.color);
      }

      // Cow tail pivots at the rump and swishes side to side, faster when walking.
      if (tailMesh) {
        const swish = Math.sin(time * 2.6 + animal.phase) * (0.32 + 0.22 * animal.stride);
        const lift = 0.16 + Math.sin(time * 1.9 + animal.phase * 1.7) * 0.12 + animal.stride * 0.22;
        this.legDummy.position.set(0, 1.06, -0.82);
        this.legDummy.rotation.set(lift, 0, swish);
        this.legDummy.scale.set(1, 1, 1);
        this.legDummy.updateMatrix();
        this.legMatrix.multiplyMatrices(this.dummy.matrix, this.legDummy.matrix);
        tailMesh.setMatrixAt(index, this.legMatrix);
        tailMesh.setColorAt(index, this.color);
      }
    }
    for (const mesh of this.instancedMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Applies one hit. Returns true when the animal dies. */
  takeHit(animal: LivestockAnimal, damage: number, dirX: number, dirZ: number): boolean {
    if (!animal.alive) return false;
    animal.hp = Math.max(0, animal.hp - damage);
    animal.flash = 0.22;
    const push = animal.kind === 'cow' ? 0.18 : 0.32;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    const area = this.boundsFor(animal);
    animal.x = Math.min(area.maxX, Math.max(area.minX, animal.x + nx * push));
    animal.z = Math.min(area.maxZ, Math.max(area.minZ, animal.z + nz * push));
    if (animal.hp <= 0) {
      animal.alive = false;
      animal.respawn = 14;
      animal.startled = 0;
      animal.vx = 0;
      animal.vz = 0;
      return true;
    }
    // A hit startles the animal into fleeing for a short time.
    animal.startled = 4.5;
    animal.threatX = animal.x - nx;
    animal.threatZ = animal.z - nz;
    animal.vx = nx * animal.runSpeed * 0.7;
    animal.vz = nz * animal.runSpeed * 0.7;
    animal.wait = 0;
    return false;
  }

  reset(): void {
    for (const animal of this.animals) {
      animal.alive = true;
      animal.hp = animal.maxHp;
      animal.x = animal.homeX;
      animal.z = animal.homeZ;
      animal.targetX = animal.homeX;
      animal.targetZ = animal.homeZ;
      animal.wait = 0.5;
      animal.respawn = 0;
      animal.flash = 0;
      animal.stride = 0;
      animal.startled = 0;
      animal.vx = 0;
      animal.vz = 0;
      animal.walkPhase = animal.phase;
    }
    for (const list of [this.cowActors, this.chickenActors]) {
      for (const actor of list) {
        if (!actor) continue;
        actor.group.visible = true;
        actor.play('idle', { fade: 0, restart: true });
      }
    }
  }

  dispose(): void {
    for (const actor of this.cowActors) actor?.dispose();
    for (const actor of this.chickenActors) actor?.dispose();
    for (const mesh of this.instancedMeshes) mesh.geometry.dispose();
    (this.cowMesh.material as THREE.Material).dispose();
  }
}
