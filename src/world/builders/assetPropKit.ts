import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bakedPropGeometry, cloneGltfModel, type GltfKey } from '../../engine/GltfLibrary';
import { normalizePropGeometry } from '../../engine/propGeometry';
import {
  DUNGEON_FLOOR_Y,
  dungeonPropClearsObjectives,
  dungeonWalkable,
  type DungeonDef,
  type DungeonId,
} from '../../game/dungeons';
import { composePaintedGeometry, paintedPropMaterial, type PaintedPart } from '../propKit';
import { applyPbrToMaterial, pbrStandardMaterial } from '../pbrTextures';

/**
 * Polished Quaternius More Props furniture/weapons + KayKit tools/resources,
 * baked into vertex-coloured geometry and grounded at box.min.y = 0. Every
 * family becomes ONE InstancedMesh draw call in the overworld, dungeons and
 * The Iron Lattice.
 */
export type AssetPropFamily =
  | 'barrel'
  | 'crate'
  | 'torchMetal'
  | 'weaponStand'
  | 'swordBronze'
  | 'shieldWooden'
  | 'workbench'
  | 'stallEmpty'
  | 'wallWindow'
  | 'wallWindowCap'
  | 'anvil'
  | 'pickaxe'
  | 'axe'
  | 'shovel'
  | 'torch'
  | 'weaponRack'
  | 'bookcase'
  | 'log'
  | 'logStack'
  | 'woodTrough'
  | 'hayRound'
  | 'hayRect'
  | 'rug'
  | 'tableLarge'
  | 'bench'
  | 'chair'
  | 'chest'
  | 'ironChest'
  | 'wallLantern'
  | 'quiver'
  | 'battleaxe'
  | 'bow'
  | 'sword'
  | 'greatsword'
  | 'shieldRound'
  | 'signpost'
  | 'wheelbarrow'
  | 'tent'
  | 'stump'
  | 'quarryRubble'
  | 'quarryRubbleHalf'
  | 'stonePillar'
  | 'stonePillarBroken'
  | 'noticeBoard';

export interface AssetPropDef {
  key: GltfKey;
  height: number;
  tint: number;
  tintStrength: number;
}

export const ASSET_PROP_DEFS: Record<AssetPropFamily, AssetPropDef> = {
  barrel: { key: 'prop.kaykitBarrel', height: 0.92, tint: 0x8b5a2b, tintStrength: 0.92 },
  crate: { key: 'prop.kaykitCrate', height: 0.82, tint: 0x854d27, tintStrength: 0.92 },
  torchMetal: { key: 'prop.torchMetal', height: 1.55, tint: 0x854d27, tintStrength: 0.92 },
  weaponStand: { key: 'prop.weaponStand', height: 1.68, tint: 0x854d27, tintStrength: 0.92 },
  swordBronze: { key: 'prop.swordBronze', height: 1.15, tint: 0x94a3b8, tintStrength: 0.72 },
  shieldWooden: { key: 'prop.shieldWooden', height: 1.15, tint: 0x8b5a2b, tintStrength: 0.72 },
  workbench: { key: 'prop.workbench', height: 0.94, tint: 0x854d27, tintStrength: 0.92 },
  stallEmpty: { key: 'prop.stallEmpty', height: 2.45, tint: 0x8b5a2b, tintStrength: 0.9 },
  wallWindow: { key: 'prop.wallWindow', height: 1.45, tint: 0x854d27, tintStrength: 0.92 },
  wallWindowCap: { key: 'prop.wallWindowCap', height: 0.85, tint: 0x854d27, tintStrength: 0.92 },
  anvil: { key: 'prop.kaykitAnvil', height: 0.82, tint: 0x94a3b8, tintStrength: 0.78 },
  pickaxe: { key: 'prop.kaykitPickaxe', height: 1.1, tint: 0x94a3b8, tintStrength: 0.55 },
  axe: { key: 'prop.kaykitAxe', height: 0.95, tint: 0x94a3b8, tintStrength: 0.55 },
  shovel: { key: 'prop.kaykitShovel', height: 1.05, tint: 0x94a3b8, tintStrength: 0.55 },
  torch: { key: 'prop.kaykitTorch', height: 1.25, tint: 0x334155, tintStrength: 1.0 },
  weaponRack: { key: 'prop.kaykitWeaponRack', height: 1.65, tint: 0x854d27, tintStrength: 0.92 },
  bookcase: { key: 'prop.kaykitBookcase', height: 2.1, tint: 0x854d27, tintStrength: 0.92 },
  log: { key: 'prop.kaykitLog', height: 0.34, tint: 0x8b5a2b, tintStrength: 1.0 },
  logStack: { key: 'prop.kaykitLogStack', height: 0.74, tint: 0x7c4a27, tintStrength: 1.0 },
  woodTrough: { key: 'prop.woodTrough', height: 0.62, tint: 0x8b5a2b, tintStrength: 0.35 },
  hayRound: { key: 'prop.hayBaleRound', height: 1.1, tint: 0xd9b75c, tintStrength: 0.3 },
  hayRect: { key: 'prop.hayBaleRect', height: 0.6, tint: 0xd9b75c, tintStrength: 0.3 },
  rug: { key: 'prop.wovenRug', height: 0.035, tint: 0xffffff, tintStrength: 0.05 },
  tableLarge: { key: 'prop.tableLarge', height: 0.9, tint: 0x8b5a2b, tintStrength: 0.92 },
  bench: { key: 'prop.bench', height: 0.52, tint: 0x8b5a2b, tintStrength: 0.92 },
  chair: { key: 'prop.chair', height: 0.95, tint: 0x8b5a2b, tintStrength: 0.92 },
  chest: { key: 'prop.chestWood', height: 0.68, tint: 0x854d27, tintStrength: 0.92 },
  ironChest: { key: 'prop.ironChest', height: 0.72, tint: 0x854d27, tintStrength: 0.92 },
  wallLantern: { key: 'prop.wallLantern', height: 0.5, tint: 0xd97706, tintStrength: 0.85 },
  quiver: { key: 'prop.quiver', height: 0.9, tint: 0xb08a5c, tintStrength: 0.75 },
  battleaxe: { key: 'prop.battleaxe', height: 1.15, tint: 0x94a3b8, tintStrength: 0.62 },
  bow: { key: 'prop.bow', height: 1.15, tint: 0x9c6b3f, tintStrength: 0.75 },
  sword: { key: 'prop.sword', height: 1.0, tint: 0x94a3b8, tintStrength: 0.62 },
  greatsword: { key: 'prop.greatsword', height: 1.35, tint: 0xa8b4c0, tintStrength: 0.62 },
  shieldRound: { key: 'prop.shieldWooden', height: 0.86, tint: 0xa97848, tintStrength: 0.75 },
  signpost: { key: 'prop.kaykitLog', height: 2.6, tint: 0x7a5634, tintStrength: 0.9 },
  wheelbarrow: { key: 'prop.kaykitWheelbarrow', height: 0.92, tint: 0x8a6240, tintStrength: 0.5 },
  tent: { key: 'prop.kaykitTent', height: 2.45, tint: 0xc9b287, tintStrength: 0.42 },
  stump: { key: 'prop.kaykitTreeCut', height: 0.62, tint: 0x8b5a2b, tintStrength: 0.85 },
  quarryRubble: { key: 'prop.kaykitRubble', height: 0.95, tint: 0x8c96a4, tintStrength: 0.72 },
  quarryRubbleHalf: { key: 'prop.kaykitRubbleHalf', height: 0.62, tint: 0x8c96a4, tintStrength: 0.68 },
  stonePillar: { key: 'prop.kaykitPillar', height: 2.35, tint: 0x8c96a4, tintStrength: 0.55 },
  stonePillarBroken: { key: 'prop.kaykitPillarBroken', height: 1.25, tint: 0x8c96a4, tintStrength: 0.55 },
  noticeBoard: { key: 'prop.kaykitPlank', height: 2.35, tint: 0x8a623e, tintStrength: 0.9 },
};

