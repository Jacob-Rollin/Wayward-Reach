import * as THREE from 'three';
import { STATION_BY_ID, type CircleCollider } from '../../game/config';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DUNGEON_DEFS,
  DUNGEON_FLOOR_Y,
  dungeonPropClearsObjectives,
  dungeonUsesExitPortal,
  dungeonWalkable,
  nearestDungeonWallPoint,
  sanitizeDungeonDef,
  shapeCoveredByOther,
  type DungeonDef,
  type DungeonShape,
} from '../../game/dungeons';
import { getTerrainHeight } from '../terrain';
import { getQuarrySlateBumpTexture, getQuarrySlateTexture } from '../surfaceTextures';
import { buildDungeonAssetProps } from './assetPropKit';
import { pbrStandardMaterial } from '../pbrTextures';
import type { WorldBuilderThis } from './context';

/**
 * Instanced underground chambers from the World & Dungeon Atlas.
 *
 * Every chamber is built at its own far-away slice of the world (x = 2000, 2200,
 * 2400, 2600) and hidden until the player enters it. Static geometry is built
 * from a handful of shared unit geometries and baked into ONE vertex-coloured
 * mesh per chamber by World.compressRigidGroup; glowing parts (torches, lava,
 * crystals, portals) stay as separate unlit MeshBasicMaterial meshes so the
 * chambers read clearly without any point lights. All geometry is static, so
 * there is no per-frame cost while a chamber is active.
 */

interface Palette {
  // opaque Lambert materials (baked into the single compressed mesh)
  rock: THREE.MeshLambertMaterial;
  mineWall: THREE.MeshLambertMaterial;
  mineRock: THREE.MeshLambertMaterial;
  mineFloor: THREE.MeshLambertMaterial;
  mineDirt: THREE.MeshLambertMaterial;
  mineBossFloor: THREE.MeshLambertMaterial;
  timber: THREE.MeshLambertMaterial;
  lightWood: THREE.MeshLambertMaterial;
  railMetal: THREE.MeshLambertMaterial;
  darkMetal: THREE.MeshLambertMaterial;
  cryptWall: THREE.MeshLambertMaterial;
  cryptFloor: THREE.MeshLambertMaterial;
  cryptFloorAlt: THREE.MeshLambertMaterial;
  cryptPillar: THREE.Material;
  sarcophagus: THREE.Material;
  bone: THREE.MeshLambertMaterial;
  darkStone: THREE.MeshLambertMaterial;
  warrenWall: THREE.MeshLambertMaterial;
  warrenFloor: THREE.MeshLambertMaterial;
  warrenPath: THREE.MeshLambertMaterial;
  warrenDark: THREE.MeshLambertMaterial;
  chestWood: THREE.MeshLambertMaterial;
  chestGold: THREE.MeshLambertMaterial;
  cloth: THREE.MeshLambertMaterial;
  obsidian: THREE.MeshLambertMaterial;
  obsidianEdge: THREE.MeshLambertMaterial;
  basalt: THREE.MeshLambertMaterial;
  lavaRock: THREE.MeshLambertMaterial;
  steel: THREE.MeshLambertMaterial;
  steelDark: THREE.MeshLambertMaterial;
  steelLight: THREE.MeshLambertMaterial;
  hazard: THREE.MeshLambertMaterial;
  pipeBlue: THREE.MeshLambertMaterial;
  pipeGreen: THREE.MeshLambertMaterial;
  // unlit emissive / glow materials
  glowWarm: THREE.MeshBasicMaterial;
  glowOrange: THREE.MeshBasicMaterial;
  glowLava: THREE.MeshBasicMaterial;
  glowLavaHot: THREE.MeshBasicMaterial;
  glowMithril: THREE.MeshBasicMaterial;
  glowAdamantite: THREE.MeshBasicMaterial;
  glowGem: THREE.MeshBasicMaterial;
  glowViolet: THREE.MeshBasicMaterial;
  glowGold: THREE.MeshBasicMaterial;
  glowPale: THREE.MeshBasicMaterial;
  glowCoolant: THREE.MeshBasicMaterial;
  glowPlasma: THREE.MeshBasicMaterial;
  glowLaser: THREE.MeshBasicMaterial;
  glowCore: THREE.MeshBasicMaterial;
  // additive transparent overlays
  portalDisc: THREE.MeshBasicMaterial;
  portalCore: THREE.MeshBasicMaterial;
  ringViolet: THREE.MeshBasicMaterial;
  ringAmber: THREE.MeshBasicMaterial;
  ringPale: THREE.MeshBasicMaterial;
  lavaFall: THREE.MeshBasicMaterial;
  lavaPatch: THREE.MeshBasicMaterial;
}

const lambert = (color: number): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true });

const glowBasic = (color: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false });

const additive = (color: number, opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    toneMapped: false,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

function createPalette(): Palette {
  const onyxAlt = pbrStandardMaterial({
    color: 'onyx012Color',
    normal: 'onyx012Normal',
    rough: 'onyx012Rough',
    repeatX: 1.1,
    repeatY: 1.1,
    tint: 0x4a4358,
    roughness: 0.38,
    metalness: 0.36,
  });
  onyxAlt.userData.preservePbr = true;
  const onyx = pbrStandardMaterial({
    color: 'onyx008Color',
    normal: 'onyx008Normal',
    rough: 'onyx008Rough',
    repeatX: 1.1,
    repeatY: 1.1,
    tint: 0x403a52,
    roughness: 0.4,
    metalness: 0.32,
  });
  onyx.userData.preservePbr = true;
  return {
    rock: lambert(0x6a6f6c),
    mineWall: lambert(0x463c33),
    mineRock: lambert(0x3b332d),
    mineFloor: lambert(0x554b40),
    mineDirt: lambert(0x4a4036),
    mineBossFloor: lambert(0x5e5347),
    timber: lambert(0x6a4c38),
    lightWood: lambert(0x9a7a52),
    railMetal: lambert(0x707a82),
    darkMetal: lambert(0x2f3438),
    cryptWall: lambert(0x3c4047),
    cryptFloor: lambert(0x4a4e56),
    cryptFloorAlt: lambert(0x41454c),
    cryptPillar: onyxAlt,
    sarcophagus: onyx,
    bone: lambert(0xd6d0bc),
    darkStone: lambert(0x2f3238),
    warrenWall: lambert(0x4a3828),
    warrenFloor: lambert(0x5a4632),
    warrenPath: lambert(0x69523a),
    warrenDark: lambert(0x382a1f),
    chestWood: lambert(0x7a5630),
    chestGold: lambert(0xd9b04a),
    cloth: lambert(0x7a2a22),
    obsidian: lambert(0x1d1a24),
    obsidianEdge: lambert(0x2f2a3c),
    basalt: lambert(0x2a2226),
    lavaRock: lambert(0x3a1e18),
    steel: lambert(0x4c5864),
    steelDark: lambert(0x252c34),
    steelLight: lambert(0x8a99a6),
    hazard: lambert(0xd9a13c),
    pipeBlue: lambert(0x35617a),
    pipeGreen: lambert(0x3a6a5a),
    glowWarm: glowBasic(0xffc46a),
    glowOrange: glowBasic(0xff8a3c),
    glowLava: glowBasic(0xff5a1a),
    glowLavaHot: glowBasic(0xffc04a),
    glowMithril: glowBasic(0x5be8de),
    glowAdamantite: glowBasic(0xc07bff),
    glowGem: glowBasic(0x6fffe0),
    glowViolet: glowBasic(0xb07dff),
    glowGold: glowBasic(0xffd75e),
    glowPale: glowBasic(0xd9ecff),
    glowCoolant: glowBasic(0x45d8ff),
    glowPlasma: glowBasic(0xc08cff),
    glowLaser: glowBasic(0xff4a4a),
    glowCore: glowBasic(0xff9a4a),
    portalDisc: additive(0xff6a2a, 0.55),
    portalCore: additive(0xffd98a, 0.5),
    ringViolet: additive(0xb07dff, 0.55),
    ringAmber: additive(0xffb347, 0.45),
    ringPale: additive(0xcfe9ff, 0.75),
    lavaFall: additive(0xff7a2f, 0.6),
    lavaPatch: additive(0xffb03a, 0.5),
  };
}

let paletteCache: Palette | null = null;
function palette(): Palette {
  if (!paletteCache) paletteCache = createPalette();
  return paletteCache;
}

// ---------------------------------------------------------------------------
// Shared unit geometries (scaled per mesh, baked into vertex-coloured meshes)
// ---------------------------------------------------------------------------

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const UNIT_CONE = new THREE.ConeGeometry(0.5, 1, 6);
const UNIT_ROCK = new THREE.DodecahedronGeometry(0.5, 0);
const UNIT_ROCK_SMALL = new THREE.IcosahedronGeometry(0.5, 0);
const UNIT_OCTA = new THREE.OctahedronGeometry(0.5, 0);
const UNIT_TORUS = new THREE.TorusGeometry(1.05, 0.13, 6, 22);
const UNIT_FACE_CIRCLE = new THREE.CircleGeometry(1, 26);

function flatGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = geometry.clone();
  flat.rotateX(-Math.PI / 2);
  return flat;
}

const UNIT_PLANE = flatGeometry(new THREE.PlaneGeometry(1, 1));
const UNIT_DISC = flatGeometry(new THREE.CircleGeometry(0.5, 30));
const UNIT_RING = flatGeometry(new THREE.RingGeometry(0.78, 1.0, 24));
const UNIT_RUNE_RING = flatGeometry(new THREE.RingGeometry(0.88, 0.94, 40));
const UNIT_WALL_PLANE = new THREE.PlaneGeometry(1, 1);

function put(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  ry = 0,
  rx = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

/** Dungeon currently being built; used to validate hardcoded props against its floor. */
let activeBuildDef: DungeonDef | null = null;
const UNIT_Y_AXIS = new THREE.Vector3(0, 1, 0);

/** True when a prop stays on walkable stone and keeps the 3.0-unit objective clear. */
function propAllowed(x: number, z: number, radius: number): boolean {
  if (!activeBuildDef) return true;
  if (!dungeonWalkable(activeBuildDef, activeBuildDef.originX + x, z, Math.max(0.45, radius))) return false;
  return dungeonPropClearsObjectives(activeBuildDef, x, z, radius);
}

/**
 * Builds a multi-part prop into temporary groups, measures its exact Box3 and
 * shifts every part so box.min.y lands flush on the flat dungeon floor (y = 0).
 * Wall-mounted props skip this helper and anchor directly to a wall face.
 */
function addGroundedProp(
  statics: THREE.Group,
  glows: THREE.Group,
  build: (s: THREE.Group, g: THREE.Group) => void,
): void {
  const s = new THREE.Group();
  const g = new THREE.Group();
  build(s, g);
  s.updateMatrixWorld(true);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let hasBounds = false;
  if (s.children.length > 0) {
    box.setFromObject(s);
    hasBounds = true;
  } else if (g.children.length > 0) {
    box.setFromObject(g);
    hasBounds = true;
  }
  const dy = hasBounds && Number.isFinite(box.min.y) ? DUNGEON_FLOOR_Y - box.min.y : 0;
  for (const child of [...s.children]) {
    s.remove(child);
    child.position.y += dy;
    statics.add(child);
  }
  for (const child of [...g.children]) {
    g.remove(child);
    child.position.y += dy;
    glows.add(child);
  }
}

function solid(world: WorldBuilderThis, x: number, z: number, radius: number, tag: string): void {
  const collider: CircleCollider = { x, z, radius, tag };
  world.colliders.push(collider);
}

function rail(world: WorldBuilderThis, x1: number, z1: number, x2: number, z2: number, radius: number, tag: string): void {
  const collider: CircleCollider = { x: x1, z: z1, x2, z2, radius, tag };
  world.colliders.push(collider);
}


// ---------------------------------------------------------------------------
// Shape-driven wall, floor, torch and prop helpers
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;

interface OutSeg {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  nx: number;
  nz: number;
}

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function pushSubdivided(
  out: OutSeg[],
  ax: number,
  az: number,
  bx: number,
  bz: number,
  nx: number,
  nz: number,
  maxLen: number,
): void {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.01) return;
  const n = Math.max(1, Math.ceil(len / maxLen));
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    out.push({
      x1: ax + (bx - ax) * t0,
      z1: az + (bz - az) * t0,
      x2: ax + (bx - ax) * t1,
      z2: az + (bz - az) * t1,
      nx,
      nz,
    });
  }
}

