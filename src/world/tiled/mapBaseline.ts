/**
 * Pure, browser-safe baselines for the Tiled maps (public/maps/*.json).
 *
 * Each baseline is a 2D tile grid computed from the live game layout (zones,
 * roads, water, buildings, stations, resources, spawns and dungeon shapes) so
 * the Tiled maps open pre-populated instead of on a blank grid. The runtime
 * Tiled loader (tiledRuntime.ts) also imports buildOverworldBaseline() to know
 * which tiles are authored edits versus the original procedural layout.
 */
import {
  BOSS_DEFS,
  ENEMY_SPAWNS,
  FACTION_BUILDINGS,
  FISHING_SPOTS,
  MAP_HALF,
  MAP_SEED,
  PASTURE,
  PLAZA_RADIUS,
  ROADS,
  SPAWN_POINTS,
  STATIONS,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  WILDERNESS_DITCH,
  ZONES,
  type BuildingDef,
  type FactionBuildingDef,
} from '../../game/config';
import { COBBLE_SPOKES } from '../../game/config';
import { DUNGEON_DEFS, dungeonUsesExitPortal, dungeonWalkable, type DungeonDef, type DungeonId } from '../../game/dungeons';
import { generateResourceLayout } from '../chunks/resourceLayout';
import {
  DOCKS,
  inWaterAt,
  isOnBridge,
  nearestBiomeAt,
} from '../terrain';
import {
  OVERWORLD_TILES,
  TILED_TILE_LAYERS,
  WORLD_UNITS_PER_TILE,
  type OreTileKind,
  type TiledTileLayer,
  type TreeTileKind,
} from './tileCatalog';
import { OVERWORLD_LABELS, ROBOT_WORLD_LABELS, type MapLabelSeed } from './mapLabels';
import {
  COOLANT_BRIDGES,
  COOLANT_RIVER_HALF_WIDTH,
  ROBOT_BOUNDS,
  ROBOT_HUB,
  ROBOT_LAYOUT,
  ROBOT_ROADS,
  ROBOT_SPAWNS,
  ROBOT_ZONES,
  robotRiverDistance,
} from '../../game/robotLayout';

export interface TiledObjectSeed {
  /** Station id, spawn/boss id or trigger name. */
  name: string;
  /** 'station' | 'enemy' | 'boss' | 'cow' | 'chicken' | 'dungeon_entrance' | 'dungeon_exit' | 'portal' */
  type: string;
  /** World coordinates (world units; overworld -140..140). */
  x: number;
  z: number;
  properties?: Record<string, string | number | boolean>;
}

export interface MapBaseline {
  /** File name without .json: overworld, robot_world or one of the seven dungeon maps. */
  id: string;
  title: string;
  width: number;
  height: number;
  /** World coordinates of the top-left map corner. */
  originX: number;
  originZ: number;
  /** World units per tile (2). */
  unitsPerTile: number;
  /** layers[ty][tx] = tile NAME or null. */
  layers: Record<TiledTileLayer, Array<Array<string | null>>>;
  objects: {
    stations: TiledObjectSeed[];
    spawns: TiledObjectSeed[];
    triggers: TiledObjectSeed[];
    /** Optional Labels object layer (map text labels editable in Tiled). */
    labels?: TiledObjectSeed[];
  };
}

/** Converts map label seeds into Tiled point objects (name = text, properties carry style). */
function labelObjectSeeds(labels: MapLabelSeed[]): TiledObjectSeed[] {
  return labels.map((entry) => ({
    name: entry.text,
    type: entry.tone,
    x: entry.x,
    z: entry.z,
    properties: {
      tone: entry.tone,
      size: entry.size,
      dx: entry.dx,
      dy: entry.dy,
      priority: entry.priority ?? 0,
      kind: entry.tone === 'region' || entry.tone === 'wild' ? 'region' : 'landmark',
    },
  }));
}

export type DungeonMapId =
  | 'dwarven_mine'
  | 'shadow_crypt'
  | 'goblin_warrens'
  | 'dragons_caldera'
  | 'derelict_bunker'
  | 'coolant_sublevel'
  | 'core_vault';

type Grid = Array<Array<string | null>>;

/** Station kinds that appear as workstation / NPC tiles on the Tiled structures layer. */
const NPC_TILE_OVERLAY: Record<string, string> = {
  quests: 'npc_quest',
  garrick: 'npc_quest',
  roland: 'npc_quest',
  maren: 'npc_quest',
  store: 'npc_vendor_general',
  mastery_vendor: 'npc_vendor_general',
  thrain: 'npc_vendor_dwarf',
  quartermaster: 'npc_vendor_dwarf',
  bank_dwarf: 'npc_vendor_dwarf',
  dwarf_provisioner: 'npc_vendor_dwarf',
  tech_vendor: 'npc_vendor_tech',
  slayer: 'npc_slayer',
  archivist: 'npc_archivist',
};

const STATION_TILE_OVERLAY: Record<string, string> = {
  campfire: 'campfire_cook',
  campfire_dwarf: 'campfire_cook',
  campfire_ranger: 'campfire_cook',
  furnace: 'workstation_furnace',
  anvil: 'workstation_anvil',
  hearth: 'workstation_cooking_range',
  alchemy: 'workstation_alchemy_table',
  fletching: 'workstation_fletching_bench',
  smelter: 'workstation_smelter',
  dwarf_anvil: 'workstation_dwarf_anvil',
  rift_gate: 'rift_portal',
  altar: 'prayer_altar',
  trial_obelisk: 'trial_obelisk',
  bounty: 'bounty_board',
  robot_trial_obelisk: 'trial_obelisk',
  robot_bounty_board: 'bounty_board',
};

/** Specific enemy marker tile per overworld / dungeon enemy kind. */
const ENEMY_SPAWN_TILE: Record<string, string> = {
  spider: 'spawn_spider',
  rockCrab: 'spawn_rock_crab',
  goblinScout: 'spawn_goblin',
  goblinBrute: 'spawn_goblin',
  skeleton: 'spawn_skeleton',
  darkKnight: 'spawn_dark_knight',
  watchtowerSkeleton: 'spawn_watchtower_skeleton',
  ironridgeGolem: 'spawn_ironridge_golem',
  scoutDrone: 'spawn_drone',
  dormantMech: 'spawn_mech',
  cyberHound: 'spawn_cyber_hound',
  shieldBot: 'spawn_shield_bot',
  assaultMech: 'spawn_mech',
  eliteAssaultMech: 'spawn_mech',
  laserDrone: 'spawn_drone',
  defenseTurret: 'spawn_enemy',
};