export const ASSET_PROP_FAMILIES = Object.keys(ASSET_PROP_DEFS) as AssetPropFamily[];

function fallbackGeometry(family: AssetPropFamily): THREE.BufferGeometry {
  const def = ASSET_PROP_DEFS[family];
  const h = def.height;
  const wood = def.tint;
  const dark = 0x4c3a28;
  const iron = 0x5c6570;
  let parts: PaintedPart[];
  switch (family) {
    case 'barrel':
      parts = [
        { geometry: new THREE.CylinderGeometry(0.34, 0.38, 0.9, 10), color: wood, y: 0.45 },
        { geometry: new THREE.CylinderGeometry(0.39, 0.39, 0.08, 10), color: iron, y: 0.24 },
        { geometry: new THREE.CylinderGeometry(0.385, 0.385, 0.08, 10), color: iron, y: 0.66 },
      ];
      break;
    case 'crate':
      parts = [
        { geometry: new THREE.BoxGeometry(0.82, 0.82, 0.82), color: wood, y: 0.41 },
        { geometry: new THREE.BoxGeometry(0.9, 0.1, 0.9), color: dark, y: 0.76 },
        { geometry: new THREE.BoxGeometry(0.9, 0.1, 0.9), color: dark, y: 0.08 },
      ];
      break;
    case 'log':
      parts = [
        { geometry: new THREE.CylinderGeometry(0.17, 0.17, 1.2, 8), color: wood, y: 0.17, rz: Math.PI / 2 },
      ];
      break;
    case 'logStack':
      parts = [
        { geometry: new THREE.BoxGeometry(1.0, 0.62, 0.7), color: wood, y: 0.31 },
      ];
      break;
    case 'shieldWooden':
      parts = [
        { geometry: new THREE.CylinderGeometry(0.46, 0.46, 0.1, 12), color: wood, y: h / 2, rx: Math.PI / 2 },
        { geometry: new THREE.CylinderGeometry(0.18, 0.18, 0.14, 8), color: iron, y: h / 2, z: 0.02, rx: Math.PI / 2 },
      ];
      break;
    case 'swordBronze':
      parts = [
        { geometry: new THREE.BoxGeometry(0.12, h * 0.72, 0.05), color: 0xd8a35c, y: h * 0.36 + 0.22 },
        { geometry: new THREE.BoxGeometry(0.42, 0.09, 0.09), color: 0x8a5a2d, y: 0.24 },
        { geometry: new THREE.BoxGeometry(0.1, 0.24, 0.1), color: 0x5a3a1f, y: 0.12 },
      ];
      break;
    case 'anvil':
      parts = [
        { geometry: new THREE.BoxGeometry(0.7, 0.3, 0.4), color: dark, y: 0.15 },
        { geometry: new THREE.BoxGeometry(0.36, 0.3, 0.3), color: iron, y: 0.45 },
        { geometry: new THREE.BoxGeometry(0.95, 0.24, 0.46), color: iron, y: 0.72 },
      ];
      break;
    case 'workbench':
      parts = [
        { geometry: new THREE.BoxGeometry(1.45, 0.14, 0.72), color: wood, y: h - 0.07 },
        { geometry: new THREE.BoxGeometry(0.12, h - 0.14, 0.62), color: dark, x: -0.6, y: (h - 0.14) / 2 },
        { geometry: new THREE.BoxGeometry(0.12, h - 0.14, 0.62), color: dark, x: 0.6, y: (h - 0.14) / 2 },
        { geometry: new THREE.BoxGeometry(1.2, 0.1, 0.5), color: dark, y: 0.22 },
      ];
      break;
    case 'weaponStand':
    case 'weaponRack':
      parts = [
        { geometry: new THREE.BoxGeometry(1.1, 0.14, 0.44), color: dark, y: 0.07 },
        { geometry: new THREE.BoxGeometry(0.12, h - 0.14, 0.12), color: wood, x: -0.45, y: (h - 0.14) / 2 },
        { geometry: new THREE.BoxGeometry(0.12, h - 0.14, 0.12), color: wood, x: 0.45, y: (h - 0.14) / 2 },
        { geometry: new THREE.BoxGeometry(1.05, 0.1, 0.14), color: wood, y: h - 0.2 },
        { geometry: new THREE.BoxGeometry(0.1, h * 0.55, 0.08), color: iron, x: -0.22, y: h * 0.63 },
        { geometry: new THREE.BoxGeometry(0.1, h * 0.55, 0.08), color: iron, x: 0.2, y: h * 0.63 },
      ];
      break;
    case 'torchMetal':
    case 'torch':
      parts = [
        { geometry: new THREE.CylinderGeometry(0.16, 0.24, 0.16, 6), color: dark, y: 0.08 },
        { geometry: new THREE.CylinderGeometry(0.055, 0.075, h - 0.35, 6), color: wood, y: (h - 0.35) / 2 + 0.12 },
        { geometry: new THREE.CylinderGeometry(0.2, 0.12, 0.22, 6), color: iron, y: h - 0.22 },
        { geometry: new THREE.ConeGeometry(0.16, 0.34, 5), color: 0xffb24a, y: h - 0.04 },
      ];
      break;
    case 'stallEmpty':
      parts = [
        { geometry: new THREE.BoxGeometry(2.4, 0.15, 1.3), color: wood, y: 0.95 },
        { geometry: new THREE.BoxGeometry(2.55, 0.12, 1.45), color: dark, y: 0.08 },
        { geometry: new THREE.BoxGeometry(0.14, h, 0.14), color: dark, x: -1.1, y: h / 2, z: -0.55 },
        { geometry: new THREE.BoxGeometry(0.14, h, 0.14), color: dark, x: 1.1, y: h / 2, z: -0.55 },
        { geometry: new THREE.BoxGeometry(0.14, 2.2, 0.14), color: dark, x: -1.1, y: 1.1, z: 0.55 },
        { geometry: new THREE.BoxGeometry(0.14, 2.2, 0.14), color: dark, x: 1.1, y: 1.1, z: 0.55 },
        { geometry: new THREE.BoxGeometry(2.7, 0.14, 1.7), color: 0x8d3f34, y: h - 0.07, rz: 0.06 },
      ];
      break;
    case 'wallWindowCap':
      parts = [
        { geometry: new THREE.BoxGeometry(1.4, 0.16, 0.2), color: dark, y: 0.08 },
        { geometry: new THREE.BoxGeometry(0.14, h, 0.2), color: dark, x: -0.62, y: h / 2 },
        { geometry: new THREE.BoxGeometry(0.14, h, 0.2), color: dark, x: 0.62, y: h / 2 },
        { geometry: new THREE.BoxGeometry(1.1, 0.1, 0.12), color: 0x9fb8c2, y: h / 2 },
      ];
      break;
    case 'wallWindow':
      parts = [
        { geometry: new THREE.BoxGeometry(1.25, 0.16, 0.18), color: dark, y: 0.08 },
        { geometry: new THREE.BoxGeometry(1.25, 0.16, 0.18), color: dark, y: h - 0.08 },
        { geometry: new THREE.BoxGeometry(0.16, h, 0.18), color: dark, x: -0.55, y: h / 2 },
        { geometry: new THREE.BoxGeometry(0.16, h, 0.18), color: dark, x: 0.55, y: h / 2 },
        { geometry: new THREE.BoxGeometry(0.08, h - 0.2, 0.1), color: 0x9fb8c2, y: h / 2 },
        { geometry: new THREE.BoxGeometry(1.0, 0.08, 0.1), color: 0x9fb8c2, y: h / 2 },
      ];
      break;
    case 'bookcase':
      parts = [
        { geometry: new THREE.BoxGeometry(1.1, h, 0.46), color: wood, y: h / 2 },
        { geometry: new THREE.BoxGeometry(0.92, 0.5, 0.08), color: 0x4a7a8c, y: h * 0.22, z: 0.24 },
        { geometry: new THREE.BoxGeometry(0.92, 0.5, 0.08), color: 0x9c513a, y: h * 0.52, z: 0.24 },
        { geometry: new THREE.BoxGeometry(0.92, 0.5, 0.08), color: 0x5c8a5a, y: h * 0.8, z: 0.24 },
      ];
      break;
    default:
      parts = [
        { geometry: new THREE.CylinderGeometry(0.045, 0.055, h * 0.78, 5), color: wood, y: h * 0.39 },
        { geometry: new THREE.BoxGeometry(0.42, 0.18, 0.12), color: iron, y: h * 0.82 },
      ];
  }
  return composePaintedGeometry(parts);
}

