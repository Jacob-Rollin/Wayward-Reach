import * as THREE from 'three';
import {
  CAMPFIRE,
  STATION_BY_ID,
  STATIONS,
  VILLAGE_CENTER,
  type BuildingDef,
} from '../../game/config';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import { FLOOR_Y, ROAD_Y, WATER_Y } from '../groundLayers';
import type { WorldBuilderThis } from './context';

let sparkGeometry: THREE.OctahedronGeometry | null = null;
let sparkMaterial: THREE.MeshBasicMaterial | null = null;

/** Registers a cheap instanced spark fountain (animated in World.update). */
function addSparkSource(
  world: WorldBuilderThis,
  originX: number,
  originY: number,
  originZ: number,
  count = 18,
  spread = 0.42,
  height = 2.5,
  speed = 0.8,
  seed = 0.7,
): void {
  if (!sparkGeometry) sparkGeometry = new THREE.OctahedronGeometry(0.04, 0);
  if (!sparkMaterial) {
    sparkMaterial = new THREE.MeshBasicMaterial({
      color: 0xffc46a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
  }
  const SPARK_CAPACITY = 64;
  if (!world.sparkMesh) {
    const mesh = new THREE.InstancedMesh(sparkGeometry, sparkMaterial, SPARK_CAPACITY);
    mesh.name = 'FireSparks';
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < SPARK_CAPACITY; i++) mesh.setMatrixAt(i, zero);
    mesh.instanceMatrix.needsUpdate = true;
    world.globalProps.add(mesh);
    world.sparkMesh = mesh;
    world.sparkOffset = 0;
  }
  const offset = world.sparkOffset;
  world.sparkOffset += count;
  world.sparkSources.push({ mesh: world.sparkMesh, offset, active: false, originX, originY, originZ, count, seed, spread, height, speed });
}

/** Stacked split firewood logs with pale cut ends, built from the wood texture. */
function addFirewoodStack(
  world: WorldBuilderThis,
  group: THREE.Group,
  x: number,
  z: number,
  rotY = 0,
): void {
  const stack = new THREE.Group();
  stack.position.set(x, 0, z);
  stack.rotation.y = rotY;
  group.add(stack);
  const rows: Array<[number, number, number]> = [
    [-0.19, 0, 0], [0, 0, 0], [0.19, 0, 0],
    [-0.095, 1, 0.01], [0.095, 1, -0.01],
    [0, 2, 0.02],
  ];
  const logGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.82, 7);
  const capGeo = new THREE.CylinderGeometry(0.076, 0.076, 0.02, 7);
  for (const [ox, row, extra] of rows) {
    const y = 0.11 + row * 0.17;
    const zOff = extra * (row % 2 ? -1 : 1);
    const log = shadowMesh(
      stack,
      logGeo,
      row % 2 === 0 ? world.shared.logMat : world.shared.barkDark,
      0,
      y,
      ox + zOff,
    );
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (row % 2 ? 1 : -1) * 0.05;
    for (const sx of [-1, 1]) {
      const cap = shadowMesh(stack, capGeo, world.shared.stumpTopMat, sx * 0.415, y, ox + zOff);
      cap.rotation.z = Math.PI / 2;
      cap.receiveShadow = true;
    }
  }
}

/** Builds a two-slope pitched roof with overhangs. Ridge runs along Z. */
function addGableRoof(
  this: WorldBuilderThis,
  group: THREE.Group,
  eaveY: number,
  wallW: number,
  wallD: number,
  roofH: number,
  overhang: number,
  roofMat: THREE.Material,
  trimMat: THREE.Material,
  gableMat?: THREE.Material,
): void {
  const halfSpan = wallW / 2 + overhang;
  const depth = wallD + overhang * 2;
  const angle = Math.atan2(roofH, halfSpan);
  const slabLen = Math.hypot(halfSpan, roofH) + 0.14;
  for (const side of [-1, 1]) {
    const slab = shadowMesh(group, new THREE.BoxGeometry(slabLen, 0.2, depth), roofMat, side * (halfSpan / 2), eaveY + roofH / 2, 0);
    slab.rotation.z = -side * angle;
    slab.receiveShadow = true;
    // Raised fascia board along the outer eave edge.
    const ex = side * halfSpan;
    const ey = eaveY - 0.02;
    const fascia = shadowMesh(group, new THREE.BoxGeometry(0.13, 0.2, depth + 0.06), trimMat, ex, ey, 0);
    fascia.rotation.z = -side * angle;
  }
  const ridge = shadowMesh(group, new THREE.BoxGeometry(0.22, 0.2, depth + 0.12), trimMat, 0, eaveY + roofH + 0.04, 0);
  ridge.receiveShadow = true;
  // Triangular gable infill on both ends.
  const gw = wallW / 2;
  const gh = roofH - 0.08;
  for (const face of [1, -1]) {
    const z = face * (wallD / 2 - 0.24);
    const geom = new THREE.BufferGeometry();
    const verts = face === 1
      ? [-gw, eaveY, z, gw, eaveY, z, 0, eaveY + gh, z]
      : [gw, eaveY, z, -gw, eaveY, z, 0, eaveY + gh, z];
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geom.computeVertexNormals();
    const tri = new THREE.Mesh(geom, gableMat ?? trimMat);
    tri.castShadow = false;
    tri.receiveShadow = true;
    group.add(tri);
    // Collar beam and king post in the gable.
    shadowMesh(group, new THREE.BoxGeometry(wallW * 0.62, 0.15, 0.12), trimMat, 0, eaveY + roofH * 0.42, z + face * 0.06);
    shadowMesh(group, new THREE.BoxGeometry(0.14, roofH * 0.52, 0.12), trimMat, 0, eaveY + roofH * 0.68, z + face * 0.06);
  }
}

/** Small hanging sign board with an iron bracket arm above a doorway. */
function addShopSign(
  this: WorldBuilderThis,
  group: THREE.Group,
  x: number,
  wallFrontZ: number,
  boardMat: THREE.Material,
  trimMat: THREE.Material,
): { board: THREE.Mesh; y: number; z: number } {
  const z = wallFrontZ + 0.78;
  shadowMesh(group, new THREE.BoxGeometry(0.1, 0.1, 1.05), trimMat, x, 3.16, wallFrontZ + 0.34);
  shadowMesh(group, new THREE.BoxGeometry(0.07, 0.14, 0.07), trimMat, x, 3.09, z);
  const board = shadowMesh(group, new THREE.BoxGeometry(0.86, 0.66, 0.1), boardMat, x, 2.74, z);
  // Frame lip around the board.
  shadowMesh(group, new THREE.BoxGeometry(0.94, 0.08, 0.12), trimMat, x, 3.06, z);
  shadowMesh(group, new THREE.BoxGeometry(0.94, 0.08, 0.12), trimMat, x, 2.42, z);
  return { board, y: 2.74, z };
}

