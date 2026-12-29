import * as THREE from 'three';
import { localToWorld } from '../../game/config';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import { FLOOR_Y } from '../groundLayers';
import type { WorldBuilderThis } from './context';
import { addNamedNpcFallbackFigure, attachNamedNpcGltf } from './structures';
import { addAssetPropMesh, type AssetPropFamily } from './assetPropKit';
import { addHearthFire } from './campfirePrefab';

/**
 * Spacious 14 x 12 interiors for the walk-in buildings. Every prop keeps a
 * collider only where it stands, so the hero can walk all the way around the
 * teller booths, furnaces, anvils, cooking range and shop counters.
 */
export interface LargeInteriorSpec {
  id: string;
  kind: 'bank' | 'forge' | 'tavern' | 'store' | 'fletching' | 'dwarfHall' | 'dwarfBank' | 'dwarfProvision' | 'dwarfWorkshop';
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
}

interface InteriorStyle {
  trimMat: THREE.Material;
  wallMat: THREE.Material;
}

function addWallCollider(
  world: WorldBuilderThis,
  spec: LargeInteriorSpec,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  radius: number,
  tag: string,
): void {
  const a = localToWorld(spec.x, spec.z, spec.rotation, x1, z1);
  const b = localToWorld(spec.x, spec.z, spec.rotation, x2, z2);
  world.colliders.push({ x: a.x, z: a.z, x2: b.x, z2: b.z, radius, tag });
}

function addCircleCollider(world: WorldBuilderThis, spec: LargeInteriorSpec, lx: number, lz: number, radius: number, tag: string): void {
  const p = localToWorld(spec.x, spec.z, spec.rotation, lx, lz);
  world.colliders.push({ x: p.x, z: p.z, radius, tag });
}

/** Keeps small authored details (coins, tankards, tools) through the static merge. */
function detail<T extends THREE.Mesh>(mesh: T): T {
  mesh.userData.keepDetail = true;
  return mesh;
}

function addInteriorBatch(
  world: WorldBuilderThis,
  spec: LargeInteriorSpec,
  family: 'barrel' | 'crate' | 'lantern' | 'crystal',
  lx: number,
  lz: number,
  y: number,
  options: { scale?: number; rotY?: number } = {},
): void {
  const system = world.storyPropSystem as
    | { add: (family: 'barrel' | 'crate' | 'lantern' | 'crystal', x: number, y: number, z: number, options?: { scale?: number; rotY?: number }) => void }
    | undefined;
  if (!system) return;
  const p = localToWorld(spec.x, spec.z, spec.rotation, lx, lz);
  system.add(family, p.x, y, p.z, { scale: options.scale ?? 1, rotY: spec.rotation + (options.rotY ?? 0) });
}

function addWallLantern(
  group: THREE.Group,
  trimMat: THREE.Material,
  glowMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  faceX: number,
): void {
  // Loaded GLB iron/wood wall lantern mounted flush on the interior wall.
  addAssetPropMesh(group, 'wallLantern', x - faceX * 0.06, y - 0.3, z, faceX > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0);
  detail(shadowMesh(group, new THREE.BoxGeometry(0.1, 0.18, 0.12), trimMat, x + faceX * 0.02, y - 0.02, z));
  detail(shadowMesh(group, new THREE.BoxGeometry(0.11, 0.15, 0.11), glowMat, x - faceX * 0.13, y - 0.06, z));
}

function addChest(
  group: THREE.Group,
  shared: WorldBuilderThis['shared'],
  iron: THREE.Material,
  gold: THREE.Material,
  x: number,
  y: number,
  z: number,
  rot = 0,
  scale = 1,
): void {
  void shared;
  void iron;
  // Loaded KayKit iron-bound vault chest with a gold lock plate.
  const chest = addAssetPropMesh(group, 'ironChest', x, y, z, rot, scale);
  chest.name = 'LoadedVaultChest';
  const lock = detail(shadowMesh(group, new THREE.BoxGeometry(0.2 * scale, 0.2 * scale, 0.07 * scale), gold, x, y + 0.42 * scale, z + 0.36 * scale));
  lock.rotation.y = rot;
}

function addGoldPile(group: THREE.Group, gold: THREE.Material, bright: THREE.Material, x: number, y: number, z: number, scale = 1): void {
  const pile = new THREE.Group();
  pile.position.set(x, y, z);
  pile.scale.setScalar(scale);
  group.add(pile);
  detail(shadowMesh(pile, new THREE.DodecahedronGeometry(0.4, 0), gold, 0, 0.08, 0)).scale.set(1.25, 0.32, 0.95);
  detail(shadowMesh(pile, new THREE.DodecahedronGeometry(0.24, 0), bright, 0.12, 0.2, 0.05)).scale.set(1.05, 0.5, 0.95);
  const coinOffsets: Array<[number, number, number, number]> = [
    [-0.28, 0.15, 0.12, 0.04],
    [0.26, 0.14, -0.14, 0.3],
    [-0.06, 0.22, -0.26, 0.5],
    [0.34, 0.1, 0.24, 0.7],
    [-0.36, 0.09, -0.2, 0.9],
  ];
  coinOffsets.forEach(([cx, cy, cz, rot], i) => {
    const count = 2 + (i % 2);
    for (let k = 0; k < count; k++) {
      const coin = detail(shadowMesh(pile, new THREE.CylinderGeometry(0.19, 0.19, 0.075, 10), k % 2 === 0 ? gold : bright, cx, cy + k * 0.07, cz));
      coin.rotation.y = rot + k * 0.25;
    }
  });
}

function addShieldRack(
  group: THREE.Group,
  trimMat: THREE.Material,
  shieldMat: THREE.Material,
  iron: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotY: number,
): void {
  const rack = new THREE.Group();
  rack.position.set(x, y, z);
  rack.rotation.y = rotY;
  group.add(rack);
  shadowMesh(rack, new THREE.BoxGeometry(1.55, 0.16, 0.14), trimMat, 0, 0.72, 0);
  shadowMesh(rack, new THREE.BoxGeometry(1.55, 0.14, 0.14), trimMat, 0, -0.55, 0);
  for (const sx of [-0.64, 0.64]) shadowMesh(rack, new THREE.BoxGeometry(0.14, 1.4, 0.12), trimMat, sx, 0.08, 0);
  void shieldMat;
  void iron;
  void rotY;
  // Loaded Quaternius wooden shields mounted flush on the rack board.
  for (const sx of [-0.38, 0.38]) {
    addAssetPropMesh(rack, 'shieldRound', sx, -0.34, 0.07, 0, 1.0);
  }
}

function addStoneTrough(
  group: THREE.Group,
  stoneMat: THREE.Material,
  stoneRim: THREE.Material,
  waterMat: THREE.Material,
  iron: THREE.Material,
  x: number,
  y: number,
  z: number,
  length: number,
  alongZ: boolean,
): void {
  void stoneMat;
  void stoneRim;
  void waterMat;
  void iron;
  // Loaded GLB wooden water trough scaled to the quench-trough footprint.
  addAssetPropMesh(group, 'woodTrough', x, y, z, alongZ ? Math.PI / 2 : 0, length / 2.3);
  // Quenched blade resting across the trough.
  detail(shadowMesh(group, new THREE.BoxGeometry(0.06, 0.06, 1.05), gameMaterial(0xc7d1d8, { roughness: 0.28, metalness: 0.72 }), x + (alongZ ? -0.08 : 0), y + 0.66, z + (alongZ ? 0 : 0.06)));
}

function addCoalBin(
  group: THREE.Group,
  plankMat: THREE.Material,
  iron: THREE.Material,
  coalMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  length = 0.95,
  alongZ = false,
): void {
  const sx = alongZ ? 0.68 : length;
  const sz = alongZ ? length : 0.68;
  shadowMesh(group, new THREE.BoxGeometry(sx, 0.46, sz), plankMat, x, y + 0.23, z);
  for (const end of [-1, 1]) {
    const ox = alongZ ? x : x + end * (length / 2 - 0.06);
    const oz = alongZ ? z + end * (length / 2 - 0.06) : z;
    detail(shadowMesh(group, new THREE.BoxGeometry(alongZ ? sx + 0.05 : 0.1, 0.54, alongZ ? 0.1 : sz + 0.05), iron, ox, y + 0.29, oz));
  }
  for (let i = 0; i < 6; i++) {
    const ox = (i % 3 - 1) * 0.2 * (alongZ ? 1 : 1);
    const oz = (Math.floor(i / 3) - 0.5) * 0.26;
    const px = x + (alongZ ? oz : ox);
    const pz = z + (alongZ ? ox : oz);
    const lump = shadowMesh(group, new THREE.DodecahedronGeometry(0.15 + (i % 2) * 0.03, 0), coalMat, px, y + 0.48 + (i % 2) * 0.06, pz);
    lump.rotation.y = i * 0.8;
  }
}

function addDryingRack(
  group: THREE.Group,
  logMat: THREE.Material,
  hideMats: THREE.Material[],
  x: number,
  y: number,
  z: number,
  length: number,
  alongZ: boolean,
): void {
  const rack = new THREE.Group();
  rack.position.set(x, y, z);
  if (alongZ) rack.rotation.y = Math.PI / 2;
  group.add(rack);
  const half = length / 2;
  for (const sx of [-half, half]) {
    shadowMesh(rack, new THREE.CylinderGeometry(0.065, 0.085, 1.85, 5), logMat, sx, 0.92, 0);
    shadowMesh(rack, new THREE.BoxGeometry(0.16, 0.12, 0.7), logMat, sx, 0.06, 0);
  }
  const rail = shadowMesh(rack, new THREE.CylinderGeometry(0.075, 0.075, length + 0.28, 5), logMat, 0, 1.78, 0);
  rail.rotation.z = Math.PI / 2;
  const lower = shadowMesh(rack, new THREE.CylinderGeometry(0.055, 0.055, length + 0.2, 5), logMat, 0, 0.82, 0);
  lower.rotation.z = Math.PI / 2;
  const hideCount = Math.max(2, Math.floor(length / 0.62));
  for (let i = 0; i < hideCount; i++) {
    const hx = -half + 0.32 + (i * (length - 0.64)) / Math.max(1, hideCount - 1);
    const hide = shadowMesh(rack, new THREE.BoxGeometry(0.42, 0.92 + (i % 2) * 0.12, 0.06), hideMats[i % hideMats.length], hx, 1.28, 0.04);
    hide.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
    detail(hide);
    for (const sx of [-0.13, 0.13]) detail(shadowMesh(rack, new THREE.BoxGeometry(0.035, 0.2, 0.04), gameMaterial(0x8a6a46, { roughness: 0.95 }), hx + sx, 1.72, 0.09));
  }
}

