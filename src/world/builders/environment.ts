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
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  ZONES,
  type RoadDef,
  type RoadKind,
  type ZoneDef,
  type ZoneId,
} from '../../game/config';
import { CHUNK_GRID, CHUNK_SIZE, MAP_MIN } from '../chunks/chunkGrid';
import { gameMaterial } from '../../game/Character';
import { TAU } from '../../game/math';
import {
  BRIDGES,
  RIVER_SAMPLES,
  WATER_BODIES,
  distanceToWater,
  inWaterAt,
  isOnBridge,
  isOnDock,
  nearestBiomeAt,
  terrainColorHexAt,
} from '../terrain';
import type { WorldBuilderThis } from './context';
import { mulberry32, pointSegmentDistance, sampleCurve } from './util';
import {
  GROUND_Y,
  BRIDGE_Y,
  WATER_Y,
  ROAD_SHOULDER_Y,
  ROAD_Y,
  PLAZA_Y,
  GROUND_OVERLAY_OFFSET,
} from '../groundLayers';
import {
  getCobbleTexture,
  getFoamTexture,
  getWaterBumpTexture,
  getWaterTexture,
} from '../textures';

interface RoadPalette {
  terrain: number[];
  path: number[];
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
  const CELL = 2;
  const CELLS = CHUNK_SIZE / CELL;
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
      for (let iz = 0; iz < VERTS; iz++) {
        for (let ix = 0; ix < VERTS; ix++) {
          const wx = Math.min(MAP_HALF, Math.max(-MAP_HALF, x0 + ix * CELL));
          const wz = Math.min(MAP_HALF, Math.max(-MAP_HALF, z0 + iz * CELL));
          const index = iz * VERTS + ix;
          positions[index * 3] = wx;
          positions[index * 3 + 1] = GROUND_Y;
          positions[index * 3 + 2] = wz;
          uvs[index * 2] = wx / 7;
          uvs[index * 2 + 1] = wz / 7;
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
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const ground = new THREE.Mesh(geometry, this.terrainMat);
      ground.receiveShadow = true;
      ground.name = `Land-${col}_${row}`;
      this.chunkGroups[chunkIndex].add(ground);
    }
  }
}

