// Shared terrain model for the continuous 280 x 280 landmass.
// Used by the 3D world, collision, minimap and world map so all agree.
import { CatmullRomCurve3, Vector3 } from 'three';
import { FISHING_SPOTS, MAP_HALF, ROADS, ZONES, type FishingSpotDef, type RoadKind, type ZoneId } from '../game/config';

/** Maximum centreline spacing for river ribbons (dense CatmullRomCurve3 samples, <= 0.5 units). */
export const RIVER_SAMPLE_STEP = 0.5;

export interface RiverSample {
  x: number;
  z: number;
  halfWidth: number;
  branch: number;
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

export const RIVER_HALF_WIDTH = 2.15;
export const BRIDGE_WIDTH = 4.6;
/** Flat outer ocean plane height, below the -0.15 rivers/ponds so no ocean plane pokes through inland banks. */
export const OCEAN_Y = -0.35;
/** Outer border width that slopes from grass/sand down to the ocean. */
export const COAST_WIDTH = 10;
/** Bridge decks extend exactly 3.5 units beyond the river width onto the banks. */
export const BRIDGE_BANK_OVERHANG = 3.5;
export function bridgeLengthForRiverWidth(riverWidth: number): number {
  return riverWidth + BRIDGE_BANK_OVERHANG;
}

/**
 * Forking river delta: one glacial source near Scorched Summit (north-west)
 * splits around the lush central River Island. The west channel (West Bridge
 * to Whispering Woods, South Bridge to Emberwood) drains south-west into the
 * Harbor & Fishing Lake. The east channel wraps the island past the guild yard
 * and rejoins the south channel, which drains south-east into Murkwater Fen.
 * Road crossings automatically become wooden bridges.
 */
const RIVER_BRANCHES: Array<Array<[number, number]>> = [
  // West branch: forks at (-45,-35), runs past (-52,0) and (-48,45), crosses
  // South Bridge at (0,81) and drains into the South-West Fishing Lake (-65,118).
  [
    [-176.5, -176.5],
    [-173, -163],
    [-162, -147],
    [-146, -133],
    [-125, -135],
    [-104, -112],
    [-80, -78],
    [-58, -50],
    [-45, -35],
    [-52, -18],
    [-52, 0],
    [-51, 22],
    [-48, 45],
    [-40, 58],
    [-22, 70],
    [0, 81],
    [-10, 90],
    [-26, 99],
    [-46, 108],
    // Terminate cleanly inside the SW lake shoreline so the river spline never
    // runs beneath the open centre of the lake.
    [-53, 111],
  ],
  // East branch: pushed outward around Emberwood (x ~50) so every village
  // building keeps a wide dry buffer, then down to Murkwater Fen.
  [
    [-45, -35],
    [-20, -35],
    [8, -35],
    [32, -30],
    [38, -12],
    [46, 12],
    [51, 28],
    [49, 46],
    [43, 62],
    [34, 74],
    [25, 76],
    [32, 88],
    [48, 95],
    [68, 100],
    [88, 105],
    [108, 110],
    [126, 114],
    [143, 121],
    [157, 137],
    [170, 157],
    [176.5, 176.5],
  ],
  // Island south channel: widened north arc (~40-unit loop around plaza 0,45),
  // keeping clear of the central pasture and all village buildings.
  [
    [-51, 36],
    [-38, 25],
    [-22, 19],
    [-4, 18],
    [14, 18],
    [30, 17],
    [46, 15],
  ],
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

interface DenseRiverBranch {
  points: Array<[number, number]>;
  samples: Array<{ x: number; z: number }>;
}

/** Densely samples one river branch spline with spacing <= RIVER_SAMPLE_STEP (1.0 unit). */
function sampleRiverBranch(points: Array<[number, number]>): Array<{ x: number; z: number }> {
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5,
  );
  const length = curve.getLength();
  const divisions = Math.max(2, Math.ceil(length / RIVER_SAMPLE_STEP));
  return curve.getSpacedPoints(divisions).map((p) => ({ x: p.x, z: p.z }));
}

/** Closest point on a sampled polyline centreline. */
function nearestOnPolyline(
  x: number,
  z: number,
  samples: Array<{ x: number; z: number }>,
): { x: number; z: number } {
  let best = { x: samples[0].x, z: samples[0].z };
  let bestSq = Infinity;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    const px = a.x + vx * t;
    const pz = a.z + vz * t;
    const dsq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dsq < bestSq) {
      bestSq = dsq;
      best = { x: px, z: pz };
    }
  }
  return best;
}

