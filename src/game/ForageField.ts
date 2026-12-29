// Batched overworld foraging nodes: wheat, berries, herbs, moss and firepepper.
// Each forage kind is one multi-part low-poly model rendered with InstancedMesh
// (berry bushes add one fruit InstancedMesh), so all foraging stays at 7 draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { distanceToWater } from '../world/terrain';
import { bakedPropGeometry } from '../engine/GltfLibrary';
import {
  FACTION_BUILDINGS,
  PLAZA_RADIUS,
  ROADS,
  SUNVALE,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  type BuildingDef,
} from './config';

export type ForageKind = 'wheat' | 'redberries' | 'sunleaf' | 'glowberry' | 'sunberry' | 'starberry' | 'duskberry' | 'frostberry' | 'ironbarkMoss' | 'firepepper';

export const WILD_BERRY_KINDS: ForageKind[] = ['redberries', 'glowberry', 'sunberry', 'starberry', 'duskberry', 'frostberry'];
export function isBerryKind(kind: ForageKind): boolean {
  return WILD_BERRY_KINDS.includes(kind);
}

export interface ForageNode {
  index: number;
  kind: ForageKind;
  x: number;
  z: number;
  rot: number;
  scale: number;
  readyAt: number;
  taken: boolean;
  /** Hidden by the F2 world editor. */
  hidden?: boolean;
}

export const FORAGE_INFO: Record<ForageKind, { key: string; label: string; verb: string; color: number; xp: number; respawn: number }> = {
  wheat: { key: 'wheat', label: 'Wheat', verb: 'Harvest Wheat Patch', color: 0xe6c25a, xp: 8, respawn: 30 },
  redberries: { key: 'redberries', label: 'Redberries', verb: 'Pick Redberries', color: 0xe04b45, xp: 10, respawn: 30 },
  sunleaf: { key: 'sunleaf', label: 'Sunleaf', verb: 'Pick Sunleaf', color: 0xb7e35b, xp: 10, respawn: 30 },
  glowberry: { key: 'glowberry', label: 'Glowberry', verb: 'Pick Glowberry', color: 0x22d3ee, xp: 16, respawn: 30 },
  sunberry: { key: 'sunberry', label: 'Sunberry', verb: 'Pick Sunberry', color: 0xf59e0b, xp: 14, respawn: 30 },
  starberry: { key: 'starberry', label: 'Starberry', verb: 'Pick Starberry', color: 0x93c5fd, xp: 18, respawn: 30 },
  duskberry: { key: 'duskberry', label: 'Duskberry', verb: 'Pick Duskberry', color: 0xa855f7, xp: 16, respawn: 30 },
  frostberry: { key: 'frostberry', label: 'Frostberry', verb: 'Pick Frostberry', color: 0x7dd3fc, xp: 18, respawn: 30 },
  ironbarkMoss: { key: 'ironbarkMoss', label: 'Ironbark Moss', verb: 'Gather Ironbark Moss', color: 0x6fae8a, xp: 16, respawn: 30 },
  firepepper: { key: 'firepepper', label: 'Firepepper', verb: 'Pick Firepepper', color: 0xff7b3d, xp: 24, respawn: 30 },
};

interface SpawnPlan {
  kind: ForageKind;
  cx: number;
  cz: number;
  count: number;
  spread?: number;
  minR?: number;
  zone?: 'sunvale' | 'tavern-garden';
}

const TAVERN = VILLAGE_BUILDINGS.find((b) => b.id === 'tavern');
const TAVERN_GARDEN = { x: -26.5, z: 66.5, radius: 3.2 };