/** Specific boss marker tile per boss id. */
const BOSS_SPAWN_TILE: Record<string, string> = {
  mossGiant: 'boss_moss_giant',
  stoneGolem: 'boss_stone_golem',
  goblinWarlord: 'boss_goblin_warlord',
  swampLich: 'boss_swamp_lich',
  emberDragon: 'boss_ember_dragon',
  chaosTitan: 'boss_chaos_titan',
  arcWarden: 'boss_arc_warden',
  overlordPrime: 'boss_overlord_prime',
  prototypeHarvester: 'boss_prototype_harvester',
  rogueTurretCore: 'boss_rogue_turret_core',
};

function emptyGrid(width: number, height: number): Grid {
  return Array.from({ length: height }, () => new Array<string | null>(width).fill(null));
}

function emptyLayers(width: number, height: number): Record<TiledTileLayer, Grid> {
  return {
    ground: emptyGrid(width, height),
    water: emptyGrid(width, height),
    roads: emptyGrid(width, height),
    structures: emptyGrid(width, height),
    resources: emptyGrid(width, height),
  };
}

interface Frame {
  width: number;
  height: number;
  originX: number;
  originZ: number;
  unitsPerTile: number;
}

function tileCenterX(frame: Frame, tx: number): number {
  return frame.originX + (tx + 0.5) * frame.unitsPerTile;
}

function tileCenterZ(frame: Frame, ty: number): number {
  return frame.originZ + (ty + 0.5) * frame.unitsPerTile;
}

function tileIndexAt(frame: Frame, worldX: number, worldZ: number): { tx: number; ty: number } {
  return {
    tx: Math.floor((worldX - frame.originX) / frame.unitsPerTile),
    ty: Math.floor((worldZ - frame.originZ) / frame.unitsPerTile),
  };
}

function inBounds(frame: Frame, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < frame.width && ty < frame.height;
}

// ---------------------------------------------------------------------------
// Overworld
// ---------------------------------------------------------------------------

/** World position inside a (possibly rotated) building footprint. */
function inBuildingFootprint(def: BuildingDef | FactionBuildingDef, wx: number, wz: number, grow = 0.25): boolean {
  const dx = wx - def.x;
  const dz = wz - def.z;
  const cos = Math.cos(def.rotation);
  const sin = Math.sin(def.rotation);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  if (def.width && def.depth) {
    return Math.abs(lx) <= def.width / 2 + grow && Math.abs(lz) <= def.depth / 2 + grow;
  }
  return lx * lx + lz * lz <= (def.radius + grow) * (def.radius + grow);
}

function buildingTileForVillage(id: BuildingDef['id']): string {
  switch (id) {
    case 'bank': return 'bank_hall';
    case 'forge': return 'blacksmith';
    case 'tavern': return 'tavern';
    case 'store': return 'general_store';
  }
}

function buildingTileForFaction(def: FactionBuildingDef): string | null {
  if (def.kind === 'rangerShed') return 'fletching_lodge';
  if (def.kind === 'dwarfHall' || def.kind === 'dwarfBank' || def.kind === 'dwarfProvision' || def.kind === 'dwarfWorkshop') return 'dwarf_forge';
  return null;
}

/** Minimum distance from a point to a polyline (used for road / cobble spokes). */
function distanceToPolyline(x: number, z: number, points: Array<[number, number]>): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const lengthSq = vx * vx + vz * vz || 1;
    let t = ((x - ax) * vx + (z - az) * vz) / lengthSq;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
    if (d < best) best = d;
  }
  return best;
}

/**
 * Spiral snap helper. Finds the nearest free cell to (tx, ty) where `validator`
 * is true. Ties are broken deterministically (smallest radius, then row order).
 */
function findFreeCell(
  frame: Frame,
  tx: number,
  ty: number,
  fits: (x: number, y: number) => boolean,
  maxRadius = 8,
): { tx: number; ty: number } | null {
  if (inBounds(frame, tx, ty) && fits(tx, ty)) return { tx, ty };
  for (let radius = 1; radius <= maxRadius; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (!inBounds(frame, nx, ny)) continue;
        if (fits(nx, ny)) return { tx: nx, ty: ny };
      }
    }
  }
  return null;
}

let overworldBaselineCache: MapBaseline | null = null;

