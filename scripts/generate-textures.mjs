// Generates the 1K PBR texture set in public/textures/.
// Pure Node (zlib PNG encoder) so no image libraries are needed.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 512;
const OUT = path.resolve('public/textures');
fs.mkdirSync(OUT, { recursive: true });

function hash(ix, iy, seed) {
  let h = Math.imul(ix + seed * 17, 374761393) + Math.imul(iy + seed * 31, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const frac = (v) => v - Math.floor(v);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
function tileNoise(x, y, period, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const h = (a, b) => hash(((a % period) + period) % period, ((b % period) + period) % period, seed);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}
function fbm(u, v, period, seed, oct = 4) {
  let sum = 0, amp = 0.5, norm = 0, p = period;
  for (let o = 0; o < oct; o++) {
    sum += tileNoise(u * p, v * p, p, seed + o * 13) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}
// Periodic voronoi cell (returns distance to nearest center + cell hash + edge distance).
function voronoi(u, v, cells, seed) {
  const x = u * cells, y = v * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox, cy = iy + oy;
      const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
      const hx = hash(wx, wy, seed), hy = hash(wx, wy, seed + 7);
      const px = cx + 0.15 + hx * 0.7, py = cy + 0.15 + hy * 0.7;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) { d2 = d1; d1 = d; id = hash(wx, wy, seed + 19); }
      else if (d < d2) d2 = d;
    }
  }
  return { d: d1, edge: d2 - d1, id };
}
function colorize(rgb, height, rough) {
  return { rgb, height, rough };
}
function makeImage(fn) {
  const rgb = new Uint8Array(SIZE * SIZE * 3);
  const height = new Float32Array(SIZE * SIZE);
  const rough = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE;
      const out = fn(u, v, x, y);
      const i = (y * SIZE + x) * 3;
      rgb[i] = clamp(out.r, 0, 255);
      rgb[i + 1] = clamp(out.g, 0, 255);
      rgb[i + 2] = clamp(out.b, 0, 255);
      height[y * SIZE + x] = out.h ?? 0.5;
      rough[y * SIZE + x] = out.rough ?? 0.85;
    }
  }
  return { rgb, height, rough };
}
function writePng(name, rgb) {
  const stride = SIZE * 3;
  const raw = Buffer.alloc((stride + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgb.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0, 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(path.join(OUT, name), png);
}
function writeNormal(name, height, strength = 2.2) {
  const rgb = new Uint8Array(SIZE * SIZE * 3);
  const at = (x, y) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * SIZE + x) * 3;
      rgb[i] = (nx * 0.5 + 0.5) * 255;
      rgb[i + 1] = (ny * 0.5 + 0.5) * 255;
      rgb[i + 2] = (nz * 0.5 + 0.5) * 255;
    }
  }
  writePng(name, rgb);
}
function writeRough(name, rough) {
  const rgb = new Uint8Array(SIZE * SIZE * 3);
  for (let i = 0; i < rough.length; i++) {
    const g = clamp(rough[i], 0.05, 1) * 255;
    rgb[i * 3] = g; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = g;
  }
  writePng(name, rgb);
}
function rgb(r, g, b, h, rough) { return { r, g, b, h, rough }; }
function shift(hex, amt) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  return [clamp(r + amt, 0, 255), clamp(g + amt, 0, 255), clamp(b + amt, 0, 255)];
}

// ---- Grass -----------------------------------------------------------------
const grass = makeImage((u, v) => {
  const n = fbm(u, v, 6, 11, 4);
  const fine = fbm(u, v, 40, 27, 3);
  const blade = tileNoise(u * 9, v * 90, 90, 55) * 0.5 + tileNoise(u * 70, v * 12, 70, 71) * 0.5;
  const clover = fbm(u, v, 13, 91, 3);
  let r = mix(42, 94, n) + blade * 28 + fine * 22;
  let g = mix(78, 142, n) + blade * 42 + fine * 32;
  let b = mix(32, 64, n) + blade * 12 + fine * 10;
  if (clover > 0.6) { r += 8; g += 22; b += 6; }
  const soil = fbm(u, v, 24, 101, 2);
  if (soil > 0.67) { const t = (soil - 0.67) * 6; r = mix(r, 122, t); g = mix(g, 96, t); b = mix(b, 58, t); }
  const fleck = hash(Math.floor(u * 512), Math.floor(v * 512), 33);
  if (fleck > 0.992) { r += 42; g += 38; b += 20; }
  return rgb(r, g, b, 0.4 + blade * 0.35 + fine * 0.25, 0.88);
});
writePng('grass_ground_diff_1k.jpg', grass.rgb);

