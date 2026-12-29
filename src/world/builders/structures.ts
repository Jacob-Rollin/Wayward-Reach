import * as THREE from 'three';
import {
  CAMPFIRE,
  FACTION_BUILDINGS,
  STATION_BY_ID,
  STATIONS,
  VILLAGE_CENTER,
  VILLAGE_WELL,
  villageStreetLampSpots,
  type BuildingDef,
} from '../../game/config';
import { HUMANOID_WORLD_SCALE } from '../../game/humanoidScale';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import {
  GltfActor,
  bakedPropGeometry,
  cloneGltfModel,
  getSharedRigClips,
  hasGltf,
  tintGltfObject,
  type GltfKey,
} from '../../engine/GltfLibrary';
import { createGltfPalette, type GltfPaletteOverrides } from '../../engine/GltfPalette';
import { DEFAULT_APPEARANCE } from '../../game/progression';
import { ROBOT_LAYOUT } from '../../game/robotLayout';
import type { WorldBuilderThis } from './context';
import { buildEnterableBuilding, type EnterableKind } from './enterable';
import { addHearthFire, buildCampfirePrefab } from './campfirePrefab';
import { addAssetPropMesh, addKaykitModelMesh } from './assetPropKit';
import { applyPbrToMaterial, scaleBoxWallUV } from '../pbrTextures';

/** KayKit rigs that ship without embedded animation clips. */
const SHARED_IDLE_RIGS = new Set<string>(['char.ranger', 'char.rogue', 'char.skeleton', 'char.skeletonMage']);

let sparkGeometry: THREE.OctahedronGeometry | null = null;
let sparkMaterial: THREE.MeshBasicMaterial | null = null;

/** Registers a cheap instanced spark fountain (animated in World.update). */
export function addSparkSource(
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
  const SPARK_CAPACITY = 96;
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

/** Stacked firewood pile using the loaded KayKit Wood_Log_Stack GLB asset. */
function addFirewoodStack(
  world: WorldBuilderThis,
  group: THREE.Group,
  x: number,
  z: number,
  rotY = 0,
): void {
  void world;
  addAssetPropMesh(group, 'logStack', x, 0.02, z, rotY, 1.0);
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
  const courseMat = (roofMat as THREE.MeshLambertMaterial).clone();
  if (courseMat.color) courseMat.color.multiplyScalar(0.86);
  for (const side of [-1, 1]) {
    const slab = shadowMesh(group, new THREE.BoxGeometry(slabLen, 0.2, depth), roofMat, side * (halfSpan / 2), eaveY + roofH / 2, 0);
    slab.rotation.z = -side * angle;
    slab.receiveShadow = true;
    // Raised fascia board along the outer eave edge.
    const ex = side * halfSpan;
    const ey = eaveY - 0.02;
    const fascia = shadowMesh(group, new THREE.BoxGeometry(0.13, 0.2, depth + 0.06), trimMat, ex, ey, 0);
    fascia.rotation.z = -side * angle;
    // Layered shingle courses: stepped lips across each slope.
    for (let c = 0; c < 4; c++) {
      const t = (c + 0.5) / 4;
      const course = shadowMesh(
        group,
        new THREE.BoxGeometry(0.24, 0.085, depth + 0.04),
        c % 2 === 0 ? courseMat : roofMat,
        side * halfSpan * (1 - t),
        eaveY + roofH * t + 0.115,
        0,
      );
      course.rotation.z = -side * angle;
      course.receiveShadow = true;
    }
  }
  // Heavy overhanging wooden ridge beam with end knuckles.
  const ridge = shadowMesh(group, new THREE.BoxGeometry(0.3, 0.26, depth + 0.5), trimMat, 0, eaveY + roofH + 0.1, 0);
  ridge.receiveShadow = true;
  for (const end of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.4, 0.4, 0.16), trimMat, 0, eaveY + roofH + 0.12, end * (depth / 2 + 0.3));
  }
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
  // Shared lit animated Campfire Prefab: stone ring, ember bed, crossed charred
  // logs, organic multi-layer flame wisps, smoke, rising embers and warm light.
  const group = buildCampfirePrefab(this, CAMPFIRE.x, CAMPFIRE.z, { name: 'VillageCampfire', seed: 0.7 });
  addFirewoodStack(this, group, 1.62, 0.7, 0.35);

  // Four log benches tangent to the fire circle so every long side faces the flames.
  // Angle theta is measured from +Z with the KayKit log's long axis on local Z,
  // so rotation.y = theta + PI/2 lays each log tangent to the circle.
  for (const angle of [0.55, 2.12, 3.69, 5.26]) {
    addAssetPropMesh(group, 'log', Math.sin(angle) * 2.4, 0.12, Math.cos(angle) * 2.4, angle + Math.PI / 2, 1.9);
  }
}

