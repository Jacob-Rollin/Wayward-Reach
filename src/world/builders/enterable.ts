import * as THREE from 'three';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { FLOOR_Y } from '../groundLayers';
import type { WorldBuilderThis } from './context';
import { buildLargeInterior, type LargeInteriorSpec } from './interiors';
import { addAssetPropMesh } from './assetPropKit';
import { applyPbrToMaterial, scaleBoxWallUV, scaleCylinderWallUV } from '../pbrTextures';
import { getMaxTextureAnisotropy } from '../textures';

/**
 * Walk-in village and faction buildings from the World & Dungeon Atlas.
 * Walls are open at the front doorway, the interior is walkable, and the
 * gabled roof sits in its own group that hides while the hero is inside.
 */
export type EnterableKind = 'bank' | 'forge' | 'tavern' | 'store' | 'fletching' | 'dwarfHall' | 'dwarfBank' | 'dwarfProvision' | 'dwarfWorkshop';

export interface EnterableBuildingSpec {
  id: string;
  kind: EnterableKind;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
}

export interface EnterableRoofEntry {
  id: string;
  roof: THREE.Group;
  group?: THREE.Group;
  light?: THREE.PointLight;
  x: number;
  z: number;
  rotation: number;
  halfW: number;
  halfD: number;
}

const WALL_TOP = 2.95;
const WALL_THICKNESS = 0.28;
/** Half of the doorway opening: 2.9 wide, plenty for the 0.42-radius hero. */
const DOOR_HALF = 1.45;
const DOOR_HEIGHT = 2.3;
const ROOF_H = 2.1;
const ROOF_OVERHANG = 0.55;
const WALL_H = WALL_TOP - FLOOR_Y;
const WALL_Y = FLOOR_Y + WALL_H / 2;

function toWorld(spec: EnterableBuildingSpec, lx: number, lz: number): { x: number; z: number } {
  const cos = Math.cos(spec.rotation);
  const sin = Math.sin(spec.rotation);
  return { x: spec.x + lx * cos + lz * sin, z: spec.z - lx * sin + lz * cos };
}

function addWallCollider(
  world: WorldBuilderThis,
  spec: EnterableBuildingSpec,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  radius: number,
  tag: string,
): void {
  const a = toWorld(spec, x1, z1);
  const b = toWorld(spec, x2, z2);
  world.colliders.push({ x: a.x, z: a.z, x2: b.x, z2: b.z, radius, tag });
}

function addCircleCollider(world: WorldBuilderThis, spec: EnterableBuildingSpec, lx: number, lz: number, radius: number, tag: string): void {
  const p = toWorld(spec, lx, lz);
  world.colliders.push({ x: p.x, z: p.z, radius, tag });
}

interface Style {
  wallMat: THREE.Material;
  roofMat: THREE.Material;
  trimMat: THREE.Material;
  floorMat: THREE.Material;
  emblem: 'coin' | 'anvil' | 'mug' | 'bow' | 'gem' | 'pouch';
  signMat: THREE.Material;
}

let wallPbrCache = new Map<string, THREE.Material>();
const floorPbrCache = new Map<string, THREE.Material>();

function wallMaterial(world: WorldBuilderThis, base: THREE.Material, file: 'whitewashedBrick' | 'medievalRedBrick' | 'stackedBrick' | 'japaneseStone' | 'mossyBrick' | 'brokenBrick'): THREE.Material {
  const key = `${file}:${base.uuid}`;
  const cached = wallPbrCache.get(key);
  if (cached) return cached;
  const mat = applyPbrToMaterial(base as THREE.MeshLambertMaterial, {
    color: file,
    repeatX: 1,
    repeatY: 1,
  });
  wallPbrCache.set(key, mat);
  return mat;
}

/** Crisp interior floor material: depth-biased and max-anisotropy filtered. */
function configureInteriorFloorMaterial(material: THREE.Material): void {
  const standard = material as THREE.MeshStandardMaterial;
  standard.polygonOffset = true;
  standard.polygonOffsetFactor = -2;
  standard.polygonOffsetUnits = -2;
  const anisotropy = getMaxTextureAnisotropy();
  for (const key of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap'] as const) {
    const tex = standard[key] as THREE.Texture | null | undefined;
    if (tex) {
      tex.anisotropy = anisotropy;
      tex.needsUpdate = true;
    }
  }
  standard.needsUpdate = true;
}

function floorMaterial(world: WorldBuilderThis, base: THREE.Material, file: 'checkeredTiles' | 'squareBrickFloor' | 'brickFloor04' | 'herringboneBrick' | 'plankFlooring' | 'wornPlanks'): THREE.Material {
  const key = `${file}:${base.uuid}`;
  const cached = floorPbrCache.get(key);
  if (cached) return cached;
  const mat = applyPbrToMaterial(base as THREE.MeshLambertMaterial, {
    color: file,
    repeatX: 3.2,
    repeatY: 3.2,
  });
  configureInteriorFloorMaterial(mat);
  floorPbrCache.set(key, mat);
  return mat;
}

function styleFor(world: WorldBuilderThis, kind: EnterableKind): Style {
  const shared = world.shared;
  void world;
  switch (kind) {
    case 'bank':
      return { wallMat: wallMaterial(world, shared.stoneMats[2], 'stackedBrick'), roofMat: shared.roofSlate, trimMat: shared.stoneMats[1], floorMat: shared.floorBank, emblem: 'coin', signMat: shared.plankMats[0] };
    case 'forge':
      return { wallMat: wallMaterial(world, shared.stoneMats[0], 'stackedBrick'), roofMat: shared.roofSlate, trimMat: shared.barkDark, floorMat: floorMaterial(world, shared.stoneMats[1], 'brickFloor04'), emblem: 'anvil', signMat: shared.plankMats[0] };
    case 'tavern':
      return { wallMat: wallMaterial(world, shared.plaster, 'whitewashedBrick'), roofMat: shared.roofThatch, trimMat: shared.barkDark, floorMat: floorMaterial(world, shared.plankMats[0], 'plankFlooring'), emblem: 'mug', signMat: shared.plankMats[2] };
    case 'store':
      return { wallMat: wallMaterial(world, shared.plaster, 'medievalRedBrick'), roofMat: shared.roofShingle, trimMat: shared.barkDark, floorMat: floorMaterial(world, shared.plankMats[1], 'wornPlanks'), emblem: 'pouch', signMat: shared.plankMats[0] };
    case 'fletching':
      return { wallMat: wallMaterial(world, shared.logMat, 'medievalRedBrick'), roofMat: shared.roofThatch, trimMat: shared.barkDark, floorMat: floorMaterial(world, shared.plankMats[0], 'wornPlanks'), emblem: 'bow', signMat: shared.plankMats[2] };
    case 'dwarfHall':
      return { wallMat: wallMaterial(world, shared.stoneMats[0], 'stackedBrick'), roofMat: shared.roofSlate, trimMat: shared.stoneMats[1], floorMat: floorMaterial(world, shared.stoneMats[2], 'herringboneBrick'), emblem: 'anvil', signMat: shared.plankMats[0] };
    case 'dwarfBank':
      return { wallMat: wallMaterial(world, shared.stoneMats[2], 'japaneseStone'), roofMat: shared.roofSlate, trimMat: shared.stoneMats[1], floorMat: shared.floorVault, emblem: 'coin', signMat: shared.plankMats[1] };
    case 'dwarfProvision':
      return { wallMat: wallMaterial(world, shared.stoneMats[0], 'japaneseStone'), roofMat: shared.roofSlate, trimMat: shared.barkDark, floorMat: floorMaterial(world, shared.stoneMats[1], 'squareBrickFloor'), emblem: 'mug', signMat: shared.plankMats[0] };
    case 'dwarfWorkshop':
      return { wallMat: wallMaterial(world, shared.stoneMats[1], 'stackedBrick'), roofMat: shared.roofSlate, trimMat: shared.stoneMats[2], floorMat: floorMaterial(world, shared.cobbleMats[2], 'brickFloor04'), emblem: 'gem', signMat: shared.plankMats[1] };
    default:
      return { wallMat: wallMaterial(world, shared.stoneMats[0], 'brokenBrick'), roofMat: shared.roofSlate, trimMat: shared.stoneMats[1], floorMat: floorMaterial(world, shared.stoneMats[2], 'brickFloor04'), emblem: 'anvil', signMat: shared.plankMats[0] };
  }
}

