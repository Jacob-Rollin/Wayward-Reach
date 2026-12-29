import * as THREE from 'three';
import {
  BOSS_DEFS,
  FACTION_BUILDINGS,
  MAP_HALF,
  MAP_SEED,
  PLAZA_RADIUS,
  ROADS,
  STATIONS,
  SUNVALE,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
} from '../../game/config';
import { bakedPropGeometry } from '../../engine/GltfLibrary';
import { distanceToWater, isOnBridge, isOnDock, terrainSurfaceY } from '../terrain';
import { PLAZA_Y, ROAD_Y } from '../groundLayers';
import { TAU } from '../../game/math';
import type { WorldBuilderThis } from './context';
import { ensureRockBoxUV, mulberry32, pointSegmentDistance } from './util';
import { weatheredGraniteMaterial } from '../materials';

const TAU_FULL = TAU;

function makePropMaterial(): THREE.MeshLambertMaterial {
  // Per-instance colours supply the natural meadow palette; baked vertex
  // colours are ignored so a missing colour attribute never washes them out.
  return new THREE.MeshLambertMaterial({ vertexColors: false, color: 0xffffff, side: THREE.DoubleSide });
}

function fillInstancedMesh(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: Array<{ matrix: THREE.Matrix4; color: THREE.Color }>,
): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].matrix);
    mesh.setColorAt(i, items[i].color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.setUsage(THREE.StaticDrawUsage);
    mesh.instanceColor.needsUpdate = true;
  }
  return mesh;
}

function roadPathHalfWidth(road: (typeof ROADS)[number]): number {
  if (road.id === 'farm-gate-path') return road.halfWidth;
  if (road.id === 'farm-road') return 2.0;
  return road.kind === 'dirt' ? road.halfWidth : 2.0;
}

function isQuarryOrHighlandRoad(x: number, z: number): boolean {
  if (x > 78 && z > 4 && z < 66) return true;
  if (Math.hypot(x - 122, z - 24) < 38) return true;
  if (Math.hypot(x - 110, z + 50) < 32) return true;
  return false;
}

/**
 * Sparse InstancedMesh border dressing: small clusters of 2-3 light granite
 * pebbles (#9ca3af, scale 0.15-0.24, flattened y) plus 1-2 fresh green grass
 * tufts (#4d8b31) every 4.5-7.0 units outside the outer road edge.
 */