/** Subdivided perimeter segments with outward normals for any walkable shape. */
function perimeterSegments(shape: DungeonShape, maxLen = 1.9): OutSeg[] {
  const out: OutSeg[] = [];
  if (shape.kind === 'rect') {
    const { x, z, halfW, halfD } = shape;
    pushSubdivided(out, x - halfW, z - halfD, x + halfW, z - halfD, 0, -1, maxLen);
    pushSubdivided(out, x + halfW, z - halfD, x + halfW, z + halfD, 1, 0, maxLen);
    pushSubdivided(out, x + halfW, z + halfD, x - halfW, z + halfD, 0, 1, maxLen);
    pushSubdivided(out, x - halfW, z + halfD, x - halfW, z - halfD, -1, 0, maxLen);
    return out;
  }
  if (shape.kind === 'circle') {
    const n = shape.r > 8 ? 20 : 12;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU;
      const a1 = ((i + 1) / n) * TAU;
      const am = (a0 + a1) / 2;
      out.push({
        x1: shape.x + Math.cos(a0) * shape.r,
        z1: shape.z + Math.sin(a0) * shape.r,
        x2: shape.x + Math.cos(a1) * shape.r,
        z2: shape.z + Math.sin(a1) * shape.r,
        nx: Math.cos(am),
        nz: Math.sin(am),
      });
    }
    return out;
  }
  const dx = shape.x2 - shape.x1;
  const dz = shape.z2 - shape.z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) {
    return perimeterSegments({ kind: 'circle', x: shape.x1, z: shape.z1, r: shape.r }, maxLen);
  }
  const ux = dx / len;
  const uz = dz / len;
  const px = -uz;
  const pz = ux;
  const r = shape.r;
  // Two straight sides.
  pushSubdivided(out, shape.x1 + px * r, shape.z1 + pz * r, shape.x2 + px * r, shape.z2 + pz * r, px, pz, maxLen);
  pushSubdivided(out, shape.x2 - px * r, shape.z2 - pz * r, shape.x1 - px * r, shape.z1 - pz * r, -px, -pz, maxLen);
  // Rounded end caps.
  const phi = Math.atan2(uz, ux);
  const caps: Array<{ cx: number; cz: number; a0: number }> = [
    { cx: shape.x1, cz: shape.z1, a0: phi + Math.PI / 2 },
    { cx: shape.x2, cz: shape.z2, a0: phi - Math.PI / 2 },
  ];
  for (const cap of caps) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a0 = cap.a0 + (i / n) * Math.PI;
      const a1 = cap.a0 + ((i + 1) / n) * Math.PI;
      const am = (a0 + a1) / 2;
      out.push({
        x1: cap.cx + Math.cos(a0) * r,
        z1: cap.cz + Math.sin(a0) * r,
        x2: cap.cx + Math.cos(a1) * r,
        z2: cap.cz + Math.sin(a1) * r,
        nx: Math.cos(am),
        nz: Math.sin(am),
      });
    }
  }
  return out;
}

interface WallStyle {
  mat: THREE.Material;
  baseMat: THREE.Material;
  rockMat: THREE.Material;
  height: number;
  thickness: number;
  vary: number;
  decor: 'rock' | 'brick' | 'lump';
  seed: number;
}

/** Solid rock / brick walls along every walkable shape, open where corridors join. */
function buildShapeWalls(statics: THREE.Group, def: DungeonDef, style: WallStyle): void {
  const ox = def.originX;
  const t = style.thickness;
  def.shapes.forEach((shape, si) => {
    const segs = perimeterSegments(shape);
    segs.forEach((seg, k) => {
      const mx = (seg.x1 + seg.x2) / 2;
      const mz = (seg.z1 + seg.z2) / 2;
      if (shapeCoveredByOther(def.shapes, si, mx, mz, 0.4)) return;
      const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
      const dirx = (seg.x2 - seg.x1) / len;
      const dirz = (seg.z2 - seg.z1) / len;
      const ry = Math.atan2(dirx, dirz);
      const seed = style.seed + si * 97.3 + k * 13.7;
      const h = style.height + (hash01(seed) - 0.5) * style.vary;
      const cx = mx + seg.nx * (t / 2 - 0.06);
      const cz = mz + seg.nz * (t / 2 - 0.06);
      put(statics, UNIT_BOX, style.mat, ox + cx, h / 2 - 0.08, cz, t, h, len + t * 0.4, ry);
      put(statics, UNIT_BOX, style.baseMat, ox + cx, 0.2, cz, t * 1.24, 0.46, len + t * 0.55, ry);
      if (style.decor === 'brick') {
        // Pilaster and carved cap course on every other kept segment.
        if (k % 2 === 0) {
          put(statics, UNIT_BOX, style.baseMat, ox + cx - seg.nx * 0.06, h / 2 + 0.05, cz - seg.nz * 0.06, t + 0.18, h + 0.1, 0.52, ry);
          put(statics, UNIT_BOX, style.mat, ox + cx - seg.nx * 0.08, h + 0.02, cz - seg.nz * 0.1, t + 0.36, 0.24, 0.74, ry);
        }
        // Rough rock behind the masonry so the crypt reads as built inside stone.
        if (k % 3 === 0) {
          const bx = mx + seg.nx * (t + 0.55);
          const bz = mz + seg.nz * (t + 0.55);
          const rs = 0.9 + hash01(seed + 3.1) * 0.7;
          put(statics, UNIT_ROCK, style.rockMat, ox + bx, rs * 0.55, bz, rs * 1.25, rs * 1.0, rs * 1.1, hash01(seed + 5.3) * TAU);
        }
        return;
      }
      // Rock buttress or earthen lump outside the rock wall.
      if (k % 2 === 0 || hash01(seed + 1.3) > 0.55) {
        const bx = mx + seg.nx * (t + 0.42);
        const bz = mz + seg.nz * (t + 0.42);
        const bh = h * (0.35 + hash01(seed + 2.7) * 0.35);
        const rs = 1.05 + hash01(seed + 4.1) * 0.55;
        put(statics, UNIT_ROCK, style.rockMat, ox + bx, bh * 0.42, bz, rs, bh, rs * 0.9, hash01(seed + 6.3) * TAU);
        if (style.decor === 'lump' && hash01(seed + 8.9) > 0.4) {
          put(
            statics,
            UNIT_ROCK_SMALL,
            style.baseMat,
            ox + bx - seg.nx * 0.35,
            bh * 0.3,
            bz - seg.nz * 0.35,
            rs * 0.62,
            bh * 0.62,
            rs * 0.55,
            hash01(seed + 9.7) * TAU,
          );
        }
      }
    });
  });
}

interface FloorStyle {
  voidMat: THREE.Material | null;
  floorMat: THREE.Material;
  edgeMat: THREE.Material;
}

/** Dark void floor plus one floor fill per walkable shape. */
function buildShapeFloors(statics: THREE.Group, def: DungeonDef, style: FloorStyle): void {
  const ox = def.originX;
  const b = def.bounds;
  const cxm = (b.minX + b.maxX) / 2;
  const czm = (b.minZ + b.maxZ) / 2;
  if (style.voidMat) {
    put(statics, UNIT_PLANE, style.voidMat, cxm, -0.3, czm, b.maxX - b.minX + 14, 1, b.maxZ - b.minZ + 14);
  }
  for (const shape of def.shapes) {
    if (shape.kind === 'rect') {
      put(statics, UNIT_PLANE, style.edgeMat, ox + shape.x, -0.03, shape.z, shape.halfW * 2 + 1.6, 1, shape.halfD * 2 + 1.6);
      put(statics, UNIT_PLANE, style.floorMat, ox + shape.x, -0.022, shape.z, shape.halfW * 2 + 0.2, 1, shape.halfD * 2 + 0.2);
    } else if (shape.kind === 'circle') {
      const full = shape.r * 2 + 1.6;
      put(statics, UNIT_DISC, style.edgeMat, ox + shape.x, -0.03, shape.z, full, 1, full);
      const inner = shape.r * 2 + 0.1;
      put(statics, UNIT_DISC, style.floorMat, ox + shape.x, -0.022, shape.z, inner, 1, inner);
    } else {
      const dx = shape.x2 - shape.x1;
      const dz = shape.z2 - shape.z1;
      const len = Math.hypot(dx, dz) || 0.001;
      const ry = Math.atan2(dx, dz);
      const mx = (shape.x1 + shape.x2) / 2;
      const mz = (shape.z1 + shape.z2) / 2;
      put(statics, UNIT_PLANE, style.edgeMat, ox + mx, -0.03, mz, shape.r * 2 + 1.6, 1, len + 1.2, ry);
      put(statics, UNIT_DISC, style.edgeMat, ox + shape.x1, -0.029, shape.z1, shape.r * 2 + 1.6, 1, shape.r * 2 + 1.6);
      put(statics, UNIT_DISC, style.edgeMat, ox + shape.x2, -0.029, shape.z2, shape.r * 2 + 1.6, 1, shape.r * 2 + 1.6);
      put(statics, UNIT_PLANE, style.floorMat, ox + mx, -0.022, mz, shape.r * 2, 1, len, ry);
      put(statics, UNIT_DISC, style.floorMat, ox + shape.x1, -0.021, shape.z1, shape.r * 2, 1, shape.r * 2);
      put(statics, UNIT_DISC, style.floorMat, ox + shape.x2, -0.021, shape.z2, shape.r * 2, 1, shape.r * 2);
    }
  }
}

/** Merges every opaque MeshBasic glow into one mesh per material to keep draw calls low. */
function mergeGlowMeshes(glows: THREE.Group, name: string): void {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const remove: THREE.Mesh[] = [];
  glows.updateMatrixWorld(true);
  glows.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
    if (Array.isArray(obj.material)) return;
    const mat = obj.material as THREE.MeshBasicMaterial;
    if (mat.transparent) return;
    obj.updateMatrix();
    let geo = obj.geometry.clone();
    if (geo.index) {
      // Indexed primitives (boxes, cones) and polyhedra do not mix in a merge.
      const flat = geo.toNonIndexed();
      geo.dispose();
      geo = flat;
    }
    geo.applyMatrix4(obj.matrix);
    for (const attr of Object.keys(geo.attributes)) {
      if (attr !== 'position' && attr !== 'normal') geo.deleteAttribute(attr);
    }
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    let list = byMat.get(mat);
    if (!list) {
      list = [];
      byMat.set(mat, list);
    }
    list.push(geo);
    remove.push(obj);
  });
  for (const obj of remove) obj.removeFromParent();
  let index = 0;
  for (const [mat, list] of byMat) {
    const merged = mergeGeometries(list, false);
    for (const geo of list) geo.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = `${name}-glow-${index++}`;
    mesh.frustumCulled = false;
    glows.add(mesh);
  }
}