export interface RiverJoinCap {
  x: number;
  z: number;
  outX: number;
  outZ: number;
  halfWidth: number;
}

let cachedRiverJoinCaps: RiverJoinCap[] = [];

function buildRiver(): RiverSample[] {
  // Densely sample the two main channels first so tributary endpoints can sit exactly
  // on the main river centerline instead of overshooting the opposite bank.
  const westPoints: Array<[number, number]> = RIVER_BRANCHES[0].map((p) => [p[0], p[1]]);
  const westSamples = sampleRiverBranch(westPoints);

  const eastRaw: Array<[number, number]> = RIVER_BRANCHES[1].map((p) => [p[0], p[1]]);
  const eastJoin = nearestOnPolyline(eastRaw[0][0], eastRaw[0][1], westSamples);
  eastRaw[0] = [eastJoin.x, eastJoin.z];
  const eastSamples = sampleRiverBranch(eastRaw);

  const islandRaw: Array<[number, number]> = RIVER_BRANCHES[2].map((p) => [p[0], p[1]]);
  const islandStart = nearestOnPolyline(islandRaw[0][0], islandRaw[0][1], westSamples);
  const lastIsland = islandRaw.length - 1;
  const islandEnd = nearestOnPolyline(islandRaw[lastIsland][0], islandRaw[lastIsland][1], eastSamples);
  islandRaw[0] = [islandStart.x, islandStart.z];
  islandRaw[lastIsland] = [islandEnd.x, islandEnd.z];
  const islandSamples = sampleRiverBranch(islandRaw);

  const branches: DenseRiverBranch[] = [
    { points: westPoints, samples: westSamples },
    { points: eastRaw, samples: eastSamples },
    { points: islandRaw, samples: islandSamples },
  ];
  const out: RiverSample[] = [];
  branches.forEach((branch, branchIndex) => {
    const count = branch.samples.length;
    for (let i = 0; i < count; i++) {
      const p = branch.samples[i];
      const t = count > 1 ? i / (count - 1) : 0;
      // Widen smoothly into river-mouth estuaries where the summit and fen
      // branches meet the outer ocean boundary, keeping mid-map bridges constant.
      let widthFactor = 1;
      if (branchIndex === 0 && t < 0.16) {
        const k = 1 - t / 0.16;
        widthFactor = 1 + k * k * 1.75;
      } else if (branchIndex === 1 && t > 0.84) {
        const k = (t - 0.84) / 0.16;
        widthFactor = 1 + k * k * 1.75;
      }
      // Smooth width variation 3.5-6.5 units total, widening cleanly at river mouths.
      const widthVar = 0.9 + 0.12 * Math.sin(i * 0.085 + branchIndex * 2.1);
      const halfWidth = Math.min(3.25, Math.max(1.75, RIVER_HALF_WIDTH * widthVar * widthFactor));
      out.push({ x: p.x, z: p.z, halfWidth, branch: branchIndex });
    }
  });

  // Rounded semicircular water caps at tributary junctions whose endpoint sits on another branch's centerline.
  cachedRiverJoinCaps = [];
  const addJoinCap = (branch: DenseRiverBranch, atStart: boolean, others: DenseRiverBranch[]): void => {
    const samples = branch.samples;
    const end = atStart ? samples[0] : samples[samples.length - 1];
    const near = others.some((other) => {
      const p = nearestOnPolyline(end.x, end.z, other.samples);
      return Math.hypot(p.x - end.x, p.z - end.z) <= 0.8;
    });
    if (!near) return;
    const nxt = atStart ? samples[1] : samples[samples.length - 2];
    let tx = (atStart ? end.x - nxt.x : end.x - nxt.x);
    let tz = (atStart ? end.z - nxt.z : end.z - nxt.z);
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    // Point outward beyond the branch endpoint so the cap rounds the junction end.
    cachedRiverJoinCaps.push({
      x: end.x,
      z: end.z,
      outX: atStart ? tx : tx,
      outZ: atStart ? tz : tz,
      halfWidth: RIVER_HALF_WIDTH,
    });
  };
  addJoinCap(branches[1], true, [branches[0]]);
  addJoinCap(branches[2], true, [branches[0]]);
  addJoinCap(branches[2], false, [branches[1]]);
  return out;
}

export const RIVER_SAMPLES: RiverSample[] = buildRiver();
export const RIVER_JOIN_CAPS: RiverJoinCap[] = cachedRiverJoinCaps;