const PLANS: SpawnPlan[] = [
  // Sunvale's 5 tilled rows alternate Wheat (1/3/5) and Redberry shrubs (2/4).
  { kind: 'wheat', cx: SUNVALE.wheatField.x, cz: SUNVALE.wheatField.z, count: 24, spread: 8, minR: 1.5, zone: 'sunvale' },
  { kind: 'redberries', cx: SUNVALE.wheatField.x, cz: SUNVALE.wheatField.z, count: 16, spread: 8, minR: 1.5, zone: 'sunvale' },
  { kind: 'wheat', cx: TAVERN_GARDEN.x, cz: TAVERN_GARDEN.z, count: 3, spread: 2, minR: 0.6, zone: 'tavern-garden' },
  // Sunleaf and redberries grow on outdoor meadow edges near Emberwood and Sylvan Camp.
  { kind: 'redberries', cx: -12.5, cz: 69.5, count: 4, spread: 7, minR: 2.2 },
  { kind: 'redberries', cx: -122, cz: 34, count: 3, spread: 7, minR: 2.2 },
  { kind: 'sunleaf', cx: 18.5, cz: 73, count: 4, spread: 7, minR: 2.2 },
  { kind: 'sunleaf', cx: -126, cz: 26, count: 3, spread: 7, minR: 2.2 },
  // Glowberry and Ironbark Moss grow in Whispering Woods and Murkwater Fen.
  { kind: 'glowberry', cx: -132, cz: 12, count: 4, spread: 7, minR: 2.5 },
  { kind: 'glowberry', cx: 108, cz: 122, count: 4, spread: 7, minR: 2.5 },
  { kind: 'ironbarkMoss', cx: -138, cz: 28, count: 4, spread: 7, minR: 2.5 },
  { kind: 'ironbarkMoss', cx: 114, cz: 108, count: 4, spread: 7, minR: 2.5 },
  // Sunberry and Duskberry bushes around the frontier and marsh edges.
  { kind: 'sunberry', cx: 88, cz: 134, count: 5, spread: 8, minR: 2.6 },
  { kind: 'sunberry', cx: 23, cz: -26, count: 4, spread: 7, minR: 2.4 },
  { kind: 'duskberry', cx: 122, cz: 92, count: 5, spread: 8, minR: 2.6 },
  { kind: 'duskberry', cx: 74, cz: 52, count: 4, spread: 7, minR: 2.4 },
  { kind: 'starberry', cx: -96, cz: -144, count: 6, spread: 8, minR: 2.6 },
  { kind: 'starberry', cx: -58, cz: -154, count: 5, spread: 10, minR: 3.0 },
  { kind: 'frostberry', cx: -122, cz: -86, count: 5, spread: 8, minR: 2.6 },
  // Firepepper grows on Scorched Summit foothills.
  { kind: 'firepepper', cx: -136, cz: -134, count: 5, spread: 7, minR: 2.5 },
];

/** True when a point is inside any village/faction building footprint plus margin. */
function insideBuildingMargin(x: number, z: number, margin = 3.0): boolean {
  const check = (b: BuildingDef | (typeof FACTION_BUILDINGS)[number]): boolean => {
    const dx = x - b.x;
    const dz = z - b.z;
    const cos = Math.cos(b.rotation);
    const sin = Math.sin(b.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const halfW = (('width' in b && b.width) ? b.width : b.radius * 2) / 2 + margin;
    const halfD = (('depth' in b && b.depth) ? b.depth : b.radius * 2) / 2 + margin;
    return Math.abs(lx) <= halfW && Math.abs(lz) <= halfD;
  };
  for (const b of VILLAGE_BUILDINGS) if (check(b)) return true;
  for (const b of FACTION_BUILDINGS) if (check(b)) return true;
  for (const b of [SUNVALE.barn, SUNVALE.windmill]) {
    if (Math.hypot(x - b.x, z - b.z) < 2.8 + margin) return true;
  }
  return false;
}

function distanceToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/** Excludes roads, bridges and the village plaza from forage placement. */
function onRoadOrPlaza(x: number, z: number): boolean {
  if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 2.0) return true;
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      if (distanceToSegment(x, z, ax, az, bx, bz) < road.halfWidth + 2.0) return true;
    }
  }
  return false;
}

function validForageZone(plan: SpawnPlan, x: number, z: number): boolean {
  if (insideBuildingMargin(x, z, 3.0)) return false;
  if (onRoadOrPlaza(x, z)) return false;
  if (plan.zone === 'sunvale') {
    const f = SUNVALE.wheatField;
    return Math.abs(x - f.x) <= f.halfW - 0.5 && Math.abs(z - f.z) <= f.halfD - 0.5;
  }
  if (plan.zone === 'tavern-garden') {
    if (!TAVERN || Math.hypot(x - TAVERN.x, z - TAVERN.z) < 7.5) return false;
    return Math.hypot(x - TAVERN_GARDEN.x, z - TAVERN_GARDEN.z) <= TAVERN_GARDEN.radius;
  }
  return true;
}