/** Builds one ribbon mesh along the river (instanced/merged water stays cheap). */
function buildRiverRibbon(this: WorldBuilderThis, widthScale: number, y: number, material: THREE.Material, name: string): void {
  const positions: number[] = [];
  const uvs: number[] = [];
  const samples = RIVER_SAMPLES;
  let prevLeft: { x: number; z: number } | null = null;
  let prevRight: { x: number; z: number } | null = null;
  for (let i = 0; i < samples.length; i++) {
    const point = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    tx /= tlen;
    tz /= tlen;
    const nx = -tz;
    const nz = tx;
    const w = point.halfWidth * widthScale;
    const left = { x: point.x + nx * w, z: point.z + nz * w };
    const right = { x: point.x - nx * w, z: point.z - nz * w };
    const u = i * 0.42;
    if (prevLeft && prevRight) {
      const verts: Array<[{ x: number; z: number }, number, number]> = [
        [prevLeft, u, 0],
        [left, u + 0.42, 0],
        [prevRight, u, 1.4],
        [right, u + 0.42, 1.4],
      ];
      const triIndex: Array<[number, number, number]> = [[0, 1, 2], [2, 1, 3]];
      for (const tri of triIndex) {
        const cx = (verts[tri[0]][0].x + verts[tri[1]][0].x + verts[tri[2]][0].x) / 3;
        const cz = (verts[tri[0]][0].z + verts[tri[1]][0].z + verts[tri[2]][0].z) / 3;
        if (Math.abs(cx) > MAP_HALF - 0.5 || Math.abs(cz) > MAP_HALF - 0.5) continue;
        for (const k of tri) {
          const v = verts[k];
          positions.push(v[0].x, y, v[0].z);
          uvs.push(v[1], v[2]);
        }
      }
    }
    prevLeft = left;
    prevRight = right;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  this.globalProps.add(mesh);
}

/** Thin foamy ribbons that trace both banks of the river. */
function buildRiverFoamRibbon(this: WorldBuilderThis, material: THREE.Material): void {
  const positions: number[] = [];
  const uvs: number[] = [];
  const samples = RIVER_SAMPLES;
  const y = WATER_Y + 0.004;
  for (const side of [1, -1]) {
    let prev: { ix: number; ox: number; iz: number; oz: number; u: number } | null = null;
    for (let i = 0; i < samples.length; i++) {
      const point = samples[i];
      const prevPoint = samples[Math.max(0, i - 1)];
      const nextPoint = samples[Math.min(samples.length - 1, i + 1)];
      let tx = nextPoint.x - prevPoint.x;
      let tz = nextPoint.z - prevPoint.z;
      const tlen = Math.hypot(tx, tz) || 1;
      tx /= tlen;
      tz /= tlen;
      const nx = -tz;
      const nz = tx;
      const inner = point.halfWidth * 0.915;
      const outer = point.halfWidth * 1.022;
      const current = {
        ix: point.x + nx * inner * side,
        ox: point.x + nx * outer * side,
        iz: point.z + nz * inner * side,
        oz: point.z + nz * outer * side,
        u: i * 0.16,
      };
      if (prev) {
        const cx = (prev.ix + current.ix) * 0.5;
        const cz = (prev.iz + current.iz) * 0.5;
        if (Math.abs(cx) <= MAP_HALF - 0.5 && Math.abs(cz) <= MAP_HALF - 0.5) {
          const quad: Array<[number, number, number, number]> = [
            [prev.ix, prev.iz, prev.u, 0],
            [prev.ox, prev.oz, prev.u, 1],
            [current.ix, current.iz, current.u, 0],
            [current.ix, current.iz, current.u, 0],
            [prev.ox, prev.oz, prev.u, 1],
            [current.ox, current.oz, current.u, 1],
          ];
          for (const [x, z, u, v] of quad) {
            positions.push(x, y, z);
            uvs.push(u, v);
          }
        }
      }
      prev = current;
    }
  }
  if (positions.length === 0) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const foam = new THREE.Mesh(geometry, material);
  foam.name = 'RiverFoam';
  foam.renderOrder = 1;
  this.globalProps.add(foam);
}

/** Wide water patches under every bridge footprint so no dry ground shows beneath the deck. */
function buildBridgeWaterPatch(this: WorldBuilderThis, material: THREE.Material): void {
  const positions: number[] = [];
  const uvs: number[] = [];
  const y = WATER_Y + 0.002;
  const pushQuad = (corners: Array<{ x: number; z: number }>, u0: number, v0: number, u1: number, v1: number): void => {
    const add = (index: number, u: number, v: number): void => {
      positions.push(corners[index].x, y, corners[index].z);
      uvs.push(u, v);
    };
    // Upward-facing triangles (checked against the XZ cross product).
    const normalY = (p1: { x: number; z: number }, p2: { x: number; z: number }, p3: { x: number; z: number }): number =>
      (p2.z - p1.z) * (p3.x - p1.x) - (p2.x - p1.x) * (p3.z - p1.z);
    const tri = (a: number, b: number, c: number, ua: number, va: number, ub: number, vb: number, uc: number, vc: number): void => {
      if (normalY(corners[a], corners[b], corners[c]) >= 0) {
        add(a, ua, va);
        add(b, ub, vb);
        add(c, uc, vc);
      } else {
        add(a, ua, va);
        add(c, uc, vc);
        add(b, ub, vb);
      }
    };
    tri(0, 1, 2, u0, v0, u1, v0, u1, v1);
    tri(0, 2, 3, u0, v0, u1, v1, u0, v1);
  };
  for (const bridge of BRIDGES) {
    const halfX = bridge.width / 2 + 0.9;
    const halfZ = bridge.length / 2 + 0.5;
    const cos = Math.cos(bridge.angle);
    const sin = Math.sin(bridge.angle);
    const local: Array<[number, number]> = [
      [-halfX, -halfZ],
      [halfX, -halfZ],
      [halfX, halfZ],
      [-halfX, halfZ],
    ];
    const corners = local.map(([lx, lz]) => ({
      x: bridge.x + lx * cos + lz * sin,
      z: bridge.z - lx * sin + lz * cos,
    }));
    pushQuad(corners, 0, 0, halfX * 0.45, halfZ * 0.45);
  }
  if (positions.length === 0) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'BridgeWater';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = 1;
  this.globalProps.add(mesh);
}

export function buildWater(this: WorldBuilderThis): void {
  // Water exists only as the winding river and small lakes / ponds. There is
  // no surrounding ocean: the landmass is continuous from edge to edge.
  const waterMap = getWaterTexture();
  const waterBump = getWaterBumpTexture();
  this.waterMap = waterMap;
  this.waterBumpMap = waterBump;
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x3b94ad,
    map: waterMap,
    bumpMap: waterBump,
    bumpScale: 0.11,
    emissive: 0x0e4254,
    emissiveMap: waterMap,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88,
    ...GROUND_OVERLAY_OFFSET,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const foamMap = getFoamTexture();
  this.waterFoamMap = foamMap;
  const foamMat = new THREE.MeshBasicMaterial({
    map: foamMap,
    color: 0xf2ffff,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -3,
  });
  this.waterFoamMat = foamMat;
  buildRiverRibbon.call(this, 1, WATER_Y, waterMat, 'River');
  // The uniform river ribbon runs continuously beneath every bridge deck, so
  // no separate water patch is needed (and no overlapping seam can appear).
  buildRiverFoamRibbon.call(this, foamMat);

  // Lakes and ponds: instanced ellipse discs that follow the same collision shape.
  const pondGeo = new THREE.CircleGeometry(1, 24);
  pondGeo.rotateX(-Math.PI / 2);
  const dummy = this.waveDummy;
  const yAxis = new THREE.Vector3(0, 1, 0);
  const pondWater = new THREE.InstancedMesh(pondGeo, waterMat, WATER_BODIES.length);
  pondWater.name = 'Ponds';
  pondWater.receiveShadow = true;
  pondWater.frustumCulled = false;
  const pondQuat = new THREE.Quaternion();
  const pondPos = new THREE.Vector3();
  const pondScale = new THREE.Vector3();
  const pondMat4 = new THREE.Matrix4();

  // Foamy shoreline ring merged into one mesh (one draw call for every pond).
  const foamPositions: number[] = [];
  const foamUvs: number[] = [];
  const SEGMENTS = 30;
  WATER_BODIES.forEach((body, index) => {
    pondPos.set(body.x, WATER_Y, body.z);
    pondQuat.setFromAxisAngle(yAxis, body.rotation);
    pondScale.set(body.rx, 1, body.rz);
    pondMat4.compose(pondPos, pondQuat, pondScale);
    pondWater.setMatrixAt(index, pondMat4);
    const cosR = Math.cos(body.rotation);
    const sinR = Math.sin(body.rotation);
    const repeat = Math.max(2, Math.round(Math.max(body.rx, body.rz) * 0.55));
    for (let i = 0; i < SEGMENTS; i++) {
      const a0 = (i / SEGMENTS) * TAU;
      const a1 = ((i + 1) / SEGMENTS) * TAU;
      const ringPoint = (a: number, factor: number): [number, number] => {
        const lx = Math.cos(a) * body.rx * factor;
        const lz = Math.sin(a) * body.rz * factor;
        return [body.x + lx * cosR + lz * sinR, body.z - lx * sinR + lz * cosR];
      };
      const [ix0, iz0] = ringPoint(a0, 0.925);
      const [ox0, oz0] = ringPoint(a0, 1.03);
      const [ix1, iz1] = ringPoint(a1, 0.925);
      const [ox1, oz1] = ringPoint(a1, 1.03);
      const u0 = (i / SEGMENTS) * repeat;
      const u1 = ((i + 1) / SEGMENTS) * repeat;
      const y = WATER_Y + 0.004;
      const quad: Array<[number, number, number, number]> = [
        [ix0, iz0, u0, 0],
        [ox0, oz0, u0, 1],
        [ix1, iz1, u1, 0],
        [ix1, iz1, u1, 0],
        [ox0, oz0, u0, 1],
        [ox1, oz1, u1, 1],
      ];
      for (const [x, z, u, v] of quad) {
        foamPositions.push(x, y, z);
        foamUvs.push(u, v);
      }
    }
  });
  pondWater.instanceMatrix.needsUpdate = true;
  this.globalProps.add(pondWater);
  if (foamPositions.length > 0) {
    const foamGeometry = new THREE.BufferGeometry();
    foamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(foamPositions, 3));
    foamGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(foamUvs, 2));
    foamGeometry.computeVertexNormals();
    const pondFoam = new THREE.Mesh(foamGeometry, foamMat);
    pondFoam.name = 'PondFoam';
    pondFoam.renderOrder = 1;
    this.globalProps.add(pondFoam);
  }

  // Water shimmer ripples: one global InstancedMesh with per-instance colour.
  const rng = mulberry32(MAP_SEED ^ 0x9e3779b9);
  const waveGeo = new THREE.CircleGeometry(1, 10);
  waveGeo.rotateX(-Math.PI / 2);
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -5,
  });
  const specs: Array<{ x: number; z: number; y: number; sx: number; sz: number; rotY: number; phase: number; tint: number }> = [];
  const addRipple = (x: number, z: number, placed: number, spread: number): void => {
    if (Math.abs(x) > MAP_HALF - 6 || Math.abs(z) > MAP_HALF - 6) return;
    specs.push({
      x,
      z,
      y: WATER_Y + 0.006 + (placed % 3) * 0.002,
      sx: 0.62 + spread * (0.32 + rng() * 0.36),
      sz: 0.15 + spread * 0.085 * rng(),
      rotY: rng() * TAU,
      phase: rng() * TAU,
      tint: placed % 2 === 0 ? 0xa8e2e6 : 0xd4f3f4,
    });
  };

  let placed = 0;
  const inside = RIVER_SAMPLES.filter((s) => Math.abs(s.x) < MAP_HALF - 10 && Math.abs(s.z) < MAP_HALF - 10);
  for (let i = 0; i < 52 && inside.length > 0; i++) {
    const sample = inside[Math.floor(rng() * inside.length)];
    const across = (rng() - 0.5) * sample.halfWidth * 1.3;
    const angle = Math.atan2(sample.z, sample.x) + Math.PI / 2;
    addRipple(sample.x + Math.cos(angle) * across, sample.z + Math.sin(angle) * across, placed, sample.halfWidth * 0.48);
    placed++;
  }
  for (const body of WATER_BODIES) {
    const count = body.rx > 8 ? 12 : 3;
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 0.72;
      const lx = Math.cos(a) * body.rx * r;
      const lz = Math.sin(a) * body.rz * r;
      const cos = Math.cos(body.rotation);
      const sin = Math.sin(body.rotation);
      addRipple(body.x + lx * cos + lz * sin, body.z - lx * sin + lz * cos, placed, Math.min(body.rx, body.rz) * 0.38);
      placed++;
    }
  }

  if (specs.length > 0) {
    const batch = new THREE.InstancedMesh(waveGeo, waveMat, specs.length);
    batch.name = 'WaterWaves';
    batch.castShadow = false;
    batch.receiveShadow = false;
    batch.frustumCulled = false;
    batch.renderOrder = 1;
    const tint = new THREE.Color();
    specs.forEach((spec, index) => {
      dummy.position.set(spec.x, spec.y, spec.z);
      dummy.rotation.set(0, spec.rotY, 0);
      dummy.scale.set(spec.sx, 1, spec.sz);
      dummy.updateMatrix();
      batch.setMatrixAt(index, dummy.matrix);
      batch.setColorAt(index, tint.setHex(spec.tint));
      this.waveMeshes.push({
        mesh: batch,
        index,
        chunkIndex: 0,
        baseX: spec.x,
        baseZ: spec.z,
        y: spec.y,
        sx: spec.sx,
        sz: spec.sz,
        rotY: spec.rotY,
        phase: spec.phase,
      });
    });
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    this.globalProps.add(batch);
  }
}

