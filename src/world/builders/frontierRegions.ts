import * as THREE from 'three';
import {
  FRONTIER_CHICKEN_PEN,
  FRONTIER_COW_PASTURE,
  HIGHLAND_TERRACES,
  MISTSHORE_CAMPFIRE,
  MISTSHORE_PIER,
  STARFALL_SANCTUARY,
} from '../../game/config';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import { getTerrainHeight } from '../terrain';
import { buildCampfirePrefab } from './campfirePrefab';
import { addAssetPropMesh, addKaykitFenceRun, addKaykitModelMesh } from './assetPropKit';
import type { WorldBuilderThis } from './context';

interface FrontierAnimal {
  group: THREE.Group;
  kind: 'chicken' | 'cow';
  baseX: number;
  baseZ: number;
  baseY: number;
  baseRot: number;
  phase: number;
  range: number;
}

const frontierAnimals: FrontierAnimal[] = [];

function addCollider(world: WorldBuilderThis, x: number, z: number, radius: number, tag: string): void {
  world.colliders.push({ x, z, radius, tag });
}

function addSegmentCollider(world: WorldBuilderThis, x: number, z: number, x2: number, z2: number, radius: number, tag: string): void {
  world.colliders.push({ x, z, x2, z2, radius, tag });
}

/** Ancient carved stone circle, glowing astral obelisk and sanctuary paving. */
function buildStarfallSanctuary(world: WorldBuilderThis): void {
  const baseY = getTerrainHeight(STARFALL_SANCTUARY.x, STARFALL_SANCTUARY.z);
  const group = new THREE.Group();
  group.name = 'StarfallSanctuary';
  group.position.set(STARFALL_SANCTUARY.x, baseY, STARFALL_SANCTUARY.z);
  world.root.add(group);

  const stone = world.shared.stoneMats;
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xc4b5fd,
    emissive: 0x8b5cf6,
    emissiveIntensity: 1.25,
    roughness: 0.35,
    metalness: 0.25,
  });
  const astralMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x7c3aed,
    emissiveIntensity: 1.6,
    roughness: 0.22,
    metalness: 0.3,
  });

  // Paved astral dais with concentric glowing rune ring.
  const dais = shadowMesh(group, new THREE.CylinderGeometry(3.3, 3.55, 0.18, 20), world.shared.floorSanctuary, 0, 0.09, 0);
  dais.receiveShadow = true;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.55, 32),
    new THREE.MeshBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.72, side: THREE.DoubleSide, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.2;
  group.add(ring);

  // Central carved astral obelisk with glowing crystal cap.
  shadowMesh(group, new THREE.BoxGeometry(1.45, 0.32, 1.45), stone[2], 0, 0.34, 0);
  shadowMesh(group, new THREE.BoxGeometry(1.05, 2.0, 1.05), stone[0], 0, 1.42, 0);
  const shaft = shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.62, 2.3, 4), stone[0], 0, 3.42, 0);
  shaft.rotation.y = Math.PI / 4;
  const cap = shadowMesh(group, new THREE.OctahedronGeometry(0.48, 0), astralMat, 0, 4.95, 0);
  cap.scale.set(0.85, 1.5, 0.85);
  cap.name = 'StarfallObeliskCrystal';
  world.gltfDynamicRoots?.push(cap);
  // Vertical astral rune strips on the obelisk faces.
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const rune = shadowMesh(group, new THREE.BoxGeometry(0.12, 1.35, 0.04), runeMat, Math.sin(a) * 0.54, 1.5, Math.cos(a) * 0.54);
    rune.rotation.y = a;
  }
  addCollider(world, STARFALL_SANCTUARY.x, STARFALL_SANCTUARY.z, 1.05, 'starfall-obelisk');

  // Eight carved monoliths surrounding the dais.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.22;
    const radius = 7.1 + (i % 2) * 0.3;
    const px = Math.cos(a) * radius;
    const pz = Math.sin(a) * radius;
    const height = i % 2 === 0 ? 2.5 : 2.05;
    // Sculpted KayKit stone pillar monolith (granite palette, grounded).
    const pillar = addAssetPropMesh(group, 'stonePillar', px, 0, pz, -a + Math.PI / 2, height / 2.35);
    pillar.rotation.z = (i % 3 - 1) * 0.035;
    const post = pillar;
    // Glowing carved rune inset facing the dais.
    const rune = shadowMesh(
      group,
      new THREE.BoxGeometry(0.28, 0.62, 0.05),
      runeMat,
      px - Math.cos(a) * 0.31,
      height * 0.58,
      pz - Math.sin(a) * 0.31,
    );
    rune.rotation.y = post.rotation.y;
    addCollider(world, STARFALL_SANCTUARY.x + px, STARFALL_SANCTUARY.z + pz, 0.52, 'starfall-monolith');
  }

  // Stone waymarker bench beside the trail spur.
  const bench = shadowMesh(group, new THREE.BoxGeometry(2.2, 0.22, 0.62), stone[1], 4.2, 0.48, 1.8);
  bench.rotation.y = -0.5;
  shadowMesh(group, new THREE.BoxGeometry(0.3, 0.44, 0.5), stone[2], 3.5, 0.22, 1.45);
  shadowMesh(group, new THREE.BoxGeometry(0.3, 0.44, 0.5), stone[2], 4.9, 0.22, 2.15);
  addCollider(world, STARFALL_SANCTUARY.x + 4.2, STARFALL_SANCTUARY.z + 1.8, 0.8, 'starfall-bench');
}