/** Small coloured emblem drawn on the hanging shop sign. */
function addSignEmblem(group: THREE.Group, kind: Style['emblem'], x: number, y: number, z: number): void {
  if (kind === 'anvil') {
    const iron = gameMaterial(0x4b5057, { roughness: 0.42, metalness: 0.7 });
    const edge = gameMaterial(0xb9c2c9, { roughness: 0.3, metalness: 0.8 });
    shadowMesh(group, new THREE.BoxGeometry(0.36, 0.1, 0.08), iron, x, y - 0.14, z);
    shadowMesh(group, new THREE.BoxGeometry(0.2, 0.13, 0.08), iron, x, y - 0.03, z);
    shadowMesh(group, new THREE.BoxGeometry(0.46, 0.13, 0.09), edge, x, y + 0.1, z);
    const horn = shadowMesh(group, new THREE.ConeGeometry(0.08, 0.24, 5), edge, x + 0.31, y + 0.1, z);
    horn.rotation.z = -Math.PI / 2;
  } else if (kind === 'mug') {
    const amber = gameMaterial(0xc98a36, { roughness: 0.45, metalness: 0.1 });
    const foam = gameMaterial(0xfff3d9, { roughness: 0.85 });
    shadowMesh(group, new THREE.BoxGeometry(0.27, 0.3, 0.08), amber, x - 0.03, y - 0.04, z);
    shadowMesh(group, new THREE.BoxGeometry(0.32, 0.1, 0.09), foam, x - 0.03, y + 0.16, z);
    const handle = shadowMesh(group, new THREE.TorusGeometry(0.11, 0.035, 5, 9, Math.PI), amber, x + 0.14, y - 0.04, z);
    handle.rotation.z = -Math.PI / 2;
  } else if (kind === 'coin') {
    const gold = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62, emissive: 0x6e4a10, emissiveIntensity: 0.32 });
    const disc = shadowMesh(group, new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), gold, x, y, z);
    disc.rotation.x = Math.PI / 2;
    shadowMesh(group, new THREE.BoxGeometry(0.05, 0.18, 0.08), gold, x, y, z + 0.01);
    shadowMesh(group, new THREE.BoxGeometry(0.18, 0.05, 0.08), gold, x, y, z + 0.01);
  } else if (kind === 'pouch') {
    const burlap = gameMaterial(0xb08a5e, { roughness: 0.94 });
    const cord = gameMaterial(0x6e4b2c, { roughness: 0.85 });
    const gold = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62 });
    const body = shadowMesh(group, new THREE.SphereGeometry(0.23, 8, 6), burlap, x, y - 0.08, z);
    body.scale.set(1.0, 1.12, 0.55);
    shadowMesh(group, new THREE.CylinderGeometry(0.085, 0.14, 0.15, 8), burlap, x, y + 0.18, z);
    shadowMesh(group, new THREE.BoxGeometry(0.25, 0.055, 0.09), cord, x, y + 0.13, z + 0.01);
    const knot = shadowMesh(group, new THREE.BoxGeometry(0.2, 0.055, 0.08), cord, x, y + 0.26, z + 0.01);
    knot.rotation.z = 0.24;
    shadowMesh(group, new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), gold, x, y - 0.16, z + 0.1).rotation.x = Math.PI / 2;
  } else if (kind === 'gem') {
    const crystal = gameMaterial(0x63e6e0, { roughness: 0.24, metalness: 0.25, emissive: 0x1b8a9c, emissiveIntensity: 0.6 });
    const facet = gameMaterial(0xc6fbff, { roughness: 0.2, metalness: 0.3, emissive: 0x46b4c6, emissiveIntensity: 0.45 });
    const mount = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62 });
    const gem = shadowMesh(group, new THREE.OctahedronGeometry(0.27, 0), crystal, x, y + 0.02, z);
    gem.scale.set(0.82, 1.22, 0.62);
    shadowMesh(group, new THREE.OctahedronGeometry(0.12, 0), facet, x - 0.06, y + 0.12, z + 0.07).scale.set(0.7, 1.25, 0.4);
    shadowMesh(group, new THREE.BoxGeometry(0.36, 0.07, 0.09), mount, x, y - 0.27, z);
    shadowMesh(group, new THREE.ConeGeometry(0.075, 0.12, 4), mount, x - 0.12, y - 0.16, z).rotation.z = 0.5;
    shadowMesh(group, new THREE.ConeGeometry(0.075, 0.12, 4), mount, x + 0.12, y - 0.16, z).rotation.z = -0.5;
  } else {
    const wood = gameMaterial(0x9a6b3f, { roughness: 0.85 });
    const pale = gameMaterial(0xf2ead6, { roughness: 0.75 });
    const arc = shadowMesh(group, new THREE.TorusGeometry(0.2, 0.035, 5, 12, Math.PI), wood, x, y + 0.02, z);
    arc.rotation.z = Math.PI / 2;
    arc.scale.set(0.72, 1, 1);
    shadowMesh(group, new THREE.BoxGeometry(0.05, 0.4, 0.05), pale, x - 0.02, y, z);
    shadowMesh(group, new THREE.BoxGeometry(0.42, 0.035, 0.05), pale, x + 0.04, y - 0.12, z + 0.01);
    const tip = shadowMesh(group, new THREE.ConeGeometry(0.055, 0.13, 4), gameMaterial(0xcfd6da, { roughness: 0.35, metalness: 0.6 }), x + 0.27, y - 0.12, z + 0.01);
    tip.rotation.z = -Math.PI / 2;
  }
}

/** Material colours for the continuous sub-floor beneath every enterable building. */
const SUBFLOOR_STONE_COLOR = 0x38383f;
const SUBFLOOR_WOOD_COLOR = 0x4a321f;
/** Modular floor tile overscan so tile columns overlap and seal every seam. */
const FLOOR_SCALE_X = 1.18;
const FLOOR_SCALE_Z = 1.12;

/** True for timber/thatch buildings that use a dark oak sub-floor. */
function isWoodenInterior(kind: EnterableKind): boolean {
  return kind === 'tavern' || kind === 'store' || kind === 'fletching';
}

