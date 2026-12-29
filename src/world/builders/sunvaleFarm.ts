// Sunvale Homestead & Wool Farm: timber barn, porch, windmill, wheat plots,
// collidable pasture fence with a west gate, and a small animated sheep flock.
import * as THREE from 'three';
import { gameMaterial } from '../../game/Character';
import { SUNVALE } from '../../game/config';
import { GltfActor, bakedPropGeometry, cloneGltfModel, hasGltf, tintGltfObject } from '../../engine/GltfLibrary';
import { paintedPropMaterial } from '../propKit';
import { addAssetPropMesh } from './assetPropKit';
import { applyPbrToMaterial, scaleBoxWallUV, scaleCylinderWallUV } from '../pbrTextures';
import { ANIMAL_WATER_CLEARANCE, isWaterAt, nearestDryLand } from '../../game/Livestock';

export interface FarmCollider {
  x: number;
  z: number;
  x2?: number;
  z2?: number;
  radius: number;
  tag?: string;
}

export interface SunvaleSheep {
  index: number;
  name: string;
  level: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  wait: number;
  phase: number;
  speed: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawn: number;
  flash: number;
  shearedUntil: number;
  isSheared: boolean;
  fleeUntil: number;
  fleeFromX: number;
  fleeFromZ: number;
  group: THREE.Group;
  woolMesh: THREE.Group;
  actor: GltfActor | null;
  walk: boolean;
  hpBar: THREE.Sprite;
  hpBarCanvas: HTMLCanvasElement;
  hpBarUntil: number;
}

const flock: SunvaleSheep[] = [];
let built = false;
let barnRoofGroup: THREE.Group | null = null;
let barnRoot: THREE.Group | null = null;
let barnOrigin = { x: 0, z: 0, rotation: 0 };
let spinningWheelRotor: THREE.Group | null = null;
let wheelSpinUntil = 0;
let windmillSailsRotor: THREE.Object3D | null = null;

/** Spins the porch spinning wheel briskly for a few seconds after spinning wool. */
export function spinSunvaleWheel(): void {
  wheelSpinUntil = performance.now() + 4000;
}

/** Dynamic rotor excluded from static merging so the drive wheel can spin every frame. */
export function sunvaleSpinningWheelRotor(): THREE.Group | null {
  return spinningWheelRotor;
}

/** Hides the Sunvale barn roof while the hero is inside its 14x12 interior. */
export function updateSunvaleBarnRoof(px: number, pz: number): void {
  if (!barnRoofGroup) return;
  const dx = px - barnOrigin.x;
  const dz = pz - barnOrigin.z;
  const cos = Math.cos(barnOrigin.rotation);
  const sin = Math.sin(barnOrigin.rotation);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  // Rotated world AABB expanded 0.5 units into the south doorway.
  const inside = Math.abs(lx) <= 6.6 + 0.5 && Math.abs(lz) <= 5.6 + 0.5;
  const visible = !inside;
  if (barnRoofGroup.visible !== visible) barnRoofGroup.visible = visible;
  if (barnRoot) {
    for (const child of barnRoot.children) {
      if (child === barnRoofGroup || child.userData.isRoof !== true) continue;
      if (child.visible !== visible) child.visible = visible;
    }
  }
}

/** West gate opening on the Sunvale sheep pasture fence. */
export const SUNVALE_GATE = {
  x: SUNVALE.pasture.x - SUNVALE.pasture.halfW,
  z: SUNVALE.pasture.z,
  halfWidth: 1.75,
};

const TAU = Math.PI * 2;

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addFenceCollider(colliders: FarmCollider[], x1: number, z1: number, x2: number, z2: number): void {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const parts = Math.max(1, Math.ceil(len / 1.8));
  for (let i = 0; i < parts; i++) {
    const t0 = i / parts;
    const t1 = (i + 1) / parts;
    colliders.push({
      x: x1 + (x2 - x1) * t0,
      z: z1 + (z2 - z1) * t0,
      x2: x1 + (x2 - x1) * t1,
      z2: z1 + (z2 - z1) * t1,
      radius: 0.24,
      tag: 'sunvale-fence',
    });
  }
}

let sunvaleFenceGeo: THREE.BufferGeometry | null | undefined;
function getSunvaleFenceGeo(): THREE.BufferGeometry | null {
  if (sunvaleFenceGeo !== undefined) return sunvaleFenceGeo;
  let geo: THREE.BufferGeometry | null = null;
  try {
    geo = bakedPropGeometry('prop.kaykitFence', { height: 1.15, uniformTint: 0x7c4a27, tintStrength: 1.0, maxTriangles: 560 });
  } catch {
    geo = null;
  }
  if (geo) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    if (bb.max.z - bb.min.z > bb.max.x - bb.min.x) geo.rotateY(Math.PI / 2);
    geo.computeBoundingBox();
  }
  sunvaleFenceGeo = geo;
  return geo;
}

