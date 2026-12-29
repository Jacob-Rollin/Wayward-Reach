import * as THREE from 'three';
import {
  FACTION_BUILDINGS,
  PLAZA_RADIUS,
  ROADS,
  STATIONS,
  SUNVALE,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  ZONES,
  insideBuildingBounds,
  localToWorld,
  type RoadDef,
} from '../../game/config';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import { distanceToWater, getTerrainHeight, isOnBridge, isOnDock } from '../terrain';
import type { WorldBuilderThis } from './context';
import { addAssetPropMesh } from './assetPropKit';
import { insideRoadsideShackFootprint } from './roadsideShacks';

/** Road half-width max is 2.25; keep every fork post strictly outside the edge. */
const ROAD_EDGE_CLEARANCE = 3.45;

interface CrossroadsAnchor {
  id: string;
  label: string;
  x: number;
  z: number;
  preference?: Array<[number, number]>;
}

const CROSSROADS_ANCHORS: CrossroadsAnchor[] = [
  {
    id: 'emberwood-north',
    label: 'Emberwood North Crossroads',
    x: 0,
    z: -42,
    preference: [[0, -5.4], [3.8, -6.5], [-3.8, -6.5]],
  },
  {
    id: 'emberwood-south',
    label: 'Emberwood South Crossroads',
    x: 4,
    z: 102,
    preference: [[2.5, 7.4], [-3.6, 7.2], [8.4, 7.0]],
  },
  {
    id: 'whispering-woods',
    label: 'Whispering Woods Fork',
    x: -72.5,
    z: 47.5,
    preference: [[0.5, 4.2], [2.8, 5.0], [-3.2, 5.2]],
  },
  {
    id: 'sunvale',
    label: 'Sunvale Fork',
    x: 19.5,
    z: 108.5,
    preference: [[-2.5, -5.8], [3.6, 5.6], [2.5, -6.4]],
  },
  {
    id: 'ironridge-quarry',
    label: 'Ironridge Quarry Turnoff',
    x: 110,
    z: 43.5,
    preference: [[1.2, -8.4], [-4.4, -4.8], [4.6, -4.0], [1.0, 5.4]],
  },
];

interface FinalStoryChimney {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  phase: number;
  rise: number;
  driftX: number;
  driftZ: number;
}

interface ClothBannerEntry {
  pivot: THREE.Group;
  phase: number;
  baseRotY: number;
  baseRotZ: number;
  uniform: { value: number };
}

interface ShopSignEntry {
  pivot: THREE.Group;
  phase: number;
}

interface ChimneySmokeState {
  mesh: THREE.InstancedMesh;
  chimneys: FinalStoryChimney[];
  dummy: THREE.Object3D;
  puffsPerChimney: number;
}

function pointSegmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): {
  distance: number;
  px: number;
  pz: number;
  nx: number;
  nz: number;
} {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  let t = lenSq > 1e-6 ? ((px - ax) * dx + (pz - az) * dz) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + dx * t;
  const qz = az + dz * t;
  const len = Math.hypot(dx, dz) || 1;
  return { distance: Math.hypot(px - qx, pz - qz), px: qx, pz: qz, nx: -dz / len, nz: dx / len };
}

function roadProjection(road: RoadDef, x: number, z: number): { px: number; pz: number; distance: number; nx: number; nz: number } {
  let best = { px: road.points[0][0], pz: road.points[0][1], distance: Infinity, nx: 1, nz: 0 };
  for (let i = 0; i < road.points.length - 1; i++) {
    const a = road.points[i];
    const b = road.points[i + 1];
    const hit = pointSegmentDistance(x, z, a[0], a[1], b[0], b[1]);
    if (hit.distance < best.distance) best = hit;
  }
  return best;
}