/** Tiled interior floor slab whose top sits cleanly at y = FLOOR_Y (0.08). */
function addFloor(group: THREE.Group, w: number, d: number, material: THREE.Material, y = FLOOR_Y): void {
  configureInteriorFloorMaterial(material);
  // Author tiles at 1/1.18 and 1/1.12, then scale them wider so the final
  // slab reaches under the walls without protruding past the outer walls.
  const geometry = new THREE.BoxGeometry(w / FLOOR_SCALE_X, 0.06, d / FLOOR_SCALE_Z);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 2.2), uv.getY(i) * (d / 2.2));
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y - 0.03;
  // Slight horizontal overscan: floor tiles overlap the sub-floor and each other.
  mesh.scale.set(FLOOR_SCALE_X, 1, FLOOR_SCALE_Z);
  mesh.receiveShadow = true;
  mesh.name = 'InteriorFloor';
  group.add(mesh);
}

/**
 * Solid continuous sub-floor directly beneath the floor tiles at y = 0.035.
 * Covers the exact wall-to-wall interior footprint so outdoor terrain grass can
 * never show through tile seams. Opaque dark mortar for stone halls and dark
 * oak for timber buildings.
 */
function addSubfloor(group: THREE.Group, w: number, d: number, kind: EnterableKind): void {
  const material = gameMaterial(isWoodenInterior(kind) ? SUBFLOOR_WOOD_COLOR : SUBFLOOR_STONE_COLOR, { roughness: 0.96 });
  // 0.06 thick, centred at y = 0.035: top sits at 0.065, below the tile top (0.084) and above terrain.
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), material);
  mesh.position.y = 0.035;
  mesh.receiveShadow = false;
  mesh.name = 'InteriorSubfloor';
  mesh.userData.interiorSubfloor = true;
  group.add(mesh);
}

/** Builds the gabled roof in building-local space so roof and walls share one visibility group. */
function buildRoofGroup(spec: EnterableBuildingSpec, style: Style, stoneMat: THREE.Material): THREE.Group {
  const roof = new THREE.Group();
  roof.name = `Roof-${spec.id}`;
  roof.userData.isRoof = true;

  const w = spec.width;
  const d = spec.depth;
  const halfSpan = w / 2 + ROOF_OVERHANG;
  const depth = d + ROOF_OVERHANG * 2;
  const eaveY = WALL_TOP + 0.02;
  const angle = Math.atan2(ROOF_H, halfSpan);
  const slabLen = Math.hypot(halfSpan, ROOF_H) + 0.14;
  const courseMat = (style.roofMat as THREE.MeshLambertMaterial).clone();
  if (courseMat.color) courseMat.color.multiplyScalar(0.86);
  for (const side of [-1, 1]) {
    const slab = shadowMesh(roof, new THREE.BoxGeometry(slabLen, 0.2, depth), style.roofMat, side * (halfSpan / 2), eaveY + ROOF_H / 2, 0);
    slab.rotation.z = -side * angle;
    slab.receiveShadow = true;
    const fascia = shadowMesh(roof, new THREE.BoxGeometry(0.13, 0.2, depth + 0.06), style.trimMat, side * halfSpan, eaveY - 0.02, 0);
    fascia.rotation.z = -side * angle;
    // Layered shingle courses: four stepped lips per slope catch sun and shadow.
    for (let c = 0; c < 4; c++) {
      const t = (c + 0.5) / 4;
      const course = shadowMesh(
        roof,
        new THREE.BoxGeometry(0.26, 0.085, depth + 0.04),
        c % 2 === 0 ? courseMat : style.roofMat,
        side * halfSpan * (1 - t),
        eaveY + ROOF_H * t + 0.115,
        0,
      );
      course.rotation.z = -side * angle;
      course.receiveShadow = true;
    }
  }
  // Heavy overhanging timber ridge beam with carved end knuckles.
  const ridgeBeam = shadowMesh(roof, new THREE.BoxGeometry(0.3, 0.26, depth + 0.52), style.trimMat, 0, eaveY + ROOF_H + 0.1, 0);
  ridgeBeam.receiveShadow = true;
  for (const end of [-1, 1]) {
    shadowMesh(roof, new THREE.BoxGeometry(0.4, 0.4, 0.16), style.trimMat, 0, eaveY + ROOF_H + 0.12, end * (depth / 2 + 0.3));
  }

  // Timber gable ends fill the triangle under the ridge.
  const gw = w / 2 - 0.12;
  const gh = ROOF_H - 0.1;
  for (const face of [1, -1]) {
    const z = face * (d / 2 - 0.24);
    const geometry = new THREE.BufferGeometry();
    const verts = face === 1
      ? [-gw, eaveY, z, gw, eaveY, z, 0, eaveY + gh, z]
      : [gw, eaveY, z, -gw, eaveY, z, 0, eaveY + gh, z];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([(-gw) / 3, 0, gw / 3, 0, 0, gh / 3], 2));
    geometry.computeVertexNormals();
    const tri = new THREE.Mesh(geometry, style.wallMat);
    tri.receiveShadow = true;
    roof.add(tri);
    shadowMesh(roof, new THREE.BoxGeometry(w * 0.6, 0.14, 0.12), style.trimMat, 0, eaveY + ROOF_H * 0.42, z + face * 0.06);
    shadowMesh(roof, new THREE.BoxGeometry(0.14, ROOF_H * 0.5, 0.12), style.trimMat, 0, eaveY + ROOF_H * 0.66, z + face * 0.06);
  }

  // Chimney on the back slope.
  const forgeChimney = spec.kind === 'forge' || spec.kind === 'dwarfHall' || spec.kind === 'dwarfProvision';
  const chimneyX = forgeChimney ? -w * 0.28 : w * 0.28;
  const chimneyH = forgeChimney ? 2.0 : 1.6;
  const chimneyY = eaveY + ROOF_H * 0.45;
  const chZ = -d * 0.16;
  // Stone chimney with a broad shoulder, tapered stack, cap slab and flue pot.
  shadowMesh(roof, new THREE.BoxGeometry(0.88, chimneyH * 0.42, 0.88), stoneMat, chimneyX, chimneyY + chimneyH * 0.2, chZ);
  shadowMesh(roof, new THREE.BoxGeometry(0.76, chimneyH * 0.22, 0.76), stoneMat, chimneyX, chimneyY + chimneyH * 0.5, chZ);
  shadowMesh(roof, new THREE.BoxGeometry(0.66, chimneyH * 0.52, 0.66), stoneMat, chimneyX, chimneyY + chimneyH * 0.84, chZ);
  shadowMesh(roof, new THREE.BoxGeometry(0.92, 0.16, 0.92), stoneMat, chimneyX, chimneyY + chimneyH * 1.12, chZ);
  shadowMesh(roof, new THREE.BoxGeometry(0.38, 0.22, 0.38), style.trimMat, chimneyX, chimneyY + chimneyH * 1.24, chZ);
  return roof;
}