export function buildHouse(this: WorldBuilderThis, building: BuildingDef): void {
  const rotation = Math.atan2(VILLAGE_CENTER.x - building.x, VILLAGE_CENTER.z - building.z);
  if (building.enterable) {
    // Walk-in village building: open doorway, interior and a roof that hides while inside.
    buildEnterableBuilding.call(this, {
      id: building.id,
      kind: building.id as EnterableKind,
      x: building.x,
      z: building.z,
      rotation,
      width: building.width ?? 7.2,
      depth: building.depth ?? 5.6,
    });
    return;
  }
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
  const trimMat = this.shared.barkDark;

  // Asset-First: unenterable village buildings use the sculpted KayKit Medieval
  // Hexagon townhouses (5.5-6.5 units tall, grounded at box.min.y = 0,
  // castShadow + receiveShadow). Primitive boxes/cones are only a last resort.
  const buildingKey = isBank ? 'prop.kaykitTowerA' : isTavern ? 'prop.kaykitHomeC' : 'prop.kaykitHomeA';
  const kaykitHeight = isBank ? 6.4 : isTavern ? 6.1 : 5.8;
  const kaykitShell = addKaykitModelMesh(group, buildingKey, kaykitHeight, 0, 0, 0, 0, `KaykitVillageBuilding-${building.id}`);
  if (!kaykitShell) {
    const wallMat = applyPbrToMaterial(
      (isForge ? this.shared.stoneMats[0] : isBank ? this.shared.stoneMats[2] : this.shared.plaster) as THREE.MeshLambertMaterial,
      { color: isForge || isBank ? 'stackedBrick' : 'medievalRedBrick', repeatX: 1, repeatY: 1 },
    );
    const roofMat = isForge ? this.shared.roofSlate : isTavern ? this.shared.roofThatch : this.shared.roofShingle;
    shadowMesh(group, new THREE.BoxGeometry(w + 0.3, 0.8, d + 0.3), this.shared.stoneMats[1], 0, 0.4, 0);
    shadowMesh(group, new THREE.BoxGeometry(w - 0.5, 2.2, d - 0.5), wallMat, 0, 1.9, 0);
    addGableRoof.call(this, group, 3.0, w - 0.5, d - 0.5, 1.9, 0.62, roofMat, trimMat, wallMat);
    shadowMesh(group, new THREE.BoxGeometry(1.1, 1.8, 0.16), this.shared.doorMat, -0.4, 1.5, d / 2 - 0.16);
    for (const wx of [1.25, -1.85]) {
      shadowMesh(group, new THREE.BoxGeometry(0.72, 0.62, 0.1), this.shared.glowWarm, wx, 1.95, d / 2 - 0.12);
    }
  }
  const chimneyX = isForge ? -w * 0.3 : w * 0.28;
  const chimneyH = isForge ? 2.6 : 1.9;
  const chHouseZ = -d * 0.16;
  if (isForge && !kaykitShell) {
    shadowMesh(group, new THREE.BoxGeometry(0.7, chimneyH * 0.74, 0.7), this.shared.stoneMats[2], chimneyX, 4.94, chHouseZ);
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
      addAssetPropMesh(group, 'barrel', w / 2 + 0.55, 0, 0.3 + i * 0.85, 0.2 + i * 0.7, 0.94);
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
    // Store crates and barrels outside: loaded GLB KayKit props.
    addAssetPropMesh(group, 'crate', 2.5, 0, 2.6, 0.05, 1.0);
    addAssetPropMesh(group, 'crate', 2.45, 0.82, 2.55, 0.35, 0.72);
    addAssetPropMesh(group, 'barrel', 3.25, 0, 2.0, 0.4, 1.0);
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
  // Burning-log hearth fire inside the armory furnace mouth (charred logs,
  // #ea580c ember bed, organic flame wisps and warm light).
  {
    const furnaceFire = new THREE.Group();
    furnaceFire.position.set(0, 0.48, 0.7);
    furnaceFire.scale.setScalar(0.62);
    group.add(furnaceFire);
    addHearthFire(this, furnaceFire, 1.45);
  }
  // Firewood stack, glowing forge embers and rising sparks at the furnace mouth.
  addFirewoodStack(this, group, 1.48, 0.32, 0.45);
  for (let i = 0; i < 4; i++) {
    shadowMesh(group, new THREE.DodecahedronGeometry(0.07, 0), this.shared.glowWarm, -0.26 + i * 0.16, 0.36, 0.9 + (i % 2) * 0.08);
  }
  addSparkSource(this, st.x + Math.sin(faceRot) * 0.96, 1.0, st.z + Math.cos(faceRot) * 0.96, 18, 0.28, 2.4, 0.82, 2.6);
}

export function buildAnvilProp(this: WorldBuilderThis, st: (typeof STATIONS)[number] = STATION_BY_ID.get('anvil')!): void {
  const dwarfAnvil = st.id === 'dwarf_anvil';
  const waystationAnvil = st.id === 'waystation_anvil';
  const heavyAnvil = dwarfAnvil || waystationAnvil;
  let face = dwarfAnvil ? { x: st.x - 4, z: st.z } : VILLAGE_CENTER;
  if (waystationAnvil) {
    const hall = FACTION_BUILDINGS.find((b) => b.id === 'waystation-hall');
    if (hall) face = { x: hall.x, z: hall.z };
  }
  const group = new THREE.Group();
  group.name = waystationAnvil ? 'Station-WaystationAnvil' : dwarfAnvil ? 'Station-DwarfAnvil' : 'Station-Anvil';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(face.x - st.x, face.z - st.z);
  if (heavyAnvil) group.scale.setScalar(dwarfAnvil ? 1.26 : 1.14);
  this.root.add(group);
  const stone = this.shared.rockMats[0];
  const stoneDark = this.shared.rockMats[1];
  const iron = this.shared.metalDarkMat;
  const ironEdge = this.shared.metalLightMat;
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
  if (heavyAnvil) {
    // Heavy Forging Anvil: extra iron band and glowing hot billet. The Forge Hall
    // owns the single large stone Water Quenching Trough beside this anvil.
    shadowMesh(group, new THREE.BoxGeometry(1.42, 0.09, 0.68), gameMaterial(0x2f353a, { roughness: 0.5, metalness: 0.55 }), 0, 0.84, 0);
    const billet = shadowMesh(group, new THREE.BoxGeometry(0.46, 0.09, 0.24), gameMaterial(0xff9d4d, { emissive: 0xd65a16, emissiveIntensity: 1.05, roughness: 0.55 }), 0.08, 1.24, 0);
    billet.rotation.y = 0.12;
  } else {
    // Quench trough.
    shadowMesh(group, new THREE.BoxGeometry(0.9, 0.36, 0.55), this.shared.plankMats[1], 0.1, 0.2, 0.95);
    shadowMesh(group, new THREE.BoxGeometry(0.74, 0.06, 0.4), gameMaterial(0x4c99b5, { roughness: 0.2, metalness: 0.2, emissive: 0x1c4f5c, emissiveIntensity: 0.35 }), 0.1, 0.38, 0.95);
  }
}

export function buildHearthProp(this: WorldBuilderThis, st: (typeof STATIONS)[number] = STATION_BY_ID.get('hearth')!): void {
  const group = new THREE.Group();
  group.name = st.id === 'trailhead_hearth' ? 'Station-TrailheadHearth' : 'Station-Hearth';
  group.position.set(st.x, 0, st.z);
  let face = VILLAGE_CENTER;
  if (st.id === 'trailhead_hearth') {
    const inn = FACTION_BUILDINGS.find((b) => b.id === 'trailhead-inn');
    if (inn) face = { x: inn.x, z: inn.z };
  }
  group.rotation.y = Math.atan2(face.x - st.x, face.z - st.z);
  this.root.add(group);
  // Raised dark-stone hearth slab under the cooking range (2.8 x 2.8, top at y=0.08).
  shadowMesh(group, new THREE.BoxGeometry(2.8, 0.10, 2.8), gameMaterial(0x3a3836, { roughness: 0.94 }), 0, 0.03, 0);
  shadowMesh(group, new THREE.BoxGeometry(2.64, 0.08, 2.64), gameMaterial(0x232220, { roughness: 0.96 }), 0, 0.04, 0);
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
  // Warm flickering flame, glowing embers and point light under the cooking cauldron.
  addHearthFire(this, group, st.id === 'trailhead_hearth' ? 2.3 : 1.7);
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
  const face = st.id === 'bank_dwarf' ? { x: 101, z: -55 } : VILLAGE_CENTER;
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

interface NpcFigureStyle {
  skin: number;
  hair: number;
  tunic: number;
  tunicDark: number;
  trousers: number;
  boots: number;
  accent: number;
  trim?: number;
  apron?: number;
  scale?: number;
  robe?: boolean;
  hood?: boolean;
  helmet?: boolean;
  crown?: boolean;
  beard?: boolean;
  hairLong?: boolean;
  weapon?: 'hammer' | 'smithHammer' | 'spear' | 'bow' | 'tome' | 'scroll' | 'staff';
}

/** Builds a compact named-NPC figure from shared primitive meshes (faces local +Z). */
function addNpcFigure(group: THREE.Group, style: NpcFigureStyle, x = 0, z = 0, rotationY = 0): THREE.Group {
  const npc = new THREE.Group();
  npc.position.set(x, 0, z);
  npc.rotation.y = rotationY;
  group.add(npc);
  const skin = gameMaterial(style.skin, { roughness: 0.88 });
  const hair = gameMaterial(style.hair, { roughness: 0.95 });
  const tunic = gameMaterial(style.tunic, { roughness: 0.9 });
  const tunicDark = gameMaterial(style.tunicDark, { roughness: 0.92 });
  const trousers = gameMaterial(style.trousers, { roughness: 0.94 });
  const boots = gameMaterial(style.boots, { roughness: 0.9 });
  const accent = gameMaterial(style.accent, { roughness: 0.45, metalness: 0.35 });
  const trim = gameMaterial(style.trim ?? style.accent, { roughness: 0.6, metalness: 0.2 });
  const dark = gameMaterial(0x1c1816, { roughness: 1 });
  const part = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    px: number,
    py: number,
    pz: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh => {
    const mesh = shadowMesh(npc, geometry, material, px, py, pz);
    mesh.rotation.set(rx, ry, rz);
    return mesh;
  };
  if (style.robe) {
    part(new THREE.CylinderGeometry(0.24, 0.4, 1.32, 7), tunicDark, 0, 0.72, 0);
    part(new THREE.CylinderGeometry(0.245, 0.25, 0.09, 7), accent, 0, 0.88, 0);
    part(new THREE.BoxGeometry(0.09, 0.27, 0.04), trim, 0, 1.16, 0.23);
  } else {
    for (const side of [-1, 1] as const) {
      const lx = side * 0.115;
      part(new THREE.CylinderGeometry(0.1, 0.082, 0.66, 6), trousers, lx, 0.45, 0);
      part(new THREE.BoxGeometry(0.17, 0.14, 0.28), boots, lx, 0.08, 0.05);
      part(new THREE.BoxGeometry(0.18, 0.04, 0.3), dark, lx, 0.015, 0.05);
      part(new THREE.CylinderGeometry(0.105, 0.095, 0.07, 6), trim, lx, 0.22, 0.01);
    }
    part(new THREE.BoxGeometry(0.2, 0.22, 0.16), style.apron ? gameMaterial(style.apron, { roughness: 0.92 }) : tunicDark, 0, 0.8, 0.17);
    part(new THREE.BoxGeometry(0.26, 0.07, 0.05), trim, 0, 0.86, 0.25);
  }
  // Torso, belt and shoulders.
  part(new THREE.CylinderGeometry(0.245, 0.3, 0.6, 7), tunic, 0, 1.13, 0).scale.z = 0.74;
  part(new THREE.CylinderGeometry(0.262, 0.27, 0.085, 7), style.apron ? gameMaterial(style.apron, { roughness: 0.92 }) : boots, 0, 0.86, 0).scale.z = 0.76;
  part(new THREE.BoxGeometry(0.1, 0.075, 0.035), accent, 0, 0.86, 0.21);
  part(new THREE.BoxGeometry(0.68, 0.14, 0.37), tunicDark, 0, 1.4, 0);
  for (const side of [-1, 1] as const) {
    part(new THREE.IcosahedronGeometry(0.115, 0), accent, side * 0.32, 1.43, 0);
    part(new THREE.CylinderGeometry(0.082, 0.07, 0.56, 6), tunicDark, side * 0.36, 1.13, 0, 0, 0, side * 0.09);
    part(new THREE.CylinderGeometry(0.078, 0.076, 0.075, 6), trim, side * 0.385, 0.9, 0.02);
    part(new THREE.IcosahedronGeometry(0.065, 0), skin, side * 0.39, 0.82, 0.03);
  }
  if (style.apron) {
    part(new THREE.BoxGeometry(0.42, 0.66, 0.05), gameMaterial(style.apron, { roughness: 0.92 }), 0, 1.12, 0.225);
    part(new THREE.BoxGeometry(0.42, 0.06, 0.06), trim, 0, 1.43, 0.225);
  }
  // Head, eyes, nose and hair/headgear.
  part(new THREE.IcosahedronGeometry(0.2, 1), skin, 0, 1.65, 0.02);
  for (const side of [-1, 1] as const) part(new THREE.BoxGeometry(0.04, 0.035, 0.03), dark, side * 0.075, 1.68, 0.19);
  part(new THREE.BoxGeometry(0.045, 0.065, 0.05), skin, 0, 1.62, 0.22);
  if (style.helmet) {
    part(new THREE.SphereGeometry(0.225, 8, 4, 0, TAU, 0, Math.PI / 2), accent, 0, 1.73, 0.02).scale.set(1.02, 0.85, 1.05);
    part(new THREE.BoxGeometry(0.07, 0.25, 0.05), trim, 0, 1.68, 0.22);
    part(new THREE.BoxGeometry(0.09, 0.12, 0.34), accent, 0, 1.94, 0);
  } else if (style.hood) {
    part(new THREE.IcosahedronGeometry(0.235, 1), tunicDark, 0, 1.68, -0.02);
    part(new THREE.ConeGeometry(0.27, 0.5, 7, 1, true), tunicDark, 0, 1.9, -0.06);
    part(new THREE.BoxGeometry(0.56, 0.2, 0.34), tunicDark, 0, 1.47, -0.06);
  } else {
    part(new THREE.SphereGeometry(0.215, 7, 4, 0, TAU, 0, Math.PI * 0.55), hair, 0, 1.7, 0);
    if (style.hairLong) {
      part(new THREE.CylinderGeometry(0.14, 0.1, 0.5, 6), hair, 0, 1.42, -0.14);
    }
  }
  if (style.crown) {
    part(new THREE.CylinderGeometry(0.2, 0.215, 0.12, 7), accent, 0, 1.91, 0);
    for (let i = 0; i < 4; i++) part(new THREE.ConeGeometry(0.045, 0.11, 4), accent, Math.cos(i * Math.PI / 2) * 0.16, 1.99, Math.sin(i * Math.PI / 2) * 0.16);
  }
  if (style.beard) {
    part(new THREE.ConeGeometry(0.155, 0.36, 6), hair, 0, 1.48, 0.13, 0.12, 0, 0);
    part(new THREE.BoxGeometry(0.22, 0.06, 0.08), hair, 0, 1.585, 0.19);
  }
  // Held props / weapons.
  if (style.weapon === 'hammer' || style.weapon === 'smithHammer') {
    part(new THREE.CylinderGeometry(0.03, 0.034, 0.78, 5), gameMaterial(0x6b4a33, { roughness: 0.9 }), 0.45, 1.13, 0.12, 0.1, 0, -0.06);
    const head = part(new THREE.BoxGeometry(0.28, 0.16, 0.18), accent, 0.46, 1.55, 0.17);
    if (style.weapon === 'hammer') head.scale.set(1.1, 1.1, 1.1);
  } else if (style.weapon === 'spear') {
    part(new THREE.CylinderGeometry(0.028, 0.032, 2.15, 5), gameMaterial(0x6b4a33, { roughness: 0.9 }), 0.47, 1.08, 0.08, 0, 0, -0.04);
    part(new THREE.ConeGeometry(0.075, 0.3, 5), accent, 0.43, 2.27, 0.08);
    part(new THREE.BoxGeometry(0.24, 0.08, 0.06), trim, 0.44, 2.08, 0.08);
  } else if (style.weapon === 'bow') {
    const bow = part(new THREE.TorusGeometry(0.38, 0.03, 4, 12, Math.PI), gameMaterial(0x9a6b3d, { roughness: 0.75 }), -0.43, 1.28, 0.1, 0, 0, Math.PI / 2);
    bow.scale.y = 1.35;
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.98, 4), gameMaterial(0xe8dfc4, { roughness: 0.9 }), -0.43, 1.28, 0.1);
  } else if (style.weapon === 'tome') {
    part(new THREE.BoxGeometry(0.3, 0.38, 0.09), gameMaterial(0x4a316f, { roughness: 0.7 }), -0.01, 1.22, 0.34, -0.32, 0, 0);
    part(new THREE.BoxGeometry(0.25, 0.33, 0.03), gameMaterial(0xf0e2c2, { roughness: 0.9 }), -0.01, 1.24, 0.39, -0.32, 0, 0);
    part(new THREE.OctahedronGeometry(0.055, 0), accent, -0.01, 1.24, 0.42, -0.32, 0, 0);
  } else if (style.weapon === 'scroll') {
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 6), gameMaterial(0xf0e2c2, { roughness: 0.9 }), -0.36, 1.2, 0.34, 0.3, 0.3, 1.0);
  } else if (style.weapon === 'staff') {
    part(new THREE.CylinderGeometry(0.035, 0.04, 1.95, 5), gameMaterial(0x5a3d28, { roughness: 0.9 }), 0.46, 1.06, 0.08);
    part(new THREE.OctahedronGeometry(0.12, 0), accent, 0.46, 2.12, 0.08).scale.set(0.8, 1.3, 0.8);
  }
  if (style.scale && style.scale !== 1) npc.scale.setScalar(style.scale);
  return npc;
}