function addArcheryTarget(
  group: THREE.Group,
  woodMat: THREE.Material,
  iron: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotY: number,
  wallMounted = false,
): void {
  const target = new THREE.Group();
  target.position.set(x, y, z);
  target.rotation.y = rotY;
  group.add(target);
  if (!wallMounted) {
    for (const sx of [-0.4, 0.4]) {
      shadowMesh(target, new THREE.BoxGeometry(0.12, 1.45, 0.12), woodMat, sx, 0.72, 0.05);
      shadowMesh(target, new THREE.BoxGeometry(0.14, 0.12, 0.62), woodMat, sx, 0.06, 0.05);
    }
  }
  const straw = shadowMesh(target, new THREE.CylinderGeometry(0.55, 0.55, 0.2, 14), gameMaterial(0xc9a35c, { roughness: 0.95 }), 0, 1.32, 0.08);
  straw.rotation.x = Math.PI / 2;
  const rings: Array<[number, number]> = [[0.44, 0xf2ead4], [0.31, 0xd95b45], [0.18, 0xf2ead4], [0.075, 0xd95b45]];
  rings.forEach(([r, color], i) => {
    const disc = shadowMesh(target, new THREE.CylinderGeometry(r, r, 0.045, 14), gameMaterial(color, { roughness: 0.9 }), 0, 1.32, 0.2 + i * 0.012);
    disc.rotation.x = Math.PI / 2;
    detail(disc);
  });
  detail(shadowMesh(target, new THREE.BoxGeometry(1.15, 0.06, 0.06), iron, 0, 1.95, 0.04));
  detail(shadowMesh(target, new THREE.BoxGeometry(0.06, 0.48, 0.05), gameMaterial(0xf2ead6, { roughness: 0.8 }), 0.22, 1.74, 0.22)).rotation.z = 0.35;
  detail(shadowMesh(target, new THREE.BoxGeometry(0.09, 0.16, 0.06), iron, 0.3, 1.88, 0.22));
}

function addOreCart(
  group: THREE.Group,
  woodMat: THREE.Material,
  metalMat: THREE.Material,
  darkMat: THREE.Material,
  oreMat: THREE.Material,
  x: number,
  y: number,
  z: number,
): void {
  const cart = new THREE.Group();
  cart.position.set(x, y, z);
  group.add(cart);
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.48, 0.48]) shadowMesh(cart, new THREE.BoxGeometry(0.09, 0.08, 1.25), darkMat, sx, 0.08, 0);
  }
  for (const rz of [-0.62, 0.62]) {
    detail(shadowMesh(cart, new THREE.BoxGeometry(1.35, 0.06, 0.12), darkMat, 0, 0.07, rz));
  }
  shadowMesh(cart, new THREE.BoxGeometry(1.22, 0.16, 1.38), woodMat, 0, 0.34, 0);
  shadowMesh(cart, new THREE.BoxGeometry(1.28, 0.52, 0.12), metalMat, 0, 0.66, 0.67);
  shadowMesh(cart, new THREE.BoxGeometry(1.28, 0.52, 0.12), metalMat, 0, 0.66, -0.67);
  for (const sx of [-0.62, 0.62]) {
    shadowMesh(cart, new THREE.BoxGeometry(0.12, 0.5, 1.4), metalMat, sx, 0.66, 0);
    for (const sz of [-0.48, 0.48]) {
      const wheel = shadowMesh(cart, new THREE.CylinderGeometry(0.22, 0.22, 0.12, 8), darkMat, sx, 0.24, sz);
      wheel.rotation.z = Math.PI / 2;
      detail(wheel);
    }
  }
  for (let i = 0; i < 5; i++) {
    const lump = shadowMesh(cart, new THREE.DodecahedronGeometry(0.2 + (i % 2) * 0.04, 0), oreMat, -0.35 + (i % 3) * 0.35, 0.78 + Math.floor(i / 3) * 0.15, -0.25 + (i % 2) * 0.5);
    lump.rotation.y = i * 0.9;
  }
}

function addHammerRack(
  group: THREE.Group,
  plankMat: THREE.Material,
  logMat: THREE.Material,
  metalMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  faceX: number,
): void {
  const rack = new THREE.Group();
  rack.position.set(x, y, z);
  rack.rotation.y = faceX < 0 ? Math.PI / 2 : -Math.PI / 2;
  group.add(rack);
  shadowMesh(rack, new THREE.BoxGeometry(2.0, 0.14, 0.12), plankMat, 0, 0.82, 0);
  shadowMesh(rack, new THREE.BoxGeometry(2.0, 0.14, 0.12), plankMat, 0, -0.62, 0);
  for (const sx of [-0.86, 0.86]) shadowMesh(rack, new THREE.BoxGeometry(0.14, 1.56, 0.1), plankMat, sx, 0.1, 0);
  void plankMat;
  void logMat;
  void metalMat;
  for (let i = 0; i < 4; i++) {
    const hx = -0.66 + i * 0.44;
    const family: AssetPropFamily = i % 2 === 0 ? 'battleaxe' : 'greatsword';
    const h = i % 2 === 0 ? 1.15 : 1.35;
    // Loaded battleaxes and greatswords flush on the wall-mounted forge rack.
    addAssetPropMesh(rack, family, hx, 0.14 - h / 2, 0.08, 0, 1.0);
  }
}

function addStoneBrazier(
  group: THREE.Group,
  stoneMat: THREE.Material,
  rimMat: THREE.Material,
  glowMat: THREE.Material,
  x: number,
  y: number,
  z: number,
): void {
  shadowMesh(group, new THREE.CylinderGeometry(0.27, 0.36, 0.56, 6), stoneMat, x, y + 0.28, z);
  shadowMesh(group, new THREE.CylinderGeometry(0.38, 0.3, 0.2, 6), rimMat, x, y + 0.64, z);
  const coals = shadowMesh(group, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8), gameMaterial(0x272421, { roughness: 0.98 }), x, y + 0.77, z);
  detail(coals);
  detail(shadowMesh(group, new THREE.DodecahedronGeometry(0.12, 0), glowMat, x, y + 0.86, z)).scale.set(1.2, 0.6, 1.1);
}

function sharedGlowHot(fallback: THREE.Material): THREE.Material {
  return fallback;
}

/** Wall-mounted sword & axe rack flush on the north (back) wall. */
function addSwordAxeRack(
  group: THREE.Group,
  plankMat: THREE.Material,
  logMat: THREE.Material,
  metalMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotY = 0,
): void {
  const rack = new THREE.Group();
  rack.position.set(x, y, z);
  rack.rotation.y = rotY;
  group.add(rack);
  shadowMesh(rack, new THREE.BoxGeometry(2.1, 0.14, 0.12), plankMat, 0, 0.86, 0);
  shadowMesh(rack, new THREE.BoxGeometry(2.1, 0.14, 0.12), plankMat, 0, -0.68, 0);
  for (const sx of [-0.9, 0.9]) shadowMesh(rack, new THREE.BoxGeometry(0.14, 1.7, 0.1), plankMat, sx, 0.09, 0);
  void plankMat;
  void logMat;
  void metalMat;
  const weaponFamilies: AssetPropFamily[] = ['sword', 'greatsword', 'battleaxe', 'sword'];
  const weaponHeights: Record<string, number> = { sword: 1.0, greatsword: 1.35, battleaxe: 1.15 };
  for (let i = 0; i < 4; i++) {
    const wx = -0.66 + i * 0.44;
    const family = weaponFamilies[i];
    const h = weaponHeights[family] ?? 1.0;
    // Loaded KayKit swords, greatswords and battleaxes sitting flush on the wall board.
    addAssetPropMesh(rack, family, wx, 0.18 - h / 2, 0.08, 0, 1.0);
  }
}

function goldOrSteel(metalMat: THREE.Material): THREE.Material {
  return metalMat;
}