/** Adds a distinct shop emblem on the front face of a hanging sign. */
function addSignEmblem(
  this: WorldBuilderThis,
  group: THREE.Group,
  kind: 'anvil' | 'mug' | 'coin' | 'bow',
  x: number,
  y: number,
  z: number,
): void {
  const fz = z + 0.075;
  if (kind === 'anvil') {
    const iron = gameMaterial(0x4b5057, { roughness: 0.42, metalness: 0.7 });
    const edge = gameMaterial(0xb9c2c9, { roughness: 0.3, metalness: 0.8 });
    shadowMesh(group, new THREE.BoxGeometry(0.36, 0.1, 0.09), iron, x, y - 0.15, fz);
    shadowMesh(group, new THREE.BoxGeometry(0.2, 0.13, 0.09), iron, x, y - 0.04, fz);
    shadowMesh(group, new THREE.BoxGeometry(0.46, 0.13, 0.1), edge, x, y + 0.09, fz);
    const horn = shadowMesh(group, new THREE.ConeGeometry(0.08, 0.26, 5), edge, x + 0.32, y + 0.09, fz);
    horn.rotation.z = -Math.PI / 2;
    shadowMesh(group, new THREE.BoxGeometry(0.14, 0.04, 0.11), this.shared.glowOrange, x, y + 0.165, fz);
  } else if (kind === 'mug') {
    const amber = gameMaterial(0xc98a36, { roughness: 0.45, metalness: 0.1 });
    const foam = gameMaterial(0xfff3d9, { roughness: 0.85 });
    const band = gameMaterial(0x6d6f72, { roughness: 0.4, metalness: 0.55 });
    shadowMesh(group, new THREE.BoxGeometry(0.27, 0.3, 0.1), amber, x - 0.03, y - 0.02, fz);
    shadowMesh(group, new THREE.BoxGeometry(0.32, 0.1, 0.12), foam, x - 0.03, y + 0.18, fz);
    shadowMesh(group, new THREE.BoxGeometry(0.33, 0.05, 0.12), band, x - 0.03, y + 0.02, fz);
    shadowMesh(group, new THREE.BoxGeometry(0.33, 0.05, 0.12), band, x - 0.03, y - 0.1, fz);
    const handle = shadowMesh(group, new THREE.TorusGeometry(0.11, 0.035, 5, 9, Math.PI), amber, x + 0.14, y - 0.02, fz);
    handle.rotation.z = -Math.PI / 2;
  } else if (kind === 'coin') {
    const gold = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62, emissive: 0x6e4a10, emissiveIntensity: 0.32 });
    const bright = gameMaterial(0xffe8a6, { roughness: 0.28, metalness: 0.7, emissive: 0x9a6a16, emissiveIntensity: 0.4 });
    const disc = shadowMesh(group, new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), gold, x, y, fz);
    disc.rotation.x = Math.PI / 2;
    const inner = shadowMesh(group, new THREE.CylinderGeometry(0.125, 0.125, 0.095, 8), bright, x, y, fz + 0.005);
    inner.rotation.x = Math.PI / 2;
    shadowMesh(group, new THREE.BoxGeometry(0.045, 0.17, 0.11), gold, x, y, fz + 0.008);
    shadowMesh(group, new THREE.BoxGeometry(0.17, 0.045, 0.11), gold, x, y, fz + 0.008);
  } else {
    const wood = gameMaterial(0x9a6b3f, { roughness: 0.85 });
    const stringMat = gameMaterial(0xf2ead6, { roughness: 0.75 });
    const arc = shadowMesh(group, new THREE.TorusGeometry(0.2, 0.035, 5, 14, Math.PI), wood, x, y + 0.02, fz);
    arc.rotation.z = Math.PI / 2;
    arc.scale.set(0.72, 1, 1);
    const sx = x;
    const topY = y + 0.02;
    const chord = 0.4;
    const half = Math.sqrt(Math.max(0.01, chord * chord - (chord * 0.5) ** 2)) * 0.5;
    const wrap = shadowMesh(group, new THREE.BoxGeometry(0.045, chord * 0.6, 0.06), wood, sx + 0.04, topY, fz + 0.01);
    wrap.rotation.z = -0.32;
    shadowMesh(group, new THREE.BoxGeometry(0.035, chord, 0.05), stringMat, x - half * 0.45, topY, fz + 0.005).rotation.z = 0.5;
    // Arrow across the bow.
    shadowMesh(group, new THREE.BoxGeometry(0.42, 0.035, 0.055), stringMat, x + 0.02, y - 0.13, fz + 0.02);
    const tip = shadowMesh(group, new THREE.ConeGeometry(0.055, 0.13, 4), gameMaterial(0xcfd6da, { roughness: 0.35, metalness: 0.6 }), x + 0.25, y - 0.13, fz + 0.02);
    tip.rotation.z = -Math.PI / 2;
    shadowMesh(group, new THREE.BoxGeometry(0.08, 0.11, 0.05), gameMaterial(0xd85a3c, { roughness: 0.85 }), x - 0.14, y - 0.13, fz + 0.02);
  }
}

export function buildCampfire(this: WorldBuilderThis): void {
  const group = new THREE.Group();
  group.name = 'VillageCampfire';
  group.position.set(CAMPFIRE.x, 0, CAMPFIRE.z);
  this.root.add(group);

  const stones = [gameMaterial(0x6e777c, { roughness: 0.98 }), gameMaterial(0x5b656b, { roughness: 0.98 }), gameMaterial(0x858a83, { roughness: 0.98 })];
  const stoneGeo = new THREE.DodecahedronGeometry(0.28, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.2;
    const stone = shadowMesh(group, stoneGeo, stones[i % stones.length], Math.cos(a) * 1.14, 0.16, Math.sin(a) * 1.14);
    stone.scale.set(1.0 + (i % 3) * 0.1, 0.78 + (i % 2) * 0.14, 1.12);
    stone.rotation.set(0.2 * i, a * 1.4, 0.13 * i);
  }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.92, 14), new THREE.MeshLambertMaterial({ color: 0x2c2725, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5 }));
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = ROAD_Y + 0.006;
  ash.receiveShadow = true;
  group.add(ash);
  const emberBed = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 11),
    new THREE.MeshLambertMaterial({ color: 0xff7d2e, emissive: 0xff4b12, emissiveIntensity: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -7 }),
  );
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.y = ROAD_Y + 0.012;
  group.add(emberBed);

  const logGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.25, 6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.35;
    const log = shadowMesh(group, logGeo, i % 2 === 0 ? this.shared.logMat : gameMaterial(0x392a23, { roughness: 1 }), 0, 0.46, 0);
    log.position.x = Math.cos(a) * 0.28;
    log.position.z = Math.sin(a) * 0.28;
    log.rotation.z = 0.55;
    log.rotation.y = a + 0.4;
  }

  this.flameGroup.position.y = 0.4;
  group.add(this.flameGroup);
  const flameSpecs = [
    { color: 0xff8a34, x: 0, y: 0.62, z: 0, r: 0.46, h: 1.55, segments: 5, phase: 0 },
  ];
  for (const spec of flameSpecs) {
    const material = new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.93, toneMapped: false, fog: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(spec.r, spec.h, spec.segments), material);
    flame.position.set(spec.x, spec.y, spec.z);
    flame.rotation.y = spec.phase;
    flame.renderOrder = 5;
    this.flameGroup.add(flame);
    this.flames.push({ mesh: flame, baseY: spec.y, phase: spec.phase });
  }

  this.fireLight = new THREE.PointLight(0xff9b45, this.fireLightBase, 26, 2);
  this.fireLight.position.set(0, 1.55, 0);
  group.add(this.fireLight);

  const glow = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5, 1),
    new THREE.MeshBasicMaterial({ color: 0xff9b3f, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
  );
  glow.position.set(0, 0.9, 0);
  group.add(glow);

  // Glowing ember chunks around the bed plus a stacked firewood pile.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.92 + 0.3;
    const r = 0.3 + (i % 3) * 0.16;
    const ember = shadowMesh(group, new THREE.DodecahedronGeometry(0.075 + (i % 2) * 0.025, 0), i % 2 ? this.shared.glowOrange : this.shared.glowWarm, Math.cos(a) * r, 0.15 + (i % 2) * 0.03, Math.sin(a) * r);
    ember.rotation.set(i * 0.7, a, i * 0.4);
  }
  addFirewoodStack(this, group, 1.62, 0.7, 0.35);
  addSparkSource(this, CAMPFIRE.x, 0.58, CAMPFIRE.z, 20, 0.44, 2.6, 0.85, 0.7);

  const seatGeo = new THREE.CylinderGeometry(0.22, 0.25, 1.85, 7);
  for (const angle of [2.55, 3.95, 5.45]) {
    const seat = shadowMesh(group, seatGeo, this.shared.logMat, Math.cos(angle) * 2.78, 0.28, Math.sin(angle) * 2.78);
    seat.rotation.z = Math.PI / 2;
    seat.rotation.y = -(angle + Math.PI / 2);
    const cap = shadowMesh(group, new THREE.CylinderGeometry(0.2, 0.2, 0.02, 7), this.shared.stumpTopMat, Math.cos(angle) * 2.78, 0.28, Math.sin(angle) * 2.78);
    cap.rotation.z = Math.PI / 2;
    cap.rotation.y = -(angle + Math.PI / 2);
    cap.position.x += Math.cos(angle + Math.PI / 2) * 0.925;
    cap.position.z += Math.sin(angle + Math.PI / 2) * 0.925;
  }
}