/** Short wooden footbridges where roads cross the river. */
export function buildBridges(this: WorldBuilderThis): void {
  const ironMat = gameMaterial(0x3a4148, { roughness: 0.42, metalness: 0.65 });
  const foamPositions: number[] = [];
  const foamUvs: number[] = [];
  const foamY = WATER_Y + 0.006;
  const addPilingFoam = (wx: number, wz: number, seed: number): void => {
    const segments = 10;
    const inner = 0.24;
    const outer = 0.64;
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * TAU;
      const a1 = ((i + 1) / segments) * TAU;
      const p = (a: number, r: number): [number, number] => [wx + Math.cos(a) * r, wz + Math.sin(a) * r];
      const [ix0, iz0] = p(a0, inner);
      const [ox0, oz0] = p(a0, outer);
      const [ix1, iz1] = p(a1, inner);
      const [ox1, oz1] = p(a1, outer);
      const u0 = seed + (i / segments) * 2;
      const u1 = seed + ((i + 1) / segments) * 2;
      // Two triangles with an upward-facing normal (material is DoubleSide too).
      foamPositions.push(
        ix0, foamY, iz0, ox0, foamY, oz0, ix1, foamY, iz1,
        ix1, foamY, iz1, ox0, foamY, oz0, ox1, foamY, oz1,
      );
      foamUvs.push(u0, 0.12, u0, 0.88, u1, 0.12, u1, 0.12, u0, 0.88, u1, 0.88);
    }
  };
  for (const bridge of BRIDGES) {
    const group = new THREE.Group();
    group.name = `Bridge-${bridge.id}`;
    // Deck top sits at BRIDGE_Y (0.14); the planks are built 0.24 above the group origin.
    group.position.set(bridge.x, BRIDGE_Y - 0.252, bridge.z);
    group.rotation.y = bridge.angle;
    this.root.add(group);
    const halfLen = bridge.length / 2;
    const halfW = bridge.width / 2;
    const plankCount = Math.max(8, Math.round(bridge.length / 0.66));
    const step = bridge.length / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const mat = this.shared.plankMats[i % 3];
      // Slightly narrower planks leave a clear dark gap between deck boards.
      const plank = new THREE.Mesh(new THREE.BoxGeometry(bridge.width, 0.16, 0.54), mat);
      const pz = -halfLen + (i + 0.5) * step;
      plank.position.set(0, 0.16 + (i % 2) * 0.012, pz);
      plank.rotation.y = (i % 2 ? 1 : -1) * 0.015;
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
      // Iron brackets strapping every other plank to the stringers.
      if (i % 2 === 0) {
        for (const side of [-1, 1]) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.13), ironMat);
          bracket.position.set(side * (halfW - 0.42), 0.262 + (i % 2) * 0.012, pz);
          bracket.receiveShadow = true;
          group.add(bracket);
          const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), ironMat);
          bolt.position.set(side * (halfW - 0.42), 0.285, pz);
          bolt.rotation.y = Math.PI / 4;
          group.add(bolt);
        }
      }
    }
    // Cross-beams spanning under the deck between the long support beams.
    const crossBeams = Math.max(3, Math.round(bridge.length / 2.3));
    for (let i = 0; i < crossBeams; i++) {
      const z = -halfLen + ((i + 0.5) / crossBeams) * bridge.length;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(bridge.width + 0.12, 0.14, 0.22), this.shared.barkDark);
      beam.position.set(0, 0.015, z);
      beam.castShadow = true;
      beam.receiveShadow = true;
      group.add(beam);
    }
    // Long support beams under the deck and walkway curbs.
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, bridge.length + 0.5), this.shared.barkDark);
      beam.position.set(side * (halfW - 0.5), 0.02, 0);
      beam.castShadow = true;
      beam.receiveShadow = true;
      group.add(beam);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, bridge.length + 0.2), this.shared.plankMats[1]);
      curb.position.set(side * (halfW - 0.1), 0.28, 0);
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);
      const posts = Math.max(3, Math.round(bridge.length / 2.6));
      for (let p = 0; p <= posts; p++) {
        const pz = -halfLen + (p / posts) * bridge.length;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.02, 0.16), this.shared.logMat);
        post.position.set(side * (halfW - 0.1), 0.52, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);
        const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105, 0), this.shared.stumpTopMat);
        cap.position.set(side * (halfW - 0.1), 1.07, pz);
        cap.castShadow = true;
        group.add(cap);
        // Iron strap where the post meets the deck curb.
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.2), ironMat);
        strap.position.set(side * (halfW - 0.1), 0.34, pz);
        group.add(strap);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, bridge.length), this.shared.plankMats[2]);
      rail.position.set(side * (halfW - 0.1), 0.88, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);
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
    // Timber pilings at the four corners extending into the river water, with
    // bright animated shoreline foam collars around each piling.
    for (const side of [-1, 1]) {
      for (const lz of [-halfLen + 2.2, halfLen - 2.2]) {
        const lx = side * (halfW - 0.22);
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 2.3, 6), this.shared.logMat);
        piling.position.set(lx, -0.78, lz);
        piling.castShadow = true;
        piling.receiveShadow = true;
        group.add(piling);
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), ironMat);
        collar.position.set(lx, 0.31, lz);
        group.add(collar);
        const wx = bridge.x + lx * cos + lz * sin;
        const wz = bridge.z - lx * sin + lz * cos;
        addPilingFoam(wx, wz, (wx + wz) * 0.13);
      }
    }
  }
  if (foamPositions.length > 0 && this.waterFoamMat) {
    const foamGeometry = new THREE.BufferGeometry();
    foamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(foamPositions, 3));
    foamGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(foamUvs, 2));
    foamGeometry.computeVertexNormals();
    const pilingFoam = new THREE.Mesh(foamGeometry, this.waterFoamMat as THREE.Material);
    pilingFoam.name = 'BridgePilingFoam';
    pilingFoam.renderOrder = 1;
    this.globalProps.add(pilingFoam);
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
  const rockGeos = [
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.CylinderGeometry(0.72, 1.05, 1.5, 6),
  ];
  const rockMats = this.shared.rockMats;
  const mossMat = gameMaterial(0x5f8349, { roughness: 0.96 });
  const mossDarkMat = gameMaterial(0x4d7341, { roughness: 0.96 });
  const charcoalMat = gameMaterial(0x3a3335, { roughness: 0.98 });
  const ashMat = gameMaterial(0x584a4b, { roughness: 0.98 });

  const addBoulder = (x: number, z: number, sx: number, sy: number, sz: number, captone = false): void => {
    const biome = nearestBiomeAt(x, z);
    const palette = biome === 'wilderness' ? [charcoalMat, ashMat, rockMats[1]] : rockMats;
    const mesh = new THREE.Mesh(rockGeos[Math.floor(rng() * rockGeos.length)], palette[Math.floor(rng() * palette.length)]);
    mesh.position.set(x, sy * 0.34, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set((rng() - 0.5) * 0.24, rng() * TAU, (rng() - 0.5) * 0.2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    if (captone && biome !== 'wilderness' && biome !== 'summit' && rng() < 0.55) {
      const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), rng() < 0.5 ? mossMat : mossDarkMat);
      cap.position.copy(mesh.position);
      cap.position.y += sy * 0.78;
      cap.scale.set(sx * 0.62, sy * 0.15, sz * 0.64);
      cap.rotation.y = rng() * TAU;
      cap.castShadow = true;
      this.root.add(cap);
    }
  };

  // Rocky rim that frames in the landmass edge.
  const rim = MAP_HALF - 1.6;
  for (let d = -MAP_HALF + 2; d <= MAP_HALF - 2; d += 5.6) {
    for (const side of [-1, 1]) {
      const spots: Array<[number, number]> = [
        [side * rim + (rng() - 0.5) * 1.4, d + (rng() - 0.5) * 2.2],
        [d + (rng() - 0.5) * 2.2, side * rim + (rng() - 0.5) * 1.4],
      ];
      for (const [x, z] of spots) {
        if (this.distanceToAnyRoad(x, z) < 8) continue;
        if (distanceToWater(x, z) < 9) continue;
        if (rng() < 0.12) continue;
        const sy = 2.0 + rng() * 3.4;
        addBoulder(x, z, 1.5 + rng() * 1.5, sy, 1.4 + rng() * 1.2, rng() < 0.25);
      }
    }
  }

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
    for (const building of VILLAGE_BUILDINGS) {
      if (Math.hypot(x - building.x, z - building.z) < building.radius + 3.2) return true;
    }
    for (const building of FACTION_BUILDINGS) {
      if (Math.hypot(x - building.x, z - building.z) < building.radius + 3.2) return true;
    }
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
  while (placed < 54 && guard < 3000) {
    guard++;
    const x = (rng() - 0.5) * (MAP_HALF * 2 - 22);
    const z = (rng() - 0.5) * (MAP_HALF * 2 - 22);
    if (this.distanceToAnyRoad(x, z) < 7.2) continue;
    if (distanceToWater(x, z) < 6.0) continue;
    if (blockedPOI(x, z)) continue;
    const sx = 0.85 + rng() * 1.5;
    const sy = 0.9 + rng() * 2.6;
    const sz = 0.85 + rng() * 1.35;
    addBoulder(x, z, sx, sy, sz, sy > 1.8);
    this.colliders.push({ x, z, radius: Math.max(sx, sz) * 0.72, tag: 'crag' });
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
): void {
  const rng = mulberry32((MAP_SEED ^ seedSalt) >>> 0);
  const palette = paletteHex.map((hex) => new THREE.Color(hex));
  const buckets = new Map<number, { positions: number[]; colors: number[]; uvs: number[] }>();
  let prevLeft: { x: number; z: number } | null = null;
  let prevRight: { x: number; z: number } | null = null;
  for (let i = 0; i < samples.length; i++) {
    const point = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    tx /= tlen;
    tz /= tlen;
    const nx = -tz;
    const nz = tx;
    const w = width + (jitter ? (Math.sin(i * 0.37) * 0.6 + Math.sin(i * 0.13 + 1.1) * 0.4) * jitter * width : 0);
    const left = { x: point.x + nx * w, z: point.z + nz * w };
    const right = { x: point.x - nx * w, z: point.z - nz * w };
    if (prevLeft && prevRight) {
      const color = palette[Math.floor(rng() * palette.length)].clone();
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
      const tris = [[prevLeft, left, prevRight], [prevRight, left, right]];
      for (const tri of tris) {
        const wx = (tri[0].x + tri[1].x + tri[2].x) / 3;
        const wz = (tri[0].z + tri[1].z + tri[2].z) / 3;
        // Roads stop at the bank: the river channel and bridge deck cover every crossing.
        if (inWaterAt(wx, wz, 0.2)) continue;
        const chunkIndex = this.chunkIndexAt(wx, wz);
        let bucket = buckets.get(chunkIndex);
        if (!bucket) {
          bucket = { positions: [], colors: [], uvs: [] };
          buckets.set(chunkIndex, bucket);
        }
        for (const v of tri) {
          bucket.positions.push(v.x, y, v.z);
          bucket.colors.push(color.r, color.g, color.b);
          bucket.uvs.push(v.x / 4.5, v.z / 4.5);
        }
      }
    }
    prevLeft = left;
    prevRight = right;
  }
  // One strip segment mesh per map square: never spans a square boundary.
  for (const [chunkIndex, bucket] of buckets) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = `${name}-${chunkIndex}`;
    this.globalProps.add(mesh);
  }
}

