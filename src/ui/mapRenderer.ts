import {
  COBBLE_SPOKES,
  FACTION_BUILDINGS,
  MAP_HALF,
  PASTURE,
  PLAZA_RADIUS,
  ROADS,
  STATIONS,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  type RoadKind,
} from '../game/config';
import type { Game } from '../game/Game';
import {
  BRIDGES,
  RIVER_SAMPLES,
  WATER_BODIES,
  terrainColorHexAt,
} from '../world/terrain';

export interface MapPoint {
  x: number;
  y: number;
}

export type MapProject = (x: number, z: number) => MapPoint;

export interface MapSnapshot {
  player: { x: number; z: number; facing: number };
  cameraYaw: number;
  inWilderness: boolean;
  trees: Array<{ x: number; z: number; depleted: boolean }>;
  rocks: Array<{ x: number; z: number; depleted: boolean; oreTier: string }>;
  fish: Array<{ x: number; z: number; depleted: boolean }>;
  enemies: Array<{ x: number; z: number }>;
  bosses: Array<{ x: number; z: number }>;
  remotes: Array<{ x: number; z: number; inWilderness: boolean }>;
}

export const MAP_WATER_DEEP = '#143c4c';
export const MAP_WATER = '#1f586d';
export const MAP_WATER_LIGHT = '#3a8194';

const ROAD_TERRAIN: Record<RoadKind, { land: string; path: string }> = {
  trail: { land: '#5f824d', path: '#c9b286' },
  dirt: { land: '#93835f', path: '#d6bb88' },
  marsh: { land: '#557367', path: '#948c6e' },
  mountain: { land: '#7e7367', path: '#bbb09b' },
  cobble: { land: '#807b6c', path: '#b3ac9d' },
  ash: { land: '#514245', path: '#946a5d' },
};

const VILLAGE_ROOF: Record<string, string> = {
  forge: '#9a523c',
  tavern: '#a66b3e',
  store: '#567f58',
  bank: '#566f9f',
};

const FACTION_ROOF: Record<string, string> = {
  dwarfHall: '#8a846d',
  dwarfStore: '#748b97',
  treehouse: '#6f5132',
  tent: '#967152',
  slayerTent: '#704b5b',
  rangerShed: '#7e603b',
};

interface SampledRoad {
  kind: RoadKind;
  halfWidth: number;
  points: Array<{ x: number; z: number }>;
}

function sampleRoad(points: Array<[number, number]>, perSegment = 14): Array<{ x: number; z: number }> {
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

const ROAD_PATHS: SampledRoad[] = ROADS.map((road) => ({
  kind: road.kind,
  halfWidth: road.halfWidth,
  points: sampleRoad(road.points),
}));

const COBBLE_PATHS = COBBLE_SPOKES.map((points) => sampleRoad(points, 8));

const snapshotPool: MapSnapshot = {
  player: { x: 0, z: 0, facing: 0 },
  cameraYaw: 0,
  inWilderness: false,
  trees: [],
  rocks: [],
  fish: [],
  enemies: [],
  bosses: [],
  remotes: [],
};

/** Collects live map markers into one reused snapshot (zero per-frame allocations). */
export function collectMapSnapshot(game: Game): MapSnapshot {
  const world = game.world;
  const pos = game.playerPosition;
  const camera = game.cameraInfo;
  const dst = snapshotPool;
  dst.player.x = pos.x;
  dst.player.z = pos.z;
  dst.player.facing = game.playerFacing;
  dst.cameraYaw = camera.yaw;
  dst.inWilderness = game.inWilderness;

  const trees = dst.trees;
  trees.length = world.trees.length;
  for (let i = 0; i < trees.length; i++) {
    const node = world.trees[i];
    let entry = trees[i];
    if (!entry) trees[i] = entry = { x: 0, z: 0, depleted: false };
    entry.x = node.x;
    entry.z = node.z;
    entry.depleted = node.depleted;
  }
  const rocks = dst.rocks;
  rocks.length = world.rocks.length;
  for (let i = 0; i < rocks.length; i++) {
    const node = world.rocks[i];
    let entry = rocks[i];
    if (!entry) rocks[i] = entry = { x: 0, z: 0, depleted: false, oreTier: '' };
    entry.x = node.x;
    entry.z = node.z;
    entry.depleted = node.depleted;
    entry.oreTier = node.oreTier;
  }
  const fish = dst.fish;
  fish.length = world.fishingSpots.length;
  for (let i = 0; i < fish.length; i++) {
    const node = world.fishingSpots[i];
    let entry = fish[i];
    if (!entry) fish[i] = entry = { x: 0, z: 0, depleted: false };
    entry.x = node.x;
    entry.z = node.z;
    entry.depleted = node.depleted;
  }
  const enemies = dst.enemies;
  let enemyCount = 0;
  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    let entry = enemies[enemyCount];
    if (!entry) enemies[enemyCount] = entry = { x: 0, z: 0 };
    entry.x = enemy.root.position.x;
    entry.z = enemy.root.position.z;
    enemyCount++;
  }
  enemies.length = enemyCount;
  const bosses = dst.bosses;
  let bossCount = 0;
  for (const boss of world.bosses) {
    if (!boss.alive) continue;
    let entry = bosses[bossCount];
    if (!entry) bosses[bossCount] = entry = { x: 0, z: 0 };
    entry.x = boss.root.position.x;
    entry.z = boss.root.position.z;
    bossCount++;
  }
  bosses.length = bossCount;
  const remotes = dst.remotes;
  let remoteCount = 0;
  for (const remote of game.remoteSnapshots) {
    let entry = remotes[remoteCount];
    if (!entry) remotes[remoteCount] = entry = { x: 0, z: 0, inWilderness: false };
    entry.x = remote.x;
    entry.z = remote.z;
    entry.inWilderness = remote.inWilderness;
    remoteCount++;
  }
  remotes.length = remoteCount;
  return dst;
}

