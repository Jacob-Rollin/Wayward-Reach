import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PASTURE } from './config';

export type LivestockKind = 'cow' | 'chicken';

export interface LivestockAnimal {
  id: string;
  kind: LivestockKind;
  name: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  wait: number;
  speed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawn: number;
  flash: number;
  phase: number;
  walkPhase: number;
  stride: number;
  scale: number;
  height: number;
  radius: number;
}

/** Small deterministic PRNG so the herd looks the same in every session. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tinted(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const col = new THREE.Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

interface PartSpec {
  geo: THREE.BufferGeometry;
  color: number;
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

function mergeParts(parts: PartSpec[]): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const built: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    euler.set(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0);
    quat.setFromEuler(euler);
    pos.set(part.x ?? 0, part.y ?? 0, part.z ?? 0);
    scale.set(part.sx ?? 1, part.sy ?? 1, part.sz ?? 1);
    matrix.compose(pos, quat, scale);
    const g = tinted(part.geo.clone(), part.color);
    g.applyMatrix4(matrix);
    built.push(g);
    part.geo.dispose();
  }
  const merged = mergeGeometries(built, false) ?? built[0];
  for (const g of built) if (g !== merged) g.dispose();
  return merged;
}

function buildCowGeometry(): THREE.BufferGeometry {
  const hide = 0xf1e8d4;
  const patch = 0x4b3a2e;
  const horn = 0xe9dcc0;
  const hoof = 0x2c2320;
  const snout = 0xd9a79a;
  return mergeParts([
    // Barrel body and shoulder hump.
    { geo: new THREE.BoxGeometry(1.05, 0.78, 1.6), color: hide, y: 0.92 },
    { geo: new THREE.BoxGeometry(0.72, 0.28, 0.8), color: hide, y: 1.36, z: -0.2 },
    // Dark hide patches.
    { geo: new THREE.BoxGeometry(0.45, 0.5, 0.55), color: patch, x: 0.32, y: 1.0, z: -0.38 },
    { geo: new THREE.BoxGeometry(0.5, 0.36, 0.44), color: patch, x: -0.3, y: 0.82, z: 0.42 },
    { geo: new THREE.BoxGeometry(0.3, 0.3, 0.36), color: patch, x: -0.38, y: 1.08, z: -0.25 },
    { geo: new THREE.BoxGeometry(0.3, 0.26, 0.3), color: patch, x: 0.38, y: 0.8, z: 0.5 },
    // Neck and head.
    { geo: new THREE.BoxGeometry(0.55, 0.5, 0.55), color: hide, y: 1.16, z: 0.86 },
    { geo: new THREE.BoxGeometry(0.5, 0.46, 0.5), color: hide, y: 1.28, z: 1.16 },
    { geo: new THREE.BoxGeometry(0.36, 0.24, 0.26), color: snout, y: 1.13, z: 1.43 },
    { geo: new THREE.BoxGeometry(0.16, 0.18, 0.12), color: patch, x: 0.2, y: 1.46, z: 1.02, rz: 0.5 },
    { geo: new THREE.BoxGeometry(0.16, 0.18, 0.12), color: patch, x: -0.2, y: 1.46, z: 1.02, rz: -0.5 },
    // Horns and eyes.
    { geo: new THREE.ConeGeometry(0.06, 0.26, 5), color: horn, x: 0.2, y: 1.6, z: 1.16, rz: -0.55, rx: -0.2 },
    { geo: new THREE.ConeGeometry(0.06, 0.26, 5), color: horn, x: -0.2, y: 1.6, z: 1.16, rz: 0.55, rx: -0.2 },
    { geo: new THREE.BoxGeometry(0.07, 0.07, 0.05), color: 0x1c1714, x: 0.17, y: 1.34, z: 1.39 },
    { geo: new THREE.BoxGeometry(0.07, 0.07, 0.05), color: 0x1c1714, x: -0.17, y: 1.34, z: 1.39 },
    // Legs are separate instanced pivots so they can swing while walking.
    // Udder and tail.
    { geo: new THREE.BoxGeometry(0.32, 0.2, 0.36), color: snout, y: 0.5, z: -0.22 },
    { geo: new THREE.BoxGeometry(0.09, 0.6, 0.09), color: patch, y: 0.78, z: -0.86, rx: 0.28 },
    { geo: new THREE.BoxGeometry(0.16, 0.22, 0.16), color: patch, y: 0.46, z: -0.96, rx: 0.28 },
  ]);
}

function buildChickenGeometry(): THREE.BufferGeometry {
  const feather = 0xf7f1e2;
  const wing = 0xe3d6bd;
  const beak = 0xf0a43a;
  const comb = 0xd84a3a;
  const leg = 0xe7a03c;
  return mergeParts([
    // Body, wing pair and tail.
    { geo: new THREE.IcosahedronGeometry(0.34, 1), color: feather, y: 0.42, sy: 0.92, sz: 1.28 },
    { geo: new THREE.BoxGeometry(0.14, 0.24, 0.34), color: wing, x: 0.32, y: 0.43, z: -0.02, rz: 0.2 },
    { geo: new THREE.BoxGeometry(0.14, 0.24, 0.34), color: wing, x: -0.32, y: 0.43, z: -0.02, rz: -0.2 },
    { geo: new THREE.ConeGeometry(0.16, 0.38, 5), color: wing, y: 0.64, z: -0.46, rx: -0.85 },
    // Neck, head, comb, beak and wattle.
    { geo: new THREE.IcosahedronGeometry(0.18, 1), color: feather, y: 0.64, z: 0.26 },
    { geo: new THREE.IcosahedronGeometry(0.19, 1), color: feather, y: 0.83, z: 0.34 },
    { geo: new THREE.BoxGeometry(0.08, 0.14, 0.22), color: comb, y: 1.02, z: 0.33 },
    { geo: new THREE.BoxGeometry(0.08, 0.1, 0.1), color: comb, y: 0.98, z: 0.45 },
    { geo: new THREE.ConeGeometry(0.07, 0.2, 4), color: beak, y: 0.82, z: 0.57, rx: Math.PI / 2 },
    { geo: new THREE.BoxGeometry(0.07, 0.1, 0.06), color: comb, y: 0.7, z: 0.51 },
    { geo: new THREE.BoxGeometry(0.05, 0.05, 0.04), color: 0x1b1512, x: 0.12, y: 0.89, z: 0.47 },
    { geo: new THREE.BoxGeometry(0.05, 0.05, 0.04), color: 0x1b1512, x: -0.12, y: 0.89, z: 0.47 },
    // Legs are separate instanced pivots so they can swing while walking.
  ]);
}

/** Single cow leg pivoting at the hip (origin at the top of the leg). */
function buildCowLegGeometry(): THREE.BufferGeometry {
  return mergeParts([
    { geo: new THREE.BoxGeometry(0.2, 0.64, 0.2), color: 0xf1e8d4, y: -0.32 },
    { geo: new THREE.BoxGeometry(0.23, 0.14, 0.23), color: 0x2c2320, y: -0.59, z: 0.02 },
  ]);
}