/** The Harbor & Fishing Lake, glacial pond, fen lake, marsh pools and woodland ponds. */
const WATER_BODIES: WaterBody[] = [
  // Organic multi-lobed South-West Fishing Lake: main basin + mossy cove +
  // north/east lobes and a small pebble beach inlet. All union into distanceToWater/isWaterAt.
  { id: 'village-pond', x: -65, z: 118, rx: 26, rz: 26, rotation: 0 },
  { id: 'village-pond-west-cove', x: -84, z: 124, rx: 12, rz: 9.5, rotation: -0.42 },
  { id: 'village-pond-north-lobe', x: -57, z: 107, rx: 13, rz: 9, rotation: 0.38 },
  { id: 'village-pond-east-lobe', x: -45, z: 120, rx: 10.5, rz: 8.2, rotation: 0.18 },
  { id: 'village-pond-south-beach', x: -67, z: 136, rx: 12, rz: 6.2, rotation: -0.16 },
];
export { WATER_BODIES };

/** Signed distance to every river branch except the excluded one (Infinity when none). */
export function riverOtherBranchSignedDistance(x: number, z: number, excludeBranch: number): number {
  let best = Infinity;
  const samples = RIVER_SAMPLES;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (a.branch !== b.branch || a.branch === excludeBranch) continue;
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

/** Signed distance to the river edge (negative = in the water). */
export function riverSignedDistance(x: number, z: number): number {
  let best = Infinity;
  const samples = RIVER_SAMPLES;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    // Never join the end of one river branch to the start of another.
    if (a.branch !== b.branch) continue;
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

/**
 * Clean, flat overworld height: y = 0 across all land, -0.15 inside rivers
 * and ponds, and -0.35 at the outer ocean rim. River banks ease smoothly down
 * to the water bed so every bridge, fence and building sits completely level.
 */
export function terrainSurfaceY(x: number, z: number): number {
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > MAP_HALF - COAST_WIDTH) {
    return -0.35 * smoothstep(MAP_HALF - COAST_WIDTH, MAP_HALF, edge);
  }
  const d = distanceToWater(x, z);
  if (d >= 2.2) return 0;
  if (d <= 0.4) return -0.15;
  const t = (d - 0.4) / 1.8;
  const s = t * t * (3 - 2 * t);
  return -0.15 * (1 - s);
}

/** Shared ground snap used by every exterior environmental prop. */
export const getTerrainHeight = terrainSurfaceY;

export function inWaterAt(x: number, z: number, margin = 0): boolean {
  return distanceToWater(x, z) <= margin;
}

/**
 * Finds the nearest open-water point at least `minPastShore` units inside the
 * shoreline from a player standing at (x, z). Returns null unless the player is
 * within `anglingRange` units of water. Uses a short gradient walk on the signed
 * water distance so it works for rivers, lakes, ponds and docks without scans.
 */
export function nearestOpenWaterPoint(
  x: number,
  z: number,
  minPastShore = 2.5,
  anglingRange = 4.5,
): { x: number; z: number } | null {
  if (distanceToWater(x, z) > anglingRange) return null;
  let px = x;
  let pz = z;
  const eps = 0.2;
  let best = { x, z, d: distanceToWater(x, z) };
  for (let i = 0; i < 70; i++) {
    const d = distanceToWater(px, pz);
    if (d < best.d) best = { x: px, z: pz, d };
    if (d <= -minPastShore) return { x: px, z: pz };
    const gx = distanceToWater(px + eps, pz) - distanceToWater(px - eps, pz);
    const gz = distanceToWater(px, pz + eps) - distanceToWater(px, pz - eps);
    const len = Math.hypot(gx, gz);
    if (len < 1e-5) break;
    const step = 0.18;
    px -= (gx / len) * step;
    pz -= (gz / len) * step;
  }
  if (best.d <= -minPastShore) return { x: best.x, z: best.z };
  return null;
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

interface RoadRiverCrossing {
  roadId: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  branch: number;
}

/** Finds every point where a road centreline crosses a river centreline. */
function detectRoadRiverCrossings(): RoadRiverCrossing[] {
  const crossings: RoadRiverCrossing[] = [];
  for (const road of ROADS) {
    const dense = catmullRom(road.points, 24);
    for (let i = 0; i < dense.length - 1; i++) {
      const a = dense[i];
      const b = dense[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const segLen = Math.hypot(abx, abz);
      if (segLen < 1e-4) continue;
      for (let j = 0; j < RIVER_SAMPLES.length - 1; j++) {
        const ra = RIVER_SAMPLES[j];
        const rb = RIVER_SAMPLES[j + 1];
        if (ra.branch !== rb.branch) continue;
        const sax = rb.x - ra.x;
        const saz = rb.z - ra.z;
        const den = abx * saz - abz * sax;
        if (Math.abs(den) < 1e-8) continue;
        const qx = ra.x - a.x;
        const qz = ra.z - a.z;
        const t = (qx * saz - qz * sax) / den;
        const u = (qx * abz - qz * abx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = a.x + abx * t;
        const z = a.z + abz * t;
        // A curved road can clip the same river bend more than once; merge nearby hits.
        const existing = crossings.find((c) => c.roadId === road.id && Math.hypot(c.x - x, c.z - z) < 5.5);
        if (existing) {
          existing.x = (existing.x + x) / 2;
          existing.z = (existing.z + z) / 2;
        } else {
          crossings.push({ roadId: road.id, x, z, dirX: abx / segLen, dirZ: abz / segLen, branch: ra.branch });
        }
      }
    }
  }
  return crossings;
}

function bridgeIdFor(crossing: RoadRiverCrossing): string {
  if (crossing.roadId === 'south-road') return 'south-bridge';
  if (crossing.roadId === 'west-road') return 'west-bridge';
  if (crossing.roadId === 'east-road') return 'east-bridge';
  if (crossing.roadId === 'goblin-road') return 'goblin-bridge';
  if (crossing.roadId === 'north-road') {
    // Branch 2 is the south channel beside the village plaza; branch 1 is the
    // upper river beyond the island's north road.
    return crossing.branch === 1 || crossing.z < -10 ? 'north-island-bridge' : 'south-island-bridge';
  }
  return `${crossing.roadId}-bridge`;
}

/**
 * Automatically spans EVERY dirt-road crossing of a river channel. Each bridge
 * is width 6, follows the local road direction, is centred over the water and
 * extends far enough onto both banks to land on dry road. Walkability and the
 * water-collider override both read this same list (deck top y = 0.12).
 */
function buildRoadBridges(): BridgeDef[] {
  const used = new Set<string>();
  return detectRoadRiverCrossings().map((crossing) => {
    const baseId = bridgeIdFor(crossing);
    let dirX = crossing.dirX;
    let dirZ = crossing.dirZ;
    let dirLen = Math.hypot(dirX, dirZ) || 1;
    dirX /= dirLen;
    dirZ /= dirLen;
    // Both River Island bridges span the East-West channel straight North-South
    // so the decks line up flush with their dirt-road approaches.
    const northBridge = baseId === 'north-island-bridge';
    const islandBridge = northBridge || baseId === 'south-island-bridge';
    if (islandBridge) {
      dirX = 0;
      dirZ = 1;
    }
    // Measure the river band along the bridge axis and centre the deck on it.
    let tMin = 0;
    let tMax = 0;
    for (let t = 0; t >= -12; t -= 0.1) {
      if (riverSignedDistance(crossing.x + dirX * t, crossing.z + dirZ * t) > 0.25) break;
      tMin = t;
    }
    for (let t = 0; t <= 12; t += 0.1) {
      if (riverSignedDistance(crossing.x + dirX * t, crossing.z + dirZ * t) > 0.25) break;
      tMax = t;
    }
    const shift = (tMin + tMax) / 2;
    // Strictly riverWidth + 3.5 units: the measured water chord along the
    // bridge axis plus 1.75 units of bank rest at each end.
    const riverWidth = Math.max(tMax - tMin, RIVER_HALF_WIDTH * 2);
    const bridgeLength = northBridge ? riverWidth + 3.0 : bridgeLengthForRiverWidth(riverWidth);
    let id = baseId;
    let suffix = 2;
    while (used.has(id)) id = `${baseId}-${suffix++}`;
    used.add(id);
    return {
      id,
      roadId: crossing.roadId,
      x: Number((crossing.x + dirX * shift).toFixed(3)),
      z: Number((crossing.z + dirZ * shift).toFixed(3)),
      angle: Math.atan2(dirX, dirZ),
      length: Number(bridgeLength.toFixed(3)),
      width: BRIDGE_WIDTH,
    };
  });
}

/** Wooden bridges auto-detected at every road/river crossing (width 6, deck y = 0.12). */
export const BRIDGES: BridgeDef[] = buildRoadBridges();

export interface DockDef {
  id: string;
  x: number;
  z: number;
  angle: number;
  width: number;
  length: number;
}

/** Inland distance from the waterline to each pier's landward deck origin. */
export const DOCK_INLAND_OFFSET = 1.5;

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
    // Anchor the landward end 1.5 units inland on dry grass so piers never float.
    x: shoreX - inwardX * DOCK_INLAND_OFFSET + perpX * 1.35 * side,
    z: shoreZ - inwardZ * DOCK_INLAND_OFFSET + perpZ * 1.35 * side,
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
  return p ? [{ id: spot.id, x: p.x, z: p.z, angle: p.angle, width: 1.38, length: 6.7 }] : [];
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
  quarry: { base: 0x686d75, light: 0x8f949a, dark: 0x4c5058, accent: 0x7b8088 },
  // Dry grass and packed dirt around the Goblin Outpost.
  outpost: { base: 0x7a8555, light: 0x8b9262, dark: 0x66714a, accent: 0x8a8458 },
  // Muddy marshland in Murkwater Fen.
  fen: { base: 0x5c7862, light: 0x6b8871, dark: 0x4a6755, accent: 0x6a6a4f },
  // Scorched rock at Scorched Summit.
  summit: { base: 0x232427, light: 0x34353a, dark: 0x151618, accent: 0x3d3431 },
  // Charred ashlands in the North-East Wilderness.
  wilderness: { base: 0x463a3e, light: 0x55464a, dark: 0x352b30, accent: 0x5f3a36 },
  // Dark steel deck of The Iron Lattice robot world.
  robot: { base: 0x27323d, light: 0x33424f, dark: 0x1b242d, accent: 0x4f8ea3 },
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

  // Ironridge Quarry: exposed cracked grey slate and crushed gravel instead
  // of green grass, blending gently into the foothills around the pit.
  const quarryW = smoothstep(0.03, 0.24, weights.quarry);
  if (quarryW > 0.001) {
    const slatePatch = noise2(x * 0.13 + 7.2, z * 0.13 - 3.4);
    const gravel = noise2(x * 0.42 - 2.1, z * 0.42 + 8.6);
    const crack = Math.abs(noise2(x * 0.085 + 17.0, z * 0.085 - 9.0) - 0.5) < 0.055 ? 1 : 0;
    const base = mixRgb(102, 106, 112, 144, 147, 148, smoothstep(0.35, 0.78, slatePatch) * 0.8);
    const dust = mixRgb(base[0], base[1], base[2], 160, 150, 134, smoothstep(0.55, 0.86, gravel) * 0.35);
    const c = mixRgb(dust[0], dust[1], dust[2], 58, 61, 67, crack * 0.55);
    const applied = mixRgb(r, g, b, c[0], c[1], c[2], quarryW * 0.94);
    r = applied[0];
    g = applied[1];
    b = applied[2];
  }

  // Scorched Summit: dark volcanic ash-basalt stone.
  const summitW = smoothstep(0.12, 0.46, weights.summit);
  if (summitW > 0.001) {
    const ash = noise2(x * 0.16 + 4.2, z * 0.16 - 6.8);
    const ember = noise2(x * 0.31 + 9.1, z * 0.31 + 2.4) > 0.78 ? 1 : 0;
    const base = mixRgb(26, 27, 31, 56, 57, 62, smoothstep(0.3, 0.78, ash));
    const basalt = mixRgb(base[0], base[1], base[2], 94, 48, 24, ember * 0.22);
    const applied = mixRgb(r, g, b, basalt[0], basalt[1], basalt[2], summitW * 0.96);
    r = applied[0];
    g = applied[1];
    b = applied[2];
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

  // Natural outer coast: sandy/rocky shoreline around the rim, with dark
  // volcanic/ash cliffs lining the northern Scorched Summit & Ashlands edge.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > MAP_HALF - COAST_WIDTH) {
    const rim = smoothstep(MAP_HALF - COAST_WIDTH, MAP_HALF - 1, edge);
    const northCliff = z < -MAP_HALF + COAST_WIDTH + 2;
    const c = northCliff
      ? mixRgb(r, g, b, 66, 59, 58, rim * 0.9)
      : mixRgb(r, g, b, 198, 180, 142, rim * 0.88);
    r = c[0];
    g = c[1];
    b = c[2];
    if (!northCliff) {
      const wet = smoothstep(MAP_HALF - 4.2, MAP_HALF, edge);
      const w = mixRgb(r, g, b, 116, 104, 80, wet * 0.7);
      r = w[0];
      g = w[1];
      b = w[2];
    }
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