const LAND_CACHE_SIZE = 256;
let landCacheCanvas: HTMLCanvasElement | null = null;

/** Cached 256 x 256 biome-colour raster of the full continuous 280 x 280 landmass. */
function getLandCache(): HTMLCanvasElement | null {
  if (landCacheCanvas) return landCacheCanvas;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = LAND_CACHE_SIZE;
  canvas.height = LAND_CACHE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(LAND_CACHE_SIZE, LAND_CACHE_SIZE);
  const data = image.data;
  const span = MAP_HALF * 2;
  let offset = 0;
  for (let py = 0; py < LAND_CACHE_SIZE; py++) {
    const wz = -MAP_HALF + ((py + 0.5) / LAND_CACHE_SIZE) * span;
    for (let px = 0; px < LAND_CACHE_SIZE; px++) {
      const wx = -MAP_HALF + ((px + 0.5) / LAND_CACHE_SIZE) * span;
      const hex = terrainColorHexAt(wx, wz);
      data[offset] = (hex >> 16) & 255;
      data[offset + 1] = (hex >> 8) & 255;
      data[offset + 2] = hex & 255;
      data[offset + 3] = 255;
      offset += 4;
    }
  }
  ctx.putImageData(image, 0, 0);
  landCacheCanvas = canvas;
  return canvas;
}

let riverOuterPath: Array<{ x: number; z: number }> | null = null;
let riverWaterPath: Array<{ x: number; z: number }> | null = null;
let riverGlintPath: Array<{ x: number; z: number }> | null = null;