export function buildRoads(this: WorldBuilderThis): void {
  ROADS.forEach((road, index) => {
    const samples = this.roadSamples[index];
    const pal = ROAD_PALETTES[road.kind];
    // Soft natural land corridor sits just below the readable path overlay.
    this.buildStrip(samples, road.halfWidth * 0.78, ROAD_SHOULDER_Y, pal.terrain, `Terrain-${road.id}`, 0x2f6e2b + index * 97, 0.16, this.overlayMat);
    const pathWidth = road.kind === 'mountain' ? 1.7 : road.kind === 'marsh' ? 1.55 : road.kind === 'trail' ? 1.75 : road.kind === 'ash' ? 1.85 : 2.05;
    this.buildStrip(samples, pathWidth, ROAD_Y, pal.path, `Path-${road.id}`, 0x6a2f19 + index * 131, 0.17);
  });
  // Cobblestone village spokes.
  COBBLE_SPOKES.forEach((points, index) => {
    const samples = sampleCurve(points, Math.max(8, Math.round(this.roadControlLength({ id: `cobble-${index}`, name: '', kind: 'cobble', halfWidth: 2, points }) / 1.6)));
    this.buildStrip(samples, 1.35, ROAD_Y, ROAD_PALETTES.cobble.path, `Cobble-${index}`, 0x4f1a71 + index * 53, 0.12);
  });
  this.buildCobblePlaza();
}