const NPC_FIGURE_STYLES: Record<string, NpcFigureStyle> = {
  quests: { skin: 0xe7c09a, hair: 0xc2c7ce, tunic: 0x1d3557, tunicDark: 0x13243d, trousers: 0xc9a44a, boots: 0x2a2118, accent: 0xffd46a, trim: 0xd9b24c, beard: true, robe: true, weapon: 'scroll' },
  vespera: { skin: 0xe9d7de, hair: 0x120f17, tunic: 0x4b1d64, tunicDark: 0x2c1240, trousers: 0x1b1d47, boots: 0x171326, accent: 0x9df5b0, trim: 0x7e3fa8, robe: true, hairLong: true, weapon: 'staff' },
  pip: { skin: 0xf0c9a5, hair: 0xc45d1e, tunic: 0x0e766e, tunicDark: 0x0a514c, trousers: 0xe7d9b8, boots: 0x4a3324, accent: 0xf7e7c0, apron: 0xf3e8cf, hairLong: false },
  thorne: { skin: 0xb59468, hair: 0xd8d5cd, tunic: 0x5a1f2e, tunicDark: 0x3c1420, trousers: 0x7a5a2f, boots: 0x2a2118, accent: 0xd9ae4f, trim: 0xd9ae4f, robe: true, beard: true, weapon: 'scroll' },
  garrick: { skin: 0xc99168, hair: 0x35261b, tunic: 0x2b2c30, tunicDark: 0x1e1f23, trousers: 0x3a2a1e, boots: 0x241a12, accent: 0xf2a45a, trim: 0x8a8f96, apron: 0x3a271a, beard: true, weapon: 'smithHammer' },
  roland: { skin: 0xd29a6b, hair: 0x8a3e1c, tunic: 0xaeb8c2, tunicDark: 0x7d8995, trousers: 0x8c2a32, boots: 0x2e333b, accent: 0xd9b25f, trim: 0x9aa6b2, helmet: true, weapon: 'spear' },
  maren: { skin: 0xedc9a6, hair: 0xe0bd76, tunic: 0x1f5a3a, tunicDark: 0x16422a, trousers: 0x5a3f28, boots: 0x3d2a1c, accent: 0x8fe08a, trim: 0xc8b06a, hood: true, hairLong: true, weapon: 'bow', scale: 0.96 },
  farmer_barnaby: { skin: 0xc88e5c, hair: 0x8a6a42, tunic: 0xc9a04c, tunicDark: 0x997634, trousers: 0x5a4129, boots: 0x3d2a1c, accent: 0xf0d58a, trim: 0xd9b65a, apron: 0xd1b777, beard: true, weapon: 'staff', scale: 0.98 },
  thrain: { skin: 0xd59a6c, hair: 0xb85a2a, tunic: 0x6e4a2f, tunicDark: 0x4a3020, trousers: 0x2e2925, boots: 0x241c16, accent: 0xffcf8a, trim: 0x67c6ff, helmet: true, beard: true, apron: 0x5a3524, weapon: 'hammer', scale: 0.84 },
  bank: { skin: 0xf2d0ac, hair: 0x6e4527, tunic: 0x1b2f55, tunicDark: 0x12213d, trousers: 0x3c342a, boots: 0x231c16, accent: 0xe3bd57, trim: 0xc9a03e, robe: true, weapon: 'scroll' },
  bank_dwarf: { skin: 0xc49a6c, hair: 0x2f3035, tunic: 0x4a5866, tunicDark: 0x313c47, trousers: 0x2b3138, boots: 0x1d1814, accent: 0xf2c65c, trim: 0xd9b24c, beard: true, scale: 0.88 },
  dwarf_provisioner: { skin: 0xd9ae8c, hair: 0xa6542c, tunic: 0x5f6b3a, tunicDark: 0x424c28, trousers: 0x3d3428, boots: 0x2e241c, accent: 0xf2c66a, trim: 0xc8b06a, apron: 0xe6d2a8, beard: true, scale: 0.84 },
  vaelen: { skin: 0xb88255, hair: 0xe8ebf0, tunic: 0x2ba6c4, tunicDark: 0x1a708a, trousers: 0xe8e2cf, boots: 0x2a2438, accent: 0xf1ead6, trim: 0xf1ead6, robe: true, hairLong: true, weapon: 'tome' },
  trailhead_keeper: { skin: 0xdcaa80, hair: 0x7a4a2a, tunic: 0x3d6b4a, tunicDark: 0x294a33, trousers: 0xe6d7b8, boots: 0x3d2a1c, accent: 0xf7e7c0, apron: 0xf3e8cf, scale: 0.96 },
  quartermaster: { skin: 0xb8845c, hair: 0x3a2418, tunic: 0x5c4030, tunicDark: 0x3c281e, trousers: 0x2c2a2a, boots: 0x1d1612, accent: 0xc98f54, trim: 0x8a949e, apron: 0x4a3020, beard: true, scale: 0.86, weapon: 'smithHammer' },
  trailhead_bank: { skin: 0xd0a07a, hair: 0xd8b878, tunic: 0x1f5a3f, tunicDark: 0x14402c, trousers: 0xc2a36b, boots: 0x3d2a1c, accent: 0xe7c46a, trim: 0xc8b06a, scale: 0.96 },
  waystation_smith: { skin: 0xc18a60, hair: 0x1c1a1b, tunic: 0x3a2e24, tunicDark: 0x261e18, trousers: 0x2d2520, boots: 0x1b1512, accent: 0xf97316, trim: 0xb87333, apron: 0x2e2119, beard: true, weapon: 'smithHammer' },
  astral_lyra: { skin: 0xe8d6cd, hair: 0xc4b5fd, tunic: 0x3b3a7a, tunicDark: 0x26254f, trousers: 0x2c2b55, boots: 0x1c1a2e, accent: 0xf0e9ff, trim: 0xc4b5fd, robe: true, hairLong: true, weapon: 'staff' },
  fisherman_pike: { skin: 0xd6a27a, hair: 0xb8c0c8, tunic: 0x2b5a66, tunicDark: 0x1e404a, trousers: 0x6b5a44, boots: 0x2e241c, accent: 0xfbbf24, trim: 0xd9c9a0, beard: true, weapon: 'spear' },
  prospector_durnik: { skin: 0xd9a474, hair: 0x7c3f22, tunic: 0x6b5238, tunicDark: 0x4a3826, trousers: 0x34302b, boots: 0x211a15, accent: 0xf2c65c, trim: 0xc8a25a, beard: true, scale: 0.88, weapon: 'smithHammer' },
};

// ---------------------------------------------------------------------------
// Named NPC GLB rigs (KayKit Adventurer / Quaternius Robot)
// ---------------------------------------------------------------------------

export interface NamedNpcRig {
  model: GltfKey;
  height: number;
  /** Extra horizontal scale (Thrain is 0.9x height, 1.15x width). */
  widthScale?: number;
  hideBuiltIn: 'none' | 'handItems' | 'all';
  palette: GltfPaletteOverrides;
  role: string;
  outfit: string;
  gear: string[];
  cape?: {
    color: number;
    trim: number;
    length?: number;
    width?: number;
    hood?: boolean;
    emblem?: 'mastery' | 'medallion';
  };
}

/** Role-specific rig, outfit colours and socketed gear for every named NPC. */
export const NAMED_NPC_RIGS: Record<string, NamedNpcRig> = {
  quests: {
    model: 'char.mage',
    height: 1.84,
    // Hide the oversized built-in mage hat so it never clips into the mantle.
    hideBuiltIn: 'all',
    palette: { skin: 0xe7c09a, hair: 0xc2c7ce, shirt: 0x1d3557, pants: 0xc9a44a },
    role: 'Mayor Aldric',
    outfit: 'royal navy & gold scholar tunic',
    gear: ['scroll', 'navyGoldMantle'],
    cape: { color: 0x1d3557, trim: 0xd9b24c, length: 0.64, width: 0.64, emblem: 'medallion' },
  },
  garrick: {
    model: 'char.barbarian',
    height: 1.86,
    hideBuiltIn: 'all',
    palette: { skin: 0xc99168, hair: 0x35261b, shirt: 0x2b2c30, pants: 0x3a2a1e },
    role: 'Garrick Ironhand',
    outfit: 'dark leather blacksmith apron over charcoal tunic',
    gear: ['smithingHammer'],
  },
  roland: {
    model: 'char.knight',
    height: 1.88,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xd29a6b, hair: 0x8a3e1c, shirt: 0xaeb8c2, pants: 0x8c2a32 },
    role: 'Captain Roland',
    outfit: 'steel plate & crimson crest with steel sword and kite shield',
    gear: ['steelSword', 'kiteShield'],
    cape: { color: 0x7e1f2a, trim: 0xaeb8c2, length: 0.72, width: 0.58 },
  },
  store: {
    model: 'char.rogue',
    height: 1.74,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xf0c9a5, hair: 0xc45d1e, shirt: 0x0e766e, pants: 0xe7d9b8 },
    role: 'Merchant Pip',
    outfit: 'emerald-teal & cream merchant vest',
    gear: ['outfitterSatchel'],
  },
  mastery_vendor: {
    model: 'char.knight',
    height: 1.88,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xb59468, hair: 0xd8d5cd, shirt: 0x5a1f2e, pants: 0x7a5a2f },
    role: 'Guildmaster Thorne',
    outfit: 'deep burgundy & bronze master tunic with gold-trimmed Mastery Skill Cape',
    gear: ['masteryCape', 'masteryHalberd'],
    cape: { color: 0x4a1828, trim: 0xd9ae4f, length: 1.32, width: 0.64, emblem: 'mastery' },
  },
  maren: {
    model: 'char.ranger',
    height: 1.78,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xedc9a6, hair: 0xe0bd76, shirt: 0x1f5a3a, pants: 0x5a3f28 },
    role: 'Maren Swiftbow',
    outfit: 'forest-green hooded cloak & bark-brown leather jerkin with Oak Longbow',
    gear: ['oakBow', 'forestCloak'],
    cape: { color: 0x1d4a30, trim: 0x5b9a62, length: 1.28, width: 0.58, hood: true },
  },
  farmer_barnaby: {
    model: 'char.ranger',
    height: 1.78,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xc88e5c, hair: 0x8a6a42, shirt: 0xc9a04c, pants: 0x5a4129 },
    role: 'Farmer Barnaby',
    outfit: 'straw-amber farm tunic & brown trousers with pitchfork',
    gear: ['pitchfork'],
  },
  slayer: {
    model: 'char.mage',
    height: 1.82,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xe9d7de, hair: 0x120f17, shirt: 0x4b1d64, pants: 0x1b1d47 },
    role: 'Vespera',
    outfit: 'deep plum-violet & midnight-indigo mage robes with glowing alchemy staff',
    gear: ['alchemyStaff', 'slayerCloak'],
    cape: { color: 0x2a1745, trim: 0x7e3fa8, length: 1.05, width: 0.56 },
  },
  thrain: {
    model: 'char.barbarian',
    height: 1.638,
    widthScale: 1.15,
    hideBuiltIn: 'all',
    palette: { skin: 0xd59a6c, hair: 0xb85a2a, shirt: 0x6e4a2f, pants: 0x2e2925 },
    role: 'Thrain Deepdelver',
    outfit: 'russet-copper braided beard, bronze mining gear, horned helm & mithril pickaxe',
    gear: ['hornedHelm', 'mithrilPickaxe'],
  },
  bank: {
    model: 'char.mage',
    height: 1.84,
    hideBuiltIn: 'all',
    palette: { skin: 0xf2d0ac, hair: 0x6e4527, shirt: 0x1b2f55, pants: 0x3c342a },
    role: 'Master Banker Julian',
    outfit: 'royal navy & antique gold scholar-merchant tunic',
    gear: ['scroll', 'navyGoldMantle'],
    cape: { color: 0x1b2f55, trim: 0xe3bd57, length: 0.78, width: 0.6, emblem: 'medallion' },
  },
  bank_dwarf: {
    model: 'char.barbarian',
    height: 1.628,
    widthScale: 1.12,
    hideBuiltIn: 'all',
    palette: { skin: 0xc49a6c, hair: 0x2f3035, shirt: 0x4a5866, pants: 0x2b3138 },
    role: 'Vault Keeper Borin',
    outfit: 'charcoal-grey braided beard, slate-and-gold mining vest',
    gear: [],
  },
  dwarf_provisioner: {
    model: 'char.barbarian',
    height: 1.66,
    widthScale: 1.1,
    hideBuiltIn: 'all',
    palette: { skin: 0xd9ae8c, hair: 0xa6542c, shirt: 0x5f6b3a, pants: 0x3d3428 },
    role: 'Brakk Copperkettle',
    outfit: 'flour-dusted olive provisioner apron',
    gear: [],
  },
  archivist: {
    model: 'char.mage',
    height: 1.84,
    hideBuiltIn: 'all',
    palette: { skin: 0xb88255, hair: 0xe8ebf0, shirt: 0x2ba6c4, pants: 0xe8e2cf },
    role: 'Archivist Vaelen',
    outfit: 'celestial cyan & ivory scholar robes with Aether staff',
    gear: ['aetherStaff', 'scholarMantle'],
    cape: { color: 0x1d7f9c, trim: 0xf1ead6, length: 0.82, width: 0.6 },
  },
  tech_vendor: {
    model: 'robot.cyberHound',
    height: 1.28,
    hideBuiltIn: 'none',
    palette: {},
    role: 'Unit K-9 "Kestrel"',
    outfit: 'chrome & cobalt CyberHound frame with glowing cyan optics',
    gear: ['cyanVisor'],
  },
  trailhead_keeper: {
    model: 'char.rogue',
    height: 1.77,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xdcaa80, hair: 0x7a4a2a, shirt: 0x3d6b4a, pants: 0xe6d7b8 },
    role: 'Elinor Hearthwood',
    outfit: 'forest-green inn keeper vest & cream apron',
    gear: ['innkeeperApron', 'scroll'],
  },
  quartermaster: {
    model: 'char.knight',
    height: 1.56,
    widthScale: 1.1,
    hideBuiltIn: 'all',
    palette: { skin: 0xb8845c, hair: 0x3a2418, shirt: 0x5c4030, pants: 0x2c2a2a },
    role: 'Dwarf Forge Vendor',
    outfit: 'soot-brown dwarf forge apron with steel helmet and smith hammer',
    gear: ['hornedHelm', 'smithingHammer'],
  },
  trailhead_bank: {
    model: 'char.ranger',
    height: 1.76,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xd0a07a, hair: 0xd8b878, shirt: 0x1f5a3f, pants: 0xc2a36b },
    role: 'Tamsin Greenbough',
    outfit: 'ranger bank teller green & gold vest',
    gear: ['outfitterSatchel'],
  },
  waystation_smith: {
    model: 'char.barbarian',
    height: 1.86,
    hideBuiltIn: 'all',
    palette: { skin: 0xc18a60, hair: 0x1c1a1b, shirt: 0x3a2e24, pants: 0x2d2520 },
    role: 'Dagan Emberstoke',
    outfit: 'soot-dark leather apron with ember-orange trim & smith hammer',
    gear: ['smithingHammer'],
  },
  astral_lyra: {
    model: 'char.mage',
    height: 1.78,
    hideBuiltIn: 'all',
    palette: { skin: 0xe8d6cd, hair: 0xc4b5fd, shirt: 0x3b3a7a, pants: 0x2c2b55 },
    role: 'Astral Wayfinder Lyra',
    outfit: 'starlight-violet astral robes with silver mantle',
    gear: ['scroll'],
    cape: { color: 0x322f6e, trim: 0xc4b5fd, length: 0.86, width: 0.58, emblem: 'medallion' },
  },
  fisherman_pike: {
    model: 'char.ranger',
    height: 1.78,
    hideBuiltIn: 'handItems',
    palette: { skin: 0xd6a27a, hair: 0xb8c0c8, shirt: 0x2b5a66, pants: 0x6b5a44 },
    role: 'Old Fisherman Pike',
    outfit: 'sea-teal oilskin coat with weathered deck boots',
    gear: [],
  },
  prospector_durnik: {
    model: 'char.barbarian',
    height: 1.64,
    widthScale: 1.12,
    hideBuiltIn: 'all',
    palette: { skin: 0xd9a474, hair: 0x7c3f22, shirt: 0x6b5238, pants: 0x34302b },
    role: 'Prospector Durnik',
    outfit: 'dusty ochre prospecting coat with pickaxe',
    gear: ['smithingHammer'],
  },
};