/** Pike's beach campfire, stacked fish barrels and drying rack. */
function buildMistshoreCamp(world: WorldBuilderThis): void {
  const cf = MISTSHORE_CAMPFIRE;
  buildCampfirePrefab(world, cf.x, cf.z, { seed: 2.4, name: 'PikesBeachCampfire' });
  addCollider(world, cf.x, cf.z, 0.72, 'pike-campfire');

  const group = new THREE.Group();
  group.name = 'MistshoreCampDressing';
  group.position.set(0, getTerrainHeight(cf.x, cf.z), 0);
  world.root.add(group);
  const plank = world.shared.plankMats;
  const barrelMat = world.shared.barrelMat;
  const barrelBand = world.shared.metalDarkMat;
  const fishMat = gameMaterial(0xc9d6df, { roughness: 0.45, metalness: 0.3 });

  const barrelSpots: Array<[number, number, number]> = [
    [MISTSHORE_PIER.x - 5.4, 0, MISTSHORE_PIER.z - 2.6],
    [MISTSHORE_PIER.x - 4.4, 0, MISTSHORE_PIER.z - 3.1],
    [MISTSHORE_PIER.x - 5.0, 0.96, MISTSHORE_PIER.z - 2.85],
    [MISTSHORE_PIER.x - 2.2, 0, MISTSHORE_PIER.z + 3.6],
  ];
  void barrelMat;
  void barrelBand;
  for (const [bx, by, bz] of barrelSpots) {
    addAssetPropMesh(group, 'barrel', bx, by, bz, 0.2 + bx * 0.3, 1.0);
  }
  addCollider(world, MISTSHORE_PIER.x - 4.9, MISTSHORE_PIER.z - 2.85, 0.95, 'mistshore-barrels');

  // Wooden fish-drying rack beside the footpath.
  const rackX = cf.x - 3.2;
  const rackZ = cf.z + 2.6;
  for (const side of [-0.9, 0.9]) {
    shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 1.7, 6), plank[1], rackX + side, 0.85, rackZ);
  }
  // KayKit log crossbar across the two rack posts.
  addAssetPropMesh(group, 'log', rackX, 1.54, rackZ, Math.PI / 2, 2.7);
  void plank;
  for (let i = 0; i < 5; i++) {
    const fx = rackX - 0.8 + i * 0.4;
    const fish = shadowMesh(group, new THREE.ConeGeometry(0.09, 0.55, 6), fishMat, fx, 1.28, rackZ);
    fish.rotation.y = Math.PI / 2;
    fish.rotation.z = 0.08 * (i - 2);
  }
  addCollider(world, rackX, rackZ, 0.75, 'mistshore-rack');

  // Stacked driftwood and a mended net pile.
  const crate = new THREE.Group();
  crate.position.set(MISTSHORE_PIER.x - 3.6, 0, MISTSHORE_PIER.z + 2.0);
  group.add(crate);
  addAssetPropMesh(crate, 'crate', 0, 0, 0, 0.18, 1.05);
  addCollider(world, MISTSHORE_PIER.x - 3.6, MISTSHORE_PIER.z + 2.0, 0.62, 'mistshore-crate');
}