/** Memoised: the generator and the runtime delta check share the same grid. */
export function buildOverworldBaseline(): MapBaseline {
  if (overworldBaselineCache) return overworldBaselineCache;
  const frame: Frame = {
    width: OVERWORLD_TILES,
    height: OVERWORLD_TILES,
    originX: -MAP_HALF,
    originZ: -MAP_HALF,
    unitsPerTile: WORLD_UNITS_PER_TILE,
  };
  const layers = emptyLayers(frame.width, frame.height);
  const { ground, water, roads, structures, resources } = layers;

  // ---- Ground, water, roads ------------------------------------------------
  const roadMasks = ROADS.map((road) => {
    const points: Array<[number, number]> = [];
    for (let i = 0; i < road.points.length - 1; i++) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        points.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
    }
    points.push([road.points[road.points.length - 1][0], road.points[road.points.length - 1][1]]);
    return { road, points };
  });

  // Precompute dock tiles: the tile at the dock centre plus neighbours along
  // the dock axis (docks are only ~4 units long, so centre sampling can miss).
  const dockTiles = new Set<string>();
  for (const dock of DOCKS) {
    for (const offset of [-2.6, -1.3, 0, 1.3, 2.6]) {
      const wx = dock.x + Math.cos(dock.angle) * offset;
      const wz = dock.z - Math.sin(dock.angle) * offset;
      const { tx, ty } = tileIndexAt(frame, wx, wz);
      if (inBounds(frame, tx, ty)) dockTiles.add(`${tx},${ty}`);
    }
  }

  for (let ty = 0; ty < frame.height; ty++) {
    for (let tx = 0; tx < frame.width; tx++) {
      const wx = tileCenterX(frame, tx);
      const wz = tileCenterZ(frame, ty);
      const wet = inWaterAt(wx, wz, 0.5);
      const bridge = isOnBridge(wx, wz, 0.6);
      const dock = dockTiles.has(`${tx},${ty}`);
      const zone = nearestBiomeAt(wx, wz);

      // Ground classification.
      let groundTile = 'grass';
      if (wet && !bridge && !dock) groundTile = 'river_valley';
      else if (zone === 'fen') groundTile = 'marsh';
      else if (zone === 'summit' || zone === 'wilderness') groundTile = 'volcanic_rock';
      else if (zone === 'quarry') groundTile = 'highland_rock';
      ground[ty][tx] = groundTile;

      if (wet) water[ty][tx] = 'river_water';

      let roadTile: string | null = null;
      if (bridge) roadTile = 'bridge';
      else if (dock) roadTile = 'dock';
      else if (Math.hypot(wx - VILLAGE_CENTER.x, wz - VILLAGE_CENTER.z) <= PLAZA_RADIUS + 0.6) {
        // The single circular cobble plaza dominates its whole disc; dirt roads
        // tuck underneath it at runtime instead of cutting through the map tile.
        roadTile = 'cobble_plaza';
      } else {
        for (const mask of roadMasks) {
          if (distanceToPolyline(wx, wz, mask.points) <= mask.road.halfWidth + 0.9) {
            roadTile = 'dirt_road';
            break;
          }
        }
        if (!roadTile) {
          for (const spoke of COBBLE_SPOKES) {
            if (distanceToPolyline(wx, wz, spoke as Array<[number, number]>) <= 1.9) {
              roadTile = 'cobble_plaza';
              break;
            }
          }
        }
      }
      roads[ty][tx] = roadTile;
    }
  }

  // ---- Structures: buildings, altar, dungeon entrances -----------------------
  for (const def of VILLAGE_BUILDINGS) {
    const tile = buildingTileForVillage(def.id);
    for (let ty = 0; ty < frame.height; ty++) {
      for (let tx = 0; tx < frame.width; tx++) {
        if (inBuildingFootprint(def, tileCenterX(frame, tx), tileCenterZ(frame, ty))) structures[ty][tx] = tile;
      }
    }
  }
  for (const def of FACTION_BUILDINGS) {
    const tile = buildingTileForFaction(def);
    if (!tile) continue;
    for (let ty = 0; ty < frame.height; ty++) {
      for (let tx = 0; tx < frame.width; tx++) {
        if (inBuildingFootprint(def, tileCenterX(frame, tx), tileCenterZ(frame, ty))) structures[ty][tx] = tile;
      }
    }
  }
  // Prayer altar ruins (north crossroad).
  const altar = STATIONS.find((station) => station.id === 'altar');
  if (altar) {
    for (let ty = 0; ty < frame.height; ty++) {
      for (let tx = 0; tx < frame.width; tx++) {
        if (Math.hypot(tileCenterX(frame, tx) - altar.x, tileCenterZ(frame, ty) - altar.z) <= 3.2) {
          structures[ty][tx] = 'prayer_altar';
        }
      }
    }
  }
  // Dungeon cave mouths / portals on the overworld.
  for (const def of DUNGEON_DEFS) {
    if (def.world === 'robot') continue;
    const { tx, ty } = tileIndexAt(frame, def.entrance.x, def.entrance.z);
    if (inBounds(frame, tx, ty)) structures[ty][tx] = 'dungeon_entrance';
  }

  // Player spawn pad in Emberwood plaza.
  {
    const firstSpawn = SPAWN_POINTS[0];
    const { tx, ty } = tileIndexAt(frame, firstSpawn.x, firstSpawn.z);
    if (inBounds(frame, tx, ty)) structures[ty][tx] = 'player_spawn';
  }

  // Live overworld resource layout + target cells. New cliffs, the ditch and
  // overlays never take a cell that holds a physical tree or ore rock, so every
  // resource keeps its exact live-world position in the Tiled map.
  const layout = generateResourceLayout(MAP_SEED);
  const resourceTargetCells = new Set<string>();
  for (const entry of [...layout.trees, ...layout.rocks]) {
    const { tx, ty } = tileIndexAt(frame, entry.x, entry.z);
    resourceTargetCells.add(`${tx},${ty}`);
  }

  // Fenced Livestock Pasture on the central River Island.
  // The perimeter uses fence (FN) tiles; two south tiles stay open as wooden_gate.
  // Fence and gate cells never overwrite roads, water or existing structures.
  {
    const minX = PASTURE.x - PASTURE.halfW;
    const maxX = PASTURE.x + PASTURE.halfW;
    const minZ = PASTURE.z - PASTURE.halfD;
    const maxZ = PASTURE.z + PASTURE.halfD;
    const txMin = Math.ceil((minX - frame.originX) / frame.unitsPerTile - 0.5);
    const txMax = Math.floor((maxX - frame.originX) / frame.unitsPerTile - 0.5);
    const tyMin = Math.ceil((minZ - frame.originZ) / frame.unitsPerTile - 0.5);
    const tyMax = Math.floor((maxZ - frame.originZ) / frame.unitsPerTile - 0.5);
    const gateHalf = 2.15;
    const gateMinX = PASTURE.x - gateHalf;
    const gateMaxX = PASTURE.x + gateHalf;
    const perimeter = new Set<string>();
    for (let tx = txMin; tx <= txMax; tx += 1) {
      perimeter.add(`${tx},${tyMin}`);
      perimeter.add(`${tx},${tyMax}`);
    }
    for (let ty = tyMin; ty <= tyMax; ty += 1) {
      perimeter.add(`${txMin},${ty}`);
      perimeter.add(`${txMax},${ty}`);
    }
    for (const key of perimeter) {
      const [tx, ty] = key.split(',').map(Number);
      if (!inBounds(frame, tx, ty)) continue;
      if (resourceTargetCells.has(`${tx},${ty}`)) continue;
      if (water[ty][tx] !== null || roads[ty][tx] !== null || structures[ty][tx] !== null) continue;
      const cx = tileCenterX(frame, tx);
      const isGate = ty === tyMax && cx >= gateMinX && cx <= gateMaxX;
      structures[ty][tx] = isGate ? 'wooden_gate' : 'fence';
    }
  }

  // North-East Wilderness ditch (PvP boundary). Road cells stay open as crossings.
  {
    const ditchPoints: Array<[number, number]> = WILDERNESS_DITCH.map(([x, z]) => [x, z]);
    for (let ty = 0; ty < frame.height; ty += 1) {
      for (let tx = 0; tx < frame.width; tx += 1) {
        if (water[ty][tx] !== null || roads[ty][tx] !== null || structures[ty][tx] !== null) continue;
        if (resourceTargetCells.has(`${tx},${ty}`)) continue;
        const wx = tileCenterX(frame, tx);
        const wz = tileCenterZ(frame, ty);
        if (distanceToPolyline(wx, wz, ditchPoints) <= 1.45) structures[ty][tx] = 'wilderness_ditch';
      }
    }
  }

  // Stepped cliff plateaus: two cliff_wall rings each around Ironridge Quarry
  // and Scorched Summit. Road approaches, water, buildings and stations stay open.
  {
    const roadClear = (wx: number, wz: number, pad: number): boolean =>
      roadMasks.every((mask) => distanceToPolyline(wx, wz, mask.points) > pad);
    const sites = [
      { zoneId: 'quarry', radii: [21, 29] },
      { zoneId: 'summit', radii: [21, 28] },
    ];
    for (const site of sites) {
      const zone = ZONES.find((entry) => entry.id === site.zoneId);
      if (!zone) continue;
      for (let ty = 0; ty < frame.height; ty += 1) {
        for (let tx = 0; tx < frame.width; tx += 1) {
          if (water[ty][tx] !== null || roads[ty][tx] !== null || structures[ty][tx] !== null) continue;
          if (resourceTargetCells.has(`${tx},${ty}`)) continue;
          const wx = tileCenterX(frame, tx);
          const wz = tileCenterZ(frame, ty);
          const d = Math.hypot(wx - zone.x, wz - zone.z);
          if (!site.radii.some((radius) => Math.abs(d - radius) <= 1.15)) continue;
          if (!roadClear(wx, wz, 4.2)) continue;
          if (VILLAGE_BUILDINGS.some((def) => inBuildingFootprint(def, wx, wz, 3))) continue;
          if (FACTION_BUILDINGS.some((def) => inBuildingFootprint(def, wx, wz, 3))) continue;
          if (
            STATIONS.some(
              (station) =>
                Math.abs(station.x) <= MAP_HALF &&
                Math.abs(station.z) <= MAP_HALF &&
                Math.hypot(wx - station.x, wz - station.z) <= Math.max(station.radius, 1) + 3.2,
            )
          ) {
            continue;
          }
          if (DUNGEON_DEFS.some((def) => def.world !== 'robot' && Math.hypot(wx - def.entrance.x, wz - def.entrance.z) <= 4.5)) continue;
          structures[ty][tx] = 'cliff_wall';
        }
      }
    }
  }

  // Station overlays: named NPC markers first, then workstation tiles so every
  // furnace, anvil, cooking range, alchemy table, fletching bench, smelter and
  // Dwarven anvil is visible on the structures layer.
  const paintStationOverlay = (overlay: Record<string, string>): void => {
    for (const station of STATIONS) {
      const tile = overlay[station.id];
      if (!tile) continue;
      if (Math.abs(station.x) > MAP_HALF || Math.abs(station.z) > MAP_HALF) continue;
      const { tx, ty } = tileIndexAt(frame, station.x, station.z);
      if (!inBounds(frame, tx, ty)) continue;
      if (resourceTargetCells.has(`${tx},${ty}`)) continue;
      structures[ty][tx] = tile;
    }
  };
  paintStationOverlay(NPC_TILE_OVERLAY);
  paintStationOverlay(STATION_TILE_OVERLAY);

  // ---- Resources & spawns ---------------------------------------------------
  const occupied: boolean[][] = [];
  for (let ty = 0; ty < frame.height; ty++) occupied.push(new Array<boolean>(frame.width).fill(false));
  const isWaterBlocked = (tx: number, ty: number): boolean =>
    water[ty][tx] !== null && !(roads[ty][tx] === 'bridge' || roads[ty][tx] === 'dock');
  const isLandCellFree = (tx: number, ty: number): boolean =>
    !occupied[ty][tx] && structures[ty][tx] === null && !isWaterBlocked(tx, ty);
  const isAnyCellFree = (tx: number, ty: number): boolean => !occupied[ty][tx] && structures[ty][tx] === null;

  const place = (wx: number, wz: number, tile: string, fits: (tx: number, ty: number) => boolean): boolean => {
    const { tx, ty } = tileIndexAt(frame, wx, wz);
    const cell = findFreeCell(frame, Math.max(0, Math.min(frame.width - 1, tx)), Math.max(0, Math.min(frame.height - 1, ty)), fits);
    if (!cell) return false;
    resources[cell.ty][cell.tx] = tile;
    occupied[cell.ty][cell.tx] = true;
    return true;
  };

  for (const tree of layout.trees) {
    const kind = tree.kind as TreeTileKind;
    place(tree.x, tree.z, `tree_${kind}`, isLandCellFree);
  }
  for (const rock of layout.rocks) {
    const ore = (rock.oreTier ?? 'copper') as OreTileKind;
    place(rock.x, rock.z, `ore_${ore}`, isLandCellFree);
  }
  for (const spot of FISHING_SPOTS) {
    place(spot.x, spot.z, 'fishing_spot', isAnyCellFree);
  }

  const spawns: TiledObjectSeed[] = [];

  // Livestock markers inside the fenced pasture (world coordinates).
  const cowSpots: Array<[number, number]> = [
    [-15, 6], [-10, 6], [-5, 6], [-15, 10], [-10, 10], [-5, 10],
  ];
  const chickenSpots: Array<[number, number]> = [
    [-17, 4], [-13, 4], [-8, 4], [-3, 4], [-17, 12], [-13, 12], [-8, 12], [-3, 12],
  ];
  for (const [wx, wz] of cowSpots) {
    if (place(wx, wz, 'spawn_cow', isLandCellFree)) {
      spawns.push({ name: 'spawn_cow', type: 'cow', x: wx, z: wz, properties: { kind: 'cow' } });
    }
  }
  for (const [wx, wz] of chickenSpots) {
    if (place(wx, wz, 'spawn_chicken', isLandCellFree)) {
      spawns.push({
        name: 'spawn_chicken',
        type: 'chicken',
        x: wx,
        z: wz,
        properties: { kind: 'chicken' },
      });
    }
  }

  // Enemy spawns: only overworld spawns, each with its specific enemy marker tile.
  ENEMY_SPAWNS.forEach((spawn, index) => {
    if (Math.abs(spawn.home.x) > MAP_HALF || Math.abs(spawn.home.z) > MAP_HALF) return;
    const tile = ENEMY_SPAWN_TILE[spawn.type] ?? 'spawn_enemy';
    place(spawn.home.x, spawn.home.z, tile, isAnyCellFree);
    spawns.push({
      name: `enemy_${index}_${spawn.type}`,
      type: 'enemy',
      x: spawn.home.x,
      z: spawn.home.z,
      properties: { kind: 'enemy', type: spawn.type, index, zone: spawn.zone },
    });
  });

  // Overworld bosses only (dungeon bosses live in their own maps).
  const overworldBosses = BOSS_DEFS.filter((boss) => Math.abs(boss.x) <= MAP_HALF && Math.abs(boss.z) <= MAP_HALF);
  for (const boss of overworldBosses) {
    const tile = BOSS_SPAWN_TILE[boss.id] ?? 'spawn_boss';
    place(boss.x, boss.z, tile, isAnyCellFree);
    spawns.push({
      name: boss.id,
      type: 'boss',
      x: boss.x,
      z: boss.z,
      properties: { kind: 'boss', id: boss.id, zone: boss.zone },
    });
  }

  // ---- Object layers --------------------------------------------------------
  const stations: TiledObjectSeed[] = STATIONS.filter(
    (station) => Math.abs(station.x) <= MAP_HALF && Math.abs(station.z) <= MAP_HALF,
  ).map((station) => ({
    name: station.id,
    type: 'station',
    x: station.x,
    z: station.z,
    properties: {
      id: station.id,
      tab: station.tab,
      space: 'overworld',
    },
  }));

  const triggers: TiledObjectSeed[] = DUNGEON_DEFS.filter((def) => def.world !== 'robot').flatMap((def) => [
    {
      name: def.entranceStation,
      type: 'dungeon_entrance',
      x: def.entrance.x,
      z: def.entrance.z,
      properties: { kind: 'dungeon_entrance', dungeon: def.id },
    },
    {
      name: def.exitStation,
      type: 'dungeon_exit',
      x: def.returnPos.x,
      z: def.returnPos.z,
      properties: { kind: 'dungeon_exit', dungeon: def.id },
    },
  ]);

  overworldBaselineCache = {
    id: 'overworld',
    title: 'Wayward Reach — Overworld',
    width: frame.width,
    height: frame.height,
    originX: frame.originX,
    originZ: frame.originZ,
    unitsPerTile: frame.unitsPerTile,
    layers,
    objects: { stations, spawns, triggers, labels: labelObjectSeeds(OVERWORLD_LABELS) },
  };
  return overworldBaselineCache;
}