export function buildHouse(this: WorldBuilderThis, building: BuildingDef): void {
  const group = new THREE.Group();
  group.name = `Building-${building.id}`;
  group.position.set(building.x, 0, building.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - building.x, VILLAGE_CENTER.z - building.z);
  this.root.add(group);

  const isForge = building.id === 'forge';
  const isTavern = building.id === 'tavern';
  const isBank = building.id === 'bank';
  const w = isBank ? 5.6 : 5.8;
  const d = isBank ? 4.5 : 4.6;
  const wallMat = isForge ? this.shared.stoneMats[0] : isBank ? this.shared.stoneMats[2] : this.shared.plaster;
  const trimMat = this.shared.barkDark;
  const roofMat = isForge ? this.shared.roofSlate : isTavern ? this.shared.roofThatch : this.shared.roofShingle;

  // Stone foundation.
  shadowMesh(group, new THREE.BoxGeometry(w + 0.3, 0.8, d + 0.3), this.shared.stoneMats[1], 0, 0.4, 0);
  // Walls.
  const walls = shadowMesh(group, new THREE.BoxGeometry(w - 0.5, 2.2, d - 0.5), wallMat, 0, 1.9, 0);
  walls.receiveShadow = true;
  // Timber frame.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.22, 2.4, 0.22), trimMat, sx * (w / 2 - 0.28), 1.95, sz * (d / 2 - 0.28));
    }
    shadowMesh(group, new THREE.BoxGeometry(0.16, 0.18, d - 0.2), trimMat, sx * (w / 2 - 0.26), 2.85, 0);
  }
  if (isBank) {
    // Stone pilasters frame the bank front.
    for (const sx of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.5, 2.5, 0.5), this.shared.stoneMats[1], sx * (w / 2 - 0.1), 1.7, d / 2 - 0.12);
      shadowMesh(group, new THREE.BoxGeometry(0.64, 0.22, 0.64), this.shared.stoneMats[2], sx * (w / 2 - 0.1), 2.95, d / 2 - 0.12);
    }
  }
  shadowMesh(group, new THREE.BoxGeometry(w - 0.3, 0.18, 0.16), trimMat, 0, isBank ? 2.5 : 2.85, d / 2 - 0.24);
  shadowMesh(group, new THREE.BoxGeometry(w - 0.3, 0.18, 0.16), trimMat, 0, 1.0, d / 2 - 0.24);
  // Diagonal braces on the front.
  for (const side of [-1, 1]) {
    const brace = shadowMesh(group, new THREE.BoxGeometry(0.14, 1.25, 0.12), trimMat, side * 1.55, 1.95, d / 2 - 0.17);
    brace.rotation.z = side * 0.55;
  }

  // Gabled roof with deep overhangs, gable infill and timber collar beams.
  addGableRoof.call(this, group, 3.0, w - 0.5, d - 0.5, 1.9, 0.62, roofMat, trimMat, wallMat);
  // Corner barge boards and a heavy eave beam along the sides.
  for (const sx of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.18, 0.2, d + 0.1), trimMat, sx * (w / 2 - 0.7), 2.98, 0);
  }

  // Door on the side that faces the village square.
  shadowMesh(group, new THREE.BoxGeometry(1.25, 1.85, 0.16), this.shared.barkDark, -0.4, 1.52, d / 2 - 0.2);
  shadowMesh(group, new THREE.BoxGeometry(1.0, 1.65, 0.12), isForge ? gameMaterial(0x2f3438, { roughness: 0.9 }) : isBank ? gameMaterial(0x394650, { roughness: 0.55, metalness: 0.5 }) : this.shared.plankMats[0], -0.4, 1.5, d / 2 - 0.11);
  shadowMesh(group, new THREE.BoxGeometry(0.12, 0.12, 0.1), gameMaterial(0xd8b25e, { roughness: 0.4, metalness: 0.5 }), -0.02, 1.5, d / 2 - 0.03);
  if (isBank) {
    // Round vault seal beside the bank door.
    const seal = shadowMesh(group, new THREE.CylinderGeometry(0.48, 0.48, 0.12, 12), gameMaterial(0x4b5b66, { roughness: 0.45, metalness: 0.55 }), 1.35, 1.8, d / 2 - 0.08);
    seal.rotation.x = Math.PI / 2;
    const sealGem = shadowMesh(group, new THREE.OctahedronGeometry(0.2, 0), gameMaterial(0xf2c65c, { emissive: 0xa86e16, emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.4 }), 1.35, 1.8, d / 2 + 0.02);
    sealGem.scale.z = 0.4;
  }
  // Glowing windows.
  for (const wx of [1.25, -1.85]) {
    shadowMesh(group, new THREE.BoxGeometry(0.85, 0.75, 0.12), trimMat, wx, 1.95, d / 2 - 0.18);
    shadowMesh(group, new THREE.BoxGeometry(0.68, 0.58, 0.1), this.shared.glowWarm, wx, 1.95, d / 2 - 0.1);
    shadowMesh(group, new THREE.BoxGeometry(0.08, 0.64, 0.14), trimMat, wx, 1.95, d / 2 - 0.06);
    shadowMesh(group, new THREE.BoxGeometry(0.72, 0.08, 0.14), trimMat, wx, 1.95, d / 2 - 0.06);
  }
  // Chimney.
  const chimneyX = isForge ? -w * 0.3 : w * 0.28;
  const chimneyH = isForge ? 2.6 : 1.9;
  const chimney = shadowMesh(group, new THREE.BoxGeometry(0.7, chimneyH, 0.7), this.shared.stoneMats[2], chimneyX, 4.9, -d * 0.16);
  chimney.receiveShadow = true;
  shadowMesh(group, new THREE.BoxGeometry(0.86, 0.2, 0.86), this.shared.stoneMats[1], chimneyX, 4.9 + chimneyH / 2, -d * 0.16);
  if (isForge) {
    shadowMesh(group, new THREE.BoxGeometry(0.5, 0.12, 0.5), this.shared.glowOrange, chimneyX, 4.94 + chimneyH / 2, -d * 0.16);
    shadowMesh(group, new THREE.BoxGeometry(2.4, 2.0, 0.24), this.shared.stoneMats[1], 0, 2.35, -d / 2 + 0.1);
  }

  // Shop sign hanging above the doorway, with a distinct forged/trade emblem.
  const sign = addShopSign.call(this, group, -0.4, d / 2 - 0.2, isTavern ? this.shared.plankMats[2] : this.shared.plankMats[0], trimMat);
  addSignEmblem.call(this, group, isForge ? 'anvil' : isTavern ? 'mug' : 'coin', -0.4, sign.y, sign.z);
  // Small warm lamp above the sign so the emblem reads at dusk.
  shadowMesh(group, new THREE.BoxGeometry(0.14, 0.16, 0.14), this.shared.glowWarm, -0.4, 3.28, d / 2 + 0.06);

  // Extra station-specific details on the walls.
  if (isForge) {
    // Tool rack and coal pile.
    for (let i = 0; i < 3; i++) {
      shadowMesh(group, new THREE.BoxGeometry(0.1, 0.8, 0.08), this.shared.plankMats[i % 3], w / 2 + 0.02, 1.9, -1.2 + i * 0.6).rotation.x = 0.15;
      shadowMesh(group, new THREE.BoxGeometry(0.26, 0.18, 0.1), this.shared.stoneMats[1], w / 2 + 0.04, 2.26, -1.2 + i * 0.6);
    }
    for (let i = 0; i < 5; i++) {
      const coal = shadowMesh(group, new THREE.DodecahedronGeometry(0.2, 0), gameMaterial(0x2a2a2c, { roughness: 0.96 }), w / 2 + 0.5 + (i % 2) * 0.32, 0.22, 1.4 + (i % 3) * 0.3);
      coal.rotation.y = i;
    }
    // Glowing forge embers in the coal pile and stacked firewood by the wall.
    for (let i = 0; i < 4; i++) {
      shadowMesh(group, new THREE.DodecahedronGeometry(0.075, 0), this.shared.glowOrange, w / 2 + 0.58 + (i % 2) * 0.3, 0.36, 1.55 + (i % 2) * 0.22);
    }
    addFirewoodStack(this, group, w / 2 + 0.88, -0.35, Math.PI / 2);
    // Forge chimney sparks, placed in world space for the animated batch.
    const chLocalX = chimneyX;
    const chLocalZ = -d * 0.16;
    const cosR = Math.cos(group.rotation.y);
    const sinR = Math.sin(group.rotation.y);
    const chWorldX = building.x + chLocalX * cosR + chLocalZ * sinR;
    const chWorldZ = building.z - chLocalX * sinR + chLocalZ * cosR;
    addSparkSource(this, chWorldX, 4.95 + chimneyH / 2, chWorldZ, 16, 0.34, 2.3, 0.72, 1.9);
  } else if (isTavern) {
    // Herb bundles, firewood stack and tavern barrels.
    for (let i = 0; i < 4; i++) {
      shadowMesh(group, new THREE.CylinderGeometry(0.11, 0.11, 1.1, 5), this.shared.logMat, w / 2 + 0.35, 0.3 + Math.floor(i / 2) * 0.4, -1.2 + (i % 2) * 0.45).rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 3; i++) {
      const herb = shadowMesh(group, new THREE.ConeGeometry(0.12, 0.46, 4), gameMaterial(0x7da25b, { roughness: 0.95 }), -2.35 + i * 0.32, 2.25, d / 2 + 0.05);
      herb.rotation.x = Math.PI;
    }
    for (let i = 0; i < 2; i++) {
      const keg = shadowMesh(group, new THREE.CylinderGeometry(0.34, 0.38, 0.82, 8), this.shared.plankMats[0], w / 2 + 0.55, 0.42, 0.3 + i * 0.85);
      shadowMesh(group, new THREE.TorusGeometry(0.365, 0.04, 4, 10), gameMaterial(0x5a5a5a, { roughness: 0.5, metalness: 0.5 }), w / 2 + 0.55, 0.64, 0.3 + i * 0.85).rotation.x = Math.PI / 2;
      void keg;
    }
    // Hanging tavern lantern beside the door.
    shadowMesh(group, new THREE.BoxGeometry(0.1, 0.36, 0.1), trimMat, 2.42, 3.0, d / 2 + 0.2);
    shadowMesh(group, new THREE.BoxGeometry(0.28, 0.34, 0.28), this.shared.glowWarm, 2.42, 2.66, d / 2 + 0.2);
  } else if (isBank) {
    // Guard lanterns and a strongbox by the bank entrance.
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.18, 2.3, 0.18), this.shared.stoneMats[1], side * 2.75, 1.45, d / 2 + 0.35);
      shadowMesh(group, new THREE.BoxGeometry(0.34, 0.4, 0.34), this.shared.glowWarm, side * 2.75, 2.78, d / 2 + 0.35);
      shadowMesh(group, new THREE.ConeGeometry(0.3, 0.22, 4), this.shared.roofSlate, side * 2.75, 3.1, d / 2 + 0.35).rotation.y = Math.PI / 4;
    }
    shadowMesh(group, new THREE.BoxGeometry(0.85, 0.6, 0.62), this.shared.stoneMats[1], 2.55, 0.32, 1.7);
    shadowMesh(group, new THREE.BoxGeometry(0.7, 0.12, 0.5), gameMaterial(0x5f6d78, { roughness: 0.4, metalness: 0.55 }), 2.55, 0.68, 1.7);
  } else {
    // Store crates and barrels outside.
    const crateMat = this.shared.plankMats[1];
    shadowMesh(group, new THREE.BoxGeometry(0.8, 0.8, 0.8), crateMat, 2.5, 0.42, 2.6);
    shadowMesh(group, new THREE.BoxGeometry(0.6, 0.6, 0.6), this.shared.plankMats[2], 2.45, 1.12, 2.55).rotation.y = 0.3;
    const barrel = shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.4, 0.9, 8), this.shared.plankMats[0], 3.25, 0.45, 2.0);
    barrel.rotation.y = 0.4;
    shadowMesh(group, new THREE.TorusGeometry(0.385, 0.045, 4, 10), gameMaterial(0x4c4c4c, { roughness: 0.5, metalness: 0.55 }), 3.25, 0.7, 2.0).rotation.x = Math.PI / 2;
  }
}