/** Small fenced 4x4 coastal chicken pen with coop, trough and 4 chickens. */
function buildChickenPen(world: WorldBuilderThis): void {
  const pen = FRONTIER_CHICKEN_PEN;
  const baseY = getTerrainHeight(pen.x, pen.z);
  const group = new THREE.Group();
  group.name = 'FrontierChickenPen';
  group.position.set(pen.x, baseY, pen.z);
  world.root.add(group);
  const plank = world.shared.plankMats;
  const rail = gameMaterial(0x8a5d36, { roughness: 0.88 });
  const postMat = gameMaterial(0x6b4528, { roughness: 0.9 });
  const w = pen.halfW;
  const d = pen.halfD;

  const addRail = (ax: number, az: number, bx: number, bz: number): void => {
    // Asset-First: loaded KayKit wooden fence GLB panels; fallback only if missing.
    addSegmentCollider(world, pen.x + ax, pen.z + az, pen.x + bx, pen.z + bz, 0.16, 'chicken-pen-fence');
    if (addKaykitFenceRun(group, ax, az, bx, bz, 1.05, 'FrontierChickenFence')) return;
    const len = Math.hypot(bx - ax, bz - az);
    const midX = (ax + bx) / 2;
    const midZ = (az + bz) / 2;
    const angle = Math.atan2(bz - az, bx - ax);
    for (const y of [0.38, 0.76]) {
      const r = shadowMesh(group, new THREE.BoxGeometry(len, 0.1, 0.08), rail, midX, y, midZ);
      r.rotation.y = -angle;
    }
  };
  // North and south fences, west fence and east fence with a 1.1-unit gate opening.
  addRail(-w, -d, w, -d);
  addRail(-w, d, w, d);
  addRail(-w, -d, -w, d);
  addRail(w, -d, w, -0.6);
  addRail(w, 0.6, w, d);
  void postMat;
  void rail;

  // Cozy wooden coop on the west side of the pen.
  const coop = new THREE.Group();
  coop.position.set(-1.05, 0, -0.25);
  group.add(coop);
  const coopShell = addKaykitModelMesh(coop, 'prop.kaykitHomeB', 2.35, 0, 0, 0, 0, 'KaykitChickenCoop');
  if (!coopShell) {
    shadowMesh(coop, new THREE.BoxGeometry(1.55, 1.15, 1.35), plank[1], 0, 0.58, 0);
    shadowMesh(coop, new THREE.BoxGeometry(1.72, 0.14, 1.5), gameMaterial(0x9c3f2c, { roughness: 0.85 }), 0, 1.3, 0);
    const roof = shadowMesh(coop, new THREE.ConeGeometry(1.14, 0.55, 4), gameMaterial(0x8f3826, { roughness: 0.86 }), 0, 1.62, 0);
    roof.rotation.y = Math.PI / 4;
  }
  shadowMesh(coop, new THREE.BoxGeometry(0.62, 0.06, 0.42), plank[2], 0.42, 0.08, 0.9).rotation.x = 0.32;
  addCollider(world, pen.x - 1.05, pen.z - 0.25, 0.92, 'chicken-coop');

  // KayKit wooden feeding trough along the south side.
  addAssetPropMesh(group, 'woodTrough', 0.7, 0, 1.35, 0, 0.72);
  shadowMesh(group, new THREE.BoxGeometry(0.8, 0.07, 0.2), gameMaterial(0xc9a353, { roughness: 0.95 }), 0.7, 0.4, 1.35);
  addCollider(world, pen.x + 0.7, pen.z + 1.35, 0.48, 'chicken-trough');

  // 4 white/brown chickens.
  const spots: Array<[number, number, number]> = [
    [0.45, 0.4, 0xf5f0e2],
    [1.15, -0.65, 0xb9783e],
    [0.15, -1.05, 0xf2ead8],
    [0.95, 1.0, 0x9c6234],
  ];
  spots.forEach(([lx, lz, color], i) => {
    const chicken = buildChicken(color, i);
    const wx = pen.x + lx;
    const wz = pen.z + lz;
    const y = getTerrainHeight(wx, wz);
    chicken.position.set(wx, y, wz);
    world.root.add(chicken);
    world.gltfDynamicRoots?.push(chicken);
    frontierAnimals.push({
      group: chicken,
      kind: 'chicken',
      baseX: wx,
      baseZ: wz,
      baseY: y,
      baseRot: chicken.rotation.y,
      phase: i * 1.7,
      range: 0.42,
    });
  });
}