function buildRiverPath(expand: number): Array<{ x: number; z: number }> {
  const left: Array<{ x: number; z: number }> = [];
  const right: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < RIVER_SAMPLES.length; i++) {
    const point = RIVER_SAMPLES[i];
    const prev = RIVER_SAMPLES[Math.max(0, i - 1)];
    const next = RIVER_SAMPLES[Math.min(RIVER_SAMPLES.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;
    const w = Math.max(0.2, point.halfWidth + expand);
    left.push({ x: point.x + nx * w, z: point.z + nz * w });
    right.push({ x: point.x - nx * w, z: point.z - nz * w });
  }
  return [...left, ...right.reverse()];
}

function fillPolygon(ctx: CanvasRenderingContext2D, points: Array<{ x: number; z: number }>, fill: string, stroke?: string, lineWidth = 0.4): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    if (i === 0) ctx.moveTo(points[i].x, points[i].z);
    else ctx.lineTo(points[i].x, points[i].z);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawWaterBodies(ctx: CanvasRenderingContext2D): void {
  for (const body of WATER_BODIES) {
    ctx.beginPath();
    ctx.ellipse(body.x, body.z, body.rx + 1.3, body.rz + 1.3, body.rotation, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(86, 78, 56, 0.5)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(body.x, body.z, body.rx, body.rz, body.rotation, 0, Math.PI * 2);
    ctx.fillStyle = '#2a6f87';
    ctx.fill();
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(159, 224, 228, 0.42)';
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(body.x - body.rx * 0.12, body.z - body.rz * 0.12, body.rx * 0.46, body.rz * 0.36, body.rotation, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(127, 210, 223, 0.2)';
    ctx.fill();
  }
}

function drawBridges(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  for (const bridge of BRIDGES) {
    ctx.save();
    ctx.translate(bridge.x, bridge.z);
    ctx.rotate(-bridge.angle);
    const w = bridge.width;
    const l = bridge.length;
    ctx.fillStyle = 'rgba(10, 14, 12, 0.4)';
    ctx.fillRect(-w / 2 + 0.4, -l / 2 + 0.5, w, l);
    ctx.fillStyle = '#a27b4d';
    ctx.fillRect(-w / 2, -l / 2, w, l);
    ctx.strokeStyle = '#3c2a18';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(-w / 2, -l / 2, w, l);
    // Plank seams across the deck.
    ctx.strokeStyle = 'rgba(60, 40, 22, 0.55)';
    ctx.lineWidth = 0.24;
    const planks = Math.max(3, Math.round(l / 1.6));
    for (let i = 1; i < planks; i++) {
      const py = -l / 2 + (i / planks) * l;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 0.25, py);
      ctx.lineTo(w / 2 - 0.25, py);
      ctx.stroke();
    }
    // Side rails and end posts.
    ctx.fillStyle = '#6f5333';
    ctx.fillRect(-w / 2 + 0.1, -l / 2, 0.55, l);
    ctx.fillRect(w / 2 - 0.65, -l / 2, 0.55, l);
    ctx.fillStyle = '#c49a62';
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * (w / 2 - 0.38), end * (l / 2 - 0.2), 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 0.28;
        ctx.strokeStyle = '#33230f';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawRiver(ctx: CanvasRenderingContext2D): void {
  if (!riverOuterPath || !riverWaterPath || !riverGlintPath) {
    riverOuterPath = buildRiverPath(2.0);
    riverWaterPath = buildRiverPath(0);
    riverGlintPath = buildRiverPath(-2.1);
  }
  const outer = riverOuterPath;
  const water = riverWaterPath;
  const glint = riverGlintPath;
  ctx.save();
  fillPolygon(ctx, outer, 'rgba(86, 78, 56, 0.5)');
  fillPolygon(ctx, water, '#2a6f87', 'rgba(170, 228, 232, 0.4)', 0.42);
  fillPolygon(ctx, glint, 'rgba(127, 210, 223, 0.2)');
  ctx.restore();
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function strokePolyline(ctx: CanvasRenderingContext2D, points: Array<{ x: number; z: number }>): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (i === 0) ctx.moveTo(point.x, point.z);
    else ctx.lineTo(point.x, point.z);
  }
}

function drawBuilding(ctx: CanvasRenderingContext2D, x: number, z: number, radius: number, rotation: number, color: string): void {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(rotation);
  const w = radius * 1.86;
  const d = radius * 1.46;
  roundedRectPath(ctx, -w / 2 + 0.35, -d / 2 + 0.45, w, d, radius * 0.3);
  ctx.fillStyle = 'rgba(8, 14, 12, 0.34)';
  ctx.fill();
  roundedRectPath(ctx, -w / 2, -d / 2, w, d, radius * 0.3);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 0.42;
  ctx.strokeStyle = '#251b12';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.32, 0);
  ctx.lineTo(w * 0.32, 0);
  ctx.strokeStyle = 'rgba(255, 235, 190, 0.5)';
  ctx.lineWidth = 0.32;
  ctx.stroke();
  ctx.restore();
}

/** Draws the continuous landmass, river, lakes, roads, footbridges and building footprints in world units. */
export function drawMapTerrain(ctx: CanvasRenderingContext2D, mode: 'radar' | 'world'): void {
  // Continuous 280 x 280 landmass with organically blended biomes.
  const land = getLandCache();
  if (land) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(land, -MAP_HALF, -MAP_HALF, MAP_HALF * 2, MAP_HALF * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = '#5d7d4c';
    ctx.fillRect(-MAP_HALF, -MAP_HALF, MAP_HALF * 2, MAP_HALF * 2);
  }

  // Winding river and small fishing lakes / ponds.
  drawRiver(ctx);
  drawWaterBodies(ctx);

  // Road land corridors first so every path sits cleanly on top at junctions.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of ROAD_PATHS) {
    const colors = ROAD_TERRAIN[road.kind];
    const corridor = (road.halfWidth + 1.8) * 2;
    strokePolyline(ctx, road.points);
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = corridor + 0.9;
    ctx.strokeStyle = 'rgba(22, 32, 24, 0.5)';
    ctx.stroke();
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = corridor;
    ctx.strokeStyle = colors.land;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Road paths and bridges over the water channels.
  for (const road of ROAD_PATHS) {
    const colors = ROAD_TERRAIN[road.kind];
    const pathWidth = (road.kind === 'mountain' ? 1.7 : road.kind === 'marsh' ? 1.55 : road.kind === 'trail' ? 1.75 : road.kind === 'ash' ? 1.85 : 2.05) * 2;
    strokePolyline(ctx, road.points);
    ctx.lineWidth = pathWidth + 0.7;
    ctx.strokeStyle = 'rgba(32, 24, 16, 0.5)';
    ctx.stroke();
    ctx.lineWidth = pathWidth;
    ctx.strokeStyle = colors.path;
    ctx.stroke();
  }
  // Footbridges sit on top of the river where roads cross it.
  drawBridges(ctx);

  // Cobblestone village spokes.
  for (const points of COBBLE_PATHS) {
    strokePolyline(ctx, points);
    ctx.lineWidth = 3.3;
    ctx.strokeStyle = 'rgba(42, 34, 24, 0.46)';
    ctx.stroke();
    ctx.lineWidth = 2.7;
    ctx.strokeStyle = ROAD_TERRAIN.cobble.path;
    ctx.stroke();
  }
  ctx.restore();

  // Cobblestone plaza (matches the single flat runtime disc).
  const plaza = ctx.createRadialGradient(
    VILLAGE_CENTER.x,
    VILLAGE_CENTER.z,
    0,
    VILLAGE_CENTER.x,
    VILLAGE_CENTER.z,
    PLAZA_RADIUS,
  );
  plaza.addColorStop(0, '#aaa394');
  plaza.addColorStop(0.72, '#9a9588');
  plaza.addColorStop(1, '#7f7a6d');
  ctx.beginPath();
  ctx.arc(VILLAGE_CENTER.x, VILLAGE_CENTER.z, PLAZA_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = plaza;
  ctx.fill();
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = 'rgba(42, 34, 24, 0.48)';
  ctx.stroke();

  // Fenced Livestock Pasture meadow in the central clearing.
  ctx.save();
  ctx.fillStyle = '#7fa65b';
  ctx.fillRect(PASTURE.x - PASTURE.halfW, PASTURE.z - PASTURE.halfD, PASTURE.halfW * 2, PASTURE.halfD * 2);
  ctx.fillStyle = 'rgba(215, 183, 92, 0.35)';
  ctx.beginPath();
  ctx.ellipse(PASTURE.x - 3, PASTURE.z + 1.5, PASTURE.halfW * 0.42, PASTURE.halfD * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9b879';
  ctx.lineWidth = 0.7;
  ctx.strokeRect(PASTURE.x - PASTURE.halfW, PASTURE.z - PASTURE.halfD, PASTURE.halfW * 2, PASTURE.halfD * 2);
  // Open gate on the south fence.
  const gateZ = PASTURE.z + PASTURE.halfD;
  ctx.strokeStyle = '#7fa65b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PASTURE.x - 2.15, gateZ);
  ctx.lineTo(PASTURE.x + 2.15, gateZ);
  ctx.stroke();
  ctx.fillStyle = '#b8915a';
  for (const side of [-1, 1]) {
    ctx.fillRect(PASTURE.x + side * 2.15 - 0.55, gateZ - 0.6, 1.1, 1.2);
  }
  // Tiny hay bales and shelter inside the pasture.
  ctx.fillStyle = '#d0ad54';
  ctx.fillRect(PASTURE.x - PASTURE.halfW + 1.1, PASTURE.z - PASTURE.halfD + 1.0, 1.6, 1.2);
  ctx.fillRect(PASTURE.x + PASTURE.halfW - 3.4, PASTURE.z - PASTURE.halfD + 1.0, 1.6, 1.2);
  ctx.fillStyle = '#8a6a3f';
  ctx.fillRect(PASTURE.x - 3.6, PASTURE.z - PASTURE.halfD + 1.2, 2.2, 1.8);
  ctx.restore();

  // Weathered stone ruins around the Prayer Altar at the northern crossroads.
  const altarStation = STATIONS.find((station) => station.id === 'altar');
  if (altarStation) {
    ctx.save();
    ctx.fillStyle = '#9d9788';
    ctx.strokeStyle = '#59544b';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.arc(altarStation.x, altarStation.z, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6f6a60';
    for (const [ox, oz] of [[-2.35, -2.05], [2.35, -2.05], [-2.35, 2.05], [2.35, 2.05]] as Array<[number, number]>) {
      ctx.fillRect(altarStation.x + ox - 0.45, altarStation.z + oz - 0.45, 0.9, 0.9);
    }
    ctx.fillStyle = '#f2cf6a';
    ctx.beginPath();
    ctx.arc(altarStation.x, altarStation.z, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Building footprints.
  for (const building of VILLAGE_BUILDINGS) {
    drawBuilding(ctx, building.x, building.z, building.radius, building.rotation, VILLAGE_ROOF[building.id] ?? '#8a6b4a');
  }
  for (const building of FACTION_BUILDINGS) {
    drawBuilding(
      ctx,
      building.x,
      building.z,
      building.radius,
      building.rotation,
      FACTION_ROOF[building.kind] ?? (building.faction === 'dwarf' ? '#8a846d' : '#7e603b'),
    );
  }
}

function drawDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  fill: string,
  stroke = '#0d1914',
  lineWidth = 1.4,
): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.rect(-radius * 0.72, -radius * 0.72, radius * 1.44, radius * 1.44);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#0d1914';
  ctx.stroke();
  ctx.restore();
}

function passesCull(p: MapPoint, cull?: { x: number; y: number; r: number }): boolean {
  if (!cull) return true;
  const dx = p.x - cull.x;
  const dy = p.y - cull.y;
  return dx * dx + dy * dy <= cull.r * cull.r;
}

type MapIconKind = 'anvil' | 'flame' | 'coin' | 'chest' | 'bow' | 'fish' | 'skull' | 'star';

function stationIconFor(id: string): MapIconKind {
  switch (id) {
    case 'anvil':
    case 'dwarf_anvil':
      return 'anvil';
    case 'furnace':
    case 'smelter':
    case 'hearth':
    case 'alchemy':
    case 'campfire':
    case 'campfire_dwarf':
    case 'campfire_ranger':
      return 'flame';
    case 'store':
    case 'quartermaster':
      return 'coin';
    case 'bank':
    case 'bank_dwarf':
      return 'chest';
    case 'fletching':
      return 'bow';
    case 'slayer':
      return 'skull';
    default:
      return 'star';
  }
}

function drawAnvilGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#d7e0e6';
  ctx.strokeStyle = '#17110b';
  ctx.lineWidth = Math.max(1, r * 0.13);
  ctx.beginPath();
  ctx.moveTo(-0.64 * r, -0.4 * r);
  ctx.lineTo(0.46 * r, -0.4 * r);
  ctx.lineTo(0.7 * r, -0.24 * r);
  ctx.lineTo(0.42 * r, -0.12 * r);
  ctx.lineTo(0.24 * r, -0.12 * r);
  ctx.lineTo(0.2 * r, 0.1 * r);
  ctx.lineTo(0.44 * r, 0.24 * r);
  ctx.lineTo(0.48 * r, 0.42 * r);
  ctx.lineTo(-0.48 * r, 0.42 * r);
  ctx.lineTo(-0.44 * r, 0.24 * r);
  ctx.lineTo(-0.2 * r, 0.1 * r);
  ctx.lineTo(-0.24 * r, -0.12 * r);
  ctx.lineTo(-0.44 * r, -0.12 * r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawFlameGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.strokeStyle = '#2a1608';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.fillStyle = '#ff8f34';
  ctx.beginPath();
  ctx.moveTo(0, -0.66 * r);
  ctx.bezierCurveTo(0.12 * r, -0.34 * r, 0.56 * r, -0.12 * r, 0.42 * r, 0.24 * r);
  ctx.bezierCurveTo(0.32 * r, 0.56 * r, -0.32 * r, 0.56 * r, -0.42 * r, 0.24 * r);
  ctx.bezierCurveTo(-0.54 * r, -0.06 * r, -0.12 * r, -0.18 * r, 0, -0.66 * r);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath();
  ctx.moveTo(0, -0.22 * r);
  ctx.bezierCurveTo(0.08 * r, -0.04 * r, 0.3 * r, 0.08 * r, 0.22 * r, 0.26 * r);
  ctx.bezierCurveTo(0.14 * r, 0.42 * r, -0.14 * r, 0.42 * r, -0.22 * r, 0.26 * r);
  ctx.bezierCurveTo(-0.28 * r, 0.08 * r, -0.04 * r, 0, 0, -0.22 * r);
  ctx.fill();
}

function drawCoinGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#ffd75e';
  ctx.strokeStyle = '#5d3c0c';
  ctx.lineWidth = Math.max(1, r * 0.13);
  ctx.beginPath();
  ctx.arc(0, 0, 0.56 * r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#b37a18';
  ctx.lineWidth = Math.max(0.9, r * 0.1);
  ctx.beginPath();
  ctx.arc(0, 0, 0.34 * r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fff3b8';
  ctx.beginPath();
  ctx.arc(-0.08 * r, -0.08 * r, 0.4 * r, Math.PI * 0.95, Math.PI * 1.55);
  ctx.stroke();
}

function drawChestGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.strokeStyle = '#2a1808';
  ctx.lineWidth = Math.max(1, r * 0.12);
  // Lid.
  ctx.fillStyle = '#c48647';
  ctx.beginPath();
  ctx.moveTo(-0.58 * r, -0.12 * r);
  ctx.lineTo(-0.58 * r, -0.34 * r);
  ctx.quadraticCurveTo(0, -0.62 * r, 0.58 * r, -0.34 * r);
  ctx.lineTo(0.58 * r, -0.12 * r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Body.
  ctx.fillStyle = '#9a612f';
  ctx.fillRect(-0.58 * r, -0.12 * r, 1.16 * r, 0.52 * r);
  ctx.strokeRect(-0.58 * r, -0.12 * r, 1.16 * r, 0.52 * r);
  // Gold bands and lock.
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(-0.46 * r, -0.12 * r, 0.14 * r, 0.52 * r);
  ctx.fillRect(0.32 * r, -0.12 * r, 0.14 * r, 0.52 * r);
  ctx.fillRect(-0.58 * r, -0.2 * r, 1.16 * r, 0.12 * r);
  ctx.strokeRect(-0.11 * r, -0.04 * r, 0.22 * r, 0.26 * r);
  ctx.fillStyle = '#4a2c10';
  ctx.fillRect(-0.035 * r, 0.04 * r, 0.07 * r, 0.12 * r);
}

function drawBowGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.strokeStyle = '#e2a45b';
  ctx.lineWidth = Math.max(1.4, r * 0.2);
  ctx.lineCap = 'round';
  const cy = 0;
  const cx = -0.18 * r;
  const rad = 0.52 * r;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, -1.02, 1.02);
  ctx.stroke();
  // String.
  const sx = cx + Math.cos(1.02) * rad;
  const sy = Math.sin(1.02) * rad;
  ctx.strokeStyle = '#f4ead0';
  ctx.lineWidth = Math.max(0.8, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(sx, -sy);
  ctx.lineTo(sx, sy);
  ctx.stroke();
  // Nocked arrow.
  ctx.strokeStyle = '#ffe29a';
  ctx.lineWidth = Math.max(1, r * 0.11);
  ctx.beginPath();
  ctx.moveTo(-0.52 * r, 0);
  ctx.lineTo(0.58 * r, 0);
  ctx.stroke();
  ctx.fillStyle = '#f7fbff';
  ctx.beginPath();
  ctx.moveTo(0.68 * r, 0);
  ctx.lineTo(0.44 * r, -0.15 * r);
  ctx.lineTo(0.44 * r, 0.15 * r);
  ctx.closePath();
  ctx.fill();
}

function drawFishGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#8fe8e0';
  ctx.strokeStyle = '#072a2c';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.ellipse(-0.12 * r, 0, 0.5 * r, 0.32 * r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.3 * r, 0);
  ctx.lineTo(0.66 * r, -0.3 * r);
  ctx.lineTo(0.66 * r, 0.3 * r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#072a2c';
  ctx.beginPath();
  ctx.arc(-0.3 * r, -0.07 * r, 0.075 * r, 0, Math.PI * 2);
  ctx.fill();
}

function drawSkullGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#ffe9cf';
  ctx.strokeStyle = '#2b0d10';
  ctx.lineWidth = Math.max(1, r * 0.11);
  ctx.beginPath();
  ctx.arc(0, -0.12 * r, 0.44 * r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe9cf';
  ctx.fillRect(-0.26 * r, 0.1 * r, 0.52 * r, 0.36 * r);
  ctx.strokeRect(-0.26 * r, 0.1 * r, 0.52 * r, 0.36 * r);
  ctx.fillStyle = '#2b0d10';
  ctx.beginPath();
  ctx.arc(-0.17 * r, -0.12 * r, 0.12 * r, 0, Math.PI * 2);
  ctx.arc(0.17 * r, -0.12 * r, 0.12 * r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0.02 * r);
  ctx.lineTo(-0.08 * r, 0.16 * r);
  ctx.lineTo(0.08 * r, 0.16 * r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2b0d10';
  ctx.lineWidth = Math.max(0.7, r * 0.075);
  ctx.beginPath();
  ctx.moveTo(-0.11 * r, 0.27 * r);
  ctx.lineTo(-0.11 * r, 0.44 * r);
  ctx.moveTo(0, 0.27 * r);
  ctx.lineTo(0, 0.44 * r);
  ctx.moveTo(0.11 * r, 0.27 * r);
  ctx.lineTo(0.11 * r, 0.44 * r);
  ctx.stroke();
}

function drawStarGlyph(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#ffe06a';
  ctx.strokeStyle = '#5d3c0c';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 0.62 * r : 0.28 * r;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(-0.12 * r, -0.16 * r, 0.08 * r, 0, Math.PI * 2);
  ctx.fill();
}

function drawIconGlyph(ctx: CanvasRenderingContext2D, r: number, icon: MapIconKind): void {
  switch (icon) {
    case 'anvil':
      drawAnvilGlyph(ctx, r);
      break;
    case 'flame':
      drawFlameGlyph(ctx, r);
      break;
    case 'coin':
      drawCoinGlyph(ctx, r);
      break;
    case 'chest':
      drawChestGlyph(ctx, r);
      break;
    case 'bow':
      drawBowGlyph(ctx, r);
      break;
    case 'fish':
      drawFishGlyph(ctx, r);
      break;
    case 'skull':
      drawSkullGlyph(ctx, r);
      break;
    case 'star':
      drawStarGlyph(ctx, r);
      break;
  }
}

/** RuneScape-style round map icon badge with a dark medallion and a readable glyph. */
function drawMapIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, icon: MapIconKind, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = icon === 'skull' ? '#34131a' : icon === 'fish' ? '#0d2c31' : '#20170f';
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.strokeStyle = icon === 'skull' ? '#ff8f82' : icon === 'fish' ? '#8fe8e0' : '#f2d086';
  ctx.stroke();
  // Subtle inner highlight rim.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(0.6, r * 0.06);
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
  ctx.stroke();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawIconGlyph(ctx, r, icon);
  ctx.restore();
}

/** Draws resource dots plus RuneScape-style icons for stations, fish, bosses and teammates. */
export function drawMapMarkers(
  ctx: CanvasRenderingContext2D,
  snapshot: MapSnapshot,
  project: MapProject,
  detail: 'radar' | 'world',
  cull?: { x: number; y: number; r: number },
): void {
  const treeRadius = detail === 'radar' ? 4.6 : 2.9;
  const rockRadius = detail === 'radar' ? 4.6 : 3.0;
  const outline = detail === 'radar' ? 1.8 : 1.4;

  // Trees: green dots (slightly smaller so the landmark icons stand out).
  for (const tree of snapshot.trees) {
    const p = project(tree.x, tree.z);
    if (!passesCull(p, cull)) continue;
    drawDot(ctx, p.x, p.y, treeRadius, tree.depleted ? 'rgba(111, 224, 124, 0.34)' : '#6fe07c', '#102b1a', outline);
  }

  // Ore veins: amber for copper/tin, blue for iron/mithril/runite.
  for (const rock of snapshot.rocks) {
    const p = project(rock.x, rock.z);
    if (!passesCull(p, cull)) continue;
    const blue = rock.oreTier === 'iron' || rock.oreTier === 'mithril' || rock.oreTier === 'runite';
    const color = rock.depleted ? (blue ? 'rgba(104, 190, 255, 0.34)' : 'rgba(255, 191, 92, 0.34)') : blue ? '#67c6ff' : '#ffb347';
    drawDot(ctx, p.x, p.y, rockRadius, color, '#14201d', outline);
  }

  // Fishing spots along the river and pond: fish badge icons.
  const fishIconRadius = detail === 'radar' ? 7.4 : 5.2;
  for (const fish of snapshot.fish) {
    const p = project(fish.x, fish.z);
    if (!passesCull(p, cull)) continue;
    drawMapIcon(ctx, p.x, p.y, fishIconRadius, 'fish', fish.depleted ? 0.42 : 1);
  }

  // Crafting stations, shops, banks, quest NPCs and the altar: distinct icons.
  const stationRadius = detail === 'radar' ? 9.4 : 6.3;
  for (const station of STATIONS) {
    const p = project(station.x, station.z);
    if (!passesCull(p, cull)) continue;
    drawMapIcon(ctx, p.x, p.y, stationRadius, stationIconFor(station.id));
  }

  // Enemies: small red dots.
  for (const enemy of snapshot.enemies) {
    const p = project(enemy.x, enemy.z);
    if (!passesCull(p, cull)) continue;
    drawDot(ctx, p.x, p.y, detail === 'radar' ? 4.1 : 2.6, '#ff6b5c', '#320d0d', outline);
  }

  // Bosses: skull icon with a red rim.
  const bossRadius = detail === 'radar' ? 11.2 : 8.0;
  for (const boss of snapshot.bosses) {
    const p = project(boss.x, boss.z);
    if (!passesCull(p, cull)) continue;
    drawMapIcon(ctx, p.x, p.y, bossRadius, 'skull');
  }

  // Co-op teammates: cyan dots with a red ring in the Wilderness.
  for (const remote of snapshot.remotes) {
    const p = project(remote.x, remote.z);
    if (!passesCull(p, cull)) continue;
    drawDot(ctx, p.x, p.y, detail === 'radar' ? 5.2 : 3.4, '#5ff0ff', '#072229', detail === 'radar' ? 2.0 : 1.5);
    ctx.beginPath();
    ctx.arc(p.x, p.y, detail === 'radar' ? 1.9 : 1.2, 0, Math.PI * 2);
    ctx.fillStyle = '#e8ffff';
    ctx.fill();
    if (remote.inWilderness) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, detail === 'radar' ? 8.6 : 5.8, 0, Math.PI * 2);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#ff6b6b';
      ctx.stroke();
    }
  }
}

/** Draws the local hero arrow. radarYaw is the camera orbit angle for the radar. */
export function drawPlayerArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  cameraYaw: number,
  inWilderness: boolean,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI - facing + cameraYaw);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = inWilderness ? 'rgba(255, 110, 90, 0.24)' : 'rgba(255, 222, 154, 0.24)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 7);
  ctx.lineTo(0, 3.6);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fillStyle = inWilderness ? '#ff8f7e' : '#fff4dc';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0d1a14';
  ctx.stroke();
  ctx.restore();
}

function drawSkullBadge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.08, 0, Math.PI * 2);
  ctx.fillStyle = '#3a1118';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = '#ff8175';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -size * 0.14, size * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe2c2';
  ctx.fill();
  ctx.fillStyle = '#ffe2c2';
  ctx.fillRect(-size * 0.27, size * 0.12, size * 0.54, size * 0.34);
  ctx.fillStyle = '#3a1118';
  ctx.beginPath();
  ctx.arc(-size * 0.19, -size * 0.12, size * 0.12, 0, Math.PI * 2);
  ctx.arc(size * 0.19, -size * 0.12, size * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, size * 0.02);
  ctx.lineTo(-size * 0.08, size * 0.17);
  ctx.lineTo(size * 0.08, size * 0.17);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3a1118';
  ctx.lineWidth = Math.max(0.55, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(-size * 0.11, size * 0.28);
  ctx.lineTo(-size * 0.11, size * 0.43);
  ctx.moveTo(0, size * 0.28);
  ctx.lineTo(0, size * 0.43);
  ctx.moveTo(size * 0.11, size * 0.28);
  ctx.lineTo(size * 0.11, size * 0.43);
  ctx.stroke();
  ctx.restore();
}