export function buildEnterableBuilding(this: WorldBuilderThis, spec: EnterableBuildingSpec): void {
  const world = this;
  const style = styleFor(world, spec.kind);
  const w = spec.width;
  const d = spec.depth;
  const group = new THREE.Group();
  group.name = `Building-${spec.id}`;
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rotation;
  this.root.add(group);

  // ---- Exterior walls with a real doorway on the front (+z local) ----
  const wallH = WALL_H;
  const wallY = WALL_Y;
  const t = WALL_THICKNESS;
  // All walls tile PBR brick/stone at 1 repeat = 3.0 world units on every face.
  const wallBox = (bw: number, bh: number, bd: number, x: number, y: number, z: number): THREE.Mesh => {
    const g = new THREE.BoxGeometry(bw, bh, bd);
    scaleBoxWallUV(g, bw, bh, bd, 3.0);
    return shadowMesh(group, g, style.wallMat, x, y, z);
  };
  // Back wall.
  wallBox(w, wallH, t, 0, wallY, -d / 2 + t / 2);
  // Side walls (inset to meet back/front walls without z-fighting).
  for (const side of [-1, 1]) {
    wallBox(t, wallH, d - t * 2, side * (w / 2 - t / 2), wallY, 0);
  }
  // Front wall left and right of the doorway.
  const frontLen = w / 2 - DOOR_HALF;
  const frontCenter = DOOR_HALF + frontLen / 2;
  for (const side of [-1, 1]) {
    wallBox(frontLen, wallH, t, side * frontCenter, wallY, d / 2 - t / 2);
  }
  // Lintel above the doorway.
  const lintelH = WALL_TOP - (FLOOR_Y + DOOR_HEIGHT);
  const lintelY = FLOOR_Y + DOOR_HEIGHT + lintelH / 2;
  wallBox(DOOR_HALF * 2, lintelH, t, 0, lintelY, d / 2 - t / 2);

  // Stone plinth around the footprint (doorway stays open) and a low door step.
  // Foundations and door steps sink 0.15 units into the terrain (bottom y = -0.15).
  const plinthMat = world.shared.stoneMats[1];
  shadowMesh(group, new THREE.BoxGeometry(w + 0.34, 0.57, t + 0.34), plinthMat, 0, 0.135, -d / 2);
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(t + 0.34, 0.57, d), plinthMat, side * (w / 2), 0.135, 0);
    shadowMesh(group, new THREE.BoxGeometry(frontLen + 0.17, 0.57, t + 0.34), plinthMat, side * (frontCenter + 0.045), 0.135, d / 2);
  }
  // Clean stone doorstep sill: top sits flush with the y = 0.08 interior floor.
  shadowMesh(group, new THREE.BoxGeometry(DOOR_HALF * 2 + 0.36, 0.24, 0.66), plinthMat, 0, FLOOR_Y - 0.12, d / 2 + 0.33);

  // Corner timber posts and eave beams.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.22, wallH + 0.1, 0.22), style.trimMat, sx * (w / 2 - 0.1), wallY + 0.03, sz * (d / 2 - 0.1));
    }
    shadowMesh(group, new THREE.BoxGeometry(0.16, 0.18, d - 0.1), style.trimMat, sx * (w / 2 - 0.08), WALL_TOP + 0.04, 0);
  }

  // Door frame posts and header beam.
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.18, DOOR_HEIGHT + 0.14, 0.34), style.trimMat, side * (DOOR_HALF + 0.09), FLOOR_Y + (DOOR_HEIGHT + 0.14) / 2, d / 2 - 0.02);
  }
  shadowMesh(group, new THREE.BoxGeometry(DOOR_HALF * 2 + 0.46, 0.22, 0.36), style.trimMat, 0, FLOOR_Y + DOOR_HEIGHT + 0.1, d / 2 - 0.02);

  // Glowing front windows in both front wall panels.
  for (const side of [-1, 1]) {
    const wx = side * frontCenter;
    const fz = d / 2 + 0.02;
    shadowMesh(group, new THREE.BoxGeometry(0.92, 0.78, 0.1), style.trimMat, wx, 1.92, fz);
    shadowMesh(group, new THREE.BoxGeometry(0.72, 0.58, 0.1), world.shared.glowWarm, wx, 1.92, fz + 0.03);
    shadowMesh(group, new THREE.BoxGeometry(0.08, 0.62, 0.12), style.trimMat, wx, 1.92, fz + 0.05);
    shadowMesh(group, new THREE.BoxGeometry(0.76, 0.08, 0.12), style.trimMat, wx, 1.92, fz + 0.05);
  }
  // Side windows on both long walls.
  for (const side of [-1, 1]) {
    const wx = side * (w / 2 + 0.02);
    for (const wz of [-d * 0.18, d * 0.2]) {
      shadowMesh(group, new THREE.BoxGeometry(0.1, 0.78, 0.92), style.trimMat, wx, 1.92, wz);
      shadowMesh(group, new THREE.BoxGeometry(0.1, 0.58, 0.72), world.shared.glowWarm, wx + side * 0.03, 1.92, wz);
      shadowMesh(group, new THREE.BoxGeometry(0.12, 0.08, 0.76), style.trimMat, wx + side * 0.05, 1.92, wz);
    }
  }

  // Warm wrought-iron wall lanterns flush beside the front doorway. They are
  // parented directly to the wall group (never roofGroup) so they stay put when
  // the roof cuts away indoors.
  const lanternIron = gameMaterial(0x2a2622, { roughness: 0.55, metalness: 0.65 });
  const wallLanternGlow = gameMaterial(0xffb74d, {
    emissive: 0xffb74d,
    emissiveIntensity: 1.65,
    roughness: 0.35,
  });
  for (const side of [-1, 1]) {
    const lx = side * (DOOR_HALF + 0.62);
    const lz = d / 2 + 0.26;
    const ly = 2.12;
    shadowMesh(group, new THREE.BoxGeometry(0.08, 0.08, 0.36), lanternIron, lx, ly + 0.26, d / 2 + 0.14);
    shadowMesh(group, new THREE.BoxGeometry(0.07, 0.22, 0.07), lanternIron, lx, ly + 0.16, lz);
    shadowMesh(group, new THREE.BoxGeometry(0.2, 0.27, 0.2), wallLanternGlow, lx, ly, lz);
    const cap = shadowMesh(group, new THREE.ConeGeometry(0.18, 0.13, 4), lanternIron, lx, ly + 0.18, lz);
    cap.rotation.y = Math.PI / 4;
    shadowMesh(group, new THREE.BoxGeometry(0.25, 0.045, 0.25), lanternIron, lx, ly - 0.155, lz);
  }

  // Hanging wooden bracket shop sign and emblem above the door. The fixed arm
  // stays bolted to the wall; the sign board hangs from a swinging pivot under
  // the wall group (never roofGroup) so it survives the indoor roof cutaway.
  const signZ = d / 2 + 0.5;
  shadowMesh(group, new THREE.BoxGeometry(0.1, 0.1, 0.92), style.trimMat, 0, 3.02, d / 2 + 0.24);
  const brace = shadowMesh(group, new THREE.BoxGeometry(0.07, 0.52, 0.07), style.trimMat, 0, 2.78, d / 2 + 0.22);
  brace.rotation.x = -0.62;
  shadowMesh(group, new THREE.TorusGeometry(0.055, 0.02, 5, 8), style.trimMat, 0, 2.955, signZ).rotation.y = Math.PI / 2;
  const signPivot = new THREE.Group();
  signPivot.name = `ShopSign-${spec.id}`;
  signPivot.position.set(0, 2.93, signZ);
  signPivot.userData.shopSign = true;
  signPivot.userData.shopSignId = spec.id;
  group.add(signPivot);
  shadowMesh(signPivot, new THREE.BoxGeometry(0.06, 0.16, 0.06), style.trimMat, 0, -0.08, 0);
  shadowMesh(signPivot, new THREE.BoxGeometry(0.94, 0.7, 0.1), style.signMat, 0, -0.42, 0);
  shadowMesh(signPivot, new THREE.BoxGeometry(1.02, 0.08, 0.12), style.trimMat, 0, -0.08, 0);
  shadowMesh(signPivot, new THREE.BoxGeometry(1.02, 0.08, 0.12), style.trimMat, 0, -0.76, 0);
  addSignEmblem(signPivot, style.emblem, 0, -0.42, 0.07);
  if (!Array.isArray(world.shopSignPivots)) world.shopSignPivots = [];
  (world.shopSignPivots as Array<{ pivot: THREE.Group; phase: number }>).push({
    pivot: signPivot,
    phase: spec.x * 0.37 + spec.z * 0.53,
  });
  if (Array.isArray(world.gltfDynamicRoots)) world.gltfDynamicRoots.push(signPivot);

  // Grounded loaded-GLB exterior barrels and crates beside the front wall.
  addAssetPropMesh(group, 'barrel', w / 2 + 0.55, 0, d / 2 - 0.95, 0.35, 1.0);
  addAssetPropMesh(group, 'crate', -(w / 2 + 0.46), 0, d / 2 - 0.78, -0.22, 0.96);
  if (spec.kind !== 'bank' && spec.kind !== 'dwarfBank') {
    addAssetPropMesh(group, 'crate', -(w / 2 + 0.5), 0.78, d / 2 - 0.8, 0.32, 0.64);
  }
  if (spec.kind === 'tavern' || spec.kind === 'dwarfProvision') {
    addAssetPropMesh(group, 'barrel', w / 2 + 0.62, 0, d / 2 - 2.0, -0.4, 0.92);
  }

  // Roof is a child of the building group (can still hide individually while
  // inside) so roof and walls always cull and move together.
  const roof = buildRoofGroup(spec, style, world.shared.stoneMats[2]);
  roof.traverse((child) => { child.userData.isRoof = true; });
  group.add(roof);
  group.userData.roofGroup = roof;
  if (typeof world.compressRigidGroup === 'function') world.compressRigidGroup(roof, `Roof-${spec.id}`);
  roof.userData.isRoof = true;
  roof.traverse((child) => { child.userData.isRoof = true; });
  // Tag every upper mesh (gables, signs, chimneys, trim above y > 2.4) so the
  // per-frame cutaway hides roof structure even when it sits outside roofGroup.
  group.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) return;
    let underShopSign = false;
    let signProbe: THREE.Object3D | null = child;
    while (signProbe && signProbe !== group) {
      if (signProbe.userData?.shopSign === true) { underShopSign = true; break; }
      signProbe = signProbe.parent;
    }
    if (underShopSign) return;
    let inRoof = false;
    let current: THREE.Object3D | null = child;
    while (current && current !== group) {
      if (current === roof) { inRoof = true; break; }
      current = current.parent;
    }
    if (inRoof) { child.userData.isRoof = true; return; }
    const box = new THREE.Box3().setFromObject(child);
    if (child.position.y > 2.4 || box.max.y > WALL_TOP + 0.05) child.userData.isRoof = true;
  });
  // Soft warm ceiling fill light at the building centre, enabled while inside.
  const interiorLight = new THREE.PointLight(0xffedd5, 1.4, 22);
  interiorLight.name = `InteriorFillLight-${spec.id}`;
  interiorLight.position.set(spec.x, 3.8, spec.z);
  interiorLight.castShadow = false;
  interiorLight.visible = false;
  this.root.add(interiorLight);
  if (!Array.isArray(world.enterableRoofs)) world.enterableRoofs = [];
  (world.enterableRoofs as EnterableRoofEntry[]).push({
    id: spec.id,
    roof,
    group,
    light: interiorLight,
    x: spec.x,
    z: spec.z,
    rotation: spec.rotation,
    halfW: w / 2,
    halfD: d / 2,
  });

  // ---- Interior sub-floor, tiled floor + kind-specific furnishings ----
  addSubfloor(group, w - t * 2, d - t * 2, spec.kind);
  addFloor(group, w, d, style.floorMat);
  if (spec.kind === 'bank' || spec.kind === 'dwarfBank') {
    // Ornate inlay at the front threshold: checkered pavement at the Grand
    // Bank and Tiles129C at the Dwarven Vault Bank.
    const inlayMat = spec.kind === 'bank'
      ? floorMaterial(world, world.shared.cobbleMats[2], 'checkeredTiles')
      : world.shared.floorVaultAlt;
    configureInteriorFloorMaterial(inlayMat);
    const inlay = shadowMesh(
      group,
      new THREE.BoxGeometry(3.0, 0.012, 1.5),
      inlayMat,
      0,
      FLOOR_Y + 0.006,
      d / 2 - 1.5,
    );
    inlay.receiveShadow = true;
  }
  buildLargeInterior(world, group, spec as LargeInteriorSpec, style, DOOR_HALF);

  // ---- Colliders: wall segments with an open doorway, plus counters ----
  const wallR = 0.26;
  const tag = `building-${spec.id}-wall`;
  addWallCollider(world, spec, -w / 2 + t / 2, -d / 2 + t / 2, w / 2 - t / 2, -d / 2 + t / 2, wallR, tag);
  addWallCollider(world, spec, -w / 2 + t / 2, -d / 2 + t / 2, -w / 2 + t / 2, d / 2 - t / 2, wallR, tag);
  addWallCollider(world, spec, w / 2 - t / 2, -d / 2 + t / 2, w / 2 - t / 2, d / 2 - t / 2, wallR, tag);
  // Front wall colliders stop 0.18 outside the visual jambs so the clear doorway is ~1.9 wide.
  addWallCollider(world, spec, -w / 2 + t / 2, d / 2 - t / 2, -DOOR_HALF - 0.18, d / 2 - t / 2, 0.2, tag);
  addWallCollider(world, spec, DOOR_HALF + 0.18, d / 2 - t / 2, w / 2 - t / 2, d / 2 - t / 2, 0.2, tag);
}