export function buildBorderDressing(this: WorldBuilderThis): void {
  // Normalise each pebble to a 1-unit footprint so the per-instance scale is
  // the exact 0.15-0.24 world size requested.
  const pebbleGeos = [
    bakedPropGeometry('prop.pebble1', { height: 0.72, uniformTint: 0x9ca3af, tintStrength: 0.85, maxTriangles: 120 }),
    bakedPropGeometry('prop.pebble2', { height: 0.64, uniformTint: 0x9ca3af, tintStrength: 0.85, maxTriangles: 120 }),
    bakedPropGeometry('prop.pebble3', { height: 0.7, uniformTint: 0x9ca3af, tintStrength: 0.85, maxTriangles: 120 }),
  ];
  for (const geo of pebbleGeos) {
    if (!geo) continue;
    ensureRockBoxUV(geo, 1.0);
    geo.computeBoundingBox();
    const box = geo.boundingBox;
    if (!box) continue;
    const footprint = Math.max(
      Math.abs(box.min.x),
      Math.abs(box.max.x),
      Math.abs(box.min.z),
      Math.abs(box.max.z),
      0.001,
    );
    const baseHeight = Math.max(0.001, box.max.y - box.min.y);
    geo.scale(Math.min(1, 1 / footprint), Math.min(1, 0.75 / baseHeight), Math.min(1, 1 / footprint));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
  const tuftGeos = [
    bakedPropGeometry('prop.grassTuft', { height: 0.56, uniformTint: 0x4d8b31, tintStrength: 0.85, maxTriangles: 180 }),
    bakedPropGeometry('prop.grassTuftB', { height: 0.66, uniformTint: 0x4d8b31, tintStrength: 0.85, maxTriangles: 180 }),
  ];
  const pebbleBatches: Array<Array<{ matrix: THREE.Matrix4; color: THREE.Color }>> = pebbleGeos.map(() => []);
  const tuftBatches: Array<Array<{ matrix: THREE.Matrix4; color: THREE.Color }>> = tuftGeos.map(() => []);
  // Actual final pebble/grass colours (material is white, so instance colour
  // is the visible albedo). Subtle variation keeps them organic.
  const pebblePalette = [0x9ca3af, 0xa4abb7, 0x959daa, 0xa0a7b3];
  const quarryPebblePalette = [0x8e98a6, 0x949ead, 0x8993a1];
  const tuftPalette = [0x4d8b31, 0x559638, 0x47812c, 0x5a9b3b];
  const rng = mulberry32(MAP_SEED ^ 0x51b0d3e5);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const distToRoad = (x: number, z: number): number => {
    let best = Infinity;
    const all = this.roadSamples;
    for (let r = 0; r < all.length; r++) {
      const s = all[r];
      for (let i = 0; i < s.length - 1; i++) {
        const d = pointSegmentDistance(x, z, s[i].x, s[i].z, s[i + 1].x, s[i + 1].z);
        if (d < best) best = d;
      }
    }
    return best;
  };

  const blocked = (x: number, z: number, margin: number): boolean => {
    if (distanceToWater(x, z) < 1.1) return true;
    if (isOnBridge(x, z, 1.3) || isOnDock(x, z, 1.0)) return true;
    if (Math.max(Math.abs(x), Math.abs(z)) > MAP_HALF - 4) return true;
    for (const station of STATIONS) {
      if (Math.hypot(x - station.x, z - station.z) < station.radius + margin) return true;
    }
    for (const b of VILLAGE_BUILDINGS) {
      const foot = b.width && b.depth ? Math.hypot(b.width / 2, b.depth / 2) : b.radius;
      if (Math.hypot(x - b.x, z - b.z) < Math.max(b.radius, foot) + margin) return true;
    }
    for (const b of FACTION_BUILDINGS) {
      const foot = b.width && b.depth ? Math.hypot(b.width / 2, b.depth / 2) : b.radius;
      if (Math.hypot(x - b.x, z - b.z) < Math.max(b.radius, foot) + margin) return true;
    }
    if (Math.hypot(x - SUNVALE.barn.x, z - SUNVALE.barn.z) < 4.8 + margin) return true;
    if (Math.hypot(x - SUNVALE.windmill.x, z - SUNVALE.windmill.z) < 2.8 + margin) return true;
    for (const boss of BOSS_DEFS) {
      if (Math.hypot(x - boss.x, z - boss.z) < 4.5) return true;
    }
    return false;
  };

  const addPebble = (x: number, z: number, y: number, palette: number[]): void => {
    const variant = Math.floor(rng() * pebbleGeos.length);
    if (!pebbleGeos[variant]) return;
    const scale = 0.15 + rng() * 0.09; // 0.15 - 0.24
    dummy.position.set(x, y + 0.018 + scale * 0.12, z);
    dummy.rotation.set(0, rng() * TAU_FULL, 0);
    dummy.scale.set(scale, scale * 0.5, scale);
    dummy.updateMatrix();
    color.setHex(palette[Math.floor(rng() * palette.length)]);
    color.offsetHSL(0, 0, (rng() - 0.5) * 0.04);
    pebbleBatches[variant].push({ matrix: dummy.matrix.clone(), color: color.clone() });
  };

  const addTuft = (x: number, z: number, y: number): void => {
    const variant = Math.floor(rng() * tuftGeos.length);
    if (!tuftGeos[variant]) return;
    const s = 0.72 + rng() * 0.45;
    dummy.position.set(x, y + 0.005, z);
    dummy.rotation.set(0, rng() * TAU_FULL, 0);
    dummy.scale.set(s, s * (0.8 + rng() * 0.3), s);
    dummy.updateMatrix();
    color.setHex(tuftPalette[Math.floor(rng() * tuftPalette.length)]);
    color.offsetHSL(0, 0, (rng() - 0.5) * 0.04);
    tuftBatches[variant].push({ matrix: dummy.matrix.clone(), color: color.clone() });
  };

  /** One sparse organic cluster: 2-3 pebbles + 1-2 grass tufts. */
  const addCluster = (
    x: number,
    z: number,
    tx: number,
    tz: number,
    nx: number,
    nz: number,
    side: number,
    halfWidth: number,
    palette: number[],
    requireRoadClear = true,
  ): void => {
    const pebbleCount = 2 + Math.floor(rng() * 2);
    for (let p = 0; p < pebbleCount; p++) {
      const along = (p - (pebbleCount - 1) / 2) * (0.16 + rng() * 0.14) + (rng() - 0.5) * 0.16;
      const out = halfWidth + 0.35 + rng() * 0.4; // 0.35 - 0.75 outside road edge
      const px = x + tx * along + nx * side * out;
      const pz = z + tz * along + nz * side * out;
      if (Math.hypot(px - VILLAGE_CENTER.x, pz - VILLAGE_CENTER.z) < PLAZA_RADIUS + 0.35) continue;
      if (requireRoadClear && distToRoad(px, pz) < halfWidth + 0.32) continue;
      if (blocked(px, pz, 0.55)) continue;
      addPebble(px, pz, terrainSurfaceY(px, pz), palette);
    }
    const tuftCount = 1 + Math.floor(rng() * 2);
    for (let t = 0; t < tuftCount; t++) {
      const along = (t - (tuftCount - 1) / 2) * 0.22 + (rng() - 0.5) * 0.25;
      const out = halfWidth + 0.35 + rng() * 0.4;
      const txPos = x + tx * along + nx * side * out;
      const tzPos = z + tz * along + nz * side * out;
      if (Math.hypot(txPos - VILLAGE_CENTER.x, tzPos - VILLAGE_CENTER.z) < PLAZA_RADIUS + 0.45) continue;
      if (requireRoadClear && distToRoad(txPos, tzPos) < halfWidth + 0.32) continue;
      if (blocked(txPos, tzPos, 0.55)) continue;
      addTuft(txPos, tzPos, terrainSurfaceY(txPos, tzPos));
    }
  };

  // ---- Emberwood Plaza outer rim: sparse clusters with natural gaps --------
  const rimRadius = PLAZA_RADIUS;
  let rimAngle = rng() * 0.6;
  const rimPalette = pebblePalette;
  while (rimAngle < TAU_FULL) {
    const arc = 4.5 + rng() * 2.5;
    const stepAngle = arc / (rimRadius + 0.4);
    if (rng() < 0.62) {
      const out = 0.35 + rng() * 0.4;
      const radius = rimRadius + out;
      const x = VILLAGE_CENTER.x + Math.cos(rimAngle) * radius;
      const z = VILLAGE_CENTER.z + Math.sin(rimAngle) * radius;
      // Leave clean openings where dirt/cobble paths meet the plaza.
      if (distToRoad(x, z) >= 2.85 && !blocked(x, z, 0.55)) {
        const tx = -Math.sin(rimAngle);
        const tz = Math.cos(rimAngle);
        const nx = Math.cos(rimAngle);
        const nz = Math.sin(rimAngle);
        addCluster(x, z, tx, tz, nx, nz, 1, rimRadius - 0.15, rimPalette, false);
      }
    }
    rimAngle += stepAngle + 0.12;
  }

  // ---- Dirt road edges: clusters every 4.5-7.0 units, 75% sparser ----------
  ROADS.forEach((road, index) => {
    if (road.kind !== 'dirt') return;
    const samples = this.roadSamples[index];
    if (!samples || samples.length < 2) return;
    const halfWidth = roadPathHalfWidth(road);
    let carry = 0;
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 1e-4) continue;
      const dx = (b.x - a.x) / segLen;
      const dz = (b.z - a.z) / segLen;
      const nx = -dz;
      const nz = dx;
      let t = carry;
      while (t < segLen) {
        const px = a.x + dx * t;
        const pz = a.z + dz * t;
        const palette = isQuarryOrHighlandRoad(px, pz) ? quarryPebblePalette : pebblePalette;
        const clusterHalf = halfWidth;
        for (const side of [-1, 1]) {
          if (rng() >= 0.55) continue;
          addCluster(px, pz, dx, dz, nx, nz, side, clusterHalf, palette, true);
        }
        // Natural 4.5 - 7.0 unit gaps between clusters.
        t += 4.5 + rng() * 2.5;
      }
      carry = Math.max(0, t - segLen);
    }
  });

  const pebbleMaterial = weatheredGraniteMaterial().clone();
  pebbleMaterial.color.setHex(0xffffff);
  pebbleMaterial.vertexColors = false;
  pebbleMaterial.name = 'BorderPebblesWeatheredGranite';
  pebbleMaterial.needsUpdate = true;
  const tuftMaterial = makePropMaterial();
  pebbleGeos.forEach((geo, variant) => {
    if (!geo) return;
    const mesh = fillInstancedMesh(`BorderPebbles-${variant}`, geo, pebbleMaterial, pebbleBatches[variant]);
    if (mesh) this.globalProps.add(mesh);
  });
  tuftGeos.forEach((geo, variant) => {
    if (!geo) return;
    const mesh = fillInstancedMesh(`BorderGrassTufts-${variant}`, geo, tuftMaterial, tuftBatches[variant]);
    if (mesh) this.globalProps.add(mesh);
  });
}

// Referenced to keep the plaza layer constants co-located with their dressing.
export const BORDER_DRESSING_Y = Math.max(PLAZA_Y, ROAD_Y);