/** Single chicken leg and foot pivoting at the hip. */
function buildChickenLegGeometry(): THREE.BufferGeometry {
  const leg = 0xe7a03c;
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.03, 0.035, 0.26, 4), color: leg, y: -0.13 },
    { geo: new THREE.BoxGeometry(0.14, 0.04, 0.2), color: leg, y: -0.26, z: 0.06 },
  ]);
}

const COW_LEG_PIVOTS = [
  { x: -0.36, z: 0.54, hipY: 0.66, sign: 1 }, // front-left
  { x: 0.36, z: 0.54, hipY: 0.66, sign: -1 }, // front-right
  { x: -0.36, z: -0.54, hipY: 0.66, sign: -1 }, // back-left
  { x: 0.36, z: -0.54, hipY: 0.66, sign: 1 }, // back-right
];
const CHICKEN_LEG_PIVOTS = [
  { x: -0.12, z: 0.02, hipY: 0.29, sign: 1 },
  { x: 0.12, z: 0.02, hipY: 0.29, sign: -1 },
];

/** Instanced low-poly cows and chickens roaming inside the fenced pasture. */
export class LivestockHerd {
  readonly group = new THREE.Group();
  readonly animals: LivestockAnimal[] = [];
  private readonly cowMesh: THREE.InstancedMesh;
  private readonly chickenMesh: THREE.InstancedMesh;
  private readonly cowLegMesh: THREE.InstancedMesh;
  private readonly chickenLegMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly legDummy = new THREE.Object3D();
  private readonly legMatrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly cows: LivestockAnimal[] = [];
  private readonly chickens: LivestockAnimal[] = [];
  private readonly minX = PASTURE.x - PASTURE.halfW + 2.1;
  private readonly maxX = PASTURE.x + PASTURE.halfW - 2.1;
  private readonly minZ = PASTURE.z - PASTURE.halfD + 2.1;
  private readonly maxZ = PASTURE.z + PASTURE.halfD - 2.1;