/** Standing torches from mapFeatures plus ONE flickering flame InstancedMesh per chamber. */
function addTorches(
  statics: THREE.Group,
  def: DungeonDef,
  P: Palette,
  flameColor: number,
  high?: (x: number, z: number) => boolean,
): THREE.InstancedMesh {
  const ox = def.originX;
  const torches = def.mapFeatures.filter((f) => f.kind === 'torch');
  const mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.5, 0),
    new THREE.MeshBasicMaterial({ color: flameColor, toneMapped: false, fog: false }),
    torches.length,
  );
  mesh.name = `TorchFlames-${def.id}`;
  mesh.frustumCulled = false;
  const base: Array<{ x: number; y: number; z: number; s: number; phase: number }> = [];
  const dummy = new THREE.Object3D();
  torches.forEach((t, i) => {
    const s = 0.34 + (i % 3) * 0.05;
    const bridgePost = high ? high(t.x, t.z) : false;
    let fx = ox + t.x;
    let fy = 2.6;
    let fz = t.z;
    if (bridgePost) {
      // Bridge rail posts stand on the deck and run from the floor to the flame.
      const h = 2.8;
      put(statics, UNIT_CYL, P.timber, ox + t.x, h * 0.5, t.z, 0.16, h, 0.16);
      put(statics, UNIT_BOX, P.darkMetal, ox + t.x, h - 0.32, t.z, 0.26, 0.24, 0.26);
      put(statics, UNIT_BOX, P.darkMetal, ox + t.x, h + 0.02, t.z, 0.34, 0.14, 0.34);
      fy = h + 0.34;
    } else {
      // Wall sconce fixed flush on the nearest interior wall face at y = 2.2.
      const wall = nearestDungeonWallPoint(def, t.x, t.z);
      const wx = wall.x + wall.nx * 0.08;
      const wz = wall.z + wall.nz * 0.08;
      const ry = Math.atan2(wall.nx, wall.nz);
      put(statics, UNIT_BOX, P.darkMetal, ox + wx, 2.2, wz, 0.26, 0.34, 0.16, ry);
      const arm = put(statics, UNIT_CYL, P.timber, ox + wx + wall.nx * 0.2, 2.24, wz + wall.nz * 0.2, 0.14, 0.34, 0.14);
      arm.quaternion.setFromUnitVectors(UNIT_Y_AXIS, new THREE.Vector3(wall.nx, 0, wall.nz));
      put(statics, UNIT_CYL, P.timber, ox + wx + wall.nx * 0.34, 2.34, wz + wall.nz * 0.34, 0.16, 0.3, 0.16);
      fx = ox + wx + wall.nx * 0.34;
      fy = 2.58;
      fz = wz + wall.nz * 0.34;
    }
    base.push({ x: fx, y: fy, z: fz, s, phase: i * 1.7 });
    dummy.position.set(fx, fy, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(s * 0.86, s * 1.4, s * 0.86);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.userData.base = base;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

const TORCH_DUMMY = new THREE.Object3D();

/** Animated flicker for the active chamber's torch flames only. No per-frame allocations. */
export function updateDungeonTorches(world: WorldBuilderThis, time: number): void {
  const id = world.activeDungeonId as string | null;
  if (!id) return;
  const chambers = world.dungeonChambers as Record<string, THREE.Group> | undefined;
  const chamber = chambers?.[id];
  if (!chamber) return;
  const mesh = chamber.getObjectByName(`TorchFlames-${id}`) as THREE.InstancedMesh | undefined;
  if (!mesh) return;
  const base = mesh.userData.base as Array<{ x: number; y: number; z: number; s: number; phase: number }> | undefined;
  if (!base) return;
  for (let i = 0; i < base.length; i++) {
    const b = base[i];
    const flick = 0.84 + 0.24 * Math.sin(time * 9.3 + b.phase) + 0.11 * Math.sin(time * 17.1 + b.phase * 2.3);
    const sway = Math.sin(time * 6.1 + b.phase * 1.3) * 0.12;
    TORCH_DUMMY.position.set(b.x + sway * 0.07, b.y + 0.05 * Math.sin(time * 11 + b.phase), b.z);
    TORCH_DUMMY.rotation.set(0, time * 1.4 + b.phase, sway);
    TORCH_DUMMY.scale.set(b.s * 0.86, b.s * 1.45 * flick, b.s * 0.86);
    TORCH_DUMMY.updateMatrix();
    mesh.setMatrixAt(i, TORCH_DUMMY.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/** Timber tunnel frame straddling a corridor: two posts, cross beam and pale brace. */
function addTimberFrame(
  statics: THREE.Group,
  ox: number,
  P: Palette,
  x: number,
  z: number,
  dx: number,
  dz: number,
  halfSpan: number,
  height: number,
  beamless = false,
): void {
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const ry = Math.atan2(ux, uz);
  const px = Math.cos(ry);
  const pz = -Math.sin(ry);
  for (const side of [-1, 1]) {
    const postX = x + side * halfSpan * px;
    const postZ = z + side * halfSpan * pz;
    put(statics, UNIT_CYL, P.timber, ox + postX, height / 2, postZ, 0.34, height, 0.34);
    put(statics, UNIT_BOX, P.darkMetal, ox + postX, 0.16, postZ, 0.46, 0.3, 0.46, ry);
    const brace = put(statics, UNIT_BOX, P.timber, ox + x + side * (halfSpan - 0.42) * px, height - 0.5, z + side * (halfSpan - 0.42) * pz, 0.2, 0.95, 0.24, ry);
    brace.rotation.z = side * 0.5;
  }
  // Goblin Warrens frames omit the low horizontal cross-beams that cut across the boss chamber camera.
  if (beamless) return;
  put(statics, UNIT_BOX, P.timber, ox + x, height + 0.06, z, halfSpan * 2 + 0.8, 0.34, 0.4, ry);
  put(statics, UNIT_BOX, P.lightWood, ox + x, height - 0.22, z, halfSpan * 2 + 0.3, 0.14, 0.26, ry);
}

/** Minecart rails and sleepers laid along a polyline of local tunnel points. */
function addRailPath(statics: THREE.Group, ox: number, P: Palette, points: Array<[number, number]>): void {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const ry = Math.atan2(dx, dz);
    const px = Math.cos(ry);
    const pz = -Math.sin(ry);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    for (const side of [-1, 1]) {
      put(statics, UNIT_BOX, P.railMetal, ox + mx + side * 0.62 * px, 0.07, mz + side * 0.62 * pz, 0.09, 0.1, len, ry);
    }
    const sleepers = Math.max(1, Math.round(len / 1.25));
    for (let s = 0; s < sleepers; s++) {
      const t = (s + 0.5) / sleepers;
      put(statics, UNIT_BOX, P.timber, ox + ax + dx * t, 0.045, az + dz * t, 1.9, 0.09, 0.2, ry);
    }
  }
}

/** Glowing crystal vein ore node with a solid collider. */
function addVein(
  world: WorldBuilderThis,
  statics: THREE.Group,
  glows: THREE.Group,
  ox: number,
  x: number,
  z: number,
  mat: THREE.MeshBasicMaterial,
  big: number,
  P: Palette,
  index: number,
): void {
  if (!propAllowed(x, z, 0.9)) return;
  addGroundedProp(statics, glows, (s, g) => {
    put(s, UNIT_ROCK, P.mineRock, ox + x, 0.45, z, 2.1, 1.3, 2.1, index * 1.1);
    put(s, UNIT_ROCK_SMALL, P.mineWall, ox + x + 0.6, 0.3, z - 0.5, 1.2, 0.9, 1.2, index * 0.7);
    const offsets: Array<[number, number, number, number, number]> = [
      [0, 0.55, 0, 0.58, 1.08],
      [0.46, 0.42, 0.22, 0.37, 0.74],
      [-0.42, 0.38, 0.2, 0.34, 0.66],
      [0.14, 0.34, -0.46, 0.32, 0.62],
    ];
    offsets.forEach(([dx, dy, dz, w, h], ci) => {
      const tiltZ = ((ci % 3) - 1) * 0.22;
      const tiltX = (((ci + index) % 3) - 1) * 0.18;
      put(
        g,
        UNIT_OCTA,
        mat,
        ox + x + dx * big,
        dy * big + 0.42,
        z + dz * big,
        w * big,
        h * big,
        w * big,
        ci * 0.8 + index,
        tiltX,
        tiltZ,
      );
    });
  });
  solid(world, ox + x, z, 0.9, 'dungeon-ore');
}

function addStalagmite(
  world: WorldBuilderThis,
  statics: THREE.Group,
  ox: number,
  x: number,
  z: number,
  s: number,
  P: Palette,
  index: number,
  collider = true,
): void {
  if (!propAllowed(x, z, s * 0.8)) return;
  addGroundedProp(statics, new THREE.Group(), (sGroup) => {
    put(sGroup, UNIT_CONE, P.mineRock, ox + x, s * 1.25, z, s * 1.15, s * 2.5, s * 1.15, index * 0.9);
    put(sGroup, UNIT_ROCK, P.mineRock, ox + x + 0.3, 0.32, z - 0.2, s * 1.5, s * 0.95, s * 1.5, index * 1.3);
    put(sGroup, UNIT_ROCK_SMALL, P.mineWall, ox + x - 0.55, 0.24, z + 0.45, s * 0.95, s * 0.68, s * 0.95, index * 0.5);
  });
  if (collider) solid(world, ox + x, z, s * 0.8, 'dungeon-rock');
}

function addCryptPillar(
  world: WorldBuilderThis,
  statics: THREE.Group,
  glows: THREE.Group,
  ox: number,
  x: number,
  z: number,
  P: Palette,
  index: number,
): void {
  if (!propAllowed(x, z, 0.8)) return;
  addGroundedProp(statics, glows, (s, g) => {
    put(s, UNIT_BOX, P.darkStone, ox + x, 0.2, z, 1.55, 0.4, 1.55);
    put(s, UNIT_BOX, P.cryptPillar, ox + x, 2.45, z, 1.0, 4.3, 1.0);
    put(s, UNIT_BOX, P.darkStone, ox + x, 4.75, z, 1.36, 0.32, 1.36);
    put(s, UNIT_CYL, P.darkMetal, ox + x, 5.06, z, 1.15, 0.3, 1.15);
    put(g, UNIT_OCTA, index % 2 === 0 ? P.glowViolet : P.glowOrange, ox + x, 5.55, z, 0.46, 0.7, 0.46);
  });
  solid(world, ox + x, z, 0.8, 'dungeon-pillar');
}

function addSarcophagus(
  world: WorldBuilderThis,
  statics: THREE.Group,
  ox: number,
  x: number,
  z: number,
  ry: number,
  P: Palette,
): void {
  if (!propAllowed(x, z, 1.02)) return;
  addGroundedProp(statics, new THREE.Group(), (s) => {
    put(s, UNIT_BOX, P.cryptPillar, ox + x, 0.34, z, 1.22, 0.68, 2.4, ry);
    put(s, UNIT_BOX, P.sarcophagus, ox + x, 0.74, z, 1.36, 0.16, 2.56, ry);
    put(s, UNIT_BOX, P.darkStone, ox + x, 0.86, z, 0.8, 0.1, 0.5, ry);
    put(s, UNIT_ROCK_SMALL, P.bone, ox + x, 0.95, z, 0.34, 0.3, 0.34, ry);
  });
  solid(world, ox + x, z, 1.02, 'dungeon-prop');
}

/** Glowing crystal cluster hugged against a dungeon wall/rim. */
function addCrystalCluster(
  world: WorldBuilderThis,
  statics: THREE.Group,
  glows: THREE.Group,
  ox: number,
  x: number,
  z: number,
  mat: THREE.MeshBasicMaterial,
  P: Palette,
  scale = 1,
  index = 0,
): void {
  if (!propAllowed(x, z, 0.46 * scale)) return;
  addGroundedProp(statics, glows, (s, g) => {
    put(s, UNIT_ROCK_SMALL, P.mineRock, ox + x, 0.26 * scale, z, 1.15 * scale, 0.62 * scale, 1.0 * scale, index * 0.9);
    put(s, UNIT_ROCK_SMALL, P.mineWall, ox + x + 0.35 * scale, 0.2 * scale, z - 0.22 * scale, 0.62 * scale, 0.48 * scale, 0.58 * scale, index * 0.4);
    const shards: Array<[number, number, number, number, number, number, number]> = [
      [0, 0.48, 0, 0.34, 0.9, 0.34, 0.12],
      [0.34, 0.34, 0.18, 0.24, 0.62, 0.24, -0.38],
      [-0.32, 0.32, 0.14, 0.22, 0.56, 0.22, 0.42],
      [0.1, 0.28, -0.34, 0.2, 0.5, 0.2, 0.22],
    ];
    shards.forEach(([dx, dy, dz, sx, sy, sz, rz], si) => {
      put(
        g,
        UNIT_OCTA,
        mat,
        ox + x + dx * scale,
        dy * scale,
        z + dz * scale,
        sx * scale,
        sy * scale,
        sz * scale,
        index * 0.7 + si * 0.5,
        0,
        rz,
      );
    });
  });
  solid(world, ox + x, z, 0.46 * scale, 'dungeon-crystal');
}

/** Wall-bracket torch (flame uses the chamber glow palette). */
function addWallTorch(
  statics: THREE.Group,
  glows: THREE.Group,
  ox: number,
  x: number,
  z: number,
  faceX: number,
  P: Palette,
  flameMat: THREE.MeshBasicMaterial,
): void {
  put(statics, UNIT_BOX, P.darkMetal, ox + x, 2.2, z, 0.18, 0.38, 0.22);
  const arm = put(statics, UNIT_CYL, P.timber, ox + x + faceX * 0.2, 2.22, z, 0.14, 0.5, 0.14);
  arm.quaternion.setFromUnitVectors(UNIT_Y_AXIS, new THREE.Vector3(faceX, 0, 0));
  put(statics, UNIT_CYL, P.timber, ox + x + faceX * 0.38, 2.36, z, 0.16, 0.34, 0.16);
  put(glows, UNIT_OCTA, flameMat, ox + x + faceX * 0.38, 2.6, z, 0.18, 0.34, 0.18);
  put(glows, UNIT_OCTA, P.glowWarm, ox + x + faceX * 0.38, 2.55, z, 0.1, 0.2, 0.1);
}

function addChest(
  world: WorldBuilderThis,
  statics: THREE.Group,
  glows: THREE.Group,
  ox: number,
  x: number,
  z: number,
  ry: number,
  index: number,
  P: Palette,
): void {
  const wx = ox + x;
  addGroundedProp(statics, glows, (s, g) => {
    put(s, UNIT_BOX, P.chestWood, wx, 0.36, z, 1.35, 0.66, 0.86, ry);
    put(s, UNIT_BOX, P.chestWood, wx, 0.78, z, 1.42, 0.24, 0.92, ry);
    put(s, UNIT_BOX, P.darkMetal, wx - 0.4, 0.5, z, 0.14, 0.94, 0.96, ry);
    put(s, UNIT_BOX, P.darkMetal, wx + 0.4, 0.5, z, 0.14, 0.94, 0.96, ry);
    put(s, UNIT_BOX, P.chestGold, wx + Math.sin(ry) * 0.46, 0.62, z + Math.cos(ry) * 0.46, 0.26, 0.3, 0.12, ry);
    put(g, UNIT_OCTA, P.glowGold, wx, 0.98, z, 0.2, 0.32, 0.2, index * 0.9);
  });
  solid(world, wx, z, 0.82, 'dungeon-prop');
}

function addCage(world: WorldBuilderThis, statics: THREE.Group, ox: number, x: number, z: number, dir: number, P: Palette): void {
  if (!propAllowed(x, z, 1.4)) return;
  addGroundedProp(statics, new THREE.Group(), (s) => {
    put(s, UNIT_CYL, P.timber, ox + x, 2.1, z, 0.3, 4.2, 0.3);
    put(s, UNIT_BOX, P.timber, ox + x + dir * 0.7, 3.95, z, 1.5, 0.18, 0.2);
    const cageX = ox + x + dir * 1.3;
    put(s, UNIT_BOX, P.darkMetal, cageX, 2.55, z, 0.82, 0.1, 0.82);
    put(s, UNIT_BOX, P.darkMetal, cageX, 3.4, z, 0.82, 0.1, 0.82);
    for (const [dx, dz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]] as const) {
      put(s, UNIT_BOX, P.darkMetal, cageX + dx, 2.98, z + dz, 0.09, 0.86, 0.09);
    }
    put(s, UNIT_BOX, P.darkMetal, cageX, 3.75, z, 0.06, 0.6, 0.06);
    put(s, UNIT_ROCK_SMALL, P.bone, cageX, 2.78, z, 0.28, 0.26, 0.28);
  });
  solid(world, ox + x, z, 0.38, 'dungeon-prop');
}

function addBonePile(
  statics: THREE.Group,
  x: number,
  z: number,
  seed: number,
  boneMat: THREE.Material,
): void {
  put(statics, UNIT_BOX, boneMat, x, 0.09, z, 0.72, 0.12, 0.14, seed);
  put(statics, UNIT_BOX, boneMat, x + 0.34, 0.1, z - 0.18, 0.6, 0.11, 0.12, seed + 0.8);
  put(statics, UNIT_BOX, boneMat, x - 0.3, 0.09, z + 0.22, 0.56, 0.11, 0.12, seed + 1.7);
  put(statics, UNIT_ROCK_SMALL, boneMat, x + 0.08, 0.19, z - 0.2, 0.3, 0.26, 0.3, seed);
  put(statics, UNIT_ROCK_SMALL, boneMat, x - 0.12, 0.19, z + 0.14, 0.28, 0.24, 0.28, seed + 2.1);
}

/** Glowing exit ladder with a pale floor ring so the way out reads clearly. */
function addExitLadder(
  statics: THREE.Group,
  glows: THREE.Group,
  def: DungeonDef,
  P: Palette,
): void {
  const ex = def.exit.x;
  const ez = def.exit.z;
  addGroundedProp(statics, glows, (s, g) => {
    for (const side of [-1, 1]) {
      put(s, UNIT_BOX, P.lightWood, ex + side * 0.44, 1.75, ez, 0.14, 3.5, 0.14);
    }
    for (let i = 0; i < 7; i++) {
      put(s, UNIT_BOX, P.timber, ex, 0.38 + i * 0.44, ez, 0.92, 0.1, 0.12);
    }
    put(s, UNIT_BOX, P.darkMetal, ex, 3.58, ez, 1.14, 0.16, 0.24);
    put(g, UNIT_RING, P.ringPale, ex, 0.06, ez, 1.35, 1, 1.35);
    put(g, UNIT_BOX, P.glowPale, ex, 3.46, ez + 0.02, 0.34, 0.22, 0.34);
  });
}

/** Caldera exit portal: glowing torus ring with a soft additive disc. */
function addExitPortal(
  statics: THREE.Group,
  glows: THREE.Group,
  def: DungeonDef,
  P: Palette,
): void {
  const ex = def.exit.x;
  const ez = def.exit.z;
  addGroundedProp(statics, glows, (s, g) => {
    put(s, UNIT_BOX, P.obsidian, ex, 0.28, ez, 2.6, 0.56, 0.9);
    put(s, UNIT_BOX, P.obsidianEdge, ex - 1.0, 1.05, ez, 0.42, 1.1, 0.5);
    put(s, UNIT_BOX, P.obsidianEdge, ex + 1.0, 1.05, ez, 0.42, 1.1, 0.5);
    put(g, UNIT_TORUS, P.glowLavaHot, ex, 1.85, ez, 1.28, 1.28, 1.28);
    put(g, UNIT_FACE_CIRCLE, P.portalDisc, ex, 1.85, ez - 0.02, 1.24, 1.24, 1);
    put(g, UNIT_FACE_CIRCLE, P.portalCore, ex, 1.85, ez + 0.02, 0.82, 0.82, 1);
    put(g, UNIT_RING, P.ringAmber, ex, 0.58, ez, 2.2, 1, 2.2);
  });
}

// ---------------------------------------------------------------------------
// 1) Dwarven Deep Mine
// ---------------------------------------------------------------------------

function buildMine(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  buildShapeFloors(statics, def, { voidMat: P.mineRock, floorMat: P.mineFloor, edgeMat: P.mineDirt });

  // Dirt patches and the Stone Golem boss cavern floor with its amber rune ring.
  put(statics, UNIT_DISC, P.mineBossFloor, ox, -0.012, -10, 33.0, 1, 33.0);
  put(statics, UNIT_DISC, P.mineDirt, ox + 22, -0.011, 3, 8.6, 1, 8.6);
  put(statics, UNIT_DISC, P.mineDirt, ox + 7.5, -0.011, 0, 7.2, 1, 7.2);
  put(statics, UNIT_DISC, P.mineDirt, ox + 1.5, -0.011, 18, 12.5, 1, 6.2);
  put(glows, UNIT_RUNE_RING, P.ringAmber, ox, 0.02, -10, 14.2, 1, 14.2);

  buildShapeWalls(statics, def, {
    mat: P.mineWall,
    baseMat: P.mineRock,
    rockMat: P.mineRock,
    height: 5.0,
    thickness: 1.05,
    vary: 1.7,
    decor: 'rock',
    seed: 11.7,
  });

  // Timber tunnel supports straddling every corridor.
  addTimberFrame(statics, ox, P, 0, 14.1, 0, 1, 3.7, 3.6);
  addTimberFrame(statics, ox, P, -2.5, 12, -5, -4, 3.45, 3.4);
  addTimberFrame(statics, ox, P, -7, 7.75, -4, -4.5, 3.45, 3.4);
  addTimberFrame(statics, ox, P, -10, 3.25, -2, -4.5, 3.15, 3.3);
  addTimberFrame(statics, ox, P, -9, -0.75, 4, -3.5, 3.15, 3.3);
  addTimberFrame(statics, ox, P, 11.5, 13.75, 7, -3.5, 3.05, 3.2);
  addTimberFrame(statics, ox, P, 17, 9.5, 4, -5, 3.05, 3.2);
  addTimberFrame(statics, ox, P, -2, 8.75, 6, -2.5, 2.95, 3.1);
  addTimberFrame(statics, ox, P, 3.5, 5.25, 5, -4.5, 2.95, 3.1);

  // Minecart tracks from the entry hall through the tunnels into the boss cavern.
  addRailPath(statics, ox, P, [[0, 21.8], [0, 14], [-5, 10], [-9, 5.5], [-11, 1], [-7, -2.5], [-3, -7.5]]);

  // Static minecart beside the entry hall tracks (Box3-snapped to the floor).
  const cartX = ox - 4.9;
  const cartZ = 16.1;
  if (propAllowed(cartX - ox, cartZ, 1.02)) {
    addGroundedProp(statics, glows, (s) => {
      put(s, UNIT_BOX, P.railMetal, cartX, 0.58, cartZ, 1.25, 0.75, 1.9);
      put(s, UNIT_BOX, P.darkMetal, cartX, 0.86, cartZ, 1.02, 0.16, 1.66);
      put(s, UNIT_ROCK_SMALL, P.mineRock, cartX - 0.22, 1.02, cartZ + 0.3, 0.5, 0.36, 0.5);
      put(s, UNIT_ROCK_SMALL, P.mineRock, cartX + 0.26, 1.04, cartZ - 0.26, 0.46, 0.34, 0.46);
      for (const dx of [-0.46, 0.46]) {
        for (const dz of [-0.62, 0.62]) {
          put(s, UNIT_CYL, P.darkMetal, cartX + dx, 0.24, cartZ + dz, 0.36, 0.16, 0.36, 0, 0, Math.PI / 2);
        }
      }
    });
    solid(this, cartX, cartZ, 1.02, 'dungeon-prop');
  }

  // Stalagmites and rock outcrops in the rooms (never in the tunnels).
  const stal: Array<[number, number, number]> = [
    [20.3, 2.2, 0.6],
    [23.2, 5.6, 0.55],
    [10.2, 0.2, 0.7],
    [-10.2, 0.2, 0.7],
    [-10.0, -20.2, 0.72],
    [10.0, -20.2, 0.72],
  ];
  stal.forEach(([sx, sz, ss], i) => addStalagmite(this, statics, ox, sx, sz, ss, P, i));

  // Glowing Mithril / Adamantite / Gem veins from the map features.
  const veinMats = [P.glowMithril, P.glowGem, P.glowMithril, P.glowAdamantite, P.glowGem, P.glowAdamantite, P.glowMithril, P.glowGem];
  let vi = 0;
  for (const f of def.mapFeatures) {
    if (f.kind !== 'vein') continue;
    addVein(this, statics, glows, ox, f.x, f.z, veinMats[vi % veinMats.length], 0.9 + (vi % 3) * 0.06, P, vi);
    vi++;
  }

  // Banner stones flanking the boss cavern approach.
  for (const side of [-1, 1]) {
    put(statics, UNIT_BOX, P.mineWall, ox + side * 11.2, 1.5, -18.2, 1.6, 3.0, 1.2, side * 0.12);
    put(glows, UNIT_BOX, P.glowWarm, ox + side * 11.2, 2.3, -17.55, 0.3, 0.5, 0.06);
  }

  // Small crystals glinting on the tunnel walls.
  put(glows, UNIT_OCTA, P.glowMithril, ox - 12.1, 2.4, 5.4, 0.3, 0.56, 0.3, 0.4, 0, 0.5);
  put(glows, UNIT_OCTA, P.glowAdamantite, ox + 18.4, 2.5, 6.4, 0.3, 0.54, 0.3, 1.1, 0, -0.5);
  put(glows, UNIT_OCTA, P.glowGem, ox + 3.4, 2.3, 9.2, 0.28, 0.5, 0.28, 0.7, 0, 0.4);
  // Extra timber entry support and glowing crystal clusters on the cavern rim.
  addTimberFrame(statics, ox, P, 0, 17.4, 0, 1, 3.85, 3.5);
  addCrystalCluster(this, statics, glows, ox, 14.2, -4.8, P.glowMithril, P, 1.05, 1);
  addCrystalCluster(this, statics, glows, ox, -14.2, -4.8, P.glowAdamantite, P, 0.95, 2);
  addCrystalCluster(this, statics, glows, ox, 14.2, -15.2, P.glowGem, P, 0.9, 3);

  return addTorches(statics, def, P, 0xffc46a);
}

// ---------------------------------------------------------------------------
// 2) Shadow Crypt
// ---------------------------------------------------------------------------

function buildCrypt(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  buildShapeFloors(statics, def, { voidMat: P.darkStone, floorMat: P.cryptFloorAlt, edgeMat: P.darkStone });

  // Checker flagstones down the pillared nave.
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 8; col++) {
      const tx = -6.5 + col * 1.86;
      const tz = 7.9 + row * 1.62;
      const mat = (row + col) % 2 === 0 ? P.cryptFloor : P.cryptFloorAlt;
      put(statics, UNIT_BOX, mat, ox + tx, 0.0, tz, 1.78, 0.05, 1.54);
    }
  }
  // Entry vestibule slabs.
  for (let i = 0; i < 7; i++) {
    put(statics, UNIT_BOX, i % 2 ? P.cryptFloor : P.cryptFloorAlt, ox + 1.5 - 6.6 + i * 2.2, 0.0, 19.3, 2.05, 0.045, 5.6);
  }
  // Relic tomb dais and slabs.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.4;
    put(statics, UNIT_BOX, i % 2 ? P.cryptFloor : P.cryptFloorAlt, ox - 12 + Math.cos(a) * 2.9, 0.0, 2 + Math.sin(a) * 2.9, 1.9, 0.045, 1.5, -a + 0.3);
  }

  // Swamp Lich boss chamber: raised circular dais with violet rune rings.
  put(glows, UNIT_RUNE_RING, P.ringViolet, ox, 0.015, -10, 14.2, 1, 14.2);
  put(statics, UNIT_CYL, P.cryptPillar, ox, 0.03, -10, 22.6, 0.16, 22.6);
  put(statics, UNIT_DISC, P.cryptFloor, ox, 0.115, -10, 21.6, 1, 21.6);
  put(glows, UNIT_RUNE_RING, P.ringViolet, ox, 0.14, -10, 12.4, 1, 12.4);

  buildShapeWalls(statics, def, {
    mat: P.cryptWall,
    baseMat: P.darkStone,
    rockMat: P.darkStone,
    height: 4.6,
    thickness: 0.85,
    vary: 0.4,
    decor: 'brick',
    seed: 31.1,
  });

  // Nave pillars with braziers (from map features).
  let pi = 0;
  for (const f of def.mapFeatures) {
    if (f.kind !== 'pillar') continue;
    addCryptPillar(this, statics, glows, ox, f.x, f.z, P, pi++);
  }

  // Grand arched doorway into the Swamp Lich chamber (z ~ 6.9).
  {
    const archZ = 6.9;
    const half = 3.35;
    const h = 4.0;
    for (const side of [-1, 1]) {
      put(statics, UNIT_BOX, P.darkStone, ox + side * half, 0.22, archZ, 1.35, 0.44, 1.4);
      put(statics, UNIT_BOX, P.cryptPillar, ox + side * half, h / 2, archZ, 1.05, h, 1.05);
      put(statics, UNIT_BOX, P.darkStone, ox + side * half, h + 0.14, archZ, 1.3, 0.28, 1.3);
      put(glows, UNIT_OCTA, P.glowViolet, ox + side * half, 2.2, archZ + 0.56, 0.18, 0.4, 0.1);
      solid(this, ox + side * half, archZ, 0.55, 'dungeon-prop');
    }
    put(statics, UNIT_BOX, P.cryptWall, ox, h + 0.52, archZ, half * 2 + 1.7, 0.72, 1.15);
    put(statics, UNIT_BOX, P.darkStone, ox, h + 0.92, archZ, half * 2 + 2.2, 0.22, 1.35);
    const key = put(statics, UNIT_OCTA, P.glowViolet, ox, h + 0.6, archZ + 0.6, 0.34, 0.5, 0.16);
    key.rotation.y = 0.0;
  }

  // Sarcophagi in the side tombs.
  const tombs: Array<[number, number, number]> = [
    [-13.6, 12.0, 0],
    [-13.6, 15.0, 0],
    [11.5, 8.6, 0],
    [13.2, 12.3, Math.PI / 2],
    [-11.0, 11.6, Math.PI / 2],
    [8.9, 12.7, Math.PI / 2],
  ];
  for (const [tx, tz, ry] of tombs) addSarcophagus(this, statics, ox, tx, tz, ry, P);
  // Wall torches along the pillared nave.
  for (const side of [-1, 1]) {
    for (const tz of [9.6, 13.4]) {
      addWallTorch(statics, glows, ox, side * 7.9, tz, -side, P, P.glowViolet);
    }
  }

  // Quest Relic Altar (matches the relic_altar station in config.ts).
  const relic = STATION_BY_ID.get('relic_altar');
  if (relic) {
    const rx = relic.x;
    const rz = relic.z;
    put(statics, UNIT_BOX, P.darkStone, rx, 0.24, rz, 1.7, 0.48, 1.7);
    put(statics, UNIT_CYL, P.cryptPillar, rx, 0.95, rz, 1.0, 1.0, 1.0);
    put(statics, UNIT_BOX, P.cryptPillar, rx, 1.55, rz, 1.5, 0.18, 1.5);
    put(statics, UNIT_BOX, P.darkStone, rx, 1.68, rz, 0.9, 0.1, 0.9);
    for (const [dx, dz] of [[-0.78, -0.78], [0.78, -0.78], [-0.78, 0.78], [0.78, 0.78]] as const) {
      put(statics, UNIT_CYL, P.lightWood, rx + dx, 1.82, rz + dz, 0.14, 0.34, 0.14);
      put(glows, UNIT_OCTA, P.glowGold, rx + dx, 2.07, rz + dz, 0.14, 0.26, 0.14);
    }
    put(glows, UNIT_OCTA, P.glowGold, rx, 2.22, rz, 0.56, 0.95, 0.56, 0.4);
    put(glows, UNIT_TORUS, P.glowGold, rx, 2.22, rz, 0.62, 0.62, 0.62, 0, Math.PI / 2, 0);
    put(glows, UNIT_RING, P.ringAmber, rx, 0.05, rz, 2.5, 1, 2.5);
    solid(this, rx, rz, 0.98, 'dungeon-relic');
  }

  // Bone piles in corners and alcoves.
  const bones: Array<[number, number]> = [
    [-6.6, 7.3],
    [6.6, 16.6],
    [-14.6, 0.6],
    [13.8, 7.9],
    [-0.6, -23.6],
    [3.8, 17.8],
  ];
  bones.forEach(([bx, bz], i) => addBonePile(statics, ox + bx, bz, i * 1.3, P.bone));

  // Ghost lights drifting through the crypt.
  const ghosts: Array<[number, number, number]> = [
    [-4.6, 8.2, 2.4],
    [4.6, 15.2, 2.6],
    [-11.8, 6.6, 2.3],
    [9.6, 10.6, 2.5],
    [-10.5, -3, 2.7],
    [10.5, -5, 2.5],
    [-4, -18, 2.9],
    [4.5, -19.5, 2.7],
    [0, 2.5, 2.4],
    [0, 12, 2.8],
  ];
  ghosts.forEach(([gx, gz, gy], i) => {
    put(glows, UNIT_OCTA, P.glowViolet, ox + gx, gy, gz, 0.36, 0.56, 0.36, i * 0.7, 0.2, 0.3);
  });

  // Boss chamber braziers around the dais edge.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * (Math.PI / 2);
    const bx = ox + Math.cos(a) * 10.6;
    const bz = -10 + Math.sin(a) * 10.6;
    put(statics, UNIT_CYL, P.darkStone, bx, 0.55, bz, 0.72, 1.0, 0.72);
    put(glows, UNIT_OCTA, P.glowViolet, bx, 1.32, bz, 0.5, 0.78, 0.5);
  }

  return addTorches(statics, def, P, 0xff9a52);
}