const geometryCache = new Map<AssetPropFamily, THREE.BufferGeometry>();

/**
 * Composite sculpted signpost built ONLY from loaded KayKit log/plank GLBs:
 * one vertical weathered post and three directional arrow boards. No primitive
 * box/cone placeholders. Grounded at box.min.y = 0.
 */
function buildSignpostGeometry(): THREE.BufferGeometry | null {
  const post = bakedPropGeometry('prop.kaykitLog', {
    height: 0.3,
    uniformTint: 0x5f432c,
    tintStrength: 1.0,
    maxTriangles: 360,
  });
  const plank = bakedPropGeometry('prop.kaykitPlank', {
    height: 0.24,
    uniformTint: 0x9a7444,
    tintStrength: 0.92,
    maxTriangles: 280,
  });
  if (!post || !plank) {
    post?.dispose();
    plank?.dispose();
    return null;
  }
  const parts: THREE.BufferGeometry[] = [];
  // Vertical post: rotate the horizontal KayKit log so its long axis stands upright.
  const postGeo = post.clone();
  postGeo.computeBoundingBox();
  const postBox = postGeo.boundingBox!;
  const postSize = postBox.getSize(new THREE.Vector3());
  postGeo.translate(-(postBox.min.x + postBox.max.x) / 2, -postBox.min.y, -(postBox.min.z + postBox.max.z) / 2);
  postGeo.rotateX(Math.PI / 2);
  postGeo.computeBoundingBox();
  const rotatedBox = postGeo.boundingBox!;
  const rotatedH = Math.max(0.01, rotatedBox.max.y - rotatedBox.min.y);
  const yScale = 2.7 / rotatedH;
  postGeo.translate(0, -rotatedBox.min.y, 0);
  postGeo.scale(1, yScale, 1);
  postGeo.computeBoundingBox();
  postGeo.computeBoundingSphere();
  parts.push(postGeo);
  post.dispose();
  // Three sculpted arrow boards at staggered heights/yaws, each pinned to the post.
  const boards: Array<[number, number, number]> = [[2.08, 0.34, 0.48], [1.62, -0.4, -0.44], [1.18, 0.32, 0.46]];
  for (const [y, yaw, xOff] of boards) {
    const board = plank.clone();
    board.computeBoundingBox();
    const box = board.boundingBox!;
    const size = box.getSize(new THREE.Vector3());
    // Long axis becomes width 1.22; keep a slim board profile.
    const longAxis = size.x >= size.z ? 'x' : 'z';
    board.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    if (longAxis === 'x') board.scale(1.22 / Math.max(0.01, size.x), 1, 0.34);
    else {
      board.rotateY(Math.PI / 2);
      board.scale(1.22 / Math.max(0.01, size.z), 1, 0.34);
    }
    board.translate(0, y, 0);
    board.rotateY(yaw);
    board.translate(xOff, 0, 0);
    board.computeBoundingBox();
    board.computeBoundingSphere();
    // Match post vertex-colour brightness so the grain stays readable.
    parts.push(board);
  }
  plank.dispose();
  // GLB log/plank sources can differ in indexed/UV layout: unify to non-indexed
  // position + normal + color before merging so the composite never fails.
  const cleaned = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'color') g.deleteAttribute(attr);
    }
    return g;
  });
  const merged = mergeGeometries(cleaned, false);
  for (const part of cleaned) part.dispose();
  if (!merged) return null;
  merged.computeBoundingBox();
  const box = merged.boundingBox!;
  merged.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  void postSize;
  return merged;
}