const sparse = makeImage((u, v) => {
  const n = fbm(u, v, 7, 113, 4);
  const fine = fbm(u, v, 38, 127, 3);
  const bits = tileNoise(u * 60, v * 60, 60, 137);
  let r = mix(92, 148, n) + fine * 26;
  let g = mix(94, 146, n) + fine * 24 + bits * 22;
  let b = mix(52, 86, n) + fine * 12;
  const green = fbm(u, v, 10, 139, 3);
  if (green > 0.52) { r -= 24; g += 24; b -= 12; }
  const soil = fbm(u, v, 20, 149, 2);
  if (soil > 0.62) { const t = (soil - 0.62) * 5; r = mix(r, 132, t); g = mix(g, 106, t); b = mix(b, 66, t); }
  return rgb(r, g, b, 0.4 + bits * 0.4, 0.9);
});
writePng('sparse_grass_diff_1k.jpg', sparse.rgb);

// ---- Dirt roads ------------------------------------------------------------
const mud = makeImage((u, v) => {
  const n = fbm(u, v, 6, 211, 4);
  const fine = fbm(u, v, 36, 223, 3);
  const rut = Math.sin((v + n * 0.08) * Math.PI * 2 * 3) * 0.5 + 0.5;
  const pebble = tileNoise(u * 34, v * 34, 34, 227);
  let r = mix(92, 146, n) + fine * 24 - rut * 18;
  let g = mix(66, 112, n) + fine * 18 - rut * 14;
  let b = mix(40, 70, n) + fine * 10 - rut * 10;
  if (pebble > 0.79) { r += 34; g += 28; b += 18; }
  const dark = tileNoise(u * 12, v * 46, 46, 233);
  if (dark > 0.76) { r -= 16; g -= 14; b -= 10; }
  return rgb(r, g, b, 0.45 + pebble * 0.3 - rut * 0.15, 0.93);
});
writePng('mud_forest_diff_1k.jpg', mud.rgb);

const pebbles = makeImage((u, v) => {
  const cell = voronoi(u, v, 22, 311);
  const fine = fbm(u, v, 32, 313, 2);
  const edge = clamp(cell.edge * 7, 0, 1);
  const [r0, g0, b0] = shift(cell.id > 0.66 ? 0x9a8f78 : cell.id > 0.33 ? 0x878b88 : 0x73777a, (fine - 0.5) * 46);
  return rgb(mix(58, r0, edge), mix(54, g0, edge), mix(46, b0, edge), 0.3 + edge * 0.6, 0.86);
});
writePng('dry_river_pebbles_diff_1k.jpg', pebbles.rgb);

// ---- Paving ----------------------------------------------------------------
function brickPattern(u, v, rows, cols, baseHex, mortarHex, stagger = true, seed = 1) {
  const row = Math.floor(v * rows);
  const off = stagger && row % 2 ? 0.5 / cols : 0;
  const cu = frac(u + off) * cols;
  const col = Math.floor(cu);
  const fx = cu - col, fy = frac(v * rows);
  const mortar = fx < 0.05 || fx > 0.95 || fy < 0.08 || fy > 0.92;
  const shade = (hash(col, row, seed) - 0.5) * 34 + (fbm(u, v, 22, seed + 5, 2) - 0.5) * 26;
  return { mortar, shade, cellId: hash(col, row, seed + 9), h: mortar ? 0.18 : 0.72 };
}
const paving070 = makeImage((u, v) => {
  const b = brickPattern(u, v, 10, 6, 0x9b978c, 0x4f4c45, true, 411);
  const base = b.cellId > 0.7 ? 0xa8a397 : b.cellId > 0.35 ? 0x918d83 : 0x84817a;
  const [r, g, bl] = shift(base, b.shade);
  const fine = fbm(u, v, 60, 415, 2);
  if (b.mortar) return rgb(68, 66, 60, b.h, 0.96);
  return rgb(r + fine * 14, g + fine * 12, bl + fine * 10, b.h + fine * 0.08, 0.8);
});
writePng('PavingStones070_1K-JPG_Color.jpg', paving070.rgb);
writeNormal('PavingStones070_1K-JPG_NormalGL.jpg', paving070.height, 3.4);
writeRough('PavingStones070_1K-JPG_Roughness.jpg', paving070.rough);

