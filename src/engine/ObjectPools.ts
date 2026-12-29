import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BossId } from '../game/progression';
import type { Enemy } from '../game/Enemy';
import type { LivestockAnimal } from '../game/Livestock';
import { randomRange } from '../game/math';

export interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  sx: number;
  sy: number;
  sz: number;
  life: number;
  maxLife: number;
  active: boolean;
  /** Lowest Y this particle can fall to (ore chips settle on the ground). */
  floorY: number;
}

export interface RangedShot {
  group: THREE.Group;
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  enemy: Enemy | null;
  bossId: BossId | null;
  remoteId: string | null;
  livestock: LivestockAnimal | null;
  /** Index of a Sunvale Homestead sheep target, or null. */
  sheepIndex: number | null;
  damage: number;
  critical: boolean;
  active: boolean;
}

/** Pre-allocated hit-particle pool: spawning never creates meshes or geometry. */
export class SparkPool {
  readonly geo: THREE.TetrahedronGeometry;
  readonly sparks: Spark[] = [];
  private readonly materials = new Map<number, THREE.MeshBasicMaterial>();
  private cursor = 0;

  constructor(scene: THREE.Scene, size = 72) {
    this.geo = new THREE.TetrahedronGeometry(0.075, 0);
    for (let i = 0; i < size; i++) {
      const mesh = new THREE.Mesh(this.geo, this.material(0xffffff));
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, life: 0, maxLife: 1, active: false, floorY: -1e9 });
    }
  }

  private material(color: number): THREE.MeshBasicMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false });
      this.materials.set(color, material);
    }
    return material;
  }

  spawn(origin: THREE.Vector3, color: number, count: number): void {
    const material = this.material(color);
    for (let i = 0; i < count; i++) {
      const spark = this.sparks[this.cursor];
      this.cursor = (this.cursor + 1) % this.sparks.length;
      const mesh = spark.mesh;
      mesh.material = material;
      mesh.position.set(origin.x + randomRange(-0.3, 0.3), origin.y + randomRange(-0.15, 0.35), origin.z + randomRange(-0.3, 0.3));
      mesh.scale.setScalar(randomRange(0.65, 1.25));
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      mesh.visible = true;
      spark.active = true;
      spark.vx = randomRange(-2.7, 2.7);
      spark.vy = randomRange(2.2, 4.6);
      spark.vz = randomRange(-2.7, 2.7);
      spark.sx = randomRange(-8, 8);
      spark.sy = randomRange(-8, 8);
      spark.sz = randomRange(-8, 8);
      spark.floorY = -1e9;
      const life = randomRange(0.36, 0.58);
      spark.life = life;
      spark.maxLife = life;
    }
  }

  /**
   * Brief 8-12 chip burst for mined-out ore veins: alternating grey granite
   * and tier-colored ore fragments popping outward and settling on the ground.
   */
  spawnChips(origin: THREE.Vector3, graniteColor: number, oreColor: number, count = 10): void {
    const total = Math.max(8, Math.min(12, Math.round(count)));
    const graniteMat = this.material(graniteColor);
    const oreMat = this.material(oreColor);
    for (let i = 0; i < total; i++) {
      const spark = this.sparks[this.cursor];
      this.cursor = (this.cursor + 1) % this.sparks.length;
      const mesh = spark.mesh;
      mesh.material = i % 2 === 0 ? graniteMat : oreMat;
      mesh.position.set(
        origin.x + randomRange(-0.28, 0.28),
        origin.y + randomRange(-0.1, 0.2),
        origin.z + randomRange(-0.28, 0.28),
      );
      mesh.scale.setScalar(randomRange(0.62, 1.05));
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      mesh.visible = true;
      spark.active = true;
      const angle = (i / total) * Math.PI * 2 + randomRange(-0.28, 0.28);
      const speed = randomRange(1.5, 3.0);
      spark.vx = Math.cos(angle) * speed;
      spark.vz = Math.sin(angle) * speed;
      spark.vy = randomRange(2.5, 4.3);
      spark.sx = randomRange(-9, 9);
      spark.sy = randomRange(-9, 9);
      spark.sz = randomRange(-9, 9);
      const life = randomRange(0.62, 0.95);
      spark.life = life;
      spark.maxLife = life;
      spark.floorY = Math.max(0.04, origin.y - 0.9);
    }
  }

  update(dt: number): void {
    for (const spark of this.sparks) {
      if (!spark.active) continue;
      spark.life -= dt;
      if (spark.life <= 0) {
        spark.active = false;
        spark.mesh.visible = false;
        continue;
      }
      spark.vy -= 10 * dt;
      spark.mesh.position.x += spark.vx * dt;
      spark.mesh.position.y += spark.vy * dt;
      spark.mesh.position.z += spark.vz * dt;
      if (spark.mesh.position.y <= spark.floorY) {
        spark.mesh.position.y = spark.floorY;
        spark.vy = 0;
        spark.vx *= Math.max(0, 1 - dt * 7);
        spark.vz *= Math.max(0, 1 - dt * 7);
        spark.sx *= 0.4;
        spark.sy *= 0.4;
        spark.sz *= 0.4;
      }
      spark.mesh.rotation.x += spark.sx * dt;
      spark.mesh.rotation.y += spark.sy * dt;
      spark.mesh.rotation.z += spark.sz * dt;
      const scale = Math.max(0, Math.min(1, spark.life / spark.maxLife));
      spark.mesh.scale.setScalar(0.3 + scale);
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.materials.forEach((material) => material.dispose());
  }
}