/**
 * Composite sculpted town notice board built ONLY from loaded KayKit log and
 * plank GLBs: two vertical posts, a wide plank board and a small cap plank.
 * Grounded at box.min.y = 0 and centred on x/z.
 */
function buildNoticeBoardGeometry(): THREE.BufferGeometry | null {
  const post = bakedPropGeometry('prop.kaykitLog', {
    height: 0.3,
    uniformTint: 0x5f432c,
    tintStrength: 1.0,
    maxTriangles: 320,
  });
  const plank = bakedPropGeometry('prop.kaykitPlank', {
    height: 0.24,
    uniformTint: 0x9a7444,
    tintStrength: 0.9,
    maxTriangles: 280,
  });
  if (!post || !plank) {
    post?.dispose();
    plank?.dispose();
    return null;
  }
  const parts: THREE.BufferGeometry[] = [];
  const addVerticalPost = (x: number): void => {
    const g = post.clone();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    g.rotateX(Math.PI / 2);
    g.computeBoundingBox();
    const rb = g.boundingBox!;
    const rh = Math.max(0.01, rb.max.y - rb.min.y);
    g.translate(0, -rb.min.y, 0);
    g.scale(1, 2.55 / rh, 1);
    g.translate(x, 0, 0);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    parts.push(g);
  };
  addVerticalPost(-0.88);
  addVerticalPost(0.88);
  post.dispose();

  const addPlank = (centerY: number, width: number, thickY: number, depthZ: number): void => {
    const g = plank.clone();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const size = b.getSize(new THREE.Vector3());
    const longX = size.x >= size.z;
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    if (longX) {
      g.scale(width / Math.max(0.01, size.x), 1, depthZ / Math.max(0.01, size.z));
    } else {
      g.rotateY(Math.PI / 2);
      g.scale(width / Math.max(0.01, size.z), 1, depthZ / Math.max(0.01, size.x));
    }
    g.computeBoundingBox();
    const gb = g.boundingBox!;
    const gh = Math.max(0.01, gb.max.y - gb.min.y);
    g.translate(0, -gb.min.y, 0);
    g.scale(1, thickY / gh, 1);
    g.translate(0, centerY - thickY / 2, 0);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    parts.push(g);
  };
  // Main notice board face (1.0 tall, centred at y = 1.72).
  addPlank(1.72, 2.15, 1.0, 0.16);
  // Slim rain cap plank above the board (centred at y = 2.3).
  addPlank(2.34, 2.42, 0.18, 0.3);
  plank.dispose();

  const cleaned = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'color') g.deleteAttribute(attr);
    }
    return g;
  });
  const merged = mergeGeometries(cleaned, false);
  for (const part of cleaned) part.dispose();
  if (!merged) return null;
  merged.computeBoundingBox();
  const box = merged.boundingBox!;
  merged.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Adds one loaded sculpted KayKit building/well GLTF directly (textures kept,
 * sRGB enforced, vertexColors off when absent, grounded at box.min.y = 0 and
 * normalised to the requested world height). Returns null if unavailable.
 */