/** Red Wilderness ring and skull border in the north-east of the map. */
export function drawWildernessBorder(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  pxPerUnit: number,
  mode: 'radar' | 'world',
  cull?: { x: number; y: number; r: number },
): void {
  const center = project(WILDERNESS_CENTER.x, WILDERNESS_CENTER.z);
  const radius = WILDERNESS_RADIUS * pxPerUnit;
  if (cull && Math.hypot(center.x - cull.x, center.y - cull.y) > radius + cull.r + 12) return;

  ctx.save();
  if (mode === 'world') {
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190, 44, 54, 0.12)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.setLineDash(mode === 'radar' ? [5, 4] : [7, 5]);
  ctx.lineWidth = mode === 'radar' ? 2 : 2.2;
  ctx.strokeStyle = mode === 'radar' ? 'rgba(255, 116, 104, 0.9)' : '#ff7d70';
  ctx.stroke();
  ctx.setLineDash([]);
  const count = mode === 'world' ? 18 : 12;
  const badgeSize = mode === 'world' ? Math.max(5.5, Math.min(8, pxPerUnit * 4.2)) : 4.2;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    drawSkullBadge(ctx, center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius, badgeSize);
  }
  ctx.restore();
}

export interface WorldLabel {
  text: string;
  x: number;
  z: number;
  dx: number;
  dy: number;
  size: number;
  tone: 'region' | 'village' | 'camp' | 'wild';
}