/** Finds a grass shoulder spot near a fork, clear of every road edge and prop. */
function findCrossroadsSpot(
  world: WorldBuilderThis,
  anchor: CrossroadsAnchor,
  placed: Array<{ x: number; z: number }>,
): { x: number; z: number } | null {
  const valid = (x: number, z: number): boolean => {
    if (Math.abs(x) > 174 || Math.abs(z) > 174) return false;
    if (world.distanceToAnyRoad(x, z) < ROAD_EDGE_CLEARANCE) return false;
    if (distanceToWater(x, z) < 4.6) return false;
    if (insideBuildingBounds(x, z, 1.6)) return false;
    if (insideRoadsideShackFootprint(x, z, 1.2)) return false;
    if (isOnBridge(x, z, 2.0) || isOnDock(x, z, 1.8)) return false;
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 1.0) return false;
    for (const spot of placed) if (Math.hypot(x - spot.x, z - spot.z) < 3.2) return false;
    for (const station of STATIONS) {
      if (Math.hypot(x - station.x, z - station.z) < 2.8) return false;
    }
    for (const collider of world.colliders as Array<{ x: number; z: number; radius?: number; x2?: number }>) {
      if (typeof collider.x2 === 'number') continue;
      const radius = collider.radius ?? 0.8;
      if (Math.hypot(x - collider.x, z - collider.z) < radius + 1.9) return false;
    }
    return true;
  };

  // Try explicit authored shoulder spots first (nearest clear preference).
  if (anchor.preference) {
    for (const [ox, oz] of anchor.preference) {
      const x = anchor.x + ox;
      const z = anchor.z + oz;
      if (valid(x, z)) return { x, z };
    }
  }
  // Otherwise spiral out over the fork until a clear shoulder is found.
  for (let radius = 3.6; radius <= 16; radius += 0.6) {
    let best: { x: number; z: number } | null = null;
    let bestRoadDistance = -1;
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * TAU + radius * 0.31;
      const x = anchor.x + Math.cos(angle) * radius;
      const z = anchor.z + Math.sin(angle) * radius;
      if (!valid(x, z)) continue;
      const roadDistance = world.distanceToAnyRoad(x, z);
      if (roadDistance > bestRoadDistance) {
        best = { x, z };
        bestRoadDistance = roadDistance;
      }
    }
    if (best) return best;
  }
  return null;
}

function buildCrossroadsSignposts(world: WorldBuilderThis): void {
  const placed: Array<{ x: number; z: number }> = [];
  for (const anchor of CROSSROADS_ANCHORS) {
    const spot = findCrossroadsSpot(world, anchor, placed);
    if (!spot) continue;
    placed.push(spot);
    const y = getTerrainHeight(spot.x, spot.z);
    const group = new THREE.Group();
    group.name = `CrossroadsSignpost-${anchor.id}`;
    group.userData.crossroadsSignpost = anchor.id;
    group.userData.crossroadsLabel = anchor.label;
    group.position.set(spot.x, y, spot.z);
    // Face the fork so the angled arrow boards read from every approaching road.
    group.rotation.y = Math.atan2(anchor.x - spot.x, anchor.z - spot.z) + 0.18;
    const post = addAssetPropMesh(group, 'signpost', 0, 0, 0, 0, 0.96);
    post.name = `KaykitCrossroadsSignpost-${anchor.id}`;
    post.userData.keepDetail = true;
    world.root.add(group);
    world.colliders.push({
      x: spot.x,
      z: spot.z,
      radius: 0.3,
      tag: `crossroads-signpost-${anchor.id}`,
    });
  }
}