/** Adds a baked vertex colour to one part before merging. */
function paint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const color = new THREE.Color(hex);
  const count = geo.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function leafBlade(len: number, width: number, hex: number, y: number, tilt: number, angle: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(width, len, 4, 1);
  g.scale(1, 1, 0.32);
  g.translate(0, len * 0.5, 0);
  g.rotateX(tilt);
  g.rotateY(angle);
  g.translate(0, y, 0);
  return paint(g, hex);
}

function buildSunleaf(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const stem = paint(new THREE.CylinderGeometry(0.035, 0.055, 0.34, 5), 0x4c7a32);
  stem.translate(0, 0.17, 0);
  parts.push(stem);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const green = i % 2 === 0 ? 0x7fb63f : 0xa8cf4c;
    parts.push(leafBlade(0.72 + (i % 2) * 0.08, 0.19, green, 0.14, 0.72 + (i % 3) * 0.07, a));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    parts.push(leafBlade(0.48, 0.14, 0xe6dc6a, 0.3, 0.42, a));
  }
  const bud = paint(new THREE.OctahedronGeometry(0.09, 0), 0xfff3a0);
  bud.translate(0, 0.62, 0);
  parts.push(bud);
  return parts;
}

/** Leafy fallback only if the KayKit bush asset fails to load (never a blob). */
function buildBerryBushFallback(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(leafBlade(0.62, 0.19, i % 2 === 0 ? 0x2f7a3a : 0x3f8a45, 0.12, 0.62 + (i % 3) * 0.08, a));
  }
  const stem = paint(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 5), 0x5a3d24);
  stem.translate(0, 0.11, 0);
  parts.push(stem);
  return parts;
}

/** 8 small glossy berry clusters (3 berries each) on the outer bush leaves. */
function buildBerries(main: number, light: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const clusters: Array<[number, number, number]> = [
    [0.0, 0.74, 0.24],
    [-0.36, 0.58, 0.18],
    [0.36, 0.6, 0.14],
    [-0.42, 0.36, -0.2],
    [0.4, 0.34, -0.22],
    [0.06, 0.4, -0.4],
    [-0.18, 0.86, -0.06],
    [0.3, 0.8, -0.12],
  ];
  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 0.078],
    [0.062, -0.028, 0.022, 0.054],
    [-0.052, 0.032, -0.026, 0.05],
  ];
  clusters.forEach(([cx, cy, cz], clusterIndex) => {
    offsets.forEach(([ox, oy, oz, radius], berryIndex) => {
      const g = new THREE.SphereGeometry(radius, 6, 4);
      g.translate(cx + ox, cy + oy, cz + oz);
      parts.push(paint(g, (clusterIndex + berryIndex) % 2 === 0 ? main : light));
    });
  });
  return parts;
}

/** KayKit Forest Nature shrub/crop geometry first; primitive shapes only as a last-resort fallback. */
function kaykitCropGeometry(
  key: 'prop.kaykitBush' | 'prop.kaykitBush2',
  opts: { height: number; leafColor: number; trunkColor: number; uniformTint?: number; tintStrength?: number },
  fallback: () => THREE.BufferGeometry[],
): THREE.BufferGeometry {
  try {
    const baked = bakedPropGeometry(key, { ...opts, maxTriangles: 260 });
    if (baked) return baked;
  } catch {
    // Use the local fallback if the KayKit asset is unavailable.
  }
  return merged(fallback());
}

/**
 * Dense cluster of 11 slender golden-amber wheat stalks (~0.95 tall) with
 * drooping grain heads. Used as geometry for one InstancedMesh batch.
 */
function buildWheat(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const stalkTints = [0xeab308, 0xf59e0b, 0xe3a417, 0xf2b01e];
  const headTints = [0xf59e0b, 0xeab308, 0xfbbf24];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + (i % 3) * 0.21;
    const r = 0.06 + (i % 4) * 0.075;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = 0.86 + (i % 4) * 0.03;
    const lean = ((i % 5) - 2) * 0.055;
    const leanZ = (((i * 3) % 5) - 2) * 0.045;
    const stalk = paint(new THREE.CylinderGeometry(0.011, 0.019, h, 4), stalkTints[i % stalkTints.length]);
    stalk.translate(0, h * 0.5, 0);
    stalk.rotateZ(lean);
    stalk.rotateX(leanZ);
    stalk.translate(x, 0, z);
    parts.push(stalk);
    // Drooping grain head: three tapered kernels bending over at the tip.
    for (let k = 0; k < 3; k++) {
      const kernel = paint(
        new THREE.ConeGeometry(0.042 - k * 0.007, 0.105, 5),
        headTints[(i + k) % headTints.length],
      );
      kernel.translate(0, 0.03, 0);
      kernel.rotateZ(0.72 + k * 0.22);
      kernel.translate(x + Math.sin(lean) * h + 0.036 + k * 0.05, h - 0.02 - k * 0.036, z + Math.sin(leanZ) * h);
      parts.push(kernel);
    }
  }
  return parts;
}