/** Region and village labels for the full-screen world map. */
const label = (text: string, x: number, z: number, dx: number, dy: number, size: number, tone: WorldLabel['tone']): WorldLabel => ({
  text,
  x,
  z,
  dx,
  dy,
  size,
  tone,
});

export const WORLD_LABELS: WorldLabel[] = [
  label('Emberwood Village', 0, 64, 0, 36, 14, 'village'),
  label('Fishing Pond', -28, 108, -16, 18, 10.5, 'camp'),
  label('Whispering Woods', -92, 34, -4, -20, 13.5, 'region'),
  label('Sylvan Ranger Camp', -84, 20, -18, -23, 10.5, 'camp'),
  label('Ironridge Quarry', 102, 14, 2, -18, 13.5, 'region'),
  label('Highland Dwarf Outpost', 100, 46, 6, -4, 10.5, 'camp'),
  label('Goblin Outpost', -80, -62, 0, -26, 13.5, 'region'),
  label('Murkwater Fen', 86, 102, 18, 29, 13.5, 'region'),
  label('Scorched Summit', -38, -108, 0, -26, 13.5, 'region'),
  label('Ashlands Wilderness', 86, -96, -18, -8, 13, 'wild'),
  label('Livestock Pasture', 6, 2, 0, 6, 11, 'camp'),
  label('Prayer Altar', -8, -32.2, 0, -16, 10.5, 'camp'),
  label('Skill Guild Yard', 28, 70, 34, -10, 9.5, 'camp'),
];