/** Adds one animated cloth banner hanging from a wooden crossbar. */
function addClothBanner(
  world: WorldBuilderThis,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY: number,
  width: number,
  height: number,
  color: number,
  phase: number,
  name: string,
  trimColor?: number,
  ironMount = false,
): ClothBannerEntry {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(x, y, z);
  pivot.rotation.y = rotY;
  pivot.userData.clothBanner = true;
  parent.add(pivot);

  const wood = ironMount
    ? new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 })
    : gameMaterial(0x4c3624, { roughness: 0.86 });
  const rod = shadowMesh(pivot, new THREE.CylinderGeometry(0.04, 0.04, width + 0.3, 6), wood, 0, 0.03, 0);
  rod.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    if (ironMount) {
      // Dark wrought-iron wall brackets anchoring the crossbar to the stonework.
      shadowMesh(pivot, new THREE.BoxGeometry(0.12, 0.26, 0.14), wood, side * (width / 2 + 0.19), 0.03, -0.03);
      shadowMesh(pivot, new THREE.BoxGeometry(0.1, 0.1, 0.5), wood, side * (width / 2 + 0.19), 0.03, -0.24);
    }
    shadowMesh(pivot, new THREE.SphereGeometry(0.065, 6, 4), wood, side * (width / 2 + 0.16), 0.03, 0);
  }

  const geometry = new THREE.PlaneGeometry(width, height, 5, 4);
  geometry.translate(0, -height / 2, 0);
  if (trimColor !== undefined) {
    // A cut-off bottom hem and slim side borders baked into the same cloth mesh.
    const position = geometry.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    const base = new THREE.Color(color);
    const trim = new THREE.Color(trimColor);
    for (let i = 0; i < position.count; i++) {
      const vx = position.getX(i);
      const vy = position.getY(i);
      const edge = Math.abs(vx) > width * 0.5 - 0.035 || vy < -height + 0.14;
      const chosen = edge ? trim : base;
      colors[i * 3] = chosen.r;
      colors[i * 3 + 1] = chosen.g;
      colors[i * 3 + 2] = chosen.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const uniform = { value: 0 };
  const material = new THREE.MeshLambertMaterial({
    color: trimColor !== undefined ? 0xffffff : color,
    vertexColors: trimColor !== undefined,
    side: THREE.DoubleSide,
  });
  const heightLiteral = Math.max(0.2, height).toFixed(2);
  const phaseLiteral = phase.toFixed(3);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uClothTime = uniform;
    shader.vertexShader = `uniform float uClothTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float clothHang = clamp(-position.y / ${heightLiteral}, 0.0, 1.0);
       transformed.z += sin(uClothTime * 2.35 + position.x * 2.1 + position.y * 2.8 + ${phaseLiteral}) * 0.085 * clothHang;
       transformed.x += sin(uClothTime * 1.65 + position.y * 3.2 + ${phaseLiteral}) * 0.035 * clothHang;`,
    );
  };
  material.customProgramCacheKey = () => `cloth-banner-wind-v1-${heightLiteral}-${phaseLiteral}`;
  const cloth = new THREE.Mesh(geometry, material);
  cloth.name = `${name}-Cloth`;
  cloth.userData.noStaticMerge = true;
  cloth.castShadow = true;
  cloth.receiveShadow = false;
  pivot.add(cloth);

  const entry: ClothBannerEntry = {
    pivot,
    phase,
    baseRotY: rotY,
    baseRotZ: 0,
    uniform,
  };
  if (!Array.isArray(world.clothBanners)) world.clothBanners = [];
  (world.clothBanners as ClothBannerEntry[]).push(entry);
  if (Array.isArray(world.gltfDynamicRoots)) world.gltfDynamicRoots.push(pivot);
  return entry;
}

function buildClothBanners(world: WorldBuilderThis): void {
  // Grand Bank Hall: blue-and-gold banners flanking the front doorway.
  const bank = VILLAGE_BUILDINGS.find((b) => b.id === 'bank');
  const bankGroup = world.root.getObjectByName('Building-bank') ?? null;
  if (bank && bankGroup) {
    const d = bank.depth ?? 12;
    for (const side of [-1, 1]) {
      addClothBanner(
        world,
        bankGroup,
        side * 6.05,
        2.82,
        d / 2 + 0.12,
        0,
        0.72,
        1.55,
        0x244a78,
        side * 0.9 + 0.3,
        `GrandBankHallBanner-${side < 0 ? 'West' : 'East'}`,
        0xd9b45a,
      );
    }
  } else if (bank) {
    const d = bank.depth ?? 12;
    for (const side of [-1, 1]) {
      const p = localToWorld(bank.x, bank.z, bank.rotation, side * 6.05, d / 2 + 0.12);
      addClothBanner(world, world.root, p.x, 2.82, p.z, bank.rotation, 0.72, 1.55, 0x244a78, side * 0.9 + 0.3, `GrandBankHallBanner-${side < 0 ? 'West' : 'East'}`, 0xd9b45a);
    }
  }

  // Old Watchtower Ruins: weathered crimson banners on the south-facing wall.
  const towerGroup = world.root.getObjectByName('OldWatchtowerRuins') ?? null;
  for (const side of [-1, 1]) {
    const phase = side * 1.3 + 0.7;
    if (towerGroup) {
      // z sits 0.03 units off the outer octagonal stone face (<= 0.06 flush) with an iron crossbar.
      addClothBanner(world, towerGroup, side * 2.35, 6.28, 3.02, 0, 0.86, 1.95, 0x7a2d28, phase, `OldWatchtowerRuinsBanner-${side < 0 ? 'West' : 'East'}`, 0xb8965c, true);
    } else {
      addClothBanner(world, world.root, 8 + side * 2.35, 6.28, -125 + 3.02, 0, 0.86, 1.95, 0x7a2d28, phase, `OldWatchtowerRuinsBanner-${side < 0 ? 'West' : 'East'}`, 0xb8965c, true);
    }
  }

  // Goblin Outpost: crude red war banners on tall lashed poles around camp.
  const outpost = ZONES.find((z) => z.id === 'outpost');
  if (outpost) {
    const spots = [
      { x: outpost.x - 6, z: outpost.z + 16, name: 'A' },
      { x: outpost.x + 6, z: outpost.z - 16, name: 'B' },
    ];
    for (let i = 0; i < spots.length; i++) {
      const target = spots[i];
      const safe = world.roadSafePoint(target.x, target.z, 5.5, 4.5);
      const y = getTerrainHeight(safe.x, safe.z);
      const poleGroup = new THREE.Group();
      poleGroup.name = `GoblinOutpostClothBannerPole-${target.name}`;
      poleGroup.position.set(safe.x, y, safe.z);
      const pole = shadowMesh(poleGroup, new THREE.CylinderGeometry(0.07, 0.11, 4.25, 6), gameMaterial(0x4c3524, { roughness: 0.9 }), 0, 2.12, 0);
      pole.rotation.z = i === 0 ? 0.05 : -0.04;
      shadowMesh(poleGroup, new THREE.ConeGeometry(0.14, 0.28, 5), gameMaterial(0x8a6a44, { roughness: 0.85 }), 0, 4.24, 0);
      world.root.add(poleGroup);
      addClothBanner(world, poleGroup, 0, 3.95, 0, i === 0 ? 0.35 : -0.45, 1.05, 1.72, 0x8c2f22, i * 1.8 + 0.4, `GoblinOutpostBanner-${target.name}`, 0x3b2a1e);
      world.colliders.push({ x: safe.x, z: safe.z, radius: 0.38, tag: 'outpost-cloth-banner' });
    }
  }
}