export function buildCobblePlaza(this: WorldBuilderThis): void {
  // One flat, non-overlapping concentric stone disc raised just above the grass.
  // The old overlapping radial ring strips are gone; a single mesh with its own
  // polygon-offset material keeps the plaza stable from every camera angle.
  const rng = mulberry32(MAP_SEED ^ 0x77aa33);
  const radius = PLAZA_RADIUS;
  const segments = 56;
  const rings = 8;
  const palette = [new THREE.Color(0x9a9588), new THREE.Color(0x8b8578), new THREE.Color(0xa8a193), new THREE.Color(0x938d80)];
  const rimPalette = [new THREE.Color(0x7f7a6e), new THREE.Color(0x868075)];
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
      uvs.push(v.x / 4.5, v.z / 4.5);
    }
  };
  const center = { x: cx, z: cz };
  const firstRing = ringsVerts[0];
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    const color = palette[Math.floor(rng() * palette.length)].clone();
    color.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
    pushTri(center, firstRing[i], firstRing[next], color);
  }
  for (let r = 0; r < rings - 1; r++) {
    const inner = ringsVerts[r];
    const outer = ringsVerts[r + 1];
    const outerEdge = r === rings - 2;
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const color = (outerEdge ? rimPalette : palette)[Math.floor(rng() * (outerEdge ? rimPalette : palette).length)].clone();
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
      pushTri(inner[i], inner[next], outer[next], color);
      pushTri(inner[i], outer[next], outer[i], color);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const plazaMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: getCobbleTexture(),
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
  });
  const plaza = new THREE.Mesh(geometry, plazaMat);
  plaza.receiveShadow = true;
  plaza.name = 'VillageCobblePlaza';
  this.globalProps.add(plaza);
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
  };
  const flowerPalette = [0xffe58f, 0xfff8ef, 0xf6a9b4, 0xb4c9ff, 0xffd06a, 0xd9b3ff];

  const grassBladePairs: Array<[number, number]> = [
    [0x3f6b33, 0x86b65a],
    [0x4c7b39, 0x9cc867],
    [0x35602e, 0x78a653],
    [0x5a8842, 0xa9cf73],
    [0x6f9148, 0xc1d88a],
    [0x47713a, 0x90bd62],
  ];

  // ---- One reusable meadow clump geometry (4 grass blades + 2 wildflowers) --
  const positions: number[] = [];
  const colors: number[] = [];
  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    c1: THREE.Color, c2: THREE.Color, c3: THREE.Color,
  ): void => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    colors.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b, c3.r, c3.g, c3.b);
  };
  const addBlade = (bx: number, bz: number, h: number, lean: number, angle: number, width: number): void => {
    const pair = grassBladePairs[Math.floor(rng() * grassBladePairs.length)];
    const base = new THREE.Color(pair[0]);
    const tip = new THREE.Color(pair[1]);
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const px = -dz * width * 0.5;
    const pz = dx * width * 0.5;
    // Single tapered triangle blade (double-sided material keeps it visible).
    pushTri(
      bx - px, 0.02, bz - pz,
      bx + px, 0.02, bz + pz,
      bx + dx * lean, 0.02 + h, bz + dz * lean,
      base, base, tip,
    );
  };
  const addFlower = (bx: number, bz: number, stemH: number, petalHex: number): void => {
    const stem = new THREE.Color(0x4c7a3a);
    const stemTip = new THREE.Color(0x79a956);
    const petal = new THREE.Color(petalHex);
    const petalLight = petal.clone().lerp(new THREE.Color(0xffffff), 0.35);
    const center = new THREE.Color(0xffe08a);
    // Thin crossed stem blades.
    pushTri(bx - 0.022, 0.02, bz, bx + 0.022, 0.02, bz, bx + 0.012, stemH, bz + 0.012, stem, stem, stemTip);
    pushTri(bx, 0.02, bz - 0.022, bx, 0.02, bz + 0.022, bx - 0.01, stemH, bz - 0.01, stem, stem, stemTip);
    // Two tiny crossed petal quads form a light, cheap flower head.
    const r = 0.075;
    const y = stemH;
    pushTri(bx - r, y, bz, bx, y + 0.035, bz + r, bx + r, y, bz, petal, petalLight, petal);
    pushTri(bx - r, y, bz, bx + r, y, bz, bx, y - 0.02, bz - r * 0.8, petal, petal, petalLight);
    pushTri(bx, y, bz - r, bx + r * 0.7, y + 0.01, bz + r * 0.5, bx, y, bz + r, petalLight, petal, petal);
    pushTri(bx, y, bz - r, bx, y, bz + r, bx - r * 0.7, y + 0.01, bz + r * 0.5, petal, petalLight, petal);
    // Small warm flower centre.
    pushTri(bx - 0.03, y + 0.015, bz - 0.03, bx + 0.03, y + 0.015, bz - 0.03, bx, y + 0.03, bz + 0.03, center, center, center);
  };
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * TAU + (rng() - 0.5) * 0.7;
    const bx = Math.cos(angle * 1.7) * 0.1;
    const bz = Math.sin(angle * 1.9) * 0.1;
    addBlade(bx, bz, 0.3 + rng() * 0.22, 0.1 + rng() * 0.16, angle, 0.09 + rng() * 0.05);
  }
  addFlower(-0.13, 0.08, 0.24 + rng() * 0.1, flowerPalette[Math.floor(rng() * flowerPalette.length)]);
  addFlower(0.15, -0.06, 0.22 + rng() * 0.12, flowerPalette[Math.floor(rng() * flowerPalette.length)]);
  const meadowGeo = new THREE.BufferGeometry();
  meadowGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  meadowGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  meadowGeo.computeVertexNormals();

  const windUniform = this.clutterWindUniform;
  const makeWindMaterial = (sway: number): THREE.MeshLambertMaterial => {
    const material = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniform;
      shader.uniforms.uWindAmp = { value: sway };
      shader.vertexShader =
        'uniform float uWindTime;\nuniform float uWindAmp;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float windMask = smoothstep(0.05, 0.5, position.y);
            float windPhase = instanceMatrix[3].x * 0.34 + instanceMatrix[3].z * 0.29;
            transformed.x += sin(uWindTime * 1.75 + windPhase) * uWindAmp * windMask;
            transformed.z += cos(uWindTime * 1.38 + windPhase * 1.3) * uWindAmp * 0.65 * windMask;
          #endif`,
        );
    };
    material.customProgramCacheKey = () => 'wayward-reach-clutter-wind-v1';
    return material;
  };
  const meadowMat = makeWindMaterial(0.075);

  const pebbleGeo = new THREE.OctahedronGeometry(1, 0);
  pebbleGeo.scale(1, 0.45, 0.82);
  const pebbleMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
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
    if (Math.abs(x) > MAP_HALF - 2 || Math.abs(z) > MAP_HALF - 2) return true;
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < PLAZA_RADIUS + 0.5) return true;
    if (Math.hypot(x - GUILD_YARD.x, z - GUILD_YARD.z) < GUILD_YARD.radius + 1.0) return true;
    for (const station of STATIONS) {
      if (Math.hypot(x - station.x, z - station.z) < (station.id === 'altar' ? 5.4 : station.radius + 1.3)) return true;
    }
    for (const building of VILLAGE_BUILDINGS) {
      if (Math.hypot(x - building.x, z - building.z) < building.radius + 1.1) return true;
    }
    for (const building of FACTION_BUILDINGS) {
      if (Math.hypot(x - building.x, z - building.z) < building.radius + 1.1) return true;
    }
    for (const boss of BOSS_DEFS) {
      if (Math.hypot(x - boss.x, z - boss.z) < 5.0) return true;
    }
    // Keep the pasture structures clear while still allowing meadow tufts.
    const pcx = PASTURE.x;
    const pcz = PASTURE.z;
    if (Math.hypot(x - (pcx + 2.2), z - (pcz - 3.3)) < 2.0) return true; // trough
    if (Math.hypot(x - (pcx - 2.6), z - (pcz - PASTURE.halfD + 2.25)) < 2.7) return true; // shelter
    if (Math.hypot(x - (pcx - PASTURE.halfW + 2.2), z - (pcz - PASTURE.halfD + 2.0)) < 2.3) return true; // hay west
    if (Math.hypot(x - (pcx + PASTURE.halfW - 2.0), z - (pcz - PASTURE.halfD + 2.0)) < 2.3) return true; // hay east
    if (Math.abs(x - pcx) < 2.4 && Math.abs(z - (pcz + PASTURE.halfD)) < 2.2) return true; // gate
    return false;
  };

  const makeChunkBatch = (
    chunkIndex: number,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: Array<{ matrix: THREE.Matrix4; color: THREE.Color }>,
    name: string,
  ): void => {
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.name = `${name}-${chunkIndex}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    for (let i = 0; i < items.length; i++) {
      mesh.setMatrixAt(i, items[i].matrix);
      mesh.setColorAt(i, items[i].color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.chunks[chunkIndex].group.add(mesh);
  };

  /** Splits a chunk's grass into 24-unit cells so World can cull every tuft beyond 38 units. */
  const makeGrassCellBatches = (
    chunkIndex: number,
    chunkX0: number,
    chunkZ0: number,
    chunkX1: number,
    chunkZ1: number,
    items: Array<{ matrix: THREE.Matrix4; color: THREE.Color }>,
  ): void => {
    const CELL = 24;
    const cells = new Map<string, { ci: number; cj: number; items: Array<{ matrix: THREE.Matrix4; color: THREE.Color }> }>();
    for (const item of items) {
      const x = item.matrix.elements[12];
      const z = item.matrix.elements[14];
      const ci = Math.floor((x - chunkX0) / CELL);
      const cj = Math.floor((z - chunkZ0) / CELL);
      const key = `${ci}_${cj}`;
      let cell = cells.get(key);
      if (!cell) {
        cell = { ci, cj, items: [] };
        cells.set(key, cell);
      }
      cell.items.push(item);
    }
    for (const [key, cell] of cells) {
      const count = cell.items.length;
      const mesh = new THREE.InstancedMesh(meadowGeo, meadowMat, count);
      mesh.name = `ClutterMeadow-${chunkIndex}-${key}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      // Cell meshes are compacted and hidden by distance in World.update();
      // their bounding sphere is refreshed after each compaction.
      mesh.frustumCulled = true;
      const baseMatrices = new Float32Array(count * 16);
      const baseColors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        mesh.setMatrixAt(i, cell.items[i].matrix);
        mesh.setColorAt(i, cell.items[i].color);
        baseMatrices.set(cell.items[i].matrix.elements, i * 16);
        baseColors[i * 3] = cell.items[i].color.r;
        baseColors[i * 3 + 1] = cell.items[i].color.g;
        baseColors[i * 3 + 2] = cell.items[i].color.b;
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      const minX = chunkX0 + cell.ci * CELL;
      const minZ = chunkZ0 + cell.cj * CELL;
      mesh.userData.clutterCull = {
        chunkIndex,
        minX,
        maxX: Math.min(chunkX1, minX + CELL),
        minZ,
        maxZ: Math.min(chunkZ1, minZ + CELL),
        total: count,
        baseMatrices,
        baseColors,
      };
      this.chunks[chunkIndex].group.add(mesh);
      this.grassCullBatches.push(mesh);
    }
  };

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const grassGoal = 210;
  const pebbleGoal = 46;
  for (const chunk of this.chunks) {
    const meadowItems: Array<{ matrix: THREE.Matrix4; color: THREE.Color }> = [];
    const pebbleItems: Array<{ matrix: THREE.Matrix4; color: THREE.Color }> = [];
    const xMin = chunk.x0 + 0.6;
    const xMax = chunk.x1 - 0.6;
    const zMin = chunk.z0 + 0.6;
    const zMax = chunk.z1 - 0.6;
    let made = 0;
    let guard = 0;
    while (made < grassGoal && guard < grassGoal * 26) {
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
      pebbleItems.push({ matrix: dummy.matrix.clone(), color: color.clone() });
      made++;
    }

    makeGrassCellBatches(chunk.index, chunk.x0, chunk.z0, chunk.x1, chunk.z1, meadowItems);
    makeChunkBatch(chunk.index, pebbleGeo, pebbleMat, pebbleItems, 'ClutterPebbles');
  }
}

// Kept for callers that still import the old helper name.
export const buildGroundZones = buildLandmass;
