/**
 * Node-only Tiled map writer. Turns the baselines from mapBaseline.ts into
 * Tiled 1.10 JSON maps (public/maps/*.json) with one embedded tileset whose
 * image is the shared external PNG `tileset.png` (relative path).
 *
 * Run through `npm run maps:build` (scripts/build-tiled-maps.mjs loads this
 * module with Vite SSR so it can reuse the game's TypeScript data modules).
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TILED_OBJECT_LAYERS,
  TILED_PX_PER_WORLD_UNIT,
  TILED_TILE_PX,
  TILE_DEFS,
  TILESET_COLUMNS,
  TILESET_NAME,
  TILESET_TILE_PX,
  gidForTile,
} from '../src/world/tiled/tileCatalog';
import {
  BASELINE_LAYERS,
  buildAllBaselines,
  type MapBaseline,
  type TiledObjectSeed,
} from '../src/world/tiled/mapBaseline';
import { applyOverworldExplorationExtras } from '../src/world/tiled/overworldExtras';

// ---------------------------------------------------------------------------
// Tiny PNG encoder (RGBA8, filter 0)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 3 x 5 pixel font for tileset labels
// ---------------------------------------------------------------------------

const FONT_3X5: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['#.#', '##.', '###', '.##', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '###', '..#'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
};

function buildTilesetPng(): Buffer {
  const cell = TILESET_TILE_PX;
  const cols = TILESET_COLUMNS;
  const rows = Math.ceil(TILE_DEFS.length / cols);
  const width = cols * cell;
  const height = rows * cell;
  const pixels = new Uint8Array(width * height * 4);

  const put = (x: number, y: number, r: number, g: number, b: number): void => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  };
  const fillRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number): void => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, r, g, b);
  };
  const drawText = (text: string, x0: number, y0: number, scale: number, r: number, g: number, b: number): void => {
    let cursor = x0;
    for (const ch of text) {
      const glyph = FONT_3X5[ch];
      if (glyph) {
        for (let gy = 0; gy < 5; gy++) {
          for (let gx = 0; gx < 3; gx++) {
            if (glyph[gy][gx] === '#') fillRect(cursor + gx * scale, y0 + gy * scale, scale, scale, r, g, b);
          }
        }
      }
      cursor += 4 * scale;
    }
  };

  TILE_DEFS.forEach((def, index) => {
    const cx = (index % cols) * cell;
    const cy = Math.floor(index / cols) * cell;
    const r = parseInt(def.color.slice(1, 3), 16);
    const g = parseInt(def.color.slice(3, 5), 16);
    const b = parseInt(def.color.slice(5, 7), 16);
    fillRect(cx, cy, cell, cell, r, g, b);
    // Subtle checker so neighbouring same-colour tiles stay readable.
    for (let yy = 0; yy < cell; yy += 8) {
      for (let xx = 0; xx < cell; xx += 8) {
        if (((xx / 8) + (yy / 8)) % 2 === 0) continue;
        fillRect(cx + xx, cy + yy, 8, 8, Math.min(255, r + 10), Math.min(255, g + 10), Math.min(255, b + 10));
      }
    }
    // Dark 2px frame + light 1px inner frame.
    const dr = Math.round(r * 0.42);
    const dg = Math.round(g * 0.42);
    const db = Math.round(b * 0.42);
    fillRect(cx, cy, cell, 2, dr, dg, db);
    fillRect(cx, cy + cell - 2, cell, 2, dr, dg, db);
    fillRect(cx, cy, 2, cell, dr, dg, db);
    fillRect(cx + cell - 2, cy, 2, cell, dr, dg, db);
    fillRect(cx + 3, cy + 3, cell - 6, 1, Math.min(255, r + 55), Math.min(255, g + 55), Math.min(255, b + 55));
    // Centered label (2 chars) with 1px dark drop shadow.
    const scale = 3;
    const textWidth = (def.label.length * 4 - 1) * scale;
    const textHeight = 5 * scale;
    const tx = cx + Math.floor((cell - textWidth) / 2);
    const ty = cy + Math.floor((cell - textHeight) / 2);
    drawText(def.label, tx + 1, ty + 1, scale, dr, dg, db);
    drawText(def.label, tx, ty, scale, 255, 255, 255);
  });

  return encodePng(width, height, pixels);
}

// ---------------------------------------------------------------------------
// Tiled JSON assembly
// ---------------------------------------------------------------------------

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function objectTypeFor(value: string | number | boolean): string {
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number') return 'float';
  return 'string';
}

function toTiledObject(seed: TiledObjectSeed, index: number, baseline: MapBaseline): Record<string, unknown> {
  const properties = Object.entries(seed.properties ?? {}).map(([name, value]) => ({
    name,
    type: objectTypeFor(value),
    value,
  }));
  return {
    id: index + 1,
    name: seed.name,
    type: seed.type,
    x: round2((seed.x - baseline.originX) * TILED_PX_PER_WORLD_UNIT),
    y: round2((seed.z - baseline.originZ) * TILED_PX_PER_WORLD_UNIT),
    width: 0,
    height: 0,
    rotation: 0,
    visible: true,
    point: true,
    properties,
  };
}

export function generateTiledMapJson(baseline: MapBaseline): string {
  const rows = Math.ceil(TILE_DEFS.length / TILESET_COLUMNS);
  const imageWidth = TILESET_COLUMNS * TILESET_TILE_PX;
  const imageHeight = rows * TILESET_TILE_PX;

  let nextId = 1;
  const layers: Array<Record<string, unknown>> = [];

  for (const layerName of BASELINE_LAYERS) {
    const grid = baseline.layers[layerName];
    const data: number[] = [];
    for (let ty = 0; ty < baseline.height; ty++) {
      for (let tx = 0; tx < baseline.width; tx++) {
        data.push(gidForTile(grid[ty]?.[tx] ?? null));
      }
    }
    layers.push({
      id: nextId++,
      name: layerName,
      type: 'tilelayer',
      x: 0,
      y: 0,
      width: baseline.width,
      height: baseline.height,
      visible: true,
      opacity: 1,
      data,
    });
  }

  for (const layerName of TILED_OBJECT_LAYERS) {
    const seeds = baseline.objects[layerName];
    layers.push({
      id: nextId++,
      name: layerName,
      type: 'objectgroup',
      draworder: 'topdown',
      x: 0,
      y: 0,
      objects: seeds.map((seed, index) => toTiledObject(seed, index, baseline)),
    });
  }

  // Editable map labels: one point object per place name (name = label text).
  if (baseline.objects.labels && baseline.objects.labels.length > 0) {
    layers.push({
      id: nextId++,
      name: 'Labels',
      type: 'objectgroup',
      draworder: 'topdown',
      x: 0,
      y: 0,
      objects: baseline.objects.labels.map((seed, index) => toTiledObject(seed, index, baseline)),
    });
  }

  const map = {
    type: 'map',
    version: '1.10',
    tiledversion: '1.10.2',
    orientation: 'orthogonal',
    renderorder: 'right-down',
    compressionlevel: -1,
    backgroundcolor: '#1b2430',
    width: baseline.width,
    height: baseline.height,
    tilewidth: TILED_TILE_PX,
    tileheight: TILED_TILE_PX,
    infinite: false,
    properties: [
      { name: 'world_origin_x', type: 'float', value: baseline.originX },
      { name: 'world_origin_z', type: 'float', value: baseline.originZ },
      { name: 'world_units_per_tile', type: 'float', value: baseline.unitsPerTile },
      { name: 'map_id', type: 'string', value: baseline.id },
      { name: 'title', type: 'string', value: baseline.title },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: TILESET_NAME,
        tilewidth: TILESET_TILE_PX,
        tileheight: TILESET_TILE_PX,
        tilecount: TILE_DEFS.length,
        columns: TILESET_COLUMNS,
        margin: 0,
        spacing: 0,
        image: 'tileset.png',
        imagewidth: imageWidth,
        imageheight: imageHeight,
        tiles: TILE_DEFS.map((def, index) => ({
          id: index,
          type: def.name,
          properties: [
            { name: 'tile', type: 'string', value: def.name },
            { name: 'category', type: 'string', value: def.category },
            { name: 'layer', type: 'string', value: def.layer },
            { name: 'color', type: 'color', value: def.color },
            { name: 'solid', type: 'bool', value: def.solid === true },
            ...(def.elevation !== undefined
              ? [{ name: 'elevation', type: 'float', value: def.elevation }]
              : []),
          ],
        })),
      },
    ],
    layers,
  };

  return JSON.stringify(map);
}

export async function writeTiledMaps(outDir: string): Promise<Array<{ file: string; bytes: number }>> {
  const baselines = buildAllBaselines();
  for (const baseline of baselines) {
    if (baseline.id === 'overworld') applyOverworldExplorationExtras(baseline);
  }
  mkdirSync(outDir, { recursive: true });
  // Shared external tileset image referenced by every map as "tileset.png".
  writeFileSync(join(outDir, 'tileset.png'), buildTilesetPng());
  const results: Array<{ file: string; bytes: number }> = [];
  for (const baseline of baselines) {
    const json = generateTiledMapJson(baseline);
    const file = join(outDir, `${baseline.id}.json`);
    writeFileSync(file, json, 'utf8');
    results.push({ file, bytes: Buffer.byteLength(json, 'utf8') });
  }
  return results;
}

/** Exposed for validation / tooling: the raw tileset PNG bytes. */
export function tilesetPngBytes(): Buffer {
  return buildTilesetPng();
}