function buildFenceRun(
  root: THREE.Object3D,
  colliders: FarmCollider[],
  wood: THREE.Material[],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): void {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const fenceGeo = getSunvaleFenceGeo();
  if (fenceGeo && len > 0.4) {
    // Asset-First: tile the loaded KayKit wooden fence GLB as one InstancedMesh.
    const bbox = fenceGeo.boundingBox!;
    const nativeLen = Math.max(0.1, bbox.max.x - bbox.min.x);
    const panels = Math.max(1, Math.round(len / 2.1));
    const panelLen = len / panels;
    const rotY = Math.atan2(-(z2 - z1), x2 - x1);
    // Warm oak fence material: vertexColors disabled so the baked GLB colours
    // cannot wash out, with an explicit natural brown per-instance tone.
    const fenceMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: false });
    const mesh = new THREE.InstancedMesh(fenceGeo, fenceMat, panels);
    mesh.name = 'SunvaleFence';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const fenceColor = new THREE.Color();
    for (let i = 0; i < panels; i++) {
      const t = (i + 0.5) / panels;
      dummy.position.set(x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(panelLen / nativeLen, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      fenceColor.setHex(i % 3 === 0 ? 0x7c4a27 : i % 3 === 1 ? 0x895630 : 0x70411f);
      mesh.setColorAt(i, fenceColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    root.add(mesh);
    addFenceCollider(colliders, x1, z1, x2, z2);
    return;
  }
  // Procedural fallback only if the GLB fence cannot be baked.
  const n = Math.max(2, Math.round(len / 2.4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    part(root, new THREE.CylinderGeometry(0.09, 0.11, 1.15, 5), wood[1], x1 + (x2 - x1) * t, 0.57, z1 + (z2 - z1) * t);
  }
  for (const y of [0.42, 0.82, 1.08]) {
    const rail = part(root, new THREE.BoxGeometry(0.1, 0.09, len), wood[0], (x1 + x2) / 2, y, (z1 + z2) / 2);
    rail.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  }
  addFenceCollider(colliders, x1, z1, x2, z2);
}

function drawSheepHpBar(sheep: Pick<SunvaleSheep, 'hpBarCanvas' | 'hp' | 'maxHp'>): void {
  const canvas = sheep.hpBarCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  // Nameplate text above the green/red health bar.
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10,8,6,0.92)';
  ctx.strokeText('Sheep · Lv 2', w / 2, 13);
  ctx.fillStyle = '#f6ecd8';
  ctx.fillText('Sheep · Lv 2', w / 2, 13);
  const barY = 25;
  const barH = h - barY - 2;
  ctx.fillStyle = 'rgba(12,10,8,0.88)';
  ctx.fillRect(0, barY, w, barH);
  const ratio = Math.max(0, Math.min(1, sheep.hp / Math.max(1, sheep.maxHp)));
  ctx.fillStyle = ratio > 0.5 ? '#46d05a' : '#e2483d';
  ctx.fillRect(2, barY + 2, (w - 4) * ratio, barH - 4);
  ctx.strokeStyle = 'rgba(255,235,200,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, barY + 1, w - 2, barH - 2);
  const mat = (sheep as SunvaleSheep).hpBar?.material as THREE.SpriteMaterial | undefined;
  if (mat?.map) mat.map.needsUpdate = true;
}

function makeSheepHead(): { head: THREE.Group } {
  const skin = gameMaterial(0x3d322b, { roughness: 0.95 });
  const muzzle = gameMaterial(0xe3caa3, { roughness: 0.92 });
  const nose = gameMaterial(0x2a211c, { roughness: 0.9 });
  const eyeWhite = gameMaterial(0xffffff, { roughness: 0.55 });
  const pupil = gameMaterial(0x17120f, { roughness: 0.45 });
  const earInner = gameMaterial(0xc99f83, { roughness: 0.95 });
  const head = new THREE.Group();
  head.name = 'SheepHead';
  // Charcoal-brown sheep head with a warm cream/tan rounded muzzle, crisp white
  // eyes with dark pupils, and two angled floppy ears on the upper sides.
  part(head, new THREE.DodecahedronGeometry(0.24, 1), skin, 0, 0, 0).scale.set(0.9, 1.0, 1.08);
  // Rounded warm-cream/tan snout muzzle at the front of the face.
  part(head, new THREE.SphereGeometry(0.125, 10, 8), muzzle, 0, -0.085, 0.265).scale.set(1.2, 0.86, 1.18);
  part(head, new THREE.SphereGeometry(0.052, 8, 6), nose, 0, -0.062, 0.392).scale.set(1.15, 0.72, 0.72);
  // Two crisp white eyes with dark pupils on the front sides of the head.
  for (const side of [-1, 1]) {
    part(head, new THREE.SphereGeometry(0.056, 9, 7), eyeWhite, side * 0.118, 0.062, 0.196).scale.set(0.92, 1.0, 0.82);
    part(head, new THREE.SphereGeometry(0.03, 8, 6), pupil, side * 0.128, 0.064, 0.238).scale.set(0.95, 1.0, 0.72);
  }
  // Two rounded angled floppy ears on the upper sides of the head.
  for (const side of [-1, 1]) {
    const ear = part(head, new THREE.SphereGeometry(0.11, 8, 6), skin, side * 0.275, 0.135, 0.005);
    ear.scale.set(0.58, 1.45, 0.78);
    ear.rotation.z = side * -0.98;
    ear.rotation.x = 0.18;
    const inner = part(head, new THREE.SphereGeometry(0.072, 7, 5), earInner, side * 0.292, 0.112, 0.038);
    inner.scale.set(0.5, 1.35, 0.5);
    inner.rotation.z = side * -0.98;
    inner.rotation.x = 0.18;
  }
  return { head };
}

function makeSheepVisual(index: number): { group: THREE.Group; woolMesh: THREE.Group; actor: GltfActor | null; hpBar: THREE.Sprite; hpBarCanvas: HTMLCanvasElement } {
  const group = new THREE.Group();
  group.name = `SunvaleSheep-${index + 1}`;
  let actor: GltfActor | null = null;
  // The More Props pack has no Sheep rig; Alpaca is the wool-bearing rig.
  const rigKey = hasGltf('animal.alpaca') ? 'animal.alpaca' : hasGltf('cow') ? 'cow' : null;
  const woolMesh = new THREE.Group();
  woolMesh.name = 'WoolFleece';
  const woolMat = gameMaterial(0xf6f1e4, { roughness: 1 });
  const dark = gameMaterial(0x3d322b, { roughness: 0.95 });
  if (rigKey) {
    try {
      actor = new GltfActor(rigKey, {
        height: rigKey === 'animal.alpaca' ? 1.2 : 1.5,
        name: `SunvaleSheepRig-${index + 1}`,
      });
      // Slim cream-tan inner torso; the charcoal head rides the rig's Head bone.
      tintGltfObject(actor.group, 0xe8d5ae, rigKey === 'animal.alpaca' ? 0.5 : 0.72);
      const { head } = makeSheepHead();
      // The Alpaca Head bone's local axes point +Z up and +Y forward, so rotate
      // the sheep head so its muzzle faces forward and ears stay upright.
      actor.attachGear(['head', 'Head', 'neck', 'Neck'], head, { fit: 0.72, rotation: [Math.PI / 2, Math.PI, 0] });
      actor.play('idle', { fade: 0, restart: true });
      group.add(actor.group);
    } catch {
      actor = null;
    }
  }
  if (actor) {
    // Fluffy white fleece sits only over the torso/back, leaving the charcoal head, ears, snout and legs visible.
    const fleece: Array<[number, number, number, number]> = [
      [0, 0.66, -0.32, 0.4], [0, 0.74, -0.04, 0.38], [0, 0.62, 0.2, 0.34],
      [-0.22, 0.6, -0.16, 0.3], [0.22, 0.6, -0.16, 0.3], [0, 0.76, -0.5, 0.32],
    ];
    for (const [x, y, z, r] of fleece) {
      const tuft = part(woolMesh, new THREE.DodecahedronGeometry(r, 0), woolMat, x, y, z);
      tuft.scale.set(1, 0.82, 1.08);
    }
  } else {
    // Clean articulated low-poly fallback: slim cream-tan body, charcoal head/ears/snout and 4 walking legs.
    part(group, new THREE.DodecahedronGeometry(0.36, 1), gameMaterial(0xe8d5ae, { roughness: 0.95 }), 0, 0.62, 0).scale.set(1.25, 0.82, 0.95);
    const { head } = makeSheepHead();
    head.position.set(0, 0.88, 0.52);
    head.scale.setScalar(1.28);
    group.add(head);
    for (const lx of [-0.22, 0.22]) for (const lz of [-0.25, 0.25]) {
      part(group, new THREE.CylinderGeometry(0.055, 0.065, 0.42, 5), dark, lx, 0.21, lz);
    }
    const fallbackFleece: Array<[number, number, number, number]> = [
      [0, 0.72, -0.12, 0.36], [0, 0.7, 0.14, 0.32], [-0.22, 0.66, 0.0, 0.26], [0.22, 0.66, 0.0, 0.26], [0, 0.72, -0.34, 0.28],
    ];
    for (const [x, y, z, r] of fallbackFleece) {
      const tuft = part(woolMesh, new THREE.DodecahedronGeometry(r, 0), woolMat, x, y, z);
      tuft.scale.set(1, 0.84, 1.06);
    }
  }
  group.add(woolMesh);
  // Overhead "Sheep · Lv 2" nameplate and green/red HP bar shown whenever the sheep takes a hit.
  const hpBarCanvas = document.createElement('canvas');
  hpBarCanvas.width = 160;
  hpBarCanvas.height = 52;
  const hpTex = new THREE.CanvasTexture(hpBarCanvas);
  hpTex.colorSpace = THREE.SRGBColorSpace;
  const hpBar = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, transparent: true, depthWrite: false, depthTest: false }));
  hpBar.position.set(0, 2.35, 0);
  hpBar.scale.set(1.8, 0.58, 1);
  hpBar.visible = false;
  hpBar.renderOrder = 6;
  group.add(hpBar);
  group.scale.setScalar(0.72);
  return { group, woolMesh, actor, hpBar, hpBarCanvas };
}