export function addKaykitModelMesh(
  parent: THREE.Object3D,
  key: GltfKey,
  height: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  name?: string,
): THREE.Object3D | null {
  const model = cloneGltfModel(key);
  if (!model) return null;
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  if (!(rawSize.y > 1e-4)) return null;
  const s = height / rawSize.y;
  model.scale.setScalar(s);
  model.rotation.y = rotY;
  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x += x - center.x;
  model.position.z += z - center.z;
  model.position.y += y - scaledBox.min.y;
  model.updateMatrixWorld(true);
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std) continue;
      if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
      if (std.emissiveMap) std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      std.vertexColors = Boolean((child.geometry as THREE.BufferGeometry | undefined)?.getAttribute('color'));
      std.needsUpdate = true;
    }
  });
  model.name = name ?? `KaykitModel-${key}`;
  parent.add(model);
  return model;
}

/** Mounted display weapons/shields are strictly normalised by Box3 max dimension. */
export const DISPLAY_PROP_FAMILIES: ReadonlySet<AssetPropFamily> = new Set<AssetPropFamily>([
  'bow', 'quiver', 'sword', 'battleaxe', 'greatsword', 'shieldRound', 'shieldWooden', 'swordBronze',
]);
const DISPLAY_PROP_MAX_DIMENSION = 1.15;

/** Sculpted oak barrel with iron hoops, vertical stave seams and top plank grooves. */
function detailedBarrelGeometry(): THREE.BufferGeometry {
  const parts: PaintedPart[] = [
    { geometry: new THREE.CylinderGeometry(0.34, 0.39, 0.86, 12), color: 0x8b5a2b, y: 0.43 },
    { geometry: new THREE.CylinderGeometry(0.31, 0.31, 0.025, 12), color: 0x9a6335, y: 0.875 },
  ];
  for (const [y, r] of [[0.15, 0.37], [0.43, 0.352], [0.74, 0.35]] as const) {
    parts.push({ geometry: new THREE.TorusGeometry(r, 0.032, 5, 12), color: 0x334155, y, rx: Math.PI / 2 });
  }
  parts.push({ geometry: new THREE.TorusGeometry(0.335, 0.025, 5, 12), color: 0x334155, y: 0.88, rx: Math.PI / 2 });
  // Vertical stave seams around the barrel side.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push({
      geometry: new THREE.BoxGeometry(0.022, 0.78, 0.025),
      color: 0x6b4423,
      x: Math.sin(a) * 0.366,
      y: 0.43,
      z: Math.cos(a) * 0.366,
      ry: a,
    });
  }
  // Crisp plank grooves across the top lid so barrels never read as flat circles.
  for (const z of [-0.16, 0, 0.16]) {
    parts.push({ geometry: new THREE.BoxGeometry(0.56, 0.016, 0.024), color: 0x6b4423, y: 0.892, z });
  }
  return composePaintedGeometry(parts);
}

const PBR_WOOD_FAMILIES = new Set<AssetPropFamily>(['tableLarge', 'bench', 'chair', 'workbench']);
const PBR_METAL_FAMILIES = new Set<AssetPropFamily>(['ironChest', 'weaponRack', 'weaponStand']);
const pbrMaterialCache = new Map<AssetPropFamily, THREE.Material>();

