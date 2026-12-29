/**
 * Runtime loader for the Tiled map files in public/maps/.
 *
 * The files are plain Tiled 1.10 JSON maps (orthogonal, 32 px tiles, one tile
 * = 2 x 2 world units for the overworld). This module turns them into compact
 * typed grids (tile gid per cell per layer) plus world-space point objects, and
 * keeps a small registry that the 3D world, the resource layout, station
 * triggers, and the 2D world map / minimap read from.
 */
import { TILED_TILE_LAYERS, type TiledTileLayer } from './tileCatalog';

export const TILED_MAP_IDS = [
  'overworld',
  'robot_world',
  'dwarven_mine',
  'shadow_crypt',
  'goblin_warrens',
  'dragons_caldera',
  'derelict_bunker',
  'coolant_sublevel',
  'core_vault',
] as const;
export type TiledMapId = (typeof TILED_MAP_IDS)[number];

export interface TiledObject {
  id: number;
  name: string;
  type: string;
  /** Tiled pixel coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  properties: Record<string, string | number | boolean>;
  /** World coordinates resolved from the map origin and tile size. */
  worldX: number;
  worldZ: number;
}

export interface TiledMap {
  id: string;
  title: string;
  fileName: string;
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  /** World coordinates of the top-left map corner. */
  originX: number;
  originZ: number;
  unitsPerTile: number;
  /** world units per Tiled pixel (0.0625 for 32 px tiles / 2 units). */
  unitsPerPixel: number;
  /** 1-based Tiled gid -> tile name. */
  gidToName: Map<number, string>;
  /** One grid per tile layer (row-major gid per cell); missing layers are null. */
  layers: Record<TiledTileLayer, Uint16Array | null>;
  /** Point objects per object layer (stations / spawns / triggers). */
  objects: Record<string, TiledObject[]>;
}

const maps = new Map<string, TiledMap>();
let preloadPromise: Promise<void> | null = null;

function propValue(properties: unknown, name: string): unknown {
  if (!Array.isArray(properties)) return undefined;
  for (const entry of properties) {
    if (entry && typeof entry === 'object' && (entry as { name?: string }).name === name) {
      return (entry as { value?: unknown }).value;
    }
  }
  return undefined;
}

function numericProp(properties: unknown, name: string, fallback: number): number {
  const value = Number(propValue(properties, name));
  return Number.isFinite(value) ? value : fallback;
}

function stringProp(properties: unknown, name: string, fallback: string): string {
  const value = propValue(properties, name);
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

/** Parses one raw Tiled JSON document. Returns null for malformed input. */
export function parseTiledMap(id: string, raw: unknown): TiledMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as Record<string, unknown>;
  if (doc.type !== 'map' || !Array.isArray(doc.layers)) return null;
  const width = Number(doc.width);
  const height = Number(doc.height);
  const tileWidth = Number(doc.tilewidth) || 32;
  const tileHeight = Number(doc.tileheight) || 32;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;

  const properties = doc.properties;
  const unitsPerTile = numericProp(properties, 'world_units_per_tile', 2) || 2;
  const originX = numericProp(properties, 'world_origin_x', -width * unitsPerTile * 0.5);
  const originZ = numericProp(properties, 'world_origin_z', -height * unitsPerTile * 0.5);

  const gidToName = new Map<number, string>();
  if (Array.isArray(doc.tilesets)) {
    for (const tileset of doc.tilesets) {
      if (!tileset || typeof tileset !== 'object') continue;
      const set = tileset as { firstgid?: number; tiles?: unknown[] };
      const firstgid = Number(set.firstgid) || 1;
      if (!Array.isArray(set.tiles)) continue;
      for (const tile of set.tiles) {
        if (!tile || typeof tile !== 'object') continue;
        const entry = tile as { id?: number; type?: string; properties?: unknown };
        const tileId = Number(entry.id);
        if (!Number.isFinite(tileId)) continue;
        const name = typeof entry.type === 'string' && entry.type.length > 0
          ? entry.type
          : stringProp(entry.properties, 'tile', '');
        if (name) gidToName.set(firstgid + tileId, name);
      }
    }
  }

  const layers: Record<TiledTileLayer, Uint16Array | null> = {
    ground: null,
    water: null,
    roads: null,
    structures: null,
    resources: null,
  };
  const objects: Record<string, TiledObject[]> = {};
  const unitsPerPixel = unitsPerTile / tileWidth;

  for (const layer of doc.layers) {
    if (!layer || typeof layer !== 'object') continue;
    const entry = layer as { name?: string; type?: string; data?: unknown; objects?: unknown[] };
    const layerName = typeof entry.name === 'string' ? entry.name : '';
    if (entry.type === 'tilelayer' && Array.isArray(entry.data)) {
      if (!(TILED_TILE_LAYERS as readonly string[]).includes(layerName)) continue;
      const data = entry.data;
      const grid = new Uint16Array(width * height);
      const count = Math.min(grid.length, data.length);
      for (let i = 0; i < count; i++) {
        const gid = Number(data[i]);
        if (Number.isFinite(gid) && gid > 0) grid[i] = gid;
      }
      layers[layerName as TiledTileLayer] = grid;
    } else if (entry.type === 'objectgroup') {
      const list: TiledObject[] = [];
      if (Array.isArray(entry.objects)) {
        entry.objects.forEach((rawObject, index) => {
          if (!rawObject || typeof rawObject !== 'object') return;
          const object = rawObject as {
            id?: number;
            name?: string;
            type?: string;
            class?: string;
            x?: number;
            y?: number;
            width?: number;
            height?: number;
            rotation?: number;
            properties?: unknown;
          };
          const props: Record<string, string | number | boolean> = {};
          if (Array.isArray(object.properties)) {
            for (const prop of object.properties) {
              if (!prop || typeof prop !== 'object') continue;
              const pair = prop as { name?: string; value?: unknown };
              if (typeof pair.name !== 'string') continue;
              if (typeof pair.value === 'string' || typeof pair.value === 'number' || typeof pair.value === 'boolean') {
                props[pair.name] = pair.value;
              }
            }
          }
          const px = Number(object.x) || 0;
          const py = Number(object.y) || 0;
          list.push({
            id: Number(object.id) || index + 1,
            name: typeof object.name === 'string' ? object.name : '',
            type: typeof object.type === 'string' ? object.type : (typeof object.class === 'string' ? object.class : ''),
            x: px,
            y: py,
            width: Number(object.width) || 0,
            height: Number(object.height) || 0,
            rotation: Number(object.rotation) || 0,
            properties: props,
            worldX: originX + px * unitsPerPixel,
            worldZ: originZ + py * unitsPerPixel,
          });
        });
      }
      objects[layerName] = list;
    }
  }

  const title = stringProp(properties, 'title', id);
  const mapId = stringProp(properties, 'map_id', id);
  return {
    id: mapId,
    title,
    fileName: `${id}.json`,
    width,
    height,
    tileWidth,
    tileHeight,
    originX,
    originZ,
    unitsPerTile,
    unitsPerPixel,
    gidToName,
    layers,
    objects,
  };
}