// ---------------------------------------------------------------------------
// 3) Goblin Warrens
// ---------------------------------------------------------------------------

function buildWarrens(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  buildShapeFloors(statics, def, { voidMat: P.warrenDark, floorMat: P.warrenFloor, edgeMat: P.warrenDark });

  // Worn path discs along the twisting passages, dens and boss floor.
  const path: Array<[number, number, number]> = [
    [0, 14, 3.4],
    [4, 10.8, 3.2],
    [9.6, 7.6, 3.0],
    [8.6, 2.8, 3.0],
  ];
  for (const [px, pz, r] of path) put(statics, UNIT_DISC, P.warrenPath, ox + px, -0.012, pz, r * 1.62, 1, r * 1.62);
  put(statics, UNIT_DISC, P.warrenPath, ox + 1.5, -0.012, 18, 16, 1, 7);
  put(statics, UNIT_DISC, P.warrenPath, ox - 9.5, -0.012, 11.5, 6.2, 1, 6.2);
  put(statics, UNIT_DISC, P.warrenPath, ox + 15.5, -0.012, 12.5, 5.6, 1, 5.6);
  put(statics, UNIT_DISC, P.warrenPath, ox, -0.012, -10, 25.5, 1, 25.5);
  put(glows, UNIT_RUNE_RING, P.ringAmber, ox, 0.015, -10, 13.4, 1, 13.4);

  buildShapeWalls(statics, def, {
    mat: P.warrenWall,
    baseMat: P.warrenDark,
    rockMat: P.warrenWall,
    height: 4.9,
    thickness: 1.12,
    vary: 1.6,
    decor: 'lump',
    seed: 53.3,
  });

  // Timber support frames along the passages.
  addTimberFrame(statics, ox, P, 0, 14.2, 0, 1, 3.8, 3.4, true);
  addTimberFrame(statics, ox, P, 2, 12.4, 4, -3.2, 3.35, 3.3, true);
  addTimberFrame(statics, ox, P, 6.8, 9.2, 5.6, -3.2, 3.15, 3.2, true);
  addTimberFrame(statics, ox, P, 9.1, 5.2, -1, -4.8, 3.15, 3.2, true);

  // Loot chests in the side dens.
  let ci = 0;
  for (const f of def.mapFeatures) {
    if (f.kind !== 'chest') continue;
    addChest(this, statics, glows, ox, f.x, f.z, ci % 2 === 0 ? 0.32 : -0.38, ci, P);
    ci++;
  }

  // Extra timber entry support and glowing crystal clusters in the dens.
  addTimberFrame(statics, ox, P, 0, 17.4, 0, 1, 3.9, 3.5, true);
  addCrystalCluster(this, statics, glows, ox, -7.0, 17.0, P.glowMithril, P, 0.92, 4);
  addCrystalCluster(this, statics, glows, ox, -12.7, 10.1, P.glowGem, P, 0.86, 5);
  addCrystalCluster(this, statics, glows, ox, 10.5, -19.9, P.glowOrange, P, 0.95, 6);
  addCrystalCluster(this, statics, glows, ox, -10.5, -19.9, P.glowAdamantite, P, 0.9, 7);

  // Hanging cages on posts in the Warlord den.
  addCage(this, statics, ox, 3.5, 3.0, 1, P);
  addCage(this, statics, ox, -3.5, 3.0, -1, P);

  // Skull totem stakes around the boss den rim.
  for (const [sx, sz] of [[9.47, -0.53], [-9.47, -0.53], [-9.47, -19.47], [9.47, -19.47]] as const) {
    put(statics, UNIT_CYL, P.timber, ox + sx, 1.35, sz, 0.26, 2.7, 0.26);
    put(statics, UNIT_ROCK_SMALL, P.bone, ox + sx, 2.86, sz, 0.44, 0.4, 0.44);
    const horn = put(statics, UNIT_CONE, P.bone, ox + sx + Math.sign(sx) * 0.36, 2.98, sz, 0.16, 0.5, 0.16);
    horn.rotation.z = Math.sign(sx) * -0.9;
    put(glows, UNIT_OCTA, P.glowOrange, ox + sx, 2.74, sz + 0.32, 0.12, 0.14, 0.08);
    solid(this, ox + sx, sz, 0.34, 'dungeon-prop');
  }

  // Bone piles scattered through the warren.
  const bones: Array<[number, number]> = [
    [-6.4, 14.8],
    [8.8, 21.0],
    [-6.6, 21.8],
    [3.8, 17.2],
    [-12.3, 13.6],
    [16.9, 12.0],
    [-4.5, 1.5],
    [11.8, -8.5],
    [-9.5, -21.0],
  ];
  bones.forEach(([bx, bz], i) => addBonePile(statics, ox + bx, bz, i * 1.4, P.bone));

  // Skull totems flanking the tunnel mouth into the boss den.
  for (const side of [-1, 1]) {
    const tx = side * 11.2;
    const tz = 3.6;
    put(statics, UNIT_CYL, P.timber, ox + tx, 1.2, tz, 0.22, 2.4, 0.22);
    put(statics, UNIT_ROCK_SMALL, P.bone, ox + tx, 2.5, tz, 0.36, 0.34, 0.36);
    put(glows, UNIT_OCTA, P.glowOrange, ox + tx, 2.42, tz + 0.26, 0.1, 0.12, 0.07);
  }

  return addTorches(statics, def, P, 0xff9b3d);
}