export function buildLargeInterior(
  world: WorldBuilderThis,
  group: THREE.Group,
  spec: LargeInteriorSpec,
  style: InteriorStyle,
  doorHalf: number,
): void {
  const shared = world.shared;
  const w = spec.width;
  const d = spec.depth;
  const ink = FLOOR_Y + 0.002;
  const ix = w / 2 - 0.28 - 0.02;
  const iz = d / 2 - 0.28 - 0.02;
  const frontZ = d / 2 - 0.28 - 0.02;
  const iron = shared.metalDarkMat;
  const gold = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62, emissive: 0x6e4a10, emissiveIntensity: 0.32 });
  const tag = (suffix: string) => `building-${spec.id}-${suffix}`;

  // Warm wall lanterns near the front corners of every interior.
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.12, 0.34, 0.12), style.trimMat, side * (ix - 0.12), 2.05, frontZ - 0.65);
    shadowMesh(group, new THREE.BoxGeometry(0.2, 0.26, 0.2), shared.glowWarm, side * (ix - 0.12), 1.86, frontZ - 0.65);
  }

  if (spec.kind === 'bank') {
    // Long brass-railed teller counter with plenty of room on both sides.
    const counterZ = -1.4;
    shadowMesh(group, new THREE.BoxGeometry(8.8, 0.96, 0.56), shared.plankMats[1], 0, ink + 0.48, counterZ);
    shadowMesh(group, new THREE.BoxGeometry(9.05, 0.12, 0.84), shared.plankMats[0], 0, ink + 1.02, counterZ);
    for (let i = 0; i < 10; i++) {
      shadowMesh(group, new THREE.BoxGeometry(0.07, 0.78, 0.09), shared.plankMats[2], -3.96 + i * 0.88, ink + 0.48, counterZ + 0.3);
    }
    shadowMesh(group, new THREE.BoxGeometry(8.84, 0.06, 0.08), gold, 0, ink + 0.64, counterZ + 0.33);
    for (const cx of [-3.3, -3.0, 0, 3.1, 3.42]) {
      for (let i = 0; i < 3; i++) {
        const coin = shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.09, 0.045, 10), gold, cx + (i % 2) * 0.02, ink + 1.1 + i * 0.045, counterZ + (cx === 0 ? 0.12 : 0));
        coin.rotation.y = i * 0.5;
      }
    }
    addWallCollider(world, spec, -4.45, counterZ, 4.45, counterZ, 0.34, tag('counter'));
    // Locked iron teller gates extend from both counter ends to the side walls,
    // sealing the vault area behind the counter.
    for (const side of [-1, 1]) {
      const x0 = side * 4.42;
      const x1 = side * (ix - 0.12);
      const gateLen = Math.abs(x1 - x0);
      const gateMid = (x0 + x1) / 2;
      for (let i = 0; i <= 5; i++) {
        const gx = x0 + ((x1 - x0) * i) / 5;
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.045, 0.05, 2.25, 6), iron, gx, ink + 1.125, counterZ));
        detail(shadowMesh(group, new THREE.ConeGeometry(0.075, 0.18, 4), iron, gx, ink + 2.34, counterZ));
      }
      for (const ry of [0.28, 1.12, 2.04]) {
        detail(shadowMesh(group, new THREE.BoxGeometry(gateLen, 0.09, 0.09), iron, gateMid, ink + ry, counterZ));
      }
      detail(shadowMesh(group, new THREE.BoxGeometry(gateLen, 0.11, 0.12), iron, gateMid, ink + 1.52, counterZ + 0.02));
      addWallCollider(world, spec, x0, counterZ, x1, counterZ, 0.38, tag('teller-gate'));
    }
    // Master Banker Julian: real rigged KayKit NPC behind the middle booth (no box-man).
    {
      const teller = new THREE.Group();
      teller.name = 'BankerJulianNpc';
      teller.position.set(0, ink, counterZ - 1.05);
      group.add(teller);
      const fallback = addNamedNpcFallbackFigure(teller, 'bank', 0, 0);
      attachNamedNpcGltf.call(world, teller, 'bank', 0, 0, fallback);
    }
    // Brass divider poles between teller windows.
    for (const px of [-4.4, -1.5, 1.5, 4.4]) {
      shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.06, 0.34, 6), gold, px, ink + 1.22, counterZ);
      shadowMesh(group, new THREE.OctahedronGeometry(0.07, 0), gold, px, ink + 1.44, counterZ);
    }
    // Two Bank Vault Booth alcoves on the back wall flanking the teller.
    for (const side of [-1, 1]) {
      const vx = side * 5.0;
      const vz = -iz + 0.02;
      shadowMesh(group, new THREE.BoxGeometry(1.62, 2.3, 0.14), gameMaterial(0x262c31, { roughness: 0.85 }), vx, ink + 1.18, vz);
      shadowMesh(group, new THREE.BoxGeometry(1.78, 0.16, 0.22), shared.stoneMats[1], vx, ink + 2.38, vz);
      shadowMesh(group, new THREE.BoxGeometry(0.18, 2.38, 0.24), shared.stoneMats[1], vx - side * 0.86, ink + 1.2, vz);
      shadowMesh(group, new THREE.BoxGeometry(0.18, 2.38, 0.24), shared.stoneMats[1], vx + side * 0.86, ink + 1.2, vz);
      for (let b = -3; b <= 3; b++) {
        shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.035, 2.02, 5), iron, vx + b * 0.21, ink + 1.2, vz + 0.1);
      }
      shadowMesh(group, new THREE.BoxGeometry(1.46, 0.08, 0.08), iron, vx, ink + 1.46, vz + 0.12);
      const seal = shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.36, 0.1, 12), shared.stoneMats[2], vx, ink + 2.66, vz + 0.04);
      seal.rotation.x = Math.PI / 2;
      const gem = shadowMesh(group, new THREE.OctahedronGeometry(0.15, 0), gold, vx, ink + 2.66, vz + 0.14);
      gem.scale.z = 0.4;
      shadowMesh(group, new THREE.BoxGeometry(1.04, 0.09, 0.16), shared.glowWarm, vx, ink + 2.34, vz + 0.1);
    }
    // Vault door arch between the two booths on the back wall.
    const vaultDoor = shadowMesh(group, new THREE.CylinderGeometry(1.15, 1.15, 0.2, 18), shared.stoneMats[2], 0, ink + 1.55, -iz + 0.08);
    vaultDoor.rotation.x = Math.PI / 2;
    const vaultPlate = shadowMesh(group, new THREE.CylinderGeometry(0.86, 0.86, 0.14, 16), gameMaterial(0x4a545d, { roughness: 0.4, metalness: 0.65 }), 0, ink + 1.55, -iz + 0.2);
    vaultPlate.rotation.x = Math.PI / 2;
    const wheel = shadowMesh(group, new THREE.TorusGeometry(0.42, 0.07, 6, 16), gold, 0, ink + 1.55, -iz + 0.3);
    for (let i = 0; i < 4; i++) {
      const spoke = shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.035, 0.82, 5), gold, 0, ink + 1.55, -iz + 0.3);
      spoke.rotation.z = (i * Math.PI) / 4;
    }
    void wheel;
    // Red carpet runner from the door threshold all the way to the teller counter.
    shadowMesh(group, new THREE.BoxGeometry(1.72, 0.025, 6.35), gameMaterial(0x8c2f2c, { roughness: 0.95 }), 0, ink + 0.002, 2.2);
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.1, 0.03, 6.35), gameMaterial(0xd9b25f, { roughness: 0.85 }), side * 0.78, ink + 0.004, 2.2);
    }
    shadowMesh(group, new THREE.BoxGeometry(0.12, 0.031, 6.35), gameMaterial(0xb3302c, { roughness: 0.93 }), 0, ink + 0.005, 2.2);
    // Loaded GLB customer benches, bookcases and woven rugs along both side walls.
    for (const side of [-1, 1]) {
      addAssetPropMesh(group, 'bench', side * (ix - 0.56), ink, 1.05, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1.15);
      addAssetPropMesh(group, 'bench', side * (ix - 0.56), ink, 2.35, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1.15);
      addAssetPropMesh(group, 'bookcase', side * (ix - 0.36), ink, -2.75, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.95);
      addAssetPropMesh(group, 'rug', side * (ix - 1.35), ink + 0.002, 1.7, Math.PI / 2, 0.8);
      addWallCollider(world, spec, side * (ix - 0.5), 0.1, side * (ix - 0.5), 2.7, 0.46, tag('bench'));
    }
    // Guard posts by the door jambs topped with loaded wall lanterns.
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.14, 1.5, 0.14), shared.stoneMats[1], side * (doorHalf + 0.42), ink + 0.75, d / 2 - 0.52);
      addAssetPropMesh(group, 'wallLantern', side * (doorHalf + 0.42), ink + 1.42, d / 2 - 0.52, 0, 0.9);
    }
    // Iron vault bars behind the teller counter, flanking the central vault door.
    const ironBright = shared.metalLightMat;
    for (const side of [-1, 1]) {
      for (let b = 0; b < 9; b++) {
        const bx = side * (1.42 + b * 0.32);
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5), iron, bx, ink + 1.3, -5.54));
      }
      for (const ry of [0.28, 1.3, 2.48]) {
        detail(shadowMesh(group, new THREE.BoxGeometry(2.62, 0.1, 0.1), iron, side * 2.7, ink + ry, -5.5));
      }
    }
    detail(shadowMesh(group, new THREE.BoxGeometry(0.12, 2.65, 0.16), ironBright, -1.34, ink + 1.34, -5.5));
    detail(shadowMesh(group, new THREE.BoxGeometry(0.12, 2.65, 0.16), ironBright, 1.34, ink + 1.34, -5.5));
    // Stacked treasure chests and gold coin piles in the vault backroom corners.
    const brightGold = gameMaterial(0xffdd7a, { roughness: 0.28, metalness: 0.55, emissive: 0x8a5b16, emissiveIntensity: 0.45 });
    for (const side of [-1, 1]) {
      const cx = side * 3.22;
      addChest(group, shared, iron, gold, cx, ink, -5.12, side * 0.06, 1.0);
      addChest(group, shared, iron, gold, cx - side * 0.04, ink + 0.81, -5.1, -side * 0.1, 0.74);
      addGoldPile(group, gold, brightGold, side * 2.05, ink, -5.22, side > 0 ? 0.88 : 0.8);
      addCircleCollider(world, spec, cx, -5.16, 0.64, tag('vault-chest'));
    }
    // Extra gold spilling onto the counter and warm wall lanterns along the sides.
    addGoldPile(group, gold, brightGold, -3.0, ink + 1.08, -1.42, 0.42);
    addGoldPile(group, gold, brightGold, 3.35, ink + 1.08, -1.46, 0.4);
    for (const side of [-1, 1]) {
      addWallLantern(group, style.trimMat, shared.glowWarm, side * (ix - 0.14), 2.18, -3.1, side);
      addWallLantern(group, style.trimMat, shared.glowWarm, side * (ix - 0.14), 2.18, 3.45, side);
    }
    return;
  }

  if (spec.kind === 'dwarfBank') {
    // Dwarven Vault Bank (10 x 8): iron teller counter, barred vault corner chests and a
    // wide-open customer floor from the doorway to the counter.
    const counterZ = -0.9;
    const ironBright = shared.metalLightMat;
    const brightGold = gameMaterial(0xffdd7a, { roughness: 0.28, metalness: 0.55, emissive: 0x8a5b16, emissiveIntensity: 0.45 });
    shadowMesh(group, new THREE.BoxGeometry(4.9, 0.16, 0.74), shared.stoneMats[1], 0, ink + 0.08, counterZ);
    shadowMesh(group, new THREE.BoxGeometry(4.6, 0.9, 0.52), iron, 0, ink + 0.61, counterZ);
    shadowMesh(group, new THREE.BoxGeometry(4.86, 0.14, 0.84), gameMaterial(0x38424a, { roughness: 0.38, metalness: 0.66 }), 0, ink + 1.13, counterZ);
    for (let i = 0; i < 7; i++) {
      detail(shadowMesh(group, new THREE.BoxGeometry(0.09, 0.68, 0.1), ironBright, -1.92 + i * 0.64, ink + 0.6, counterZ + 0.29));
    }
    shadowMesh(group, new THREE.BoxGeometry(4.62, 0.07, 0.08), gold, 0, ink + 0.9, counterZ + 0.3);
    for (let i = 0; i <= 14; i++) {
      detail(shadowMesh(group, new THREE.CylinderGeometry(0.028, 0.03, 1.02, 5), iron, -2.1 + i * 0.3, ink + 1.72, counterZ - 0.08));
    }
    shadowMesh(group, new THREE.BoxGeometry(4.28, 0.08, 0.08), ironBright, 0, ink + 2.24, counterZ - 0.08);
    addWallCollider(world, spec, -2.36, counterZ, 2.36, counterZ, 0.36, tag('iron-counter'));
    // Locked iron gates close the gaps between the counter ends and the stone walls.
    for (const side of [-1, 1]) {
      const x0 = side * 2.32;
      const x1 = side * (ix - 0.08);
      const gateLen = Math.abs(x1 - x0);
      const gateMid = (x0 + x1) / 2;
      for (let i = 0; i <= 4; i++) {
        const gx = x0 + ((x1 - x0) * i) / 4;
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.042, 0.046, 2.2, 6), iron, gx, ink + 1.1, counterZ));
        detail(shadowMesh(group, new THREE.ConeGeometry(0.07, 0.16, 4), iron, gx, ink + 2.28, counterZ));
      }
      for (const ry of [0.24, 1.1, 2.06]) {
        detail(shadowMesh(group, new THREE.BoxGeometry(gateLen, 0.08, 0.08), iron, gateMid, ink + ry, counterZ));
      }
      addWallCollider(world, spec, x0, counterZ, x1, counterZ, 0.34, tag('teller-gate'));
    }
    addGoldPile(group, gold, brightGold, -1.55, ink + 1.2, counterZ + 0.02, 0.26);
    addGoldPile(group, gold, brightGold, 1.45, ink + 1.2, counterZ + 0.02, 0.24);
    // Vault chests stacked flush in both back corners.
    for (const side of [-1, 1]) {
      const cx = side * 3.78;
      const cz = -iz + 0.62;
      addChest(group, shared, iron, gold, cx, ink, cz, side * 0.05, 0.86);
      addChest(group, shared, iron, gold, cx - side * 0.03, ink + 0.67, cz, -side * 0.08, 0.62);
      addCircleCollider(world, spec, cx, cz, 0.54, tag('vault-chest'));
      addGoldPile(group, gold, brightGold, side * 2.75, ink, -iz + 0.55, 0.5);
    }
    // Circular iron vault door flush on the back wall behind the banker.
    const frame = shadowMesh(group, new THREE.CylinderGeometry(0.98, 0.98, 0.18, 18), shared.stoneMats[2], 0, ink + 1.55, -iz + 0.08);
    frame.rotation.x = Math.PI / 2;
    const plate = shadowMesh(group, new THREE.CylinderGeometry(0.76, 0.76, 0.14, 16), gameMaterial(0x4a545d, { roughness: 0.4, metalness: 0.65 }), 0, ink + 1.55, -iz + 0.2);
    plate.rotation.x = Math.PI / 2;
    shadowMesh(group, new THREE.TorusGeometry(0.36, 0.06, 6, 16), gold, 0, ink + 1.55, -iz + 0.29);
    for (let i = 0; i < 4; i++) detail(shadowMesh(group, new THREE.CylinderGeometry(0.03, 0.03, 0.72, 5), gold, 0, ink + 1.55, -iz + 0.29)).rotation.z = (i * Math.PI) / 4;
    // Loaded GLB bookcases and rugs along the side walls, clear of the doorway lane.
    for (const side of [-1, 1]) {
      addAssetPropMesh(group, 'bookcase', side * (ix - 0.38), ink, 2.1, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.86);
      addAssetPropMesh(group, 'rug', side * (ix - 1.3), ink + 0.002, 2.0, Math.PI / 2, 0.72);
    }
    // Warm wall lanterns along both side walls, away from the doorway lane.
    for (const side of [-1, 1]) {
      addWallLantern(group, style.trimMat, shared.glowWarm, side * (ix - 0.14), 2.18, -2.5, side);
      addWallLantern(group, style.trimMat, shared.glowWarm, side * (ix - 0.14), 2.18, 2.6, side);
    }
    return;
  }

  if (spec.kind === 'forge') {
    // Wooden weapon boards on both side walls with loaded GLB swords, greatswords and battleaxes.
    for (const side of [-1, 1]) {
      const rx = side * (ix - 0.06);
      shadowMesh(group, new THREE.BoxGeometry(0.12, 1.25, 4.4), shared.plankMats[1], rx, ink + 1.55, 0.3);
      for (let i = 0; i < 6; i++) {
        const wz = -1.65 + i * 0.78;
        const family: AssetPropFamily = i % 3 === 0 ? 'greatsword' : i % 3 === 1 ? 'sword' : 'battleaxe';
        const h = family === 'greatsword' ? 1.35 : family === 'battleaxe' ? 1.15 : 1.0;
        addAssetPropMesh(group, family, rx - side * 0.1, ink + 2.0 - h / 2, wz, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0);
      }
    }
    addAssetPropMesh(group, 'rug', -3.6, ink + 0.002, 2.8, 0.15, 0.95);
    // Bellows and coal bins beside the smelting furnace, all outside a 3.0 clear radius.
    const bellowsX = -6.1;
    const bellowsZ = -0.45;
    shadowMesh(group, new THREE.BoxGeometry(0.9, 0.5, 0.7), shared.plankMats[0], bellowsX, ink + 0.45, bellowsZ);
    shadowMesh(group, new THREE.BoxGeometry(0.84, 0.62, 0.64), gameMaterial(0x6b4a33, { roughness: 0.9 }), bellowsX, ink + 0.95, bellowsZ);
    shadowMesh(group, new THREE.BoxGeometry(0.6, 0.08, 0.08), iron, bellowsX + 0.65, ink + 1.25, bellowsZ);
    shadowMesh(group, new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), iron, bellowsX + 0.48, ink + 0.72, bellowsZ - 0.28).rotation.x = Math.PI / 2;
    addCircleCollider(world, spec, bellowsX, bellowsZ, 0.5, tag('bellows'));
    const coalMat = gameMaterial(0x25262a, { roughness: 0.97 });
    const binWood = shared.plankMats[2];
    addCoalBin(group, binWood, iron, coalMat, -5.2, ink, -5.38, 0.95, false);
    addCircleCollider(world, spec, -5.2, -5.3, 0.52, tag('coal-bin'));
    addCoalBin(group, binWood, iron, coalMat, -6.3, ink, 1.55, 1.15, true);
    addCircleCollider(world, spec, -6.3, 1.55, 0.52, tag('coal-bin'));
    for (let i = 0; i < 6; i++) {
      const coal = shadowMesh(group, new THREE.DodecahedronGeometry(0.16 + (i % 2) * 0.04, 0), coalMat, -6.15 + (i % 3) * 0.22, ink + 0.14 + Math.floor(i / 3) * 0.18, -5.2 + (i % 2) * 0.24);
      coal.rotation.y = i * 0.7;
    }
    for (let i = 0; i < 4; i++) detail(shadowMesh(group, new THREE.DodecahedronGeometry(0.07, 0), shared.glowOrange, -6.05 + i * 0.2, ink + 0.34, -5.1));
    addCircleCollider(world, spec, -6.05, -5.1, 0.44, tag('coal'));
    // Fresh stacked metal ingots and a hammer resting on a block beside the anvil.
    const bronze = gameMaterial(0xd9b04a, { roughness: 0.35, metalness: 0.7 });
    const steelBar = gameMaterial(0x8fa3b2, { roughness: 0.35, metalness: 0.7 });
    shadowMesh(group, new THREE.BoxGeometry(0.62, 0.44, 0.62), shared.stoneMats[1], 0.4, ink + 0.22, -5.42);
    for (let i = 0; i < 4; i++) shadowMesh(group, new THREE.BoxGeometry(0.34, 0.1, 0.2), i % 2 === 0 ? bronze : steelBar, 0.4, ink + 0.49 + i * 0.105, -5.42).rotation.y = i % 2 === 0 ? 0.06 : -0.08;
    const hammerHandle = detail(shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.04, 0.62, 5), shared.logMat, 0.92, ink + 0.72, -5.38));
    hammerHandle.rotation.z = 0.55;
    shadowMesh(group, new THREE.BoxGeometry(0.28, 0.15, 0.16), iron, 1.13, ink + 0.92, -5.38).rotation.z = 0.55;
    addCircleCollider(world, spec, 0.46, -5.38, 0.46, tag('ingots'));
    for (const side of [-1, 1]) {
      const stackX = side * 5.78;
      const stackZ = -5.15;
      for (let i = 0; i < 5; i++) {
        const bar = shadowMesh(group, new THREE.BoxGeometry(0.42, 0.12, 0.24), i % 3 === 0 ? bronze : steelBar, stackX + (i % 2) * 0.05, ink + 0.08 + Math.floor(i / 2) * 0.13, stackZ + (i % 2) * 0.12);
        bar.rotation.y = i * 0.22;
        detail(bar);
      }
      addCircleCollider(world, spec, stackX, stackZ, 0.42, tag('ingot-stack'));
    }
    // Stone quenching trough flush against the right wall beside the Anvil.
    addStoneTrough(
      group,
      shared.stoneMats[1],
      shared.stoneMats[2],
      gameMaterial(0x4d7f8a, { roughness: 0.22, metalness: 0.15, emissive: 0x1c4f5c, emissiveIntensity: 0.38 }),
      iron,
      6.27,
      ink,
      -4.75,
      2.0,
      true,
    );
    addWallCollider(world, spec, 6.27, -5.65, 6.27, -3.85, 0.42, tag('quench-trough'));
    // Shield and weapon racks along the side, back and front walls.
    addShieldRack(group, shared.plankMats[1], gameMaterial(0x8f2f2c, { roughness: 0.8 }), iron, 5.25, ink + 1.75, -iz + 0.08, 0);
    addShieldRack(group, shared.plankMats[1], gameMaterial(0x2f4f8f, { roughness: 0.8 }), iron, -5.25, ink + 1.75, -iz + 0.08, 0);
    for (const side of [-1, 1]) {
      addShieldRack(group, shared.plankMats[1], gameMaterial(side > 0 ? 0xb98a3a : 0x4a6f8a, { roughness: 0.8 }), iron, side * (ix - 0.16), ink + 1.78, 3.75, side * Math.PI / 2);
    }
    for (const side of [-1, 1]) {
      const rackX = side * 4.2;
      shadowMesh(group, new THREE.BoxGeometry(2.1, 0.14, 0.14), shared.plankMats[1], rackX, ink + 1.0, frontZ - 0.16);
      shadowMesh(group, new THREE.BoxGeometry(2.1, 0.14, 0.14), shared.plankMats[1], rackX, ink + 2.05, frontZ - 0.16);
      for (let i = 0; i < 3; i++) {
        const wx = rackX - 0.68 + i * 0.68;
        const family: AssetPropFamily = i === 1 ? 'greatsword' : i === 0 ? 'sword' : 'battleaxe';
        const h = family === 'greatsword' ? 1.35 : family === 'battleaxe' ? 1.15 : 1.0;
        addAssetPropMesh(group, family, wx, ink + 2.0 - h / 2, frontZ - 0.22, Math.PI, 1.0);
      }
    }
    // Loaded GLB quench barrels along the side walls near the front.
    addAssetPropMesh(group, 'barrel', 5.7, ink, 4.4, 0.25, 1.05);
    addAssetPropMesh(group, 'barrel', -5.9, ink, 3.4, -0.2, 1.0);
    addCircleCollider(world, spec, 5.7, 4.4, 0.42, tag('barrel'));
    addCircleCollider(world, spec, -5.9, 3.4, 0.4, tag('barrel'));
    return;
  }

  if (spec.kind === 'tavern') {
    // One oak trestle table toward the front-left, leaving the stone hearth
    // and cauldron with completely open floor space in front.
    const tables: Array<[number, number, number]> = [[-4.6, 3.45, 0.05]];
    tables.forEach(([tx, tz, rot], ti) => {
      // Loaded GLB trestle tables, benches and chairs with tankards and plates.
      addAssetPropMesh(group, 'tableLarge', tx, ink, tz, rot, 1.32);
      const benchZ = tz + 1.02;
      addAssetPropMesh(group, 'bench', tx, ink, benchZ, rot, 1.18);
      addAssetPropMesh(group, 'chair', tx + 1.36, ink, tz - 0.12, rot - Math.PI / 2, 0.95);
      addWallCollider(world, spec, tx - 0.95, benchZ, tx + 0.95, benchZ, 0.3, tag(`bench${ti}`));
      for (const mx of [-0.7, -0.2, 0.55]) {
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.06, 0.2, 7), gameMaterial(0xa98652, { roughness: 0.6, metalness: 0.2 }), tx + mx, ink + 1.0, tz + (mx === -0.2 ? -0.15 : 0.12)));
      }
      // Tankards, a plate and a candle on the bench side too.
      for (const mx of [0.2, 0.85]) {
        const tankard = detail(shadowMesh(group, new THREE.CylinderGeometry(0.065, 0.06, 0.2, 7), gameMaterial(0xa98652, { roughness: 0.55, metalness: 0.22 }), tx + mx, ink + 1.0, tz + 0.26));
        tankard.rotation.y = mx * 4;
      }
      const plate = detail(shadowMesh(group, new THREE.CylinderGeometry(0.16, 0.14, 0.04, 10), gameMaterial(0xd8cbb0, { roughness: 0.8 }), tx - 0.42, ink + 0.955, tz + 0.2));
      plate.rotation.y = 0.4;
      shadowMesh(group, new THREE.BoxGeometry(0.09, 0.16, 0.09), shared.glowWarm, tx, ink + 0.98, tz - 0.05);
      addWallCollider(world, spec, tx - 1.05, tz, tx + 1.05, tz, 0.62, tag(`table${ti}`));
    });
    // Stacked loaded GLB ale barrels in the back-left corner beside the cooking range.
    addAssetPropMesh(group, 'barrel', -ix + 0.45, ink, -4.9, 0.15, 1.0);
    addAssetPropMesh(group, 'barrel', -ix + 1.15, ink, -5.2, -0.3, 0.82);
    addAssetPropMesh(group, 'barrel', -5.92, ink + 0.96, -5.05, 0.4, 0.84);
    addCircleCollider(world, spec, -ix + 0.8, -5.05, 0.58, tag('barrels'));
    // Second stacked barrel pair in the back-right corner (instanced barrel batch).
    addInteriorBatch(world, spec, 'barrel', 6.05, -5.08, ink, { scale: 1.0, rotY: 0.2 });
    addAssetPropMesh(group, 'barrel', 6.03, ink + 0.95, -5.06, -0.25, 0.82);
    addCircleCollider(world, spec, 6.05, -5.08, 0.46, tag('ale-stack'));
    // Shelf of tankards and bottles on the back wall between hearth and still.
    shadowMesh(group, new THREE.BoxGeometry(2.0, 0.1, 0.34), shared.plankMats[1], 0, ink + 2.22, -iz + 0.2);
    for (let i = 0; i < 7; i++) {
      shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.065, 0.22, 6), i % 3 === 0 ? gameMaterial(0x4e9b7c, { roughness: 0.5 }) : gameMaterial(0xa98652, { roughness: 0.6 }), -0.92 + i * 0.3, ink + 2.39, -iz + 0.2);
    }
    // Warm banners on the side walls for the Inn feel.
    for (const side of [-1, 1]) {
      const bx = side * (ix - 0.03);
      shadowMesh(group, new THREE.BoxGeometry(0.06, 1.15, 1.15), gameMaterial(0x3a76b5, { roughness: 0.92 }), bx, 2.05, 0.7);
      shadowMesh(group, new THREE.BoxGeometry(0.07, 0.3, 0.7), gold, bx - side * 0.01, 2.28, 0.7);
      shadowMesh(group, new THREE.BoxGeometry(0.08, 0.1, 1.25), shared.barkDark, bx, 2.66, 0.7);
    }
    // Loaded GLB firewood stack beside the cooking range on the left wall.
    addAssetPropMesh(group, 'logStack', -ix + 0.56, ink, -3.05, Math.PI / 2, 0.95);
    // Loaded GLB keg stand on the right wall near the door.
    for (let i = 0; i < 3; i++) {
      addAssetPropMesh(group, 'barrel', 5.9, ink, 4.1 - i * 0.86, 0.4 + i * 0.5, 1.0);
    }
    addCircleCollider(world, spec, 5.9, 3.25, 0.5, tag('kegs'));
    // Woven rug near the side wall, away from the doorway lane.
    addAssetPropMesh(group, 'rug', -4.4, ink + 0.002, 2.85, 0.08, 0.95);
    // Warm stone hearth with burning-log fire set into the left wall beside the Cooking Range.
    const fireZ = -0.1;
    const stoneA = shared.stoneMats[1];
    const stoneB = shared.stoneMats[2];
    shadowMesh(group, new THREE.BoxGeometry(0.86, 0.18, 1.9), stoneB, -6.2, ink + 0.09, fireZ);
    shadowMesh(group, new THREE.BoxGeometry(0.48, 1.26, 1.66), stoneA, -6.38, ink + 0.71, fireZ);
    shadowMesh(group, new THREE.BoxGeometry(0.74, 0.18, 1.86), stoneB, -6.2, ink + 1.38, fireZ);
    shadowMesh(group, new THREE.BoxGeometry(0.1, 0.72, 1.15), gameMaterial(0x241d1a, { roughness: 0.98 }), -6.12, ink + 0.66, fireZ);
    for (const end of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.52, 1.14, 0.2), stoneA, -6.32, ink + 0.68, fireZ + end * 0.78);
    }
    {
      const tavernFire = new THREE.Group();
      tavernFire.position.set(-6.02, ink + 0.2, fireZ);
      tavernFire.scale.setScalar(0.94);
      group.add(tavernFire);
      addHearthFire(world, tavernFire, 1.3);
    }
    addWallCollider(world, spec, -6.24, fireZ - 0.9, -6.24, fireZ + 0.9, 0.34, tag('hearth-fire'));
    return;
  }

  if (spec.kind === 'store') {
    // Supply shelves along both side walls.
    const goods = [gameMaterial(0xc98a36, { roughness: 0.7 }), gameMaterial(0x4e9b7c, { roughness: 0.6 }), gameMaterial(0xb5563f, { roughness: 0.65 }), gameMaterial(0xe8dcc0, { roughness: 0.9 })];
    for (const side of [-1, 1]) {
      const sx = side * (ix - 0.24);
      for (const ez of [-4.1, -2.0, 0.1, 2.2, 4.3]) {
        shadowMesh(group, new THREE.BoxGeometry(0.44, 2.2, 0.18), shared.plankMats[1], sx, ink + 1.1, ez);
      }
      const span = 8.4;
      for (const sy of [0.72, 1.24, 1.76]) {
        shadowMesh(group, new THREE.BoxGeometry(0.46, 0.08, span), shared.plankMats[0], sx, ink + sy, 0.1);
        for (let i = 0; i < 12; i++) {
          const gz = -3.6 + i * 0.68;
          const gm = goods[(i + (side > 0 ? 1 : 0)) % goods.length];
          if (i % 2 === 0) shadowMesh(group, new THREE.BoxGeometry(0.3, 0.26 + (i % 3) * 0.05, 0.38), gm, sx - side * 0.03, ink + sy + 0.19, gz);
          else shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.1, 0.3, 6), gm, sx - side * 0.03, ink + sy + 0.19, gz);
        }
      }
      addWallCollider(world, spec, side * (ix - 0.26), -3.9, side * (ix - 0.26), 4.1, 0.34, tag('shelf'));
    }
    // Back-wall shelves flanking the counter.
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(2.2, 2.1, 0.2), shared.plankMats[1], side * 4.9, ink + 1.05, -iz + 0.16);
      for (const sy of [0.72, 1.24, 1.76]) {
        shadowMesh(group, new THREE.BoxGeometry(2.1, 0.08, 0.42), shared.plankMats[0], side * 4.9, ink + sy, -iz + 0.3);
        for (let i = 0; i < 3; i++) {
          shadowMesh(group, new THREE.BoxGeometry(0.36, 0.3, 0.3), goods[(i + (side > 0 ? 2 : 1)) % goods.length], side * 4.9 - 0.6 + i * 0.6, ink + sy + 0.21, -iz + 0.3);
        }
      }
    }
    // Loaded GLB banded crates and a sack pile near the front-right corner.
    addAssetPropMesh(group, 'crate', ix - 1.0, ink, 4.5, 0.22, 1.02);
    addAssetPropMesh(group, 'crate', ix - 1.05, ink + 0.84, 4.46, 0.6, 0.76);
    const sack = shadowMesh(group, new THREE.IcosahedronGeometry(0.3, 0), gameMaterial(0xc7b58e, { roughness: 0.98 }), ix - 1.75, ink + 0.32, 4.85);
    sack.scale.set(1.0, 1.15, 0.9);
    addCircleCollider(world, spec, ix - 1.15, 4.6, 0.62, tag('crates'));
    // Loaded GLB barrel by the front-left corner.
    addAssetPropMesh(group, 'barrel', -ix + 0.7, ink, 4.8, 0.2, 1.0);
    addCircleCollider(world, spec, -ix + 0.7, 4.8, 0.42, tag('barrel'));
    // Counter collider across the existing store prop (station at local 0,-2.4).
    addWallCollider(world, spec, -1.5, -2.4, 1.5, -2.4, 0.42, tag('counter'));
    // Hanging shelf with loaded GLB wall lanterns on the back wall.
    shadowMesh(group, new THREE.BoxGeometry(2.6, 0.1, 0.3), shared.plankMats[1], 0, ink + 2.3, -iz + 0.2);
    for (const lx of [-0.9, 0, 0.9]) {
      addAssetPropMesh(group, 'wallLantern', lx, ink + 1.9, -iz + 0.34, 0, 0.82);
    }
    // Loaded GLB chair, storage chest and woven rug along the perimeter.
    addAssetPropMesh(group, 'chair', 1.95, ink, -3.1, Math.PI, 0.95);
    addAssetPropMesh(group, 'chest', 2.55, ink, -4.85, 0.15, 0.92);
    addAssetPropMesh(group, 'rug', -2.9, ink + 0.002, 2.2, 0.1, 0.95);
    // Instanced supply crates around the perimeter (front-left stack and back corners).
    addInteriorBatch(world, spec, 'crate', -4.86, 4.9, ink, { scale: 1.0, rotY: 0.18 });
    addInteriorBatch(world, spec, 'crate', -4.84, 4.92, ink + 0.83, { scale: 0.72, rotY: -0.26 });
    addCircleCollider(world, spec, -4.86, 4.9, 0.56, tag('supply-crates'));
    addInteriorBatch(world, spec, 'crate', 4.18, -4.72, ink, { scale: 0.9, rotY: 0.08 });
    addCircleCollider(world, spec, 4.18, -4.72, 0.46, tag('supply-crate'));
    // Coiled ropes hanging on both side walls and resting on the front crate.
    const ropeMat = gameMaterial(0xb59664, { roughness: 0.96 });
    for (const side of [-1, 1]) {
      for (const rz of [-2.25, 1.95]) {
        for (let k = 0; k < 3; k++) {
          const coil = detail(shadowMesh(group, new THREE.TorusGeometry(0.24 - k * 0.035, 0.055, 5, 12), ropeMat, side * (ix - 0.58), ink + 1.48 + (rz > 0 ? 0.24 : 0), rz));
          coil.rotation.y = Math.PI / 2;
          coil.rotation.x = k * 0.12;
        }
        detail(shadowMesh(group, new THREE.BoxGeometry(0.16, 0.15, 0.12), iron, side * (ix - 0.2), ink + 1.75 + (rz > 0 ? 0.24 : 0), rz));
      }
    }
    const floorCoil = detail(shadowMesh(group, new THREE.TorusGeometry(0.23, 0.065, 5, 12), ropeMat, -4.86, ink + 0.87, 4.88));
    floorCoil.rotation.x = Math.PI / 2;
    // Cloth bolt rack near the front-right perimeter.
    const clothRackX = 4.12;
    const clothRackZ = 5.18;
    const clothMats = [
      gameMaterial(0x3f6fa8, { roughness: 0.88 }),
      gameMaterial(0xa84b42, { roughness: 0.88 }),
      gameMaterial(0x4f8a62, { roughness: 0.88 }),
      gameMaterial(0xc9a86a, { roughness: 0.9 }),
      gameMaterial(0x7c5a94, { roughness: 0.88 }),
    ];
    shadowMesh(group, new THREE.BoxGeometry(1.55, 0.2, 0.92), shared.plankMats[1], clothRackX, ink + 0.1, clothRackZ);
    for (const sx of [-0.72, 0.72]) shadowMesh(group, new THREE.BoxGeometry(0.14, 0.82, 0.9), shared.plankMats[1], clothRackX + sx, ink + 0.54, clothRackZ);
    for (let row = 0; row < 3; row++) {
      const count = 3 - row;
      for (let i = 0; i < count; i++) {
        const bz = clothRackZ - ((count - 1) * 0.27) / 2 + i * 0.27;
        const bolt = shadowMesh(group, new THREE.CylinderGeometry(0.125, 0.125, 1.12, 8), clothMats[(row * 2 + i) % clothMats.length], clothRackX, ink + 0.31 + row * 0.23, bz);
        bolt.rotation.z = Math.PI / 2;
        detail(bolt);
      }
    }
    addCircleCollider(world, spec, clothRackX, clothRackZ, 0.58, tag('cloth-bolts'));
    // Fishing gear along the front-left wall: rods, net and a tackle bucket.
    const fishX = -4.05;
    const fishZ = frontZ - 0.2;
    shadowMesh(group, new THREE.BoxGeometry(1.5, 0.14, 0.14), shared.plankMats[1], fishX, ink + 1.96, fishZ);
    shadowMesh(group, new THREE.BoxGeometry(1.5, 0.12, 0.12), shared.plankMats[1], fishX, ink + 1.05, fishZ);
    for (let i = 0; i < 3; i++) {
      const rx = fishX - 0.5 + i * 0.5;
      const rod = detail(shadowMesh(group, new THREE.CylinderGeometry(0.024, 0.035, 1.72, 5), i === 1 ? gameMaterial(0x6a4a35, { roughness: 0.8 }) : shared.logMat, rx, ink + 1.35, fishZ + 0.14));
      rod.rotation.z = (i - 1) * 0.08;
      rod.rotation.x = -0.08;
      detail(shadowMesh(group, new THREE.CylinderGeometry(0.075, 0.075, 0.1, 8), iron, rx + 0.05, ink + 1.08, fishZ + 0.2)).rotation.x = Math.PI / 2;
      detail(shadowMesh(group, new THREE.OctahedronGeometry(0.07, 0), gameMaterial(i === 0 ? 0xd95b45 : 0xe8dcc0, { roughness: 0.6 }), rx + 0.03, ink + 1.55, fishZ + 0.26));
    }
    const net = shadowMesh(group, new THREE.BoxGeometry(1.1, 0.95, 0.06), gameMaterial(0x9a8a68, { roughness: 0.98 }), fishX + 0.38, ink + 1.52, fishZ + 0.02);
    net.rotation.z = -0.08;
    detail(net);
    for (let i = 0; i < 4; i++) detail(shadowMesh(group, new THREE.BoxGeometry(1.02, 0.035, 0.08), gameMaterial(0x5b4b36, { roughness: 0.95 }), fishX + 0.38, ink + 1.15 + i * 0.25, fishZ + 0.07));
    shadowMesh(group, new THREE.CylinderGeometry(0.27, 0.21, 0.5, 8), shared.plankMats[1], -3.82, ink + 0.25, 5.28);
    detail(shadowMesh(group, new THREE.TorusGeometry(0.275, 0.035, 4, 10), iron, -3.82, ink + 0.48, 5.28)).rotation.x = Math.PI / 2;
    detail(shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.04, 0.52, 5), shared.stumpTopMat, -3.75, ink + 0.52, 5.28)).rotation.z = 0.24;
    addCircleCollider(world, spec, -3.82, 5.28, 0.3, tag('tackle-bucket'));
    return;
  }

  if (spec.kind === 'fletching') {
    // Bow racks along both log walls; every mounted bow/quiver is Box3-normalised
    // to 1.15 units and sits flush on the wooden rack board.
    for (const side of [-1, 1]) {
      const rx = side * (ix - 0.05);
      shadowMesh(group, new THREE.BoxGeometry(0.1, 1.05, 4.6), shared.plankMats[1], rx, ink + 1.62, 0.4);
      for (let i = 0; i < 5; i++) {
        const wz = -1.5 + i * 0.95;
        // Loaded GLB bows and quivers mounted flush on the wooden wall racks.
        addAssetPropMesh(group, 'bow', rx - side * 0.13, ink + 1.02, wz, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0);
        if (i % 2 === 0) addAssetPropMesh(group, 'quiver', rx - side * 0.13, ink + 0.78, wz + 0.08, 0, 0.95);
      }
      addAssetPropMesh(group, 'quiver', rx - side * 0.13, ink + 0.72, -0.85, 0, 1.0);
    }
    // Cured pelts pinned to the back wall flanking the bench station.
    for (const side of [-1, 1]) {
      const pelt = shadowMesh(group, new THREE.BoxGeometry(1.35, 1.3, 0.09), gameMaterial(side > 0 ? 0x9a6f45 : 0x7d5a3a, { roughness: 0.96 }), side * 4.6, ink + 1.8, -iz + 0.06);
      pelt.rotation.z = side * 0.08;
      shadowMesh(group, new THREE.DodecahedronGeometry(0.14, 0), gameMaterial(0xd8cbb0, { roughness: 0.95 }), side * 4.6, ink + 2.52, -iz + 0.14);
    }
    // Tanning frame on the front-right side with a stretched hide.
    const tx = 4.7;
    const tz = 4.0;
    for (const sx of [-0.9, 0.9]) shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 1.9, 5), shared.logMat, tx + sx, ink + 0.95, tz);
    shadowMesh(group, new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), shared.logMat, tx, ink + 1.86, tz).rotation.z = Math.PI / 2;
    const hide = shadowMesh(group, new THREE.BoxGeometry(1.5, 1.25, 0.07), gameMaterial(0xa57b4d, { roughness: 0.96 }), tx, ink + 1.15, tz);
    hide.rotation.x = 0.08;
    addCircleCollider(world, spec, tx, tz, 0.62, tag('frame'));
    // Loaded GLB firewood stack in the front-left corner.
    addAssetPropMesh(group, 'logStack', -ix + 0.72, ink, 4.68, 0.25, 1.0);
    addCircleCollider(world, spec, -ix + 0.75, 4.7, 0.5, tag('logs'));
    // Loaded GLB quiver barrel beside the door lane, moved just outside the 3.0 doorway radius.
    addAssetPropMesh(group, 'barrel', 3.4, ink, 4.8, 0.2, 0.95);
    addAssetPropMesh(group, 'quiver', 3.06, ink, 4.72, 0.35, 1.0);
    addAssetPropMesh(group, 'quiver', 3.68, ink, 4.86, -0.3, 1.0);
    addCircleCollider(world, spec, 3.4, 4.8, 0.4, tag('quiver'));
    // Two more loaded GLB arrow barrels with quivers in the back corners.
    for (const [bx, bz, side] of [[-5.92, -5.08, -1], [5.92, -5.02, 1]] as const) {
      addAssetPropMesh(group, 'barrel', bx, ink, bz, side * 0.15, 1.0);
      addAssetPropMesh(group, 'quiver', bx - 0.34, ink, bz + 0.12, 0.2, 1.0);
      addAssetPropMesh(group, 'quiver', bx + 0.34, ink, bz + 0.05, -0.2, 1.0);
      addCircleCollider(world, spec, bx, bz, 0.4, tag('arrow-barrel'));
    }
    // Loaded GLB bench and woven rug along the perimeter.
    addAssetPropMesh(group, 'bench', -2.5, ink, frontZ - 0.55, 0, 1.1);
    addAssetPropMesh(group, 'rug', -3.5, ink + 0.002, 2.0, 0.08, 0.85);
    // Archery targets: a wall-mounted board on the left wall and two free-standing butts.
    addArcheryTarget(group, shared.logMat, iron, -6.54, ink + 0.58, 3.62, Math.PI / 2, true);
    addArcheryTarget(group, shared.logMat, iron, -4.7, ink, 2.65, 0.55, false);
    addCircleCollider(world, spec, -4.7, 2.65, 0.46, tag('target'));
    addArcheryTarget(group, shared.logMat, iron, 4.82, ink, 1.95, -0.45, false);
    addCircleCollider(world, spec, 4.82, 1.95, 0.46, tag('target'));
    // Leather drying racks: back wall beside the fletching bench and right wall.
    const hideMats = [gameMaterial(0x9a6f45, { roughness: 0.96 }), gameMaterial(0x7d5a3a, { roughness: 0.96 }), gameMaterial(0xb08a5c, { roughness: 0.95 })];
    addDryingRack(group, shared.logMat, hideMats, -2.1, ink, -5.32, 1.8, false);
    addWallCollider(world, spec, -2.92, -5.32, -1.28, -5.32, 0.3, tag('drying-rack'));
    addDryingRack(group, shared.logMat, hideMats, 6.2, ink, -2.95, 1.9, true);
    addWallCollider(world, spec, 6.2, -3.82, 6.2, -2.08, 0.34, tag('drying-rack'));
    return;
  }

  if (spec.kind === 'dwarfProvision') {
    // Miner's Rest & Provision Hall: warm hearth centered on the back wall, tables flush
    // along the west wall, provisions flush along the east wall, barrels/crates in corners.
    const stoneA = shared.stoneMats[1];
    const stoneB = shared.stoneMats[2];
    const fireDark = gameMaterial(0x241d1a, { roughness: 0.98 });
    const hz = -iz + 0.56;
    // Stone hearth and chimney breast flush against the north wall.
    shadowMesh(group, new THREE.BoxGeometry(3.6, 0.2, 1.3), stoneB, 0, ink + 0.1, hz);
    shadowMesh(group, new THREE.BoxGeometry(3.0, 2.35, 0.6), stoneA, 0, ink + 1.18, -iz + 0.3);
    shadowMesh(group, new THREE.BoxGeometry(2.74, 0.24, 0.88), stoneB, 0, ink + 2.42, -iz + 0.42);
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.42, 1.5, 0.84), stoneB, side * 1.28, ink + 0.76, hz + 0.02);
    }
    shadowMesh(group, new THREE.BoxGeometry(1.8, 1.12, 0.24), fireDark, 0, ink + 0.7, -iz + 0.58);
    {
      const mineFire = new THREE.Group();
      mineFire.position.set(0, ink + 0.2, -iz + 0.74);
      mineFire.scale.setScalar(0.98);
      group.add(mineFire);
      addHearthFire(world, mineFire, 2.15);
    }
    addWallCollider(world, spec, -1.75, -iz + 0.78, 1.75, -iz + 0.78, 0.55, tag('hearth'));
    // Mantel shelf with copper pots and tankards flush on the back wall.
    shadowMesh(group, new THREE.BoxGeometry(2.5, 0.12, 0.32), shared.plankMats[1], 0, ink + 2.58, -iz + 0.62);
    for (const px of [-0.86, -0.62, 0.7]) {
      detail(shadowMesh(group, new THREE.CylinderGeometry(0.14, 0.11, 0.26, 7), gameMaterial(0x9a6238, { roughness: 0.42, metalness: 0.55 }), px, ink + 2.77, -iz + 0.62));
    }
    for (const mx of [-0.24, 0.04, 0.3]) {
      detail(shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.05, 0.2, 6), gameMaterial(0xa98652, { roughness: 0.6, metalness: 0.2 }), mx, ink + 2.74, -iz + 0.64));
    }
    // Provision shelves with loaves, jars and cheese wheels on the east wall.
    for (const sy of [1.58, 2.1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.34, 0.09, 3.1), shared.plankMats[0], ix - 0.22, ink + sy, -2.15);
      for (let i = 0; i < 5; i++) {
        const gz = -3.4 + i * 0.62;
        if (i % 2 === 0) {
          shadowMesh(group, new THREE.BoxGeometry(0.26, 0.2, 0.36), gameMaterial(0xc49a5a, { roughness: 0.86 }), ix - 0.28, ink + sy + 0.15, gz);
        } else {
          detail(shadowMesh(group, new THREE.CylinderGeometry(0.1, 0.11, 0.24, 7), gameMaterial(0x4e9b7c, { roughness: 0.55 }), ix - 0.28, ink + sy + 0.17, gz));
        }
      }
    }
    // Provision serving counter flush along the east wall.
    shadowMesh(group, new THREE.BoxGeometry(0.86, 0.92, 2.9), shared.plankMats[1], ix - 0.55, ink + 0.46, -2.2);
    shadowMesh(group, new THREE.BoxGeometry(1.02, 0.13, 3.08), shared.plankMats[0], ix - 0.55, ink + 0.98, -2.2);
    for (let i = 0; i < 5; i++) {
      shadowMesh(group, new THREE.BoxGeometry(0.08, 0.72, 0.1), shared.plankMats[2], ix - 0.99, ink + 0.46, -3.42 + i * 0.62);
    }
    for (const [gz, kind] of [[-3.15, 0], [-2.4, 1], [-1.65, 0], [-1.0, 2]] as const) {
      if (kind === 0) {
        const loaf = shadowMesh(group, new THREE.CapsuleGeometry(0.11, 0.26, 4, 7), gameMaterial(0xc99352, { roughness: 0.9 }), ix - 0.55, ink + 1.14, gz);
        loaf.rotation.z = Math.PI / 2;
        loaf.rotation.y = 0.25;
      } else if (kind === 1) {
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.16, 0.17, 0.15, 9), gameMaterial(0xe0b84a, { roughness: 0.78 }), ix - 0.55, ink + 1.12, gz));
      } else {
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.075, 0.085, 0.3, 7), gameMaterial(0x8a5c3a, { roughness: 0.55 }), ix - 0.55, ink + 1.2, gz));
      }
    }
    addWallCollider(world, spec, ix - 0.55, -3.7, ix - 0.55, -0.7, 0.48, tag('provision-counter'));
    // Two trestle tables flush along the west wall.
    const tables: Array<[number, number, number, number]> = [[-ix + 0.95, 0.9, 1.05, 3.0], [-ix + 0.88, 4.15, 0.96, 2.1]];
    tables.forEach(([tx, tz, tw, tl], ti) => {
      // Loaded GLB trestle tables, benches, tankards, plates and candles.
      addAssetPropMesh(group, 'tableLarge', tx - 0.06, ink, tz, Math.PI / 2, Math.max(1.05, tw / 0.95));
      addAssetPropMesh(group, 'bench', tx + 0.82, ink, tz, Math.PI / 2, Math.min(1.25, tl / 1.6));
      const mugs = ti === 0 ? [-1.0, 0.15, 0.82] : [-0.52, 0.48];
      for (const mz of mugs) {
        detail(shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.065, 0.2, 7), gameMaterial(0xa98652, { roughness: 0.55, metalness: 0.2 }), tx + 0.1, ink + 1.0, tz + mz));
      }
      detail(shadowMesh(group, new THREE.CylinderGeometry(0.18, 0.16, 0.06, 10), gameMaterial(0xd8cbb0, { roughness: 0.82 }), tx - 0.08, ink + 0.95, tz - tl * 0.18));
      detail(shadowMesh(group, new THREE.CylinderGeometry(0.2, 0.17, 0.14, 9), gameMaterial(0xb7743e, { roughness: 0.86 }), tx - 0.08, ink + 1.0, tz - tl * 0.18));
      shadowMesh(group, new THREE.BoxGeometry(0.08, 0.16, 0.08), shared.glowWarm, tx - 0.15, ink + 1.0, tz + tl * 0.32);
      addWallCollider(world, spec, tx, tz - tl / 2 + 0.2, tx, tz + tl / 2 - 0.2, 0.58, tag(`table${ti}`));
      addWallCollider(world, spec, tx + 0.82, tz - tl / 2 + 0.35, tx + 0.82, tz + tl / 2 - 0.35, 0.4, tag(`bench${ti}`));
    });
    // Loaded GLB ale barrels in the back-left corner and banded crates by the front-right corner.
    addAssetPropMesh(group, 'barrel', -ix + 0.68, ink, -iz + 0.78, 0.1, 1.0);
    addAssetPropMesh(group, 'barrel', -ix + 1.42, ink, -iz + 0.58, -0.25, 0.82);
    addCircleCollider(world, spec, -ix + 1.02, -iz + 0.72, 0.68, tag('barrels'));
    addAssetPropMesh(group, 'barrel', ix - 0.62, ink, 4.82, 0.2, 1.0);
    addCircleCollider(world, spec, ix - 0.62, 4.82, 0.42, tag('barrel'));
    addAssetPropMesh(group, 'crate', ix - 0.6, ink, 3.82, 0.12, 0.9);
    addAssetPropMesh(group, 'crate', ix - 0.62, ink + 0.74, 3.84, 0.42, 0.68);
    addCircleCollider(world, spec, ix - 0.6, 3.82, 0.52, tag('crates'));
    // Loaded GLB bookcase and woven rug along the perimeter, clear of hearth and door.
    addAssetPropMesh(group, 'bookcase', -2.85, ink, -iz + 0.48, 0, 0.9);
    addAssetPropMesh(group, 'rug', -2.7, ink + 0.002, 2.5, 0.08, 0.95);
    return;
  }

  if (spec.kind === 'dwarfWorkshop') {
    // Stonecutter & Lapidary Workshop: gem-cutting workbench on the back wall, ore crates
    // flush in the corners and along side walls, and lantern posts in the side aisles.
    const plank = shared.plankMats[0];
    const plankDark = shared.plankMats[1];
    const oreMat = gameMaterial(0x7c8588, { roughness: 0.88 });
    const gemMats = [
      gameMaterial(0x63e6e0, { roughness: 0.22, metalness: 0.22, emissive: 0x1b8a9c, emissiveIntensity: 0.55 }),
      gameMaterial(0xc07bff, { roughness: 0.24, metalness: 0.22, emissive: 0x5a2a9c, emissiveIntensity: 0.52 }),
      gameMaterial(0xffc46a, { roughness: 0.26, metalness: 0.25, emissive: 0x9c5c16, emissiveIntensity: 0.5 }),
    ];
    const benchX = -0.35;
    const benchZ = -iz + 0.7;
    // Loaded GLB heavy trestle workbenches flush against the north wall.
    addAssetPropMesh(group, 'tableLarge', benchX - 1.12, ink, benchZ, 0, 1.14);
    addAssetPropMesh(group, 'tableLarge', benchX + 1.12, ink, benchZ, 0, 1.14);
    // Vertical gem-cutting saw wheel, guard and hand crank.
    const wheelX = benchX + 1.45;
    const wheelZ = benchZ - 0.02;
    const wheel = detail(shadowMesh(group, new THREE.CylinderGeometry(0.38, 0.38, 0.075, 16), gameMaterial(0xaebbc4, { roughness: 0.3, metalness: 0.72 }), wheelX, ink + 1.5, wheelZ));
    wheel.rotation.z = Math.PI / 2;
    const hub = detail(shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.09, 0.11, 8), gold, wheelX + 0.02, ink + 1.5, wheelZ));
    hub.rotation.z = Math.PI / 2;
    shadowMesh(group, new THREE.BoxGeometry(0.14, 0.14, 0.94), plankDark, wheelX, ink + 1.19, wheelZ);
    shadowMesh(group, new THREE.BoxGeometry(0.5, 0.13, 0.52), shared.stoneMats[1], wheelX, ink + 1.96, wheelZ);
    const crank = detail(shadowMesh(group, new THREE.CylinderGeometry(0.035, 0.04, 0.44, 6), gold, wheelX + 0.16, ink + 1.5, wheelZ));
    crank.rotation.x = Math.PI / 2;
    shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.055, 0.2, 6), plankDark, wheelX + 0.16, ink + 1.5, wheelZ + 0.24).rotation.x = Math.PI / 2;
    // Clamped rough gem, chisels, mallet and a warm craft lamp on the bench top.
    const rough = detail(shadowMesh(group, new THREE.DodecahedronGeometry(0.17, 0), gemMats[0], benchX - 1.34, ink + 1.12, benchZ));
    rough.scale.set(1.0, 0.85, 0.9);
    const cutGem = detail(shadowMesh(group, new THREE.OctahedronGeometry(0.16, 0), gemMats[1], benchX - 0.85, ink + 1.14, benchZ - 0.04));
    cutGem.scale.set(0.85, 1.2, 0.8);
    shadowMesh(group, new THREE.BoxGeometry(0.34, 0.06, 0.26), plankDark, benchX - 1.34, ink + 1.03, benchZ);
    for (let i = 0; i < 4; i++) {
      const chisel = detail(shadowMesh(group, new THREE.CylinderGeometry(0.02, 0.025, 0.42, 5), i % 2 === 0 ? shared.logMat : gameMaterial(0xc7d1d8, { roughness: 0.3, metalness: 0.7 }), benchX - 0.25 + i * 0.15, ink + 1.05, benchZ + 0.24));
      chisel.rotation.x = Math.PI / 2;
      chisel.rotation.z = 0.2 + i * 0.25;
    }
    const mallet = detail(shadowMesh(group, new THREE.CylinderGeometry(0.03, 0.035, 0.44, 5), shared.logMat, benchX + 0.48, ink + 1.08, benchZ + 0.24));
    mallet.rotation.z = 0.75;
    shadowMesh(group, new THREE.BoxGeometry(0.24, 0.14, 0.16), plankDark, benchX + 0.66, ink + 1.21, benchZ + 0.24);
    shadowMesh(group, new THREE.BoxGeometry(0.18, 0.26, 0.18), shared.glowWarm, benchX + 0.95, ink + 1.19, benchZ - 0.12);
    shadowMesh(group, new THREE.BoxGeometry(0.24, 0.06, 0.24), shared.stoneMats[2], benchX + 0.95, ink + 1.35, benchZ - 0.12);
    for (let i = 0; i < 5; i++) {
      detail(shadowMesh(group, new THREE.OctahedronGeometry(0.075 + (i % 2) * 0.02, 0), gemMats[i % 3], benchX - 0.55 + i * 0.18, ink + 1.06, benchZ - 0.22)).scale.set(0.8, 1.25, 0.75);
    }
    addWallCollider(world, spec, benchX - 2.2, benchZ + 0.12, benchX + 2.2, benchZ + 0.12, 0.6, tag('gem-workbench'));
    // Specimen shelf above the workbench flush on the north wall.
    shadowMesh(group, new THREE.BoxGeometry(3.9, 0.11, 0.34), plankDark, benchX, ink + 2.12, -iz + 0.24);
    for (const sx of [-1.72, 0, 1.72]) shadowMesh(group, new THREE.BoxGeometry(0.1, 0.5, 0.28), plankDark, benchX + sx, ink + 1.94, -iz + 0.22);
    for (let i = 0; i < 7; i++) {
      const gx = benchX - 1.56 + i * 0.52;
      const cluster = shadowMesh(group, new THREE.OctahedronGeometry(0.1 + (i % 3) * 0.025, 0), gemMats[i % 3], gx, ink + 2.3, -iz + 0.24);
      cluster.scale.set(0.8, 1.45, 0.7);
      cluster.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.16;
      shadowMesh(group, new THREE.BoxGeometry(0.24, 0.05, 0.2), shared.stoneMats[2], gx, ink + 2.19, -iz + 0.24);
    }
    // Wall-mounted gemstone display shelves on both side walls.
    for (const side of [-1, 1]) {
      const sx = side * (ix - 0.2);
      shadowMesh(group, new THREE.BoxGeometry(0.3, 0.09, 2.3), plankDark, sx, ink + 1.72, -3.0);
      shadowMesh(group, new THREE.BoxGeometry(0.3, 0.09, 2.3), plankDark, sx, ink + 1.24, -3.0);
      for (let i = 0; i < 4; i++) {
        const gz = -3.86 + i * 0.6;
        detail(shadowMesh(group, new THREE.OctahedronGeometry(0.09 + (i % 2) * 0.02, 0), gemMats[(i + (side > 0 ? 1 : 0)) % 3], sx - side * 0.07, ink + 1.86, gz)).scale.set(0.75, 1.35, 0.75);
        detail(shadowMesh(group, new THREE.OctahedronGeometry(0.08, 0), gemMats[(i + 2) % 3], sx - side * 0.07, ink + 1.38, gz + 0.16)).scale.set(0.8, 1.2, 0.8);
      }
    }
    // Ore crate stack helper: loaded GLB banded crate with ore chunks on top.
    const addOreCrate = (cx: number, cz: number, size: number, yBase: number, rot = 0): void => {
      addAssetPropMesh(group, 'crate', cx, yBase, cz, rot, size / 0.82);
      for (const [ox, oz, s] of [[-0.16, 0.12, 0.17], [0.16, -0.08, 0.15], [0.02, 0.22, 0.13]] as const) {
        const lump = shadowMesh(group, new THREE.DodecahedronGeometry(s, 0), oreMat, cx + ox * size, yBase + size + 0.06, cz + oz * size);
        lump.rotation.y = ox * 5;
      }
    };
    // Back-left corner stack.
    addOreCrate(-ix + 0.68, -iz + 0.72, 0.78, ink, 0.08);
    addOreCrate(-ix + 0.72, -iz + 0.68, 0.58, ink + 0.86, -0.22);
    addCircleCollider(world, spec, -ix + 0.7, -iz + 0.7, 0.68, tag('ore-crates'));
    // Back-right corner stack.
    addOreCrate(ix - 0.68, -iz + 0.72, 0.78, ink, -0.06);
    addOreCrate(ix - 0.72, -iz + 0.68, 0.58, ink + 0.86, 0.2);
    addCircleCollider(world, spec, ix - 0.7, -iz + 0.7, 0.68, tag('ore-crates'));
    // Crates flush along the east wall mid-aisle.
    addOreCrate(ix - 0.58, -1.35, 0.74, ink, 0.05);
    addCircleCollider(world, spec, ix - 0.58, -1.35, 0.54, tag('ore-crate'));
    // Crates flush along the west wall mid-aisle.
    addOreCrate(-ix + 0.58, -1.2, 0.72, ink, -0.04);
    addOreCrate(-ix + 0.58, -0.3, 0.68, ink, 0.1);
    addWallCollider(world, spec, -ix + 0.58, -1.62, -ix + 0.58, 0.1, 0.48, tag('ore-crates'));
    // Front-right corner crate stack.
    addOreCrate(ix - 0.6, frontZ - 0.65, 0.74, ink, -0.08);
    addOreCrate(ix - 0.64, frontZ - 0.68, 0.54, ink + 0.8, 0.24);
    addCircleCollider(world, spec, ix - 0.6, frontZ - 0.65, 0.64, tag('ore-crates'));
    // Two tall lantern posts standing flush against the side walls in the front aisles.
    for (const side of [-1, 1]) {
      const lx = side * (ix - 0.52);
      const lz = frontZ - 2.15;
      shadowMesh(group, new THREE.CylinderGeometry(0.19, 0.24, 0.34, 6), shared.stoneMats[1], lx, ink + 0.17, lz);
      shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 1.72, 6), iron, lx, ink + 1.18, lz);
      addAssetPropMesh(group, 'wallLantern', lx, ink + 1.95, lz, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.95);
      addCircleCollider(world, spec, lx, lz, 0.28, tag('lantern-post'));
    }
    // Loaded GLB woven rug near the west wall, clear of the doorway lane and bench.
    addAssetPropMesh(group, 'rug', -2.9, ink + 0.002, 3.6, 0.05, 0.85);
    return;
  }

  if (spec.kind === 'dwarfHall') {
    // Dwarven Forge Hall: open-center smithy. North wall = large Smelting Furnace & Chimney
    // centered flush, flanked by the ore-filled minecart (back-left) and wooden crates
    // (back-right). East side = Thrain, ONE Heavy Forging Anvil and ONE Water Quenching
    // Trough 2.5 units off the east wall, with weapon racks flush on the east/north walls.
    // The entire center floor and south-west doorway threshold stay 100% clear.
    const oreMat = gameMaterial(0x7c8588, { roughness: 0.88 });
    const steel = gameMaterial(0x8c99a3, { roughness: 0.34, metalness: 0.65 });
    // Furnace base collider below the smelter prop (station collider also covers it).
    addWallCollider(world, spec, -1.25, -4.85, 1.25, -4.85, 0.55, tag('smelter-furnace'));
    // Ore-filled minecart tucked flush in the back-left corner beside the furnace.
    addOreCart(group, shared.plankMats[0], gameMaterial(0x5c666e, { roughness: 0.45, metalness: 0.58 }), iron, oreMat, -5.3, ink, -4.82);
    addCircleCollider(world, spec, -5.3, -4.82, 0.74, tag('ore-cart'));
    // Neatly stacked wooden crates flush in the back-right corner.
    const crateSpecs: Array<[number, number, number, number, number]> = [
      [5.78, -iz + 0.72, 0.72, 0, 0.05],
      [5.0, -iz + 0.62, 0.68, 0, -0.08],
      [5.75, -iz + 0.7, 0.56, 0.72, 0.24],
      [4.98, -iz + 0.62, 0.5, 0.68, -0.2],
    ];
    for (const [cx, cz, size, lift, rot] of crateSpecs) {
      // Loaded GLB banded crates flush in the back-right corner.
      addAssetPropMesh(group, 'crate', cx, ink + lift, cz, rot, size / 0.82);
    }
    addCircleCollider(world, spec, 5.36, -iz + 0.68, 0.7, tag('crates'));
    // Loaded GLB bench, iron chest and woven rug along the west perimeter.
    addAssetPropMesh(group, 'bench', -ix + 0.52, ink, 1.75, Math.PI / 2, 1.2);
    addAssetPropMesh(group, 'ironChest', -ix + 0.58, ink, 3.85, Math.PI / 2, 0.85);
    addAssetPropMesh(group, 'rug', -ix + 1.32, ink + 0.002, 1.55, Math.PI / 2, 0.8);
    // One large stone Water Quenching Trough, 2.5 units off the east wall (ix - 2.5 = 4.2).
    addStoneTrough(
      group,
      shared.stoneMats[1],
      shared.stoneMats[2],
      gameMaterial(0x4d7f8a, { roughness: 0.22, metalness: 0.15, emissive: 0x1c4f5c, emissiveIntensity: 0.38 }),
      iron,
      4.2,
      ink,
      2.75,
      1.9,
      true,
    );
    addWallCollider(world, spec, 4.2, 1.8, 4.2, 3.7, 0.44, tag('quench-trough'));
    // Weapon racks mounted flush on the east wall and north wall; shield trophies beside them.
    addHammerRack(group, shared.plankMats[1], shared.logMat, steel, ix - 0.08, ink + 1.84, -2.6, 1);
    addSwordAxeRack(group, shared.plankMats[1], shared.logMat, steel, 3.35, ink + 1.86, -iz + 0.08, 0);
    addShieldRack(group, shared.plankMats[1], gameMaterial(0x8f2f2c, { roughness: 0.8 }), iron, ix - 0.16, ink + 1.84, 2.85, -Math.PI / 2);
    for (const side of [-1, 1]) {
      addWallLantern(group, style.trimMat, shared.glowWarm, side * (ix - 0.14), 2.12, -0.2, side);
    }
    return;
  }
}
