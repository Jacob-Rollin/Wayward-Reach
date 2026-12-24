// Shared terrain model for the continuous 280 x 280 landmass.
// Dependency-free so the 3D world, collision, minimap and world map all agree.
import { FISHING_SPOTS, MAP_HALF, ROADS, ZONES, type FishingSpotDef, type RoadKind, type ZoneId } from '../game/config';

export interface RiverSample {
  x: number;
  z: number;
  halfWidth: number;
}

export interface WaterBody {
  id: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  rotation: number;
}

export interface BridgeDef {
  id: string;
  roadId: string;
  x: number;
  z: number;
  angle: number;
  length: number;
  width: number;
}

export const RIVER_HALF_WIDTH = 4.0;
export const BRIDGE_WIDTH = 4.6;

/** Winding river from Whispering Woods past the south edge of Emberwood Village into Murkwater Fen. */
const RIVER_CONTROLS: Array<[number, number]> = [
  [-140, 54],
  [-126, 52],
  [-112, 50],
  [-98, 49],
  [-86, 50],
  [-74, 55],
  [-64, 63],
  [-53, 72],
  [-41, 80],
  [-27, 86],
  [-11, 90],
  [3, 91],
  [18, 90],
  [34, 87],
  [50, 84],
  [66, 84],
  [80, 88],
  [94, 93],
  [108, 95],
  [123, 93],
  [140, 86],
];

function catmullRom(points: Array<[number, number]>, perSegment: number): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(last, i + 2)];
    const start = i === 0 ? 0 : 1;
    for (let step = start; step <= perSegment; step++) {
      const t = step / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        z: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  return out;
}

function resampleEven(points: Array<{ x: number; z: number }>, spacing: number): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [{ ...points[0] }];
  let carry = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (seg < 1e-5) continue;
    let d = spacing - carry;
    while (d <= seg) {
      const t = d / seg;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      d += spacing;
    }
    carry = seg - (d - spacing);
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.z - tail.z) > 0.2) out.push({ ...last });
  return out;
}

function buildRiver(): RiverSample[] {
  const even = resampleEven(catmullRom(RIVER_CONTROLS, 22), 2.4);
  // Constant half width keeps the channel continuous and uniform under every bridge span.
  return even.map((p) => ({
    x: p.x,
    z: p.z,
    halfWidth: RIVER_HALF_WIDTH,
  }));
}

export const RIVER_SAMPLES: RiverSample[] = buildRiver();

/** The Fishing Pond, fen lake, marsh pools and woodland ponds. */
const WATER_BODIES: WaterBody[] = [
  { id: 'village-pond', x: -28, z: 108, rx: 14, rz: 9, rotation: -0.25 },
  { id: 'fen-lake', x: 112, z: 113, rx: 9, rz: 6.5, rotation: 0.15 },
  { id: 'fen-pool-a', x: 66, z: 126, rx: 4.2, rz: 4.2, rotation: 0 },
  { id: 'fen-pool-b', x: 122, z: 108, rx: 4.2, rz: 4.2, rotation: 0 },
  { id: 'fen-pool-c', x: 104, z: 134, rx: 3.6, rz: 3.6, rotation: 0 },
  { id: 'fen-pool-d', x: 78, z: 118, rx: 3.4, rz: 3.4, rotation: 0 },
  { id: 'woods-pond', x: -112, z: 66, rx: 7.2, rz: 4.6, rotation: 0.36 },
  { id: 'quarry-pond', x: 124, z: 34, rx: 5.6, rz: 3.9, rotation: -0.38 },
];
export { WATER_BODIES };

/** Signed distance to the river edge (negative = in the water). */
export function riverSignedDistance(x: number, z: number): number {
  let best = Infinity;
  const samples = RIVER_SAMPLES;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lengthSq = vx * vx + vz * vz || 1;
    let t = ((x - a.x) * vx + (z - a.z) * vz) / lengthSq;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
    const hw = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
    const signed = d - hw;
    if (signed < best) best = signed;
  }
  return best;
}

function bodySignedDistance(x: number, z: number, body: WaterBody): number {
  const dx = x - body.x;
  const dz = z - body.z;
  const cos = Math.cos(body.rotation);
  const sin = Math.sin(body.rotation);
  const lx = dx * cos + dz * sin;
  const lz = -dx * sin + dz * cos;
  const norm = Math.hypot(lx / body.rx, lz / body.rz);
  return (norm - 1) * Math.min(body.rx, body.rz);
}

export function pondSignedDistance(x: number, z: number): number {
  let best = Infinity;
  for (const body of WATER_BODIES) {
    const d = bodySignedDistance(x, z, body);
    if (d < best) best = d;
  }
  return best;
}