/** Shared PBR material for barrels, wooden furniture and brushed metal props. */
export function pbrPropMaterial(family: AssetPropFamily): THREE.Material {
  const cached = pbrMaterialCache.get(family);
  if (cached) return cached;
  let material: THREE.Material;
  if (family === 'torch') {
    material = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  } else if (family === 'barrel') {
    material = applyPbrToMaterial(paintedPropMaterial(), {
      color: 'woodenBarrel',
      repeatX: 1,
      repeatY: 1,
      tint: 0xb88454,
    });
  } else if (PBR_WOOD_FAMILIES.has(family)) {
    material = applyPbrToMaterial(paintedPropMaterial(), {
      color: family === 'workbench' ? 'cedarPlanks' : 'woodTable',
      repeatX: 1.2,
      repeatY: 1.2,
      tint: family === 'workbench' ? 0xa8865c : 0xa97848,
    });
  } else if (PBR_METAL_FAMILIES.has(family)) {
    const useB = family === 'weaponRack' || family === 'weaponStand';
    material = pbrStandardMaterial({
      color: useB ? 'metal043Color' : 'metal040Color',
      normal: useB ? 'metal043Normal' : 'metal040Normal',
      rough: useB ? 'metal043Rough' : 'metal040Rough',
      repeatX: 1.1,
      repeatY: 1.1,
      tint: useB ? 0x8e99a3 : 0xa2adb7,
      metalness: 0.72,
      roughness: 0.44,
    });
  } else {
    material = paintedPropMaterial();
  }
  pbrMaterialCache.set(family, material);
  return material;
}

/** Generates box-projected UVs for baked GLB props that ship without texture coords. */
function ensureBoxUV(geometry: THREE.BufferGeometry, scale = 1.2): void {
  if (geometry.getAttribute('uv')) return;
  const pos = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!pos || !normal) return;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    if (nx >= ny && nx >= nz) {
      uv[i * 2] = z / scale;
      uv[i * 2 + 1] = y / scale;
    } else if (ny >= nx && ny >= nz) {
      uv[i * 2] = x / scale;
      uv[i * 2 + 1] = z / scale;
    } else {
      uv[i * 2] = x / scale;
      uv[i * 2 + 1] = y / scale;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Baked + Box3-grounded geometry for one asset family (with painted fallback). */
export function assetPropGeometry(family: AssetPropFamily): THREE.BufferGeometry {
  const cached = geometryCache.get(family);
  if (cached) return cached;
  const def = ASSET_PROP_DEFS[family];
  let geometry: THREE.BufferGeometry | null = null;
  if (family === 'barrel') {
    geometry = detailedBarrelGeometry();
  } else if (family === 'signpost') {
    geometry = buildSignpostGeometry();
  } else if (family === 'noticeBoard') {
    geometry = buildNoticeBoardGeometry();
  } else {
    try {
      geometry = bakedPropGeometry(def.key, {
        height: def.height,
        uniformTint: def.tint,
        tintStrength: def.tintStrength,
        maxTriangles: 2600,
      });
    } catch {
      geometry = null;
    }
  }
  const normalized = normalizePropGeometry(geometry ?? fallbackGeometry(family), def.height);
  if (DISPLAY_PROP_FAMILIES.has(family)) {
    // Strict Box3 normalisation: longest dimension is exactly 1.15 units.
    normalized.computeBoundingBox();
    const box = normalized.boundingBox;
    if (box) {
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 1e-6) {
        const center = box.getCenter(new THREE.Vector3());
        const s = DISPLAY_PROP_MAX_DIMENSION / maxDim;
        normalized.translate(-center.x, -box.min.y, -center.z);
        normalized.scale(s, s, s);
        normalized.computeBoundingBox();
        normalized.computeBoundingSphere();
      }
    }
  }
  if (!normalized.getAttribute('color')) {
    // Guarantee a natural vertex colour even if a GLB lacked COLOR_0.
    const count = normalized.getAttribute('position')?.count ?? 0;
    const tint = new THREE.Color(def.tint);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    normalized.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  if (family !== 'barrel' && (PBR_WOOD_FAMILIES.has(family) || PBR_METAL_FAMILIES.has(family))) ensureBoxUV(normalized);
  geometryCache.set(family, normalized);
  return normalized;
}

/**
 * Adds one grounded loaded-GLB asset prop mesh (barrel, crate, etc.) to a
 * building or prop group. Returns the mesh so callers can layer or hide it.
 */
export function addAssetPropMesh(
  parent: THREE.Object3D,
  family: AssetPropFamily,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  scale = 1,
): THREE.Mesh {
  const material = pbrPropMaterial(family);
  if (family === 'log') {
    (material as unknown as { roughness: number }).roughness = 0.85;
    (material as unknown as { metalness: number }).metalness = 0;
  }
  const mesh = new THREE.Mesh(assetPropGeometry(family), material);
  mesh.name = `AssetProp-${family}`;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.scale.setScalar(scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (family === 'torch') {
    // Warm glowing orange-amber flame on top of the dark wrought-iron stand.
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa63c, toneMapped: false });
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), flameMat);
    flame.name = 'TorchAmberFlame';
    flame.position.set(0, 1.28, 0);
    flame.scale.set(0.85, 1.55, 0.85);
    mesh.add(flame);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: 0xffe28a, toneMapped: false }));
    core.position.set(0, 0.02, 0.02);
    core.scale.set(0.8, 1.3, 0.8);
    flame.add(core);
  }
  parent.add(mesh);
  return mesh;
}

const forgedSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.28 });
const warmCedarMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, metalness: 0.0, roughness: 0.88 });
const cutGrainMat = new THREE.MeshStandardMaterial({ color: 0xd6b485, metalness: 0.0, roughness: 0.92 });
const wroughtIronMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
const axeHandleMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, metalness: 0.0, roughness: 0.85 });
const amberFlameMat = new THREE.MeshBasicMaterial({ color: 0xffa63c, toneMapped: false });
const amberCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe28a, toneMapped: false });

/**
 * Chopping stump + forged-steel axe: blade sunk 0.15 units into the top centre
 * of a warm cedar-oak stump, handle angled up at rotation.z ~0.65 rad.
 */
export function addChoppingStumpWithAxe(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  scale = 1,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ChoppingStumpWithAxe';
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  group.scale.setScalar(scale);
  parent.add(group);
  // Vertical chopping stump: warm cedar-oak bark sides + tan cut-wood top.
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.64, 10), warmCedarMat);
  stump.position.y = 0.32;
  stump.castShadow = true;
  stump.receiveShadow = true;
  group.add(stump);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.045, 10), cutGrainMat);
  top.position.y = 0.645;
  top.receiveShadow = true;
  group.add(top);
  const grainRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 5, 12), warmCedarMat);
  grainRing.rotation.x = Math.PI / 2;
  grainRing.position.y = 0.672;
  group.add(grainRing);
  // Fallen log beside the stump with warm cut-wood end grain.
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 9), warmCedarMat);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.45;
  log.position.set(0.62, 0.18, 0.34);
  log.castShadow = true;
  log.receiveShadow = true;
  group.add(log);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.16, 9), cutGrainMat);
    cap.position.set(0.62 + side * 0.585 * Math.cos(0.45), 0.18, 0.34);
    cap.rotation.y = side * (Math.PI / 2 - 0.45);
    group.add(cap);
  }
  // Axe: handle extends upward at 0.65 rad; head blade sinks 0.15 into stump top.
  const axe = new THREE.Group();
  axe.name = 'EmbeddedChoppingAxe';
  axe.position.set(0.02, 0.47, 0.0);
  axe.rotation.set(0, 0.3, 0.65);
  group.add(axe);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.95, 7), axeHandleMat);
  handle.position.y = 0.4;
  handle.castShadow = true;
  axe.add(handle);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.21, 0.065), forgedSteelMat);
  head.position.set(0.1, 0.0, 0);
  head.castShadow = true;
  axe.add(head);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.25, 0.035), forgedSteelMat);
  blade.position.set(0.25, -0.01, 0);
  blade.rotation.z = -0.22;
  axe.add(blade);
  return group;
}

/** Dark wrought-iron standing torch brazier with a warm orange-amber flame. */
export function addWroughtIronTorch(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  scale = 1,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'WroughtIronTorch';
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  group.scale.setScalar(scale);
  parent.add(group);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 1.05, 7), wroughtIronMat);
  pole.position.y = 0.525;
  pole.castShadow = true;
  group.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 8), wroughtIronMat);
  base.position.y = 0.04;
  group.add(base);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.2, 8, 1, true), wroughtIronMat);
  bowl.position.y = 1.12;
  group.add(bowl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 5, 10), wroughtIronMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.22;
  group.add(ring);
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), amberFlameMat);
  flame.name = 'TorchAmberFlame';
  flame.position.y = 1.34;
  flame.scale.set(0.9, 1.7, 0.9);
  group.add(flame);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), amberCoreMat);
  core.position.y = 1.3;
  core.scale.set(0.85, 1.5, 0.85);
  group.add(core);
  return group;
}

/**
 * Tiles loaded KayKit wooden fence GLB panels along one straight run as a
 * single InstancedMesh. Returns false if the GLB is unavailable so callers
 * can keep their emergency fallback.
 */