async function fetchMap(id: TiledMapId): Promise<void> {
  try {
    const response = await fetch(`/maps/${id}.json`, { cache: 'no-cache' });
    if (!response.ok) {
      console.warn(`[tiled] map ${id} unavailable (HTTP ${response.status}); using procedural fallback.`);
      return;
    }
    const parsed = parseTiledMap(id, await response.json());
    if (!parsed) {
      console.warn(`[tiled] map ${id} has an unexpected format; skipping it.`);
      return;
    }
    maps.set(parsed.id, parsed);
    if (id !== parsed.id) maps.set(id, parsed);
  } catch (error) {
    console.warn(`[tiled] could not load map ${id}; using procedural fallback.`, error);
  }
}

/** Loads every Tiled map once; failures are non-fatal and logged as warnings. */
export function preloadTiledMaps(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all(TILED_MAP_IDS.map((id) => fetchMap(id))).then(() => undefined);
  }
  return preloadPromise;
}

export function getTiledMap(id: string): TiledMap | null {
  return maps.get(id) ?? null;
}

export function getOverworldMap(): TiledMap | null {
  return maps.get('overworld') ?? null;
}

/** Tile name at a cell (null when empty, out of bounds, or the layer is missing). */
export function tileNameAt(map: TiledMap, layer: TiledTileLayer, tx: number, ty: number): string | null {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return null;
  const grid = map.layers[layer];
  if (!grid) return null;
  const gid = grid[ty * map.width + tx];
  if (!gid) return null;
  return map.gidToName.get(gid) ?? null;
}

/** World position -> tile cell. */
export function worldToTile(map: TiledMap, x: number, z: number): { tx: number; ty: number } {
  return {
    tx: Math.floor((x - map.originX) / map.unitsPerTile),
    ty: Math.floor((z - map.originZ) / map.unitsPerTile),
  };
}

/** World-space centre of a tile cell. */
export function tileCenter(map: TiledMap, tx: number, ty: number): { x: number; z: number } {
  return {
    x: map.originX + (tx + 0.5) * map.unitsPerTile,
    z: map.originZ + (ty + 0.5) * map.unitsPerTile,
  };
}

/** Map size in world units. */
export function mapWorldSize(map: TiledMap): { width: number; height: number } {
  return { width: map.width * map.unitsPerTile, height: map.height * map.unitsPerTile };
}

/** Point objects of one object layer (empty array when the layer is missing). */
export function getTiledObjects(map: TiledMap, layerName: string): TiledObject[] {
  return map.objects[layerName] ?? [];
}

export interface TiledMapInfo {
  id: string;
  width: number;
  height: number;
  originX: number;
  originZ: number;
  unitsPerTile: number;
  tiles: Record<string, number>;
  objects: Record<string, number>;
}

/** Compact read-only summary used by QA / debug tools. */
export function tiledSummary(): { loaded: number; maps: TiledMapInfo[] } {
  const list: TiledMapInfo[] = [];
  for (const map of new Set(maps.values())) {
    const tiles: Record<string, number> = {};
    for (const layer of TILED_TILE_LAYERS) {
      const grid = map.layers[layer];
      if (!grid) continue;
      let count = 0;
      for (let i = 0; i < grid.length; i++) if (grid[i]) count += 1;
      tiles[layer] = count;
    }
    const objects: Record<string, number> = {};
    for (const [name, entries] of Object.entries(map.objects)) objects[name] = entries.length;
    list.push({
      id: map.id,
      width: map.width,
      height: map.height,
      originX: map.originX,
      originZ: map.originZ,
      unitsPerTile: map.unitsPerTile,
      tiles,
      objects,
    });
  }
  return { loaded: list.length, maps: list };
}