const NPC_TORSO_PART = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, name: string): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
};

/**
 * Builds a cape/mantle/cloak with contrasting trim around the origin and sockets it
 * directly to the chest/spine bone so it moves with the skeleton Idle animation.
 * A hood is socketed separately to the Head bone. Never added to the stationary NPC root.
 */
function addNpcCape(actor: GltfActor, stationId: string, rig: NamedNpcRig): void {
  const spec = rig.cape;
  if (!spec) return;
  const width = spec.width ?? 0.58;
  const length = spec.length ?? 1.15;
  const clothMat = gameMaterial(spec.color, { roughness: 0.9 });
  const trimMat = gameMaterial(spec.trim, { roughness: 0.45, metalness: 0.35 });
  const cape = new THREE.Group();
  cape.name = `NpcCape-${stationId}`;
  const panel = new THREE.Group();
  panel.position.set(0, 0, -0.1);
  panel.rotation.x = -0.08;
  cape.add(panel);
  NPC_TORSO_PART(panel, new THREE.BoxGeometry(width, length, 0.045), clothMat, 0, -length / 2, 0, `NpcCapePanel-${stationId}`);
  NPC_TORSO_PART(panel, new THREE.BoxGeometry(width + 0.04, 0.1, 0.062), trimMat, 0, -length + 0.045, -0.004, `NpcCapeTrim-${stationId}`);
  if (spec.emblem === 'mastery') {
    const emblem = NPC_TORSO_PART(panel, new THREE.OctahedronGeometry(0.15, 0), trimMat, 0, -length * 0.4, -0.045, `NpcMasteryEmblem-${stationId}`);
    emblem.scale.set(0.85, 1.15, 0.32);
    for (const side of [-1, 1] as const) {
      NPC_TORSO_PART(panel, new THREE.BoxGeometry(0.035, length * 0.7, 0.052), trimMat, side * (width * 0.32), -length * 0.46, -0.004, `NpcCapeStripe-${stationId}`);
    }
  }
  // Shoulder mantle that covers the cape clasp on the front and back.
  const collar = NPC_TORSO_PART(cape, new THREE.BoxGeometry(width + 0.16, 0.14, 0.36), clothMat, 0, 0.035, -0.04, `NpcCapeCollar-${stationId}`);
  collar.rotation.x = 0.1;
  NPC_TORSO_PART(cape, new THREE.BoxGeometry(width + 0.19, 0.045, 0.39), trimMat, 0, -0.045, -0.04, `NpcCapeCollarTrim-${stationId}`);
  if (spec.emblem === 'medallion') {
    const medal = NPC_TORSO_PART(cape, new THREE.OctahedronGeometry(0.085, 0), trimMat, 0, -length * 0.5, 0.09, `NpcMedallion-${stationId}`);
    medal.scale.set(0.9, 1.15, 0.45);
    NPC_TORSO_PART(cape, new THREE.BoxGeometry(0.28, 0.035, 0.025), trimMat, 0, -length * 0.5 + 0.11, 0.085, `NpcMantleChain-${stationId}`);
  }
  actor.attachGear(['chest', 'spine', 'Spine2', 'Torso'], cape, {
    fit: Math.max(width + 0.16, length + 0.1),
    position: [0, 0.18, 0],
    rotation: [0.08, 0, 0],
  });
  if (spec.hood) {
    const hood = new THREE.Group();
    hood.name = `NpcHood-${stationId}`;
    const shell = NPC_TORSO_PART(hood, new THREE.SphereGeometry(0.215, 8, 5, 0, TAU, 0, Math.PI * 0.6), clothMat, 0, 0, 0, `NpcHoodShell-${stationId}`);
    shell.scale.set(1.02, 1.06, 0.95);
    actor.attachGear(['head', 'Head'], hood, { fit: 0.62, seat: true });
  }
}

/** Builds a custom held prop around the grip origin (geometries run along +Y). */
function makeHalberd(bladeColor = 0x8c2a32, metalColor = 0xc3ccd6, woodColor = 0x5a3f28): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcHalberd';
  const wood = gameMaterial(woodColor, { roughness: 0.9 });
  const steel = gameMaterial(metalColor, { roughness: 0.35, metalness: 0.55 });
  const blue = gameMaterial(bladeColor, { roughness: 0.45, metalness: 0.3 });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.028, 0.035, 2.2, 6), wood, 0, 0.66, 0, 'HalberdShaft');
  NPC_TORSO_PART(group, new THREE.ConeGeometry(0.09, 0.38, 5), steel, 0, 1.92, 0, 'HalberdSpearTip');
  const axe = NPC_TORSO_PART(group, new THREE.BoxGeometry(0.3, 0.36, 0.055), blue, 0.19, 1.64, 0, 'HalberdAxeBlade');
  axe.rotation.z = -0.12;
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.36, 0.05, 0.075), steel, 0.09, 1.84, 0, 'HalberdBladeRail');
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.2, 0.055, 0.075), steel, 0, 1.73, 0, 'HalberdGuard');
  const hook = NPC_TORSO_PART(group, new THREE.ConeGeometry(0.07, 0.26, 4), steel, -0.15, 1.64, 0, 'HalberdHook');
  hook.rotation.z = Math.PI / 2;
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.09, 0.08, 0.09), blue, 0, 0.9, 0, 'HalberdGripBand');
  return group;
}

function makeSmithHammer(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcSmithHammer';
  const wood = gameMaterial(0x6b482e, { roughness: 0.9 });
  const iron = gameMaterial(0x69737e, { roughness: 0.4, metalness: 0.55 });
  const ember = gameMaterial(0xf2a45a, { emissive: 0x7a3a12, emissiveIntensity: 0.5, roughness: 0.5 });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.032, 0.04, 0.86, 6), wood, 0, 0.22, 0, 'HammerHandle');
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.34, 0.17, 0.19), iron, 0, 0.65, 0, 'HammerHead');
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.38, 0.045, 0.21), ember, 0, 0.65, 0, 'HammerBand');
  return group;
}

function makePickaxe(metalColor = 0x67c6ff, trimColor = 0xd2a84c): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcMiningPickaxe';
  const wood = gameMaterial(0x5a3f2a, { roughness: 0.9 });
  const iron = gameMaterial(metalColor, { roughness: 0.35, metalness: 0.55 });
  const gold = gameMaterial(trimColor, { roughness: 0.45, metalness: 0.4 });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.032, 0.038, 1.28, 6), wood, 0, 0.29, 0, 'PickaxeHandle');
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.56, 0.1, 0.13), iron, 0, 0.91, 0, 'PickaxeHead');
  for (const side of [-1, 1] as const) {
    const tip = NPC_TORSO_PART(group, new THREE.ConeGeometry(0.07, 0.32, 4), iron, side * 0.4, 0.88, 0, `PickaxeTip-${side < 0 ? 'L' : 'R'}`);
    tip.rotation.z = side < 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.1, 0.075, 0.1), gold, 0, 0.91, 0, 'PickaxeBand');
  return group;
}

function makeAetherStaff(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcAetherStaff';
  const wood = gameMaterial(0x4b382a, { roughness: 0.85 });
  const gold = gameMaterial(0xc9a44a, { roughness: 0.4, metalness: 0.4 });
  const aether = gameMaterial(0xc9b6ff, {
    emissive: 0x8f6bff,
    emissiveIntensity: 2.4,
    transparent: true,
    opacity: 0.96,
  });
  const halo = new THREE.MeshBasicMaterial({
    color: 0x9f8cff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.03, 0.04, 1.86, 6), wood, 0, 0.48, 0, 'AetherStaffShaft');
  NPC_TORSO_PART(group, new THREE.TorusGeometry(0.16, 0.035, 5, 12), gold, 0, 1.5, 0, 'AetherStaffRing');
  const ring2 = NPC_TORSO_PART(group, new THREE.TorusGeometry(0.11, 0.024, 4, 10), gold, 0, 1.5, 0, 'AetherStaffInnerRing');
  ring2.rotation.x = Math.PI / 2;
  const crystal = NPC_TORSO_PART(group, new THREE.OctahedronGeometry(0.16, 0), aether, 0, 1.56, 0, 'AetherStaffCrystal');
  crystal.scale.set(0.78, 1.35, 0.78);
  const aura = NPC_TORSO_PART(group, new THREE.OctahedronGeometry(0.22, 0), halo, 0, 1.56, 0, 'AetherStaffGlow');
  aura.scale.set(0.85, 1.4, 0.85);
  const light = new THREE.PointLight(0x9b7bff, 2.6, 4.2, 1.7);
  light.position.set(0, 1.56, 0);
  group.add(light);
  return group;
}

