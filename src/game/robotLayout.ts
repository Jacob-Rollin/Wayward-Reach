/**
 * The Iron Lattice robot world layout (280 x 280 units, x = 5000..5280, z = 5000..5280).
 * Exact coordinates locked to the Wayward Reach world blueprint.
 * One shared source for the 3D scene, config stations/spawns, Tiled robot map,
 * full-screen Robot World Map and corner Mini-Map.
 */

export interface RobotPoint {
  x: number;
  z: number;
}

export const ROBOT_BOUNDS = { minX: 5000, maxX: 5280, minZ: 5000, maxZ: 5280 } as const;
export const ROBOT_CENTER: RobotPoint = { x: 5140, z: 5140 };
export const ROBOT_HALF = 140;
export const ROBOT_ORIGIN: RobotPoint = { x: ROBOT_BOUNDS.minX, z: ROBOT_BOUNDS.minZ };

/** Scrapyard Sanctuary hub in the bottom-right corner, south-east of the river. */
export const ROBOT_HUB = { x: 5235, z: 5235, radius: 22 } as const;

// ---------------------------------------------------------------------------
// Single diagonal glowing Coolant River: (5155,5280) -> (5205,5215) -> (5280,5165).
// ---------------------------------------------------------------------------

const RIVER_CONTROL: RobotPoint[] = [
  { x: 5155, z: 5280 },
  { x: 5178, z: 5250 },
  { x: 5205, z: 5215 },
  { x: 5242, z: 5190 },
  { x: 5280, z: 5165 },
];

export const COOLANT_RIVER_HALF_WIDTH = 2.8;

function catmullRom(p0: RobotPoint, p1: RobotPoint, p2: RobotPoint, p3: RobotPoint, t: number): RobotPoint {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) };
}

function resample(points: RobotPoint[], spacing: number): RobotPoint[] {
  const out: RobotPoint[] = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (seg <= 0.0001) continue;
    let d = spacing - carry;
    while (d <= seg) {
      const k = d / seg;
      out.push({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
      d += spacing;
    }
    carry = seg - (d - spacing);
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.z - tail.z) > 0.2) out.push(last);
  return out;
}

function buildRiverSamples(): RobotPoint[] {
  const smooth: RobotPoint[] = [];
  const n = RIVER_CONTROL.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = RIVER_CONTROL[Math.max(0, i - 1)];
    const p1 = RIVER_CONTROL[i];
    const p2 = RIVER_CONTROL[i + 1];
    const p3 = RIVER_CONTROL[Math.min(n - 1, i + 2)];
    const steps = 10;
    for (let s = 0; s < steps; s++) smooth.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  smooth.push(RIVER_CONTROL[n - 1]);
  return resample(smooth, 2);
}

export const COOLANT_RIVER_SAMPLES: RobotPoint[] = buildRiverSamples();

export interface RobotBridge {
  id: 'north' | 'west';
  name: string;
  hubEnd: RobotPoint;
  mainlandEnd: RobotPoint;
  x: number;
  z: number;
  angle: number;
  length: number;
  width: number;
  railHeight: number;
}

function makeBridge(id: 'north' | 'west', name: string, hubEnd: RobotPoint, mainlandEnd: RobotPoint): RobotBridge {
  const dx = hubEnd.x - mainlandEnd.x;
  const dz = hubEnd.z - mainlandEnd.z;
  return {
    id,
    name,
    hubEnd,
    mainlandEnd,
    x: (hubEnd.x + mainlandEnd.x) / 2,
    z: (hubEnd.z + mainlandEnd.z) / 2,
    angle: Math.atan2(dx, dz),
    length: Math.hypot(dx, dz),
    width: 5.8,
    railHeight: 1.05,
  };
}

/** West Steel Bridge (5172..5188, 5235) and North Steel Bridge (5235, 5182..5198). */
export const COOLANT_BRIDGES: RobotBridge[] = [
  makeBridge('west', 'West Steel Bridge', { x: 5188, z: 5235 }, { x: 5172, z: 5235 }),
  makeBridge('north', 'North Steel Bridge', { x: 5235, z: 5198 }, { x: 5235, z: 5182 }),
];

