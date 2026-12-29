import * as THREE from 'three';
import {
  BOSS_DEFS,
  COBBLE_SPOKES,
  FACTION_BUILDINGS,
  GUILD_YARD,
  PASTURE,
  MAP_HALF,
  MAP_SEED,
  PLAZA_RADIUS,
  ROADS,
  STATIONS,
  SUNVALE,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  ZONES,
  insideBuildingBounds,
  type RoadDef,
  type RoadKind,
  type ZoneDef,
  type ZoneId,
} from '../../game/config';
import { CHUNK_GRID, CHUNK_SIZE, MAP_MIN } from '../chunks/chunkGrid';
import { gameMaterial } from '../../game/Character';
import { applyGroundMacroVariation } from '../../engine/materialNoise';
import { applyPbrToMaterial } from '../pbrTextures';
import { bakedPropGeometry } from '../../engine/GltfLibrary';
import { TAU } from '../../game/math';
import {
  BRIDGES,
  OCEAN_Y,
  RIVER_JOIN_CAPS,
  RIVER_SAMPLES,
  WATER_BODIES,
  distanceToWater,
  isOnBridge,
  isOnDock,
  nearestBiomeAt,
  terrainColorHexAt,
  terrainSurfaceY,
} from '../terrain';
import type { WorldBuilderThis } from './context';
import { ensureRockBoxUV, mulberry32, pointSegmentDistance, sampleCurve } from './util';
import {
  GROUND_Y,
  BRIDGE_Y,
  WATER_Y,
  LAKE_WATER_Y,
  ROAD_SHOULDER_Y,
  ROAD_Y,
  PLAZA_Y,
  GROUND_OVERLAY_OFFSET,
} from '../groundLayers';
import {
  getCobbleTexture,
  getWaterBumpTexture,
  getWaterHighlightTexture,
  getWaterSurfaceTexture,
  getWaterTexture,
} from '../textures';

interface RoadPalette {
  terrain: number[];
  path: number[];
}

/** World units covered by one cobble UV unit (matches plaza UVs x/4.5, z/4.5). */
export const PLAZA_COBBLE_UV_DIV = 4.5;
/** Square cobble atlas repeats shared by the plaza disc and doorway aprons. */
export const PLAZA_COBBLE_REPEAT = 8;
/** Brightness applied on top of the cobble map + vertex/instance tones. */
export const PLAZA_COBBLE_TINT = [1.42, 1.33, 1.19] as const;
/** Close stone tones used across the plaza and matching aprons. */
export const PLAZA_COBBLE_COLORS = [0x999387, 0x948e82, 0x9c968a, 0x908a7e] as const;

/**
 * One shared cobblestone material for the single circular plaza and every
 * doorway apron: identical atlas, 8x8 repeat, UV divisor, tint and offsets.
 */
export function createPlazaCobbleMaterial(): THREE.MeshStandardMaterial {
  // 1K PBR paving set (albedo sRGB, NormalGL linear @ 0.45, roughness linear).
  // Falls back to the procedural cobble canvas if the PBR files did not load.
  const base = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
  });
  const material = applyPbrToMaterial(base, {
    color: 'paving070Color',
    normal: 'paving070Normal',
    rough: 'paving070Rough',
    repeatX: PLAZA_COBBLE_REPEAT,
    repeatY: PLAZA_COBBLE_REPEAT,
  });
  if (!material.map) {
    const cobbleMap = getCobbleTexture().clone();
    cobbleMap.wrapS = THREE.RepeatWrapping;
    cobbleMap.wrapT = THREE.RepeatWrapping;
    cobbleMap.repeat.set(PLAZA_COBBLE_REPEAT, PLAZA_COBBLE_REPEAT);
    cobbleMap.needsUpdate = true;
    material.map = cobbleMap;
    material.color.setRGB(PLAZA_COBBLE_TINT[0], PLAZA_COBBLE_TINT[1], PLAZA_COBBLE_TINT[2]);
    material.needsUpdate = true;
  }
  return applyGroundMacroVariation(material, { scale: 1.8, strength: 0.8, warmShift: 0.55 });
}

const ROAD_PALETTES: Record<RoadKind, RoadPalette> = {
  trail: { terrain: [0x5b7d49, 0x668a50, 0x527345, 0x708f58], path: [0xb9a377, 0xa89066, 0xc4ae82, 0x9c845d] },
  dirt: { terrain: [0x9a8a63, 0x8d7e5c, 0xa5946f, 0x84765a], path: [0xc9ae80, 0xbca174, 0xd2b98a, 0xb2966b] },
  marsh: { terrain: [0x4e6b5f, 0x587568, 0x476157, 0x5f7a69], path: [0x7d7a60, 0x8a8469, 0x6e6b56, 0x8f886f] },
  mountain: { terrain: [0x6b625a, 0x786d62, 0x5d554e, 0x85796a], path: [0xa39b8c, 0x938b7c, 0xb4aa99, 0x887f72] },
  cobble: { terrain: [0x777263, 0x6b675a, 0x827c6c], path: [0xa19b8d, 0x8f897d, 0xb0a99a, 0x868074] },
  ash: { terrain: [0x4a3d40, 0x3d3236, 0x56464a, 0x332a2f], path: [0x7a5a52, 0x6a4b46, 0x88665b, 0x5c403d] },
};

export function roadControlLength(this: WorldBuilderThis, road: RoadDef): number {
  let length = 0;
  for (let i = 0; i < road.points.length - 1; i++) {
    length += Math.hypot(road.points[i + 1][0] - road.points[i][0], road.points[i + 1][1] - road.points[i][1]);
  }
  return length;
}

/**
 * One seamless 280 x 280 landmass split into per-chunk vertex-coloured grids.
 * Biomes blend organically through terrainColorHexAt(), and every square is a
 * culled 70 x 70 chunk on the 4 x 4 grid.
 */