/** Signed distance to the nearest water edge (negative = inside water). */
export function distanceToWater(x: number, z: number): number {
  return Math.min(riverSignedDistance(x, z), pondSignedDistance(x, z));
}

export function inWaterAt(x: number, z: number, margin = 0): boolean {
  return distanceToWater(x, z) <= margin;
}

export function inRiverAt(x: number, z: number, margin = 0): boolean {
  return riverSignedDistance(x, z) <= margin;
}

const ROAD_PATH_HALF: Record<RoadKind, number> = {
  trail: 1.65,
  dirt: 1.65,
  marsh: 1.35,
  mountain: 1.55,
  cobble: 1.35,
  ash: 1.65,
};

function roadSamplesFor(points: Array<[number, number]>, divisions: number): Array<{ x: number; z: number }> {
  const dense = catmullRom(points, 12);
  const total = dense.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - dense[i - 1].x, p.z - dense[i - 1].z)), 0);
  const out: Array<{ x: number; z: number }> = [dense[0]];
  const step = total / divisions;
  let carry = 0;
  for (let i = 0; i < dense.length - 1; i++) {
    const a = dense[i];
    const b = dense[i + 1];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (seg < 1e-5) continue;
    let d = step - carry;
    while (d <= seg) {
      const t = d / seg;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      d += step;
    }
    carry = seg - (d - step);
  }
  const last = dense[dense.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.z - tail.z) > 0.2) out.push({ ...last });
  return out;
}

/** Short wooden footbridges where each road crosses the river. */
function buildBridges(): BridgeDef[] {
  const bridges: BridgeDef[] = [];
  for (const road of ROADS) {
    let length = 0;
    for (let i = 0; i < road.points.length - 1; i++) {
      length += Math.hypot(road.points[i + 1][0] - road.points[i][0], road.points[i + 1][1] - road.points[i][1]);
    }
    const divisions = Math.max(12, Math.min(44, Math.round(length / 3.4)));
    const samples = roadSamplesFor(road.points, divisions);
    let i = 0;
    while (i < samples.length) {
      if (!inRiverAt(samples[i].x, samples[i].z, 0.4)) {
        i++;
        continue;
      }
      const first = i;
      while (i < samples.length && inRiverAt(samples[i].x, samples[i].z, 0.4)) i++;
      const lastWater = i - 1;
      const a = samples[Math.max(0, first - 1)];
      const b = samples[Math.min(samples.length - 1, lastWater + 1)];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const span = Math.hypot(dx, dz);
      if (span < 0.5) continue;
      bridges.push({
        id: `${road.id}-bridge-${bridges.length + 1}`,
        roadId: road.id,
        x: (a.x + b.x) / 2,
        z: (a.z + b.z) / 2,
        angle: Math.atan2(dx, dz),
        length: span + 3.6,
        width: Math.max(BRIDGE_WIDTH, ROAD_PATH_HALF[road.kind] * 2 + 1.8),
      });
    }
  }
  return bridges;
}

export const BRIDGES: BridgeDef[] = buildBridges();

export interface DockDef {
  id: string;
  x: number;
  z: number;
  angle: number;
  width: number;
  length: number;
}

/** Shore placement for a wooden fishing dock. Shared by visuals, walkability and collision. */
export function dockPlacement(spot: FishingSpotDef): { x: number; z: number; angle: number; side: number; shoreX: number; shoreZ: number; inwardX: number; inwardZ: number; perpX: number; perpZ: number } | null {
  if (!spot.dock) return null;
  const eps = 0.35;
  const gx = distanceToWater(spot.x + eps, spot.z) - distanceToWater(spot.x - eps, spot.z);
  const gz = distanceToWater(spot.x, spot.z + eps) - distanceToWater(spot.x, spot.z - eps);
  const gl = Math.hypot(gx, gz) || 1;
  const outX = gx / gl;
  const outZ = gz / gl;
  const sd = distanceToWater(spot.x, spot.z);
  const shoreOffset = Math.max(0, -sd);
  const shoreX = spot.x + outX * shoreOffset;
  const shoreZ = spot.z + outZ * shoreOffset;
  const inwardX = -outX;
  const inwardZ = -outZ;
  const perpX = -inwardZ;
  const perpZ = inwardX;
  const probe = (side: number): number =>
    distanceToWater(shoreX + perpX * 1.35 * side + inwardX * 2.2, shoreZ + perpZ * 1.35 * side + inwardZ * 2.2);
  const side = probe(-1) < probe(1) ? -1 : 1;
  return {
    x: shoreX + perpX * 1.35 * side,
    z: shoreZ + perpZ * 1.35 * side,
    angle: Math.atan2(inwardZ, -inwardX),
    side,
    shoreX,
    shoreZ,
    inwardX,
    inwardZ,
    perpX,
    perpZ,
  };
}