function buildPlazaLife(world: WorldBuilderThis): void {
  const cx = VILLAGE_CENTER.x;
  const cz = VILLAGE_CENTER.z;
  const borderRadius = PLAZA_RADIUS + 0.72;
  const borderSpot = (deg: number): { x: number; z: number; yaw: number } => {
    const a = (deg * Math.PI) / 180;
    return {
      x: cx + Math.cos(a) * borderRadius,
      z: cz + Math.sin(a) * borderRadius,
      yaw: -a + Math.PI / 2,
    };
  };

  // Merchant handcart on the outer south-east cobble border, clear of doors/roads.
  const cartSpot = borderSpot(24.5);
  const cartY = getTerrainHeight(cartSpot.x, cartSpot.z);
  const cartGroup = new THREE.Group();
  cartGroup.name = 'PlazaMerchantHandcart';
  cartGroup.position.set(cartSpot.x, cartY, cartSpot.z);
  cartGroup.rotation.y = Math.atan2(cx - cartSpot.x, cz - cartSpot.z) + 0.35;
  const cart = addAssetPropMesh(cartGroup, 'wheelbarrow', 0, 0, 0, 0, 1.28);
  cart.name = 'KaykitPlazaMerchantWheelbarrow';
  cart.userData.keepDetail = true;
  world.root.add(cartGroup);
  world.colliders.push({ x: cartSpot.x, z: cartSpot.z, radius: 0.86, tag: 'plaza-handcart' });

  // Stacked burlap grain sacks on a low wooden pallet just beside the handcart.
  const sackAngle = (31.8 * Math.PI) / 180;
  const sackX = cx + Math.cos(sackAngle) * (borderRadius + 0.15);
  const sackZ = cz + Math.sin(sackAngle) * (borderRadius + 0.15);
  const sackGroup = new THREE.Group();
  sackGroup.name = 'PlazaStackedGrainSacks';
  sackGroup.position.set(sackX, getTerrainHeight(sackX, sackZ), sackZ);
  sackGroup.rotation.y = -sackAngle + 0.2;
  const palletWood = gameMaterial(0x7b5a38, { roughness: 0.92 });
  for (const pz of [-0.28, 0, 0.28]) {
    shadowMesh(sackGroup, new THREE.BoxGeometry(1.24, 0.1, 0.2), palletWood, 0, 0.06, pz);
  }
  const burlap = gameMaterial(0xc8b38a, { roughness: 0.98 });
  const burlapShade = gameMaterial(0xb6a078, { roughness: 0.98 });
  const tie = gameMaterial(0x6e5234, { roughness: 0.9 });
  const sackPositions: Array<[number, number, number, number]> = [
    [-0.34, 0.38, 0.0, 0.25],
    [0.34, 0.38, 0.04, -0.18],
    [0.0, 0.93, 0.02, 0.12],
  ];
  for (let i = 0; i < sackPositions.length; i++) {
    const [sx, sy, sz, yaw] = sackPositions[i];
    const body = shadowMesh(sackGroup, new THREE.SphereGeometry(0.34, 8, 6), i === 1 ? burlapShade : burlap, sx, sy, sz);
    body.scale.set(1.0, 1.12, 0.9);
    body.rotation.y = yaw;
    shadowMesh(sackGroup, new THREE.CylinderGeometry(0.085, 0.13, 0.14, 7), burlapShade, sx, sy + 0.365, sz);
    shadowMesh(sackGroup, new THREE.BoxGeometry(0.25, 0.055, 0.1), tie, sx, sy + 0.43, sz).rotation.z = i === 1 ? -0.2 : 0.16;
  }
  world.root.add(sackGroup);
  world.colliders.push({ x: sackX, z: sackZ, radius: 0.72, tag: 'plaza-grain-sacks' });

  // Town notice board on the outer south border, well clear of the south road.
  const boardSpot = borderSpot(56.5);
  const boardY = getTerrainHeight(boardSpot.x, boardSpot.z);
  const boardGroup = new THREE.Group();
  boardGroup.name = 'PlazaTownNoticeBoard';
  boardGroup.position.set(boardSpot.x, boardY, boardSpot.z);
  boardGroup.rotation.y = Math.atan2(cx - boardSpot.x, cz - boardSpot.z) + 0.18;
  const board = addAssetPropMesh(boardGroup, 'noticeBoard', 0, 0, 0, 0, 1.0);
  board.name = 'KaykitPlazaNoticeBoard';
  board.userData.keepDetail = true;
  const paperMat = gameMaterial(0xe9e1cb, { roughness: 0.96 });
  const paperOld = gameMaterial(0xd8c9a5, { roughness: 0.98 });
  const sealMat = gameMaterial(0xa83a2b, { roughness: 0.65 });
  const papers: Array<[number, number, number, number, number, THREE.Material]> = [
    [-0.56, 1.93, 0.38, 0.46, -0.06, paperMat],
    [-0.08, 1.86, 0.48, 0.58, 0.04, paperOld],
    [0.42, 1.94, 0.34, 0.42, -0.03, paperMat],
    [0.66, 1.52, 0.26, 0.34, 0.07, paperOld],
    [-0.48, 1.48, 0.3, 0.36, -0.04, paperMat],
  ];
  for (const [px, py, pw, ph, pzRot, mat] of papers) {
    const paper = shadowMesh(board, new THREE.BoxGeometry(pw, ph, 0.025), mat, px, py, 0.096);
    paper.rotation.z = pzRot;
    paper.castShadow = false;
  }
  shadowMesh(board, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), sealMat, -0.08, 2.08, 0.12).rotation.x = Math.PI / 2;
  world.root.add(boardGroup);
  world.colliders.push({ x: boardSpot.x, z: boardSpot.z, radius: 0.82, tag: 'plaza-notice-board' });

  // Warm-oak bench right beside the Town Notice Board.
  const benchGroup = new THREE.Group();
  benchGroup.name = 'PlazaNoticeBoardBench';
  const benchX = boardSpot.x - 1.75;
  const benchZ = boardSpot.z - 0.35;
  benchGroup.position.set(benchX, getTerrainHeight(benchX, benchZ), benchZ);
  benchGroup.rotation.y = Math.atan2(cx - benchX, cz - benchZ) + 0.1;
  const bench = addAssetPropMesh(benchGroup, 'bench', 0, 0, 0, 0, 1.12);
  bench.name = 'WarmOakPlazaBench';
  bench.userData.keepDetail = true;
  world.root.add(benchGroup);
  world.colliders.push({ x: benchX, z: benchZ, radius: 0.72, tag: 'plaza-bench' });

  // Colorful Merchant Market Stall on the outer west edge between Bank and Tavern/Store.
  const stallSpot = borderSpot(180);
  const stallX = cx + Math.cos(Math.PI) * (PLAZA_RADIUS + 1.3);
  const stallZ = cz + Math.sin(Math.PI) * (PLAZA_RADIUS + 1.3) - 2.2;
  const stallGroup = new THREE.Group();
  stallGroup.name = 'PlazaMerchantMarketStall';
  stallGroup.position.set(stallX, getTerrainHeight(stallX, stallZ), stallZ);
  stallGroup.rotation.y = Math.PI / 2 + 0.06;
  const stallWood = gameMaterial(0x8b5a2b, { roughness: 0.9 });
  const stallDark = gameMaterial(0x6b4223, { roughness: 0.92 });
  for (const sx of [-1.15, 1.15]) {
    for (const sz of [-0.72, 0.72]) {
      shadowMesh(stallGroup, new THREE.BoxGeometry(0.11, 2.4, 0.11), stallWood, sx, 1.2, sz);
    }
  }
  shadowMesh(stallGroup, new THREE.BoxGeometry(2.55, 0.16, 1.5), stallWood, 0, 0.96, 0);
  shadowMesh(stallGroup, new THREE.BoxGeometry(2.65, 0.55, 0.12), stallDark, 0, 0.64, 0.68);
  // Striped red-and-cream cloth canopy: alternating sloped strips.
  const stripeRed = gameMaterial(0xb8322c, { roughness: 0.85, side: THREE.DoubleSide });
  const stripeCream = gameMaterial(0xf2e4c8, { roughness: 0.9, side: THREE.DoubleSide });
  const strips = 6;
  for (let i = 0; i < strips; i++) {
    const w = 2.7 / strips;
    const sx = -1.35 + w * (i + 0.5);
    const strip = shadowMesh(stallGroup, new THREE.BoxGeometry(w + 0.01, 0.055, 1.95), i % 2 === 0 ? stripeRed : stripeCream, sx, 2.58, 0);
    strip.rotation.x = -0.22;
  }
  shadowMesh(stallGroup, new THREE.BoxGeometry(2.72, 0.18, 0.08), stripeRed, 0, 2.25, 1.0);
  // Stacked wooden crates + burlap grain sacks on the counter.
  const crate = addAssetPropMesh(stallGroup, 'crate', -0.75, 0.72, 0.05, 0.15, 0.62);
  crate.userData.keepDetail = true;
  const crate2 = addAssetPropMesh(stallGroup, 'crate', -0.72, 1.2, 0.06, -0.2, 0.48);
  crate2.userData.keepDetail = true;
  const sackMat = gameMaterial(0xc8b38a, { roughness: 0.98 });
  for (const [sx, sy, sz] of [[0.15, 1.14, 0.02], [0.62, 1.12, 0.1], [0.95, 1.1, -0.06]] as const) {
    const sack = shadowMesh(stallGroup, new THREE.SphereGeometry(0.26, 7, 6), sackMat, sx, sy, sz);
    sack.scale.set(1.0, 1.18, 0.88);
    shadowMesh(stallGroup, new THREE.CylinderGeometry(0.07, 0.1, 0.1, 6), gameMaterial(0xb29b74, { roughness: 0.95 }), sx, sy + 0.28, sz);
  }
  // Warm hanging lantern at the canopy front corner.
  shadowMesh(stallGroup, new THREE.CylinderGeometry(0.012, 0.012, 0.38, 4), stallDark, 1.18, 2.22, 0.9);
  const lantern = shadowMesh(stallGroup, new THREE.OctahedronGeometry(0.14, 0), gameMaterial(0xffb347, { emissive: 0xff9a2e, emissiveIntensity: 1.5, roughness: 0.4 }), 1.18, 2.0, 0.9);
  lantern.scale.set(0.85, 1.25, 0.85);
  world.root.add(stallGroup);
  world.colliders.push({ x: stallX, z: stallZ, radius: 1.5, tag: 'plaza-market-stall' });
  void stallSpot;

  // Wildflower planter boxes flanking each main building entrance.
  const flowers = [0xc0392b, 0xf0b429, 0x6cc4f0];
  const planterWood = gameMaterial(0x8b5a2b, { roughness: 0.9 });
  const planterSoil = gameMaterial(0x4a3624, { roughness: 0.98 });
  for (const b of VILLAGE_BUILDINGS) {
    const dx = cx - b.x;
    const dz = cz - b.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const px = -nz;
    const pz = nx;
    const depth = (b.depth ?? 12) / 2 + 1.55;
    const baseX = b.x + nx * depth;
    const baseZ = b.z + nz * depth;
    for (const side of [-1, 1] as const) {
      const fx = baseX + px * side * 2.15;
      const fz = baseZ + pz * side * 2.15;
      const py = getTerrainHeight(fx, fz);
      const pg = new THREE.Group();
      pg.name = `PlazaPlanter-${b.id}-${side}`;
      pg.position.set(fx, py, fz);
      pg.rotation.y = Math.atan2(nx, nz);
      shadowMesh(pg, new THREE.BoxGeometry(0.95, 0.4, 0.46), planterWood, 0, 0.2, 0);
      shadowMesh(pg, new THREE.BoxGeometry(0.82, 0.08, 0.34), planterSoil, 0, 0.4, 0);
      for (let i = 0; i < 5; i++) {
        const fxm = -0.32 + i * 0.16;
        const fm = gameMaterial(flowers[i % flowers.length], { roughness: 0.75, emissive: flowers[i % flowers.length], emissiveIntensity: 0.12 });
        shadowMesh(pg, new THREE.CylinderGeometry(0.015, 0.02, 0.22, 4), gameMaterial(0x3f7a32, { roughness: 0.9 }), fxm, 0.55, (i % 2) * 0.09 - 0.045);
        shadowMesh(pg, new THREE.IcosahedronGeometry(0.085, 0), fm, fxm, 0.68 + (i % 2) * 0.05, (i % 2) * 0.09 - 0.045);
      }
      world.root.add(pg);
    }
  }
}