export function buildLandmass(this: WorldBuilderThis): void {
  // Low-poly ground: 8 x 8 segments per 70-unit square (32 x 32 across the world).
  const CELLS = 16;
  const CELL = CHUNK_SIZE / CELLS;
  const VERTS = CELLS + 1;
  const color = new THREE.Color();
  for (let row = 0; row < CHUNK_GRID; row++) {
    for (let col = 0; col < CHUNK_GRID; col++) {
      const chunkIndex = row * CHUNK_GRID + col;
      const x0 = MAP_MIN + col * CHUNK_SIZE;
      const z0 = MAP_MIN + row * CHUNK_SIZE;
      const positions = new Float32Array(VERTS * VERTS * 3);
      const colors = new Float32Array(VERTS * VERTS * 3);
      const uvs = new Float32Array(VERTS * VERTS * 2);
      const shores = new Float32Array(VERTS * VERTS);
      const coasts = new Float32Array(VERTS * VERTS);
      const roadShoulders = new Float32Array(VERTS * VERTS);
      for (let iz = 0; iz < VERTS; iz++) {
        for (let ix = 0; ix < VERTS; ix++) {
          const wx = Math.min(MAP_HALF, Math.max(MAP_HALF * -1, x0 + ix * CELL));
          const wz = Math.min(MAP_HALF, Math.max(MAP_HALF * -1, z0 + iz * CELL));
          const index = iz * VERTS + ix;
          // Packed-earth road shoulder mask (1 at the road edge fading to 0 ~4.5u out).
          const roadD = this.distanceToAnyRoad(wx, wz);
          roadShoulders[index] = 1 - Math.max(0, Math.min(1, (roadD - 1.8) / 2.8));
          positions[index * 3] = wx;
          positions[index * 3 + 1] = terrainSurfaceY(wx, wz);
          positions[index * 3 + 2] = wz;
          // 1.2-unit sandy/pebble riverbank skirt around lakes, ponds and rivers,
          // plus a 4.0-unit warm beach rim with gently rounded island corners.
          const waterD = distanceToWater(wx, wz);
          shores[index] = 1 - Math.max(0, Math.min(1, waterD / 1.2));
          const cornerX = Math.max(0, Math.abs(wx) - (MAP_HALF - 13));
          const cornerZ = Math.max(0, Math.abs(wz) - (MAP_HALF - 13));
          const roundedCorner = 13 - Math.hypot(cornerX, cornerZ);
          const edgeD = Math.min(MAP_HALF - Math.abs(wx), MAP_HALF - Math.abs(wz), roundedCorner);
          coasts[index] = 1 - Math.max(0, Math.min(1, edgeD / 4.0));
          // 3.4 m per grass tile: blades read crisp instead of smearing across 7 m.
          uvs[index * 2] = wx / 3.4;
          uvs[index * 2 + 1] = wz / 3.4;
          color.setHex(terrainColorHexAt(wx, wz));
          // Broad sunlit patches and finer dapple give each biome depth
          // without adding triangles or draw calls.
          const broad = 0.5 + 0.5 * Math.sin(wx * 0.37 + wz * 0.23) * Math.sin(wz * 0.31 - wx * 0.19 + 1.3);
          const dapple = 0.5 + 0.5 * Math.sin(wx * 1.73 + wz * 0.61 + 0.4) * Math.sin(wz * 1.37 - wx * 0.43);
          const shade = 0.88 + broad * 0.12 + dapple * 0.1;
          color.multiplyScalar(shade);
          colors[index * 3] = Math.min(1, color.r);
          colors[index * 3 + 1] = Math.min(1, color.g);
          colors[index * 3 + 2] = Math.min(1, color.b);
        }
      }
      const indices: number[] = [];
      for (let iz = 0; iz < CELLS; iz++) {
        for (let ix = 0; ix < CELLS; ix++) {
          const a = iz * VERTS + ix;
          const b = a + 1;
          const c = a + VERTS;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geometry.setAttribute('shore', new THREE.BufferAttribute(shores, 1));
      geometry.setAttribute('coast', new THREE.BufferAttribute(coasts, 1));
      geometry.setAttribute('roadShoulder', new THREE.BufferAttribute(roadShoulders, 1));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const ground = new THREE.Mesh(geometry, this.terrainMat);
      ground.receiveShadow = true;
      ground.name = `Land-${col}_${row}`;
      this.chunkGroups[chunkIndex].add(ground);
    }
  }
}

/**
 * Returns the left/right bank points for one river sample using a clamped miter.
 * Miter joins are capped at 1.15x the local half-width so sharp bends never
 * shoot a triangular spike outside the shoreline border.
 */
function riverBankPoints(
  i: number,
  widthScale: number,
  samples: typeof RIVER_SAMPLES,
): { left: { x: number; z: number }; right: { x: number; z: number } } {
  const point = samples[i];
  const prev = i > 0 && samples[i - 1].branch === point.branch ? samples[i - 1] : null;
  const next = i + 1 < samples.length && samples[i + 1].branch === point.branch ? samples[i + 1] : null;
  let px = 0;
  let pz = 0;
  if (prev) {
    const dx = point.x - prev.x;
    const dz = point.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    px = dx / len;
    pz = dz / len;
  }
  let nx = 0;
  let nz = 0;
  if (next) {
    const dx = next.x - point.x;
    const dz = next.z - point.z;
    const len = Math.hypot(dx, dz) || 1;
    nx = dx / len;
    nz = dz / len;
  }
  const w = point.halfWidth * widthScale;
  if (!prev && !next) return { left: { x: point.x, z: point.z }, right: { x: point.x, z: point.z } };
  if (!prev) {
    px = nx; pz = nz;
  } else if (!next) {
    nx = px; nz = pz;
  }
  // Bank normal for each adjacent segment; average them into a clamped miter.
  const n1x = -pz;
  const n1z = px;
  const n2x = -nz;
  const n2z = nx;
  let mx = n1x + n2x;
  let mz = n1z + n2z;
  const mlen = Math.hypot(mx, mz);
  if (mlen < 1e-4) {
    mx = n1x;
    mz = n1z;
  } else {
    mx /= mlen;
    mz /= mlen;
  }
  const cosHalf = Math.max(0.35, mx * n1x + mz * n1z);
  const miterLength = w / cosHalf;
  const halfWidth = w;
  // Clamp outer miter vertex offsets: Math.min(miterLength, halfWidth * 1.15).
  const reach = Math.min(miterLength, halfWidth * 1.15);
  return {
    left: { x: point.x + mx * reach, z: point.z + mz * reach },
    right: { x: point.x - mx * reach, z: point.z - mz * reach },
  };
}

/** Builds one ribbon mesh along the river (instanced/merged water stays cheap). */
function buildRiverRibbon(this: WorldBuilderThis, widthScale: number, y: number, material: THREE.Material, name: string): void {
  const positions: number[] = [];
  const uvs: number[] = [];
  const banks: number[] = [];
  const samples = RIVER_SAMPLES;
  let prevLeft: { x: number; z: number } | null = null;
  let prevRight: { x: number; z: number } | null = null;
  let prevCenter: { x: number; z: number } | null = null;
  let along = 0;
  const acrossSpan = 0.75;
  for (let i = 0; i < samples.length; i++) {
    const point = samples[i];
    if (prevLeft && samples[i - 1].branch !== point.branch) {
      prevLeft = null;
      prevRight = null;
      prevCenter = null;
      along = 0;
    }
    if (i > 0 && samples[i - 1].branch === point.branch) {
      const prevSample = samples[i - 1];
      along += Math.hypot(point.x - prevSample.x, point.z - prevSample.z);
      prevCenter = { x: prevSample.x, z: prevSample.z };
    }
    const { left, right } = riverBankPoints(i, widthScale, samples);
    if (prevLeft && prevRight && prevCenter) {
      // Channel-aligned UVs: u runs across the banks, v runs along the river
      // arc length from source to mouth. A center column carries a 0 bank
      // value so deep water is sapphire and both banks blend to turquoise.
      const v0 = along * 0.14;
      const vPrev = Math.max(0, v0 - Math.hypot(point.x - prevCenter.x, point.z - prevCenter.z) * 0.14);
      const verts: Array<[{ x: number; z: number }, number, number, number]> = [
        [prevLeft, 0, vPrev, 1],
        [left, 0, v0, 1],
        [prevCenter, acrossSpan * 0.5, vPrev, 0],
        [point, acrossSpan * 0.5, v0, 0],
        [prevRight, acrossSpan, vPrev, 1],
        [right, acrossSpan, v0, 1],
      ];
      const triIndex: Array<[number, number, number]> = [
        [0, 1, 2], [2, 1, 3],
        [2, 3, 4], [4, 3, 5],
      ];
      for (const tri of triIndex) {
        const cx = (verts[tri[0]][0].x + verts[tri[1]][0].x + verts[tri[2]][0].x) / 3;
        const cz = (verts[tri[0]][0].z + verts[tri[1]][0].z + verts[tri[2]][0].z) / 3;
        if (Math.abs(cx) > MAP_HALF - 0.5 || Math.abs(cz) > MAP_HALF - 0.5) continue;
        for (const k of tri) {
          const v = verts[k];
          positions.push(v[0].x, y, v[0].z);
          uvs.push(v[1], v[2]);
          banks.push(v[3]);
        }
      }
    }
    prevLeft = left;
    prevRight = right;
  }
  // Rounded semicircular caps terminate tributary forks cleanly at the main centerline.
  const capSegments = 12;
  for (const cap of RIVER_JOIN_CAPS) {
    const w = cap.halfWidth * widthScale;
    const outLen = Math.hypot(cap.outX, cap.outZ) || 1;
    const ox = cap.outX / outLen;
    const oz = cap.outZ / outLen;
    // Left normal perpendicular to the outward end direction.
    const nx = -oz;
    const nz = ox;
    const fan: Array<{ x: number; z: number; u: number; v: number; bank: number }> = [];
    for (let k = 0; k <= capSegments; k++) {
      const a = -Math.PI / 2 + (k / capSegments) * Math.PI;
      const cx = Math.cos(a);
      const sn = Math.sin(a);
      const px = cap.x + nx * cx * w + ox * sn * w;
      const pz = cap.z + nz * cx * w + oz * sn * w;
      fan.push({ x: px, z: pz, u: (px - cap.x) * 0.14, v: (pz - cap.z) * 0.14, bank: 1 });
    }
    for (let k = 0; k < capSegments; k++) {
      const a = fan[k];
      const b = fan[k + 1];
      const c = { x: cap.x, z: cap.z, u: 0, v: 0, bank: 0 };
      const crossY = (b.z - c.z) * (a.x - c.x) - (b.x - c.x) * (a.z - c.z);
      const tri = crossY >= 0 ? [c, a, b] : [c, b, a];
      for (const p of tri) {
        positions.push(p.x, y, p.z);
        uvs.push(p.u, p.v);
        banks.push(p.bank);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('bank', new THREE.Float32BufferAttribute(banks, 1));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = -3;
  this.globalProps.add(mesh);
}

export function buildWater(this: WorldBuilderThis): void {
  // Water exists only as the winding river and small lakes / ponds. There is
  // no surrounding ocean: the landmass is continuous from edge to edge.
  const waterMap = getWaterTexture();
  this.waterMap = waterMap;
  // 100% solid opaque river blue (#1b6ca8) with subtle animated #38bdf8
  // ripple highlights. No translucent overlay and no legacy square water tiles.
  const surfaceMap = getWaterSurfaceTexture();
  const highlightMap = getWaterHighlightTexture();
  this.waterHighlightMap = highlightMap;
  const waterMat = new THREE.MeshStandardMaterial({
    roughness: 0.55,
    metalness: 0.02,
    envMapIntensity: 0.18,
    bumpMap: getWaterBumpTexture(),
    bumpScale: 0.035,
    color: 0x1b6ca8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.42,
    emissiveMap: highlightMap,
    map: surfaceMap,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    ...GROUND_OVERLAY_OFFSET,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  // Depth-tinted opaque water: deep sapphire #0e4f82 centre -> clear turquoise #2693c4
  // banks, with two cross-scrolling procedural ripple glints catching warm sunlight.
  // Both river and lake meshes carry a `bank` attribute (0 deep centre, 1 shore).
  const waterTime = { value: 0 };
  this.waterTimeUniform = waterTime;
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaywardWaterPos;\nvarying float vWaywardBank;\nattribute float bank;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaywardWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWaywardBank = bank;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWaterTime;
        varying vec3 vWaywardWaterPos;
        varying float vWaywardBank;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float waywardBank = clamp(vWaywardBank, 0.0, 1.0);
        vec3 waywardDeep = vec3(0.055, 0.31, 0.51);
        vec3 waywardTurquoise = vec3(0.149, 0.576, 0.769);
        vec3 waywardDepthTint = mix(waywardDeep, waywardTurquoise, smoothstep(0.12, 0.95, waywardBank));
        diffuseColor.rgb = mix(diffuseColor.rgb, waywardDepthTint * 1.32, 0.88);
        // Two cross-scrolling procedural ripple normal waves.
        vec2 ripA = vWaywardWaterPos.xz * 0.85 + vec2(uWaterTime * 0.55, uWaterTime * 0.38);
        vec2 ripB = vWaywardWaterPos.xz * 1.35 + vec2(-uWaterTime * 0.31, uWaterTime * 0.62);
        float waveA = sin(ripA.x + sin(ripA.y * 1.7)) * cos(ripA.y * 1.3);
        float waveB = sin(ripB.y * 1.9 + sin(ripB.x * 0.9)) * cos(ripB.x * 1.1);
        float waywardGlint = pow(max(0.0, waveA * 0.55 + waveB * 0.55), 6.0);
        diffuseColor.rgb += vec3(1.0, 0.86, 0.58) * waywardGlint * 0.45;
        totalEmissiveRadiance += vec3(0.12, 0.45, 0.66) * (0.32 + waywardGlint * 0.75);`);
  };
  waterMat.customProgramCacheKey = () => 'wayward-water-depth-v2';
  waterMat.needsUpdate = true;
  // Slightly inset ribbon stays strictly inside the river banks so no jagged
  // triangles ever poke out onto the shore. River bed sits at WATER_Y (-0.15).
  buildRiverRibbon.call(this, 0.97, WATER_Y, waterMat, 'River');

  // Lakes and ponds: instanced ellipse discs that follow the same collision shape.
  // The unified lake surface sits at LAKE_WATER_Y (-0.13), 0.02 above the river
  // bed, so river/lake overlap is covered cleanly with zero Z-fighting.
  const pondGeo = new THREE.CircleGeometry(1, 32);
  pondGeo.rotateX(-Math.PI / 2);
  const pondUv = pondGeo.getAttribute('uv') as THREE.BufferAttribute;
  const pondBank = new Float32Array(pondUv.count);
  for (let i = 0; i < pondUv.count; i += 1) {
    const du = pondUv.getX(i) - 0.5;
    const dv = pondUv.getY(i) - 0.5;
    pondBank[i] = Math.min(1, Math.hypot(du, dv) * 2);
  }
  pondGeo.setAttribute('bank', new THREE.BufferAttribute(pondBank, 1));
  const yAxis = new THREE.Vector3(0, 1, 0);
  const pondWater = new THREE.InstancedMesh(pondGeo, waterMat, WATER_BODIES.length);
  pondWater.name = 'Ponds';
  pondWater.receiveShadow = true;
  pondWater.frustumCulled = false;
  pondWater.renderOrder = -3;
  const pondQuat = new THREE.Quaternion();
  const pondPos = new THREE.Vector3();
  const pondScale = new THREE.Vector3();
  const pondMat4 = new THREE.Matrix4();

  WATER_BODIES.forEach((body, index) => {
    // Main basin stays at -0.13; overlapping lobes drop 0.8 mm each so shared
    // lobe intersections never share a depth plane (zero Z-fighting).
    pondPos.set(body.x, LAKE_WATER_Y - index * 0.0008, body.z);
    pondQuat.setFromAxisAngle(yAxis, body.rotation);
    pondScale.set(body.rx, 1, body.rz);
    pondMat4.compose(pondPos, pondQuat, pondScale);
    pondWater.setMatrixAt(index, pondMat4);
  });
  pondWater.instanceMatrix.needsUpdate = true;
  this.globalProps.add(pondWater);

  // Wide encircling ocean plane beyond the 360 x 360 landmass. The outer
  // coastal border slopes under this plane, so there is never a void edge.
  const oceanMap = getWaterTexture().clone();
  oceanMap.wrapS = THREE.RepeatWrapping;
  oceanMap.wrapT = THREE.RepeatWrapping;
  oceanMap.repeat.set(70, 70);
  oceanMap.needsUpdate = true;
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0e4f82,
    map: oceanMap,
    emissive: 0x1d6f9c,
    emissiveIntensity: 0.35,
    roughness: 0.42,
    metalness: 0.02,
    transparent: false,
    opacity: 1,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), oceanMat);
  ocean.name = 'EncirclingOcean';
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, OCEAN_Y, 0);
  ocean.receiveShadow = false;
  ocean.renderOrder = -4;
  this.globalProps.add(ocean);

}


/** Short wooden footbridges where roads cross the river. */
export function buildBridges(this: WorldBuilderThis): void {
  const ironMat = gameMaterial(0x3a4148, { roughness: 0.42, metalness: 0.65 });
  for (const bridge of BRIDGES) {
    const group = new THREE.Group();
    group.name = `Bridge-${bridge.id}`;
    // Built in world-height coordinates (group at y = 0). Deck top is BRIDGE_Y
    // (0.14). Planks, dark sub-deck, cross-beams and side skirts each keep
    // their own Y band above the road (0.048) and water (0.03) planes, so no
    // two faces share a depth plane and nothing z-fights.
    group.position.set(bridge.x, 0, bridge.z);
    group.rotation.y = bridge.angle;
    this.root.add(group);
    const halfLen = bridge.length / 2;
    const halfW = bridge.width / 2;
    const plankCount = Math.max(8, Math.round(bridge.length / 0.66));
    const step = bridge.length / plankCount;
    const deckTop = BRIDGE_Y;
    const plankThick = 0.045;
    const plankLift = 0.006;
    const subTop = deckTop - plankThick - 0.006;
    const subThick = 0.012;
    const subCenter = subTop - subThick / 2;
    const joistThick = 0.024;
    const joistTop = subTop - subThick - 0.004;
    const joistCenter = joistTop - joistThick / 2;
    // Dark timber sub-deck: the gaps between planks show shadowed wood instead
    // of the bright river surface underneath.
    const subDeck = new THREE.Mesh(new THREE.BoxGeometry(bridge.width - 0.08, subThick, bridge.length - 0.04), this.shared.barkDark);
    subDeck.position.set(0, subCenter, 0);
    subDeck.receiveShadow = true;
    subDeck.name = 'BridgeSubDeck';
    group.add(subDeck);
    for (let i = 0; i < plankCount; i++) {
      const mat = this.shared.weatheredTimberMat;
      const lift = (i % 2) * plankLift;
      // Slightly narrower planks leave a clear dark gap above the sub-deck.
      const plank = new THREE.Mesh(new THREE.BoxGeometry(bridge.width, plankThick, 0.54), mat);
      const pz = -halfLen + (i + 0.5) * step;
      plank.position.set(0, deckTop - plankThick / 2 + lift, pz);
      plank.rotation.y = (i % 2 ? 1 : -1) * 0.015;
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
      // Iron brackets strapping every other plank to the stringers.
      if (i % 2 === 0) {
        for (const side of [-1, 1]) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.13), ironMat);
          bracket.position.set(side * (halfW - 0.42), deckTop + lift + 0.018, pz);
          bracket.receiveShadow = true;
          group.add(bracket);
          const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), ironMat);
          bolt.position.set(side * (halfW - 0.42), deckTop + lift + 0.046, pz);
          bolt.rotation.y = Math.PI / 4;
          group.add(bolt);
        }
      }
    }
    // Cross-beams (joists) under the sub-deck: wider than the deck, so their
    // ends read as a row of timber joists beside the walkway, clear of water.
    const crossBeams = Math.max(3, Math.round(bridge.length / 2.3));
    for (let i = 0; i < crossBeams; i++) {
      const z = -halfLen + ((i + 0.5) / crossBeams) * bridge.length;
      // Never protrude past the wooden railings: keep the slab narrower than the deck.
      const beam = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.8, bridge.width - 0.4), joistThick, 0.2), this.shared.barkDark);
      beam.position.set(0, joistCenter, z);
      beam.castShadow = true;
      beam.receiveShadow = true;
      group.add(beam);
    }
    // Long side beams skirt the deck edges; curbs, posts and railings sit on top.
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, bridge.length + 0.2), this.shared.barkDark);
      skirt.position.set(side * (halfW - 0.12), deckTop - 0.052, 0);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      group.add(skirt);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, bridge.length + 0.1), this.shared.weatheredTimberMat);
      curb.position.set(side * (halfW - 0.1), deckTop + 0.052, 0);
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);
      const posts = Math.max(3, Math.round(bridge.length / 2.6));
      const postBase = deckTop - 0.008;
      const postHeight = 0.9;
      for (let p = 0; p <= posts; p++) {
        const pz = -halfLen + (p / posts) * bridge.length;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, postHeight, 0.16), this.shared.logMat);
        post.position.set(side * (halfW - 0.1), postBase + postHeight / 2, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);
        const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105, 0), this.shared.stumpTopMat);
        cap.position.set(side * (halfW - 0.1), postBase + postHeight + 0.03, pz);
        cap.castShadow = true;
        group.add(cap);
        // Iron strap where the post meets the deck curb.
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.2), ironMat);
        strap.position.set(side * (halfW - 0.1), deckTop + 0.05, pz);
        group.add(strap);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, bridge.length), this.shared.weatheredTimberMat);
      rail.position.set(side * (halfW - 0.1), 0.85, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);
    }
    // Sloped wooden approach ramps on both banks so the elevated y=0.35 deck
    // meets the dirt road smoothly.
    const rampLen = 1.75;
    const rampDrop = deckTop - 0.05;
    const rampAngle = Math.atan2(rampDrop, rampLen);
    for (const end of [-1, 1] as const) {
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(bridge.width * 0.88, 0.07, rampLen),
        this.shared.weatheredTimberMat,
      );
      ramp.position.set(0, deckTop - rampDrop / 2 - 0.02, end * (halfLen + rampLen / 2 - 0.12));
      ramp.rotation.x = end * rampAngle;
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      ramp.name = 'BridgeApproachRamp';
      group.add(ramp);
    }
    // Solid collision walls along both left and right bridge railings so no
    // hero can step or slide through the timber rails.
    const cos = Math.cos(bridge.angle);
    const sin = Math.sin(bridge.angle);
    for (const side of [-1, 1]) {
      const lx = side * (halfW - 0.1);
      const x1 = bridge.x + lx * cos + -halfLen * sin;
      const z1 = bridge.z - lx * sin + -halfLen * cos;
      const x2 = bridge.x + lx * cos + halfLen * sin;
      const z2 = bridge.z - lx * sin + halfLen * cos;
      this.colliders.push({
        x: x1,
        z: z1,
        x2,
        z2,
        radius: 0.22,
        tag: 'bridge-rail',
      });
    }
    // Timber pilings outside both deck edges reaching into the river. Their
    // tops stop below the deck (0.10) so nothing pokes through the planks.
    for (const side of [-1, 1]) {
      for (const lz of [-halfLen + 2.2, halfLen - 2.2]) {
        const lx = side * (halfW + 0.26);
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 2.3, 6), this.shared.logMat);
        piling.position.set(lx, -1.05, lz);
        piling.castShadow = true;
        piling.receiveShadow = true;
        group.add(piling);
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), ironMat);
        collar.position.set(lx, 0.075, lz);
        group.add(collar);
      }
    }
  }
}

export function zoneExitAngles(this: WorldBuilderThis, zone: ZoneDef): number[] {
  const angles: number[] = [];
  for (let i = 0; i < ROADS.length; i++) {
    for (const sample of this.roadSamples[i]) {
      const d = Math.hypot(sample.x - zone.x, sample.z - zone.z);
      if (Math.abs(d - zone.radius) < 1.6) {
        const angle = Math.atan2(sample.z - zone.z, sample.x - zone.x);
        if (!angles.some((existing) => Math.abs(Math.atan2(Math.sin(angle - existing), Math.cos(angle - existing))) < 0.05)) {
          angles.push(angle);
        }
      }
    }
  }
  return angles;
}

/**
 * Natural crags and a rocky rim around the edge of the 420 x 420 landmass.
 * No ring of cliffs separates the regions any more.
 */
export function buildCliffs(this: WorldBuilderThis): void {
  const rng = mulberry32(MAP_SEED ^ 0x51f15e);
  // Asset-First: loaded GLB boulders (unit height, grounded at y = 0) scaled
  // per crag. Procedural primitives return only if every GLB fails to bake.
  const rockGeos: THREE.BufferGeometry[] = [];
  const bakedA = bakedPropGeometry('prop.rock', { height: 1, uniformTint: 0x8e98a6, tintStrength: 0.82, maxTriangles: 220 });
  const bakedB = bakedPropGeometry('prop.kaykitRock', { height: 1, uniformTint: 0x8e98a6, tintStrength: 0.82, maxTriangles: 220 });
  const bakedC = bakedPropGeometry('prop.rockMoss', { height: 1, uniformTint: 0x8e98a6, tintStrength: 0.84, maxTriangles: 220 });
  if (bakedA) rockGeos.push(bakedA);
  if (bakedB) rockGeos.push(bakedB);
  if (bakedC) rockGeos.push(bakedC);
  const usingBaked = rockGeos.length > 0;
  if (!usingBaked) {
    rockGeos.push(new THREE.IcosahedronGeometry(1, 0), new THREE.CylinderGeometry(0.72, 1.05, 1.5, 6));
  }
  for (const geo of rockGeos) {
    ensureRockBoxUV(geo, 1.0);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
  const rockMat = this.shared.rockMats[0];
  const mossMat = gameMaterial(0x6f9a4f, { roughness: 0.96 });
  const mossDarkMat = gameMaterial(0x5c8642, { roughness: 0.96 });

  const addBoulder = (x: number, z: number, sx: number, sy: number, sz: number, captone = false): void => {
    const biome = nearestBiomeAt(x, z);
    // All overworld boulders share light weathered granite grey (#8e98a6).
    const geo = rockGeos[Math.floor(rng() * rockGeos.length)];
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.position.set(x, usingBaked ? terrainSurfaceY(x, z) - 0.12 : terrainSurfaceY(x, z) + sy * 0.34, z);
    mesh.scale.set(sx, usingBaked ? sy * 1.15 : sy, sz);
    mesh.rotation.set((rng() - 0.5) * 0.24, rng() * TAU, (rng() - 0.5) * 0.2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    const gb = geo.boundingBox;
    const halfW = gb ? ((gb.max.x - gb.min.x) / 2) * Math.abs(mesh.scale.x) : sx;
    const halfD = gb ? ((gb.max.z - gb.min.z) / 2) * Math.abs(mesh.scale.z) : sz;
    if (Math.max(halfW, halfD) * 2 > 0.45) {
      this.colliders.push({ x, z, radius: Math.max(halfW, halfD) * 0.85, tag: 'crag' });
    }
    if (captone && biome !== 'wilderness' && biome !== 'summit' && rng() < 0.25) {
      const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), rng() < 0.5 ? mossMat : mossDarkMat);
      cap.position.copy(mesh.position);
      cap.position.y += sy * 0.78;
      cap.scale.set(sx * 0.62, sy * 0.15, sz * 0.64);
      cap.rotation.y = rng() * TAU;
      cap.castShadow = true;
      this.root.add(cap);
    }
  };

  // The old perimeter curtain wall and rim boulder ring are removed; the
  // outer ±180 coast now meets the flat ocean plane cleanly with no barrier.

  // Ironridge Quarry mine rock mass, timber arch and loading yard are built as
  // solid landmark geometry in buildDungeonEntrances() / buildQuarryDetails().

  // Scattered crags and boulders across the biomes (away from roads, water and towns).
  const blockedPOI = (x: number, z: number): boolean => {
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < 36) return true;
    if (Math.hypot(x - GUILD_YARD.x, z - GUILD_YARD.z) < GUILD_YARD.radius + 3.5) return true;
    if (
      Math.abs(x - PASTURE.x) < PASTURE.halfW + 3.2 &&
      Math.abs(z - PASTURE.z) < PASTURE.halfD + 3.2
    ) {
      return true;
    }
    const altarStation = STATIONS.find((station) => station.id === 'altar');
    if (altarStation && Math.hypot(x - altarStation.x, z - altarStation.z) < 7.6) return true;
    for (const station of STATIONS) {
      if (Math.hypot(x - station.x, z - station.z) < station.radius + 4.2) return true;
    }
    // Strict rotated building-footprint exclusion (building bounds + 2.5 units).
    if (insideBuildingBounds(x, z, 2.5)) return true;
    for (const boss of BOSS_DEFS) {
      if (Math.hypot(x - boss.x, z - boss.z) < boss.arenaRadius + 2.0) return true;
    }
    for (const zone of ZONES) {
      if (zone.id === 'village') continue;
      // Keep a small open clearing at each region hub.
      if (Math.hypot(x - zone.x, z - zone.z) < 9) return true;
    }
    return false;
  };
  let placed = 0;
  let guard = 0;
  while (placed < 36 && guard < 3000) {
    guard++;
    const x = (rng() - 0.5) * (MAP_HALF * 2 - 22);
    const z = (rng() - 0.5) * (MAP_HALF * 2 - 22);
    if (this.distanceToAnyRoad(x, z) < 7.2) continue;
    if (distanceToWater(x, z) < 5.0) continue;
    if (isOnBridge(x, z, 4.0) || isOnDock(x, z, 4.0)) continue;
    // Keep the open grass north of the main E-W road opposite Sunvale
    // Homestead clear: no stray lone crag/barrel-like boulder sits there.
    if (x >= SUNVALE.minX - 2 && x <= SUNVALE.maxX + 2 && z >= SUNVALE.minZ - 2 && z <= 112.5) continue;
    if (blockedPOI(x, z)) continue;
    const sx = 0.85 + rng() * 1.5;
    const sy = 0.9 + rng() * 2.6;
    const sz = 0.85 + rng() * 1.35;
    addBoulder(x, z, sx, sy, sz, sy > 1.8);
    placed++;
  }
}

export function buildStrip(
  this: WorldBuilderThis,
  samples: Array<{ x: number; z: number }>,
  width: number,
  y: number,
  paletteHex: number[],
  name: string,
  seedSalt: number,
  jitter = 0.16,
  material: THREE.Material = this.roadMat,
  uvDiv = 4.5,
  feather = 0,
): void {
  const rng = mulberry32((MAP_SEED ^ seedSalt) >>> 0);
  const palette = paletteHex.map((hex) => new THREE.Color(hex));
  const buckets = new Map<number, { positions: number[]; colors: number[]; uvs: number[]; feathers: number[] }>();
  let prevCross: Array<{ x: number; z: number; f: number }> | null = null;
  for (let i = 0; i < samples.length; i++) {
    const point = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    tx /= tlen;
    tz /= tlen;
    // Clamped miter: average adjacent segment normals, but cap the offset
    // length so sharp bends never throw sawtooth triangles across the water.
    let nx = -tz;
    let nz = tx;
    if (i > 0 && i < samples.length - 1) {
      const pdx = point.x - prev.x;
      const pdz = point.z - prev.z;
      const plen = Math.hypot(pdx, pdz) || 1;
      const pnx = -pdz / plen;
      const pnz = pdx / plen;
      nx = pnx + nx;
      nz = pnz + nz;
      const nlen = Math.hypot(nx, nz) || 1;
      nx /= nlen;
      nz /= nlen;
    }
    // Strictly cap the ribbon at its nominal width so a 4.5-wide dirt road
    // never juts past the 4.6-wide bridge deck at either landing.
    const miterLimit = width * 0.995;
    const w = width + (jitter ? (Math.sin(i * 0.37) * 0.6 + Math.sin(i * 0.13 + 1.1) * 0.4) * jitter * width : 0);
    const clampW = Math.min(w, miterLimit);
    let cross: Array<{ x: number; z: number; f: number }>;
    if (feather > 0 && clampW > feather + 0.05) {
      // Four-vertex cross-section: outer 0.55u fades into grass while the inner
      // two lanes stay solid dirt for the readable path.
      const innerW = clampW - feather;
      cross = [
        { x: point.x + nx * clampW, z: point.z + nz * clampW, f: 1 },
        { x: point.x + nx * innerW, z: point.z + nz * innerW, f: 0 },
        { x: point.x - nx * innerW, z: point.z - nz * innerW, f: 0 },
        { x: point.x - nx * clampW, z: point.z - nz * clampW, f: 1 },
      ];
    } else {
      cross = [
        { x: point.x + nx * clampW, z: point.z + nz * clampW, f: 0 },
        { x: point.x - nx * clampW, z: point.z - nz * clampW, f: 0 },
      ];
    }
    if (prevCross) {
      const color = palette[Math.floor(rng() * palette.length)].clone();
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
      for (let lane = 0; lane < cross.length - 1; lane++) {
        const a0 = prevCross[lane];
        const a1 = prevCross[lane + 1];
        const b0 = cross[lane];
        const b1 = cross[lane + 1];
        const tris = [[a0, b0, a1], [a1, b0, b1]];
        for (const tri of tris) {
          const wx = (tri[0].x + tri[1].x + tri[2].x) / 3;
          const wz = (tri[0].z + tri[1].z + tri[2].z) / 3;
          // Roads run continuously beneath bridge decks (deck top y 0.12) with no gaps.
          // Any wet vertex/centroid covered by a bridge footprint is allowed so the
          // path reaches both landings flush; wet points outside a deck are dropped
          // so no brown spikes cross open water.
          const nearDeck = (x: number, z: number): boolean => isOnBridge(x, z, 0.65);
          const coveredBridge = nearDeck(wx, wz) && tri.every((v) => nearDeck(v.x, v.z));
          if (!coveredBridge && !isOnDock(wx, wz, 0.4)) {
            let wet = distanceToWater(wx, wz) < 0.2 && !nearDeck(wx, wz);
            if (!wet) {
              for (const v of tri) {
                if (distanceToWater(v.x, v.z) < 0.45 && !nearDeck(v.x, v.z)) { wet = true; break; }
              }
            }
            if (wet) continue;
          }
          const chunkIndex = this.chunkIndexAt(wx, wz);
          let bucket = buckets.get(chunkIndex);
          if (!bucket) {
            bucket = { positions: [], colors: [], uvs: [], feathers: [] };
            buckets.set(chunkIndex, bucket);
          }
          for (const v of tri) {
            bucket.positions.push(v.x, y, v.z);
            bucket.colors.push(color.r, color.g, color.b);
            bucket.uvs.push(v.x / uvDiv, v.z / uvDiv);
            if (feather > 0) bucket.feathers.push(v.f);
          }
        }
      }
    }
    prevCross = cross;
  }

  // Rounded semicircular dirt end caps: every ribbon endpoint terminates in a
  // smooth disc arc instead of a sharp triangular point toward water or grass.
  const capRadius = Math.max(0.22, Math.min(width, width * 0.995) - (feather > 0 ? feather : 0));
  const addEndCap = (end: 0 | 1): void => {
    if (samples.length < 2) return;
    const tip = samples[end === 0 ? 0 : samples.length - 1];
    const inner = samples[end === 0 ? 1 : samples.length - 2];
    const ox = tip.x - inner.x;
    const oz = tip.z - inner.z;
    const olen = Math.hypot(ox, oz) || 1;
    const outX = ox / olen;
    const outZ = oz / olen;
    // q = out rotated -90 deg so [center, v_k, v_k+1] winds +Y (front-side up).
    const qx = outZ;
    const qz = -outX;
    const segments = 12;
    const nearDeck = (x: number, z: number): boolean => isOnBridge(x, z, 0.65);
    const center = { x: tip.x, z: tip.z };
    let prevV: { x: number; z: number } | null = null;
    for (let k = 0; k <= segments; k++) {
      const a = -Math.PI / 2 + (k / segments) * Math.PI;
      const v = {
        x: tip.x + (outX * Math.cos(a) + qx * Math.sin(a)) * capRadius,
        z: tip.z + (outZ * Math.cos(a) + qz * Math.sin(a)) * capRadius,
      };
      if (prevV) {
        const color = palette[Math.floor(rng() * palette.length)].clone();
        color.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
        const tri = [center, prevV, v];
        const wx = (tri[0].x + tri[1].x + tri[2].x) / 3;
        const wz = (tri[0].z + tri[1].z + tri[2].z) / 3;
        const coveredBridge = nearDeck(wx, wz) && tri.every((p) => nearDeck(p.x, p.z));
        if (!coveredBridge && !isOnDock(wx, wz, 0.4)) {
          let wet = distanceToWater(wx, wz) < 0.2 && !nearDeck(wx, wz);
          if (!wet) {
            for (const p of tri) {
              if (distanceToWater(p.x, p.z) < 0.45 && !nearDeck(p.x, p.z)) { wet = true; break; }
            }
          }
          if (!wet) {
            const chunkIndex = this.chunkIndexAt(wx, wz);
            let bucket = buckets.get(chunkIndex);
            if (!bucket) {
              bucket = { positions: [], colors: [], uvs: [], feathers: [] };
              buckets.set(chunkIndex, bucket);
            }
            for (const p of tri) {
              bucket.positions.push(p.x, y, p.z);
              bucket.colors.push(color.r, color.g, color.b);
              bucket.uvs.push(p.x / uvDiv, p.z / uvDiv);
              if (feather > 0) bucket.feathers.push(0);
            }
          }
        }
      }
      prevV = v;
    }
  };
  addEndCap(0);
  addEndCap(1);
  // One strip segment mesh per map square: never spans a square boundary.
  for (const [chunkIndex, bucket] of buckets) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
    if (bucket.feathers.length > 0) {
      geometry.setAttribute('roadFeather', new THREE.Float32BufferAttribute(bucket.feathers, 1));
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = `${name}-${chunkIndex}`;
    this.globalProps.add(mesh);
  }
}

const QUARRY_PATH_PALETTE = [0xffffff, 0xf4f6f8, 0xe9edf1, 0xf8fafc];
const QUARRY_SHOULDER_PALETTE = [0xe4e8ec, 0xd8dde3, 0xeef1f4];

/** True on roads inside Ironridge Quarry, Dwarf Settlement and Deep-Vein Terraces. */
function isQuarryOrHighlandRoad(x: number, z: number): boolean {
  if (x > 78 && z > 4 && z < 66) return true;
  if (Math.hypot(x - 122, z - 24) < 38) return true;
  if (Math.hypot(x - 110, z + 50) < 32) return true;
  return false;
}

export function buildRoads(this: WorldBuilderThis): void {
  this.roadMat.polygonOffset = true;
  this.roadMat.polygonOffsetFactor = -2;
  this.roadMat.polygonOffsetUnits = -4;
  this.overlayMat.polygonOffset = true;
  this.overlayMat.polygonOffsetFactor = -1;
  this.overlayMat.polygonOffsetUnits = -2;
  const quarryMat: THREE.Material = this.quarryRoadMat ?? this.roadMat;
  ROADS.forEach((road, index) => {
    const samples = this.roadSamples[index];
    const pal = ROAD_PALETTES[road.kind];
    const pathWidth = road.id === 'farm-gate-path' ? road.halfWidth : road.id === 'farm-road' ? 2.0 : road.kind === 'dirt' ? road.halfWidth : road.kind === 'mountain' ? 1.7 : road.kind === 'marsh' ? 1.55 : 2.0;
    // Split the sampled ribbon into contiguous quarry/highland runs so the
    // slate-gravel material replaces orange forest mud inside those regions.
    const runs: Array<{ pts: Array<{ x: number; z: number }>; quarry: boolean }> = [];
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const quarry = isQuarryOrHighlandRoad(p.x, p.z);
      const lastRun = runs[runs.length - 1];
      if (!lastRun || lastRun.quarry !== quarry) {
        const pts = i > 0 ? [samples[i - 1], p] : [p];
        runs.push({ pts, quarry });
      } else {
        lastRun.pts.push(p);
      }
    }
    runs.forEach((run, runIndex) => {
      if (run.pts.length < 2) return;
      const salt = index * 97 + runIndex * 41;
      if (run.quarry) {
        // Crushed slate-gravel shoulder + path feathered into rocky terrain.
        this.buildStrip(run.pts, pathWidth * 0.86, ROAD_SHOULDER_Y, QUARRY_SHOULDER_PALETTE, `QuarryShoulder-${road.id}-${runIndex}`, 0x3b7a2d + salt, 0.16, quarryMat, 8.5, 0.7);
        this.buildStrip(run.pts, pathWidth, ROAD_Y, QUARRY_PATH_PALETTE, `QuarryPath-${road.id}-${runIndex}`, 0x517b31 + salt, 0.17, quarryMat, 8.5, 0.55);
        return;
      }
      // Soft natural land corridor sits just below the readable path overlay.
      this.buildStrip(run.pts, road.halfWidth * 0.78, ROAD_SHOULDER_Y, pal.terrain, `Terrain-${road.id}-${runIndex}`, 0x2f6e2b + salt, 0.16, this.overlayMat, 3.4);
      // 10.0 world units per dirt texture repeat + feathered 0.55u edges so
      // pebbles never visibly repeat and the ribbon melts into the meadow.
      this.buildStrip(run.pts, pathWidth, ROAD_Y, pal.path, `Path-${road.id}-${runIndex}`, 0x6a2f19 + salt, 0.17, this.roadMat, 10.0, road.kind === 'dirt' ? 0.55 : 0);
    });
  });
  // Cobblestone village spokes.
  COBBLE_SPOKES.forEach((points, index) => {
    const samples = sampleCurve(points, Math.max(8, Math.round(this.roadControlLength({ id: `cobble-${index}`, name: '', kind: 'cobble', halfWidth: 2, points }) / 1.6)));
    // 1.7 m per cobble tile: walkway setts match the small plaza stones.
    this.buildStrip(samples, 1.35, ROAD_Y, ROAD_PALETTES.cobble.path, `Cobble-${index}`, 0x4f1a71 + index * 53, 0.12, this.roadMat, 1.7);
  });
  // Clean circular gravel apron welds the Stone Ruins crossroads seams.
  buildRoadJunctionCaps.call(this, [{ x: 0, z: -42, radius: 3.2, color: 0xc9ae80 }]);
  // Continuous world-UV ribbons replace all circular junction discs.
  this.buildCobblePlaza();
}

/**
 * Circular pebble-dirt apron at selected road junctions. World-space UVs and
 * vertex colours match buildStrip exactly, so the disc blends into every road
 * arm and hides the jagged seams where three ribbons meet.
 */
function buildRoadJunctionCaps(
  this: WorldBuilderThis,
  spots: Array<{ x: number; z: number; radius: number; color: number }>,
): void {
  if (spots.length === 0) return;
  const rng = mulberry32((MAP_SEED ^ 0x51a7c0de) >>> 0);
  const y = ROAD_Y + 0.003;
  const segments = 28;
  for (const spot of spots) {
    const base = new THREE.Color(spot.color);
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const center = { x: spot.x, z: spot.z };
    const pushTri = (
      a: { x: number; z: number },
      b: { x: number; z: number },
      c: { x: number; z: number },
    ): void => {
      const normalY = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      const tri = normalY >= 0 ? [a, b, c] : [a, c, b];
      const color = base.clone();
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.03);
      for (const v of tri) {
        positions.push(v.x, y, v.z);
        colors.push(color.r, color.g, color.b);
        uvs.push(v.x * 0.22, v.z * 0.22);
      }
    };
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * TAU;
      const a1 = ((i + 1) / segments) * TAU;
      const p0 = { x: spot.x + Math.cos(a0) * spot.radius, z: spot.z + Math.sin(a0) * spot.radius };
      const p1 = { x: spot.x + Math.cos(a1) * spot.radius, z: spot.z + Math.sin(a1) * spot.radius };
      pushTri(center, p0, p1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, this.roadMat);
    mesh.name = 'RoadCrossroadsApron';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = -2;
    this.globalProps.add(mesh);
  }
}

export function buildCobblePlaza(this: WorldBuilderThis): void {
  // One flat, non-overlapping concentric stone disc raised just above the grass.
  // The old overlapping radial ring strips are gone; a single mesh with its own
  // polygon-offset material keeps the plaza stable from every camera angle.
  const rng = mulberry32(MAP_SEED ^ 0x77aa33);
  const radius = PLAZA_RADIUS;
  const segments = 24;
  const rings = 4;
  // Close stone tones only: the 8x8 cobble map carries the detail, so the
  // vertex tints must not paint wide radial pie wedges or a dark outer ring.
  const palette = PLAZA_COBBLE_COLORS.map((hex) => new THREE.Color(hex));
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const y = PLAZA_Y;
  const cx = VILLAGE_CENTER.x;
  const cz = VILLAGE_CENTER.z;
  const ringsVerts: Array<Array<{ x: number; z: number }>> = [];
  for (let r = 1; r <= rings; r++) {
    const ringRadius = (radius * r) / rings;
    const ring: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * TAU;
      ring.push({ x: cx + Math.cos(angle) * ringRadius, z: cz + Math.sin(angle) * ringRadius });
    }
    ringsVerts.push(ring);
  }
  const pushTri = (a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }, color: THREE.Color): void => {
    const normalY = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    const tri = normalY >= 0 ? [a, b, c] : [a, c, b];
    for (const v of tri) {
      positions.push(v.x, y, v.z);
      colors.push(color.r, color.g, color.b);
      uvs.push(v.x / PLAZA_COBBLE_UV_DIV, v.z / PLAZA_COBBLE_UV_DIV);
    }
  };
  const center = { x: cx, z: cz };
  const firstRing = ringsVerts[0];
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    const color = palette[Math.floor(rng() * palette.length)].clone();
    color.offsetHSL(0, 0, (rng() - 0.5) * 0.012);
    pushTri(center, firstRing[i], firstRing[next], color);
  }
  for (let r = 0; r < rings - 1; r++) {
    const inner = ringsVerts[r];
    const outer = ringsVerts[r + 1];
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const color = palette[Math.floor(rng() * palette.length)].clone();
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.012);
      pushTri(inner[i], inner[next], outer[next], color);
      pushTri(inner[i], outer[next], outer[i], color);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  // Share the exact same material instance as the doorway aprons (fall back to
  // a matching factory material for editable exports and standalone builds).
  const plazaMat = this.floorOverlayMat ?? createPlazaCobbleMaterial();
  const plaza = new THREE.Mesh(geometry, plazaMat);
  plaza.receiveShadow = true;
  plaza.name = 'VillageCobblePlaza';
  // Keep the plaza separate so its NormalGL/Roughness maps stay active
  // instead of being flattened into the shared vertex-colour atlas.
  plaza.userData.noStaticMerge = true;
  // Draw ground overlays first and let the terrain fail the depth test under them.
  plaza.renderOrder = -2;
  this.globalProps.add(plaza);
  // Low beveled granite curb ring (~0.12 high, #8e98a6) around the plaza edge.
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8e98a6, roughness: 0.78, metalness: 0.06 });
  const curb = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.06, 0.095, 6, 48), curbMat);
  curb.name = 'VillagePlazaGraniteCurb';
  curb.rotation.x = Math.PI / 2;
  curb.position.set(cx, 0.03, cz);
  curb.castShadow = true;
  curb.receiveShadow = true;
  curb.userData.noStaticMerge = true;
  this.globalProps.add(curb);
}

export function clusterCenter(this: WorldBuilderThis, zone: ZoneDef): { x: number; z: number } {
  // Zone ground is built around the origin; only placement uses zone center.
  void this;
  return { x: zone.x, z: zone.z };
}

export function distanceToAnyRoad(this: WorldBuilderThis, x: number, z: number): number {
  let best = Infinity;
  for (const samples of this.roadSamples) {
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const d = pointSegmentDistance(x, z, a.x, a.z, b.x, b.z);
      if (d < best) best = d;
    }
  }
  return best;
}

export function buildGrassAndFlowers(this: WorldBuilderThis): void {
  const rng = mulberry32(MAP_SEED ^ 0x6d2b79f5);
  // Biome tints multiply the baked multi-tone vertex colors; values stay near
  // white so flower petals keep their hue while grass picks up each biome mood.
  const biomeTints: Record<ZoneId, [number, number, number]> = {
    village: [0.96, 1.02, 0.82],
    woods: [0.76, 0.94, 0.78],
    quarry: [0.96, 0.9, 0.78],
    outpost: [0.88, 0.96, 0.78],
    fen: [0.78, 0.95, 0.94],
    summit: [0.9, 0.8, 0.76],
    wilderness: [0.86, 0.76, 0.8],
    robot: [0.72, 0.84, 0.92],
  };
  // ---- Lightweight grass blades baked into each chunk's static mesh --------
  // Two triangles per blade (front + back winding) and no per-frame uploads.
  const bladeBase = new THREE.Color(0x3f6b33);
  const bladeTip = new THREE.Color(0x9cc867);
  const grassBladeVerts: Array<[number, number, number]> = [
    [-0.11, 0, 0],
    [0.11, 0, 0],
    [0.05, 0.58, 0.03],
  ];
  const grassBladeColors = [bladeBase, bladeBase, bladeTip];
  const grassBladeOrder = [0, 1, 2, 0, 2, 1];
  const meadowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const pebbleGeo = new THREE.OctahedronGeometry(1, 0);
  pebbleGeo.scale(1, 0.45, 0.82);
  const pebbleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pebblePalette = [0x9aa0a0, 0x7d8585, 0xb0b3a8, 0x8b8579, 0xc0b8a4, 0x6f7a7e];

  const distanceToRoad = (x: number, z: number): number => {
    let best = Infinity;
    const samples = this.roadSamples;
    for (let r = 0; r < samples.length; r++) {
      const s = samples[r];
      for (let i = 0; i < s.length - 1; i++) {
        const a = s[i];
        const b = s[i + 1];
        const d = pointSegmentDistance(x, z, a.x, a.z, b.x, b.z);
        if (d < best) best = d;
      }
    }
    return best;
  };

  const blockedCommon = (x: number, z: number): boolean => {
    // Keep the sandy/rocky outer coastal shoreline clear of grass tufts.
    if (Math.max(Math.abs(x), Math.abs(z)) > MAP_HALF - 11) return true;
    // >= 3.5 units clear of every dirt road edge (half-width 2.25).
    if (distanceToRoad(x, z) < 2.25 + 3.5) return true;
    if (distanceToWater(x, z) < 5.0) return true;
    if (isOnBridge(x, z, 5.0)) return true;
    if (isOnDock(x, z, 4.0)) return true;
    // Cobblestone plaza and its 3.5-unit clearance ring.
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 3.5) return true;
    // Ashlands Crossroads Waystation gravel pull-off stays free of grass tufts.
    if (Math.hypot(x - 14.6, z + 55.1) < 5.0) return true;
    // Fenced Skill Guild yard rectangle and 3.5-unit clearance.
    if (
      x > GUILD_YARD.minX - 3.5 &&
      x < GUILD_YARD.maxX + 3.5 &&
      z > GUILD_YARD.minZ - 3.5 &&
      z < GUILD_YARD.maxZ + 3.5
    ) return true;
    // Fenced livestock pasture and 3.5-unit clearance.
    if (
      Math.abs(x - PASTURE.x) < PASTURE.halfW + 3.5 &&
      Math.abs(z - PASTURE.z) < PASTURE.halfD + 3.5
    ) return true;
    // Stations and NPCs.
    for (const station of STATIONS) {
      if (Math.hypot(x - station.x, z - station.z) < station.radius + 3.5) return true;
    }
    // Village and faction building footprints + door aprons.
    for (const building of VILLAGE_BUILDINGS) {
      const foot = building.width && building.depth ? Math.hypot(building.width / 2, building.depth / 2) : building.radius;
      if (Math.hypot(x - building.x, z - building.z) < Math.max(building.radius, foot) + 3.5) return true;
    }
    for (const building of FACTION_BUILDINGS) {
      const foot = building.width && building.depth ? Math.hypot(building.width / 2, building.depth / 2) : building.radius;
      if (Math.hypot(x - building.x, z - building.z) < Math.max(building.radius, foot) + 3.5) return true;
    }
    for (const boss of BOSS_DEFS) {
      if (Math.hypot(x - boss.x, z - boss.z) < 6.0) return true;
    }
    return false;
  };

  const addChunkGrass = (
    items: Array<{ matrix: THREE.Matrix4; color: THREE.Color; chunkIndex: number; x: number; z: number }>,
  ): void => {
    if (items.length === 0) return;
    const positions: number[] = [];
    const colors: number[] = [];
    const v = new THREE.Vector3();
    for (const item of items) {
      for (const idx of grassBladeOrder) {
        const p = grassBladeVerts[idx];
        v.set(p[0], p[1], p[2]).applyMatrix4(item.matrix);
        positions.push(v.x, v.y, v.z);
        const c = grassBladeColors[idx];
        colors.push(c.r * item.color.r, c.g * item.color.g, c.b * item.color.b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, meadowMat);
    mesh.name = 'ClutterMeadow';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    this.chunkGroups[items[0].chunkIndex].add(mesh);
  };

  const addChunkPebbles = (
    items: Array<{ matrix: THREE.Matrix4; color: THREE.Color; chunkIndex: number; x: number; z: number }>,
  ): void => {
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, items.length);
    mesh.name = 'ClutterPebbles';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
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
    this.chunkGroups[items[0].chunkIndex].add(mesh);
  };

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // Hard cap: at most 300 lightweight grass blades per active chunk.
  const grassGoal = 140;
  // Pebbles were a second per-chunk draw batch; the terrain map already paints them.
  const pebbleGoal = 0;
  for (const chunk of this.chunks) {
    const meadowItems: Array<{ matrix: THREE.Matrix4; color: THREE.Color }> = [];
    const pebbleItems: Array<{ matrix: THREE.Matrix4; color: THREE.Color; chunkIndex: number; x: number; z: number }> = [];
    const xMin = chunk.x0 + 0.6;
    const xMax = chunk.x1 - 0.6;
    const zMin = chunk.z0 + 0.6;
    const zMax = chunk.z1 - 0.6;
    let made = 0;
    let guard = 0;
    while (made < grassGoal && guard < grassGoal * 12) {
      guard++;
      const x = xMin + rng() * (xMax - xMin);
      const z = zMin + rng() * (zMax - zMin);
      if (blockedCommon(x, z)) continue;
      if (distanceToWater(x, z) < 0.7) continue;
      if (isOnBridge(x, z, 1.1)) continue;
      const dRoad = distanceToRoad(x, z);
      // Tufts hug the road shoulder on both sides, giving grassy transitions.
      if (dRoad < 1.45) continue;
      // Keep the fenced meadow open enough that livestock and hay read clearly.
      if (Math.abs(x - PASTURE.x) < PASTURE.halfW - 0.8 && Math.abs(z - PASTURE.z) < PASTURE.halfD - 0.8 && rng() < 0.48) continue;
      const s = 0.8 + rng() * 0.75;
      const rotY = rng() * TAU;
      dummy.position.set(x, GROUND_Y + 0.005, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(s, s * (0.82 + rng() * 0.42), s);
      dummy.updateMatrix();
      const biome = nearestBiomeAt(x, z);
      const tint = biomeTints[biome];
      const bright = 0.84 + rng() * 0.26;
      color.setRGB(
        Math.min(1.25, tint[0] * bright),
        Math.min(1.25, tint[1] * bright),
        Math.min(1.25, tint[2] * bright),
      );
      meadowItems.push({ matrix: dummy.matrix.clone(), color: color.clone() });
      made++;
    }

    made = 0;
    guard = 0;
    while (made < pebbleGoal && guard < pebbleGoal * 30) {
      guard++;
      const x = xMin + rng() * (xMax - xMin);
      const z = zMin + rng() * (zMax - zMin);
      if (blockedCommon(x, z)) continue;
      if (isOnBridge(x, z, 1.3) || isOnDock(x, z, 0.6)) continue;
      const dWater = distanceToWater(x, z);
      const nearBank = dWater >= 0.12 && dWater <= 1.75;
      const roadEdge = distanceToRoad(x, z) >= 1.3 && distanceToRoad(x, z) <= 2.6 && rng() < 0.12;
      if (!nearBank && !roadEdge) continue;
      if (nearBank && Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 0.9) continue;
      const sx = 0.09 + rng() * 0.17;
      const sy = sx * (0.55 + rng() * 0.35);
      const sz = sx * (0.7 + rng() * 0.35);
      dummy.position.set(x, GROUND_Y + sy * 0.34, z);
      dummy.rotation.set((rng() - 0.5) * 0.4, rng() * TAU, (rng() - 0.5) * 0.3);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      color.setHex(pebblePalette[Math.floor(rng() * pebblePalette.length)]);
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.08);
      pebbleItems.push({ matrix: dummy.matrix.clone(), color: color.clone(), chunkIndex: chunk.index, x, z });
      made++;
    }

    addChunkGrass(meadowItems.map((item) => ({
      matrix: item.matrix,
      color: item.color,
      chunkIndex: chunk.index,
      x: item.matrix.elements[12],
      z: item.matrix.elements[14],
    })));
    addChunkPebbles(pebbleItems);
  }
}

// Kept for callers that still import the old helper name.
export const buildGroundZones = buildLandmass;