const LABEL_COLORS: Record<WorldLabel['tone'], string> = {
  region: '#fff2d8',
  village: '#ffe2a0',
  camp: '#d9ead2',
  wild: '#ffc0b6',
};

/** Draws clear place labels in screen pixels over the full map. */
export function drawWorldLabels(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  fontScale: number,
  viewport: { width: number; height: number },
): void {
  for (const label of WORLD_LABELS) {
    const p = project(label.x, label.z);
    const x = p.x + label.dx * Math.max(0.8, fontScale);
    const y = p.y + label.dy * Math.max(0.8, fontScale);
    if (x < -120 || y < -40 || x > viewport.width + 120 || y > viewport.height + 40) continue;
    const size = Math.max(9, Math.round(label.size * fontScale));
    const weight = label.tone === 'camp' ? 700 : 800;
    const family = label.tone === 'camp' ? "'Avenir Next', 'Segoe UI', system-ui, sans-serif" : "'Palatino Linotype', 'Book Antiqua', Georgia, serif";
    ctx.save();
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3.2, size * 0.42);
    ctx.strokeStyle = 'rgba(8, 16, 13, 0.94)';
    ctx.strokeText(label.text, x, y);
    ctx.fillStyle = LABEL_COLORS[label.tone];
    ctx.fillText(label.text, x, y);
    ctx.restore();
  }
}

export { MAP_HALF };