const paving138 = makeImage((u, v) => {
  const cell = voronoi(u, v, 7, 421);
  const edge = clamp(cell.edge * 5.2, 0, 1);
  const base = cell.id > 0.66 ? 0x8f8b7f : cell.id > 0.33 ? 0x7d7a70 : 0x9a9587;
  const [r, g, b] = shift(base, (fbm(u, v, 28, 423, 3) - 0.5) * 38);
  const fine = fbm(u, v, 55, 427, 2);
  if (edge < 0.2) return rgb(54, 52, 46, 0.15, 0.95);
  return rgb(r + fine * 12, g + fine * 10, b + fine * 8, 0.3 + edge * 0.5, 0.82);
});
writePng('PavingStones138_1K-JPG_Color.jpg', paving138.rgb);
writeNormal('PavingStones138_1K-JPG_NormalGL.jpg', paving138.height, 3.2);
writeRough('PavingStones138_1K-JPG_Roughness.jpg', paving138.rough);

// ---- Farm soil -------------------------------------------------------------
const farmSoil = makeImage((u, v) => {
  const n = fbm(u, v, 6, 511, 4);
  const fine = fbm(u, v, 42, 521, 3);
  const furrow = Math.sin(u * Math.PI * 2 * 8) * 0.5 + 0.5;
  let r = mix(58, 92, n) + fine * 18 - furrow * 14;
  let g = mix(39, 62, n) + fine * 12 - furrow * 10;
  let b = mix(27, 43, n) + fine * 8 - furrow * 7;
  const clod = tileNoise(u * 46, v * 46, 46, 523);
  if (clod > 0.82) { r += 28; g += 20; b += 12; }
  return rgb(r, g, b, 0.4 + furrow * 0.3 + clod * 0.25, 0.96);
});
writePng('farm_soil_diff_1k.jpg', farmSoil.rgb);

// ---- Quarry ----------------------------------------------------------------
const rocksGround = makeImage((u, v) => {
  const n = fbm(u, v, 8, 611, 4);
  const cell = voronoi(u, v, 16, 613);
  const fine = tileNoise(u * 70, v * 70, 70, 617);
  const edge = clamp(cell.edge * 5, 0, 1);
  let r = mix(96, 144, n) + (fine - 0.5) * 38;
  let g = mix(94, 136, n) + (fine - 0.5) * 34;
  let b = mix(86, 118, n) + (fine - 0.5) * 30;
  if (cell.id > 0.7) { r -= 14; g -= 12; b -= 10; }
  if (edge < 0.22) { r *= 0.72; g *= 0.72; b *= 0.72; }
  return rgb(r, g, b, 0.3 + edge * 0.45 + fine * 0.2, 0.94);
});
writePng('rocks_ground_01_diff_1k.jpg', rocksGround.rgb);
writeRough('rocks_ground_01_rough_1k.jpg', rocksGround.rough);

const rockyTerrain = makeImage((u, v) => {
  const cell = voronoi(u, v, 9, 621);
  const edge = clamp(cell.edge * 4, 0, 1);
  const n = fbm(u, v, 12, 623, 4);
  const base = shift(cell.id > 0.5 ? 0x7d7a70 : 0x686862, (n - 0.5) * 54);
  if (edge < 0.18) return rgb(44, 43, 40, 0.2, 0.97);
  return rgb(base[0], base[1], base[2] + (n - 0.5) * 16, 0.35 + edge * 0.5, 0.93);
});
writePng('rocky_terrain_diff_1k.jpg', rockyTerrain.rgb);

