import {
  BOSS_DEFS,
  ENEMY_SPAWNS,
  FACTION_BUILDINGS,
  FISHING_SPOTS,
  ROADS,
  STATIONS,
  VILLAGE_BUILDINGS,
  ZONES,
  type ZoneId,
} from '../../game/config';
import type { BossId } from '../../game/progression';
import {
  CHUNK_GRID,
  CHUNK_SIZE,
  MAP_MIN,
  chunkCoordsAt,
  chunkKey,
} from './chunkGrid';
import type { WorldLayout } from './resourceLayout';

/** Static, data-only description of everything owned by one 64x64 map square. */
export interface MapSquareDefinition {
  key: string;
  col: number;
  row: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Biomes whose terrain overlaps this square. */
  terrain: ZoneId[];
  /** Road ids that cross this square. */
  roads: string[];
  /** Non-interactive village and faction buildings in this square. */
  buildings: Array<{ id: string; kind: 'village' | 'faction'; x: number; z: number }>;
  /** Station ids in this square. */
  stations: string[];
  /** Resource node ids, grouped by kind. */
  resourceIds: { trees: string[]; rocks: string[]; fish: string[] };
  resourceCounts: { trees: number; rocks: number; fish: number };
  /** Enemy spawn descriptors (`index:type`) whose home is in this square. */
  enemySpawns: string[];
  /** Boss ids whose arena is in this square. */
  bossIds: BossId[];
}

export const ZONE_MAP_COLORS: Record<ZoneId, string> = {
  village: '#7fa35a',
  woods: '#3f6b45',
  quarry: '#9b8a67',
  outpost: '#6f7a4c',
  fen: '#4d7368',
  summit: '#5e423a',
  wilderness: '#6e2f38',
  robot: '#2d3c4a',
};

function segmentTouchesSquare(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
): boolean {
  const length = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(length / 4));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (x >= x0 && x < x1 && z >= z0 && z < z1) return true;
  }
  return false;
}

/** Partitions the static world config and resource layout into 49 map squares. */
export function buildMapSquareDefinitions(layout: WorldLayout): Record<string, MapSquareDefinition> {
  const definitions: Record<string, MapSquareDefinition> = {};
  for (let row = 0; row < CHUNK_GRID; row++) {
    for (let col = 0; col < CHUNK_GRID; col++) {
      const key = chunkKey(col, row);
      const x0 = MAP_MIN + col * CHUNK_SIZE;
      const z0 = MAP_MIN + row * CHUNK_SIZE;
      definitions[key] = {
        key,
        col,
        row,
        x0,
        x1: x0 + CHUNK_SIZE,
        z0,
        z1: z0 + CHUNK_SIZE,
        terrain: [],
        roads: [],
        buildings: [],
        stations: [],
        resourceIds: { trees: [], rocks: [], fish: [] },
        resourceCounts: { trees: 0, rocks: 0, fish: 0 },
        enemySpawns: [],
        bossIds: [],
      };
    }
  }

  const at = (x: number, z: number): MapSquareDefinition => {
    const { col, row } = chunkCoordsAt(x, z);
    return definitions[chunkKey(col, row)];
  };

  // Terrain zones overlapping each square.
  for (const zone of ZONES) {
    for (const def of Object.values(definitions)) {
      const nx = Math.max(def.x0, Math.min(zone.x, def.x1));
      const nz = Math.max(def.z0, Math.min(zone.z, def.z1));
      if (Math.hypot(zone.x - nx, zone.z - nz) <= zone.radius) def.terrain.push(zone.id);
    }
  }

  // Roads crossing each square.
  for (const road of ROADS) {
    for (let p = 0; p < road.points.length - 1; p++) {
      const [ax, az] = road.points[p];
      const [bx, bz] = road.points[p + 1];
      for (const def of Object.values(definitions)) {
        if (def.roads.includes(road.id)) continue;
        if (segmentTouchesSquare(ax, az, bx, bz, def.x0, def.x1, def.z0, def.z1)) def.roads.push(road.id);
      }
    }
  }

  for (const building of VILLAGE_BUILDINGS) {
    at(building.x, building.z).buildings.push({ id: building.id, kind: 'village', x: building.x, z: building.z });
  }
  for (const building of FACTION_BUILDINGS) {
    at(building.x, building.z).buildings.push({ id: building.id, kind: 'faction', x: building.x, z: building.z });
  }
  for (const station of STATIONS) {
    at(station.x, station.z).stations.push(station.id);
  }

  const addResource = (x: number, z: number, type: 'trees' | 'rocks' | 'fish', id: string): void => {
    const def = at(x, z);
    def.resourceIds[type].push(id);
    def.resourceCounts[type] += 1;
  };
  for (const tree of layout.trees) addResource(tree.x, tree.z, 'trees', tree.id);
  for (const rock of layout.rocks) addResource(rock.x, rock.z, 'rocks', rock.id);
  for (const spot of FISHING_SPOTS) addResource(spot.x, spot.z, 'fish', spot.id);

  ENEMY_SPAWNS.forEach((spawn, index) => {
    at(spawn.home.x, spawn.home.z).enemySpawns.push(`${index}:${spawn.type}`);
  });
  for (const boss of BOSS_DEFS) {
    at(boss.x, boss.z).bossIds.push(boss.id);
  }

  return definitions;
}
