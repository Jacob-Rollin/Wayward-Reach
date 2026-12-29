// Biome-tinted GLB foliage batches. Each biome reuses one baked tree/boulder
// geometry inside a single THREE.InstancedMesh, so hundreds of props stay at a
// handful of draw calls while geometry remains shared across every instance.
import * as THREE from 'three';
import { bakedPropGeometry, type GltfKey } from '../../engine/GltfLibrary';
import { getLeafBumpTexture, getLeafTexture, getQuarrySlateBumpTexture } from '../surfaceTextures';

const windMaterials: Array<{ material: THREE.Material; uTime: { value: number } }> = [];

/** Advances the shared wind-sway uniform for all instanced foliage batches. */
export function updateBiomeFoliageWind(time: number): void {
  for (const entry of windMaterials) entry.uTime.value = time;
}
import { distanceToWater, getTerrainHeight } from '../terrain';
import { insideBuildingBounds } from '../../game/config';
import { weatheredGraniteMaterial } from '../materials';
import { ensureRockBoxUV } from './util';
import type { WorldBuilderThis } from './context';

interface FoliageSpec {
  key: GltfKey;
  height: number;
  trunkColor?: number;
  leafColor?: number;
  uniformTint?: number;
  tintStrength?: number;
  doubleSided?: boolean;
  maxTriangles: number;
}

interface FoliageCluster {
  id: string;
  spec: FoliageSpec;
  centerX: number;
  centerZ: number;
  radius: number;
  count: number;
  minScale: number;
  maxScale: number;
}

const GRANITE_LIGHT = 0x8e98a6;
const GRANITE = 0x8e98a6;
const GRANITE_MID = 0x8e98a6;