/** Legacy small-room interior (kept exported for reference; replaced by buildLargeInterior). */
export function buildInterior(world: WorldBuilderThis, group: THREE.Group, spec: EnterableBuildingSpec, style: Style): void {
  const shared = world.shared;
  const w = spec.width;
  const d = spec.depth;
  const ink = FLOOR_Y + 0.002;
  const ix = w / 2 - WALL_THICKNESS - 0.02;
  const iz = d / 2 - WALL_THICKNESS - 0.02;
  const iron = gameMaterial(0x4b555e, { roughness: 0.42, metalness: 0.6 });
  const gold = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62, emissive: 0x6e4a10, emissiveIntensity: 0.32 });

  // Small warm wall lanterns inside, near the front corners.
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.12, 0.34, 0.12), style.trimMat, side * (ix - 0.12), 2.05, d / 2 - 0.85);
    shadowMesh(group, new THREE.BoxGeometry(0.2, 0.26, 0.2), shared.glowWarm, side * (ix - 0.12), 1.86, d / 2 - 0.85);
  }

  if (spec.kind === 'bank') {
    // Long tiled teller counter in front of the Bank Vault Stations.
    const counterZ = -0.5;
    shadowMesh(group, new THREE.BoxGeometry(4.3, 0.95, 0.5), shared.plankMats[1], 0, ink + 0.475, counterZ);
    shadowMesh(group, new THREE.BoxGeometry(4.5, 0.12, 0.74), shared.plankMats[0], 0, ink + 1.0, counterZ);
    for (let i = 0; i < 5; i++) {
      shadowMesh(group, new THREE.BoxGeometry(0.06, 0.78, 0.08), shared.plankMats[2], -1.72 + i * 0.86, ink + 0.48, counterZ + 0.28);
    }
    // Brass grille rail and coin stacks on the counter.
    shadowMesh(group, new THREE.BoxGeometry(4.34, 0.06, 0.08), gold, 0, ink + 0.62, counterZ + 0.3);
    for (const cx of [-1.45, -1.25, 1.35]) {
      for (let i = 0; i < 3; i++) {
        const coin = shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.09, 0.045, 10), gold, cx + (i % 2) * 0.02, ink + 1.085 + i * 0.045, counterZ);
        coin.rotation.y = i * 0.5;
      }
    }
    addWallCollider(world, spec, -2.05, counterZ, 2.05, counterZ, 0.3, `building-${spec.id}-counter`);

    // Two Bank Vault Booth alcoves on the back wall flanking the teller.
    for (const side of [-1, 1]) {
      const vx = side * 2.52;
      const vz = -iz + 0.02;
      shadowMesh(group, new THREE.BoxGeometry(1.3, 1.98, 0.14), gameMaterial(0x262c31, { roughness: 0.85 }), vx, ink + 1.03, vz);
      shadowMesh(group, new THREE.BoxGeometry(1.42, 0.14, 0.2), shared.stoneMats[1], vx, ink + 2.06, vz);
      shadowMesh(group, new THREE.BoxGeometry(0.16, 2.06, 0.22), shared.stoneMats[1], vx - side * 0.72, ink + 1.05, vz);
      shadowMesh(group, new THREE.BoxGeometry(0.16, 2.06, 0.22), shared.stoneMats[1], vx + side * 0.72, ink + 1.05, vz);
      // Iron grille bars across the booth.
      for (let b = -2; b <= 2; b++) {
        shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.035, 1.72, 5), iron, vx + b * 0.22, ink + 1.02, vz + 0.1);
      }
      shadowMesh(group, new THREE.BoxGeometry(1.18, 0.07, 0.08), iron, vx, ink + 1.3, vz + 0.12);
      // Vault seal above the booth.
      const seal = shadowMesh(group, new THREE.CylinderGeometry(0.32, 0.32, 0.1, 12), shared.stoneMats[2], vx, ink + 2.32, vz + 0.04);
      seal.rotation.x = Math.PI / 2;
      const gem = shadowMesh(group, new THREE.OctahedronGeometry(0.14, 0), gold, vx, ink + 2.32, vz + 0.14);
      gem.scale.z = 0.4;
      shadowMesh(group, new THREE.BoxGeometry(0.84, 0.08, 0.16), shared.glowWarm, vx, ink + 2.02, vz + 0.1);
    }
    // Guard lantern posts by the door jambs.
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.14, 1.5, 0.14), shared.stoneMats[1], side * (DOOR_HALF + 0.42), ink + 0.75, d / 2 - 0.52);
      shadowMesh(group, new THREE.BoxGeometry(0.26, 0.3, 0.26), shared.glowWarm, side * (DOOR_HALF + 0.42), ink + 1.64, d / 2 - 0.52);
    }
    return;
  }

  if (spec.kind === 'forge') {
    // Weapon racks on the walls.
    for (const side of [-1, 1]) {
      const rx = side * (ix - 0.06);
      shadowMesh(group, new THREE.BoxGeometry(0.12, 1.25, 2.35), shared.plankMats[1], rx, ink + 1.55, -0.15);
      for (let i = 0; i < 4; i++) {
        const wz = -1.05 + i * 0.6;
        const blade = shadowMesh(group, new THREE.BoxGeometry(0.06, 0.86, 0.1), gameMaterial(0xc7d1d8, { roughness: 0.3, metalness: 0.7 }), rx - side * 0.09, ink + 1.5, wz);
        blade.rotation.z = side * 0.04;
        shadowMesh(group, new THREE.BoxGeometry(0.1, 0.16, 0.34), style.trimMat, rx - side * 0.09, ink + 1.02, wz);
        shadowMesh(group, new THREE.BoxGeometry(0.08, 0.3, 0.1), shared.logMat, rx - side * 0.09, ink + 0.86, wz);
      }
    }
    // Bellows beside the smelting furnace.
    shadowMesh(group, new THREE.BoxGeometry(0.9, 0.5, 0.7), shared.plankMats[0], -2.85, ink + 0.45, 0.15);
    shadowMesh(group, new THREE.BoxGeometry(0.84, 0.62, 0.64), gameMaterial(0x6b4a33, { roughness: 0.9 }), -2.85, ink + 0.95, 0.15);
    shadowMesh(group, new THREE.BoxGeometry(0.6, 0.08, 0.08), iron, -2.25, ink + 1.25, 0.15);
    shadowMesh(group, new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), iron, -2.38, ink + 0.72, -0.16).rotation.x = Math.PI / 2;
    // Coal pile by the furnace.
    for (let i = 0; i < 6; i++) {
      const coal = shadowMesh(group, new THREE.DodecahedronGeometry(0.17 + (i % 2) * 0.04, 0), gameMaterial(0x25262a, { roughness: 0.97 }), -3.0 + (i % 3) * 0.26, ink + 0.14 + Math.floor(i / 3) * 0.2, -1.95 + (i % 2) * 0.22);
      coal.rotation.y = i * 0.7;
    }
    for (let i = 0; i < 3; i++) shadowMesh(group, new THREE.DodecahedronGeometry(0.06, 0), shared.glowOrange, -2.94 + i * 0.2, ink + 0.28, -1.9);
    // Quench barrel along the right wall.
    shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.4, 0.86, 8), shared.plankMats[0], 2.95, ink + 0.43, 0.55);
    shadowMesh(group, new THREE.CylinderGeometry(0.32, 0.32, 0.04, 8), gameMaterial(0x4d7f8a, { roughness: 0.25, metalness: 0.15, emissive: 0x1c4f5c, emissiveIntensity: 0.25 }), 2.95, ink + 0.87, 0.55);
    shadowMesh(group, new THREE.TorusGeometry(0.385, 0.04, 4, 10), iron, 2.95, ink + 0.68, 0.55).rotation.x = Math.PI / 2;
    addCircleCollider(world, spec, 2.95, 0.55, 0.42, `building-${spec.id}-barrel`);
    return;
  }

  if (spec.kind === 'tavern') {
    // Oak trestle table with stools and tankards.
    const tx = -1.75;
    const tz = 0.78;
    shadowMesh(group, new THREE.BoxGeometry(1.55, 0.12, 0.86), shared.plankMats[0], tx, ink + 0.86, tz);
    for (const sx of [-0.6, 0.6]) {
      for (const sz of [-0.3, 0.3]) shadowMesh(group, new THREE.BoxGeometry(0.12, 0.84, 0.12), shared.plankMats[1], tx + sx, ink + 0.43, tz + sz);
    }
    for (const sx of [-0.42, 0.42]) {
      shadowMesh(group, new THREE.CylinderGeometry(0.19, 0.2, 0.46, 7), shared.logMat, tx + sx, ink + 0.23, tz + 0.66);
      shadowMesh(group, new THREE.CylinderGeometry(0.17, 0.19, 0.46, 7), shared.logMat, tx + sx, ink + 0.23, tz - 0.66);
    }
    for (const mx of [-0.4, 0.05, 0.45]) {
      shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.06, 0.2, 7), gameMaterial(0xa98652, { roughness: 0.6, metalness: 0.2 }), tx + mx, ink + 1.02, tz + (mx === 0.05 ? -0.12 : 0.1));
    }
    shadowMesh(group, new THREE.BoxGeometry(0.09, 0.16, 0.09), shared.glowWarm, tx, ink + 1.0, tz - 0.05);
    addWallCollider(world, spec, tx - 0.78, tz, tx + 0.78, tz, 0.36, `building-${spec.id}-table`);

    // Barrels in the front-left corner.
    for (const [bx, bz, sc] of [[-ix + 0.4, 1.72, 1], [-ix + 1.05, 2.05, 0.82]] as const) {
      shadowMesh(group, new THREE.CylinderGeometry(0.34 * sc, 0.38 * sc, 0.86 * sc, 8), shared.plankMats[0], bx, ink + 0.43 * sc, bz);
      shadowMesh(group, new THREE.TorusGeometry(0.365 * sc, 0.04, 4, 10), iron, bx, ink + 0.64 * sc, bz).rotation.x = Math.PI / 2;
    }
    addCircleCollider(world, spec, -ix + 0.7, 1.9, 0.58, `building-${spec.id}-barrels`);

    // Eye-level shelf of tankards and bottles on the back wall, above a wooden
    // serving counter so nothing floats high on a blank wall.
    const shelfY = ink + 1.6;
    shadowMesh(group, new THREE.BoxGeometry(1.7, 0.1, 0.34), shared.plankMats[1], -0.15, shelfY, -iz + 0.2);
    for (let i = 0; i < 6; i++) {
      shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.065, 0.22, 6), i % 3 === 0 ? gameMaterial(0x4e9b7c, { roughness: 0.5 }) : gameMaterial(0xa98652, { roughness: 0.6 }), -0.85 + i * 0.28, shelfY + 0.17, -iz + 0.2);
    }
    shadowMesh(group, new THREE.BoxGeometry(1.9, 0.12, 0.62), shared.plankMats[0], -0.15, ink + 0.92, -iz + 0.62);
    for (const sx of [-0.78, 0.48]) {
      for (const sz of [-0.2, 0.2]) shadowMesh(group, new THREE.BoxGeometry(0.12, 0.86, 0.12), shared.plankMats[1], -0.15 + sx, ink + 0.43, -iz + 0.62 + sz);
    }
    for (const mx of [-0.6, -0.15, 0.3]) {
      shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.06, 0.2, 7), gameMaterial(0xa98652, { roughness: 0.6, metalness: 0.2 }), mx, ink + 1.08, -iz + 0.62);
    }
    // Warm banners on the side walls for the Inn feel.
    for (const side of [-1, 1]) {
      const bx = side * (ix - 0.03);
      shadowMesh(group, new THREE.BoxGeometry(0.06, 1.15, 0.82), gameMaterial(0x3a76b5, { roughness: 0.92 }), bx, 2.05, -0.15);
      shadowMesh(group, new THREE.BoxGeometry(0.07, 0.3, 0.5), gold, bx - side * 0.01, 2.28, -0.15);
      shadowMesh(group, new THREE.BoxGeometry(0.08, 0.1, 0.9), shared.barkDark, bx, 2.66, -0.15);
    }
    // Firewood stack beside the cooking range.
    for (let i = 0; i < 6; i++) {
      shadowMesh(group, new THREE.CylinderGeometry(0.08, 0.09, 0.72, 6), shared.logMat, -ix + 0.26, ink + 0.14 + Math.floor(i / 3) * 0.16, -1.35 + (i % 3) * 0.19).rotation.x = Math.PI / 2;
    }
    return;
  }

  if (spec.kind === 'store') {
    // Supply shelves along both side walls.
    const goods = [gameMaterial(0xc98a36, { roughness: 0.7 }), gameMaterial(0x4e9b7c, { roughness: 0.6 }), gameMaterial(0xb5563f, { roughness: 0.65 }), gameMaterial(0xe8dcc0, { roughness: 0.9 })];
    for (const side of [-1, 1]) {
      const sx = side * (ix - 0.22);
      shadowMesh(group, new THREE.BoxGeometry(0.42, 2.1, 0.16), shared.plankMats[1], sx, ink + 1.05, -1.75);
      shadowMesh(group, new THREE.BoxGeometry(0.42, 2.1, 0.16), shared.plankMats[1], sx, ink + 1.05, 1.35);
      for (const sy of [0.72, 1.22, 1.72]) {
        shadowMesh(group, new THREE.BoxGeometry(0.44, 0.08, 3.15), shared.plankMats[0], sx, ink + sy, -0.2);
        for (let i = 0; i < 5; i++) {
          const gz = -1.35 + i * 0.58;
          const gm = goods[(i + (side > 0 ? 1 : 0)) % goods.length];
          if (i % 2 === 0) shadowMesh(group, new THREE.BoxGeometry(0.3, 0.26 + (i % 3) * 0.05, 0.34), gm, sx - side * 0.03, ink + sy + 0.19, gz);
          else shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.1, 0.3, 6), gm, sx - side * 0.03, ink + sy + 0.19, gz);
        }
      }
    }
    addWallCollider(world, spec, -ix + 0.26, -1.6, -ix + 0.26, 1.2, 0.3, `building-${spec.id}-shelf`);
    addWallCollider(world, spec, ix - 0.26, -1.6, ix - 0.26, 1.2, 0.3, `building-${spec.id}-shelf`);

    // Stacked crates and a sack pile near the front-right corner.
    shadowMesh(group, new THREE.BoxGeometry(0.78, 0.78, 0.78), shared.plankMats[1], ix - 0.75, ink + 0.39, 1.75).rotation.y = 0.22;
    shadowMesh(group, new THREE.BoxGeometry(0.58, 0.58, 0.58), shared.plankMats[2], ix - 0.8, ink + 1.06, 1.72).rotation.y = 0.6;
    const sack = shadowMesh(group, new THREE.IcosahedronGeometry(0.28, 0), gameMaterial(0xc7b58e, { roughness: 0.98 }), ix - 1.35, ink + 0.3, 2.06);
    sack.scale.set(1.0, 1.15, 0.9);
    addCircleCollider(world, spec, ix - 0.85, 1.82, 0.56, `building-${spec.id}-crates`);

    // Counter collider across the existing store prop.
    addWallCollider(world, spec, -1.25, -1.35, 1.25, -1.35, 0.32, `building-${spec.id}-counter`);

    // Hanging shelf with lanterns above the counter.
    shadowMesh(group, new THREE.BoxGeometry(2.4, 0.1, 0.3), shared.plankMats[1], 0, ink + 2.34, -iz + 0.2);
    for (const lx of [-0.85, 0, 0.85]) {
      shadowMesh(group, new THREE.BoxGeometry(0.16, 0.24, 0.16), shared.glowWarm, lx, ink + 2.18, -iz + 0.26);
    }
    return;
  }

  if (spec.kind === 'fletching') {
    // Bow racks along both log walls.
    for (const side of [-1, 1]) {
      const rx = side * (ix - 0.05);
      shadowMesh(group, new THREE.BoxGeometry(0.1, 1.05, 2.5), shared.plankMats[1], rx, ink + 1.62, -0.2);
      for (let i = 0; i < 3; i++) {
        const wz = -1.05 + i * 0.78;
        const bow = shadowMesh(group, new THREE.TorusGeometry(0.32, 0.045, 5, 12, Math.PI), shared.plankMats[2], rx - side * 0.1, ink + 1.58, wz);
        bow.rotation.z = Math.PI / 2;
        bow.rotation.y = side * Math.PI / 2;
        bow.scale.set(0.8, 1, 1);
        shadowMesh(group, new THREE.BoxGeometry(0.035, 0.62, 0.035), gameMaterial(0xf2ead6, { roughness: 0.75 }), rx - side * 0.12, ink + 1.58, wz);
      }
      // Arrow bundle hanging under the rack.
      for (let i = 0; i < 4; i++) {
        shadowMesh(group, new THREE.CylinderGeometry(0.025, 0.025, 0.72, 5), shared.stumpTopMat, rx - side * 0.14, ink + 0.86, -0.85 + i * 0.13).rotation.x = 0.18;
      }
    }
    // Cured pelts pinned to the back wall flanking the bench.
    for (const side of [-1, 1]) {
      const pelt = shadowMesh(group, new THREE.BoxGeometry(1.15, 1.25, 0.09), gameMaterial(side > 0 ? 0x9a6f45 : 0x7d5a3a, { roughness: 0.96 }), side * 2.4, ink + 1.72, -iz + 0.06);
      pelt.rotation.z = side * 0.08;
      shadowMesh(group, new THREE.DodecahedronGeometry(0.13, 0), gameMaterial(0xd8cbb0, { roughness: 0.95 }), side * 2.4, ink + 2.42, -iz + 0.14);
    }
    // Workbench beside the bench station (left side), with shavings and a vice.
    shadowMesh(group, new THREE.BoxGeometry(1.15, 0.12, 0.74), shared.plankMats[0], -2.35, ink + 0.88, -0.25);
    for (const sx of [-2.85, -1.85]) for (const sz of [-0.52, 0.02]) shadowMesh(group, new THREE.BoxGeometry(0.11, 0.86, 0.11), shared.logMat, sx, ink + 0.43, sz);
    shadowMesh(group, new THREE.BoxGeometry(0.16, 0.22, 0.2), iron, -2.62, ink + 1.04, -0.25);
    for (let i = 0; i < 4; i++) {
      shadowMesh(group, new THREE.CylinderGeometry(0.022, 0.022, 0.66, 5), shared.stumpTopMat, -2.3 + i * 0.1, ink + 0.98, -0.12 + (i % 2) * 0.1).rotation.z = 1.1;
    }
    addWallCollider(world, spec, -2.85, -0.25, -1.85, -0.25, 0.42, `building-${spec.id}-bench`);
    // Log pile in the front-left corner.
    for (let i = 0; i < 5; i++) {
      shadowMesh(group, new THREE.CylinderGeometry(0.1, 0.11, 0.8, 6), shared.logMat, -ix + 0.34, ink + 0.16 + Math.floor(i / 3) * 0.19, 1.75 + (i % 3) * 0.15).rotation.x = Math.PI / 2;
    }
    return;
  }

  // Dwarven Forge Hall: runic pillars, braziers and shield trophy wall.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (ix - 0.55);
      const pz = sz * (iz - 0.55);
      shadowMesh(group, new THREE.BoxGeometry(0.46, WALL_H - 0.1, 0.46), shared.stoneMats[1], px, ink + (WALL_H - 0.1) / 2, pz);
      shadowMesh(group, new THREE.BoxGeometry(0.56, 0.18, 0.56), shared.stoneMats[2], px, 0.16, pz);
      shadowMesh(group, new THREE.BoxGeometry(0.1, 0.72, 0.5), shared.glowOrange, px - sx * 0.2, ink + 1.5, pz);
      addCircleCollider(world, spec, px, pz, 0.38, `building-${spec.id}-pillar`);
    }
  }
  // Floor rune ring between the smeltery and the anvil.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.92, 20),
    gameMaterial(0xffb347, { emissive: 0xc06a17, emissiveIntensity: 0.85, roughness: 0.6 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, ink + 0.01, -0.1);
  group.add(ring);
  // Braziers along the side walls between the corner pillars.
  for (const side of [-1, 1]) {
    const bx = side * (ix - 0.5);
    const bz = 0.35;
    shadowMesh(group, new THREE.CylinderGeometry(0.24, 0.32, 0.5, 6), shared.stoneMats[1], bx, ink + 0.25, bz);
    shadowMesh(group, new THREE.CylinderGeometry(0.34, 0.26, 0.16, 6), iron, bx, ink + 0.58, bz);
    shadowMesh(group, new THREE.DodecahedronGeometry(0.17, 0), shared.glowOrange, bx, ink + 0.78, bz).scale.set(1.0, 0.8, 1.0);
    addCircleCollider(world, spec, bx, bz, 0.36, `building-${spec.id}-brazier`);
  }
  // Wall shields and crossed axes behind the stations.
  const shield = shadowMesh(group, new THREE.CylinderGeometry(0.52, 0.52, 0.12, 10), shared.stoneMats[2], 0, ink + 2.2, -iz + 0.08);
  shield.rotation.x = Math.PI / 2;
  shadowMesh(group, new THREE.OctahedronGeometry(0.2, 0), shared.glowOrange, 0, ink + 2.2, -iz + 0.17).scale.set(0.8, 1.15, 0.4);
  for (const side of [-1, 1]) {
    const rx = side * (ix - 0.06);
    shadowMesh(group, new THREE.BoxGeometry(0.1, 1.2, 2.2), shared.plankMats[1], rx, ink + 1.72, -0.1);
    for (let i = 0; i < 3; i++) {
      const az = -0.8 + i * 0.7;
      const axe = shadowMesh(group, new THREE.BoxGeometry(0.08, 1.0, 0.09), shared.logMat, rx - side * 0.1, ink + 1.66, az);
      axe.rotation.z = side * 0.06;
      shadowMesh(group, new THREE.BoxGeometry(0.1, 0.26, 0.42), gameMaterial(0xb9c2c9, { roughness: 0.32, metalness: 0.75 }), rx - side * 0.1, ink + 2.1, az);
    }
  }
  // Stone benches by the door.
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.9, 0.16, 0.42), shared.stoneMats[2], side * (DOOR_HALF + 0.85), ink + 0.4, d / 2 - 0.7);
  }
}