function makeAlchemyStaff(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcAlchemyStaff';
  const wood = gameMaterial(0x2d2230, { roughness: 0.86 });
  const brass = gameMaterial(0xb08a48, { roughness: 0.42, metalness: 0.45 });
  const toxGreen = gameMaterial(0xa8f5b8, {
    emissive: 0x22c55e,
    emissiveIntensity: 2.4,
    transparent: true,
    opacity: 0.96,
  });
  const halo = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.03, 0.04, 1.92, 6), wood, 0, 0.5, 0, 'AlchemyStaffShaft');
  NPC_TORSO_PART(group, new THREE.TorusGeometry(0.16, 0.032, 5, 12), brass, 0, 1.54, 0, 'AlchemyStaffRing');
  NPC_TORSO_PART(group, new THREE.TorusGeometry(0.11, 0.022, 4, 10), brass, 0, 1.54, 0, 'AlchemyStaffInnerRing').rotation.x = Math.PI / 2;
  NPC_TORSO_PART(group, new THREE.OctahedronGeometry(0.16, 0), toxGreen, 0, 1.58, 0, 'AlchemyStaffVial').scale.set(0.8, 1.35, 0.8);
  NPC_TORSO_PART(group, new THREE.OctahedronGeometry(0.23, 0), halo, 0, 1.58, 0, 'AlchemyStaffGlow').scale.set(0.88, 1.42, 0.88);
  for (const side of [-1, 1] as const) {
    NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.055, 0.07, 0.16, 6), toxGreen, side * 0.2, 1.34, 0.02, `AlchemyStaffVial-${side < 0 ? 'L' : 'R'}`);
    NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.062, 0.062, 0.035, 6), brass, side * 0.2, 1.43, 0.02, `AlchemyStaffCork-${side < 0 ? 'L' : 'R'}`);
  }
  const light = new THREE.PointLight(0x22c55e, 2.4, 4.0, 1.7);
  light.position.set(0, 1.58, 0);
  group.add(light);
  return group;
}

function makePitchfork(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcPitchfork';
  const wood = gameMaterial(0x7a5a36, { roughness: 0.9 });
  const steel = gameMaterial(0xaab4be, { roughness: 0.42, metalness: 0.5 });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.03, 0.038, 2.05, 6), wood, 0, 0.5, 0, 'PitchforkShaft');
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.42, 0.06, 0.08), steel, 0, 1.5, 0, 'PitchforkCrossbar');
  for (const side of [-1, 0, 1] as const) {
    const tine = NPC_TORSO_PART(group, new THREE.ConeGeometry(0.035, 0.42, 4), steel, side * 0.17, 1.71, 0, `PitchforkTine-${side}`);
    tine.rotation.z = side * -0.04;
  }
  return group;
}

function makeHornedHelm(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcHornedHelm';
  const iron = gameMaterial(0x7a8591, { roughness: 0.45, metalness: 0.5 });
  const dark = gameMaterial(0x404852, { roughness: 0.5, metalness: 0.45 });
  const horn = gameMaterial(0xe7dcc2, { roughness: 0.8 });
  const gold = gameMaterial(0xc9a44a, { roughness: 0.4, metalness: 0.4 });
  const dome = NPC_TORSO_PART(group, new THREE.SphereGeometry(0.4, 8, 5, 0, TAU, 0, Math.PI / 2), iron, 0, 0.02, 0, 'HornedHelmDome');
  dome.scale.set(1, 0.86, 1);
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.41, 0.43, 0.14, 8), dark, 0, 0.05, 0, 'HornedHelmBand');
  NPC_TORSO_PART(group, new THREE.BoxGeometry(0.07, 0.24, 0.06), gold, 0, 0.02, 0.4, 'HornedHelmNoseGuard');
  for (const side of [-1, 1] as const) {
    const h = NPC_TORSO_PART(group, new THREE.ConeGeometry(0.1, 0.44, 6), horn, side * 0.46, 0.26, 0, `HornedHelmHorn-${side < 0 ? 'L' : 'R'}`);
    h.rotation.z = side * -1.05;
    const hornTip = NPC_TORSO_PART(group, new THREE.ConeGeometry(0.052, 0.16, 5), gold, side * 0.6, 0.36, 0, `HornedHelmHornTip-${side < 0 ? 'L' : 'R'}`);
    hornTip.rotation.z = side * -1.35;
  }
  return group;
}

function makeScroll(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NpcMerchantScroll';
  const paper = gameMaterial(0xf0e2c2, { roughness: 0.9 });
  const ribbon = gameMaterial(0xb53c2e, { roughness: 0.7 });
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.09, 0.09, 0.44, 8), paper, 0, 0, 0, 'ScrollPaper');
  NPC_TORSO_PART(group, new THREE.CylinderGeometry(0.1, 0.1, 0.07, 8), ribbon, 0, 0, 0, 'ScrollRibbon');
  return group;
}

function addNpcCostume(actor: GltfActor, stationId: string, rig: NamedNpcRig): void {
  addNpcCape(actor, stationId, rig);
  const chestBone = ['chest', 'spine', 'Spine2', 'Torso'];
  if (stationId === 'garrick' || stationId === 'waystation_smith') {
    const apron = new THREE.Group();
    apron.name = 'NpcLeatherApron';
    const emberSmith = stationId === 'waystation_smith';
    const leather = gameMaterial(emberSmith ? 0x2e2119 : 0x3a271a, { roughness: 0.92 });
    const darkLeather = gameMaterial(0x1b1410, { roughness: 0.95 });
    const brass = gameMaterial(emberSmith ? 0xf97316 : 0x9a7a44, { roughness: 0.5, metalness: 0.35, emissive: emberSmith ? 0x7a2f08 : 0x000000, emissiveIntensity: emberSmith ? 0.4 : 0 });
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.44, 0.68, 0.055), leather, 0, 0, 0.025, 'ApronBib');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.48, 0.07, 0.07), darkLeather, 0, 0.22, 0.03, 'ApronBelt');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.17, 0.13, 0.03), darkLeather, 0, -0.1, 0.065, 'ApronPocket');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.035, 0.28, 0.04), darkLeather, 0.14, 0.42, 0.01, 'ApronStrapR');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.035, 0.28, 0.04), darkLeather, -0.14, 0.42, 0.01, 'ApronStrapL');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.09, 0.09, 0.04), brass, 0, 0.22, 0.08, 'ApronBuckle');
    if (emberSmith) {
      NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.46, 0.045, 0.064), brass, 0, -0.3, 0.028, 'ApronEmberTrim');
    }
    // Socket the leather apron directly to the chest bone (never the stationary NPC root).
    actor.attachGear(chestBone, apron, { fit: 0.78, position: [0, -0.15, 0.12] });
  }
  if (stationId === 'trailhead_keeper') {
    const apron = new THREE.Group();
    apron.name = 'NpcInnkeeperApron';
    const cream = gameMaterial(0xf3e8cf, { roughness: 0.93 });
    const forest = gameMaterial(0x2f5a3f, { roughness: 0.88 });
    const brass = gameMaterial(0xd9b24c, { roughness: 0.45, metalness: 0.35 });
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.43, 0.72, 0.055), cream, 0, 0, 0.028, 'InnApronBib');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.47, 0.07, 0.07), forest, 0, 0.22, 0.032, 'InnApronBelt');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.18, 0.14, 0.03), cream, 0, -0.1, 0.068, 'InnApronPocket');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.04, 0.28, 0.04), forest, 0.14, 0.42, 0.012, 'InnApronStrapR');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.04, 0.28, 0.04), forest, -0.14, 0.42, 0.012, 'InnApronStrapL');
    NPC_TORSO_PART(apron, new THREE.BoxGeometry(0.08, 0.08, 0.04), brass, 0, 0.22, 0.082, 'InnApronBuckle');
    // Socket the innkeeper apron directly to the chest bone.
    actor.attachGear(chestBone, apron, { fit: 0.8, position: [0, -0.15, 0.12] });
  }
  if (stationId === 'store' || stationId === 'trailhead_bank') {
    const satchel = new THREE.Group();
    satchel.name = 'NpcOutfitterSatchel';
    const tan = gameMaterial(0xb98d58, { roughness: 0.9 });
    const brown = gameMaterial(0x7a5332, { roughness: 0.9 });
    const bag = NPC_TORSO_PART(satchel, new THREE.BoxGeometry(0.23, 0.25, 0.14), tan, 0.25, -0.2, 0.02, 'SatchelBag');
    bag.rotation.y = 0.3;
    const strap = NPC_TORSO_PART(satchel, new THREE.BoxGeometry(0.06, 0.62, 0.035), brown, 0.04, 0.02, 0.12, 'SatchelStrap');
    strap.rotation.z = -0.78;
    NPC_TORSO_PART(satchel, new THREE.BoxGeometry(0.16, 0.07, 0.15), brown, 0.25, -0.13, 0.045, 'SatchelFlap').rotation.y = 0.3;
    // Socket the satchel to the torso/chest bone so it follows the animated body.
    actor.attachGear(chestBone, satchel, { fit: 0.62, position: [0, 0.02, 0.04] });
  }
}

function attachNpcGear(actor: GltfActor, stationId: string): void {
  const rightHand = ['handslot.r', 'Palm.R'];
  const leftHand = ['handslot.l', 'Palm.L'];
  switch (stationId) {
    case 'quests': {
      const scroll = makeScroll();
      actor.attachGear(leftHand, scroll, { rotation: [0, 0, Math.PI / 2], fit: 0.42 });
      break;
    }
    case 'garrick':
    case 'waystation_smith': {
      actor.attachGear(rightHand, makeSmithHammer(), { fit: 0.94 });
      break;
    }
    case 'roland': {
      // Steel sword in the right hand and a crimson-trimmed kite shield in the left.
      const sword = cloneGltfModel('weapon.sword1h');
      if (sword) {
        tintGltfObject(sword, 0xcbd5e1, 0.55);
        actor.attachGear(rightHand, sword, { fit: 0.92 });
      }
      const shield = cloneGltfModel('shield.badge');
      if (shield) {
        tintGltfObject(shield, 0x9aa6b2, 0.5);
        actor.attachGear(leftHand, shield, { fit: 0.94 });
      }
      break;
    }
    case 'mastery_vendor': {
      // Mastery halberd with burgundy axe blade and bronze fittings.
      actor.attachGear(rightHand, makeHalberd(0x6e2233, 0xd9ae4f, 0x4a3626), { fit: 2.25 });
      break;
    }
    case 'maren': {
      const bow = cloneGltfModel('bow.wooden');
      if (bow) {
        tintGltfObject(bow, 0xb98a52, 0.55, /DarkWood|LightWood/i);
        actor.attachGear(leftHand, bow, { rotation: [0, 0, Math.PI / 2], fit: 1.12 });
      }
      break;
    }
    case 'slayer': {
      // Vespera's glowing toxic-green alchemy staff.
      actor.attachGear(rightHand, makeAlchemyStaff(), { fit: 2.1 });
      break;
    }
    case 'thrain': {
      actor.attachGear(['head', 'Head'], makeHornedHelm(), { fit: 0.95, seat: true });
      actor.attachGear(rightHand, makePickaxe(0x67c6ff, 0xb9c7d4), { fit: 1.16 });
      break;
    }
    case 'archivist': {
      actor.attachGear(rightHand, makeAetherStaff(), { fit: 2.1 });
      break;
    }
    case 'farmer_barnaby': {
      actor.attachGear(rightHand, makePitchfork(), { fit: 1.72 });
      break;
    }
    case 'trailhead_keeper': {
      const ledger = makeScroll();
      actor.attachGear(leftHand, ledger, { rotation: [0, 0, Math.PI / 2], fit: 0.42 });
      break;
    }
    default:
      break;
  }
}

/**
 * Spawns a named NPC's real GLB rig (KayKit Adventurer / Quaternius robot) with
 * role outfit colours and socketed gear. Returns null when the asset is missing.
 */