// ---------------------------------------------------------------------------
// Dungeons
// ---------------------------------------------------------------------------

const DUNGEON_MAP_DEFS: Record<
  DungeonMapId,
  { dungeonId: DungeonId; title: string; floor: string; entryTile?: string }
> = {
  dwarven_mine: { dungeonId: 'dwarvenDeepMine', title: 'Wayward Reach — Dwarven Deep Mine', floor: 'highland_rock' },
  shadow_crypt: { dungeonId: 'shadowCrypt', title: 'Wayward Reach — Shadow Crypt', floor: 'highland_rock' },
  goblin_warrens: { dungeonId: 'goblinWarrens', title: 'Wayward Reach — Goblin Warrens', floor: 'marsh' },
  dragons_caldera: { dungeonId: 'dragonsCaldera', title: 'Wayward Reach — Dragon\'s Caldera', floor: 'volcanic_rock' },
  derelict_bunker: { dungeonId: 'robotBunker', title: 'Wayward Reach — Derelict Bunker', floor: 'tech_floor', entryTile: 'ladder_down' },
  coolant_sublevel: { dungeonId: 'robotCoolant', title: 'Wayward Reach — Coolant Sub-Level', floor: 'tech_floor', entryTile: 'stairs_down' },
  core_vault: { dungeonId: 'robotCoreVault', title: 'Wayward Reach — Core Vault', floor: 'tech_floor' },
};

