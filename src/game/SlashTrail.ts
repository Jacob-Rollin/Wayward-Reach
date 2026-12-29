import * as THREE from 'three';

const MAX_SAMPLES = 18;
const SAMPLE_LIFE = 0.16;

interface TrailSample {
  base: THREE.Vector3;
  tip: THREE.Vector3;
  age: number;
}

/**
 * A glowing ribbon built from the sword's path. Two vertices are recorded per
 * sample (near the guard and at the tip), producing a curved slash arc.
 */
export class SlashTrail {
  mesh: THREE.Mesh;

  private samples: TrailSample[] = [];
  private positions = new Float32Array(MAX_SAMPLES * 2 * 3);
  private colors = new Float32Array(MAX_SAMPLES * 2 * 3);
  private geometry: THREE.BufferGeometry;
  private material: THREE.MeshBasicMaterial;
  private colorBase: THREE.Color;
  private colorTip: THREE.Color;
  private readonly initialBase: number;
  private readonly initialTip: number;
  private scratch = new THREE.Color();

  constructor(scene: THREE.Scene, colorA: number, colorB: number) {
    this.initialBase = colorA;
    this.initialTip = colorB;
    this.colorBase = new THREE.Color(colorA);
    this.colorTip = new THREE.Color(colorB);

    this.geometry = new THREE.BufferGeometry();
    const positionAttr = new THREE.BufferAttribute(this.positions, 3);
    positionAttr.setUsage(THREE.DynamicDrawUsage);
    const colorAttr = new THREE.BufferAttribute(this.colors, 3);
    colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', positionAttr);
    this.geometry.setAttribute('color', colorAttr);

    const indices: number[] = [];
    for (let i = 0; i < MAX_SAMPLES - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geometry.setIndex(indices);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
  }

  /** Re-tints the crescent trail to the equipped weapon tier. */
  setColors(colorA: number, colorB: number): void {
    this.colorBase.setHex(colorA);
    this.colorTip.setHex(colorB);
  }

  resetColors(): void {
    this.colorBase.setHex(this.initialBase);
    this.colorTip.setHex(this.initialTip);
  }

  addSample(base: THREE.Vector3, tip: THREE.Vector3): void {
    this.samples.push({ base: base.clone(), tip: tip.clone(), age: 0 });
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
  }

  clear(): void {
    this.samples.length = 0;
    this.geometry.setDrawRange(0, 0);
  }

  update(dt: number): void {
    for (const sample of this.samples) sample.age += dt;
    while (this.samples.length > 0 && this.samples[0].age > SAMPLE_LIFE) {
      this.samples.shift();
    }

    const count = this.samples.length;
    if (count < 2) {
      this.geometry.setDrawRange(0, 0);
      return;
    }

    for (let i = 0; i < count; i++) {
      const sample = this.samples[i];
      // Newer samples are near full brightness; older samples fade to black
      // (transparent under additive blending).
      const life = Math.max(0, 1 - sample.age / SAMPLE_LIFE);
      const fade = life * life * (3 - 2 * life);
      const o = i * 6;

      this.positions[o] = sample.base.x;
      this.positions[o + 1] = sample.base.y;
      this.positions[o + 2] = sample.base.z;
      this.positions[o + 3] = sample.tip.x;
      this.positions[o + 4] = sample.tip.y;
      this.positions[o + 5] = sample.tip.z;

      this.scratch.copy(this.colorBase).multiplyScalar(0.45 * fade);
      this.colors[o] = this.scratch.r;
      this.colors[o + 1] = this.scratch.g;
      this.colors[o + 2] = this.scratch.b;

      this.scratch.copy(this.colorTip).multiplyScalar(fade);
      this.colors[o + 3] = this.scratch.r;
      this.colors[o + 4] = this.scratch.g;
      this.colors[o + 5] = this.scratch.b;
    }

    const positionAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colorAttr = this.geometry.getAttribute('color') as THREE.BufferAttribute;
    positionAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    this.geometry.setDrawRange(0, (count - 1) * 6);
  }

  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