function buildMoss(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const tufts: Array<[number, number, number, number, number]> = [
    [0, 0.16, 0, 0.34, 0.22], [-0.24, 0.12, 0.12, 0.25, 0.17],
    [0.22, 0.14, -0.1, 0.27, 0.18], [0.04, 0.1, -0.26, 0.23, 0.15],
  ];
  tufts.forEach(([x, y, z, r, h], i) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1.2, h / r, 1.1);
    g.translate(x, y, z);
    parts.push(paint(g, i % 2 === 0 ? 0x527a62 : 0x6f9a7c));
  });
  for (let i = 0; i < 4; i++) {
    const root = paint(new THREE.ConeGeometry(0.06, 0.24, 4), 0x6a5b45);
    root.rotateZ(Math.PI * 0.85 + i * 0.22);
    root.translate(-0.14 + i * 0.1, 0.1, 0.04);
    parts.push(root);
  }
  return parts;
}

function buildFirepepperBase(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const stem = paint(new THREE.CylinderGeometry(0.04, 0.07, 0.7, 5), 0x3e6b2e);
  stem.translate(0, 0.35, 0);
  parts.push(stem);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(leafBlade(0.46, 0.17, i % 2 === 0 ? 0x4c8a36 : 0x67a741, 0.28 + (i % 2) * 0.1, 0.8, a));
  }
  return parts;
}

function buildPepperPods(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const r = 0.2 + (i % 2) * 0.06;
    const pod = paint(new THREE.ConeGeometry(0.085, 0.34, 5), i % 2 === 0 ? 0xf0442a : 0xff7a2f);
    pod.rotateZ(Math.PI + Math.sin(a) * 0.24);
    pod.translate(Math.cos(a) * r, 0.5 - (i % 3) * 0.06, Math.sin(a) * r);
    parts.push(pod);
    const cap = paint(new THREE.CylinderGeometry(0.06, 0.04, 0.08, 5), 0x4f8a3a);
    cap.translate(Math.cos(a) * r, 0.68 - (i % 3) * 0.06, Math.sin(a) * r);
    parts.push(cap);
  }
  return parts;
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // mergeGeometries requires every part to use the same indexing mode.
  const normalized = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const out = mergeGeometries(normalized, false) ?? normalized[0];
  for (const part of parts) if (part !== out) part.dispose();
  for (const part of normalized) if (!parts.includes(part) && part !== out) part.dispose();
  return out;
}

interface KindBatch {
  nodes: ForageNode[];
  plant: THREE.InstancedMesh;
  fruit?: THREE.InstancedMesh;
  fruitNodes: ForageNode[];
  localIndex: Map<ForageNode, number>;
}

interface PlacedBush {
  id: string;
  node: ForageNode;
  group: THREE.Group;
  plant: THREE.Mesh;
  fruit?: THREE.Mesh;
}

export class ForageField {
  readonly group = new THREE.Group();
  readonly nodes: ForageNode[] = [];
  private readonly batches = new Map<ForageKind, KindBatch>();
  private readonly dummy = new THREE.Object3D();
  private windTime: { value: number } = { value: 0 };
  private forageMat!: THREE.MeshLambertMaterial;
  private berryBushGeo!: THREE.BufferGeometry;
  private readonly fruitGeos = new Map<ForageKind, THREE.BufferGeometry>();
  private readonly fruitMats: Partial<Record<ForageKind, THREE.MeshPhongMaterial>> = {};
  private readonly placedByUid = new Map<string, PlacedBush>();
  private readonly placedByNode = new Map<ForageNode, PlacedBush>();
  private readonly originals = new Map<ForageNode, { x: number; z: number; rot: number }>();