function buildChicken(color: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'FrontierChicken';
  g.rotation.y = seed * 1.3;
  const bodyMat = gameMaterial(color, { roughness: 0.88 });
  const redMat = gameMaterial(0xd6322b, { roughness: 0.7 });
  const beakMat = gameMaterial(0xf2b33d, { roughness: 0.65 });
  const body = shadowMesh(g, new THREE.SphereGeometry(0.24, 9, 8), bodyMat, 0, 0.34, 0);
  body.scale.set(1, 0.88, 1.22);
  const head = shadowMesh(g, new THREE.SphereGeometry(0.14, 8, 7), bodyMat, 0, 0.56, 0.2);
  shadowMesh(g, new THREE.BoxGeometry(0.05, 0.1, 0.12), redMat, 0, 0.69, 0.18);
  const beak = shadowMesh(g, new THREE.ConeGeometry(0.055, 0.16, 5), beakMat, 0, 0.55, 0.36);
  beak.rotation.x = Math.PI / 2;
  shadowMesh(g, new THREE.BoxGeometry(0.07, 0.12, 0.2), bodyMat, 0, 0.38, -0.27).rotation.x = -0.5;
  for (const side of [-0.08, 0.08]) {
    shadowMesh(g, new THREE.CylinderGeometry(0.02, 0.018, 0.2, 4), beakMat, side, 0.1, 0);
  }
  return g;
}

/**
 * Clean meadow cow pasture: complete warm cedar-oak (#8b5a2b) rectangular fence
 * with one open front gate facing the dirt road, plus water troughs and golden
 * hay bales. The 5 real attackable cows are spawned by LivestockHerd.
 */