  constructor() {
    this.group.name = 'LivestockPasture';
    this.group.visible = false;
    const rng = mulberry32(0x51a7c0de);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const cowGeo = buildCowGeometry();
    const chickenGeo = buildChickenGeometry();
    const cowLegGeo = buildCowLegGeometry();
    const chickenLegGeo = buildChickenLegGeometry();
    const cowCount = 5;
    const chickenCount = 8;
    this.cowMesh = new THREE.InstancedMesh(cowGeo, mat, cowCount);
    this.chickenMesh = new THREE.InstancedMesh(chickenGeo, mat, chickenCount);
    this.cowLegMesh = new THREE.InstancedMesh(cowLegGeo, mat, cowCount * COW_LEG_PIVOTS.length);
    this.chickenLegMesh = new THREE.InstancedMesh(chickenLegGeo, mat, chickenCount * CHICKEN_LEG_PIVOTS.length);
    for (const mesh of [this.cowMesh, this.chickenMesh, this.cowLegMesh, this.chickenLegMesh]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.count = 0;
      this.group.add(mesh);
    }

    const pickSpot = (marginX: number, marginZ: number): { x: number; z: number } => {
      for (let attempt = 0; attempt < 30; attempt++) {
        const x = PASTURE.x + (rng() * 2 - 1) * (PASTURE.halfW - marginX);
        const z = PASTURE.z + (rng() * 2 - 1) * (PASTURE.halfD - marginZ);
        // Keep the south gate lane open.
        if (Math.abs(x - PASTURE.x) < 3.2 && z > PASTURE.z + PASTURE.halfD - 3.6) continue;
        return { x, z };
      }
      return { x: PASTURE.x, z: PASTURE.z };
    };
    const cowSlots: Array<[number, number]> = [[-0.55, -0.45], [0.5, -0.48], [-0.55, 0.42], [0.5, 0.42], [0.0, -0.05]];
    const chickenSlots: Array<[number, number]> = [[-0.8, 0.0], [0.78, 0.05], [-0.72, -0.68], [0.05, -0.82], [0.68, -0.68], [-0.48, 0.78], [0.42, 0.78], [0.0, 0.36]];
    const addAnimal = (kind: LivestockKind, index: number): LivestockAnimal => {
      const isCow = kind === 'cow';
      const marginX = isCow ? 2.6 : 1.8;
      const marginZ = isCow ? 2.5 : 1.7;
      // Stratified jittered slots spread the herd across the whole pasture.
      const slots = isCow ? cowSlots : chickenSlots;
      const slot = slots[index % slots.length];
      const spanX = PASTURE.halfW - marginX;
      const spanZ = PASTURE.halfD - marginZ;
      const spot = pickSpot(marginX, marginZ);
      if (slot) {
        spot.x = PASTURE.x + slot[0] * spanX + (rng() - 0.5) * 1.8;
        spot.z = PASTURE.z + slot[1] * spanZ + (rng() - 0.5) * 1.4;
      }
      const animal: LivestockAnimal = {
        id: `${kind}-${index + 1}`,
        kind,
        name: isCow ? 'Cow' : 'Chicken',
        x: spot.x,
        z: spot.z,
        homeX: spot.x,
        homeZ: spot.z,
        yaw: rng() * Math.PI * 2,
        targetX: spot.x,
        targetZ: spot.z,
        wait: rng() * 2.2,
        speed: (isCow ? 0.55 : 1.05) * (0.85 + rng() * 0.3),
        hp: isCow ? 10 : 5,
        maxHp: isCow ? 10 : 5,
        alive: true,
        respawn: 0,
        flash: 0,
        phase: rng() * Math.PI * 2,
        walkPhase: rng() * Math.PI * 2,
        stride: 0,
        scale: isCow ? 1.0 + rng() * 0.12 : 0.95 + rng() * 0.18,
        height: isCow ? 1.65 : 1.05,
        radius: isCow ? 0.8 : 0.38,
      };
      this.animals.push(animal);
      if (isCow) this.cows.push(animal);
      else this.chickens.push(animal);
      return animal;
    };
    for (let i = 0; i < cowCount; i++) addAnimal('cow', i);
    for (let i = 0; i < chickenCount; i++) addAnimal('chicken', i);
    this.cowMesh.count = this.cows.length;
    this.chickenMesh.count = this.chickens.length;
    this.cowLegMesh.count = this.cows.length * COW_LEG_PIVOTS.length;
    this.chickenLegMesh.count = this.chickens.length * CHICKEN_LEG_PIVOTS.length;
    for (let i = 0; i < this.cowMesh.count; i++) this.cowMesh.setColorAt(i, this.color.setHex(0xffffff));
    for (let i = 0; i < this.chickenMesh.count; i++) this.chickenMesh.setColorAt(i, this.color.setHex(0xffffff));
    for (let i = 0; i < this.cowLegMesh.count; i++) this.cowLegMesh.setColorAt(i, this.color.setHex(0xffffff));
    for (let i = 0; i < this.chickenLegMesh.count; i++) this.chickenLegMesh.setColorAt(i, this.color.setHex(0xffffff));
    for (const mesh of [this.cowMesh, this.chickenMesh, this.cowLegMesh, this.chickenLegMesh]) {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private pickTarget(animal: LivestockAnimal, rng: () => number): void {
    const marginX = animal.kind === 'cow' ? 2.6 : 1.8;
    const marginZ = animal.kind === 'cow' ? 2.5 : 1.7;
    animal.targetX = PASTURE.x + (rng() * 2 - 1) * (PASTURE.halfW - marginX);
    animal.targetZ = PASTURE.z + (rng() * 2 - 1) * (PASTURE.halfD - marginZ);
  }

  update(dt: number, time: number, playerX: number, playerZ: number): void {
    const dxp = PASTURE.x - playerX;
    const dzp = PASTURE.z - playerZ;
    // Only animate the herd inside 40 units of the hero; skip it completely beyond that.
    const near = dxp * dxp + dzp * dzp < 40 * 40;
    if (this.group.visible !== near) this.group.visible = near;
    if (!near) return;

    const step = Math.min(dt, 0.2);
    for (const animal of this.animals) {
      let moving = false;
      if (!animal.alive) {
        animal.respawn -= step;
        if (animal.respawn <= 0) {
          animal.alive = true;
          animal.hp = animal.maxHp;
          animal.x = animal.homeX;
          animal.z = animal.homeZ;
          animal.wait = 1;
          animal.targetX = animal.homeX;
          animal.targetZ = animal.homeZ;
          animal.flash = 0;
          animal.stride = 0;
          animal.walkPhase = animal.phase;
        }
      } else {
        if (animal.flash > 0) animal.flash = Math.max(0, animal.flash - step);
        if (animal.wait > 0) {
          animal.wait -= step;
        } else {
          const dx = animal.targetX - animal.x;
          const dz = animal.targetZ - animal.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.25) {
            // Deterministic-ish wandering from position + time; no global RNG churn.
            const seed = Math.sin(time * 1.7 + animal.phase * 13.1 + animal.homeX * 3.3) * 43758.5453;
            const r = seed - Math.floor(seed);
            animal.targetX = this.minX + r * (this.maxX - this.minX);
            animal.targetZ = this.minZ + ((r * 7.13) % 1) * (this.maxZ - this.minZ);
            // Rarely, return toward home so the herd stays spread out.
            if (r > 0.78) {
              animal.targetX = animal.homeX;
              animal.targetZ = animal.homeZ;
            }
            animal.wait = 1.4 + r * 3.4;
          } else {
            const vx = dx / dist;
            const vz = dz / dist;
            animal.x += vx * animal.speed * step;
            animal.z += vz * animal.speed * step;
            animal.yaw += Math.atan2(Math.sin(Math.atan2(vx, vz) - animal.yaw), Math.cos(Math.atan2(vx, vz) - animal.yaw)) * Math.min(1, step * 5);
            animal.x = Math.min(this.maxX, Math.max(this.minX, animal.x));
            animal.z = Math.min(this.maxZ, Math.max(this.minZ, animal.z));
            moving = true;
          }
        }
      }
      if (moving) {
        animal.stride = Math.min(1, animal.stride + step * 8);
        animal.walkPhase += step * (animal.kind === 'cow' ? 7.4 : 14);
      } else {
        animal.stride = Math.max(0, animal.stride - step * 5);
      }

      const mesh = animal.kind === 'cow' ? this.cowMesh : this.chickenMesh;
      const list = animal.kind === 'cow' ? this.cows : this.chickens;
      const index = list.indexOf(animal);
      if (index < 0) continue;
      if (!animal.alive) {
        this.dummy.position.set(animal.x, -5, animal.z);
        this.dummy.rotation.set(0, animal.yaw, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix);
        const hiddenLegMesh = animal.kind === 'cow' ? this.cowLegMesh : this.chickenLegMesh;
        const hiddenPivots = animal.kind === 'cow' ? COW_LEG_PIVOTS.length : CHICKEN_LEG_PIVOTS.length;
        for (let k = 0; k < hiddenPivots; k++) hiddenLegMesh.setMatrixAt(index * hiddenPivots + k, this.dummy.matrix);
        continue;
      }
      const hop = animal.kind === 'chicken' ? Math.abs(Math.sin(time * 6.5 + animal.phase)) * 0.07 : Math.abs(Math.sin(time * 3 + animal.phase)) * 0.015;
      const flashScale = animal.flash > 0 ? 1 + animal.flash * 0.6 : 1;
      this.dummy.position.set(animal.x, hop, animal.z);
      this.dummy.rotation.set(0, animal.yaw, animal.kind === 'chicken' ? Math.sin(time * 6.5 + animal.phase) * 0.05 : 0);
      this.dummy.scale.setScalar(animal.scale * flashScale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(index, this.dummy.matrix);
      if (animal.flash > 0) this.color.setHex(0xff9a86);
      else if (animal.kind === 'cow') this.color.setHex(index % 2 === 0 ? 0xffffff : 0xf3e8da);
      else this.color.setHex(0xffffff);
      mesh.setColorAt(index, this.color);

      // Procedural leg swing: diagonal pairs alternate so cows walk and chickens scurry.
      const legMesh = animal.kind === 'cow' ? this.cowLegMesh : this.chickenLegMesh;
      const pivots = animal.kind === 'cow' ? COW_LEG_PIVOTS : CHICKEN_LEG_PIVOTS;
      const swing = Math.sin(animal.walkPhase) * (animal.kind === 'cow' ? 0.5 : 0.72) * animal.stride;
      for (let k = 0; k < pivots.length; k++) {
        const pivot = pivots[k];
        this.legDummy.position.set(pivot.x, pivot.hipY, pivot.z);
        this.legDummy.rotation.set(swing * pivot.sign, 0, 0);
        this.legDummy.scale.set(1, 1, 1);
        this.legDummy.updateMatrix();
        this.legMatrix.multiplyMatrices(this.dummy.matrix, this.legDummy.matrix);
        legMesh.setMatrixAt(index * pivots.length + k, this.legMatrix);
        legMesh.setColorAt(index * pivots.length + k, this.color);
      }
    }
    for (const mesh of [this.cowMesh, this.chickenMesh, this.cowLegMesh, this.chickenLegMesh]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Applies one hit. Returns true when the animal dies. */
  takeHit(animal: LivestockAnimal, damage: number, dirX: number, dirZ: number): boolean {
    if (!animal.alive) return false;
    animal.hp = Math.max(0, animal.hp - damage);
    animal.flash = 0.22;
    const push = animal.kind === 'cow' ? 0.18 : 0.32;
    const len = Math.hypot(dirX, dirZ) || 1;
    animal.x = Math.min(this.maxX, Math.max(this.minX, animal.x + (dirX / len) * push));
    animal.z = Math.min(this.maxZ, Math.max(this.minZ, animal.z + (dirZ / len) * push));
    if (animal.hp <= 0) {
      animal.alive = false;
      animal.respawn = 14;
      return true;
    }
    return false;
  }

  reset(): void {
    for (const animal of this.animals) {
      animal.alive = true;
      animal.hp = animal.maxHp;
      animal.x = animal.homeX;
      animal.z = animal.homeZ;
      animal.targetX = animal.homeX;
      animal.targetZ = animal.homeZ;
      animal.wait = 0.5;
      animal.respawn = 0;
      animal.flash = 0;
      animal.stride = 0;
      animal.walkPhase = animal.phase;
    }
  }

  dispose(): void {
    this.cowMesh.geometry.dispose();
    this.chickenMesh.geometry.dispose();
    this.cowLegMesh.geometry.dispose();
    this.chickenLegMesh.geometry.dispose();
    (this.cowMesh.material as THREE.Material).dispose();
  }
}