export function buildFurnaceProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('furnace')!;
  const group = new THREE.Group();
  group.name = 'Station-Furnace';
  group.position.set(st.x, 0, st.z);
  const faceRot = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  group.rotation.y = faceRot;
  this.root.add(group);
  shadowMesh(group, new THREE.BoxGeometry(1.7, 0.45, 1.6), this.shared.stoneMats[1], 0, 0.23, 0);
  shadowMesh(group, new THREE.BoxGeometry(1.35, 1.25, 1.3), this.shared.stoneMats[0], 0, 1.05, 0);
  shadowMesh(group, new THREE.BoxGeometry(1.5, 0.22, 1.42), this.shared.stoneMats[2], 0, 1.72, 0);
  const dome = shadowMesh(group, new THREE.CylinderGeometry(0.5, 0.66, 1.2, 6), this.shared.stoneMats[1], 0, 2.15, -0.08);
  dome.rotation.y = 0.26;
  shadowMesh(group, new THREE.CylinderGeometry(0.26, 0.32, 1.0, 6), this.shared.stoneMats[2], 0, 2.95, -0.08);
  shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.36, 0.16, 6), this.shared.stoneMats[1], 0, 3.48, -0.08);
  shadowMesh(group, new THREE.BoxGeometry(0.64, 0.08, 0.64), this.shared.glowOrange, 0, 3.57, -0.08);
  // Arched glowing mouth facing the plaza (+z local).
  const mouth = shadowMesh(group, new THREE.BoxGeometry(0.8, 0.72, 0.5), this.shared.stoneMats[2], 0, 0.97, 0.52);
  mouth.rotation.x = 0.06;
  shadowMesh(group, new THREE.BoxGeometry(0.62, 0.56, 0.14), this.shared.glowOrange, 0, 0.94, 0.83);
  const archTop = shadowMesh(group, new THREE.TorusGeometry(0.37, 0.09, 4, 10, Math.PI), this.shared.stoneMats[1], 0, 1.3, 0.84);
  archTop.rotation.z = 0;
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.16, 0.95, 0.2), this.shared.stoneMats[0], side * 0.42, 0.96, 0.82);
    shadowMesh(group, new THREE.DodecahedronGeometry(0.19, 0), gameMaterial(0x2b2b2d, { roughness: 0.97 }), side * 0.7, 0.2, 0.62);
  }
  // Hot coals and a smithing hammer resting on the lip.
  for (let i = 0; i < 4; i++) {
    shadowMesh(group, new THREE.DodecahedronGeometry(0.11, 0), this.shared.glowOrange, -0.24 + i * 0.16, 0.2, 0.82 + (i % 2) * 0.12);
  }
  shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.06, 0.7, 5), this.shared.logMat, 0.78, 0.92, 0.5).rotation.z = -0.5;
  shadowMesh(group, new THREE.BoxGeometry(0.26, 0.18, 0.16), this.shared.stoneMats[2], 1.0, 1.22, 0.5).rotation.z = 0.2;
  // Firewood stack, glowing forge embers and rising sparks at the furnace mouth.
  addFirewoodStack(this, group, 1.48, 0.32, 0.45);
  for (let i = 0; i < 4; i++) {
    shadowMesh(group, new THREE.DodecahedronGeometry(0.07, 0), this.shared.glowWarm, -0.26 + i * 0.16, 0.36, 0.9 + (i % 2) * 0.08);
  }
  addSparkSource(this, st.x + Math.sin(faceRot) * 0.96, 1.0, st.z + Math.cos(faceRot) * 0.96, 18, 0.28, 2.4, 0.82, 2.6);
}

export function buildAnvilProp(this: WorldBuilderThis, st: (typeof STATIONS)[number] = STATION_BY_ID.get('anvil')!): void {
  const face = st.id === 'dwarf_anvil' ? { x: 94, z: 42 } : VILLAGE_CENTER;
  const group = new THREE.Group();
  group.name = st.id === 'dwarf_anvil' ? 'Station-DwarfAnvil' : 'Station-Anvil';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(face.x - st.x, face.z - st.z);
  this.root.add(group);
  const stone = this.shared.rockMats[0];
  const stoneDark = this.shared.rockMats[1];
  const iron = gameMaterial(0x4b555e, { roughness: 0.42, metalness: 0.6 });
  const ironEdge = gameMaterial(0x8c99a3, { roughness: 0.34, metalness: 0.62, emissive: 0x2a333a, emissiveIntensity: 0.3 });
  const base = shadowMesh(group, new THREE.CylinderGeometry(0.55, 0.68, 0.46, 6), stone, 0, 0.23, 0);
  base.rotation.y = 0.3;
  const waist = shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.48, 0.44, 6), stoneDark, 0, 0.66, 0);
  waist.rotation.y = 0.65;
  shadowMesh(group, new THREE.BoxGeometry(1.3, 0.27, 0.62), iron, 0, 1.0, 0).rotation.y = 0.02;
  shadowMesh(group, new THREE.BoxGeometry(1.36, 0.06, 0.68), ironEdge, 0, 1.155, 0);
  const horn = shadowMesh(group, new THREE.ConeGeometry(0.17, 0.64, 5), iron, 0.94, 1.0, 0);
  horn.rotation.z = -Math.PI / 2;
  shadowMesh(group, new THREE.BoxGeometry(0.28, 0.22, 0.66), iron, -0.76, 1.0, 0).rotation.z = 0.1;
  const hammer = new THREE.Group();
  hammer.position.set(-0.88, 0.06, 0.42);
  hammer.rotation.set(0.15, 0.6, -0.42);
  group.add(hammer);
  shadowMesh(hammer, new THREE.CylinderGeometry(0.055, 0.065, 1.1, 6), this.shared.logMat, 0, 0.55, 0);
  shadowMesh(hammer, new THREE.BoxGeometry(0.42, 0.22, 0.24), ironEdge, 0, 1.14, 0).rotation.y = 0.04;
  // Quench trough.
  shadowMesh(group, new THREE.BoxGeometry(0.9, 0.36, 0.55), this.shared.plankMats[1], 0.1, 0.2, 0.95);
  shadowMesh(group, new THREE.BoxGeometry(0.74, 0.06, 0.4), gameMaterial(0x4c99b5, { roughness: 0.2, metalness: 0.2, emissive: 0x1c4f5c, emissiveIntensity: 0.35 }), 0.1, 0.38, 0.95);
}