// ---------------------------------------------------------------------------
// 4) Dragon's Caldera
// ---------------------------------------------------------------------------

function buildCaldera(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  const b = def.bounds;
  const cxm = (b.minX + b.maxX) / 2;
  const czm = (b.minZ + b.maxZ) / 2;

  // Glowing magma sea under everything, then obsidian floors above it.
  put(glows, UNIT_PLANE, P.glowLava, cxm, -0.34, czm, b.maxX - b.minX + 8, 1, b.maxZ - b.minZ + 8);
  buildShapeFloors(statics, def, { voidMat: null, floorMat: P.obsidian, edgeMat: P.obsidianEdge });

  // Glowing lava pools scattered around the walkable obsidian.
  let li = 0;
  for (const f of def.mapFeatures) {
    if (f.kind !== 'lava') continue;
    const r = f.r ?? 4;
    put(glows, UNIT_DISC, P.lavaPatch, ox + f.x, -0.31, f.z, r * 2.3, 1, r * 2.0);
    put(glows, UNIT_DISC, P.glowLavaHot, ox + f.x, -0.3, f.z, r * 0.9, 1, r * 0.78);
    put(statics, UNIT_ROCK, P.basalt, ox + f.x + r * 0.45, 0.1, f.z - r * 0.3, r * 0.5, r * 0.34, r * 0.45, li * 1.3);
    put(statics, UNIT_ROCK_SMALL, P.lavaRock, ox + f.x - r * 0.4, 0.06, f.z + r * 0.42, r * 0.32, r * 0.26, r * 0.3, li * 0.7);
    li++;
  }

  buildShapeWalls(statics, def, {
    mat: P.obsidian,
    baseMat: P.obsidianEdge,
    rockMat: P.basalt,
    height: 5.2,
    thickness: 1.0,
    vary: 1.1,
    decor: 'rock',
    seed: 71.9,
  });

  // Narrow obsidian bridge deck from the entry ledge to the arena rim.
  put(statics, UNIT_BOX, P.obsidian, ox, 0.02, 9.65, 4.0, 0.22, 10.6);
  put(statics, UNIT_BOX, P.obsidianEdge, ox, 0.145, 9.65, 3.6, 0.04, 10.1);
  for (let i = 0; i < 8; i++) {
    put(statics, UNIT_BOX, P.obsidianEdge, ox, 0.165, 5.0 + i * 1.28, 3.65, 0.05, 0.24);
  }
  for (const side of [-1, 1]) {
    put(statics, UNIT_BOX, P.obsidianEdge, ox + side * 2.02, 0.3, 9.65, 0.34, 0.5, 10.4);
    put(statics, UNIT_BOX, P.obsidian, ox + side * 2.2, 0.62, 9.65, 0.2, 0.16, 10.4);
    rail(this, ox + side * 2.14, 4.6, ox + side * 2.14, 14.7, 0.2, 'dungeon-railing');
    for (let i = 0; i < 4; i++) {
      put(glows, UNIT_OCTA, P.glowLavaHot, ox + side * 2.2, 0.82, 5.2 + i * 2.9, 0.2, 0.3, 0.2);
    }
  }

  // Circular Ember Dragon raid arena: obsidian rings, amber rune ring, lava cracks.
  put(statics, UNIT_DISC, P.obsidianEdge, ox, -0.012, -8, 28.6, 1, 28.6);
  put(statics, UNIT_DISC, P.obsidian, ox, -0.008, -8, 26.4, 1, 26.4);
  put(glows, UNIT_RUNE_RING, P.ringAmber, ox, 0.012, -8, 13.2, 1, 13.2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    put(glows, UNIT_BOX, P.glowLavaHot, ox + Math.cos(a) * 9.4, 0.022, -8 + Math.sin(a) * 9.4, 0.26, 0.03, 1.9, -a + Math.PI / 2);
  }
  put(glows, UNIT_RUNE_RING, P.glowLavaHot, ox, 0.016, -8, 4.47, 1, 4.47);

  // Obsidian rim pillars with lava-glowing caps.
  const rimPillars: Array<[number, number]> = [[15.0, -8], [-15.0, -8], [0, -23.0]];
  for (const a of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    rimPillars.push([Math.cos(a) * 14.8, -8 + Math.sin(a) * 14.8]);
  }
  rimPillars.forEach(([px, pz], index) => {
    const height = index % 2 === 0 ? 2.9 : 2.5;
    put(statics, UNIT_BOX, P.obsidian, ox + px, height / 2, pz, 0.95, height, 0.95, index * 0.18);
    put(statics, UNIT_BOX, P.obsidianEdge, ox + px, height + 0.08, pz, 1.15, 0.22, 1.15, index * 0.18);
    put(glows, UNIT_OCTA, P.glowLavaHot, ox + px, height + 0.42, pz, 0.34, 0.54, 0.34);
    put(glows, UNIT_BOX, P.glowLava, ox + px, height * 0.62, pz, 0.16, 0.64, 0.16, index * 0.18);
    solid(this, ox + px, pz, 0.5, 'dungeon-pillar');
  });

  // Lava falls pouring down the far arena wall.
  for (const deg of [250, 290]) {
    const a = (deg * Math.PI) / 180;
    const lx = Math.cos(a) * 15.2;
    const lz = -8 + Math.sin(a) * 15.2;
    const fall = put(glows, UNIT_WALL_PLANE, P.lavaFall, ox + lx, 2.5, lz, 3.4, 4.4, 1);
    fall.rotation.y = Math.atan2(-lx, -8 - lz);
    put(glows, UNIT_DISC, P.lavaPatch, ox + lx * 0.9, -0.29, -8 + (lz + 8) * 0.9, 6.4, 1, 4.6);
  }

  return addTorches(statics, def, P, 0xffb347, (x, z) => Math.abs(x) > 1.9 && Math.abs(x) < 3 && z > 8 && z < 14.5);
}