export const DOCKS: DockDef[] = FISHING_SPOTS.flatMap((spot) => {
  const p = dockPlacement(spot);
  return p ? [{ id: spot.id, x: p.x, z: p.z, angle: p.angle, width: 1.24, length: 3.98 }] : [];
});

/** True on a wooden fishing dock deck (local X runs from the shore end at ~0 into the water). */
export function isOnDock(x: number, z: number, margin = 0): boolean {
  for (const dock of DOCKS) {
    const dx = x - dock.x;
    const dz = z - dock.z;
    const cos = Math.cos(dock.angle);
    const sin = Math.sin(dock.angle);
    // Inverse of Three.js Y rotation: local X = dx*cos - dz*sin, local Z = dx*sin + dz*cos.
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (lx >= -dock.length - margin && lx <= 1.8 + margin && Math.abs(lz) <= dock.width / 2 + margin) return true;
  }
  return false;
}

export function dockAt(x: number, z: number, margin = 0): DockDef | null {
  for (const dock of DOCKS) {
    const dx = x - dock.x;
    const dz = z - dock.z;
    const cos = Math.cos(dock.angle);
    const sin = Math.sin(dock.angle);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (lx >= -dock.length - margin && lx <= 1.8 + margin && Math.abs(lz) <= dock.width / 2 + margin) return dock;
  }
  return null;
}

export function bridgeAt(x: number, z: number, margin = 0): BridgeDef | null {
  for (const bridge of BRIDGES) {
    const dx = x - bridge.x;
    const dz = z - bridge.z;
    const along = dx * Math.sin(bridge.angle) + dz * Math.cos(bridge.angle);
    const across = dx * Math.cos(bridge.angle) - dz * Math.sin(bridge.angle);
    if (Math.abs(along) <= bridge.length / 2 + margin && Math.abs(across) <= bridge.width / 2 - 0.18 + margin) return bridge;
  }
  return null;
}

export function isOnBridge(x: number, z: number, margin = 0): boolean {
  return bridgeAt(x, z, margin) !== null;
}

// ---------------------------------------------------------------------------
// Biome blending and ground colours
// ---------------------------------------------------------------------------

export interface BiomePalette {
  base: number;
  light: number;
  dark: number;
  accent: number;
}

export const BIOME_PALETTES: Record<ZoneId, BiomePalette> = {
  // Lush grass around Emberwood Village.
  village: { base: 0x7fae58, light: 0x93bb63, dark: 0x67944a, accent: 0x8fb35f },
  // Dense forest floor in Whispering Woods.
  woods: { base: 0x46774a, light: 0x56874f, dark: 0x35643f, accent: 0x4f7a43 },
  // Rocky canyon earth in Ironridge Quarry.
  quarry: { base: 0x9b8f6d, light: 0xae9f79, dark: 0x857a5d, accent: 0x8a7c5e },
  // Dry grass and packed dirt around the Goblin Outpost.
  outpost: { base: 0x7a8555, light: 0x8b9262, dark: 0x66714a, accent: 0x8a8458 },
  // Muddy marshland in Murkwater Fen.
  fen: { base: 0x5c7862, light: 0x6b8871, dark: 0x4a6755, accent: 0x6a6a4f },
  // Scorched rock at Scorched Summit.
  summit: { base: 0x5d4c45, light: 0x6e5a4f, dark: 0x463833, accent: 0x4d3a33 },
  // Charred ashlands in the North-East Wilderness.
  wilderness: { base: 0x463a3e, light: 0x55464a, dark: 0x352b30, accent: 0x5f3a36 },
};