export function buildHearthProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('hearth')!;
  const group = new THREE.Group();
  group.name = 'Station-Hearth';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  const stoneGeo = new THREE.DodecahedronGeometry(0.22, 0);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    const stone = shadowMesh(group, stoneGeo, this.shared.stoneMats[i % 3], Math.cos(a) * 0.92, 0.16, Math.sin(a) * 0.92);
    stone.scale.set(1.0 + (i % 3) * 0.12, 0.72 + (i % 2) * 0.12, 1.08);
    stone.rotation.y = a * 1.6;
  }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.76, 12), new THREE.MeshLambertMaterial({ color: 0x2b2622 }));
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.06;
  group.add(ash);
  const coal = new THREE.Mesh(new THREE.CircleGeometry(0.52, 10), gameMaterial(0xff7d2e, { emissive: 0xff4b12, emissiveIntensity: 0.85, roughness: 0.9 }));
  coal.rotation.x = -Math.PI / 2;
  coal.position.y = 0.075;
  group.add(coal);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.3;
    const log = shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.11, 0.95, 5), this.shared.logMat, Math.cos(a) * 0.16, 0.3, Math.sin(a) * 0.16);
    log.rotation.z = 0.62;
    log.rotation.y = a;
  }
  // Tripod and cauldron.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    const pole = shadowMesh(group, new THREE.CylinderGeometry(0.045, 0.06, 2.05, 5), this.shared.logMat, Math.cos(a) * 0.42, 1.0, Math.sin(a) * 0.42);
    pole.rotation.z = Math.cos(a) * 0.36;
    pole.rotation.x = -Math.sin(a) * 0.36;
  }
  shadowMesh(group, new THREE.TorusGeometry(0.14, 0.035, 4, 7), this.shared.stoneMats[1], 0, 1.96, 0).rotation.x = Math.PI / 2;
  const pot = shadowMesh(group, new THREE.CylinderGeometry(0.42, 0.33, 0.42, 8), gameMaterial(0x30353a, { roughness: 0.55, metalness: 0.55 }), 0, 1.02, 0);
  pot.receiveShadow = true;
  shadowMesh(group, new THREE.TorusGeometry(0.42, 0.045, 4, 10), gameMaterial(0x454b52, { roughness: 0.5, metalness: 0.6 }), 0, 1.22, 0).rotation.x = Math.PI / 2;
  const stew = new THREE.Mesh(new THREE.CircleGeometry(0.36, 10), gameMaterial(0xf2a45a, { emissive: 0xb5511c, emissiveIntensity: 0.8, roughness: 0.5 }));
  stew.rotation.x = -Math.PI / 2;
  stew.position.set(0, 1.235, 0);
  group.add(stew);
  // Ladle.
  const handle = shadowMesh(group, new THREE.CylinderGeometry(0.03, 0.035, 0.95, 5), this.shared.plankMats[0], 0.3, 1.55, 0.1);
  handle.rotation.z = -0.6;
  // Bowl stack and herbs on a little side stool.
  shadowMesh(group, new THREE.CylinderGeometry(0.26, 0.3, 0.42, 6), this.shared.plankMats[1], 1.0, 0.21, 0.5);
  for (let i = 0; i < 3; i++) {
    shadowMesh(group, new THREE.CylinderGeometry(0.16, 0.11, 0.07, 8), this.shared.plankMats[i % 2], 1.0, 0.47 + i * 0.045, 0.5);
  }
  // Hanging pot hook bar.
  shadowMesh(group, new THREE.BoxGeometry(1.15, 0.07, 0.07), this.shared.barkDark, 0, 2.02, 0);
}

export function buildAlchemyProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('alchemy')!;
  const group = new THREE.Group();
  group.name = 'Station-Alchemy';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  const woodA = this.shared.plankMats[0];
  const woodB = this.shared.plankMats[1];
  const glassMat = gameMaterial(0x8fe4ea, { roughness: 0.18, metalness: 0.15, emissive: 0x2a8a94, emissiveIntensity: 0.5 });
  const brewMat = gameMaterial(0x4ecbd8, { roughness: 0.3, emissive: 0x1c6f8a, emissiveIntensity: 0.8 });
  // Heavy alchemy table with shelf below.
  shadowMesh(group, new THREE.BoxGeometry(2.15, 0.16, 1.25), woodA, 0, 1.08, 0);
  shadowMesh(group, new THREE.BoxGeometry(1.95, 0.1, 1.05), woodB, 0, 0.46, 0);
  for (const sx of [-0.9, 0.9]) {
    for (const sz of [-0.48, 0.48]) shadowMesh(group, new THREE.BoxGeometry(0.16, 1.06, 0.16), woodB, sx, 0.53, sz);
  }
  // Copper alembic and glowing brew.
  shadowMesh(group, new THREE.CylinderGeometry(0.4, 0.34, 0.4, 9), gameMaterial(0x6c4a36, { roughness: 0.45, metalness: 0.55 }), 0, 1.36, 0);
  const brewTop = shadowMesh(group, new THREE.CircleGeometry(0.33, 12), brewMat, 0, 1.565, 0);
  brewTop.rotation.x = -Math.PI / 2;
  const dome = shadowMesh(group, new THREE.SphereGeometry(0.3, 8, 5, 0, TAU, 0, Math.PI / 2), gameMaterial(0x7b573f, { roughness: 0.4, metalness: 0.55 }), 0, 1.62, 0);
  dome.scale.y = 0.72;
  const pipe = shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.055, 0.85, 6), gameMaterial(0x7b573f, { roughness: 0.4, metalness: 0.55 }), 0.4, 1.85, 0);
  pipe.rotation.z = -0.85;
  shadowMesh(group, new THREE.OctahedronGeometry(0.09, 0), brewMat, 0.72, 2.06, 0).scale.set(0.8, 1.4, 0.8);
  // Three potion bottles with coloured liquids.
  const bottleMats = [glassMat, gameMaterial(0xff9a62, { roughness: 0.2, emissive: 0x9a3d18, emissiveIntensity: 0.55 }), gameMaterial(0xbf9cff, { roughness: 0.2, emissive: 0x4d2e9a, emissiveIntensity: 0.55 })];
  [-0.68, -0.36, 0.66].forEach((bx, i) => {
    shadowMesh(group, new THREE.CylinderGeometry(0.11, 0.13, 0.3, 7), bottleMats[i], bx, 1.31, 0.28 - i * 0.12);
    shadowMesh(group, new THREE.CylinderGeometry(0.045, 0.05, 0.17, 6), glassMat, bx, 1.54, 0.28 - i * 0.12);
    shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 6), woodA, bx, 1.65, 0.28 - i * 0.12);
  });
  // Mortar, pestle, open recipe book and herb bundles.
  shadowMesh(group, new THREE.CylinderGeometry(0.17, 0.12, 0.18, 8), this.shared.stoneMats[2], -0.24, 1.25, 0.38);
  shadowMesh(group, new THREE.CylinderGeometry(0.03, 0.045, 0.34, 5), this.shared.stoneMats[1], -0.16, 1.41, 0.36).rotation.z = -0.45;
  const book = shadowMesh(group, new THREE.BoxGeometry(0.42, 0.05, 0.32), gameMaterial(0xe9dcc0, { roughness: 0.9 }), 0.3, 1.185, -0.32);
  book.rotation.y = 0.22;
  for (let i = 0; i < 3; i++) {
    const sprig = shadowMesh(group, new THREE.ConeGeometry(0.055, 0.34, 4), gameMaterial(i % 2 ? 0x7da25b : 0x9dbb70, { roughness: 0.95 }), -0.88 + i * 0.12, 1.24, -0.3);
    sprig.rotation.z = (i - 1) * 0.35;
    sprig.rotation.x = -0.5;
  }
  // Hanging shelf with herb jars.
  for (const sx of [-1.05, 1.05]) shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.07, 2.15, 5), this.shared.barkDark, sx, 1.07, -0.55);
  shadowMesh(group, new THREE.BoxGeometry(2.3, 0.1, 0.36), woodB, 0, 2.05, -0.55);
  for (let i = 0; i < 5; i++) {
    shadowMesh(group, new THREE.CylinderGeometry(0.09, 0.09, 0.24, 6), bottleMats[i % 3], -0.82 + i * 0.41, 2.23, -0.55);
  }
  // Copper still barrel below the shelf.
  shadowMesh(group, new THREE.CylinderGeometry(0.3, 0.34, 0.66, 8), woodA, -0.45, 0.8, -0.2);
  shadowMesh(group, new THREE.TorusGeometry(0.32, 0.035, 4, 10), gameMaterial(0x6c4a36, { roughness: 0.45, metalness: 0.55 }), -0.45, 0.92, -0.2).rotation.x = Math.PI / 2;
}