// ---------------------------------------------------------------------------
// The Iron Lattice underground chambers: Bunker, Coolant Sub-Level, Core Vault
// ---------------------------------------------------------------------------

/** Industrial pipe run along a floor polyline (visual only). */
function addPipeRun(
  statics: THREE.Group,
  ox: number,
  P: Palette,
  points: Array<[number, number]>,
  y: number,
  mat: THREE.Material,
  radius: number,
): void {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const ry = Math.atan2(dx, dz);
    const px = Math.cos(ry);
    const pz = -Math.sin(ry);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    for (const side of [-1, 1]) {
      put(statics, UNIT_BOX, mat, ox + mx + side * 2.15 * px, y, mz + side * 2.15 * pz, radius * 2, radius * 2, len, ry);
    }
    for (const side of [-1, 1]) {
      put(statics, UNIT_CYL, P.darkMetal, ox + mx + side * 2.15 * px, y + 0.5, mz + side * 2.15 * pz, 0.5, 0.32, 0.5, 0, Math.PI / 2, 0);
    }
  }
}

/** Stack of industrial crates and a scrap heap with one solid collider. */
function addCrateStack(
  world: WorldBuilderThis,
  statics: THREE.Group,
  ox: number,
  x: number,
  z: number,
  P: Palette,
  index: number,
): void {
  if (!propAllowed(x, z, 0.98)) return;
  addGroundedProp(statics, new THREE.Group(), (s) => {
    put(s, UNIT_BOX, P.steelLight, ox + x, 0.55, z, 1.45, 1.1, 1.35, index * 0.4);
    put(s, UNIT_BOX, P.hazard, ox + x, 1.13, z, 1.5, 0.12, 1.4, index * 0.4);
    put(s, UNIT_BOX, P.steelDark, ox + x + 0.35, 1.45, z - 0.2, 0.95, 0.7, 0.95, index * 0.7 + 0.3);
  });
  solid(world, ox + x, z, 0.98, 'dungeon-prop');
}

function buildRobotBunker(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  buildShapeFloors(statics, def, { voidMat: P.steelDark, floorMat: P.steel, edgeMat: P.hazard });
  // Repair bay deck, amber hazard border and boss rune ring.
  put(statics, UNIT_PLANE, P.steelDark, ox, -0.008, 2, 28.4, 1, 15.4);
  put(glows, UNIT_RUNE_RING, P.ringAmber, ox, 0.02, -1, 15.6, 1, 15.6);
  put(statics, UNIT_DISC, P.mineBossFloor, ox, -0.012, -1, 16.0, 1, 16.0);
  put(glows, UNIT_DISC, P.lavaPatch, ox, 0.008, -1, 11.0, 1, 11.0);
  buildShapeWalls(statics, def, {
    mat: P.steel,
    baseMat: P.steelDark,
    rockMat: P.rock,
    height: 5.6,
    thickness: 1.0,
    vary: 0.4,
    decor: 'brick',
    seed: 31.4,
  });
  // Repair gantry over the bay and hazard stanchions.
  for (const side of [-1, 1]) {
    put(statics, UNIT_BOX, P.steelLight, ox + side * 12.6, 2.6, 6.2, 0.5, 5.2, 0.5);
    put(statics, UNIT_BOX, P.hazard, ox + side * 12.6, 0.5, 6.2, 0.68, 1.0, 0.68);
  }
  put(statics, UNIT_BOX, P.steelLight, ox, 5.0, 6.2, 25.6, 0.36, 0.5);
  for (const dx of [-6, 0, 6]) {
    put(statics, UNIT_BOX, P.steelDark, ox + dx, 4.76, 6.2, 0.42, 0.5, 0.64);
    put(glows, UNIT_BOX, P.glowWarm, ox + dx, 4.48, 6.2, 0.34, 0.18, 0.34);
  }
  // Tool racks and welding arms beside the bay.
  put(statics, UNIT_CYL, P.steel, ox - 12.8, 1.8, 0.8, 0.5, 3.6, 0.5);
  put(statics, UNIT_BOX, P.hazard, ox - 12.8, 3.75, 0.8, 1.15, 0.34, 1.15);
  put(glows, UNIT_OCTA, P.glowCore, ox - 12.8, 4.15, 0.8, 0.36, 0.56, 0.36);
  put(statics, UNIT_CYL, P.steel, ox + 12.8, 1.8, 0.8, 0.5, 3.6, 0.5);
  put(statics, UNIT_BOX, P.hazard, ox + 12.8, 3.75, 0.8, 1.15, 0.34, 1.15);
  put(glows, UNIT_OCTA, P.glowCore, ox + 12.8, 4.15, 0.8, 0.36, 0.56, 0.36);
  addCrateStack(this, statics, ox, -12.8, 8.2, P, 0);
  addCrateStack(this, statics, ox, 12.8, 8.2, P, 1);
  addCrateStack(this, statics, ox, -8.4, -3.8, P, 2);
  addCrateStack(this, statics, ox, 8.4, -3.8, P, 3);
  // Boss chamber pillars.
  for (const [px, pz] of [[-6.5, 7.4], [6.5, 7.4]] as const) {
    put(statics, UNIT_BOX, P.steelDark, ox + px, 2.5, pz, 0.9, 5.0, 0.9);
    put(statics, UNIT_BOX, P.hazard, ox + px, 0.45, pz, 1.15, 0.9, 1.15);
    solid(this, ox + px, pz, 0.72, 'dungeon-pillar');
  }
  // Caches, titanium caches and scrap heaps from map features.
  let ci = 0;
  let vi = 0;
  for (const f of def.mapFeatures) {
    if (f.kind === 'chest') {
      addChest(this, statics, glows, ox, f.x, f.z, ci * 0.7, ci, P);
      put(statics, UNIT_BOX, P.steelLight, ox + f.x, 1.08, f.z, 0.9, 0.12, 0.66, ci * 0.7);
      ci++;
    } else if (f.kind === 'vein') {
      addVein(this, statics, glows, ox, f.x, f.z, vi % 2 === 0 ? P.glowPale : P.glowGold, 0.95, P, vi);
      vi++;
    }
  }
  return addTorches(statics, def, P, 0xffc46a);
}

function buildRobotCoolant(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  buildShapeFloors(statics, def, { voidMat: P.steelDark, floorMat: P.steelDark, edgeMat: P.pipeBlue });
  // Glowing coolant channels in the entry hall and pump chamber.
  put(statics, UNIT_DISC, P.mineFloor, ox, -0.012, -11, 19.0, 1, 19.0);
  put(glows, UNIT_RUNE_RING, P.ringPale, ox, 0.02, -11, 16.4, 1, 16.4);
  put(glows, UNIT_DISC, P.lavaPatch, ox, 0.01, -11, 15.0, 1, 15.0);
  put(glows, UNIT_RUNE_RING, P.ringViolet, ox, 0.02, 2, 8.0, 1, 8.0);
  buildShapeWalls(statics, def, {
    mat: P.pipeBlue,
    baseMat: P.steelDark,
    rockMat: P.steelDark,
    height: 5.2,
    thickness: 1.0,
    vary: 0.4,
    decor: 'brick',
    seed: 47.2,
  });
  // Pipe runs following the tunnels.
  const coolPipes: Array<[number, number]> = [[0, 14], [-8, 10.5], [-10, 5.5], [-2, 2], [8, 0], [8, -6], [0, -9]];
  addPipeRun(statics, ox, P, coolPipes, 2.7, P.pipeBlue, 0.3);
  addPipeRun(statics, ox, P, coolPipes, 3.4, P.pipeGreen, 0.22);
  addPipeRun(statics, ox, P, [[-10, 5.5], [-13, 2]], 2.7, P.pipeGreen, 0.26);
  addPipeRun(statics, ox, P, [[8, -6], [0, -9]], 3.4, P.pipeBlue, 0.24);
  // Coolant spill bars on the tunnel floors.
  for (const [cx, cz, w, d] of [[-8, 10.5, 4.4, 0.22], [-2, 2, 4.0, 0.22], [8, -6, 4.2, 0.22], [-13, 2, 5.0, 0.3]] as const) {
    put(glows, UNIT_BOX, P.glowCoolant, ox + cx, 0.012, cz, w, 0.024, d, cx * 0.3);
  }
  // Pump wheel and pressure tanks around the Rogue Turret Core chamber.
  // Tanks sit clear of both loot chests (3.0-unit interaction walkway).
  for (const [px, pz, r] of [[-7.6, -12.0, 1.35], [7.6, -12.0, 1.35], [0, -14.8, 1.2]] as const) {
    addGroundedProp(statics, glows, (s, g) => {
      put(s, UNIT_CYL, P.pipeGreen, ox + px, 1.7, pz, r, 3.4, r);
      put(s, UNIT_CYL, P.darkMetal, ox + px, 3.5, pz, r * 0.8, 0.3, r * 0.8);
      put(g, UNIT_OCTA, P.glowCoolant, ox + px, 3.95, pz, 0.32, 0.5, 0.32);
    });
    solid(this, ox + px, pz, r * 0.66, 'dungeon-prop');
  }
  // Steam vents and floor grates.
  for (const [vx, vz] of [[-5.8, 8.2], [3.2, -13.2], [8.2, -2.4]] as const) {
    put(statics, UNIT_BOX, P.darkMetal, ox + vx, 0.06, vz, 1.1, 0.12, 1.1, 0.35);
    put(glows, UNIT_BOX, P.glowCoolant, ox + vx, 0.14, vz, 0.5, 0.06, 0.5, 0.35);
  }
  let ci = 0;
  let vi = 0;
  for (const f of def.mapFeatures) {
    if (f.kind === 'chest') {
      addChest(this, statics, glows, ox, f.x, f.z, ci * 0.5 + 0.4, ci, P);
      ci++;
    } else if (f.kind === 'plasma_vein') {
      addVein(this, statics, glows, ox, f.x, f.z, vi % 2 === 0 ? P.glowPlasma : P.glowViolet, 1.0, P, vi);
      vi++;
    }
  }
  return addTorches(statics, def, P, 0x7df3ff);
}

function buildRobotCoreVault(
  this: WorldBuilderThis,
  def: DungeonDef,
  statics: THREE.Group,
  glows: THREE.Group,
  P: Palette,
): THREE.InstancedMesh {
  const ox = def.originX;
  buildShapeFloors(statics, def, { voidMat: P.steelDark, floorMat: P.steel, edgeMat: P.hazard });
  // Vault floor inlay and core ring.
  put(statics, UNIT_DISC, P.steelDark, ox, -0.012, -12, 23.4, 1, 23.4);
  put(statics, UNIT_DISC, P.obsidian, ox, -0.01, -12, 17.2, 1, 17.2);
  put(glows, UNIT_RUNE_RING, P.ringAmber, ox, 0.02, -12, 18.6, 1, 18.6);
  put(statics, UNIT_PLANE, P.steelDark, ox, -0.011, 4, 22.6, 1, 9.8);
  buildShapeWalls(statics, def, {
    mat: P.steelDark,
    baseMat: P.steel,
    rockMat: P.steelDark,
    height: 6.0,
    thickness: 1.05,
    vary: 0.35,
    decor: 'brick',
    seed: 63.8,
  });
  // Laser-grid vault: crossing red beams just above the floor with emitter posts.
  for (const f of def.mapFeatures) {
    if (f.kind !== 'laser') continue;
    const r = f.r ?? 8;
    for (let i = -2; i <= 2; i++) {
      const off = i * (r * 0.34);
      const beamLen = Math.sqrt(Math.max(0, r * r - off * off)) * 2;
      if (beamLen < 2) continue;
      put(glows, UNIT_BOX, P.glowLaser, ox + f.x + off, 1.2, f.z, 0.09, 0.09, beamLen);
      put(glows, UNIT_BOX, P.glowLaser, ox + f.x, 1.2, f.z + off, beamLen, 0.09, 0.09);
    }
    for (const side of [-1, 1]) {
      put(statics, UNIT_BOX, P.steelLight, ox + f.x + side * (r - 0.5), 1.2, f.z, 0.3, 2.4, 0.3);
      put(glows, UNIT_OCTA, P.glowLaser, ox + f.x + side * (r - 0.5), 2.55, f.z, 0.16, 0.24, 0.16);
    }
  }
  // Pillars from the map features.
  for (const f of def.mapFeatures) {
    if (f.kind !== 'pillar') continue;
    put(statics, UNIT_BOX, P.steelLight, ox + f.x, 2.8, f.z, 0.82, 5.6, 0.82);
    put(statics, UNIT_BOX, P.steelDark, ox + f.x, 0.4, f.z, 1.2, 0.8, 1.2);
    put(glows, UNIT_OCTA, P.glowCore, ox + f.x, 5.85, f.z, 0.3, 0.46, 0.3);
    solid(this, ox + f.x, f.z, 0.68, 'dungeon-pillar');
  }
  // Core conduits along the side vaults.
  for (const side of [-1, 1]) {
    put(statics, UNIT_BOX, P.steelLight, ox + side * 19.6, 2.2, -14.8, 0.45, 4.4, 4.6);
    put(glows, UNIT_BOX, P.glowCore, ox + side * 19.4, 2.6, -14.8, 0.12, 0.5, 3.2);
  }
  // Terminal consoles near the antechamber.
  for (const side of [-1, 1]) {
    put(statics, UNIT_BOX, P.steelDark, ox + side * 9.6, 0.7, 7.2, 1.2, 1.4, 0.7, side * 0.2);
    put(glows, UNIT_BOX, P.glowCore, ox + side * 9.6, 1.05, 7.56, 0.72, 0.38, 0.06, side * 0.2);
    solid(this, ox + side * 9.6, 7.2, 0.74, 'dungeon-prop');
  }
  let ci = 0;
  let vi = 0;
  for (const f of def.mapFeatures) {
    if (f.kind === 'chest') {
      addChest(this, statics, glows, ox, f.x, f.z, ci * 0.6 + 0.2, ci, P);
      ci++;
    } else if (f.kind === 'core_vein') {
      addVein(this, statics, glows, ox, f.x, f.z, vi % 2 === 0 ? P.glowCore : P.glowLavaHot, 1.05, P, vi);
      vi++;
    }
  }
  return addTorches(statics, def, P, 0xffb066);
}