function addSheep(index: number, x: number, z: number): void {
  const { group, woolMesh, actor, hpBar, hpBarCanvas } = makeSheepVisual(index);
  group.position.set(x, 0, z);
  const sheep: SunvaleSheep = {
    index,
    name: 'Sheep',
    level: 2,
    x,
    z,
    homeX: x,
    homeZ: z,
    targetX: x,
    targetZ: z,
    yaw: index * 1.31,
    wait: 0.6 + index * 0.45,
    phase: index * 1.73,
    speed: 0.62 + (index % 3) * 0.06,
    radius: 0.48,
    height: 1.05,
    hp: 12,
    maxHp: 12,
    alive: true,
    respawn: 0,
    flash: 0,
    shearedUntil: 0,
    isSheared: false,
    fleeUntil: 0,
    fleeFromX: x,
    fleeFromZ: z,
    group,
    woolMesh,
    actor,
    walk: false,
    hpBar,
    hpBarCanvas,
    hpBarUntil: 0,
  };
  flock.push(sheep);
  drawSheepHpBar(sheep);
}

export function buildSunvaleFarmWorld(root: THREE.Object3D, colliders: FarmCollider[], dynamicRoots?: THREE.Object3D[]): void {
  if (built) return;
  built = true;
  const { barn, windmill, wheatField, pasture, spinningWheel } = SUNVALE;
  const wood = [
    gameMaterial(0x7a5434, { roughness: 0.9 }),
    gameMaterial(0x5b3b24, { roughness: 0.92 }),
    gameMaterial(0x9a6f43, { roughness: 0.88 }),
  ];
  const stone = [
    gameMaterial(0x8c867a, { roughness: 0.95 }),
    gameMaterial(0x6d675e, { roughness: 0.96 }),
    gameMaterial(0xa8a091, { roughness: 0.93 }),
  ];
  const barnRed = gameMaterial(0x9a3b2c, { roughness: 0.86 });
  const barnRedDark = gameMaterial(0x7a2d22, { roughness: 0.9 });
  const cream = gameMaterial(0xe8dfca, { roughness: 0.95 });
  const roofShingle = gameMaterial(0x6b3c2d, { roughness: 0.9 });
  const roofEdge = gameMaterial(0x47251c, { roughness: 0.92 });
  const straw = gameMaterial(0xd9b65a, { roughness: 0.92 });
  const dark = gameMaterial(0x2f2a26, { roughness: 0.95 });
  const water = gameMaterial(0x4d7a7a, { roughness: 0.85 });
  const barnWallMat = applyPbrToMaterial(gameMaterial(0x9a3b2c, { roughness: 0.88 }), { color: 'medievalRedBrick', repeatX: 1, repeatY: 1, tint: 0xc98e7d });
  const barnFloorMat = applyPbrToMaterial(gameMaterial(0x9a744b, { roughness: 0.9 }), { color: 'plankFlooring', repeatX: 3.8, repeatY: 3.3, tint: 0x9a744b });
  const barnDoorMat = applyPbrToMaterial(gameMaterial(0x9e6b43, { roughness: 0.88 }), { color: 'garageDoor', repeatX: 1, repeatY: 1, tint: 0x9e6b43 });
  const barnPorchMat = applyPbrToMaterial(gameMaterial(0x9a8a72, { roughness: 0.92 }), { color: 'weatheredTimber', repeatX: 1.6, repeatY: 1.6, tint: 0x9a8a72 });

  // ---- ENTERABLE 14x12 red timber barn with open double doors, interior and cutaway roof ----
  const barnGroup = new THREE.Group();
  barnGroup.name = 'SunvaleBarn';
  barnGroup.position.set(barn.x, 0, barn.z);
  barnGroup.rotation.y = barn.rotation;
  root.add(barnGroup);
  barnOrigin = { x: barn.x, z: barn.z, rotation: barn.rotation };
  // Stone foundation, sealed sub-floor slab with plank timber interior floor and stone porch.
  part(barnGroup, new THREE.BoxGeometry(13.6, 0.16, 11.6), stone[1], 0, 0.08, 0);
  part(barnGroup, new THREE.BoxGeometry(12.95, 0.08, 11.25), barnFloorMat, 0, 0.18, 0);
  part(barnGroup, new THREE.BoxGeometry(5.2, 0.06, 3.2), stone[2], 0, 0.05, 7.0);
  const barnWallBox = (bw: number, bh: number, bd: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const g = new THREE.BoxGeometry(bw, bh, bd);
    scaleBoxWallUV(g, bw, bh, bd, 3.0);
    return part(barnGroup, g, mat, x, y, z);
  };
  // Back and side walls tiled with proportional world-scale brick UVs.
  barnWallBox(13.6, 4.2, 0.36, barnWallMat, 0, 2.1, -5.8);
  for (const side of [-1, 1]) barnWallBox(0.36, 4.2, 11.6, barnWallMat, side * 6.6, 2.1, 0);
  // Front wall with a 3.6-unit open double-door entrance.
  for (const side of [-1, 1]) barnWallBox(5.0, 4.2, 0.36, barnWallMat, side * 4.3, 2.1, 5.8);
  // Timber wall framing posts and cross-beams.
  for (const x of [-6.6, -4.3, -1.8, 1.8, 4.3, 6.6]) part(barnGroup, new THREE.BoxGeometry(0.24, 4.3, 0.42), wood[1], x, 2.12, 5.92);
  for (const x of [-6.6, 0, 6.6]) for (const z of [-5.8, 0, 5.8]) part(barnGroup, new THREE.BoxGeometry(0.26, 4.3, 0.26), wood[1], x, 2.12, z);
  for (const y of [0.42, 2.25, 4.05]) {
    // Front beams stop at the doorway: no beam crosses the open threshold.
    for (const side of [-1, 1]) part(barnGroup, new THREE.BoxGeometry(5.0, 0.18, 0.24), wood[1], side * 4.3, y, 5.92);
    part(barnGroup, new THREE.BoxGeometry(0.24, 0.18, 11.6), wood[1], -6.62, y, 0);
    part(barnGroup, new THREE.BoxGeometry(0.24, 0.18, 11.6), wood[1], 6.62, y, 0);
  }
  // Cream diamond emblem above the doorway (front gable).
  const emblem = part(barnGroup, new THREE.BoxGeometry(0.82, 0.82, 0.12), cream, 0, 4.55, 5.92);
  emblem.rotation.z = Math.PI / 4;
  // White-trimmed cross-braced wooden double doors swung open against the wall.
  for (const side of [-1, 1]) {
    part(barnGroup, new THREE.BoxGeometry(0.2, 3.75, 0.22), cream, side * 2.0, 1.85, 5.98);
    const door = part(barnGroup, new THREE.BoxGeometry(1.72, 3.5, 0.16), barnDoorMat, side * 1.76, 1.8, 5.2);
    door.rotation.y = side * 1.15;
    for (const y of [0.75, 1.8, 2.85]) {
      const brace = part(barnGroup, new THREE.BoxGeometry(1.5, 0.13, 0.06), wood[2], side * 1.76, y, 5.2);
      brace.rotation.y = side * 1.15;
    }
    for (const diag of [-1, 1]) {
      const cross = part(barnGroup, new THREE.BoxGeometry(0.13, 3.35, 0.07), cream, side * 1.76, 1.8, 5.21);
      cross.rotation.set(0, side * 1.15, diag * 0.68);
    }
  }
  part(barnGroup, new THREE.BoxGeometry(4.2, 0.22, 0.24), cream, 0, 3.72, 5.98);
  // Stacked loaded GLB rectangular hay bales against the outside east wall.
  for (const [hx, hy, hz, ry] of [[7.5, 0.31, 1.1, 0.08], [7.5, 0.92, 1.1, -0.05], [7.5, 0.31, 2.3, 0.12], [8.25, 0.31, 1.65, 0.35], [7.55, 0.31, 3.4, -0.08]] as const) {
    addAssetPropMesh(barnGroup, 'hayRect', hx, hy - 0.3, hz, ry, 1.0);
  }
  // Upper hayloft window in the front gable (cream trim + dark pane).
  part(barnGroup, new THREE.BoxGeometry(1.55, 1.5, 0.16), cream, 0, 5.05, 5.88);
  part(barnGroup, new THREE.BoxGeometry(1.12, 1.1, 0.18), dark, 0, 5.05, 5.9);
  part(barnGroup, new THREE.BoxGeometry(0.1, 1.1, 0.2), cream, 0, 5.05, 5.92);
  // Warm porch lanterns snapped flush onto both wooden porch posts.
  const porchLantern = gameMaterial(0xffb74d, { emissive: 0xffb74d, emissiveIntensity: 1.65, roughness: 0.35 });
  for (const side of [-1, 1]) {
    part(barnGroup, new THREE.BoxGeometry(0.22, 0.3, 0.18), porchLantern, side * 3.0, 2.35, 8.17);
    part(barnGroup, new THREE.BoxGeometry(0.28, 0.07, 0.24), dark, side * 3.0, 2.53, 8.17);
    part(barnGroup, new THREE.BoxGeometry(0.08, 0.16, 0.08), dark, side * 3.0, 2.62, 8.17);
  }
  // Interior wooden stalls, hay bales and grain sacks.
  for (const sx of [-4.4, -1.5, 1.4, 4.3]) {
    for (const sz of [-4.6, -3.1]) part(barnGroup, new THREE.BoxGeometry(0.16, 1.5, 0.16), wood[1], sx, 0.85, sz);
    part(barnGroup, new THREE.BoxGeometry(2.4, 0.14, 0.16), wood[2], sx, 1.0, -4.6);
    part(barnGroup, new THREE.BoxGeometry(2.4, 0.14, 0.16), wood[2], sx, 1.0, -3.1);
  }
  for (const [hx, hy, hz] of [[-4.6, 0.48, -1.6], [-4.5, 1.05, -1.6], [4.7, 0.48, -1.5]] as const) {
    addAssetPropMesh(barnGroup, 'hayRect', hx, hy - 0.29, hz, 0.06, 1.0);
  }
  for (const [gx, gz] of [[4.4, 0.6], [4.9, 0.95], [5.2, 0.35]]) {
    const sack = part(barnGroup, new THREE.SphereGeometry(0.34, 6, 5), cream, gx, 0.34, gz);
    sack.scale.set(0.9, 1.2, 0.9);
  }
  // Pitched shingled roof group flush on all four walls + porch roof; hidden while inside.
  const roofGroup = new THREE.Group();
  roofGroup.name = 'SunvaleBarnRoof';
  roofGroup.userData.isRoof = true;
  barnGroup.userData.roofGroup = roofGroup;
  barnGroup.add(roofGroup);
  const eaveY = 4.22;
  const roofHalfSpan = 6.8 + 0.46;
  const roofRise = 1.95;
  const roofAngle = Math.atan2(roofRise, roofHalfSpan);
  const roofSlopeLen = Math.hypot(roofHalfSpan, roofRise) + 0.16;
  const roofDepth = 11.6 + 0.86;
  const roofL = part(roofGroup, new THREE.BoxGeometry(roofSlopeLen, 0.24, roofDepth), roofShingle, -roofHalfSpan / 2, eaveY + roofRise / 2 + 0.04, 0);
  roofL.rotation.z = roofAngle;
  const roofR = part(roofGroup, new THREE.BoxGeometry(roofSlopeLen, 0.24, roofDepth), roofShingle, roofHalfSpan / 2, eaveY + roofRise / 2 + 0.04, 0);
  roofR.rotation.z = -roofAngle;
  const roofCourse = (roofShingle as THREE.MeshLambertMaterial).clone();
  if (roofCourse.color) roofCourse.color.multiplyScalar(0.86);
  for (const side of [-1, 1]) {
    for (let c = 0; c < 5; c++) {
      const t = (c + 0.5) / 5;
      const course = part(
        roofGroup,
        new THREE.BoxGeometry(0.3, 0.095, roofDepth + 0.04),
        c % 2 === 0 ? roofCourse : roofShingle,
        side * roofHalfSpan * (1 - t),
        eaveY + roofRise * t + 0.19,
        0,
      );
      course.rotation.z = -side * roofAngle;
    }
  }
  // Heavy overhanging timber ridge beam with end knuckles.
  part(roofGroup, new THREE.BoxGeometry(0.42, 0.34, roofDepth + 0.72), roofEdge, 0, eaveY + roofRise + 0.17, 0);
  for (const end of [-1, 1]) {
    part(roofGroup, new THREE.BoxGeometry(0.54, 0.5, 0.2), roofEdge, 0, eaveY + roofRise + 0.19, end * (roofDepth / 2 + 0.42));
  }
  // Stone barn chimney rising through the back slope.
  const barnChX = -roofHalfSpan * 0.34;
  const barnChZ = -2.6;
  const barnChBaseY = eaveY + roofRise * 0.62;
  part(roofGroup, new THREE.BoxGeometry(1.06, 1.25, 1.06), stone[0], barnChX, barnChBaseY, barnChZ);
  part(roofGroup, new THREE.BoxGeometry(0.86, 1.5, 0.86), stone[0], barnChX, barnChBaseY + 1.0, barnChZ);
  part(roofGroup, new THREE.BoxGeometry(1.08, 0.2, 1.08), stone[0], barnChX, barnChBaseY + 1.8, barnChZ);
  part(roofGroup, new THREE.BoxGeometry(0.46, 0.26, 0.46), roofEdge, barnChX, barnChBaseY + 1.98, barnChZ);
  for (const side of [-1, 1]) {
    const eave = part(roofGroup, new THREE.BoxGeometry(0.16, 0.22, roofDepth + 0.08), roofEdge, side * roofHalfSpan, eaveY + 0.01, 0);
    eave.rotation.z = -side * roofAngle;
  }
  for (const z of [-5.9, -3.0, 0, 3.0, 5.9]) {
    const rafterL = part(roofGroup, new THREE.BoxGeometry(roofSlopeLen - 0.1, 0.12, 0.16), wood[1], -roofHalfSpan / 2, eaveY + roofRise / 2 - 0.02, z);
    rafterL.rotation.z = roofAngle;
    const rafterR = part(roofGroup, new THREE.BoxGeometry(roofSlopeLen - 0.1, 0.12, 0.16), wood[1], roofHalfSpan / 2, eaveY + roofRise / 2 - 0.02, z);
    rafterR.rotation.z = -roofAngle;
  }
  // Solid gable ends fill the triangle between eave line and roof ridge.
  for (const face of [-1, 1]) {
    const gz = face * 5.8;
    const gable = new THREE.BufferGeometry();
    const gw = 6.8;
    const verts = face === 1
      ? [-gw, 4.2, gz, gw, 4.2, gz, 0, eaveY + roofRise, gz]
      : [gw, 4.2, gz, -gw, 4.2, gz, 0, eaveY + roofRise, gz];
    gable.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    gable.computeVertexNormals();
    const gableMesh = new THREE.Mesh(gable, barnRed);
    gableMesh.name = `SunvaleBarnGable-${face > 0 ? 'Front' : 'Back'}`;
    roofGroup.add(gableMesh);
  }
  const porchRoof = part(roofGroup, new THREE.BoxGeometry(6.8, 0.18, 3.0), roofEdge, 0, 3.12, 7.2);
  porchRoof.rotation.x = 0.18;
  roofGroup.traverse((child) => { child.userData.isRoof = true; });
  for (const child of barnGroup.children) {
    if (child === roofGroup || !(child instanceof THREE.Mesh)) continue;
    if (child.position.y > 2.4 || child.position.y + (child.geometry.boundingBox?.max.y ?? 0) > 4.3) child.userData.isRoof = true;
  }
  barnRoofGroup = roofGroup;
  barnRoot = barnGroup;
  barnOrigin = { x: barn.x, z: barn.z, rotation: barn.rotation };
  // Grounded loaded-GLB exterior barrels, crates and firewood by the barn walls.
  addAssetPropMesh(barnGroup, 'barrel', 7.7, 0, 7.4, 0.4, 1.0);
  addAssetPropMesh(barnGroup, 'crate', 6.75, 0, 8.0, -0.2, 1.05);
  addAssetPropMesh(barnGroup, 'crate', 6.8, 0.86, 7.95, 0.25, 0.7);
  addAssetPropMesh(barnGroup, 'logStack', -7.75, 0, 5.4, 0.2, 1.15);
  addAssetPropMesh(barnGroup, 'barrel', -7.65, 0, 7.0, 0.8, 0.9);
  // Sculpted KayKit homestead cart/wheelbarrow by the barn corner.
  addAssetPropMesh(barnGroup, 'wheelbarrow', 5.65, 0, 8.25, -0.35, 0.95);
  // Porch deck and posts outside the front doors.
  part(barnGroup, new THREE.BoxGeometry(6.6, 0.16, 2.5), barnPorchMat, 0, 0.2, 7.05);
  for (const x of [-3.0, 3.0]) {
    part(barnGroup, new THREE.BoxGeometry(0.2, 2.8, 0.2), wood[1], x, 1.55, 8.05);
    part(barnGroup, new THREE.BoxGeometry(0.28, 0.28, 0.28), stone[0], x, 0.28, 8.05);
  }
  // Wall collision segments with an open 3.6-unit front doorway.
  const addWallCollider = (lx1: number, lz1: number, lx2: number, lz2: number): void => {
    const cos = Math.cos(barn.rotation);
    const sin = Math.sin(barn.rotation);
    const point = (lx: number, lz: number) => ({ x: barn.x + lx * cos + lz * sin, z: barn.z - lx * sin + lz * cos });
    const a = point(lx1, lz1);
    const b = point(lx2, lz2);
    const parts = Math.max(1, Math.ceil(Math.hypot(lx2 - lx1, lz2 - lz1) / 1.8));
    for (let i = 0; i < parts; i++) {
      const t0 = i / parts;
      const t1 = (i + 1) / parts;
      colliders.push({ x: a.x + (b.x - a.x) * t0, z: a.z + (b.z - a.z) * t0, x2: a.x + (b.x - a.x) * t1, z2: a.z + (b.z - a.z) * t1, radius: 0.28, tag: 'sunvale-barn-wall' });
    }
  };
  addWallCollider(-6.8, -5.8, 6.8, -5.8);
  addWallCollider(-6.6, -5.8, -6.6, 5.8);
  addWallCollider(6.6, -5.8, 6.6, 5.8);
  addWallCollider(-6.8, 5.8, -1.8, 5.8);
  addWallCollider(1.8, 5.8, 6.8, 5.8);

  // Farm paths are real roads in ROADS (4.0 wide, world-space UVs) so they
  // connect the main road to the front porch and the pasture gate cleanly.

  // ---- Windmill facing North-West toward the main dirt road ----
  const mill = new THREE.Group();
  mill.name = 'SunvaleWindmill';
  mill.position.set(windmill.x, 0, windmill.z);
  // Local +Z (front door and sail hub) points NW toward the road.
  mill.rotation.y = -1.8;
  root.add(mill);
  // Asset-First: sculpted KayKit Medieval Hexagon Windmill, normalised to ~7.0 tall
  // and grounded at box.min.y = 0. Procedural brick-and-oak mill stays as fallback.
  let usedKaykitWindmill = false;
  if (hasGltf('prop.kaykitWindmill')) {
    const model = cloneGltfModel('prop.kaykitWindmill');
    if (model) {
      model.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(model);
      const size = rawBox.getSize(new THREE.Vector3());
      if (size.y > 1e-4) {
        const s = 7.0 / size.y;
        model.scale.setScalar(s);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = scaledBox.getCenter(new THREE.Vector3());
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y -= scaledBox.min.y;
        model.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.castShadow = true;
          child.receiveShadow = true;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (mat?.map) mat.map.colorSpace = THREE.SRGBColorSpace;
          }
        });
      }
      mill.add(model);
      windmillSailsRotor = model.getObjectByName('building_windmill_top_fan_red') ?? null;
      usedKaykitWindmill = true;
    }
  }
  if (usedKaykitWindmill) {
    // The dynamic blade group stays out of static merging so it spins every frame.
    dynamicRoots?.push(mill);
  }
  // Procedural fallback windmill: brick-and-oak tower and simple stick sails.
  if (!usedKaykitWindmill) {
  const millStone = applyPbrToMaterial(gameMaterial(0x8c867a, { roughness: 0.95 }), { color: 'whitewashedBrick', repeatX: 1, repeatY: 1 });
  const millRoof = applyPbrToMaterial(gameMaterial(0x6b3c2d, { roughness: 0.9 }), { color: 'stackedBrick', repeatX: 1, repeatY: 1, tint: 0x9a6a52 });
  const millTimber = applyPbrToMaterial(gameMaterial(0x8a5a32, { roughness: 0.88 }), { color: 'mudForest', repeatX: 1, repeatY: 1, tint: 0xc99a62 });
  const baseGeo = new THREE.CylinderGeometry(3.2, 3.5, 0.22, 10);
  scaleCylinderWallUV(baseGeo, 3.35, 0.22, 3.0);
  part(mill, baseGeo, stone[2], 0, 0.11, 0);
  const towerGeo = new THREE.CylinderGeometry(2.1, 2.9, 7.4, 8);
  scaleCylinderWallUV(towerGeo, 2.6, 7.4, 3.0);
  part(mill, towerGeo, millStone, 0, 3.7, 0);
  const millRoofGeo = new THREE.ConeGeometry(2.8, 2.5, 8);
  scaleCylinderWallUV(millRoofGeo, 2.4, 2.5, 3.0);
  part(mill, millRoofGeo, millRoof, 0, 8.6, 0);
  part(mill, new THREE.BoxGeometry(1.25, 2.2, 0.24), millTimber, 0, 1.15, 2.45);
  // Weathered timber balcony gallery wrapping the tower below the sails.
  const balcony = part(mill, new THREE.CylinderGeometry(3.35, 3.45, 0.22, 12, 1, true), millTimber, 0, 5.45, 0);
  balcony.material = (millTimber as THREE.MeshLambertMaterial).clone();
  (balcony.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    part(mill, new THREE.BoxGeometry(0.13, 0.95, 0.13), millTimber, Math.cos(a) * 3.32, 5.92, Math.sin(a) * 3.32);
  }
  const balconyRail = part(mill, new THREE.TorusGeometry(3.32, 0.07, 5, 20), millTimber, 0, 6.38, 0);
  balconyRail.rotation.x = Math.PI / 2;
  const hub = new THREE.Group();
  hub.position.set(0, 6.0, 2.72);
  mill.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = part(hub, new THREE.BoxGeometry(0.34, 4.6, 0.14), millTimber, 0, 0, 0);
    blade.rotation.z = (i / 4) * TAU;
    blade.translateY(2.3);
  }
  windmillSailsRotor = hub;
  }
  colliders.push({ x: windmill.x, z: windmill.z, radius: 2.8, tag: 'sunvale-windmill' });

  // Five separate narrow tilled wheat rows (1.2 wide, 2.4 spacing) west of the
  // windmill with grass strips between; ForageField plants dense golden clusters.
  const soil = applyPbrToMaterial(gameMaterial(0x4a3524, { roughness: 1 }), {
    color: 'farmSoil',
    repeatX: 1,
    repeatY: 4,
  });
  const rowXs = [50.4, 52.8, 55.2, 57.6, 60.0];
  for (const rx of rowXs) {
    part(root, new THREE.BoxGeometry(1.2, 0.055, 9.0), soil, rx, 0.03, 124.4);
    for (const edge of [-1, 1]) part(root, new THREE.BoxGeometry(0.14, 0.1, 9.0), wood[1], rx + edge * 0.66, 0.05, 124.4);
  }

  // ONE detailed classic oak Spinning Wheel on the front porch beside Barnaby.
  const cosB = Math.cos(barn.rotation), sinB = Math.sin(barn.rotation);
  const swDx = spinningWheel.x - barn.x, swDz = spinningWheel.z - barn.z;
  const swLx = swDx * cosB - swDz * sinB;
  const swLz = swDx * sinB + swDz * cosB;
  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'SunvaleSpinningWheel';
  wheelGroup.position.set(swLx, 0.28, swLz);
  barnGroup.add(wheelGroup);
  const oak = gameMaterial(0x8a5a32, { roughness: 0.85 });
  const oakDark = gameMaterial(0x5b3a20, { roughness: 0.9 });
  const creamWool = gameMaterial(0xf7f2e6, { roughness: 1 });
  const sw = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => part(wheelGroup, g, m, x, y, z);
  // Sturdy A-frame ends and sloped table bench.
  for (const sz of [-0.46, 0.46]) {
    const legA = sw(new THREE.BoxGeometry(0.12, 1.45, 0.12), oak, -0.48, 0.68, sz);
    legA.rotation.z = 0.24;
    const legB = sw(new THREE.BoxGeometry(0.12, 1.45, 0.12), oakDark, 0.26, 0.68, sz);
    legB.rotation.z = -0.28;
    sw(new THREE.BoxGeometry(0.38, 0.1, 0.14), oak, -0.16, 0.02, sz);
  }
  const bench = sw(new THREE.BoxGeometry(1.34, 0.12, 0.62), oak, -0.1, 0.7, 0);
  bench.rotation.z = -0.09;
  sw(new THREE.BoxGeometry(0.86, 0.08, 0.44), oakDark, -0.44, 0.52, 0);
  // Large vertical spoked drive wheel (radius 0.55, 8 spokes) that spins.
  const rotor = new THREE.Group();
  rotor.name = 'SpinningWheelRotor';
  rotor.position.set(0.34, 0.92, 0);
  wheelGroup.add(rotor);
  spinningWheelRotor = rotor;
  const rim = part(rotor, new THREE.TorusGeometry(0.55, 0.055, 6, 20), oak, 0, 0, 0);
  rim.rotation.y = Math.PI / 2;
  const innerRim = part(rotor, new THREE.TorusGeometry(0.47, 0.022, 5, 18), oakDark, 0, 0, 0);
  innerRim.rotation.y = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const spoke = part(rotor, new THREE.BoxGeometry(0.045, 0.92, 0.045), oakDark, 0, 0, 0);
    spoke.rotation.x = (i / 8) * TAU;
  }
  const wheelHub = part(rotor, new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10), oak, 0, 0, 0);
  wheelHub.rotation.z = Math.PI / 2;
  // Upright distaff spindle wrapped in fluffy white wool, plus yarn basket.
  sw(new THREE.CylinderGeometry(0.045, 0.06, 1.35, 7), oakDark, -0.78, 0.98, 0.18);
  for (let i = 0; i < 4; i++) sw(new THREE.SphereGeometry(0.11, 7, 5), creamWool, -0.78, 1.2 + i * 0.1, 0.18).scale.set(1.05, 0.8, 1.05);
  const basket = sw(new THREE.CylinderGeometry(0.26, 0.19, 0.28, 10, 1, true), oak, -0.25, 0.16, 0.58);
  basket.material = gameMaterial(0xa77a42, { roughness: 0.95, side: THREE.DoubleSide });
  sw(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 10), oakDark, -0.25, 0.03, 0.58);
  for (let i = 0; i < 3; i++) sw(new THREE.SphereGeometry(0.12, 8, 6), creamWool, -0.33 + i * 0.085, 0.3, 0.55 + (i % 2) * 0.07);
  colliders.push({ x: spinningWheel.x, z: spinningWheel.z, radius: 0.62, tag: 'sunvale-spinning-wheel' });

  // ---- Pasture fence with 3.5-unit WEST gate opening ----
  const px0 = pasture.x - pasture.halfW;
  const px1 = pasture.x + pasture.halfW;
  const pz0 = pasture.z - pasture.halfD;
  const pz1 = pasture.z + pasture.halfD;
  const gateZ0 = SUNVALE_GATE.z - SUNVALE_GATE.halfWidth;
  const gateZ1 = SUNVALE_GATE.z + SUNVALE_GATE.halfWidth;
  buildFenceRun(root, colliders, wood, px0, pz0, px1, pz0); // north
  buildFenceRun(root, colliders, wood, px1, pz0, px1, pz1); // east
  buildFenceRun(root, colliders, wood, px0, pz1, px1, pz1); // south
  buildFenceRun(root, colliders, wood, px0, pz0, px0, gateZ0); // west north of gate
  buildFenceRun(root, colliders, wood, px0, gateZ1, px0, pz1); // west south of gate
  // Heavy gateposts; the opening is fully walkable.
  for (const side of [-1, 1]) {
    // Nudge the right-hand (south) post 0.65u outward onto the grass shoulder so
    // both gateposts clear the dirt gate path.
    const gz = SUNVALE_GATE.z + side * SUNVALE_GATE.halfWidth + (side === 1 ? 0.65 : 0);
    part(root, new THREE.BoxGeometry(0.36, 2.2, 0.36), wood[1], px0, 1.1, gz);
    part(root, new THREE.BoxGeometry(0.48, 0.18, 0.48), stone[0], px0, 2.28, gz);
    colliders.push({ x: px0, z: gz, radius: 0.4, tag: 'sunvale-gate-post' });
    // Gate stands fully open: nothing crosses the walkable opening.
  }

  // ---- Five real animated sheep (rigged animal GLB when available) ----
  flock.length = 0;
  const spacing = (pasture.halfW - 4.5) / 2;
  const offsets: Array<[number, number]> = [
    [-0.35, -0.42], [0.28, -0.46], [-0.55, 0.32], [0.38, 0.24], [0.0, 0.02],
  ];
  offsets.forEach(([ox, oz], i) => {
    const sx = pasture.x + ox * spacing * 1.7;
    const sz = pasture.z + oz * (pasture.halfD - 2.2);
    addSheep(i, sx, sz);
    root.add(flock[i].group);
    // Keep the whole sheep (rig + wool coat + HP bar) out of static merging so
    // its Idle/Walk animation and wandering movement stay live every frame.
    dynamicRoots?.push(flock[i].group);
  });
}

