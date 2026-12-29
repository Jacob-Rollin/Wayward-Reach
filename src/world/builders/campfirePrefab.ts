import * as THREE from 'three';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import type { WorldBuilderThis } from './context';

export interface CampfirePrefabOptions {
  /** Stable phase/seed offset so nearby fires flicker out of sync. */
  seed?: number;
  /** Name for the root group. */
  name?: string;
}

let prefabSparkGeo: THREE.OctahedronGeometry | null = null;
let prefabSparkMat: THREE.MeshBasicMaterial | null = null;

/** Registers a campfire's spark fountain on the world's shared instanced spark mesh. */
function addPrefabSparks(world: WorldBuilderThis, x: number, z: number, seed: number): void {
  const SPARK_CAPACITY = 96;
  const count = 10;
  if (!prefabSparkGeo) prefabSparkGeo = new THREE.OctahedronGeometry(0.04, 0);
  if (!prefabSparkMat) {
    prefabSparkMat = new THREE.MeshBasicMaterial({
      color: 0xffc46a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
  }
  if (!world.sparkMesh) {
    const mesh = new THREE.InstancedMesh(prefabSparkGeo, prefabSparkMat, SPARK_CAPACITY);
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
  const existing = world.sparkSources as Array<{ offset: number; count: number }>;
  let used = 0;
  for (const source of existing) used = Math.max(used, source.offset + source.count);
  const offset = Math.max(world.sparkOffset as number, used);
  if (offset + count > SPARK_CAPACITY) return;
  world.sparkOffset = offset + count;
  world.sparkSources.push({
    mesh: world.sparkMesh,
    offset,
    active: false,
    originX: x,
    originY: 0.48,
    originZ: z,
    count,
    seed,
    spread: 0.44,
    height: 2.35,
    speed: 0.85,
  });
}

/** Twisted, tapered teardrop flame tongue (custom geometry; never a ConeGeometry). */
function organicFlameGeometry(radius: number, height: number, twist: number, seed: number): THREE.BufferGeometry {
  const rings = 8;
  const segments = 7;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    const y = t * height;
    const fullness = t < 0.22 ? 0.5 + (t / 0.22) * 0.5 : 1;
    const taper = Math.pow(1 - t, 0.82) * fullness;
    const bendX = Math.sin(t * 3.4 + seed) * twist * t;
    const bendZ = Math.cos(t * 2.6 + seed * 1.3) * twist * 0.55 * t;
    const spin = seed + twist * 2.4 * t;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * TAU + spin;
      const rr = radius * taper * (0.86 + 0.14 * Math.sin(a * 2 + t * 4 + seed));
      positions.push(Math.cos(a) * rr + bendX, y, Math.sin(a) * rr + bendZ);
    }
  }
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * segments + s;
      const b = r * segments + ((s + 1) % segments);
      const c = (r + 1) * segments + s;
      const d = (r + 1) * segments + ((s + 1) % segments);
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Soft curved ribbon for a faint rising smoke wisp. */
function smokeRibbonGeometry(width = 0.24, height = 1.05): THREE.BufferGeometry {
  const rows = 7;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const half = width * (0.4 + t * 0.75);
    const sway = Math.sin(t * 4.2) * 0.16 * t;
    const y = t * height;
    positions.push(sway - half, y, 0, sway + half, y, 0);
  }
  for (let r = 0; r < rows - 1; r++) {
    const a = r * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Shared lit animated Campfire Prefab used by every campfire in Wayward Reach.
 * Builds a grey river-stone ring, glowing ember bed, crossed charred logs with
 * hot cracks, 5 organic flame wisps (no cones), rising embers/smoke, sparks and
 * a warm flickering PointLight. Flame meshes are registered on world.flames so
 * the render loop animates them asynchronously.
 */
export function buildCampfirePrefab(
  world: WorldBuilderThis,
  x: number,
  z: number,
  options: CampfirePrefabOptions = {},
): THREE.Group {
  const seed = options.seed ?? Math.abs(x * 0.31 + z * 0.17 + 1.3);
  const group = new THREE.Group();
  group.name = options.name ?? 'CampfirePrefab';
  group.position.set(x, 0, z);
  world.root.add(group);

  const sharedStone = Array.isArray(world.shared?.stoneMats) ? world.shared.stoneMats : null;
  const stones = [
    sharedStone?.[1] ?? gameMaterial(0x747d82, { roughness: 0.98 }),
    gameMaterial(0x5f686d, { roughness: 0.98 }),
    sharedStone?.[2] ?? gameMaterial(0x8a9089, { roughness: 0.98 }),
  ];
  const stoneGeo = new THREE.DodecahedronGeometry(0.22, 0);
  const stoneCount = 9;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * TAU + 0.28;
    const r = 0.95 + (i % 2) * 0.035;
    const stone = shadowMesh(group, stoneGeo, stones[i % stones.length], Math.cos(a) * r, 0.13, Math.sin(a) * r);
    stone.scale.set(0.92 + (i % 3) * 0.08, 0.68 + (i % 2) * 0.1, 1.0);
    stone.rotation.set(0.18 * i, a * 1.45, 0.12 * i);
  }

  const ash = new THREE.Mesh(
    new THREE.CircleGeometry(0.78, 16),
    new THREE.MeshLambertMaterial({
      color: 0x282220,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -5,
    }),
  );
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.009;
  ash.receiveShadow = true;
  group.add(ash);

  // Ember bed and log heat cracks stay separate from the static atlas merge so
  // their emissive glow can pulse in the render loop.
  const glowRoot = new THREE.Group();
  glowRoot.name = 'CampfireEmberGlow';
  group.add(glowRoot);
  const emberMat = new THREE.MeshLambertMaterial({
    color: 0xff7d2e,
    emissive: 0xea580c,
    emissiveIntensity: 1.4,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -7,
  });
  const emberBed = new THREE.Mesh(new THREE.CircleGeometry(0.6, 14), emberMat);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.y = 0.016;
  glowRoot.add(emberBed);
  const crackMat = new THREE.MeshLambertMaterial({
    color: 0xff9a3c,
    emissive: 0xf97316,
    emissiveIntensity: 1.35,
  });
  const crackGeo = new THREE.BoxGeometry(0.055, 0.085, 0.3);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.5;
    const crack = new THREE.Mesh(crackGeo, crackMat);
    crack.position.set(Math.cos(a) * 0.2, 0.25 + (i % 2) * 0.07, Math.sin(a) * 0.2);
    crack.rotation.set(-0.5, -a + Math.PI / 2, 0.18);
    glowRoot.add(crack);
  }
  const glowRoots = world.gltfDynamicRoots as THREE.Object3D[];
  glowRoots.push(glowRoot);
  emberBed.onBeforeRender = () => {
    const t = performance.now() * 0.001;
    emberMat.emissiveIntensity = 1.4 + 0.24 * Math.sin(t * 4.6 + seed);
    crackMat.emissiveIntensity = 1.35 + 0.28 * Math.sin(t * 6.2 + seed * 1.3);
  };

  // Crossed teepee / criss-cross pile of thick charred logs.
  const logGeo = new THREE.CylinderGeometry(0.13, 0.15, 1.25, 6);
  const charMats = [
    gameMaterial(0x2c211b, { roughness: 1 }),
    gameMaterial(0x3a2419, { roughness: 1 }),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.35;
    const log = shadowMesh(group, logGeo, charMats[i % 2], Math.cos(a) * 0.3, 0.4, Math.sin(a) * 0.3);
    log.rotation.order = 'YXZ';
    log.rotation.y = -a;
    log.rotation.z = 0.86;
  }
  for (let i = 0; i < 2; i++) {
    const a = -0.72 + i * 1.44;
    const log = shadowMesh(group, logGeo, charMats[(i + 1) % 2], 0, 0.17 + i * 0.05, 0.04);
    log.rotation.order = 'YXZ';
    log.rotation.y = a;
    log.rotation.z = Math.PI / 2 - 0.08;
  }

  // Organic flame wisps: crimson outer tips, orange mid flames, yellow core.
  const flameRoot = new THREE.Group();
  flameRoot.name = 'CampfirePrefabFlames';
  group.add(flameRoot);
  const flameRoots = world.gltfDynamicRoots as THREE.Object3D[];
  flameRoots.push(flameRoot);
  const flameSpecs = [
    { color: 0xdc2626, radius: 0.25, height: 1.18, twist: 0.15, x: -0.14, y: 0.42, z: 0.03, opacity: 0.76 },
    { color: 0xdc2626, radius: 0.22, height: 1.05, twist: -0.13, x: 0.13, y: 0.41, z: -0.03, opacity: 0.74 },
    { color: 0xf97316, radius: 0.22, height: 0.98, twist: 0.11, x: 0.05, y: 0.38, z: 0.08, opacity: 0.86 },
    { color: 0xf97316, radius: 0.2, height: 0.9, twist: -0.1, x: -0.06, y: 0.37, z: -0.08, opacity: 0.86 },
    { color: 0xfef08a, radius: 0.135, height: 0.66, twist: 0.07, x: 0, y: 0.31, z: 0, opacity: 0.96 },
  ];
  flameSpecs.forEach((spec, i) => {
    const material = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: spec.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(organicFlameGeometry(spec.radius, spec.height, spec.twist, seed + i * 1.7), material);
    const phase = i * 1.7 + (seed % 0.9);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.y = phase;
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    flameRoot.add(mesh);
    world.flames.push({ mesh, baseY: spec.y, phase });
  });

  // Faint rising smoke wisp, gently animated when visible.
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x9aa3a0,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  const smoke = new THREE.Mesh(smokeRibbonGeometry(), smokeMat);
  smoke.name = 'CampfireSmoke';
  smoke.position.set(0.02, 1.18, 0);
  smoke.renderOrder = 4;
  flameRoot.add(smoke);
  smoke.onBeforeRender = () => {
    const t = performance.now() * 0.001;
    smoke.position.y = 1.18 + 0.07 * Math.sin(t * 1.7 + seed);
    smoke.rotation.y = t * 0.3 + seed;
    smokeMat.opacity = 0.085 + 0.03 * Math.sin(t * 2.3 + seed);
  };

  // Warm flickering light registered with World.fireLights.
  const lightBase = 44;
  const fireLight = new THREE.PointLight(0xf97316, lightBase, 13, 2);
  fireLight.position.set(0, 1.5, 0);
  flameRoot.add(fireLight);
  world.fireLights.push({ light: fireLight, base: lightBase, phase: seed * 1.7 });

  // Tiny rising ember motes animated by World.update through world.embers.
  const emberGeo = new THREE.OctahedronGeometry(0.035, 0);
  const emberColors = [0xffd166, 0xff8a3c, 0xffb347];
  for (let i = 0; i < 5; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: emberColors[i % emberColors.length],
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    const ember = new THREE.Mesh(emberGeo, material);
    ember.position.set(0, 0.6, 0);
    ember.frustumCulled = false;
    group.add(ember);
    const emberRoots = world.embers as Array<{ mesh: THREE.Mesh; seed: number; speed: number; radius: number }>;
    emberRoots.push({ mesh: ember, seed: seed + i * 0.83, speed: 0.55 + (i % 3) * 0.12, radius: 0.28 });
  }

  addPrefabSparks(world, x, z, 0.7 + (seed % 2.1));
  return group;
}

/**
 * Indoor stone-hearth fire: smaller organic flame wisps, rising glowing embers and a
 * warm flickering PointLight, all registered with World's shared flame/ember/light arrays.
 * Attached to the hearth group so it follows the station transform.
 */
export function addHearthFire(world: WorldBuilderThis, parent: THREE.Object3D, seed = 1.9, scale = 1): void {
  // Charred stacked firewood logs resting on a glowing #ea580c ember coal bed.
  const hearthRoot = new THREE.Group();
  hearthRoot.name = 'HearthFire';
  hearthRoot.scale.setScalar(scale);
  parent.add(hearthRoot);
  const charredWood = gameMaterial(0x2f211b, { roughness: 0.97 });
  const charredTip = gameMaterial(0x1d1512, { roughness: 0.98 });
  const emberCoal = new THREE.MeshStandardMaterial({
    color: 0x8a2f0f,
    emissive: 0xea580c,
    emissiveIntensity: 1.65,
    roughness: 0.9,
    metalness: 0.02,
  });
  // Glowing coal bed: flattened chunks clustered inside a ~0.72-wide ring.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + seed * 0.3;
    const r = i === 0 ? 0 : 0.18 + (i % 3) * 0.09;
    const coal = shadowMesh(
      hearthRoot,
      new THREE.DodecahedronGeometry(0.11 + (i % 2) * 0.035, 0),
      i % 4 === 0 ? charredTip : emberCoal,
      Math.cos(a) * r,
      0.075 + (i % 2) * 0.025,
      Math.sin(a) * r,
    );
    coal.scale.set(1.18, 0.5, 1.05);
    coal.rotation.y = a * 1.7;
  }
  // Four charred logs crossed and stacked like a real hearth fire.
  const logSpecs = [
    { angle: 0.25, y: 0.16, z: -0.08, len: 0.82, r: 0.085 },
    { angle: -0.38, y: 0.17, z: 0.1, len: 0.78, r: 0.08 },
    { angle: 1.15, y: 0.27, z: 0.02, len: 0.7, r: 0.075 },
    { angle: -1.05, y: 0.29, z: -0.04, len: 0.66, r: 0.07 },
  ];
  for (const spec of logSpecs) {
    const wrap = new THREE.Group();
    wrap.rotation.y = spec.angle;
    hearthRoot.add(wrap);
    const log = shadowMesh(
      wrap,
      new THREE.CylinderGeometry(spec.r, spec.r * 1.1, spec.len, 7),
      charredWood,
      0,
      spec.y,
      spec.z,
    );
    log.rotation.z = Math.PI / 2;
    // Charred end caps add contrast against the glowing coal bed.
    for (const end of [-1, 1]) {
      const cap = shadowMesh(wrap, new THREE.CylinderGeometry(spec.r * 0.92, spec.r * 0.92, 0.035, 7), charredTip, end * (spec.len / 2 + 0.01), spec.y, spec.z);
      cap.rotation.z = Math.PI / 2;
    }
  }
  // Overlapping, smooth organic flame wisps (~1.1 wide x 0.9 tall).
  const flameRoot = new THREE.Group();
  flameRoot.name = 'HearthFlames';
  hearthRoot.add(flameRoot);
  const flameRoots = world.gltfDynamicRoots as THREE.Object3D[] | undefined;
  flameRoots?.push(flameRoot);
  const flameSpecs = [
    { color: 0xdc2626, radius: 0.28, height: 0.86, twist: 0.15, x: -0.24, y: 0.24, z: 0.04, opacity: 0.68 },
    { color: 0xea580c, radius: 0.26, height: 0.8, twist: -0.13, x: 0.23, y: 0.23, z: -0.03, opacity: 0.78 },
    { color: 0xf97316, radius: 0.24, height: 0.74, twist: 0.11, x: 0.02, y: 0.22, z: 0.1, opacity: 0.82 },
    { color: 0xf97316, radius: 0.2, height: 0.66, twist: -0.09, x: -0.06, y: 0.21, z: -0.1, opacity: 0.84 },
    { color: 0xfef08a, radius: 0.15, height: 0.58, twist: 0.06, x: 0, y: 0.2, z: 0, opacity: 0.95 },
  ];
  flameSpecs.forEach((spec, i) => {
    const material = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: spec.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(organicFlameGeometry(spec.radius, spec.height, spec.twist, seed + i * 1.7), material);
    const phase = i * 1.7 + (seed % 0.9);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.y = phase;
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    flameRoot.add(mesh);
    world.flames.push({ mesh, baseY: spec.y, phase });
  });
  const lightBase = 17 * scale;
  const fireLight = new THREE.PointLight(0xff8a3c, lightBase, 9 * scale, 2);
  fireLight.position.set(0, 0.62, 0);
  hearthRoot.add(fireLight);
  world.fireLights.push({ light: fireLight, base: lightBase, phase: seed * 1.7 });
  // Subtle rising glowing embers.
  const emberGeo = new THREE.OctahedronGeometry(0.024, 0);
  const emberColors = [0xffd166, 0xff8a3c, 0xffb347];
  for (let i = 0; i < 6; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: emberColors[i % emberColors.length],
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    const ember = new THREE.Mesh(emberGeo, material);
    ember.position.set(0, 0.46, 0);
    ember.frustumCulled = false;
    hearthRoot.add(ember);
    world.embers.push({ mesh: ember, seed: seed + i * 0.83, speed: 0.48 + (i % 3) * 0.1, radius: 0.34 });
  }
}

/** All flame meshes currently registered by the prefab (tests / audits). */
export function prefabFlameCount(world: WorldBuilderThis): number {
  return (world.flames as Array<{ mesh: THREE.Mesh }>).length;
}