/** Pre-allocated arrow pool: one merged vertex-coloured mesh per arrow (1 draw call per shot). */
export class ArrowPool {
  readonly material: THREE.MeshLambertMaterial;
  readonly shots: RangedShot[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene, size = 4) {
    this.material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      emissive: 0x6b4218,
      emissiveIntensity: 0.8,
    });
    const parts: THREE.BufferGeometry[] = [];
    const addPart = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void => {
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
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      );
      flat.applyMatrix4(m);
      parts.push(flat);
      geo.dispose();
    };
    // Arrow points along +Z. It is large and bright enough to read across the screen.
    addPart(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 5), 0xffe7b8, 0, 0, 0, Math.PI / 2);
    addPart(new THREE.ConeGeometry(0.17, 0.44, 5), 0xffffff, 0, 0, 0.86, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.3, 0.06, 0.4), 0xff6a4f, 0.09, 0, -0.56, 0, 0, 0.55);
    addPart(new THREE.BoxGeometry(0.3, 0.06, 0.4), 0xff6a4f, -0.09, 0, -0.56, 0, 0, -0.55);
    addPart(new THREE.BoxGeometry(0.06, 0.3, 0.4), 0xffe06a, 0, 0.09, -0.56, 0.55, 0, 0);
    addPart(new THREE.BoxGeometry(0.06, 0.3, 0.4), 0xffe06a, 0, -0.09, -0.56, -0.55, 0, 0);
    const merged = mergeGeometries(parts, false) ?? parts[0];
    for (const g of parts) if (g !== merged) g.dispose();
    merged.computeBoundingSphere();
    for (let i = 0; i < size; i++) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(merged, this.material);
      mesh.frustumCulled = false;
      group.add(mesh);
      group.visible = false;
      scene.add(group);
      this.shots.push({
        group,
        mesh,
        elapsed: 0,
        duration: 0.2,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        enemy: null,
        bossId: null,
        remoteId: null,
        livestock: null,
        sheepIndex: null,
        damage: 0,
        critical: false,
        active: false,
      });
    }
  }

  acquire(): RangedShot {
    const shot = this.shots[this.cursor];
    this.cursor = (this.cursor + 1) % this.shots.length;
    return shot;
  }

  release(shot: RangedShot | null): void {
    if (!shot) return;
    shot.active = false;
    shot.group.visible = false;
  }

  dispose(): void {
    this.material.dispose();
    const shared = this.shots[0]?.mesh.geometry;
    shared?.dispose();
  }
}