export function buildBankChestProp(this: WorldBuilderThis, st: (typeof STATIONS)[number]): void {
  const group = new THREE.Group();
  group.name = st.id === 'bank_dwarf' ? 'Station-DwarfBank' : 'Station-Bank';
  group.position.set(st.x, 0, st.z);
  const face = st.id === 'bank_dwarf' ? { x: 107, z: 45.5 } : VILLAGE_CENTER;
  group.rotation.y = Math.atan2(face.x - st.x, face.z - st.z);
  this.root.add(group);
  const wood = gameMaterial(0x6f4a2d, { roughness: 0.82 });
  const woodDark = gameMaterial(0x4f3420, { roughness: 0.86 });
  const iron = gameMaterial(0x46525c, { roughness: 0.42, metalness: 0.62 });
  const gold = gameMaterial(0xf2c65c, { roughness: 0.35, metalness: 0.55, emissive: 0x8a5c12, emissiveIntensity: 0.35 });
  // Stone plinth.
  shadowMesh(group, new THREE.BoxGeometry(1.7, 0.3, 1.3), this.shared.stoneMats[1], 0, 0.15, 0);
  // Iron-bound chest body and curved lid.
  shadowMesh(group, new THREE.BoxGeometry(1.45, 0.76, 1.0), wood, 0, 0.72, 0);
  const lid = shadowMesh(group, new THREE.CylinderGeometry(0.5, 0.5, 1.45, 10, 1, false, 0, Math.PI), woodDark, 0, 1.1, 0);
  lid.rotation.z = Math.PI / 2;
  lid.scale.set(1, 1.0, 0.76);
  for (const sx of [-0.52, 0, 0.52]) {
    shadowMesh(group, new THREE.BoxGeometry(0.11, 0.8, 1.04), iron, sx, 0.74, 0);
    const band = shadowMesh(group, new THREE.TorusGeometry(0.515, 0.055, 4, 10, Math.PI), iron, sx, 1.1, 0);
    band.rotation.y = Math.PI / 2;
    band.scale.z = 0.76;
  }
  // Gold lock plate and coin crest.
  shadowMesh(group, new THREE.BoxGeometry(0.36, 0.34, 0.12), gold, 0, 0.98, 0.55);
  const coin = shadowMesh(group, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 10), gold, 0, 1.56, 0.06);
  coin.rotation.x = Math.PI / 2;
  // Small signpost.
  shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.07, 1.75, 5), this.shared.barkDark, -1.02, 0.88, -0.28);
  shadowMesh(group, new THREE.BoxGeometry(0.66, 0.5, 0.08), this.shared.plankMats[0], -1.02, 1.68, -0.28).rotation.y = 0.1;
  const miniCoin = shadowMesh(group, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8), gold, -1.0, 1.68, -0.22);
  miniCoin.rotation.x = Math.PI / 2;
}

export function buildQuestGiverProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('quests')!;
  const group = new THREE.Group();
  group.name = 'Station-QuestGiver';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  // Quest giver: cloaked villager carrying a scroll.
  shadowMesh(group, new THREE.ConeGeometry(0.44, 1.42, 7), gameMaterial(0x355a7a, { roughness: 0.92 }), 0, 0.71, 0);
  shadowMesh(group, new THREE.CylinderGeometry(0.26, 0.34, 0.55, 7), gameMaterial(0x406b8f, { roughness: 0.9 }), 0, 1.5, 0);
  shadowMesh(group, new THREE.IcosahedronGeometry(0.24, 1), gameMaterial(0xe0b08a, { roughness: 0.88 }), 0, 1.98, 0.04);
  const hood = shadowMesh(group, new THREE.ConeGeometry(0.36, 0.48, 6), gameMaterial(0x2a4a64, { roughness: 0.95 }), 0, 2.24, -0.06);
  hood.rotation.y = 0.4;
  for (const side of [-1, 1]) shadowMesh(group, new THREE.BoxGeometry(0.19, 0.48, 0.22), gameMaterial(0x2c4d68, { roughness: 0.9 }), side * 0.36, 1.48, 0.08).rotation.z = side * 0.16;
  const scroll = shadowMesh(group, new THREE.CylinderGeometry(0.06, 0.06, 0.44, 6), gameMaterial(0xf0e2c2, { roughness: 0.9 }), 0.34, 1.48, 0.38);
  scroll.rotation.z = 0.5;
  shadowMesh(group, new THREE.BoxGeometry(0.24, 0.05, 0.05), gameMaterial(0xb53c2e, { roughness: 0.7 }), 0.34, 1.48, 0.38);
  // Golden quest marker hovering above.
  const mark = shadowMesh(group, new THREE.OctahedronGeometry(0.22, 0), gameMaterial(0xffd46a, { emissive: 0xd18a1f, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.35 }), 0, 2.95, 0);
  mark.scale.set(0.85, 1.3, 0.85);
  // Notice board with pinned quest scrolls and a blue banner.
  shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 2.5, 5), this.shared.logMat, -1.2, 1.25, -0.25);
  shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 2.5, 5), this.shared.logMat, -2.6, 1.25, -0.25);
  shadowMesh(group, new THREE.BoxGeometry(1.85, 1.28, 0.12), this.shared.plankMats[1], -1.9, 1.75, -0.25);
  const banner = shadowMesh(group, new THREE.BoxGeometry(0.42, 1.05, 0.06), gameMaterial(0x3a76b5, { roughness: 0.9 }), -2.6, 2.72, -0.22);
  banner.rotation.z = 0.03;
  for (let i = 0; i < 4; i++) {
    const paper = shadowMesh(group, new THREE.BoxGeometry(0.28, 0.38, 0.035), gameMaterial(i % 2 ? 0xf2e6cc : 0xe2d2ae, { roughness: 0.92 }), -2.48 + i * 0.39, 1.82 + (i % 2) * 0.16, -0.17);
    paper.rotation.z = (i - 1.5) * 0.08;
    shadowMesh(group, new THREE.OctahedronGeometry(0.04, 0), gameMaterial(0xb53c2e, { roughness: 0.6 }), -2.48 + i * 0.39, 2.03 + (i % 2) * 0.16, -0.13);
  }
}