const rocks011 = makeImage((u, v) => {
  const strata = Math.sin((v + fbm(u, v, 5, 631, 3) * 0.14) * Math.PI * 2 * 7) * 0.5 + 0.5;
  const n = fbm(u, v, 10, 633, 4);
  const fine = fbm(u, v, 46, 637, 3);
  let r = mix(86, 136, n) + strata * 20 + fine * 18;
  let g = mix(84, 128, n) + strata * 18 + fine * 16;
  let b = mix(78, 114, n) + strata * 14 + fine * 14;
  const crack = voronoi(u, v, 11, 639);
  if (crack.edge < 0.14) { r *= 0.65; g *= 0.66; b *= 0.68; }
  return rgb(r, g, b, 0.35 + strata * 0.35 + crack.edge * 2 * 0.2, 0.9);
});
writePng('Rocks011_1K-JPG_Color.jpg', rocks011.rgb);
writeNormal('Rocks011_1K-JPG_NormalGL.jpg', rocks011.height, 3.0);
writeRough('Rocks011_1K-JPG_Roughness.jpg', rocks011.rough);

// ---- Exterior walls --------------------------------------------------------
function brickWall(seed, baseHex, mortarHex, rows, cols, moss = 0, broken = false) {
  return makeImage((u, v) => {
    const b = brickPattern(u, v, rows, cols, baseHex, mortarHex, true, seed);
    const n = fbm(u, v, 26, seed + 3, 3);
    const fine = fbm(u, v, 60, seed + 7, 2);
    if (b.mortar) {
      const [r, g, bl] = shift(mortarHex, (n - 0.5) * 26);
      return rgb(r, g, bl, 0.22, 0.95);
    }
    const [r, g, bl] = shift(baseHex, b.shade * 0.8 + (n - 0.5) * 44);
    let rr = r + fine * 14, gg = g + fine * 12, bb = bl + fine * 10;
    if (moss > 0 && fbm(u, v, 8, seed + 11, 3) > 0.57) {
      const t = clamp((fbm(u, v, 9, seed + 13, 2) - 0.45) * 4) * moss;
      rr = mix(rr, 74, t); gg = mix(gg, 104, t); bb = mix(bb, 56, t);
    }
    if (broken && fbm(u, v, 16, seed + 17, 3) > 0.62) {
      rr *= 0.8; gg *= 0.8; bb *= 0.82;
    }
    return rgb(rr, gg, bb, b.h + (n - 0.5) * 0.12, 0.88);
  });
}
const whitewashed = brickWall(711, 0xc9c2b0, 0x8e887c, 9, 5, 0.25);
writePng('whitewashed_brick_diff_1k.jpg', whitewashed.rgb);
const redBrick = brickWall(721, 0x9a5540, 0x5e4a3e, 10, 5, 0);
writePng('medieval_red_brick_diff_1k.jpg', redBrick.rgb);
const stacked = brickWall(731, 0x777b78, 0x474b49, 7, 4, 0);
writePng('stacked_brick_wall_diff_1k.jpg', stacked.rgb);
const japanese = brickWall(741, 0x646965, 0x393e3b, 8, 4, 0.2);
writePng('japanese_stone_wall_diff_1k.jpg', japanese.rgb);
const mossy = brickWall(751, 0x7b7b6c, 0x474a40, 10, 5, 0.85);
writePng('mossy_brick_diff_1k.jpg', mossy.rgb);
const brokenBrick = brickWall(761, 0x6e6b64, 0x3e3c37, 10, 5, 0.35, true);
writePng('broken_brick_wall_diff_1k.jpg', brokenBrick.rgb);