function chimneyTopForBuilding(
  building: { x: number; z: number; rotation: number; width?: number; depth?: number },
  forgeChimney: boolean,
): { x: number; y: number; z: number } {
  const w = building.width ?? 14;
  const d = building.depth ?? 12;
  const eaveY = 2.95 + 0.02;
  const roofH = 2.1;
  const chimneyX = forgeChimney ? -w * 0.28 : w * 0.28;
  const chimneyH = forgeChimney ? 2.0 : 1.6;
  const chimneyY = eaveY + roofH * 0.45;
  const chZ = -d * 0.16;
  const p = localToWorld(building.x, building.z, building.rotation, chimneyX, chZ);
  return { x: p.x, y: chimneyY + chimneyH * 1.24 + 0.11, z: p.z };
}

function buildChimneySmoke(world: WorldBuilderThis): void {
  const chimneys: FinalStoryChimney[] = [];
  const addChimney = (id: string, label: string, point: { x: number; y: number; z: number }, phase: number): void => {
    chimneys.push({
      id,
      label,
      x: point.x,
      y: point.y + 0.06,
      z: point.z,
      phase,
      rise: 3.15 + (chimneys.length % 2) * 0.35,
      driftX: 0.55,
      driftZ: 0.18,
    });
  };

  const tavern = VILLAGE_BUILDINGS.find((b) => b.id === 'tavern');
  if (tavern) addChimney('village-tavern', 'Village Tavern', chimneyTopForBuilding(tavern, false), 0.15);
  const forge = VILLAGE_BUILDINGS.find((b) => b.id === 'forge');
  if (forge) addChimney('blacksmith-armory', 'Blacksmith Armory', chimneyTopForBuilding(forge, true), 1.75);
  const inn = FACTION_BUILDINGS.find((b) => b.id === 'trailhead-inn');
  if (inn) addChimney('forest-wayfarer-inn', 'Forest Wayfarer Inn', chimneyTopForBuilding(inn, false), 2.9);

  // Sunvale Cottage stone chimney: the farmhouse/barn stack at Sunvale Homestead.
  const barn = SUNVALE.barn;
  const eaveY = 4.22;
  const roofRise = 1.95;
  const roofHalfSpan = 6.8 + 0.46;
  const barnLocalX = -roofHalfSpan * 0.34;
  const barnLocalZ = -2.6;
  const barnTopLocalY = eaveY + roofRise * 0.62 + 1.98 + 0.13;
  const barnPoint = localToWorld(barn.x, barn.z, barn.rotation, barnLocalX, barnLocalZ);
  addChimney(
    'sunvale-cottage',
    'Sunvale Cottage',
    { x: barnPoint.x, y: getTerrainHeight(barn.x, barn.z) + barnTopLocalY, z: barnPoint.z },
    4.1,
  );

  if (chimneys.length === 0) return;
  const puffsPerChimney = 9;
  const total = chimneys.length * puffsPerChimney;
  const smokeGeo = new THREE.IcosahedronGeometry(0.27, 1);
  smokeGeo.scale(1.0, 0.78, 1.0);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xd8d3c8,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    fog: true,
  });
  const mesh = new THREE.InstancedMesh(smokeGeo, smokeMat, total);
  mesh.name = 'ChimneySmokeWisps';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 6;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  world.globalProps.add(mesh);
  if (Array.isArray(world.gltfDynamicRoots)) world.gltfDynamicRoots.push(mesh);
  const dummy = new THREE.Object3D();
  // Prime matrices so the first frame renders puffs at the flue immediately.
  for (let ci = 0; ci < chimneys.length; ci++) {
    const c = chimneys[ci];
    for (let pi = 0; pi < puffsPerChimney; pi++) {
      const t = (pi + 0.5) / puffsPerChimney;
      dummy.position.set(c.x + Math.sin(ci + pi) * 0.12, c.y + t * c.rise, c.z + Math.cos(ci + pi) * 0.1);
      const scale = 0.02 + 0.95 * Math.sin(Math.PI * t);
      dummy.scale.setScalar(scale);
      dummy.rotation.set(0, ci + pi, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(ci * puffsPerChimney + pi, dummy.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  const state: ChimneySmokeState = { mesh, chimneys, dummy, puffsPerChimney };
  world.chimneySmoke = state;
}

/** Builds all final environmental storytelling props and registers motion. */
export function buildFinalStoryProps(this: WorldBuilderThis): void {
  const world = this;
  buildCrossroadsSignposts(world);
  buildPlazaLife(world);
  buildClothBanners(world);
  buildChimneySmoke(world);
}

/** Per-frame subtle motion: swinging shop signs, cloth banners and chimney smoke. */
export function updateFinalStoryMotion(this: WorldBuilderThis, time: number): void {
  const world = this;
  const shopSigns = (world.shopSignPivots as ShopSignEntry[] | undefined) ?? [];
  for (let i = 0; i < shopSigns.length; i++) {
    const entry = shopSigns[i];
    const phase = entry.phase;
    entry.pivot.rotation.z = Math.sin(time * 1.55 + phase) * 0.075 + Math.sin(time * 2.8 + phase * 1.7) * 0.018;
    entry.pivot.rotation.x = Math.sin(time * 1.15 + phase * 0.8) * 0.032;
  }

  const banners = (world.clothBanners as ClothBannerEntry[] | undefined) ?? [];
  for (let i = 0; i < banners.length; i++) {
    const entry = banners[i];
    entry.uniform.value = time;
    entry.pivot.rotation.z = entry.baseRotZ + Math.sin(time * 1.75 + entry.phase) * 0.065;
    entry.pivot.rotation.y = entry.baseRotY + Math.sin(time * 1.18 + entry.phase * 1.3) * 0.115;
  }

  const smoke = world.chimneySmoke as ChimneySmokeState | undefined;
  if (!smoke) return;
  const hidden = Boolean(world.activeDungeonId || world.activeRobot);
  smoke.mesh.visible = !hidden;
  if (hidden) return;
  const dummy = smoke.dummy;
  const puffs = smoke.puffsPerChimney;
  const instance = smoke.mesh;
  for (let ci = 0; ci < smoke.chimneys.length; ci++) {
    const c = smoke.chimneys[ci];
    for (let pi = 0; pi < puffs; pi++) {
      const speed = 0.145 + (pi % 3) * 0.018;
      let t = (time * speed + pi / puffs + c.phase) % 1;
      if (t < 0) t += 1;
      const curl = Math.sin(time * 0.85 + pi * 1.3 + c.phase) * 0.2 * t;
      dummy.position.set(
        c.x + curl + c.driftX * t,
        c.y + t * c.rise,
        c.z + Math.cos(time * 0.72 + pi * 1.1 + c.phase) * 0.14 * t + c.driftZ * t,
      );
      const scale = 0.02 + 0.98 * Math.sin(Math.PI * t);
      dummy.scale.setScalar(scale);
      dummy.rotation.set(0, time * 0.35 + pi + c.phase, 0);
      dummy.updateMatrix();
      instance.setMatrixAt(ci * puffs + pi, dummy.matrix);
    }
  }
  instance.instanceMatrix.needsUpdate = true;
}