export function attachNamedNpcGltf(
  this: WorldBuilderThis,
  group: THREE.Group,
  stationId: string,
  x = 0,
  z = 0,
  fallbackNpc?: THREE.Object3D | null,
): GltfActor | null {
  const rig = NAMED_NPC_RIGS[stationId];
  if (!rig || !hasGltf(rig.model)) return null;
  try {
    // Humanoid rigs are authored at 2.37 units then rendered 0.78x down (~1.85
    // tall); non-humanoid robots keep 1x. Costumes are authored in final-height
    // units inside a compensating wrapper so every piece stays proportional.
    const humanoidScale = rig.model.startsWith('robot.') ? 1 : HUMANOID_WORLD_SCALE;
    // Every non-robot NPC gets the shared KayKit Rig_Medium clip set so Idle always binds
    // (including KayKit rigs that ship without embedded clips).
    const actor = new GltfActor(rig.model, {
      height: rig.height / humanoidScale,
      name: `NpcGltf-${stationId}`,
      hideBuiltIn: rig.hideBuiltIn,
      extraAnimations: !rig.model.startsWith('robot.') ? getSharedRigClips('medium') : undefined,
    });
    const widthScale = rig.widthScale ?? 1;
    actor.group.scale.set(widthScale * humanoidScale, humanoidScale, widthScale * humanoidScale);
    // Palette applied before gear is attached so only the body atlas is recoloured.
    synthPalette(actor, rig);
    addNpcCostume(actor, stationId, rig);
    attachNpcGear(actor, stationId);
    actor.play('idle', { fade: 0, restart: true });
    actor.active = true;
    actor.group.userData.npcStation = stationId;
    actor.group.userData.npcRole = rig.role;
    actor.group.userData.npcModel = rig.model;
    actor.group.userData.npcOutfit = rig.outfit;
    actor.group.userData.npcGear = rig.gear;
    actor.group.userData.npcHeight = rig.height;
    if (rig.widthScale) actor.group.userData.npcWidthScale = rig.widthScale;
    const holder = new THREE.Group();
    holder.name = `Station-NpcRig-${stationId}`;
    holder.position.set(x, 0, z);
    holder.add(actor.group);
    group.add(holder);
    // Strictly ONE character mesh per NPC: delete the procedural fallback after the rig spawns.
    if (fallbackNpc) fallbackNpc.removeFromParent();
    const dynamicRoots = this.gltfDynamicRoots as THREE.Object3D[] | undefined;
    dynamicRoots?.push(actor.group);
    return actor;
  } catch {
    if (fallbackNpc) fallbackNpc.visible = true;
    return null;
  }
}

function synthPalette(actor: GltfActor, rig: NamedNpcRig): boolean {
  if (rig.model.startsWith('robot.')) return false;
  const palette = createGltfPalette(actor, DEFAULT_APPEARANCE, rig.palette);
  if (palette) {
    actor.group.userData.npcPalette = true;
    return true;
  }
  return false;
}

/** Adds the friendly CyberHound robot rig and glowing cyan visor at the tech vendor stall. */
export function attachUnitK9Gltf(this: WorldBuilderThis, parent: THREE.Object3D): GltfActor | null {
  const rig = NAMED_NPC_RIGS.tech_vendor;
  if (!hasGltf(rig.model)) return null;
  try {
    const v = ROBOT_LAYOUT.unitK9;
    const actor = new GltfActor(rig.model, {
      height: rig.height,
      name: 'NpcGltf-tech_vendor',
      hideBuiltIn: 'none',
      extraAnimations: SHARED_IDLE_RIGS.has(rig.model) ? getSharedRigClips('medium') : undefined,
    });
    actor.group.position.set(v.x, 0, v.z - 0.95);
    // Brushed chrome-and-cobalt chassis finish for Unit K-9.
    tintGltfObject(actor.group, 0x7f9cc4, 0.34);
    const visorMat = gameMaterial(0x7df3ff, {
      emissive: 0x38dcff,
      emissiveIntensity: 2.4,
      roughness: 0.3,
      metalness: 0.1,
    });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), visorMat);
    visor.name = 'UnitK9-CyanVisor';
    visor.position.set(0, rig.height * 0.78, 0.4);
    actor.group.add(visor);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.055, 0.07), gameMaterial(0x26343c, { roughness: 0.5, metalness: 0.45 }));
    brow.name = 'UnitK9-VisorFrame';
    brow.position.set(0, rig.height * 0.78 + 0.085, 0.37);
    actor.group.add(brow);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.12), gameMaterial(0x394752, { roughness: 0.5, metalness: 0.45 }));
      ear.name = `UnitK9-Ear-${side < 0 ? 'L' : 'R'}`;
      ear.position.set(side * 0.26, rig.height * 0.86, 0.05);
      ear.rotation.z = side * -0.3;
      actor.group.add(ear);
      const cobalt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.13), gameMaterial(0x2456b8, { roughness: 0.35, metalness: 0.55 }));
      cobalt.name = `UnitK9-CobaltTrim-${side < 0 ? 'L' : 'R'}`;
      cobalt.position.set(side * 0.31, rig.height * 0.86, 0.05);
      cobalt.rotation.z = side * -0.3;
      actor.group.add(cobalt);
    }
    const chrome = gameMaterial(0xdbe6f2, { roughness: 0.26, metalness: 0.72 });
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.34), chrome);
    collar.name = 'UnitK9-ChromeCollar';
    collar.position.set(0, rig.height * 0.66, 0.02);
    actor.group.add(collar);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.08), gameMaterial(0x2e5fb8, { roughness: 0.34, metalness: 0.55 }));
    chest.name = 'UnitK9-CobaltChest';
    chest.position.set(0, rig.height * 0.53, 0.32);
    actor.group.add(chest);
    actor.play('idle', { fade: 0, restart: true });
    actor.active = true;
    actor.group.userData.npcStation = 'tech_vendor';
    actor.group.userData.npcRole = rig.role;
    actor.group.userData.npcModel = rig.model;
    actor.group.userData.npcOutfit = rig.outfit;
    actor.group.userData.npcGear = rig.gear;
    actor.group.userData.npcHeight = rig.height;
    actor.group.userData.npcVisorGlow = 0x38dcff;
    parent.add(actor.group);
    const dynamicRoots = this.gltfDynamicRoots as THREE.Object3D[] | undefined;
    dynamicRoots?.push(actor.group);
    return actor;
  } catch {
    return null;
  }
}

/** Adds the procedural fallback figure for a named station when a GLB actor is unavailable. */
export function addNamedNpcFallbackFigure(group: THREE.Group, stationId: string, x = 0, z = 0, rotationY = 0): THREE.Group | null {
  const style = NPC_FIGURE_STYLES[stationId] ?? (stationId === 'archivist' ? NPC_FIGURE_STYLES.vaelen : undefined);
  if (!style) return null;
  return addNpcFigure(group, style, x, z, rotationY);
}

/** Builds the physical named-NPC figure for a village/faction station. */
export function buildNamedNpcProp(this: WorldBuilderThis, stationId: string): void {
  const st = STATION_BY_ID.get(stationId as (typeof STATIONS)[number]['id']);
  const style = NPC_FIGURE_STYLES[stationId] ?? (stationId === 'archivist' ? NPC_FIGURE_STYLES.vaelen : undefined);
  if (!st || !style) return;
  // Global proximity guard: never stack two named NPC figures within 3 units.
  const duplicateNearby = this.root.children.some((child) => {
    if (!child.name.startsWith('Station-Npc-') && child.name !== 'Station-QuestGiver') return false;
    return Math.hypot(child.position.x - st.x, child.position.z - st.z) < 3.0;
  });
  if (duplicateNearby) return;
  const group = new THREE.Group();
  group.name = `Station-Npc-${stationId}`;
  group.position.set(st.x, 0, st.z);
  // Interior NPCs face their building's open doorway (+z local) instead of the village centre.
  const interiorBuildingId: Record<string, string> = {
    bank: 'bank',
    thrain: 'dwarf-hall',
    bank_dwarf: 'dwarf-vault',
    dwarf_provisioner: 'dwarf-provision',
    trailhead_keeper: 'trailhead-inn',
    waystation_smith: 'waystation-hall',
  };
  const building = interiorBuildingId[stationId] ? FACTION_BUILDINGS.find((b) => b.id === interiorBuildingId[stationId]) : undefined;
  let faceX: number;
  let faceZ: number;
  if (stationId === 'roland') {
    faceX = 0;
    faceZ = 1;
  } else if (stationId === 'astral_lyra') {
    faceX = 1;
    faceZ = 0.5;
  } else if (stationId === 'fisherman_pike') {
    faceX = 1;
    faceZ = 0.1;
  } else if (stationId === 'prospector_durnik') {
    faceX = 0.2;
    faceZ = 1;
  } else if (building) {
    faceX = building.x + Math.sin(building.rotation) * 8 - st.x;
    faceZ = building.z + Math.cos(building.rotation) * 8 - st.z;
  } else {
    faceX = VILLAGE_CENTER.x - st.x;
    faceZ = VILLAGE_CENTER.z - st.z;
  }
  group.rotation.y = Math.atan2(faceX, faceZ);
  this.root.add(group);
  const fallback = addNpcFigure(group, style, 0, 0, 0);
  attachNamedNpcGltf.call(this, group, stationId, 0, 0, fallback);
}

/** Open-air Ranger Bank Booth for Tamsin Greenbough at Sylvan Trailhead Outpost. */
export function buildRangerBankBooth(
  this: WorldBuilderThis,
  x: number,
  z: number,
  stationId = 'trailhead_bank',
): void {
  const group = new THREE.Group();
  group.name = `Station-RangerBankBooth-${stationId}`;
  group.position.set(x, 0, z);
  // Tamsin's trailhead booth faces South directly toward the main dirt road (rotation.y = 0).
  group.rotation.y = stationId === 'trailhead_bank'
    ? 0
    : Math.atan2(-90 - x, 49 - z);
  this.root.add(group);
  const shared = this.shared;
  const wood = shared.plankMats[0];
  const woodDark = shared.plankMats[1];
  const trim = shared.barkDark;
  const iron = gameMaterial(0x4b555e, { roughness: 0.42, metalness: 0.62 });
  const gold = gameMaterial(0xf2c65c, { roughness: 0.34, metalness: 0.62, emissive: 0x6e4a10, emissiveIntensity: 0.32 });
  // Stone footing, raised counter and half-height kiosk walls.
  shadowMesh(group, new THREE.BoxGeometry(3.4, 0.16, 2.5), shared.stoneMats[1], 0, 0.08, -0.05);
  if (stationId === 'trailhead_bank') {
    // Flush 3.6 x 2.4 cobblestone teller apron connects the front counter to the north edge of the dirt road.
    const apronMat = shared.cobbleMats[2];
    const apron = shadowMesh(group, new THREE.BoxGeometry(3.6, 0.06, 2.4), apronMat, 0, 0.03, 2.2);
    apron.name = 'RangerBankTellerApron';
    apron.receiveShadow = true;
    // Low stone kerbs frame the apron without blocking the walkable cobble surface.
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.12, 0.055, 2.4), shared.stoneMats[1], side * 1.74, 0.035, 2.2);
    }
  }
  shadowMesh(group, new THREE.BoxGeometry(2.9, 2.25, 0.16), woodDark, 0, 1.26, -0.95);
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.16, 2.25, 1.65), woodDark, side * 1.45, 1.26, -0.2);
    shadowMesh(group, new THREE.BoxGeometry(0.22, 2.55, 0.22), trim, side * 1.52, 1.3, 0.62);
    shadowMesh(group, new THREE.BoxGeometry(0.3, 0.34, 0.3), shared.stoneMats[2], side * 1.52, 0.21, 0.62);
    shadowMesh(group, new THREE.BoxGeometry(0.22, 2.55, 0.22), trim, side * 1.52, 1.3, -1.0);
  }
  // Heavy teller counter across the open front.
  shadowMesh(group, new THREE.BoxGeometry(2.75, 0.9, 0.66), wood, 0, 0.59, 0.58);
  shadowMesh(group, new THREE.BoxGeometry(2.95, 0.13, 0.84), woodDark, 0, 1.08, 0.58);
  shadowMesh(group, new THREE.BoxGeometry(2.65, 0.08, 0.08), iron, 0, 1.19, 1.0);
  // Iron cage bars and brass rail across the teller window.
  for (let i = 0; i <= 10; i++) {
    const bx = -1.24 + i * 0.248;
    shadowMesh(group, new THREE.CylinderGeometry(0.032, 0.036, 1.22, 5), iron, bx, 1.72, 0.82);
  }
  shadowMesh(group, new THREE.BoxGeometry(2.58, 0.07, 0.07), iron, 0, 2.3, 0.82);
  shadowMesh(group, new THREE.BoxGeometry(2.56, 0.05, 0.06), gold, 0, 1.36, 0.86);
  for (const cx of [-0.85, 0.82]) {
    shadowMesh(group, new THREE.BoxGeometry(0.42, 0.09, 0.28), woodDark, cx, 1.19, 0.52);
    shadowMesh(group, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), gold, cx, 1.26, 0.52);
  }
  // Shingled canopy roof and carved sign with a gold coin crest.
  shadowMesh(group, new THREE.BoxGeometry(3.8, 0.2, 3.1), shared.roofShingle, 0, 2.83, -0.05);
  shadowMesh(group, new THREE.BoxGeometry(3.9, 0.12, 0.22), trim, 0, 2.72, 1.42);
  shadowMesh(group, new THREE.BoxGeometry(1.5, 0.66, 0.12), wood, 0, 3.25, 1.28);
  const disc = shadowMesh(group, new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12), gold, 0, 3.25, 1.38);
  disc.rotation.x = Math.PI / 2;
  shadowMesh(group, new THREE.BoxGeometry(0.06, 0.2, 0.09), gold, 0, 3.25, 1.39);
  shadowMesh(group, new THREE.BoxGeometry(0.2, 0.06, 0.09), gold, 0, 3.25, 1.39);
  // Green ranger banner on the back wall and warm lanterns on the front posts.
  shadowMesh(group, new THREE.BoxGeometry(0.95, 1.35, 0.06), gameMaterial(0x2e6a4f, { roughness: 0.92 }), 0, 1.8, -0.84);
  shadowMesh(group, new THREE.BoxGeometry(0.95, 0.22, 0.07), gold, 0, 2.32, -0.83);
  shadowMesh(group, new THREE.OctahedronGeometry(0.15, 0), gold, 0, 1.85, -0.78).scale.set(0.85, 1.3, 0.3);
  for (const side of [-1, 1]) {
    shadowMesh(group, new THREE.BoxGeometry(0.24, 0.32, 0.24), shared.glowWarm, side * 1.52, 2.18, 0.78);
    shadowMesh(group, new THREE.BoxGeometry(0.32, 0.08, 0.32), iron, side * 1.52, 2.38, 0.78);
  }
  // Ranger bank teller behind the iron counter: real KayKit rig when available.
  const tellerStyle = NPC_FIGURE_STYLES[stationId];
  const tellerFallback = tellerStyle ? addNpcFigure(group, tellerStyle, 0, -0.22, 0) : null;
  attachNamedNpcGltf.call(this, group, stationId, 0, -0.22, tellerFallback);
}