// ---- Interior floors -------------------------------------------------------
const checker = makeImage((u, v) => {
  const n = 8;
  const cu = u * n, cv = v * n;
  const ix = Math.floor(cu), iy = Math.floor(cv);
  const fx = cu - ix, fy = cv - iy;
  const grout = fx < 0.045 || fx > 0.955 || fy < 0.045 || fy > 0.955;
  const dark = (ix + iy) % 2 === 0;
  const wear = (fbm(u, v, 24, 811, 3) - 0.5) * 34 + (fbm(u, v, 52, 813, 2) - 0.5) * 16;
  if (grout) return rgb(62, 58, 52, 0.2, 0.95);
  const base = dark ? 0x34383d : 0xc4b99f;
  const [r, g, b] = shift(base, wear);
  return rgb(r, g, b, 0.72 + (hash(ix, iy, 815) - 0.5) * 0.08, dark ? 0.45 : 0.62);
});
writePng('checkered_pavement_tiles_diff_1k.jpg', checker.rgb);

const squareFloor = makeImage((u, v) => {
  const n = 7;
  const cu = u * n, cv = v * n;
  const ix = Math.floor(cu), iy = Math.floor(cv);
  const fx = cu - ix, fy = cv - iy;
  const grout = fx < 0.05 || fx > 0.95 || fy < 0.05 || fy > 0.95;
  if (grout) return rgb(66, 54, 44, 0.2, 0.94);
  const base = 0x8c6046;
  const [r, g, b] = shift(base, (hash(ix, iy, 821) - 0.5) * 28 + (fbm(u, v, 30, 823, 3) - 0.5) * 28);
  return rgb(r, g, b, 0.7 + (fbm(u, v, 26, 827, 2) - 0.5) * 0.1, 0.78);
});
writePng('square_brick_floor_diff_1k.jpg', squareFloor.rgb);

const brickFloor04 = makeImage((u, v) => {
  const b = brickPattern(u, v, 8, 4, 0x7a4e39, 0x41322a, true, 831);
  const base = b.cellId > 0.66 ? 0x84563e : b.cellId > 0.33 ? 0x71462f : 0x8f6146;
  const fine = fbm(u, v, 44, 833, 2);
  if (b.mortar) return rgb(58, 46, 38, 0.22, 0.94);
  const [r, g, bl] = shift(base, b.shade + (fine - 0.5) * 24);
  return rgb(r, g, bl, b.h + (fine - 0.5) * 0.1, 0.8);
});
writePng('brick_floor_04_diff_1k.jpg', brickFloor04.rgb);

const herringbone = makeImage((u, v) => {
  // Approximate herringbone: 90-degree alternating brick strips.
  const s = 8;
  const U = u * s, V = v * s;
  const diag = Math.floor((U + V));
  const horizontal = ((diag % 4) + 4) % 4 < 2;
  let bx, by, len, wid;
  if (horizontal) {
    const row = Math.floor(V);
    const col = Math.floor((U + row) * 0.5);
    const fx = frac((U + row) * 0.5), fy = frac(V);
    bx = fx; by = fy; len = 2; wid = 1;
  } else {
    const col = Math.floor(U);
    const row = Math.floor((V + col) * 0.5);
    const fx = frac(U), fy = frac((V + col) * 0.5);
    bx = fy; by = fx; len = 2; wid = 1;
  }
  const mortar = bx < 0.045 || bx > 0.955 || by < 0.09 || by > 0.91;
  const seed = (Math.floor(U * 2) * 17 + Math.floor(V * 2) * 31) | 0;
  const wear = (fbm(u, v, 28, 841 + (seed & 7), 3) - 0.5) * 38;
  if (mortar) return rgb(62, 52, 43, 0.22, 0.94);
  const base = hash(seed, seed + 3, 843) > 0.5 ? 0x8b5a3e : 0x78503a;
  const [r, g, b] = shift(base, wear);
  return rgb(r, g, b, 0.7 + (fbm(u, v, 40, 847, 2) - 0.5) * 0.1, 0.8);
});
writePng('herringbone_brick_03_diff_1k.jpg', herringbone.rgb);

const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.jpg'));
console.log(`Generated ${files.length} textures in ${OUT}`);