function hash2(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Normalised biome influence per zone at a world position. */
export function biomeWeightsAt(x: number, z: number): Record<ZoneId, number> {
  const weights = {} as Record<ZoneId, number>;
  let total = 0;
  for (let i = 0; i < ZONES.length; i++) {
    const zone = ZONES[i];
    const dx = x - zone.x;
    const dz = z - zone.z;
    const wobble = (noise2(x * 0.032 + i * 13.7, z * 0.032 - i * 7.3) - 0.5) * zone.radius * 0.55;
    const dist = Math.max(0, Math.hypot(dx, dz) + wobble);
    const sigma = zone.radius * 0.78;
    const weight = Math.exp(-((dist / sigma) * (dist / sigma))) + 0.0004;
    weights[zone.id] = weight;
    total += weight;
  }
  for (const zone of ZONES) weights[zone.id] /= total;
  return weights;
}

export function nearestBiomeAt(x: number, z: number): ZoneId {
  let best: ZoneId = 'village';
  let bestDist = Infinity;
  for (const zone of ZONES) {
    const d = Math.hypot(x - zone.x, z - zone.z) - zone.radius;
    if (d < bestDist) {
      bestDist = d;
      best = zone.id;
    }
  }
  return best;
}

function mixRgb(ar: number, ag: number, ab: number, br: number, bg: number, bb: number, t: number): [number, number, number] {
  return [ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t];
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

/**
 * Ground colour (packed 0xRRGGBB, sRGB) at any point on the continuous landmass.
 * Biomes blend organically, with muddy riverbanks and a rocky border rim.
 */
export function terrainColorHexAt(x: number, z: number): number {
  const weights = biomeWeightsAt(x, z);
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < ZONES.length; i++) {
    const zone = ZONES[i];
    const w = weights[zone.id];
    if (w < 0.0005) continue;
    const palette = BIOME_PALETTES[zone.id];
    const patch = noise2(x * 0.06 + i * 5.1, z * 0.06 - i * 3.7);
    const fine = noise2(x * 0.19 - i * 2.3, z * 0.19 + i * 4.9);
    const light = smoothstep(0.52, 0.82, patch * 0.65 + fine * 0.35);
    const dark = smoothstep(0.48, 0.18, patch * 0.6 + fine * 0.4);
    const accent = noise2(x * 0.028 + 11.3 + i, z * 0.028 - 4.1) > 0.66 ? 0.4 : 0;
    const mixLight = hexToRgb(palette.light);
    const mixDark = hexToRgb(palette.dark);
    const mixAccent = hexToRgb(palette.accent);
    const base = hexToRgb(palette.base);
    let c = mixRgb(base[0], base[1], base[2], mixLight[0], mixLight[1], mixLight[2], light * 0.75);
    c = mixRgb(c[0], c[1], c[2], mixDark[0], mixDark[1], mixDark[2], dark * 0.7);
    if (accent > 0) c = mixRgb(c[0], c[1], c[2], mixAccent[0], mixAccent[1], mixAccent[2], accent);
    r += c[0] * w;
    g += c[1] * w;
    b += c[2] * w;
  }

  // Muddy, sandy riverbank and pond shores.
  const waterEdge = distanceToWater(x, z);
  if (waterEdge < 4.2) {
    const bank = 1 - smoothstep(-0.4, 4.2, waterEdge);
    const biome = nearestBiomeAt(x, z);
    const mud = biome === 'fen' || biome === 'village' ? [92, 84, 60] : biome === 'summit' || biome === 'wilderness' ? [64, 54, 50] : [118, 104, 74];
    const c = mixRgb(r, g, b, mud[0], mud[1], mud[2], bank * 0.62);
    r = c[0];
    g = c[1];
    b = c[2];
  }

  // Layered shade variation so large fields never look flat: soft clumps,
  // medium grain and tiny light/dark flecks in every biome.
  const clump = 0.94 + noise2(x * 0.11 + 3.4, z * 0.11 - 7.8) * 0.14;
  r *= clump;
  g *= clump;
  b *= clump;
  const grain = (noise2(x * 0.5, z * 0.5) - 0.5) * 18;
  r += grain;
  g += grain;
  b += grain * 0.8;
  const fleck = noise2(x * 1.15 + 9.1, z * 1.15 - 2.7);
  if (fleck > 0.76) {
    r += 9;
    g += 10;
    b += 5;
  } else if (fleck < 0.24) {
    r -= 8;
    g -= 9;
    b -= 6;
  }

  // Rocky rim marks the edge of the 280 x 280 landmass.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > MAP_HALF - 12) {
    const rim = smoothstep(MAP_HALF - 12, MAP_HALF - 1, edge);
    const c = mixRgb(r, g, b, 58, 54, 48, rim * 0.85);
    r = c[0];
    g = c[1];
    b = c[2];
  }

  const ri = Math.max(0, Math.min(255, Math.round(r)));
  const gi = Math.max(0, Math.min(255, Math.round(g)));
  const bi = Math.max(0, Math.min(255, Math.round(b)));
  return (ri << 16) | (gi << 8) | bi;
}

export function terrainCssAt(x: number, z: number): string {
  const hex = terrainColorHexAt(x, z);
  return `rgb(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255})`;
}

export { MAP_HALF };