// ---------------------------------------------------------------------------
// Public: underground chambers
// ---------------------------------------------------------------------------

export function buildDungeons(this: WorldBuilderThis): void {
  const P = palette();
  if (!this.dungeonChambers) this.dungeonChambers = {};
  const dungeonRoot: THREE.Group = this.dungeonRoot;

  for (const def of DUNGEON_DEFS) {
    const chamber = new THREE.Group();
    chamber.name = `Dungeon-${def.id}`;
    chamber.visible = false;

    const statics = new THREE.Group();
    statics.name = `DungeonStatics-${def.id}`;
    const glows = new THREE.Group();
    glows.name = `DungeonGlows-${def.id}`;

    // Sanitized copy lifts stray props inside walls and clears every objective
    // walkway; interactive map markers keep their original coordinates.
    const safeDef = sanitizeDungeonDef(def);
    activeBuildDef = safeDef;
    let torchMesh: THREE.InstancedMesh;
    if (safeDef.id === 'dwarvenDeepMine') torchMesh = buildMine.call(this, safeDef, statics, glows, P);
    else if (safeDef.id === 'shadowCrypt') torchMesh = buildCrypt.call(this, safeDef, statics, glows, P);
    else if (safeDef.id === 'goblinWarrens') torchMesh = buildWarrens.call(this, safeDef, statics, glows, P);
    else if (safeDef.id === 'robotBunker') torchMesh = buildRobotBunker.call(this, safeDef, statics, glows, P);
    else if (safeDef.id === 'robotCoolant') torchMesh = buildRobotCoolant.call(this, safeDef, statics, glows, P);
    else if (safeDef.id === 'robotCoreVault') torchMesh = buildRobotCoreVault.call(this, safeDef, statics, glows, P);
    else torchMesh = buildCaldera.call(this, safeDef, statics, glows, P);
    activeBuildDef = null;

    if (dungeonUsesExitPortal(safeDef)) addExitPortal(statics, glows, safeDef, P);
    else addExitLadder(statics, glows, safeDef, P);

    // Flickering flames stay one InstancedMesh per chamber; glow parts merge by material.
    mergeGlowMeshes(glows, `DungeonGlow-${def.id}`);
    chamber.add(statics, glows, torchMesh);

    // Bake every opaque static mesh of this chamber into ONE draw call.
    this.compressRigidGroup(statics, `DungeonBaked-${def.id}`);

    // Polished Quaternius/KayKit props, one InstancedMesh batch per prop family.
    const assetProps = buildDungeonAssetProps(safeDef);
    if (assetProps) chamber.add(assetProps);

    dungeonRoot.add(chamber);
    this.dungeonChambers[def.id] = chamber;
  }
}

// ---------------------------------------------------------------------------
// Public: overworld cave mouths and the caldera portal
// ---------------------------------------------------------------------------

function entranceGroups(
  world: WorldBuilderThis,
  def: DungeonDef,
): { statics: THREE.Group; glows: THREE.Group } {
  const statics = new THREE.Group();
  statics.name = `DungeonEntrance-${def.id}`;
  statics.position.set(def.entrance.x, 0, def.entrance.z);
  statics.rotation.y = def.entrance.yaw;
  world.root.add(statics);

  // Glows live under globalProps so the static merge keeps them unlit/transparent.
  const glows = new THREE.Group();
  glows.name = `DungeonEntranceGlow-${def.id}`;
  glows.position.set(def.entrance.x, 0, def.entrance.z);
  glows.rotation.y = def.entrance.yaw;
  world.globalProps.add(glows);
  return { statics, glows };
}