function buildCowPasture(world: WorldBuilderThis): void {
  const past = FRONTIER_COW_PASTURE;
  const baseY = getTerrainHeight(past.x, past.z);
  const group = new THREE.Group();
  group.name = 'MeadowCowPasture';
  group.position.set(past.x, baseY, past.z);
  world.root.add(group);
  const cedarOak = gameMaterial(0x8b5a2b, { roughness: 0.88 });

  // Warm cedar-oak fence run built from posts and two rails.
  const addOakFence = (ax: number, az: number, bx: number, bz: number, name: string): void => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.25) return;
    const angle = Math.atan2(bz - az, bx - ax);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const panels = Math.max(1, Math.round(len / 2.0));
    for (let i = 0; i <= panels; i++) {
      const t = i / panels;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      const post = shadowMesh(group, new THREE.BoxGeometry(0.18, 1.06, 0.18), cedarOak, px, 0.53, pz);
      if (i === 0 || i === panels) post.name = `${name}-EndPost`;
    }
    for (const y of [0.38, 0.78]) {
      const rail = shadowMesh(group, new THREE.BoxGeometry(Math.max(0.2, len - 0.06), 0.13, 0.1), cedarOak, mx, y, mz);
      rail.rotation.y = -angle;
      rail.name = `${name}-Rail`;
    }
    addSegmentCollider(world, past.x + ax, past.z + az, past.x + bx, past.z + bz, 0.2, 'meadow-fence');
  };

  // Complete rectangular enclosure (8.4 x 6.4 half-extents) with a single
  // open 3.5-unit front entrance centered on the north side toward the road.
  const w = 8.4;
  const d = 6.4;
  const gateHalf = 1.75;
  addOakFence(-w, -d, -gateHalf, -d, 'MeadowFenceNorthWest');
  addOakFence(gateHalf, -d, w, -d, 'MeadowFenceNorthEast');
  addOakFence(-w, d, w, d, 'MeadowFenceSouth');
  addOakFence(-w, -d, -w, d, 'MeadowFenceWest');
  addOakFence(w, -d, w, d, 'MeadowFenceEast');
  for (const gx of [-gateHalf, gateHalf]) {
    shadowMesh(group, new THREE.BoxGeometry(0.28, 1.34, 0.28), cedarOak, gx, 0.67, -d);
    addCollider(world, past.x + gx, past.z - d, 0.28, 'meadow-gatepost');
  }

  // Clean interior: only golden hay bales and wooden water troughs (no cottage).
  for (const [hx, hz, rot] of [[-6.2, -4.6, 0.2], [-5.2, -5.0, -0.3], [6.1, -4.9, 0.4]] as const) {
    addAssetPropMesh(group, 'hayRound', hx, 0, hz, rot, 0.62);
    addCollider(world, past.x + hx, past.z + hz, 0.55, 'meadow-hay');
  }
  // KayKit sculpted wooden water trough with blue water surface.
  addAssetPropMesh(group, 'woodTrough', 3.2, 0, 2.0, 0, 1.0);
  shadowMesh(group, new THREE.BoxGeometry(1.5, 0.05, 0.34), gameMaterial(0x3a8fb7, { roughness: 0.25, metalness: 0.1 }), 3.2, 0.49, 2.0);
  addCollider(world, past.x + 3.2, past.z + 2.0, 0.95, 'meadow-trough');
  // Low open KayKit trough/hay feeder near the pasture centre.
  addAssetPropMesh(group, 'woodTrough', 1.0, 0, -3.6, 0, 0.95);
  addAssetPropMesh(group, 'hayRect', 1.0, 0.04, -3.6, 0, 0.72);
  addCollider(world, past.x + 1.0, past.z - 3.6, 0.9, 'meadow-feeder');
}