export function robotRiverDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < COOLANT_RIVER_SAMPLES.length; i++) {
    const p = COOLANT_RIVER_SAMPLES[i];
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function robotInCoolantRiver(x: number, z: number): boolean {
  return robotRiverDistance(x, z) < COOLANT_RIVER_HALF_WIDTH;
}

export function robotOnBridge(x: number, z: number, margin = 0): boolean {
  for (const bridge of COOLANT_BRIDGES) {
    const dx = Math.sin(bridge.angle);
    const dz = Math.cos(bridge.angle);
    const rx = x - bridge.x;
    const rz = z - bridge.z;
    const along = rx * dx + rz * dz;
    const side = rx * dz - rz * dx;
    if (Math.abs(along) <= bridge.length / 2 + margin && Math.abs(side) <= bridge.width / 2 - 0.25) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Steel roads from the sanctuary across both bridges into the four biomes.
// ---------------------------------------------------------------------------

export interface RobotRoad {
  id: string;
  width: number;
  points: RobotPoint[];
}

export const ROBOT_ROADS: RobotRoad[] = [
  { id: 'sanctuary-west', width: 4.8, points: [{ x: 5214, z: 5235 }, { x: 5188, z: 5235 }] },
  {
    id: 'west-main',
    width: 4.8,
    points: [
      { x: 5172, z: 5235 },
      { x: 5156, z: 5232 },
      { x: 5140, z: 5224 },
      { x: 5122, z: 5218 },
    ],
  },
  {
    id: 'silicon-road',
    width: 4.4,
    points: [
      { x: 5122, z: 5218 },
      { x: 5098, z: 5222 },
      { x: 5080, z: 5212 },
      { x: 5065, z: 5220 },
    ],
  },
  {
    id: 'rust-road',
    width: 4.4,
    points: [
      { x: 5140, z: 5224 },
      { x: 5132, z: 5196 },
      { x: 5120, z: 5170 },
      { x: 5100, z: 5148 },
      { x: 5082, z: 5128 },
      { x: 5070, z: 5112 },
      { x: 5060, z: 5095 },
    ],
  },
  { id: 'sanctuary-north', width: 4.8, points: [{ x: 5235, z: 5214 }, { x: 5235, z: 5198 }] },
  {
    id: 'north-main',
    width: 4.8,
    points: [
      { x: 5235, z: 5182 },
      { x: 5235, z: 5164 },
      { x: 5234, z: 5148 },
    ],
  },
  {
    id: 'aether-road',
    width: 4.8,
    points: [
      { x: 5234, z: 5148 },
      { x: 5234, z: 5152 },
      { x: 5235, z: 5156 },
    ],
  },
  {
    id: 'citadel-road',
    width: 4.6,
    points: [
      { x: 5234, z: 5148 },
      { x: 5228, z: 5132 },
      { x: 5216, z: 5122 },
      { x: 5200, z: 5112 },
      { x: 5182, z: 5100 },
      { x: 5162, z: 5084 },
      { x: 5150, z: 5068 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Zones, elevated plateaus and landmarks.
// ---------------------------------------------------------------------------

export interface RobotZoneDef {
  id: 'silicon' | 'rust' | 'aether' | 'citadel';
  name: string;
  levelText: string;
  minLv: number;
  maxLv: number;
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export const ROBOT_ZONES: RobotZoneDef[] = [
  { id: 'silicon', name: 'Silicon Canyon', levelText: 'Lv 22–28', minLv: 22, maxLv: 28, x: 5087.5, z: 5215, rx: 67.5, rz: 50 },
  { id: 'rust', name: 'Rust Wastes', levelText: 'Lv 25–32', minLv: 25, maxLv: 32, x: 5087.5, z: 5105, rx: 67.5, rz: 50 },
  { id: 'aether', name: 'Aether Crystal Grove', levelText: 'Lv 28–36', minLv: 28, maxLv: 36, x: 5220, z: 5112.5, rx: 45, rz: 47.5 },
  { id: 'citadel', name: 'Reactor Citadel', levelText: 'Lv 38–50', minLv: 38, maxLv: 50, x: 5160, z: 5042, rx: 44, rz: 34 },
];

export interface RobotSpawnSeed {
  type: 'cyberHound' | 'shieldBot' | 'assaultMech' | 'laserDrone' | 'defenseTurret';
  home: RobotPoint;
  patrol: RobotPoint[];
  zone: 'robot';
  leash: number;
}

function patrolAround(home: RobotPoint, rx: number, rz: number): RobotPoint[] {
  return [
    { x: home.x + rx, z: home.z + rz * 0.3 },
    { x: home.x - rx * 0.8, z: home.z + rz },
    { x: home.x - rx, z: home.z - rz * 0.6 },
    { x: home.x + rx * 0.5, z: home.z - rz },
  ];
}

function spawn(type: RobotSpawnSeed['type'], x: number, z: number, rx: number, rz: number, leash: number): RobotSpawnSeed {
  const home = { x, z };
  return { type, home, patrol: patrolAround(home, rx, rz), zone: 'robot', leash };
}

export const ROBOT_SPAWNS: RobotSpawnSeed[] = [
  spawn('defenseTurret', 5050, 5238, 0.4, 0.4, 5),
  spawn('defenseTurret', 5092, 5248, 0.4, 0.4, 5),
  spawn('defenseTurret', 5128, 5220, 0.4, 0.4, 5),
  spawn('defenseTurret', 5040, 5200, 0.4, 0.4, 5),
  spawn('cyberHound', 5050, 5130, 4, 3, 9),
  spawn('cyberHound', 5088, 5120, 4, 3, 9),
  spawn('cyberHound', 5116, 5090, 4, 3, 9),
  spawn('cyberHound', 5098, 5066, 4, 3, 9),
  spawn('laserDrone', 5070, 5160, 3, 4, 9),
  spawn('laserDrone', 5120, 5150, 3, 4, 9),
  spawn('laserDrone', 5044, 5068, 4, 3, 9),
  spawn('laserDrone', 5040, 5040, 4, 3, 9),
  spawn('shieldBot', 5216, 5142, 3, 2.5, 9),
  spawn('shieldBot', 5250, 5112, 3, 3, 9),
  spawn('shieldBot', 5208, 5088, 3, 3, 9),
  spawn('shieldBot', 5234, 5152, 3, 2.5, 9),
  spawn('assaultMech', 5140, 5058, 3.5, 2.5, 10),
  spawn('assaultMech', 5164, 5042, 3.5, 2.5, 10),
  spawn('assaultMech', 5176, 5060, 3, 2.5, 10),
  spawn('assaultMech', 5134, 5032, 3, 2.5, 10),
];

export const ROBOT_LAYOUT = {
  bounds: ROBOT_BOUNDS,
  center: ROBOT_CENTER,
  hub: ROBOT_HUB,
  spawn: { x: 5235, z: 5244, yaw: Math.PI },
  returnPortal: { x: 5229.5, z: 5228, radius: 1.7 },
  cyberForge: { x: 5240.5, z: 5228, radius: 1.6 },
  bank: { x: 5248, z: 5238, radius: 1.3 },
  /** Unit K-9 "Kestrel" stands in Scrapyard Sanctuary between the Cyber-Forge and Return Rift Gate. */
  unitK9: { x: 5235, z: 5228, radius: 1.4 },
  techVendor: { x: 5235, z: 5228, radius: 1.4 },
  bountyBoard: { x: 5224, z: 5248, radius: 1.3 },
  trialObelisk: { x: 5216, z: 5238, radius: 1.4 },
  /** Derelict Bunker cave entrance and side-quest terminal. */
  bunker: { x: 5060, z: 5095, radius: 2.1 },
  /** Coolant Sub-Level landmark in Silicon Canyon. */
  coolantSubLevel: { x: 5065, z: 5220, radius: 2.4 },
  /** Core Vault landmark inside the Reactor Citadel. */
  coreVault: { x: 5175, z: 5028, radius: 2.6 },
  /** Stepped Aether Crystal Grove plateau reached by steel stairs. */
  aetherPlateau: {
    x: 5218,
    z: 5110,
    rx: 42,
    rz: 42,
    height: 0.5,
    stairs: { x: 5234, z: 5152, width: 7.5 },
  },
  /** Reactor Citadel elevated fortress reached by the wide armored ramp at (5150, 5065). */
  citadelFortress: {
    x: 5152,
    z: 5038,
    rx: 36,
    rz: 28,
    height: 0.8,
    ramp: { x: 5150, zBottom: 5072, zTop: 5050, width: 9 },
  },
  arcWarden: { x: 5225, z: 5105, radius: 11 },
  overlordPrime: { x: 5150, z: 5032, radius: 13 },
  titaniumNodes: [
    { x: 5038, z: 5252 },
    { x: 5068, z: 5258 },
    { x: 5112, z: 5192 },
    { x: 5138, z: 5246 },
  ],
  coalNodes: [
    { x: 5044, z: 5208 },
    { x: 5084, z: 5174 },
    { x: 5124, z: 5248 },
    { x: 5100, z: 5256 },
  ],
  aetherNodes: [
    { x: 5200, z: 5080 },
    { x: 5248, z: 5090 },
    { x: 5250, z: 5130 },
    { x: 5208, z: 5142 },
    { x: 5206, z: 5096 },
  ],
  coreNodes: [
    { x: 5166, z: 5052 },
    { x: 5188, z: 5044 },
    { x: 5134, z: 5046 },
    { x: 5128, z: 5024 },
  ],
  scrapPiles: [
    { x: 5048, z: 5108 },
    { x: 5080, z: 5140 },
    { x: 5118, z: 5124 },
    { x: 5128, z: 5074 },
    { x: 5068, z: 5060 },
    { x: 5038, z: 5084 },
  ],
  dataCaches: [
    { x: 5032, z: 5192 },
    { x: 5054, z: 5176 },
    { x: 5132, z: 5214 },
  ],
  surfaceReturn: { x: 0, z: -36, yaw: Math.PI },
};