/** Runtime positions of the five Sunvale sheep for interaction and targeting. */
export function sunvaleSheepList(): readonly SunvaleSheep[] {
  return flock;
}

export type SheepStepResolver = (
  x: number,
  z: number,
  radius: number,
  dirX: number,
  dirZ: number,
  distance: number,
) => { x: number; z: number; dirX: number; dirZ: number; blocked: boolean };

/** Shears a living sheep; returns false if it was already sheared or dead. */
export function shearSunvaleSheep(index: number, nowMs: number): boolean {
  const sheep = flock[index];
  if (!sheep || !sheep.alive || sheep.shearedUntil > nowMs) return false;
  sheep.shearedUntil = nowMs + 30000;
  sheep.isSheared = true;
  sheep.woolMesh.visible = false;
  return true;
}

/** Applies melee damage to a Sunvale sheep; returns true when this hit kills it. */
export function damageSunvaleSheep(index: number, damage: number, nowMs: number, sourceX?: number, sourceZ?: number): boolean {
  const sheep = flock[index];
  if (!sheep || !sheep.alive) return false;
  sheep.hp = Math.max(0, sheep.hp - Math.max(1, Math.round(damage)));
  sheep.flash = 0.25;
  sheep.hpBarUntil = nowMs + 5000;
  // Panicked flee: steer away from the attacker inside the fenced pasture until calm again.
  sheep.fleeUntil = nowMs + 4500;
  sheep.fleeFromX = sourceX ?? sheep.x - Math.sin(sheep.yaw);
  sheep.fleeFromZ = sourceZ ?? sheep.z - Math.cos(sheep.yaw);
  drawSheepHpBar(sheep);
  if (sheep.hp <= 0) {
    sheep.alive = false;
    sheep.respawn = 30;
    sheep.shearedUntil = nowMs + 30000;
    return true;
  }
  return false;
}