function buildMineEntrance(world: WorldBuilderThis, def: DungeonDef, P: Palette): void {
  const { statics, glows } = entranceGroups(world, def);

  // ---- Ironridge Mine loading yard apron (terrain-hugging gravel/stone) ----
  // Smoothly joins the East Road end to the rails and the tunnel mouth.
  let apronSeed = 0x49a1c3;
  const apronRng = (): number => {
    apronSeed = (Math.imul(apronSeed, 1664525) + 1013904223) >>> 0;
    return apronSeed / 4294967296;
  };
  const apronCX = 136.4;
  const apronCZ = 12.2;
  const apronRX = 5.6;
  const apronRZ = 4.9;
  const apronSegments = 40;
  const apronPositions: number[] = [];
  const apronColors: number[] = [];
  const apronUvs: number[] = [];
  const apronIndices: number[] = [];
  const gravelPalette = [0.69, 0.67, 0.62, 0.58, 0.56, 0.52, 0.76, 0.73, 0.66];
  apronPositions.push(apronCX, getTerrainHeight(apronCX, apronCZ) + 0.062, apronCZ);
  apronUvs.push(apronCX / 7.5, apronCZ / 7.5);
  apronColors.push(0.68, 0.66, 0.61);
  for (let i = 0; i < apronSegments; i++) {
    const a = (i / apronSegments) * Math.PI * 2;
    const wobble = 0.9 + apronRng() * 0.14;
    const x = apronCX + Math.cos(a) * apronRX * wobble;
    const z = apronCZ + Math.sin(a) * apronRZ * wobble;
    apronPositions.push(x, getTerrainHeight(x, z) + 0.06, z);
    apronUvs.push(x / 7.5, z / 7.5);
    const c = gravelPalette[(i * 3) % gravelPalette.length];
    apronColors.push(c, c * 0.97, c * 0.9);
  }
  for (let i = 0; i < apronSegments; i++) {
    apronIndices.push(0, 1 + i, 1 + ((i + 1) % apronSegments));
  }
  const apronGeo = new THREE.BufferGeometry();
  apronGeo.setAttribute('position', new THREE.Float32BufferAttribute(apronPositions, 3));
  apronGeo.setAttribute('color', new THREE.Float32BufferAttribute(apronColors, 3));
  apronGeo.setAttribute('uv', new THREE.Float32BufferAttribute(apronUvs, 2));
  apronGeo.setIndex(apronIndices);
  apronGeo.computeVertexNormals();
  const apronMat = new THREE.MeshStandardMaterial({
    map: getQuarrySlateTexture(),
    bumpMap: getQuarrySlateBumpTexture(),
    bumpScale: 0.35,
    roughness: 0.98,
    metalness: 0.02,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -3,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.name = 'IronridgeMineLoadingApron';
  apron.receiveShadow = true;
  apron.castShadow = false;
  world.root.add(apron);

  // ---- Solid dark quarry rock formation around the tunnel mouth -----------
  // Wings and roof leave a clear 4.2-wide x 3.6-high recessed tunnel opening.
  put(statics, UNIT_ROCK, P.rock, 0, 2.65, -2.75, 8.0, 5.5, 4.4, 0.25);
  put(statics, UNIT_ROCK, P.mineRock, 0, 5.15, -0.55, 7.8, 2.5, 4.5, 0.4);
  for (const side of [-1, 1] as const) {
    put(statics, UNIT_ROCK, P.mineRock, side * 3.55, 2.2, -0.9, 3.15, 4.45, 3.9, side * 0.48);
    put(statics, UNIT_ROCK, P.rock, side * 4.85, 1.7, 0.45, 3.1, 3.4, 2.9, side * -0.7);
    put(statics, UNIT_ROCK, P.mineRock, side * 2.55, 0.55, 0.9, 1.5, 1.35, 1.6, side * 0.35);
  }
  put(statics, UNIT_ROCK, P.rock, -0.4, 6.0, -1.5, 4.4, 2.2, 3.2, 0.8);
  put(statics, UNIT_ROCK, P.mineRock, 1.8, 5.75, -1.0, 3.4, 1.9, 2.8, -0.5);

  // Dark recessed tunnel shell behind the timber arch.
  put(statics, UNIT_WALL_PLANE, P.darkMetal, 0, 1.8, -2.48, 4.24, 3.62, 1);
  put(statics, UNIT_BOX, P.mineRock, 0, 3.72, -1.3, 4.3, 0.2, 2.6);
  for (const side of [-1, 1] as const) {
    put(statics, UNIT_BOX, P.mineRock, side * 2.16, 1.82, -1.25, 0.2, 3.64, 2.6);
  }
  // Recessed tunnel floor and stone threshold.
  put(statics, UNIT_BOX, P.mineFloor, 0, 0.035, -1.15, 4.2, 0.08, 2.85);
  put(statics, UNIT_BOX, P.mineBossFloor, 0, 0.07, 0.42, 4.7, 0.14, 0.68, 0.02);
  // Soft amber haze deep inside the tunnel so the mouth reads as a lit shaft.
  put(glows, UNIT_WALL_PLANE, P.ringAmber, 0, 1.62, -2.44, 3.65, 2.95, 1);
  put(glows, UNIT_WALL_PLANE, P.ringAmber, 0, 0.18, -2.4, 2.2, 0.36, 1);

  // ---- Heavy timber tunnel arch: clear opening 4.2 wide x 3.6 high --------
  for (const side of [-1, 1] as const) {
    put(statics, UNIT_BOX, P.mineBossFloor, side * 2.29, 0.22, 0.42, 0.78, 0.44, 0.86, 0);
    put(statics, UNIT_BOX, P.timber, side * 2.29, 1.88, 0.42, 0.4, 3.56, 0.44, 0);
    put(statics, UNIT_BOX, P.lightWood, side * 2.29, 0.52, 0.42, 0.48, 0.2, 0.52, 0);
    put(statics, UNIT_BOX, P.timber, side * 2.06, 1.8, 0.38, 0.16, 3.38, 0.22, 0);
    put(statics, UNIT_BOX, P.timber, side * 1.74, 3.03, 0.39, 0.22, 1.36, 0.28, 0, 0, side * 0.72);
    put(statics, UNIT_BOX, P.lightWood, side * 1.98, 2.62, 0.44, 0.34, 0.2, 0.36, 0);
    // Additional rear braces inside the tunnel mouth.
    put(statics, UNIT_BOX, P.timber, side * 2.1, 1.82, -0.74, 0.24, 3.64, 0.26, 0);
    put(statics, UNIT_BOX, P.timber, side * 2.1, 1.82, -1.58, 0.24, 3.64, 0.26, 0);
    put(statics, UNIT_BOX, P.lightWood, side * 2.08, 2.35, -1.16, 0.18, 0.2, 2.05, 0);
    put(statics, UNIT_BOX, P.lightWood, side * 2.08, 1.05, -1.16, 0.18, 0.2, 2.05, 0);
  }
  // Doubled cross lintel and top cap beam.
  put(statics, UNIT_BOX, P.timber, 0, 3.72, 0.4, 5.15, 0.24, 0.56, 0);
  put(statics, UNIT_BOX, P.timber, 0, 3.98, 0.4, 5.35, 0.36, 0.62, 0);
  put(statics, UNIT_BOX, P.lightWood, 0, 4.22, 0.4, 4.75, 0.16, 0.48, 0);
  for (const side of [-1, 1] as const) {
    put(statics, UNIT_BOX, P.lightWood, side * 2.29, 3.32, 0.42, 0.52, 0.22, 0.54, 0);
    put(statics, UNIT_BOX, P.darkMetal, side * 2.29, 3.78, 0.7, 0.34, 0.34, 0.06, 0);
    put(statics, UNIT_BOX, P.darkMetal, side * 2.29, 0.94, 0.66, 0.36, 0.12, 0.08, 0);
  }

  // Hanging warm lanterns under the lintel and along the tunnel braces.
  const addLantern = (lx: number, ly: number, lz: number, chainLen: number): void => {
    put(statics, UNIT_BOX, P.darkMetal, lx, ly + chainLen / 2 + 0.16, lz, 0.055, chainLen, 0.055, 0);
    put(statics, UNIT_BOX, P.darkMetal, lx, ly + 0.19, lz, 0.3, 0.06, 0.3, 0);
    put(statics, UNIT_BOX, P.darkMetal, lx, ly - 0.2, lz, 0.3, 0.06, 0.3, 0);
    for (const [ox, oz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]] as const) {
      put(statics, UNIT_BOX, P.darkMetal, lx + ox, ly, lz + oz, 0.045, 0.38, 0.045, 0);
    }
    put(glows, UNIT_BOX, P.glowWarm, lx, ly, lz, 0.19, 0.29, 0.19, 0);
    put(statics, UNIT_BOX, P.lightWood, lx, ly + 0.25, lz, 0.2, 0.08, 0.2, 0);
  };
  addLantern(-1.38, 3.14, 0.61, 0.37);
  addLantern(1.38, 3.14, 0.61, 0.37);
  addLantern(-1.92, 2.34, -0.74, 0.22);
  addLantern(1.92, 2.34, -0.74, 0.22);

  // ---- Mine rails: continuous from inside the tunnel to the loading yard ---
  // Outside storyProps rails begin at local z = 2.9 (world x 139.1); these
  // rails meet them exactly and continue back into the tunnel.
  const railStartZ = -2.05;
  const railEndZ = 2.9;
  const railLen = railEndZ - railStartZ;
  const railMidZ = (railStartZ + railEndZ) / 2;
  for (const sx of [-1, 1] as const) {
    put(statics, UNIT_BOX, P.railMetal, sx * 0.55, 0.085, railMidZ, 0.1, 0.1, railLen, 0);
    put(statics, UNIT_BOX, P.darkMetal, sx * 0.55, 0.035, railMidZ, 0.2, 0.07, railLen, 0);
  }
  for (let i = 0; i < 8; i++) {
    const sz = railStartZ + 0.22 + i * 0.64;
    put(statics, UNIT_BOX, P.timber, 0, 0.045, sz, 1.78, 0.09, 0.19, 0);
    for (const sx of [-1, 1] as const) {
      put(statics, UNIT_BOX, P.darkMetal, sx * 0.55, 0.085, sz, 0.21, 0.05, 0.13, 0);
    }
  }

  // Ore crystal glints set into the rock wings and tunnel walls.
  put(glows, UNIT_OCTA, P.glowMithril, -3.05, 1.85, 0.78, 0.3, 0.68, 0.3, 0.5, 0, 0.35);
  put(glows, UNIT_OCTA, P.glowMithril, -2.85, 1.15, 0.9, 0.2, 0.44, 0.2, 0.9, 0, 0.3);
  put(glows, UNIT_OCTA, P.glowAdamantite, 3.0, 2.3, 0.7, 0.28, 0.6, 0.28, 1.3, 0, -0.35);
  put(glows, UNIT_OCTA, P.glowGem, -1.88, 0.95, -0.55, 0.16, 0.32, 0.16, 0.2);
  put(glows, UNIT_OCTA, P.glowWarm, 1.88, 0.34, -1.9, 0.14, 0.22, 0.14, 0.4);
  put(glows, UNIT_OCTA, P.glowWarm, -1.82, 0.3, -2.0, 0.12, 0.2, 0.12, 1.1);

  // Small ore-loading props inside the mouth edges (clear of the rails).
  put(statics, UNIT_BOX, P.timber, 1.72, 0.38, -0.58, 0.72, 0.72, 0.72, 0.22);
  put(statics, UNIT_BOX, P.lightWood, 1.72, 0.76, -0.58, 0.78, 0.1, 0.78, 0.22);
  put(statics, UNIT_BOX, P.timber, -1.76, 0.3, -1.24, 0.58, 0.58, 0.58, -0.3);
  put(statics, UNIT_BOX, P.lightWood, -1.76, 0.61, -1.24, 0.64, 0.09, 0.64, -0.3);

  // ---- Solid colliders: rock wings, shoulders and back wall -----------------
  // Local +z is the west-facing tunnel mouth (entrance yaw -pi/2). Keep the
  // 4.2-wide opening clear while sealing every rock wall and the rear mass.
  const yaw = def.entrance.yaw;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const toWorld = (lx: number, lz: number): { x: number; z: number } => ({
    x: def.entrance.x + lx * cos + lz * sin,
    z: def.entrance.z - lx * sin + lz * cos,
  });
  for (const side of [-1, 1] as const) {
    const front = toWorld(side * 2.84, 1.0);
    const back = toWorld(side * 2.84, -3.25);
    world.colliders.push({ x: front.x, z: front.z, x2: back.x, z2: back.z, radius: 0.74, tag: 'ironridge-mine-wall' });
    const shoulder = toWorld(side * 4.85, 0.4);
    world.colliders.push({ x: shoulder.x, z: shoulder.z, radius: 1.9, tag: 'ironridge-mine-wall' });
  }
  const rearA = toWorld(-5.4, -3.35);
  const rearB = toWorld(5.4, -3.35);
  world.colliders.push({ x: rearA.x, z: rearA.z, x2: rearB.x, z2: rearB.z, radius: 1.15, tag: 'ironridge-mine-wall' });
}

function buildCryptEntrance(world: WorldBuilderThis, def: DungeonDef, P: Palette): void {
  const { statics, glows } = entranceGroups(world, def);
  // Dark open doorway framed by stone obelisks and a lintel.
  put(statics, UNIT_WALL_PLANE, P.obsidian, 0, 1.35, -0.22, 2.35, 2.7, 1);
  put(statics, UNIT_BOX, P.cryptWall, 0, 3.55, -0.1, 5.0, 1.0, 1.5);
  put(statics, UNIT_BOX, P.cryptPillar, 0, 4.16, -0.1, 3.4, 0.34, 1.2);
  for (const sx of [-1, 1]) {
    put(statics, UNIT_BOX, P.darkStone, sx * 2.1, 0.35, -0.05, 1.5, 0.7, 1.5);
    put(statics, UNIT_BOX, P.cryptPillar, sx * 2.1, 2.2, -0.05, 1.0, 3.7, 1.0);
    put(statics, UNIT_CONE, P.darkStone, sx * 2.1, 4.4, -0.05, 0.9, 0.9, 0.9, Math.PI / 4);
    put(glows, UNIT_BOX, P.glowViolet, sx * 2.1, 1.3, 0.48, 0.16, 0.42, 0.06);
    put(glows, UNIT_BOX, P.glowViolet, sx * 2.1, 2.1, 0.48, 0.16, 0.42, 0.06);
    put(glows, UNIT_BOX, P.glowViolet, sx * 2.1, 2.9, 0.48, 0.16, 0.42, 0.06);
    put(statics, UNIT_ROCK_SMALL, P.bone, sx * 2.1, 3.35, 0.42, 0.36, 0.34, 0.3);
    // Stone brazier with a purple flame.
    put(statics, UNIT_CYL, P.darkStone, sx * 3.3, 0.42, 0.85, 0.72, 0.84, 0.72);
    put(glows, UNIT_OCTA, P.glowViolet, sx * 3.3, 1.02, 0.85, 0.34, 0.56, 0.34);
  }
  // Worn stone paving leading up to the doorway.
  for (let i = 0; i < 3; i++) {
    put(statics, UNIT_BOX, P.cryptFloorAlt, 0, 0.035, 0.55 + i * 0.55, 3.6 - i * 0.45, 0.07, 0.5);
  }
  // Ghostly light in the doorway.
  put(glows, UNIT_OCTA, P.glowViolet, 0, 1.7, 0.1, 0.34, 0.54, 0.34, 0.4);
  put(glows, UNIT_ROCK_SMALL, P.bone, 0, 0.55, 0.45, 0.34, 0.32, 0.34);
}

function buildWarrensEntrance(world: WorldBuilderThis, def: DungeonDef, P: Palette): void {
  const { statics, glows } = entranceGroups(world, def);
  // Earthen mound with a timber-framed cave mouth.
  put(statics, UNIT_ROCK, P.warrenWall, 0, 1.8, -1.2, 5.2, 3.6, 2.8, 0.4);
  put(statics, UNIT_ROCK, P.warrenDark, -2.5, 1.25, -0.15, 2.8, 2.5, 2.4, 0.9);
  put(statics, UNIT_ROCK, P.warrenDark, 2.5, 1.25, -0.15, 2.8, 2.5, 2.4, -0.5);
  put(statics, UNIT_ROCK, P.warrenWall, 0, 3.3, -0.45, 3.6, 1.6, 2.1, 0.2);
  put(statics, UNIT_WALL_PLANE, P.obsidian, 0, 1.2, 0.22, 1.9, 2.05, 1);
  for (const sx of [-1, 1]) {
    put(statics, UNIT_BOX, P.timber, sx * 1.08, 1.25, 0.55, 0.25, 2.5, 0.25);
    const brace = put(statics, UNIT_BOX, P.timber, sx * 1.38, 2.2, 0.55, 0.18, 0.85, 0.2);
    brace.rotation.z = sx * 0.55;
  }
  put(statics, UNIT_BOX, P.timber, 0, 2.68, 0.55, 2.7, 0.3, 0.34);
  put(statics, UNIT_BOX, P.cloth, 0, 2.16, 0.74, 0.72, 0.86, 0.06);
  // Tribal skull stakes.
  for (const sx of [-1, 1]) {
    put(statics, UNIT_CYL, P.timber, sx * 1.85, 1.35, 0.78, 0.2, 2.7, 0.2);
    put(statics, UNIT_ROCK_SMALL, P.bone, sx * 1.85, 2.86, 0.78, 0.42, 0.38, 0.42);
    const horn = put(statics, UNIT_CONE, P.bone, sx * 1.85 + sx * 0.34, 2.98, 0.78, 0.15, 0.46, 0.15);
    horn.rotation.z = sx * -0.9;
    put(glows, UNIT_BOX, P.glowOrange, sx * 1.85, 2.72, 1.0, 0.09, 0.1, 0.05);
  }
  // Embers glowing inside the cave.
  put(glows, UNIT_OCTA, P.glowOrange, 0, 0.42, 0.3, 0.34, 0.44, 0.34);
  put(glows, UNIT_OCTA, P.glowWarm, 0, 0.92, 0.05, 0.16, 0.24, 0.16);
  // Bone pile by the entrance.
  addBonePile(statics, 2.4, 1.5, 0.6, P.bone);
}

function buildCalderaEntrance(world: WorldBuilderThis, def: DungeonDef, P: Palette): void {
  const { statics, glows } = entranceGroups(world, def);
  // Glowing volcanic portal ring set between obsidian stones.
  put(statics, UNIT_BOX, P.obsidian, 0, 0.28, 0, 5.4, 0.56, 1.7);
  put(statics, UNIT_BOX, P.obsidianEdge, 0, 0.56, 0, 3.8, 0.28, 1.2);
  for (const sx of [-1, 1]) {
    put(statics, UNIT_BOX, P.basalt, sx * 2.35, 1.15, -0.1, 1.05, 2.3, 1.05, sx * 0.08);
    put(statics, UNIT_CONE, P.obsidian, sx * 2.35, 2.55, -0.1, 0.9, 0.9, 0.9, Math.PI / 4);
    put(glows, UNIT_OCTA, P.glowLavaHot, sx * 2.35, 1.9, 0.46, 0.18, 0.3, 0.12);
  }
  put(statics, UNIT_BOX, P.obsidian, 0, 3.85, -0.1, 3.4, 0.7, 0.9);
  put(glows, UNIT_TORUS, P.glowLavaHot, 0, 1.85, 0.05, 1.35, 1.35, 1.35);
  put(glows, UNIT_FACE_CIRCLE, P.portalDisc, 0, 1.85, 0.08, 1.34, 1.34, 1);
  put(glows, UNIT_FACE_CIRCLE, P.portalCore, 0, 1.85, 0.12, 0.86, 0.86, 1);
  // Lava cracks on the ground.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const crack = put(glows, UNIT_BOX, P.glowLava, Math.cos(a) * 1.7, 0.06, Math.sin(a) * 1.7, 1.9, 0.05, 0.14, -a);
    crack.scale.x = 1.5;
  }
  put(glows, UNIT_DISC, P.portalDisc, 0, 0.05, 0, 4.6, 1, 4.2);
  // Obsidian spikes flanking the portal.
  put(statics, UNIT_CONE, P.obsidian, -3.4, 0.8, 0.4, 1.1, 1.6, 1.1, 0.3);
  put(statics, UNIT_CONE, P.obsidian, 3.35, 0.7, 0.5, 1.0, 1.4, 1.0, 0.7);
}

export function buildDungeonEntrances(this: WorldBuilderThis): void {
  const P = palette();
  // Clean stone/dirt approach pads under every surface dungeon portal so
  // players reach each doorway on solid, level ground.
  const padGeo = new THREE.CircleGeometry(4.4, 26);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshLambertMaterial({
    color: 0x8f846a,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -5,
  });
  for (const def of DUNGEON_DEFS) {
    // Iron Lattice dungeon entrances already exist as landmark props in robotWorld.ts.
    if (def.world === 'robot') continue;
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.name = `DungeonApproachPad-${def.id}`;
    // Instanced dungeon interiors (x >= 1800) use the flat floorY = 0; only the
    // overworld surface approach pads sample overworld terrain height.
    const approachY = Math.abs(def.entrance.x) >= 1800
      ? DUNGEON_FLOOR_Y + 0.03
      : Math.max(0.02, getTerrainHeight(def.entrance.x, def.entrance.z)) + 0.035;
    pad.position.set(def.entrance.x, approachY, def.entrance.z);
    pad.receiveShadow = true;
    pad.castShadow = false;
    pad.matrixAutoUpdate = false;
    pad.updateMatrix();
    this.root.add(pad);
    if (def.id === 'dwarvenDeepMine') buildMineEntrance(this, def, P);
    else if (def.id === 'shadowCrypt') buildCryptEntrance(this, def, P);
    else if (def.id === 'goblinWarrens') buildWarrensEntrance(this, def, P);
    else buildCalderaEntrance(this, def, P);
  }
}