export function buildQuestGiverProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('quests')!;
  const duplicateNearby = this.root.children.some((child) => {
    if (!child.name.startsWith('Station-Npc-') && child.name !== 'Station-QuestGiver') return false;
    return Math.hypot(child.position.x - st.x, child.position.z - st.z) < 3.0;
  });
  if (duplicateNearby) return;
  const group = new THREE.Group();
  group.name = 'Station-QuestGiver';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  // Quest giver: slender OSRS-style villager in a blue tunic, carrying a scroll.
  // Parts are added at their final poses so the prop stays a flat mesh list.
  const villagerPart = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    npcParent.add(mesh);
    return mesh;
  };
  const vTunic = gameMaterial(0x355a7a, { roughness: 0.92 });
  const vTunicDark = gameMaterial(0x284560, { roughness: 0.92 });
  const vTrousers = gameMaterial(0x4a3a2c, { roughness: 0.94 });
  const vLeather = gameMaterial(0x6b4a33, { roughness: 0.9 });
  const vBoots = gameMaterial(0x4a3324, { roughness: 0.92 });
  const vDark = gameMaterial(0x221b19, { roughness: 1 });
  const vSkin = gameMaterial(0xe0b08a, { roughness: 0.88 });
  const vHair = gameMaterial(0x5a3d28, { roughness: 0.95 });
  const vAccent = gameMaterial(0xd9b25f, { roughness: 0.55, metalness: 0.25 });
  const vCowl = gameMaterial(0x2a4a64, { roughness: 0.95 });
  const vEyeWhite = gameMaterial(0xf4efe4, { roughness: 0.65 });
  // The villager lives in its own group and is baked into one mesh so the static
  // detail cull cannot strip the small eyes, brows, nose and fringe pieces.
  const npc = new THREE.Group();
  npc.name = 'Station-QuestGiverNpc';
  group.add(npc);
  // Unarmored torso, shoulders and arms are 25% narrower than the plated hero sets.
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.x = 0.75;
  npc.add(bodyGroup);
  let npcParent: THREE.Group = npc;
  // Boots, tapered trouser legs and knees.
  for (const side of [-1, 1] as const) {
    const vx = side * 0.115;
    villagerPart(new THREE.CylinderGeometry(0.105, 0.082, 0.44, 6), vTrousers, vx, 0.72, 0);
    villagerPart(new THREE.IcosahedronGeometry(0.085, 0), vTrousers, vx, 0.49, 0.008);
    villagerPart(new THREE.CylinderGeometry(0.082, 0.064, 0.34, 6), vTrousers, vx, 0.31, 0.008);
    villagerPart(new THREE.CylinderGeometry(0.09, 0.08, 0.21, 6), vBoots, vx, 0.135, 0.012);
    villagerPart(new THREE.CylinderGeometry(0.108, 0.098, 0.085, 6), vBoots, vx, 0.225, 0.012);
    villagerPart(new THREE.BoxGeometry(0.05, 0.04, 0.025), vAccent, vx, 0.225, 0.108);
    villagerPart(new THREE.BoxGeometry(0.155, 0.075, 0.25, 1, 1, 1), vBoots, vx, 0.0375, 0.05);
    villagerPart(new THREE.BoxGeometry(0.15, 0.062, 0.085), vBoots, vx, 0.055, 0.158);
    villagerPart(new THREE.BoxGeometry(0.168, 0.045, 0.3), vLeather, vx, 0.0225, 0.05);
  }
  npcParent = bodyGroup;
  // Tunic skirt, tapered chest, belt and shoulder cowl.
  villagerPart(new THREE.CylinderGeometry(0.235, 0.3, 0.36, 6), vTunicDark, 0, 0.83, 0).scale.z = 0.74;
  villagerPart(new THREE.CylinderGeometry(0.296, 0.306, 0.035, 6), vAccent, 0, 0.658, 0).scale.z = 0.74;
  villagerPart(new THREE.CylinderGeometry(0.235, 0.225, 0.15, 6), vTunicDark, 0, 1.065, 0).scale.z = 0.76;
  villagerPart(new THREE.CylinderGeometry(0.3, 0.215, 0.46, 6), vTunic, 0, 1.24, 0).scale.z = 0.76;
  villagerPart(new THREE.CylinderGeometry(0.305, 0.285, 0.12, 6), vTunic, 0, 1.45, 0).scale.z = 0.76;
  villagerPart(new THREE.TorusGeometry(0.165, 0.052, 4, 8), vCowl, 0, 1.515, 0, Math.PI / 2).scale.z = 0.86;
  villagerPart(new THREE.TorusGeometry(0.17, 0.018, 4, 8), vAccent, 0, 1.548, 0.005, Math.PI / 2).scale.z = 0.86;
  villagerPart(new THREE.CylinderGeometry(0.238, 0.246, 0.085, 6), vLeather, 0, 0.985, 0).scale.z = 0.77;
  villagerPart(new THREE.BoxGeometry(0.09, 0.078, 0.03), vAccent, 0, 0.985, 0.186);
  villagerPart(new THREE.BoxGeometry(0.046, 0.042, 0.022), vLeather, 0, 0.985, 0.202);
  villagerPart(new THREE.BoxGeometry(0.095, 0.105, 0.06), vLeather, 0.18, 0.95, 0.13, 0, 0).rotation.y = 0.55;
  npcParent = npc;
  for (const side of [-1, 1] as const) {
    villagerPart(new THREE.BoxGeometry(0.026, 0.2, 0.018), vAccent, side * 0.05, 1.39, 0.2, -0.2, side * 0.4);
    villagerPart(new THREE.OctahedronGeometry(0.05, 0), vHair, side * 0.066, 1.815, 0.192, 0, -side * 0.14).scale.set(1.5, 0.34, 0.4);
    // Crisp geometric eyes, ears, sideburns and fringe (no painted face textures or mouths).
    villagerPart(new THREE.OctahedronGeometry(0.036, 0), vEyeWhite, side * 0.064, 1.789, 0.186).scale.set(1.12, 0.62, 0.36);
    villagerPart(new THREE.OctahedronGeometry(0.02, 0), vDark, side * 0.06, 1.789, 0.195).scale.set(1.0, 0.95, 0.45);
    villagerPart(new THREE.IcosahedronGeometry(0.042, 0), vSkin, side * 0.166, 1.775, 0.015).scale.set(0.42, 1.1, 0.65);
    villagerPart(new THREE.BoxGeometry(0.03, 0.12, 0.05), vHair, side * 0.174, 1.715, 0.05);
    villagerPart(new THREE.ConeGeometry(0.05, 0.13, 4), vHair, side * 0.085, 1.905, 0.19, Math.PI, -side * 0.26);
  }
  villagerPart(new THREE.BoxGeometry(0.075, 0.016, 0.016), vAccent, 0, 1.32, 0.212, -0.16);
  const vBaldric = villagerPart(new THREE.BoxGeometry(0.055, 0.6, 0.028), vLeather, -0.03, 1.265, 0.193, -0.16, -0.72);
  void vBaldric;
  // Defined tapered neck, sculpted skull, narrow jaw and faceted chin.
  villagerPart(new THREE.CylinderGeometry(0.066, 0.086, 0.19, 6), vSkin, 0, 1.56, 0.005);
  villagerPart(new THREE.SphereGeometry(0.175, 8, 6), vSkin, 0, 1.785, 0.025).scale.set(0.97, 1.12, 0.96);
  villagerPart(new THREE.CylinderGeometry(0.132, 0.062, 0.18, 6), vSkin, 0, 1.65, 0.047).scale.z = 0.86;
  villagerPart(new THREE.OctahedronGeometry(0.05, 0), vSkin, 0, 1.563, 0.107).scale.set(0.82, 0.62, 0.8);
  // Hair cap sits 0.03 units outside the scalp ellipsoid; back panel tucks under its rim.
  villagerPart(new THREE.SphereGeometry(0.2, 8, 4, 0, TAU, 0, 1.42), vHair, 0, 1.785, 0.025).scale.set(1.0, 1.13, 0.99);
  villagerPart(new THREE.BoxGeometry(0.3, 0.23, 0.1), vHair, 0, 1.72, -0.11);
  villagerPart(new THREE.ConeGeometry(0.05, 0.13, 4), vHair, 0, 1.915, 0.155, Math.PI);
  villagerPart(new THREE.OctahedronGeometry(0.045, 0), vSkin, 0, 1.767, 0.187, -0.18).scale.set(0.42, 2.1, 0.6);
  villagerPart(new THREE.ConeGeometry(0.032, 0.085, 4), vSkin, 0, 1.733, 0.191, Math.PI / 2 - 0.25);
  npcParent = bodyGroup;
  // Hanging left arm (model +x): tunic sleeve, leather forearm, cuffed bracer, hand.
  villagerPart(new THREE.CylinderGeometry(0.078, 0.07, 0.3, 6), vTunicDark, 0.355, 1.271, 0, 0, 0.12);
  villagerPart(new THREE.IcosahedronGeometry(0.068, 0), vLeather, 0.373, 1.117, 0.005);
  villagerPart(new THREE.CylinderGeometry(0.07, 0.055, 0.3, 6), vLeather, 0.381, 0.96, 0.033, -0.17, 0.05);
  villagerPart(new THREE.CylinderGeometry(0.082, 0.078, 0.065, 6), vAccent, 0.386, 0.86, 0.05, -0.17, 0.05);
  villagerPart(new THREE.IcosahedronGeometry(0.062, 0), vSkin, 0.39, 0.79, 0.063).scale.set(0.9, 1.15, 1.05);
  // Scroll arm (model -x): bent forearm holds the quest scroll in front of the chest.
  villagerPart(new THREE.CylinderGeometry(0.078, 0.07, 0.3, 6), vTunicDark, -0.355, 1.271, 0, 0, -0.12);
  villagerPart(new THREE.IcosahedronGeometry(0.068, 0), vLeather, -0.373, 1.117, 0.005);
  villagerPart(new THREE.CylinderGeometry(0.07, 0.055, 0.3, 6), vLeather, -0.372, 1.1, 0.155, -1.45, 0);
  villagerPart(new THREE.CylinderGeometry(0.082, 0.078, 0.065, 6), vAccent, -0.372, 1.107, 0.255, -1.45, 0);
  villagerPart(new THREE.IcosahedronGeometry(0.062, 0), vSkin, -0.368, 1.085, 0.33);
  const scroll = villagerPart(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 6), gameMaterial(0xf0e2c2, { roughness: 0.9 }), -0.395, 1.2, 0.37, 0.3, 0.3);
  scroll.rotation.y = 0.3;
  villagerPart(new THREE.BoxGeometry(0.14, 0.045, 0.045), gameMaterial(0xb53c2e, { roughness: 0.7 }), -0.395, 1.2, 0.37, 0.3, 0.3).rotation.y = 0.3;
  const bakeHost = this as unknown as { compressRigidGroup?: (root: THREE.Object3D, name: string) => void };
  if (typeof bakeHost.compressRigidGroup === 'function') bakeHost.compressRigidGroup(npc, 'QuestGiverNpcMesh');
  // Mayor Aldric: real rigged KayKit Mage in burgundy & gold merchant attire;
  // the baked procedural villager stays as the graceful fallback.
  attachNamedNpcGltf.call(this, group, 'quests', 0, 0, npc);
  npcParent = group;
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
  // Merchant Pip stands behind the counter, facing the shop floor.
  const pipFallback = addNpcFigure(group, NPC_FIGURE_STYLES.pip, 0.15, -1.65, 0);
  attachNamedNpcGltf.call(this, group, 'store', 0.15, -1.65, pipFallback);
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