export function buildStoreProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('store')!;
  const group = new THREE.Group();
  group.name = 'Station-Store';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  const woodA = this.shared.plankMats[0];
  const woodB = this.shared.plankMats[1];
  // Counter with slatted front.
  shadowMesh(group, new THREE.BoxGeometry(2.6, 0.95, 0.85), woodB, 0, 0.5, 0);
  shadowMesh(group, new THREE.BoxGeometry(2.8, 0.16, 1.0), woodA, 0, 1.02, 0);
  for (let i = 0; i < 4; i++) {
    shadowMesh(group, new THREE.BoxGeometry(0.08, 0.82, 0.06), woodA, -0.92 + i * 0.61, 0.5, 0.45);
  }
  // Corner posts.
  for (const sx of [-1, 1]) {
    shadowMesh(group, new THREE.CylinderGeometry(0.08, 0.1, 2.55, 6), this.shared.barkDark, sx * 1.26, 1.27, -0.36);
    shadowMesh(group, new THREE.CylinderGeometry(0.08, 0.1, 2.55, 6), this.shared.barkDark, sx * 1.26, 1.27, 0.42);
  }
  // Striped awning roof.
  const awning = new THREE.Group();
  awning.position.set(0, 2.55, 0.04);
  awning.rotation.x = 0.15;
  group.add(awning);
  for (let i = 0; i < 6; i++) {
    const stripe = shadowMesh(awning, new THREE.BoxGeometry(0.48, 0.1, 1.5), i % 2 === 0 ? gameMaterial(0xa8432f, { roughness: 0.92 }) : gameMaterial(0xf0e2c2, { roughness: 0.92 }), -1.2 + i * 0.48, 0, 0);
    stripe.rotation.z = (i % 2 === 0 ? 0.012 : -0.012);
  }
  shadowMesh(awning, new THREE.BoxGeometry(2.96, 0.14, 0.14), this.shared.barkDark, 0, 0.02, 0.78);
  // Hanging sign with a coin emblem.
  shadowMesh(group, new THREE.BoxGeometry(0.1, 0.1, 0.85), this.shared.barkDark, -1.42, 2.1, 0.42);
  shadowMesh(group, new THREE.BoxGeometry(0.7, 0.52, 0.09), woodA, -1.42, 1.78, 0.8);
  const coin = shadowMesh(group, new THREE.CylinderGeometry(0.15, 0.15, 0.06, 8), gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.45 }), -1.42, 1.78, 0.86);
  coin.rotation.x = Math.PI / 2;
  // Goods on the counter: crate, sacks, bottles.
  shadowMesh(group, new THREE.BoxGeometry(0.55, 0.34, 0.42), woodA, -0.7, 1.27, 0);
  const sack = shadowMesh(group, new THREE.IcosahedronGeometry(0.22, 0), gameMaterial(0xc7b58e, { roughness: 0.98 }), 0.05, 1.24, 0.05);
  sack.scale.set(1.0, 1.25, 0.9);
  for (let i = 0; i < 3; i++) {
    shadowMesh(group, new THREE.CylinderGeometry(0.055, 0.07, 0.3, 5), gameMaterial(i === 0 ? 0x4f9a7a : i === 1 ? 0xb5563f : 0xd6a84a, { roughness: 0.45 }), 0.52 + i * 0.16, 1.27, 0.02 + (i % 2) * 0.12);
  }
  // Crates and a barrel beside the stall.
  shadowMesh(group, new THREE.BoxGeometry(0.8, 0.8, 0.8), woodB, 1.7, 0.42, 0.1).rotation.y = 0.22;
  shadowMesh(group, new THREE.BoxGeometry(0.62, 0.62, 0.62), woodA, 1.68, 1.12, 0.08).rotation.y = 0.65;
  const barrel = shadowMesh(group, new THREE.CylinderGeometry(0.36, 0.4, 0.9, 8), woodA, -1.85, 0.45, 0.2);
  barrel.rotation.y = 0.3;
}

export function buildBountyBoardProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('bounty')!;
  const group = new THREE.Group();
  group.name = 'Station-BountyBoard';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.18, 2.7, 0.18), this.shared.barkDark, side * 0.92, 1.35, 0);
    shadowMesh(group, new THREE.ConeGeometry(0.17, 0.3, 4), this.shared.stoneMats[2], side * 0.92, 2.82, 0);
  }
  shadowMesh(group, new THREE.BoxGeometry(2.05, 1.35, 0.16), this.shared.plankMats[1], 0, 1.7, 0);
  shadowMesh(group, new THREE.BoxGeometry(2.25, 0.1, 0.3), this.shared.plankMats[0], 0, 1.08, 0);
  shadowMesh(group, new THREE.BoxGeometry(2.4, 0.12, 0.62), this.shared.roofSlate, 0, 2.58, 0.06).rotation.x = 0.12;
  shadowMesh(group, new THREE.BoxGeometry(2.1, 0.12, 0.12), this.shared.barkDark, 0, 2.38, -0.08);
  // Pinned bounty notices.
  const papers = [
    [-0.6, 1.98, 0.2, 0.34, 0.04],
    [-0.14, 1.88, 0.26, 0.4, -0.07],
    [0.38, 1.95, 0.22, 0.36, 0.08],
    [0.68, 1.48, 0.16, 0.26, -0.05],
    [-0.62, 1.42, 0.2, 0.3, 0.03],
  ] as const;
  papers.forEach(([px, py, pw, ph, rot], i) => {
    const paper = shadowMesh(group, new THREE.BoxGeometry(pw, ph, 0.035), gameMaterial(i % 2 === 0 ? 0xf2e6cc : 0xe2d2ae, { roughness: 0.92 }), px, py, 0.1);
    paper.rotation.z = rot;
    shadowMesh(group, new THREE.OctahedronGeometry(0.035, 0), gameMaterial(0xa43b2c, { roughness: 0.6 }), px, py + ph * 0.32, 0.13);
  });
  // Small trophy emblem above the board.
  const crest = shadowMesh(group, new THREE.OctahedronGeometry(0.19, 0), gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.45 }), 0, 2.42, 0.34);
  crest.scale.z = 0.45;
  for (const side of [-1, 1]) {
    const horn = shadowMesh(group, new THREE.ConeGeometry(0.055, 0.28, 4), this.shared.stumpTopMat, side * 0.2, 2.52, 0.32);
    horn.rotation.z = side * -0.6;
  }
  // Little lantern hanging from the roof.
  shadowMesh(group, new THREE.BoxGeometry(0.5, 0.08, 0.12), this.shared.barkDark, -1.16, 2.35, 0.28);
  shadowMesh(group, new THREE.BoxGeometry(0.16, 0.22, 0.16), this.shared.glowWarm, -1.3, 2.2, 0.28);
}

export function buildVillageLamps(this: WorldBuilderThis): void {
  const spots = [
    [-6.4, 78.1], [-12.9, 71.8], [13.2, 72.1], [4.6, 79.0],
  ].map(([x, z]) => ({ x, z }));
  for (const spot of spots) {
    const group = new THREE.Group();
    group.position.set(spot.x, 0, spot.z);
    this.root.add(group);
    shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.11, 2.25, 6), this.shared.barkDark, 0, 1.12, 0);
    shadowMesh(group, new THREE.DodecahedronGeometry(0.18, 0), this.shared.stoneMats[1], 0, 0.08, 0).scale.set(1.2, 0.55, 1.2);
    shadowMesh(group, new THREE.BoxGeometry(0.3, 0.36, 0.3), this.shared.glowWarm, 0, 2.35, 0);
    shadowMesh(group, new THREE.ConeGeometry(0.28, 0.2, 4), this.shared.roofSlate, 0, 2.62, 0).rotation.y = Math.PI / 4;
    shadowMesh(group, new THREE.BoxGeometry(0.38, 0.07, 0.38), this.shared.barkDark, 0, 2.17, 0);
  }
}