function clampTiles(value: number): number {
  return Math.max(50, Math.min(100, Math.ceil(value / WORLD_UNITS_PER_TILE)));
}

export function buildDungeonBaseline(id: DungeonMapId): MapBaseline {
  const info = DUNGEON_MAP_DEFS[id];
  const def: DungeonDef = DUNGEON_DEFS.find((entry) => entry.id === info.dungeonId)!;
  const spanX = def.bounds.maxX - def.bounds.minX;
  const spanZ = def.bounds.maxZ - def.bounds.minZ;
  const width = clampTiles(spanX);
  const height = clampTiles(spanZ);
  const centerX = (def.bounds.minX + def.bounds.maxX) / 2;
  const centerZ = (def.bounds.minZ + def.bounds.maxZ) / 2;
  const frame: Frame = {
    width,
    height,
    originX: centerX - (width * WORLD_UNITS_PER_TILE) / 2,
    originZ: centerZ - (height * WORLD_UNITS_PER_TILE) / 2,
    unitsPerTile: WORLD_UNITS_PER_TILE,
  };
  const layers = emptyLayers(width, height);
  const { ground, water, roads, structures, resources } = layers;

  // Walkable floor vs solid rock walls.
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const wx = tileCenterX(frame, tx);
      const wz = tileCenterZ(frame, ty);
      if (dungeonWalkable(def, wx, wz, 0)) {
        ground[ty][tx] = info.floor;
      } else {
        structures[ty][tx] = 'dungeon_wall';
      }
    }
  }

  // Lava pools replace rim walls with cooled volcanic rock (non-walkable only).
  for (const feature of def.mapFeatures) {
    if (feature.kind !== 'lava' || !feature.r) continue;
    const fx = def.originX + feature.x;
    const fz = feature.z;
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        if (dungeonWalkable(def, tileCenterX(frame, tx), tileCenterZ(frame, ty), 0)) continue;
        if (Math.hypot(tileCenterX(frame, tx) - fx, tileCenterZ(frame, ty) - fz) <= feature.r) {
          ground[ty][tx] = 'volcanic_rock';
          structures[ty][tx] = null;
        }
      }
    }
  }

  // Bridge feature (Dragon's Caldera obsidian bridge over the magma).
  for (const feature of def.mapFeatures) {
    if (feature.kind !== 'bridge' || !feature.r) continue;
    const fx = def.originX + feature.x;
    const fz = feature.z;
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        if (Math.hypot(tileCenterX(frame, tx) - fx, tileCenterZ(frame, ty) - fz) <= feature.r + 1.4) {
          roads[ty][tx] = 'bridge';
          structures[ty][tx] = null;
          if (ground[ty][tx] === null) ground[ty][tx] = info.floor;
        }
      }
    }
  }

  // Entry stairs/ladder, exit ladder or exit portal, plus feature props.
  const paintTile = (grid: Grid, wx: number, wz: number, tile: string): { tx: number; ty: number } | null => {
    const { tx, ty } = tileIndexAt(frame, wx, wz);
    if (!inBounds(frame, tx, ty)) return null;
    grid[ty][tx] = tile;
    return { tx, ty };
  };
  for (const feature of def.mapFeatures) {
    if (feature.kind === 'entry') {
      if (info.entryTile) paintTile(structures, def.originX + feature.x, feature.z, info.entryTile);
      else paintTile(ground, def.originX + feature.x, feature.z, 'stairs_ramp');
    } else if (feature.kind === 'stair') {
      paintTile(structures, def.originX + feature.x, feature.z, 'stairs_up');
    } else if (feature.kind === 'chest') {
      paintTile(structures, def.originX + feature.x, feature.z, 'chest_loot');
    } else if (feature.kind === 'relic') {
      paintTile(structures, def.originX + feature.x, feature.z, 'prayer_altar');
    } else if (feature.kind === 'vein') {
      paintTile(resources, def.originX + feature.x, feature.z, def.id === 'robotBunker' ? 'ore_titanium' : 'ore_mithril');
    } else if (feature.kind === 'plasma_vein') {
      paintTile(resources, def.originX + feature.x, feature.z, 'plasma_crystal');
    } else if (feature.kind === 'core_vein') {
      paintTile(resources, def.originX + feature.x, feature.z, 'ore_overclocked_core');
    }
  }
  paintTile(structures, def.exit.x, def.exit.z, dungeonUsesExitPortal(def) ? 'portal_pad' : 'exit_ladder');

  // Spawns: specific enemy marker tiles from the live ENEMY_SPAWNS inside this
  // dungeon, plus the dedicated boss marker tile.
  const spawns: TiledObjectSeed[] = [];
  ENEMY_SPAWNS.forEach((spawn, index) => {
    if (
      spawn.home.x < def.bounds.minX ||
      spawn.home.x > def.bounds.maxX ||
      spawn.home.z < def.bounds.minZ ||
      spawn.home.z > def.bounds.maxZ
    ) {
      return;
    }
    const tile = ENEMY_SPAWN_TILE[spawn.type] ?? 'spawn_enemy';
    paintTile(resources, spawn.home.x, spawn.home.z, tile);
    spawns.push({
      name: `enemy_${index}_${spawn.type}`,
      type: 'enemy',
      x: spawn.home.x,
      z: spawn.home.z,
      properties: { kind: 'enemy', type: spawn.type, index, zone: spawn.zone, dungeon: def.id },
    });
  });
  const bossFeature = def.mapFeatures.find((feature) => feature.kind === 'boss');
  let bossWorld: { x: number; z: number } | null = null;
  if (bossFeature) bossWorld = { x: def.originX + bossFeature.x, z: bossFeature.z };
  if (bossWorld) {
    const bossTile = BOSS_SPAWN_TILE[def.bossId ?? ''] ?? 'spawn_boss';
    const bossCell = paintTile(resources, bossWorld.x, bossWorld.z, bossTile);
    if (bossCell) {
      spawns.push({
        name: def.bossId ?? `${id}_boss`,
        type: 'boss',
        x: tileCenterX(frame, bossCell.tx),
        z: tileCenterZ(frame, bossCell.ty),
        properties: {
          kind: 'boss',
          id: def.bossId ?? '',
          dungeon: def.id,
          ...(id === 'dragons_caldera' ? { coOpRaid: true } : {}),
        },
      });
    }
  }

  // Stations inside this dungeon slice (exit ladder/portal, caches, ore veins, relics).
  const stations: TiledObjectSeed[] = STATIONS.filter(
    (station) =>
      station.x >= def.bounds.minX &&
      station.x <= def.bounds.maxX &&
      station.z >= def.bounds.minZ &&
      station.z <= def.bounds.maxZ,
  ).map((station) => ({
    name: station.id,
    type: 'station',
    x: station.x,
    z: station.z,
    properties: { id: station.id, tab: station.tab, dungeon: def.id, space: 'dungeon' },
  }));

  const triggers: TiledObjectSeed[] = [
    {
      name: def.entranceStation,
      type: 'dungeon_entrance',
      x: def.entry.x,
      z: def.entry.z,
      properties: { kind: 'dungeon_entrance', dungeon: def.id, station: def.entranceStation },
    },
    {
      name: def.exitStation,
      type: 'dungeon_exit',
      x: def.exit.x,
      z: def.exit.z,
      properties: { kind: 'dungeon_exit', dungeon: def.id, station: def.exitStation },
    },
  ];

  return {
    id,
    title: info.title,
    width,
    height,
    originX: frame.originX,
    originZ: frame.originZ,
    unitsPerTile: frame.unitsPerTile,
    layers,
    objects: { stations, spawns, triggers },
  };
}