/** Skill Guild Yard stall that displays the Level 50 Mastery Skill Capes. */
export function buildMasteryStallProp(this: WorldBuilderThis): void {
  const st = STATION_BY_ID.get('mastery_vendor')!;
  const group = new THREE.Group();
  group.name = 'Station-MasteryStall';
  group.position.set(st.x, 0, st.z);
  group.rotation.y = Math.atan2(VILLAGE_CENTER.x - st.x, VILLAGE_CENTER.z - st.z);
  this.root.add(group);
  // Asset-First: sculpted KayKit Medieval Hexagon market stall shell behind
  // the cape rail (grounded at y = 0, textured, shadow casting).
  const stallShell = addKaykitModelMesh(group, 'prop.kaykitMarket', 3.25, 0, 0, -1.05, 0, 'KaykitMasteryMarketStall');
  if (!stallShell) {
    // Emergency fallback only if the sculpted market GLB failed to load.
    shadowMesh(group, new THREE.CylinderGeometry(1.15, 1.32, 0.22, 12), this.shared.stoneMats[1], 0, 0.11, 0);
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.2, 2.85, 0.2), this.shared.barkDark, side * 0.96, 1.45, 0);
      shadowMesh(group, new THREE.ConeGeometry(0.19, 0.34, 4), this.shared.stoneMats[2], side * 0.96, 2.98, 0);
    }
    shadowMesh(group, new THREE.BoxGeometry(2.3, 0.16, 0.2), this.shared.plankMats[1], 0, 2.6, 0);
    shadowMesh(group, new THREE.BoxGeometry(2.55, 0.12, 0.72), this.shared.roofSlate, 0, 3.08, 0.04).rotation.x = 0.1;
  }
  // Mastery capes hanging in a row with bright trim.
  const capes: Array<[number, number, number]> = [
    [-0.9, 0x3f8a4a, 0xc8b06a],
    [-0.67, 0x5d7d99, 0xc8b06a],
    [-0.44, 0x8f2f2f, 0xc8b06a],
    [-0.21, 0x5b3fa0, 0xe6dcff],
  ];
  for (const [x, color, trim] of capes) {
    const cape = shadowMesh(group, new THREE.BoxGeometry(0.34, 1.28, 0.08), gameMaterial(color, { roughness: 0.78 }), x, 1.84, 0.15);
    cape.rotation.z = x * 0.04;
    shadowMesh(group, new THREE.BoxGeometry(0.36, 0.12, 0.1), gameMaterial(trim, { roughness: 0.5, metalness: 0.3 }), x, 1.22, 0.17);
    shadowMesh(group, new THREE.BoxGeometry(0.4, 0.12, 0.12), this.shared.barkDark, x, 2.52, 0.14);
  }
  // Price ledger and gold crest on the counter.
  shadowMesh(group, new THREE.BoxGeometry(0.72, 0.1, 0.5), this.shared.plankMats[0], -0.42, 1.02, 0.52);
  shadowMesh(group, new THREE.BoxGeometry(0.4, 0.24, 0.04), gameMaterial(0xf2e6cc, { roughness: 0.92 }), -0.54, 1.18, 0.6);
  const crest = shadowMesh(group, new THREE.OctahedronGeometry(0.16, 0), gameMaterial(0xf2c65c, { roughness: 0.4, metalness: 0.45 }), -0.22, 1.28, 0.58);
  crest.scale.z = 0.45;
  // Guildmaster Thorne stands inside the stall beside the Mastery Capes.
  const thorneFallback = addNpcFigure(group, NPC_FIGURE_STYLES.thorne, 0.64, -0.26, 0);
  attachNamedNpcGltf.call(this, group, 'mastery_vendor', 0.64, -0.26, thorneFallback);
}

/** Sculpted KayKit Medieval Hexagon stone well with water surface beside the campfire. */
export function buildVillageWell(this: WorldBuilderThis): void {
  const group = new THREE.Group();
  group.name = 'VillageWell';
  group.position.set(VILLAGE_WELL.x, 0, VILLAGE_WELL.z);
  group.rotation.y = 0.35;
  this.root.add(group);
  // Asset-First: loaded KayKit well model (stone ring, timber roof, windlass,
  // bucket), grounded at box.min.y = 0 and textured.
  const shell = addKaykitModelMesh(group, 'prop.kaykitWell', 3.15, 0, 0, 0, 0, 'KaykitVillageWell');
  if (!shell) {
    shadowMesh(group, new THREE.CylinderGeometry(0.98, 1.08, 0.8, 12), this.shared.stoneMats[1], 0, 0.4, 0);
    shadowMesh(group, new THREE.BoxGeometry(2.4, 0.16, 0.2), this.shared.barkDark, 0, 2.16, 0);
    for (const side of [-1, 1]) {
      shadowMesh(group, new THREE.BoxGeometry(0.16, 2.2, 0.16), this.shared.barkDark, side * 0.94, 1.1, 0);
      const slab = shadowMesh(group, new THREE.BoxGeometry(1.62, 0.12, 2.05), this.shared.roofSlate, side * 0.62, 2.55, 0);
      slab.rotation.z = -side * 0.62;
    }
  }
  // Bright reflective water surface and glint visible inside the well basin.
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 20),
    new THREE.MeshStandardMaterial({ color: 0x2aa3bd, roughness: 0.12, metalness: 0.5, emissive: 0x0d5b70, emissiveIntensity: 0.55 }),
  );
  water.name = 'WellWaterSurface';
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.56;
  group.add(water);
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), new THREE.MeshBasicMaterial({ color: 0x9fe8f4, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false }));
  glint.rotation.x = -Math.PI / 2;
  glint.position.set(-0.1, 0.565, -0.06);
  group.add(glint);
  // Puddle of spilled water beside the well.
  const spill = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), new THREE.MeshBasicMaterial({ color: 0x3a7d92, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(1.42, 0.045, 0.76);
  group.add(spill);
  // Small pebble/cobblestone apron grounding the relocated well on the south lawn.
  const apron = new THREE.Mesh(new THREE.CircleGeometry(1.78, 22), gameMaterial(0x8f8b7f, { roughness: 0.96 }));
  apron.name = 'VillageWellApron';
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.025;
  apron.receiveShadow = true;
  group.add(apron);
  const pebbleMat = gameMaterial(0xa9a394, { roughness: 0.95 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rr = 1.32 + (i % 3) * 0.12;
    const peb = shadowMesh(group, new THREE.DodecahedronGeometry(0.13 + (i % 2) * 0.04, 0), pebbleMat, Math.cos(a) * rr, 0.07, Math.sin(a) * rr);
    peb.scale.set(1.2, 0.55, 1.0);
    peb.rotation.y = a;
  }
  this.colliders.push({ x: VILLAGE_WELL.x, z: VILLAGE_WELL.z, radius: VILLAGE_WELL.radius, tag: 'village-well' });
}

export function buildVillageLamps(this: WorldBuilderThis): void {
  // Four street lanterns stand 1.2 units outside the 13.5-radius plaza on the
  // grass border, midway between the cardinal roads and diagonal door aprons.
  const spots = villageStreetLampSpots();
  const lampGlass = gameMaterial(0xffb74d, {
    color: 0xffb74d,
    emissive: 0xffb74d,
    emissiveIntensity: 1.65,
    roughness: 0.35,
  });
  const lampIron = gameMaterial(0x2a2622, { roughness: 0.55, metalness: 0.65 });
  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i];
    const group = new THREE.Group();
    group.name = `VillageStreetLantern-${i}`;
    group.position.set(spot.x, 0, spot.z);
    this.root.add(group);
    shadowMesh(group, new THREE.CylinderGeometry(0.07, 0.11, 2.3, 6), lampIron, 0, 1.15, 0);
    shadowMesh(group, new THREE.DodecahedronGeometry(0.18, 0), this.shared.stoneMats[1], 0, 0.08, 0).scale.set(1.2, 0.55, 1.2);
    shadowMesh(group, new THREE.BoxGeometry(0.3, 0.36, 0.3), lampGlass, 0, 2.38, 0);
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
  // Asset-First leaf canopy: the loaded CC0 oak GLB crowns the treehouse;
  // procedural icospheres stay only as a fallback when the asset is missing.
  const canopyGeo = bakedPropGeometry('prop.commonTree', {
    height: 5.6,
    trunkColor: this.shared.trunkMat.color.getHex(),
    leafColor: this.shared.oakMats[0].color.getHex(),
    maxTriangles: 260,
  });
  if (canopyGeo) {
    const canopyMesh = new THREE.Mesh(canopyGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    canopyMesh.position.set(-0.2, 2.5, -0.3);
    canopyMesh.name = 'TreehouseGltfCanopy';
    canopyMesh.castShadow = true;
    group.add(canopyMesh);
  } else {
    const canopyA = shadowMesh(group, new THREE.IcosahedronGeometry(1.7, 1), this.shared.oakMats[0], -0.2, 6.55, -0.3);
    canopyA.scale.set(1.25, 0.82, 1.15);
    const canopyB = shadowMesh(group, new THREE.IcosahedronGeometry(1.15, 0), this.shared.oakMats[1], 1.15, 6.2, 0.45);
    canopyB.scale.set(1.1, 0.76, 1.0);
    const canopyC = shadowMesh(group, new THREE.IcosahedronGeometry(1.05, 0), this.shared.oakMats[2], -1.2, 6.16, 0.5);
    canopyC.scale.set(1.05, 0.74, 0.98);
  }
  const lantern = shadowMesh(group, new THREE.OctahedronGeometry(0.16, 0), this.shared.glowWarm, 1.8, 3.9, 0.4);
  lantern.scale.set(0.9, 1.2, 0.9);
  void radius;
}