export function buildDwarfHall(this: WorldBuilderThis, x: number, z: number, rotation: number): void {
  const group = new THREE.Group();
  group.name = 'DwarfHall';
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  this.root.add(group);
  shadowMesh(group, new THREE.BoxGeometry(6.4, 3.4, 4.8), this.shared.stoneMats[0], 0, 1.7, 0);
  shadowMesh(group, new THREE.BoxGeometry(6.9, 0.45, 5.3), this.shared.stoneMats[1], 0, 3.5, 0);
  shadowMesh(group, new THREE.BoxGeometry(5.8, 0.55, 4.2), this.shared.stoneMats[2], 0, 4.0, 0);
  shadowMesh(group, new THREE.BoxGeometry(3.6, 0.4, 2.6), this.shared.stoneMats[1], -0.3, 4.45, 0);
  for (let i = -2; i <= 2; i++) {
    shadowMesh(group, new THREE.BoxGeometry(0.7, 0.62, 0.78), this.shared.stoneMats[2], i * 1.32, 3.98, 1.9);
    shadowMesh(group, new THREE.BoxGeometry(0.7, 0.62, 0.78), this.shared.stoneMats[0], i * 1.32, 3.98, -1.9);
  }
  for (const sx of [-3.0, 3.0]) {
    for (const sz of [-2.2, 2.2]) {
      shadowMesh(group, new THREE.BoxGeometry(0.85, 3.1, 0.85), this.shared.stoneMats[2], sx, 1.55, sz);
    }
  }
  // Glowing doorway and windows.
  shadowMesh(group, new THREE.BoxGeometry(1.35, 2.15, 0.14), gameMaterial(0x1b1512, { roughness: 1 }), 0, 1.08, 2.42);
  shadowMesh(group, new THREE.BoxGeometry(1.05, 0.16, 0.16), this.shared.glowWarm, 0, 2.2, 2.44);
  for (const sx of [-2.15, 2.15]) {
    shadowMesh(group, new THREE.BoxGeometry(0.85, 0.62, 0.14), this.shared.glowWarm, sx, 1.95, 2.42);
    shadowMesh(group, new THREE.BoxGeometry(0.14, 0.78, 0.8), this.shared.glowOrange, sx, 1.95, -2.42);
  }
  // Heavy chimney and roof shield emblem.
  const chimney = shadowMesh(group, new THREE.CylinderGeometry(0.48, 0.7, 2.2, 6), this.shared.stoneMats[1], 2.05, 4.8, -0.6);
  chimney.rotation.y = 0.3;
  const shield = shadowMesh(group, new THREE.CylinderGeometry(0.68, 0.68, 0.14, 8), this.shared.stoneMats[2], 0, 4.82, 1.35);
  shield.rotation.x = Math.PI / 2;
  shadowMesh(group, new THREE.OctahedronGeometry(0.26, 0), this.shared.glowOrange, 0, 4.82, 1.45).scale.set(0.8, 1.1, 0.4);
}

export function buildDwarfStore(this: WorldBuilderThis, x: number, z: number, rotation: number): void {
  const group = new THREE.Group();
  group.name = 'DwarfStore';
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  this.root.add(group);
  shadowMesh(group, new THREE.BoxGeometry(4.4, 2.7, 3.8), this.shared.stoneMats[0], 0, 1.35, 0);
  shadowMesh(group, new THREE.BoxGeometry(4.9, 0.4, 4.3), this.shared.stoneMats[1], 0, 2.85, 0);
  // Low pitched slate roof above the awning.
  addGableRoof.call(this, group, 3.05, 4.4, 3.8, 1.25, 0.55, this.shared.roofSlate, this.shared.barkDark, this.shared.stoneMats[1]);
  const awning = shadowMesh(group, new THREE.BoxGeometry(4.6, 0.16, 1.6), this.shared.plankMats[0], 0, 2.55, 2.3);
  awning.rotation.x = 0.22;
  shadowMesh(group, new THREE.BoxGeometry(1.5, 1.85, 0.14), gameMaterial(0x1b1512, { roughness: 1 }), 0, 0.94, 1.94);
  for (const sx of [-1.5, 1.5]) {
    shadowMesh(group, new THREE.BoxGeometry(0.66, 0.54, 0.14), this.shared.glowWarm, sx, 1.72, 1.94);
  }
  for (const [cx, cz, s] of [[2.4, 2.2, 0.72], [2.95, 1.45, 0.58], [-2.5, 2.25, 0.64]] as const) {
    const crate = shadowMesh(group, new THREE.BoxGeometry(s * 1.5, s * 1.4, s * 1.5), this.shared.plankMats[1], cx, s * 0.7, cz);
    crate.rotation.y = cx + cz;
  }
  const sign = shadowMesh(group, new THREE.CylinderGeometry(0.46, 0.46, 0.12, 10), this.shared.stoneMats[2], 0, 3.42, 1.62);
  sign.rotation.x = Math.PI / 2;
  const coinDisc = shadowMesh(group, new THREE.CylinderGeometry(0.3, 0.3, 0.1, 10), gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.6, emissive: 0x6e4a10, emissiveIntensity: 0.3 }), 0, 3.42, 1.7);
  coinDisc.rotation.x = Math.PI / 2;
  shadowMesh(group, new THREE.BoxGeometry(0.07, 0.3, 0.14), this.shared.glowWarm, 0, 3.42, 1.74);
  shadowMesh(group, new THREE.BoxGeometry(0.3, 0.07, 0.14), this.shared.glowWarm, 0, 3.42, 1.74);
}

export function buildTreehouse(this: WorldBuilderThis, x: number, z: number, radius: number, rotation: number): void {
  const group = new THREE.Group();
  group.name = 'RangerTreehouse';
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  this.root.add(group);
  shadowMesh(group, new THREE.CylinderGeometry(0.42, 0.62, 5.0, 7), this.shared.trunkMat, 0, 2.5, 0);
  shadowMesh(group, new THREE.CylinderGeometry(2.35, 2.55, 0.22, 8), this.shared.plankMats[0], 0, 3.0, 0);
  shadowMesh(group, new THREE.CylinderGeometry(2.6, 2.6, 0.12, 8), this.shared.plankMats[1], 0, 2.84, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const post = shadowMesh(group, new THREE.CylinderGeometry(0.06, 0.075, 0.85, 5), this.shared.logMat, Math.cos(a) * 2.22, 3.5, Math.sin(a) * 2.22);
    post.rotation.y = a;
  }
  // Hut on the platform.
  shadowMesh(group, new THREE.BoxGeometry(1.9, 1.7, 1.8), this.shared.plankMats[1], -0.1, 3.95, -0.35);
  // Pitched thatch roof with eaves overhanging the hut.
  const roofEave = 4.78;
  const roofH = 1.15;
  const roofHalf = 1.42;
  const roofAngle = Math.atan2(roofH, roofHalf);
  const roofLen = Math.hypot(roofHalf, roofH) + 0.16;
  for (const side of [-1, 1]) {
    const slab = shadowMesh(group, new THREE.BoxGeometry(roofLen, 0.2, 2.7), this.shared.roofThatch, -0.1 + side * (roofHalf / 2), roofEave + roofH / 2, -0.35);
    slab.rotation.z = -side * roofAngle;
  }
  shadowMesh(group, new THREE.BoxGeometry(0.22, 0.22, 2.86), this.shared.logMat, -0.1, roofEave + roofH + 0.04, -0.35);
  shadowMesh(group, new THREE.BoxGeometry(0.78, 1.15, 0.1), gameMaterial(0x1e1713, { roughness: 1 }), 0.35, 3.65, 0.56);
  shadowMesh(group, new THREE.BoxGeometry(0.5, 0.42, 0.1), this.shared.glowWarm, -0.55, 4.1, 0.57);
  // Bow sign hanging above the treehouse door.
  shadowMesh(group, new THREE.BoxGeometry(0.08, 0.08, 0.52), this.shared.barkDark, 0.35, 4.68, 0.78);
  shadowMesh(group, new THREE.BoxGeometry(0.56, 0.56, 0.09), this.shared.plankMats[2], 0.35, 4.4, 0.96);
  addSignEmblem.call(this, group, 'bow', 0.35, 4.4, 0.96);
  shadowMesh(group, new THREE.BoxGeometry(0.4, 0.5, 0.05), this.shared.plankMats[0], -0.55, 4.08, 0.55);
  // Ladder and leaf canopy.
  for (let i = 0; i < 5; i++) {
    shadowMesh(group, new THREE.BoxGeometry(0.95, 0.07, 0.16), this.shared.plankMats[2], 1.85, 0.55 + i * 0.52, 0.4);
  }
  for (const side of [-1, 1]) {
    const rail = shadowMesh(group, new THREE.CylinderGeometry(0.05, 0.06, 2.75, 5), this.shared.logMat, 1.85, 1.65, 0.4 + side * 0.46);
    rail.rotation.x = 0;
  }
  const canopyA = shadowMesh(group, new THREE.IcosahedronGeometry(1.7, 1), this.shared.oakMats[0], -0.2, 6.55, -0.3);
  canopyA.scale.set(1.25, 0.82, 1.15);
  const canopyB = shadowMesh(group, new THREE.IcosahedronGeometry(1.15, 0), this.shared.oakMats[1], 1.15, 6.2, 0.45);
  canopyB.scale.set(1.1, 0.76, 1.0);
  const canopyC = shadowMesh(group, new THREE.IcosahedronGeometry(1.05, 0), this.shared.oakMats[2], -1.2, 6.16, 0.5);
  canopyC.scale.set(1.05, 0.74, 0.98);
  const lantern = shadowMesh(group, new THREE.OctahedronGeometry(0.16, 0), this.shared.glowWarm, 1.8, 3.9, 0.4);
  lantern.scale.set(0.9, 1.2, 0.9);
  void radius;
}