// ---------------------------------------------------------------------------
// The Iron Lattice robot world baseline: 140 x 140 tiles, origin x 5000, z 5000.
export function buildRobotWorldBaseline(): MapBaseline {
  const width = 140;
  const height = 140;
  const frame: Frame = {
    width,
    height,
    originX: 5000,
    originZ: 5000,
    unitsPerTile: WORLD_UNITS_PER_TILE,
  };
  const layers = emptyLayers(width, height);
  const { ground, water, roads, structures, resources } = layers;
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) ground[ty][tx] = 'grass';
  }
  const inFrame = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < width && ty < height;
  const tileOf = (x: number, z: number): [number, number] => [
    Math.floor((x - 5000) / WORLD_UNITS_PER_TILE),
    Math.floor((z - 5000) / WORLD_UNITS_PER_TILE),
  ];
  const paintAt = (grid: Grid, x: number, z: number, tile: string): void => {
    const [tx, ty] = tileOf(x, z);
    if (inFrame(tx, ty)) grid[ty][tx] = tile;
  };
  const zoneTiles: Record<string, string> = {
    silicon: 'highland_rock',
    rust: 'volcanic_rock',
    aether: 'river_valley',
    citadel: 'tech_floor',
  };
  for (const zone of ROBOT_ZONES) {
    for (let ty = 0; ty < height; ty += 1) {
      for (let tx = 0; tx < width; tx += 1) {
        const wx = 5000 + (tx + 0.5) * WORLD_UNITS_PER_TILE;
        const wz = 5000 + (ty + 0.5) * WORLD_UNITS_PER_TILE;
        const dx = (wx - zone.x) / zone.rx;
        const dz = (wz - zone.z) / zone.rz;
        if (dx * dx + dz * dz <= 1) ground[ty][tx] = zoneTiles[zone.id];
      }
    }
  }
  // ---- Scrapyard Sanctuary safe hub (bottom-right, south-east of the river) --
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      const wx = tileCenterX(frame, tx);
      const wz = tileCenterZ(frame, ty);
      if (Math.hypot(wx - ROBOT_HUB.x, wz - ROBOT_HUB.z) <= ROBOT_HUB.radius + 0.6) ground[ty][tx] = 'tech_floor';
    }
  }

  // ---- Single diagonal Coolant River (water layer) --------------------------
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      const wx = tileCenterX(frame, tx);
      const wz = tileCenterZ(frame, ty);
      if (robotRiverDistance(wx, wz) <= COOLANT_RIVER_HALF_WIDTH + 0.45) water[ty][tx] = 'river_water';
    }
  }

  // ---- Both steel bridges (oriented deck rectangles) ------------------------
  const bridgeCells: boolean[][] = Array.from({ length: height }, () => new Array<boolean>(width).fill(false));
  for (const bridge of COOLANT_BRIDGES) {
    const alongX = Math.sin(bridge.angle);
    const alongZ = Math.cos(bridge.angle);
    const crossX = Math.cos(bridge.angle);
    const crossZ = -Math.sin(bridge.angle);
    for (let ty = 0; ty < height; ty += 1) {
      for (let tx = 0; tx < width; tx += 1) {
        const rx = tileCenterX(frame, tx) - bridge.x;
        const rz = tileCenterZ(frame, ty) - bridge.z;
        const along = rx * alongX + rz * alongZ;
        const across = rx * crossX + rz * crossZ;
        if (Math.abs(along) <= bridge.length / 2 + 0.9 && Math.abs(across) <= bridge.width / 2 + 0.7) {
          bridgeCells[ty][tx] = true;
          roads[ty][tx] = 'bridge';
        }
      }
    }
  }

  // ---- Steel roads (dirt_road) and Scrapyard cobble plaza -------------------
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      const wx = tileCenterX(frame, tx);
      const wz = tileCenterZ(frame, ty);
      let onRoad = false;
      for (const road of ROBOT_ROADS) {
        const pts: Array<[number, number]> = road.points.map((p) => [p.x, p.z]);
        if (distanceToPolyline(wx, wz, pts) <= road.width / 2 + 0.55) {
          onRoad = true;
          break;
        }
      }
      if (onRoad && water[ty][tx] === null && !bridgeCells[ty][tx]) roads[ty][tx] = 'dirt_road';
    }
  }
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      const wx = tileCenterX(frame, tx);
      const wz = tileCenterZ(frame, ty);
      if (!bridgeCells[ty][tx] && Math.hypot(wx - ROBOT_HUB.x, wz - ROBOT_HUB.z) <= ROBOT_HUB.radius) {
        roads[ty][tx] = 'cobble_plaza';
      }
    }
  }
  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      if (bridgeCells[ty][tx]) roads[ty][tx] = 'bridge';
    }
  }

  // ---- Hub structures, stations and the three dungeon entrances -------------
  paintAt(structures, ROBOT_LAYOUT.spawn.x, ROBOT_LAYOUT.spawn.z, 'player_spawn');
  paintAt(structures, ROBOT_LAYOUT.returnPortal.x, ROBOT_LAYOUT.returnPortal.z, 'rift_portal');
  paintAt(structures, ROBOT_LAYOUT.cyberForge.x, ROBOT_LAYOUT.cyberForge.z, 'cyber_forge');
  paintAt(structures, ROBOT_LAYOUT.bank.x, ROBOT_LAYOUT.bank.z, 'bank_hall');
  paintAt(structures, ROBOT_LAYOUT.unitK9.x, ROBOT_LAYOUT.unitK9.z, 'npc_vendor_tech');
  paintAt(structures, ROBOT_LAYOUT.bountyBoard.x, ROBOT_LAYOUT.bountyBoard.z, 'bounty_board');
  paintAt(structures, ROBOT_LAYOUT.trialObelisk.x, ROBOT_LAYOUT.trialObelisk.z, 'trial_obelisk');
  // Dungeon entrances: Derelict Bunker (cave entrance), Coolant Sub-Level
  // (stairs hatch) and Core Vault (glowing entrance portal).
  paintAt(structures, ROBOT_LAYOUT.bunker.x, ROBOT_LAYOUT.bunker.z, 'dungeon_entrance');
  paintAt(structures, ROBOT_LAYOUT.coolantSubLevel.x, ROBOT_LAYOUT.coolantSubLevel.z, 'stairs_down');
  paintAt(structures, ROBOT_LAYOUT.coreVault.x, ROBOT_LAYOUT.coreVault.z, 'portal_pad');
  // Aether Crystal Grove steel stairs and Reactor Citadel armored ramp.
  paintAt(structures, ROBOT_LAYOUT.aetherPlateau.stairs.x, ROBOT_LAYOUT.aetherPlateau.stairs.z, 'stairs_up');
  {
    const ramp = ROBOT_LAYOUT.citadelFortress.ramp;
    paintAt(ground, ramp.x, (ramp.zBottom + ramp.zTop) / 2, 'stairs_ramp');
  }

  // ---- Surface resources and caches -----------------------------------------
  for (const p of ROBOT_LAYOUT.titaniumNodes) paintAt(resources, p.x, p.z, 'ore_titanium');
  for (const p of ROBOT_LAYOUT.coalNodes) paintAt(resources, p.x, p.z, 'ore_coal');
  for (const p of ROBOT_LAYOUT.aetherNodes) paintAt(resources, p.x, p.z, 'ore_aether');
  for (const p of ROBOT_LAYOUT.coreNodes) paintAt(resources, p.x, p.z, 'ore_overclocked_core');
  for (const p of ROBOT_LAYOUT.scrapPiles) paintAt(resources, p.x, p.z, 'scrap_pile');
  for (const p of ROBOT_LAYOUT.dataCaches) paintAt(structures, p.x, p.z, 'chest_loot');

  // ---- Specific enemy and boss marker tiles (resources layer) ---------------
  const spawnTile: Record<string, string> = ENEMY_SPAWN_TILE;
  for (const spawn of ROBOT_SPAWNS) paintAt(resources, spawn.home.x, spawn.home.z, spawnTile[spawn.type] ?? 'spawn_enemy');
  paintAt(resources, ROBOT_LAYOUT.arcWarden.x, ROBOT_LAYOUT.arcWarden.z, 'boss_arc_warden');
  paintAt(resources, ROBOT_LAYOUT.overlordPrime.x, ROBOT_LAYOUT.overlordPrime.z, 'boss_overlord_prime');

  const obj = (name: string, type: string, x: number, z: number, properties: Record<string, string | number | boolean>): TiledObjectSeed => ({
    name,
    type,
    x,
    z,
    properties,
  });
  // Every Iron Lattice surface station (hub services, Kestrel, resource nodes,
  // data caches and the three dungeon entrance stations).
  const stations: TiledObjectSeed[] = STATIONS.filter(
    (station) =>
      station.x >= ROBOT_BOUNDS.minX &&
      station.x <= ROBOT_BOUNDS.maxX &&
      station.z >= ROBOT_BOUNDS.minZ &&
      station.z <= ROBOT_BOUNDS.maxZ,
  ).map((station) =>
    obj(
      station.id,
      'station',
      station.x,
      station.z,
      { id: station.id, kind: 'station', tab: station.tab, space: 'robot_world', name: station.name },
    ),
  );
  const spawns: TiledObjectSeed[] = [
    obj('arc_warden', 'boss', ROBOT_LAYOUT.arcWarden.x, ROBOT_LAYOUT.arcWarden.z, { kind: 'boss', id: 'arcWarden', map: 'robot_world', hp: 1400 }),
    obj('overlord_prime', 'boss', ROBOT_LAYOUT.overlordPrime.x, ROBOT_LAYOUT.overlordPrime.z, { kind: 'boss', id: 'overlordPrime', map: 'robot_world', hp: 2800 }),
    ...ROBOT_SPAWNS.map((spawn, index) =>
      obj(`robot_${spawn.type}_${index + 1}`, 'enemy', spawn.home.x, spawn.home.z, {
        kind: 'enemy',
        type: spawn.type,
        zone: 'robot',
      }),
    ),
  ];
  const triggers: TiledObjectSeed[] = [
    obj('robot_world_gate', 'portal', ROBOT_LAYOUT.returnPortal.x, ROBOT_LAYOUT.returnPortal.z, { kind: 'portal', target: 'robot_world' }),
    ...DUNGEON_DEFS.filter((def) => def.world === 'robot').flatMap((def) => [
      obj(def.entranceStation, 'dungeon_entrance', def.entrance.x, def.entrance.z, {
        kind: 'dungeon_entrance',
        dungeon: def.id,
        station: def.entranceStation,
      }),
      obj(def.exitStation, 'dungeon_exit', def.returnPos.x, def.returnPos.z, {
        kind: 'dungeon_exit',
        dungeon: def.id,
        station: def.exitStation,
      }),
    ]),
  ];

  return {
    id: 'robot_world',
    title: 'Wayward Reach — The Iron Lattice (280 x 280, x 5000..5280, z 5000..5280)',
    width,
    height,
    originX: frame.originX,
    originZ: frame.originZ,
    unitsPerTile: frame.unitsPerTile,
    layers,
    objects: { stations, spawns, triggers, labels: labelObjectSeeds(ROBOT_WORLD_LABELS) },
  };
}

export function buildAllBaselines(): MapBaseline[] {
  return [
    buildOverworldBaseline(),
    buildRobotWorldBaseline(),
    buildDungeonBaseline('dwarven_mine'),
    buildDungeonBaseline('shadow_crypt'),
    buildDungeonBaseline('goblin_warrens'),
    buildDungeonBaseline('dragons_caldera'),
    buildDungeonBaseline('derelict_bunker'),
    buildDungeonBaseline('coolant_sublevel'),
    buildDungeonBaseline('core_vault'),
  ];
}

/** All tile layers in a baseline, in the order needed by the exporter. */
export const BASELINE_LAYERS: readonly TiledTileLayer[] = TILED_TILE_LAYERS;