/** Highland prospecting camp: canvas supply tent, crates and Iron Bank Deposit Chest. */
function buildHighlandCamp(world: WorldBuilderThis): void {
  const camp = HIGHLAND_TERRACES;
  const baseY = getTerrainHeight(camp.x, camp.z);
  const group = new THREE.Group();
  group.name = 'HighlandProspectorCamp';
  group.position.set(camp.x, baseY, camp.z);
  world.root.add(group);
  const plank = world.shared.plankMats;
  const canvas = gameMaterial(0xcbb58a, { roughness: 0.94 });
  const canvasShade = gameMaterial(0xa1865e, { roughness: 0.95 });
  const iron = world.shared.metalDarkMat;
  const gold = gameMaterial(0xf2c65c, { roughness: 0.32, metalness: 0.62, emissive: 0x6e4a10, emissiveIntensity: 0.32 });

  // Sculpted KayKit canvas supply tent on the west side of camp.
  const tentShell = addKaykitModelMesh(group, 'prop.kaykitTent', 2.45, -2.6, 0, -3.6, 0.25, 'HighlandKaykitTent');
  if (!tentShell) {
    const tent = new THREE.Group();
    tent.position.set(-2.6, 0, -3.6);
    tent.rotation.y = 0.25;
    group.add(tent);
    for (const side of [-1, 1]) {
      const panel = shadowMesh(tent, new THREE.BoxGeometry(0.1, 2.25, 3.0), side > 0 ? canvas : canvasShade, side * 0.92, 1.05, 0);
      panel.rotation.z = side * -0.62;
    }
    shadowMesh(tent, new THREE.BoxGeometry(2.5, 0.1, 3.1), world.shared.stoneMats[1], 0, 0.05, 0);
    for (const sz of [-1.45, 1.45]) shadowMesh(tent, new THREE.CylinderGeometry(0.06, 0.07, 2.35, 6), plank[1], 0, 1.15, sz);
    shadowMesh(tent, new THREE.BoxGeometry(0.1, 0.1, 3.2), plank[0], 0, 2.18, 0);
  }
  void canvas;
  void canvasShade;
  addCollider(world, camp.x - 2.6, camp.z - 3.6, 1.45, 'highland-tent');

  // KayKit crates of ore samples beside the tent.
  const crateSpots: Array<[number, number, number]> = [[-0.6, 0.72, -3.9], [-1.5, 0.72, -3.1], [2.8, 0.72, 2.6]];
  for (const [cx, cy, cz] of crateSpots) {
    addAssetPropMesh(group, 'crate', cx, 0, cz, cx * 0.7, 1.0);
    // Ore chunks peeking above the crate rim.
    shadowMesh(group, new THREE.DodecahedronGeometry(0.18, 0), gameMaterial(0x3b82f6, { roughness: 0.35, metalness: 0.4, emissive: 0x1d4ed8, emissiveIntensity: 0.25 }), cx - 0.15, cy + 0.14, cz);
    shadowMesh(group, new THREE.DodecahedronGeometry(0.15, 0), gameMaterial(0x94a3b8, { roughness: 0.5, metalness: 0.45 }), cx + 0.18, cy + 0.12, cz + 0.1);
  }
  addCollider(world, camp.x - 1.0, camp.z - 3.5, 1.0, 'highland-crates');

  // Iron Bank Deposit Chest (station id iron_bank_chest at camp +2,0).
  const chest = new THREE.Group();
  chest.name = 'IronBankDepositChest';
  chest.position.set(2.0, 0, 0);
  group.add(chest);
  shadowMesh(chest, new THREE.BoxGeometry(1.55, 0.18, 0.95), world.shared.stoneMats[2], 0, 0.09, 0);
  shadowMesh(chest, new THREE.BoxGeometry(1.4, 0.78, 0.82), plank[1], 0, 0.55, 0);
  shadowMesh(chest, new THREE.BoxGeometry(1.46, 0.22, 0.88), plank[2], 0, 0.97, 0);
  for (const sx of [-0.62, 0.62]) {
    shadowMesh(chest, new THREE.BoxGeometry(0.14, 0.9, 0.88), iron, sx, 0.56, 0);
  }
  shadowMesh(chest, new THREE.BoxGeometry(1.44, 0.12, 0.86), iron, 0, 0.64, 0);
  const lock = shadowMesh(chest, new THREE.BoxGeometry(0.26, 0.28, 0.1), gold, 0, 0.72, 0.44);
  lock.name = 'IronBankChestLock';
  shadowMesh(chest, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 10), gold, 0, 0.98, 0.45).rotation.x = Math.PI / 2;
  // Sculpted KayKit directional signpost beside the deposit chest.
  addAssetPropMesh(chest, 'signpost', -1.15, 0, -0.1, 0.2, 0.82);
  addCollider(world, camp.x + 2.0, camp.z, 0.96, 'iron-bank-chest');
}

/** Builds all three frontier regions' scenic landmarks, camps and livestock. */
export function buildFrontierRegions(this: WorldBuilderThis): void {
  frontierAnimals.length = 0;
  buildStarfallSanctuary(this);
  buildMistshoreCamp(this);
  buildChickenPen(this);
  buildCowPasture(this);
  buildHighlandCamp(this);
}

/** Gentle idle animation for the frontier chickens (peck/hop) and grazing cows. */
export function updateFrontierLivestock(time: number): void {
  if (frontierAnimals.length === 0) return;
  for (const animal of frontierAnimals) {
    const t = time + animal.phase;
    if (animal.kind === 'chicken') {
      const peck = Math.max(0, Math.sin(t * 1.7));
      animal.group.position.set(
        animal.baseX + Math.sin(t * 0.6) * animal.range,
        animal.baseY + Math.max(0, Math.sin(t * 3.4)) * 0.025,
        animal.baseZ + Math.cos(t * 0.5) * animal.range,
      );
      animal.group.rotation.y = animal.baseRot + Math.sin(t * 0.45) * 0.7;
      const head = animal.group.children[1];
      if (head) head.position.y = 0.56 - peck * 0.2;
    }
  }
}