export function addKaykitFenceRun(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  height = 1.15,
  name = 'KaykitFenceRun',
): boolean {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (!(len > 0.35)) return true;
  let geo: THREE.BufferGeometry | null = null;
  try {
    geo = bakedPropGeometry('prop.kaykitFence', {
      height,
      uniformTint: 0x7c4a27,
      tintStrength: 1.0,
      maxTriangles: 560,
    });
  } catch {
    geo = null;
  }
  if (!geo) return false;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  if (bb.max.z - bb.min.z > bb.max.x - bb.min.x) {
    geo.rotateY(Math.PI / 2);
    geo.computeBoundingBox();
  }
  const box = geo.boundingBox!;
  const nativeLen = Math.max(0.1, box.max.x - box.min.x);
  const panels = Math.max(1, Math.round(len / 2.1));
  const panelLen = len / panels;
  const rotY = Math.atan2(-(z2 - z1), x2 - x1);
  const mesh = new THREE.InstancedMesh(geo, pbrPropMaterial('log'), panels);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < panels; i++) {
    const t = (i + 0.5) / panels;
    dummy.position.set(x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(panelLen / nativeLen, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
  return true;
}

export interface AssetPropPlacement {
  family: AssetPropFamily;
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
}

/** Builds ONE InstancedMesh per used family; geometry rests at box.min.y = 0. */
export function createAssetPropInstancedGroup(
  placements: AssetPropPlacement[],
  name: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  const buckets = new Map<AssetPropFamily, AssetPropPlacement[]>();
  for (const p of placements) {
    const list = buckets.get(p.family);
    if (list) list.push(p);
    else buckets.set(p.family, [p]);
  }
  const dummy = new THREE.Object3D();
  for (const [family, list] of buckets) {
    if (list.length === 0) continue;
    const mesh = new THREE.InstancedMesh(
      assetPropGeometry(family),
      pbrPropMaterial(family),
      list.length,
    );
    mesh.name = `${name}-${family}`;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY ?? 0, 0);
      dummy.scale.setScalar(p.scale ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  return group;
}

const DUNGEON_PROP_PLAN: Record<DungeonId, AssetPropFamily[]> = {
  dwarvenDeepMine: ['workbench', 'anvil', 'pickaxe', 'pickaxe', 'shovel', 'torchMetal', 'weaponStand', 'barrel', 'crate'],
  shadowCrypt: ['wallWindow', 'shieldWooden', 'swordBronze', 'weaponStand', 'torchMetal', 'bookcase', 'crate', 'barrel'],
  goblinWarrens: ['weaponStand', 'swordBronze', 'shieldWooden', 'stallEmpty', 'barrel', 'crate', 'torchMetal', 'workbench'],
  dragonsCaldera: ['weaponStand', 'shieldWooden', 'swordBronze', 'torchMetal', 'anvil', 'workbench', 'crate', 'barrel'],
  robotBunker: ['workbench', 'anvil', 'axe', 'pickaxe', 'weaponStand', 'torchMetal', 'crate', 'barrel'],
  robotCoolant: ['workbench', 'pickaxe', 'shovel', 'torchMetal', 'weaponStand', 'crate', 'barrel', 'shieldWooden'],
  robotCoreVault: ['weaponStand', 'swordBronze', 'shieldWooden', 'torchMetal', 'workbench', 'bookcase', 'crate', 'barrel'],
};

/** Wall-hugging InstancedMesh asset props for one dungeon chamber. */
export function buildDungeonAssetProps(def: DungeonDef): THREE.Group | null {
  const plan = DUNGEON_PROP_PLAN[def.id];
  if (!plan) return null;
  type Candidate = { lx: number; z: number; edge: number };
  const candidates: Candidate[] = [];
  const minX = def.bounds.minX - def.originX;
  const maxX = def.bounds.maxX - def.originX;
  const minZ = def.bounds.minZ;
  const maxZ = def.bounds.maxZ;
  const bossFeatures = def.mapFeatures.filter((f) => f.kind === 'boss');
  const cleared = (lx: number, z: number): boolean => {
    if (!dungeonWalkable(def, def.originX + lx, z, 1.0)) return false;
    if (!dungeonPropClearsObjectives(def, lx, z, 0.7)) return false;
    for (const f of def.mapFeatures) {
      if (f.kind === 'torch' || f.kind === 'vein' || f.kind === 'pillar') continue;
      if (Math.hypot(lx - f.x, z - f.z) < 2.0) return false;
    }
    for (const f of bossFeatures) {
      if (Math.hypot(lx - f.x, z - f.z) < ((f as { r?: number }).r ?? 3) + 2.0) return false;
    }
    return true;
  };
  for (let lx = minX + 1.5; lx <= maxX - 1.5; lx += 2.4) {
    for (let z = minZ + 1.5; z <= maxZ - 1.5; z += 2.4) {
      if (!cleared(lx, z)) continue;
      let edge = 0;
      for (const [ox, oz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]] as const) {
        if (!dungeonWalkable(def, def.originX + lx + ox, z + oz, 0.78)) edge += 1;
      }
      candidates.push({ lx, z, edge });
    }
  }
  candidates.sort((a, b) => b.edge - a.edge || a.z - b.z || a.lx - b.lx);
  const placements: AssetPropPlacement[] = [];
  const used: Array<{ lx: number; z: number }> = [];
  const radii: Partial<Record<AssetPropFamily, number>> = {
    stallEmpty: 1.6,
    wallWindow: 0.9,
    weaponRack: 0.95,
    workbench: 0.95,
    bookcase: 0.8,
    barrel: 0.55,
    crate: 0.55,
  };
  for (const family of plan) {
    const radius = radii[family] ?? 0.62;
    const spot = candidates.find((c) => {
      if (used.some((u) => Math.hypot(u.lx - c.lx, u.z - c.z) < radius + 1.6)) return false;
      if (family === 'stallEmpty' && c.edge < 1) return false;
      if (family === 'wallWindow' && c.edge < 1) return false;
      return true;
    });
    if (!spot) continue;
    used.push({ lx: spot.lx, z: spot.z });
    const shapeCentroid = def.shapes[0];
    const cx = !shapeCentroid ? 0 : shapeCentroid.kind === 'capsule' ? (shapeCentroid.x1 + shapeCentroid.x2) / 2 : shapeCentroid.x;
    const cz = !shapeCentroid ? 0 : shapeCentroid.kind === 'capsule' ? (shapeCentroid.z1 + shapeCentroid.z2) / 2 : shapeCentroid.z;
    const rotY = Math.atan2(cx - spot.lx, cz - spot.z);
    placements.push({
      family,
      x: def.originX + spot.lx,
      y: DUNGEON_FLOOR_Y,
      z: spot.z,
      rotY,
    });
  }
  if (placements.length === 0) return null;
  return createAssetPropInstancedGroup(placements, `DungeonAssetProps-${def.id}`);
}