  constructor(scene: THREE.Scene, canWalk: (x: number, z: number) => boolean) {
    this.group.name = 'ForageField';
    const windTime = { value: 0 };
    this.windTime = windTime;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uForageTime = windTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uForageTime;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat swayW = sin(uForageTime * 1.35 + instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.31) * 0.055;\ntransformed.x += swayW * max(position.y, 0.0);\ntransformed.z += cos(uForageTime * 1.1 + instanceMatrix[3].z * 0.37) * 0.035 * max(position.y, 0.0);\n#endif',
        );
    };
    material.customProgramCacheKey = () => 'wayward-forage-sway-v1';
    this.forageMat = material;
    // Glossy tier-colored fruit clusters tucked onto the shared green KayKit bush.
    const fruitMats: Record<string, THREE.MeshPhongMaterial> = {
      redberries: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 95, specular: 0xffd0c8, emissive: 0x2a0808, emissiveIntensity: 0.25 }),
      glowberry: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 95, specular: 0xd8fbff, emissive: 0x06b6d4, emissiveIntensity: 0.55 }),
      sunberry: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 95, specular: 0xffe0a8, emissive: 0xb45309, emissiveIntensity: 0.3 }),
      starberry: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 95, specular: 0xdbeafe, emissive: 0x1e40af, emissiveIntensity: 0.3 }),
      duskberry: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 95, specular: 0xe9d5ff, emissive: 0x6b21a8, emissiveIntensity: 0.32 }),
      frostberry: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 95, specular: 0xdff4ff, emissive: 0x0369a1, emissiveIntensity: 0.25 }),
    };
    for (const [kind, mat] of Object.entries(fruitMats)) {
      this.fruitMats[kind as ForageKind] = mat;
    }
    // Exact same sculpted green KayKit Forest Nature bush prefab for every
    // berry kind (including Glowberry) as the Sunvale Redberry crop rows.
    const berryBush = kaykitCropGeometry(
      'prop.kaykitBush',
      { height: 0.95, leafColor: 0x2f7a3a, trunkColor: 0x5a3d24, uniformTint: 0x3f8a45, tintStrength: 0.3 },
      buildBerryBushFallback,
    );
    this.berryBushGeo = berryBush;
    // Slender golden wheat stalks only: no blocky KayKit shrub placeholders.
    const wheatCrop = merged(buildWheat());

    const geometries: Record<ForageKind, { plant: THREE.BufferGeometry; fruit?: THREE.BufferGeometry }> = {
      sunleaf: { plant: merged(buildSunleaf()) },
      redberries: { plant: berryBush, fruit: merged(buildBerries(0xef4444, 0xff7b72)) },
      glowberry: { plant: berryBush, fruit: merged(buildBerries(0x22d3ee, 0x67e8f9)) },
      sunberry: { plant: berryBush, fruit: merged(buildBerries(0xf59e0b, 0xfbbf24)) },
      starberry: { plant: berryBush, fruit: merged(buildBerries(0x93c5fd, 0xbfdbfe)) },
      duskberry: { plant: berryBush, fruit: merged(buildBerries(0xa855f7, 0xd8b4fe)) },
      frostberry: { plant: berryBush, fruit: merged(buildBerries(0x7dd3fc, 0xc7ecff)) },
      wheat: { plant: wheatCrop },
      ironbarkMoss: { plant: merged(buildMoss()) },
      firepepper: { plant: merged([...buildFirepepperBase(), ...buildPepperPods()]) },
    };

    for (const [kind, geo] of Object.entries(geometries)) {
      if (geo.fruit) this.fruitGeos.set(kind as ForageKind, geo.fruit);
    }

    // Placement candidates grouped by kind, then one InstancedMesh per kind.
    const placedByKind = new Map<ForageKind, ForageNode[]>();
    for (const plan of PLANS) {
      const list = placedByKind.get(plan.kind) ?? [];
      let placed = 0;
      const tryPlace = (x: number, z: number, rot: number, variant: number): boolean => {
        if (placed >= plan.count) return false;
        if (!validForageZone(plan, x, z)) return false;
        if (!canWalk(x, z)) return false;
        if (distanceToWater(x, z) < 4.0) return false;
        const node: ForageNode = {
          index: this.nodes.length,
          kind: plan.kind,
          x,
          z,
          rot,
          scale: 0.85 + (variant % 5) * 0.08,
          readyAt: 0,
          taken: false,
        };
        this.nodes.push(node);
        list.push(node);
        placed += 1;
        return true;
      };
      if (plan.zone === 'sunvale') {
        // Five narrow tilled rows (1.2 wide, 2.4 apart), 8 clusters per row:
        // rows 1/3/5 (index 0/2/4) grow golden Wheat, rows 2/4 (index 1/3) Redberries.
        const rowXs = [50.4, 52.8, 55.2, 57.6, 60.0];
        for (let r = 0; r < rowXs.length; r++) {
          const rowKind: ForageKind = r % 2 === 0 ? 'wheat' : 'redberries';
          if (plan.kind !== rowKind) continue;
          const x = rowXs[r];
          for (let c = 0; c < 8; c++) {
            const z = 120.0 + (c / 7) * 8.8;
            tryPlace(x + (((r + c) % 2) - 0.5) * 0.12, z, (r + c) * 0.9, r * 8 + c);
          }
        }
      } else {
        for (let attempt = 0; attempt < 120 && placed < plan.count; attempt++) {
          const angle = attempt * 2.399 + plan.cx * 0.11;
          const radius = (plan.minR ?? 2.5) + ((attempt * 3) % (plan.spread ?? 7));
          tryPlace(plan.cx + Math.cos(angle) * radius, plan.cz + Math.sin(angle) * radius, angle, attempt);
        }
      }
      placedByKind.set(plan.kind, list);
    }

    for (const [kind, list] of placedByKind) {
      if (list.length === 0) continue;
      const geo = geometries[kind];
      const plant = new THREE.InstancedMesh(geo.plant, material, list.length);
      plant.name = `Forage-${kind}`;
      plant.frustumCulled = false;
      plant.castShadow = false;
      plant.receiveShadow = false;
      this.group.add(plant);
      let fruit: THREE.InstancedMesh | undefined;
      const berryKind = isBerryKind(kind);
      const fruitNodes = berryKind ? list : [];
      if (geo.fruit && fruitNodes.length > 0) {
        fruit = new THREE.InstancedMesh(geo.fruit, fruitMats[kind] ?? fruitMats.redberries, fruitNodes.length);
        fruit.name = `Forage-${kind}-Fruit`;
        fruit.frustumCulled = false;
        fruit.castShadow = false;
        fruit.receiveShadow = false;
        this.group.add(fruit);
      }
      const batch: KindBatch = {
        nodes: list,
        plant,
        fruit,
        fruitNodes,
        localIndex: new Map(list.map((node, index) => [node, index])),
      };
      this.batches.set(kind, batch);
    }
    for (const node of this.nodes) this.originals.set(node, { x: node.x, z: node.z, rot: node.rot });
    this.paintAll();
    scene.add(this.group);
  }

  private paintNode(node: ForageNode): void {
    const berryKind = isBerryKind(node.kind);
    // Wheat clusters and KayKit berry shrubs sit on top of the plowed soil / grass at y = 0.08.
    const baseY = node.kind === 'wheat' || berryKind ? 0.08 : 0;
    const placed = this.placedByNode.get(node);
    if (placed) {
      placed.group.position.set(node.x, baseY, node.z);
      placed.group.rotation.y = node.rot;
      placed.group.scale.setScalar(node.hidden ? 0 : node.scale);
      placed.plant.visible = !(node.taken && !berryKind);
      if (placed.fruit) placed.fruit.visible = !node.taken;
      return;
    }
    const batch = this.batches.get(node.kind);
    if (!batch) return;
    const index = batch.localIndex.get(node) ?? 0;
    this.dummy.position.set(node.x, baseY, node.z);
    this.dummy.rotation.set(0, node.rot, 0);
    // Harvested berry bushes keep their leafy shrub and only hide the fruit.
    this.dummy.scale.setScalar(node.hidden || (node.taken && !berryKind) ? 0 : node.scale);
    this.dummy.updateMatrix();
    batch.plant.setMatrixAt(index, this.dummy.matrix);
    batch.plant.instanceMatrix.needsUpdate = true;
    if (batch.fruit) {
      const fruitIndex = batch.fruitNodes.indexOf(node);
      if (fruitIndex >= 0) {
        this.dummy.scale.setScalar(node.hidden || node.taken ? 0 : node.scale);
        this.dummy.updateMatrix();
        batch.fruit.setMatrixAt(fruitIndex, this.dummy.matrix);
        batch.fruit.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private paintAll(): void {
    for (const node of this.nodes) this.paintNode(node);
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  findNearest(x: number, z: number, maxDist = 2.3): ForageNode | null {
    if (!this.group.visible) return null;
    let best: ForageNode | null = null;
    let bestDist = maxDist;
    for (const node of this.nodes) {
      if (node.taken || node.hidden) continue;
      const dist = Math.hypot(node.x - x, node.z - z);
      if (dist <= bestDist) {
        bestDist = dist;
        best = node;
      }
    }
    return best;
  }

  harvest(node: ForageNode, now: number): string | null {
    if (node.taken) return null;
    const info = FORAGE_INFO[node.kind];
    node.taken = true;
    node.readyAt = now + info.respawn;
    this.paintNode(node);
    return info.key;
  }

  update(now: number): void {
    this.windTime.value = now;
    for (const node of this.nodes) {
      if (!node.taken || now < node.readyAt) continue;
      node.taken = false;
      this.paintNode(node);
    }
  }

  reset(now: number): void {
    for (const node of this.nodes) {
      node.taken = false;
      node.readyAt = now;
    }
    this.paintAll();
  }

  // ---------------------------------------------------------------------------
  // F2 world editor support: existing bushes can move/hide, added bushes live
  // as standalone groups with the same harvest, respawn and nearest lookup.
  // ---------------------------------------------------------------------------

  editorNodes(): ForageNode[] {
    return this.nodes;
  }

  editorOriginal(node: ForageNode): { x: number; z: number; rot: number } | null {
    return this.originals.get(node) ?? null;
  }

  editorIsPlaced(node: ForageNode): boolean {
    return this.placedByNode.has(node);
  }

  editorPlacedUid(node: ForageNode): string | null {
    return this.placedByNode.get(node)?.id ?? null;
  }

  editorMoveNode(node: ForageNode, x: number, z: number, rot: number): void {
    node.x = x;
    node.z = z;
    node.rot = rot;
    this.paintNode(node);
  }

  editorSetHidden(node: ForageNode, hidden: boolean): void {
    if (hidden) node.hidden = true;
    else delete node.hidden;
    this.paintNode(node);
  }

  /** Adds a standalone berry bush with full harvest and respawn behaviour. */
  addPlacedBush(id: string, kind: ForageKind, x: number, z: number, rot: number, scale = 1): ForageNode | null {
    if (!WILD_BERRY_KINDS.includes(kind)) return null;
    const existing = this.placedByUid.get(id);
    if (existing) {
      this.editorMoveNode(existing.node, x, z, rot);
      return existing.node;
    }
    const group = new THREE.Group();
    group.name = `PlacedForage-${id}`;
    const plant = new THREE.Mesh(this.berryBushGeo, this.forageMat);
    plant.name = `PlacedBush-${kind}`;
    plant.frustumCulled = false;
    group.add(plant);
    let fruit: THREE.Mesh | undefined;
    const fruitGeo = this.fruitGeos.get(kind);
    const fruitMat = this.fruitMats[kind];
    if (fruitGeo && fruitMat) {
      fruit = new THREE.Mesh(fruitGeo, fruitMat);
      fruit.name = `PlacedBushFruit-${kind}`;
      fruit.frustumCulled = false;
      group.add(fruit);
    }
    const node: ForageNode = {
      index: this.nodes.length,
      kind,
      x,
      z,
      rot,
      scale,
      readyAt: 0,
      taken: false,
    };
    const entry: PlacedBush = { id, node, group, plant, fruit };
    this.placedByUid.set(id, entry);
    this.placedByNode.set(node, entry);
    this.nodes.push(node);
    group.position.set(x, 0.08, z);
    this.group.add(group);
    this.paintNode(node);
    return node;
  }

  removePlacedBush(id: string): boolean {
    const entry = this.placedByUid.get(id);
    if (!entry) return false;
    this.placedByUid.delete(id);
    this.placedByNode.delete(entry.node);
    entry.group.removeFromParent();
    const index = this.nodes.indexOf(entry.node);
    if (index >= 0) this.nodes.splice(index, 1);
    return true;
  }
}