const CLUSTERS: FoliageCluster[] = [
  // Only decorative boulders stay instanced here; every tree in the overworld is
  // now a real choppable resource node with shared canopy wind sway.
  { id: 'meadow-boulders', spec: { key: 'prop.kaykitRock', height: 1.4, uniformTint: GRANITE_LIGHT, tintStrength: 0.82, maxTriangles: 420 }, centerX: 0, centerZ: 45, radius: 44, count: 14, minScale: 0.7, maxScale: 1.35 },
  { id: 'woods-boulders', spec: { key: 'prop.kaykitRock2', height: 1.5, uniformTint: GRANITE_MID, tintStrength: 0.82, maxTriangles: 420 }, centerX: -130, centerZ: 20, radius: 40, count: 14, minScale: 0.8, maxScale: 1.4 },
  // Ironridge Quarry: weathered granite/limestone.
  { id: 'quarry-boulders', spec: { key: 'prop.kaykitRock3', height: 2.0, uniformTint: 0x8c96a4, tintStrength: 0.84, maxTriangles: 420 }, centerX: 122, centerZ: 24, radius: 40, count: 22, minScale: 0.85, maxScale: 1.7 },
  // Ashlands Wilderness: weathered granite outcrops.
  { id: 'ash-boulders', spec: { key: 'prop.kaykitRock2', height: 1.9, uniformTint: GRANITE_LIGHT, tintStrength: 0.82, maxTriangles: 420 }, centerX: 120, centerZ: -130, radius: 54, count: 20, minScale: 0.8, maxScale: 1.6 },
  // Scorched Summit: weathered limestone-granite shards.
  { id: 'summit-boulders', spec: { key: 'prop.kaykitRock3', height: 2.4, uniformTint: GRANITE_MID, tintStrength: 0.84, maxTriangles: 420 }, centerX: -140, centerZ: -140, radius: 32, count: 14, minScale: 0.8, maxScale: 1.8 },
  // KayKit Forest Nature bushes scattered through the meadow and woodland edges.
  { id: 'meadow-bushes', spec: { key: 'prop.kaykitBush', height: 0.95, uniformTint: 0x557f3a, tintStrength: 0.45, doubleSided: true, maxTriangles: 260 }, centerX: 0, centerZ: 45, radius: 46, count: 16, minScale: 0.55, maxScale: 1.05 },
  { id: 'woods-bushes', spec: { key: 'prop.kaykitBush2', height: 1.05, uniformTint: 0x4f7a3c, tintStrength: 0.5, doubleSided: true, maxTriangles: 260 }, centerX: -130, centerZ: 20, radius: 42, count: 20, minScale: 0.6, maxScale: 1.15 },
];

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBiomeFoliage(this: WorldBuilderThis): void {
  const group = new THREE.Group();
  group.name = 'BiomeFoliageInstances';
  const dummy = new THREE.Object3D();
  let seed = 0x51f0a3;
  for (const cluster of CLUSTERS) {
    const spec = cluster.spec;
    let geometry: THREE.BufferGeometry | null = null;
    try {
      geometry = bakedPropGeometry(spec.key, {
        height: spec.height,
        trunkColor: spec.trunkColor,
        leafColor: spec.leafColor,
        uniformTint: spec.uniformTint,
        tintStrength: spec.tintStrength,
        maxTriangles: spec.maxTriangles,
      });
    } catch {
      geometry = null;
    }
    if (!geometry) continue;
    const isBoulderCluster = cluster.id.includes('boulders');
    if (isBoulderCluster) ensureRockBoxUV(geometry, 1.0);
    const material = isBoulderCluster
      ? weatheredGraniteMaterial()
      : new THREE.MeshLambertMaterial({
          vertexColors: true,
          flatShading: true,
          map: spec.doubleSided ? getLeafTexture() : getQuarrySlateBumpTexture(),
          bumpMap: spec.doubleSided ? getLeafBumpTexture() : getQuarrySlateBumpTexture(),
          bumpScale: spec.doubleSided ? 0.035 : 0.06,
          side: spec.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
        });
    geometry.computeBoundingBox();
    const gBox = geometry.boundingBox;
    const halfW = gBox ? (gBox.max.x - gBox.min.x) / 2 : 0.6;
    const halfD = gBox ? (gBox.max.z - gBox.min.z) / 2 : 0.6;
    const maxDim = gBox ? Math.max(gBox.max.x - gBox.min.x, gBox.max.y - gBox.min.y, gBox.max.z - gBox.min.z) : 1;
    if (spec.doubleSided) {
      const uTime = { value: 0 };
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = uTime;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x += sin(uWindTime * 1.25 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23 + position.y * 0.55) * 0.075 * max(position.y, 0.0);\ntransformed.z += cos(uWindTime * 1.05 + instanceMatrix[3].z * 0.27 + position.y * 0.45) * 0.05 * max(position.y, 0.0);\n#endif');
      };
      material.customProgramCacheKey = () => 'wayward-biome-foliage-wind-v1';
      windMaterials.push({ material, uTime });
    }
    const mesh = new THREE.InstancedMesh(geometry, material, cluster.count);
    mesh.name = `BiomeFoliage-${cluster.id}`;
    mesh.castShadow = isBoulderCluster;
    mesh.receiveShadow = isBoulderCluster;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    const rng = seeded((seed += 7919));
    const white = new THREE.Color(1, 1, 1);
    let placed = 0;
    let attempts = 0;
    while (placed < cluster.count && attempts < cluster.count * 12) {
      attempts += 1;
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * cluster.radius;
      const x = cluster.centerX + Math.cos(angle) * radius;
      const z = cluster.centerZ + Math.sin(angle) * radius;
      if (Math.abs(x) > 170 || Math.abs(z) > 170) continue;
      // Keep river banks, shorelines, roads and hub clearings free of foliage.
      if (distanceToWater(x, z) < 5.0) continue;
      if (this.distanceToAnyRoad && this.distanceToAnyRoad(x, z) < 5.5) continue;
      if (Math.hypot(x - 0, z - 45) < 16) continue;
      if (Math.hypot(x - 122, z - 24) < 9) continue;
      if (Math.hypot(x + 85, z + 80) < 12) continue;
      if (Math.hypot(x - 110, z - 115) < 10) continue;
      // Strict building-footprint exclusion (building bounds + 2.5 units): no
      // decorative boulder or bush can ever spawn inside a building interior.
      if (insideBuildingBounds(x, z, 2.5)) continue;
      const scale = cluster.minScale + rng() * (cluster.maxScale - cluster.minScale);
      // Every rock larger than 0.45 units is kept and gets solid collision.
      if (isBoulderCluster && maxDim * scale <= 0.45) continue;
      const y = getTerrainHeight(x, z);
      dummy.position.set(x, y - 0.06, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      if (isBoulderCluster) {
        mesh.setColorAt(placed, white);
        this.colliders.push({ x, z, radius: Math.max(halfW, halfD) * scale * 0.85, tag: 'decorative-boulder' });
      }
      placed += 1;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (placed > 0) {
      if (isBoulderCluster && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      group.add(mesh);
    } else {
      geometry.dispose();
      if (!isBoulderCluster) material.dispose();
    }
  }
  this.root.add(group);
}