/** Per-frame calm wandering, panicked flee, sheared-coat regrowth and animation sync. */
export function updateSunvaleFarm(dt: number, time: number, nowMs: number, stepCreature?: SheepStepResolver): void {
  if (spinningWheelRotor) {
    const fast = performance.now() < wheelSpinUntil;
    spinningWheelRotor.rotation.x += dt * (fast ? 7.5 : 0.35);
  }
  if (windmillSailsRotor) {
    // KayKit windmill blades spin in their local XY plane (Z axis).
    windmillSailsRotor.rotation.z += dt * 0.85;
  }
  if (flock.length === 0) return;
  const pasture = SUNVALE.pasture;
  const minX = pasture.x - pasture.halfW + 2.1;
  const maxX = pasture.x + pasture.halfW - 2.1;
  const minZ = pasture.z - pasture.halfD + 2.1;
  const maxZ = pasture.z + pasture.halfD - 2.1;
  const step = Math.min(dt, 0.05);
  for (const sheep of flock) {
    if (!sheep.alive) {
      sheep.respawn -= step;
      if (sheep.respawn <= 0) {
        sheep.alive = true;
        sheep.hp = sheep.maxHp;
        sheep.x = sheep.homeX;
        sheep.z = sheep.homeZ;
        sheep.targetX = sheep.x;
        sheep.targetZ = sheep.z;
        sheep.wait = 1;
        sheep.isSheared = false;
        sheep.shearedUntil = 0;
        sheep.fleeUntil = 0;
      }
      sheep.group.visible = false;
      if (sheep.actor) sheep.actor.group.visible = false;
      continue;
    }
    sheep.group.visible = true;
    sheep.hpBar.visible = nowMs < sheep.hpBarUntil;
    if (sheep.flash > 0) sheep.flash = Math.max(0, sheep.flash - step);
    // Never stand on water: push any overlapping sheep onto the nearest dry bank.
    if (isWaterAt(sheep.x, sheep.z, 3.5)) {
      const dry = nearestDryLand(sheep.x, sheep.z, ANIMAL_WATER_CLEARANCE, minX, maxX, minZ, maxZ);
      sheep.x = dry.x;
      sheep.z = dry.z;
      sheep.targetX = dry.x;
      sheep.targetZ = dry.z;
    }
    let moving = false;
    let fleeing = false;
    const fleeSpeed = 3.8;
    if (sheep.fleeUntil > nowMs) {
      // Panicked flee: run directly away from the attacker, staying inside the fence.
      fleeing = true;
      sheep.wait = 0;
      let fx = sheep.x - sheep.fleeFromX;
      let fz = sheep.z - sheep.fleeFromZ;
      const fl = Math.hypot(fx, fz);
      if (fl > 0.001) {
        fx /= fl;
        fz /= fl;
      } else {
        fx = Math.sin(sheep.yaw);
        fz = Math.cos(sheep.yaw);
      }
      // Keep the flee target inside the pasture fence; slide along the fence if the direct path exits.
      let tx = Math.max(minX, Math.min(maxX, sheep.x + fx * 5));
      let tz = Math.max(minZ, Math.min(maxZ, sheep.z + fz * 5));
      if (Math.hypot(tx - sheep.x, tz - sheep.z) < 1.2) {
        const leftX = Math.max(minX, Math.min(maxX, sheep.x - fz * 5));
        const leftZ = Math.max(minZ, Math.min(maxZ, sheep.z + fx * 5));
        const rightX = Math.max(minX, Math.min(maxX, sheep.x + fz * 5));
        const rightZ = Math.max(minZ, Math.min(maxZ, sheep.z - fx * 5));
        if (Math.hypot(leftX - sheep.x, leftZ - sheep.z) >= Math.hypot(rightX - sheep.x, rightZ - sheep.z)) {
          tx = leftX; tz = leftZ;
        } else {
          tx = rightX; tz = rightZ;
        }
      }
      const fdx = tx - sheep.x;
      const fdz = tz - sheep.z;
      const fdist = Math.hypot(fdx, fdz);
      if (fdist > 0.1) {
        const dirX = fdx / fdist;
        const dirZ = fdz / fdist;
        const stepDist = fleeSpeed * step;
        const attempt = stepCreature
          ? stepCreature(sheep.x, sheep.z, 0.65, dirX, dirZ, stepDist)
          : { x: Math.max(minX, Math.min(maxX, sheep.x + dirX * stepDist)), z: Math.max(minZ, Math.min(maxZ, sheep.z + dirZ * stepDist)), dirX, dirZ, blocked: false };
        const nx = Math.max(minX, Math.min(maxX, attempt.x));
        const nz = Math.max(minZ, Math.min(maxZ, attempt.z));
        if (!isWaterAt(nx, nz, ANIMAL_WATER_CLEARANCE) && !attempt.blocked) {
          sheep.x = nx;
          sheep.z = nz;
          const wantYaw = Math.atan2(attempt.dirX, attempt.dirZ);
          sheep.yaw += Math.atan2(Math.sin(wantYaw - sheep.yaw), Math.cos(wantYaw - sheep.yaw)) * Math.min(1, step * 12);
          moving = true;
        } else {
          sheep.fleeUntil = Math.min(sheep.fleeUntil, nowMs + 120);
        }
      }
    } else if (sheep.wait > 0) {
      sheep.wait -= step;
    } else {
      const dx = sheep.targetX - sheep.x;
      const dz = sheep.targetZ - sheep.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        const seed = Math.sin(time * 1.3 + sheep.phase * 7.1 + sheep.homeX * 2.7) * 43758.5453;
        const r = seed - Math.floor(seed);
        let tx = minX + r * (maxX - minX);
        let tz = minZ + ((r * 5.37) % 1) * (maxZ - minZ);
        if (r > 0.78 || isWaterAt(tx, tz, ANIMAL_WATER_CLEARANCE)) {
          tx = sheep.homeX;
          tz = sheep.homeZ;
        }
        sheep.targetX = tx;
        sheep.targetZ = tz;
        sheep.wait = 1.6 + r * 3.2;
      } else {
        const dirX = dx / dist;
        const dirZ = dz / dist;
        const stepDist = sheep.speed * step;
        const attempt = stepCreature
          ? stepCreature(sheep.x, sheep.z, 0.65, dirX, dirZ, stepDist)
          : { x: Math.max(minX, Math.min(maxX, sheep.x + dirX * stepDist)), z: Math.max(minZ, Math.min(maxZ, sheep.z + dirZ * stepDist)), dirX, dirZ, blocked: false };
        const nx = Math.max(minX, Math.min(maxX, attempt.x));
        const nz = Math.max(minZ, Math.min(maxZ, attempt.z));
        if (isWaterAt(nx, nz, ANIMAL_WATER_CLEARANCE) || isWaterAt(nx + dirX * 2.2, nz + dirZ * 2.2, ANIMAL_WATER_CLEARANCE)) {
          sheep.targetX = sheep.homeX;
          sheep.targetZ = sheep.homeZ;
          sheep.wait = 0.4;
        } else if (attempt.blocked) {
          // Obstacle avoidance steering already deflected ±75°; retarget so the sheep keeps moving cleanly.
          sheep.targetX = Math.max(minX, Math.min(maxX, sheep.x + attempt.dirX * 3));
          sheep.targetZ = Math.max(minZ, Math.min(maxZ, sheep.z + attempt.dirZ * 3));
          sheep.wait = 0.2;
        } else {
          sheep.x = nx;
          sheep.z = nz;
          const wantYaw = Math.atan2(attempt.dirX, attempt.dirZ);
          sheep.yaw += Math.atan2(Math.sin(wantYaw - sheep.yaw), Math.cos(wantYaw - sheep.yaw)) * Math.min(1, step * (fleeing ? 12 : 5));
          moving = true;
        }
      }
    }
    sheep.walk = moving;
    sheep.group.position.set(sheep.x, 0, sheep.z);
    sheep.group.rotation.y = sheep.yaw;
    // Visible sheared state: hide the whole wool fleece mesh for 30s, slim cream-tan torso stays.
    const sheared = sheep.shearedUntil > nowMs;
    sheep.isSheared = sheared;
    sheep.woolMesh.visible = !sheep.isSheared;
    if (sheep.actor) {
      sheep.actor.group.visible = true;
      sheep.actor.group.position.set(0, 0, 0);
      sheep.actor.group.rotation.y = 0;
      if (moving) {
        if (fleeing) {
          // Brisk Run/Gallop leg animation while fleeing at 3.8 units/sec.
          if (!sheep.actor.play('run', { fade: 0.12, timeScale: 1.2 })) sheep.actor.play('walk', { fade: 0.12, timeScale: 1.6 });
        } else if (!sheep.actor.play('walk', { fade: 0.2, timeScale: 0.75 })) sheep.actor.play('idle', { fade: 0.2 });
      } else {
        sheep.actor.play('idle', { fade: 0.22 });
      }
      sheep.actor.setFlash(sheep.flash > 0.1, 0xff2a1a, 1.8);
    }
  }
}

export function resetSunvaleFarmRuntimeForTests(): void {
  built = false;
  flock.length = 0;
  spinningWheelRotor = null;
  wheelSpinUntil = 0;
  windmillSailsRotor = null;
}