/**
 * Hides any enterable building roof while the hero stands inside its footprint.
 * Called every frame from World.update() with the player position.
 */
export function updateEnterableRoofs(this: WorldBuilderThis, px: number, pz: number): void {
  const roofs = this.enterableRoofs as EnterableRoofEntry[] | undefined;
  if (!Array.isArray(roofs) || roofs.length === 0) return;
  let insideAny = false;
  for (const entry of roofs) {
    const dx = px - entry.x;
    const dz = pz - entry.z;
    const cos = Math.cos(entry.rotation);
    const sin = Math.sin(entry.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    // World-space rotated AABB expanded 0.5 units into the doorway opening.
    const inside = Math.abs(lx) <= entry.halfW + 0.5 && Math.abs(lz) <= entry.halfD + 0.5;
    if (inside) insideAny = true;
    if (entry.light) {
      if (entry.light.visible !== inside) entry.light.visible = inside;
      const wanted = inside ? 1.4 : 0;
      if (entry.light.intensity !== wanted) entry.light.intensity = wanted;
    }
    const visible = !inside;
    if (entry.roof.visible !== visible) entry.roof.visible = visible;
    if (entry.group) {
      for (const child of entry.group.children) {
        if (child === entry.roof || child.userData.isRoof !== true) continue;
        if (child.visible !== visible) child.visible = visible;
      }
    }
    if (entry.roof.visible) {
      entry.roof.traverse((child) => {
        if (child.userData.isRoof === true && child.visible !== visible) child.visible = visible;
      });
    }
  }
  // Drives the indoor top-down camera hold while the roof is hidden.
  this.playerIndoors = insideAny;
}
