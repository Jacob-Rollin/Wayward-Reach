import * as THREE from 'three';

/** Tileable value noise on a unit cell grid. */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const hash = (a: number, b: number): number => {
    const ax = ((a % period) + period) % period;
    const by = ((b % period) + period) % period;
    let h = Math.imul(ax + seed * 17, 374761393) + Math.imul(by + seed * 31, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Small deterministic PRNG for texture marks (mulberry32). */
function rngFor(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

function makeTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 1;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Draws a wrapped canvas mark at (x, y), repeating it across the edges when it
 * comes close to a border so the 128x128 tile remains seamless.
 */
function wrapped(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  margin: number,
  draw: (px: number, py: number) => void,
): void {
  const xs = [x];
  const ys = [y];
  if (x < margin) xs.push(x + size);
  else if (x > size - margin) xs.push(x - size);
  if (y < margin) ys.push(y + size);
  else if (y > size - margin) ys.push(y - size);
  for (const px of xs) {
    for (const py of ys) draw(px, py);
  }
}

function fillNoiseBase(
  ctx: CanvasRenderingContext2D,
  size: number,
  seed: number,
  color: (n: number, u: number, v: number) => [number, number, number],
): void {
  const image = ctx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n =
        tileNoise(u * 5, v * 5, 5, seed) * 0.34 +
        tileNoise(u * 11, v * 11, 11, seed + 7) * 0.28 +
        tileNoise(u * 23, v * 23, 23, seed + 19) * 0.22 +
        tileNoise(u * 47, v * 47, 47, seed + 31) * 0.16;
      const [r, g, b] = color(n, u, v);
      const idx = (y * size + x) * 4;
      image.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      image.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      image.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      image.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

// ---------------------------------------------------------------------------
// Grass / biome ground
// ---------------------------------------------------------------------------

let grassTexture: THREE.CanvasTexture | null = null;
let grassBumpTexture: THREE.CanvasTexture | null = null;

/** Multi-tone organic grass blades, moss patches and soil speckles (tileable). */
export function getGrassTexture(): THREE.CanvasTexture {
  if (grassTexture) return grassTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  grassTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 103, (n) => {
    // Light, multiply-friendly green base so biome vertex colours set the hue.
    const moss = Math.max(0, n - 0.42) * 2.2;
    return [196 + n * 26 - moss * 22, 212 + n * 22 - moss * 6, 164 + n * 24 - moss * 32];
  });
  const rng = rngFor(0x9e3779b1);
  // Soft mossy patches.
  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 14 + rng() * 26;
    const ry = 9 + rng() * 18;
    const shade = rng() < 0.5 ? 'rgba(108,142,80,0.20)' : 'rgba(150,164,92,0.16)';
    wrapped(ctx, size, x, y, rx + 2, (px, py) => {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Soil speckles and tiny stones.
  for (let i = 0; i < 190; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.7 + rng() * 1.8;
    wrapped(ctx, size, x, y, 4, (px, py) => {
      ctx.fillStyle = rng() < 0.55 ? 'rgba(116,96,68,0.28)' : 'rgba(72,86,54,0.26)';
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.5, r, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Grass blades in several tones, short tapered strokes.
  const bladeColors = [
    'rgba(92,128,66,0.66)',
    'rgba(118,154,82,0.58)',
    'rgba(154,180,104,0.55)',
    'rgba(72,108,58,0.55)',
    'rgba(178,193,118,0.48)',
    'rgba(132,148,78,0.5)',
  ];
  for (let i = 0; i < 620; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 4 + rng() * 9;
    const lean = (rng() - 0.5) * 0.95;
    const color = bladeColors[Math.floor(rng() * bladeColors.length)];
    const w = 0.9 + rng() * 1.2;
    wrapped(ctx, size, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + lean * len * 0.35, py - len * 0.6, px + lean * len, py - len);
      ctx.stroke();
    });
  }
  // A few pale dry stalks for contrast.
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 7;
    wrapped(ctx, size, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = 'rgba(214,204,150,0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rng() - 0.5) * 5, py - len);
      ctx.stroke();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

/** Height map for the grass ground (blades raised, soil dimpled). */
export function getGrassBumpTexture(): THREE.CanvasTexture {
  if (grassBumpTexture) return grassBumpTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), false);
  grassBumpTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 211, (n) => {
    const v = 112 + n * 42;
    return [v, v, v];
  });
  const rng = rngFor(0x51ed270b);
  for (let i = 0; i < 540; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 4 + rng() * 10;
    const lean = (rng() - 0.5) * 0.9;
    const bright = rng() < 0.72;
    const gray = bright ? 180 + Math.floor(rng() * 55) : 70 + Math.floor(rng() * 35);
    const w = 0.9 + rng() * 1.1;
    wrapped(ctx, size, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = `rgba(${gray},${gray},${gray},0.65)`;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + lean * len * 0.35, py - len * 0.6, px + lean * len, py - len);
      ctx.stroke();
    });
  }
  for (let i = 0; i < 120; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.8 + rng() * 1.7;
    wrapped(ctx, size, x, y, 4, (px, py) => {
      ctx.fillStyle = 'rgba(52,52,52,0.5)';
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.4, r, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------------------
// Dirt roads and cobblestone
// ---------------------------------------------------------------------------

let roadTexture: THREE.CanvasTexture | null = null;
let roadBumpTexture: THREE.CanvasTexture | null = null;

/** Packed earth with pebbles, grit and subtle worn wheel ruts (tileable). */
export function getRoadTexture(): THREE.CanvasTexture {
  if (roadTexture) return roadTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  roadTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 307, (n) => {
    const grit = (n - 0.5) * 34;
    return [226 + grit, 206 + grit * 0.9, 166 + grit * 0.75];
  });
  const rng = rngFor(0x2545f491);
  // Soft wheel ruts: two darker bands with a pale compressed edge.
  for (const cx of [size * 0.28, size * 0.72]) {
    const grad = ctx.createLinearGradient(cx - 26, 0, cx + 26, 0);
    grad.addColorStop(0, 'rgba(114,92,62,0)');
    grad.addColorStop(0.28, 'rgba(114,92,62,0.16)');
    grad.addColorStop(0.5, 'rgba(94,74,48,0.28)');
    grad.addColorStop(0.72, 'rgba(114,92,62,0.16)');
    grad.addColorStop(1, 'rgba(114,92,62,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 26, 0, 52, size);
    ctx.fillStyle = 'rgba(236,218,176,0.15)';
    ctx.fillRect(cx - 34, 0, 6, size);
    ctx.fillRect(cx + 28, 0, 6, size);
  }
  // Earth mottling and sparse grass flecks from the bordering meadow.
  for (let i = 0; i < 110; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 3 + rng() * 9;
    const ry = 2 + rng() * 5;
    const color = rng() < 0.55 ? 'rgba(140,116,80,0.20)' : 'rgba(224,208,170,0.18)';
    wrapped(ctx, size, x, y, rx + 2, (px, py) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  for (let i = 0; i < 46; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 3 + rng() * 5;
    wrapped(ctx, size, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(103,132,72,0.42)' : 'rgba(129,148,86,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rng() - 0.5) * 4, py - len);
      ctx.stroke();
    });
  }
  // Embedded pebbles and broken stones.
  const pebbleColors = ['#dccba3', '#cbb891', '#e8dbb9', '#b5a382', '#d1bc94', '#a6967d'];
  for (let i = 0; i < 190; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 1.4 + rng() * 4.2;
    const ry = rx * (0.55 + rng() * 0.35);
    const rot = rng() * Math.PI;
    const color = pebbleColors[Math.floor(rng() * pebbleColors.length)];
    wrapped(ctx, size, x, y, rx + 3, (px, py) => {
      ctx.fillStyle = 'rgba(84,68,46,0.35)';
      ctx.beginPath();
      ctx.ellipse(px + 1.1, py + 1.4, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,245,220,0.3)';
      ctx.beginPath();
      ctx.ellipse(px - rx * 0.25, py - ry * 0.3, rx * 0.45, ry * 0.4, rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

/** Pebble/rut height map for dirt and cobble road strips. */
export function getRoadBumpTexture(): THREE.CanvasTexture {
  if (roadBumpTexture) return roadBumpTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), false);
  roadBumpTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 409, (n) => {
    const v = 120 + n * 34;
    return [v, v, v];
  });
  // Ruts dip into the height field.
  for (const cx of [size * 0.28, size * 0.72]) {
    const grad = ctx.createLinearGradient(cx - 24, 0, cx + 24, 0);
    grad.addColorStop(0, 'rgba(40,40,40,0)');
    grad.addColorStop(0.5, 'rgba(40,40,40,0.55)');
    grad.addColorStop(1, 'rgba(40,40,40,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 24, 0, 48, size);
  }
  const rng = rngFor(0x7f4a7c15);
  for (let i = 0; i < 190; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 1.4 + rng() * 4.2;
    const ry = rx * (0.55 + rng() * 0.35);
    const rot = rng() * Math.PI;
    const gray = 185 + Math.floor(rng() * 55);
    wrapped(ctx, size, x, y, rx + 3, (px, py) => {
      ctx.fillStyle = 'rgba(40,40,40,0.45)';
      ctx.beginPath();
      ctx.ellipse(px + 1.2, py + 1.4, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgb(${gray},${gray},${gray})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

let cobbleTexture: THREE.CanvasTexture | null = null;
let cobbleBumpTexture: THREE.CanvasTexture | null = null;

/** Worn rounded cobblestones in mortar for the village plaza and walkways. */
export function getCobbleTexture(): THREE.CanvasTexture {
  if (cobbleTexture) return cobbleTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  cobbleTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 523, (n) => {
    const v = 112 + n * 28;
    return [v, v - 2, v - 8];
  });
  const rng = rngFor(0x1b873593);
  const rows = 7;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const tones = ['#c9c3b6', '#b6b1a6', '#d6cfbf', '#ada99e', '#c0baad', '#ded7c7', '#a6a297'];
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = 0; c < cols; c++) {
      const cx = (c * colW + offset + colW * 0.5) % size;
      const cy = r * rowH + rowH * 0.5;
      const w = colW * (0.77 + rng() * 0.12);
      const h = rowH * (0.74 + rng() * 0.12);
      const tone = tones[Math.floor(rng() * tones.length)];
      const tilt = (rng() - 0.5) * 0.25;
      wrapped(ctx, size, cx, cy, 32, (px, py) => {
        // Drop shadow in the mortar.
        ctx.fillStyle = 'rgba(50,46,40,0.55)';
        roundRect(ctx, px - w / 2 + 1.5, py - h / 2 + 2, w, h, 10 + rng() * 5);
        ctx.fill();
        ctx.fillStyle = tone;
        roundRect(ctx, px - w / 2, py - h / 2, w, h, 10 + rng() * 4);
        ctx.fill();
        // Hilltop highlight and chipped edge.
        ctx.fillStyle = 'rgba(255,250,236,0.16)';
        roundRect(ctx, px - w * 0.33, py - h * 0.34, w * 0.5, h * 0.28, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(60,56,50,0.18)';
        ctx.beginPath();
        ctx.ellipse(px - w * 0.22, py + h * 0.2, w * 0.2, h * 0.14, tilt, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  // Fine moss/soil in the grout lines.
  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.8 + rng() * 1.8;
    wrapped(ctx, size, x, y, 4, (px, py) => {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(90,110,72,0.22)' : 'rgba(40,38,34,0.22)';
      ctx.fillRect(px, py, r, r);
    });
  }
  texture.needsUpdate = true;
  return texture;
}

export function getCobbleBumpTexture(): THREE.CanvasTexture {
  if (cobbleBumpTexture) return cobbleBumpTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), false);
  cobbleBumpTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 613, (n) => {
    const v = 40 + n * 26;
    return [v, v, v];
  });
  const rng = rngFor(0x8f1bbcdc);
  const rows = 7;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = 0; c < cols; c++) {
      const cx = (c * colW + offset + colW * 0.5) % size;
      const cy = r * rowH + rowH * 0.5;
      const w = colW * (0.77 + rng() * 0.12);
      const h = rowH * (0.74 + rng() * 0.12);
      const gray = 185 + Math.floor(rng() * 50);
      const grad = rng() * 4;
      wrapped(ctx, size, cx, cy, 32, (px, py) => {
        const g = ctx.createRadialGradient(px - w * 0.12, py - h * 0.15, 2, px, py, w * 0.68);
        g.addColorStop(0, `rgb(${Math.min(255, gray + 32)},${Math.min(255, gray + 32)},${Math.min(255, gray + 32)})`);
        g.addColorStop(0.75, `rgb(${gray},${gray},${gray})`);
        g.addColorStop(1, `rgb(${Math.max(0, gray - 70)},${Math.max(0, gray - 70)},${Math.max(0, gray - 70)})`);
        ctx.fillStyle = g;
        roundRect(ctx, px - w / 2, py - h / 2, w, h, 10 + grad);
        ctx.fill();
      });
    }
  }
  texture.needsUpdate = true;
  return texture;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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

// ---------------------------------------------------------------------------
// Wood planks and rough-hewn stone brick
// ---------------------------------------------------------------------------

let woodTexture: THREE.CanvasTexture | null = null;
let woodBumpTexture: THREE.CanvasTexture | null = null;

/** Warm wood-grain plank texture with seams and dark nail dots (tileable). */
export function getWoodTexture(): THREE.CanvasTexture {
  if (woodTexture) return woodTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  woodTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 709, (n) => {
    const grain = (n - 0.5) * 34;
    return [238 + grain, 220 + grain * 0.86, 190 + grain * 0.7];
  });
  const rng = rngFor(0x2545f493);
  const planks = 4;
  const plankW = size / planks;
  // Plank tone bands.
  const tones = [
    'rgba(255,232,192,0.16)',
    'rgba(120,84,46,0.14)',
    'rgba(236,206,160,0.12)',
    'rgba(150,108,62,0.12)',
  ];
  for (let p = 0; p < planks; p++) {
    ctx.fillStyle = tones[p % tones.length];
    ctx.fillRect(p * plankW, 0, plankW, size);
  }
  // Wavy wood grain running along the plank length.
  for (let p = 0; p < planks; p++) {
    const x0 = p * plankW;
    for (let i = 0; i < 30; i++) {
      const gx = x0 + 5 + rng() * (plankW - 10);
      const startY = rng() * size;
      const len = 22 + rng() * 70;
      const amp = 1.2 + rng() * 2.8;
      const dark = rng() < 0.6;
      const alpha = 0.12 + rng() * 0.24;
      const lw = 0.7 + rng() * 1.5;
      wrapped(ctx, size, gx, startY, len + 8, (px, py) => {
        ctx.strokeStyle = dark ? `rgba(112,74,38,${alpha})` : `rgba(255,236,198,${alpha})`;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let k = 1; k <= 6; k++) {
          const t = k / 6;
          ctx.lineTo(px + Math.sin(t * Math.PI * 2 + i) * amp, py + len * t);
        }
        ctx.stroke();
      });
    }
    // Occasional knot.
    if (p % 2 === 0) {
      const kx = x0 + plankW * (0.35 + rng() * 0.3);
      const ky = (0.22 + p * 0.21) * size;
      const kr = 5 + rng() * 3;
      wrapped(ctx, size, kx, ky, kr + 4, (px, py) => {
        ctx.fillStyle = 'rgba(99,64,32,0.5)';
        ctx.beginPath();
        ctx.ellipse(px, py, kr * 0.65, kr, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,82,44,0.44)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(px, py, kr * 1.1, kr * 1.6, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    // Plank seams (dark groove plus a thin sunlit lip).
    const seamX = p * plankW;
    ctx.fillStyle = 'rgba(42,28,16,0.86)';
    ctx.fillRect(seamX - 2, 0, 4, size);
    ctx.fillStyle = 'rgba(255,235,196,0.28)';
    ctx.fillRect(seamX + 2, 0, 1.4, size);
    ctx.fillStyle = 'rgba(36,24,14,0.8)';
    ctx.fillRect(seamX + size - 2, 0, 2, size);
    // Dark nail dots near the plank ends.
    for (const ny of [15, size - 15]) {
      for (const nx of [seamX + plankW * 0.28, seamX + plankW * 0.72]) {
        wrapped(ctx, size, nx, ny, 5, (px, py) => {
          ctx.fillStyle = 'rgba(38,29,22,0.9)';
          ctx.beginPath();
          ctx.arc(px, py, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,242,214,0.4)';
          ctx.beginPath();
          ctx.arc(px - 0.7, py - 0.7, 0.75, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
  }
  // Cross-grain saw marks and speckles.
  for (let i = 0; i < 70; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 3 + rng() * 6;
    wrapped(ctx, size, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = 'rgba(96,66,36,0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + len, py + (rng() - 0.5) * 2);
      ctx.stroke();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

export function getWoodBumpTexture(): THREE.CanvasTexture {
  if (woodBumpTexture) return woodBumpTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), false);
  woodBumpTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 811, (n) => {
    const v = 155 + n * 40;
    return [v, v, v];
  });
  const rng = rngFor(0x165667b1);
  const planks = 4;
  const plankW = size / planks;
  for (let p = 0; p < planks; p++) {
    const x0 = p * plankW;
    for (let i = 0; i < 22; i++) {
      const gx = x0 + 5 + rng() * (plankW - 10);
      const startY = rng() * size;
      const len = 24 + rng() * 64;
      const amp = 1 + rng() * 2.2;
      const gray = rng() < 0.55 ? 105 : 215;
      wrapped(ctx, size, gx, startY, len + 8, (px, py) => {
        ctx.strokeStyle = `rgba(${gray},${gray},${gray},0.5)`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let k = 1; k <= 5; k++) {
          const t = k / 5;
          ctx.lineTo(px + Math.sin(t * Math.PI * 2 + i) * amp, py + len * t);
        }
        ctx.stroke();
      });
    }
    ctx.fillStyle = 'rgb(20,20,20)';
    ctx.fillRect(x0 - 2.2, 0, 4.4, size);
    for (const ny of [15, size - 15]) {
      for (const nx of [x0 + plankW * 0.28, x0 + plankW * 0.72]) {
        wrapped(ctx, size, nx, ny, 5, (px, py) => {
          ctx.fillStyle = 'rgb(34,34,34)';
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
  }
  texture.needsUpdate = true;
  return texture;
}

let stoneBrickTexture: THREE.CanvasTexture | null = null;
let stoneBrickBumpTexture: THREE.CanvasTexture | null = null;

/** Rough-hewn stone brick courses with mortar lines, chips and cracks. */
export function getStoneBrickTexture(): THREE.CanvasTexture {
  if (stoneBrickTexture) return stoneBrickTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  stoneBrickTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 907, (n) => {
    const v = 96 + n * 26;
    return [v, v - 2, v - 6];
  });
  const rng = rngFor(0x85ebca6b);
  const rows = 4;
  const rowH = size / rows;
  const tones = ['#d2cbbb', '#bbb5a9', '#ddd5c2', '#aca89f', '#c7c0b2', '#d6cebd'];
  for (let r = 0; r < rows - 1; r++) {
    // Leave the bottom row for wrapped stones so the vertical tile is seamless.
    drawBrickRow(ctx, r, rows, rowH, size, tones, rng, false);
  }
  // Final row drawn with wrapping across the bottom edge.
  drawBrickRow(ctx, rows - 1, rows, rowH, size, tones, rng, true);
  // Mortar horizontal seams + edge wrap.
  ctx.fillStyle = 'rgba(48,44,38,0.82)';
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * rowH - 2.5, size, 5);
  // Pitting, chips and hairline cracks.
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.7 + rng() * 2.1;
    wrapped(ctx, size, x, y, 4, (px, py) => {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(56,52,46,0.35)' : 'rgba(230,222,200,0.22)';
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.4, r, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  for (let i = 0; i < 14; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 10 + rng() * 22;
    wrapped(ctx, size, x, y, len + 2, (px, py) => {
      ctx.strokeStyle = 'rgba(50,46,40,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rng() - 0.5) * 8, py + len * 0.7);
      ctx.lineTo(px + (rng() - 0.5) * 10, py + len);
      ctx.stroke();
    });
  }
  // Moss tucked into some mortar joints.
  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const y = Math.round(rng() * rows) * rowH + (rng() - 0.5) * 5;
    const w = 4 + rng() * 14;
    wrapped(ctx, size, x, y, w + 2, (px, py) => {
      ctx.fillStyle = 'rgba(96,118,72,0.4)';
      ctx.fillRect(px - w / 2, py - 1.4, w, 2.8);
    });
  }
  texture.needsUpdate = true;
  return texture;
}

function drawBrickRow(
  ctx: CanvasRenderingContext2D,
  row: number,
  rows: number,
  rowH: number,
  size: number,
  tones: string[],
  rng: () => number,
  wrapBottom: boolean,
): void {
  const y = row * rowH + 3;
  const h = rowH - 6;
  let x = row % 2 === 0 ? 0 : -34 - rng() * 14;
  while (x < size) {
    const w = 54 + rng() * 42;
    const tone = tones[Math.floor(rng() * tones.length)];
    const drawBrick = (px: number, py: number): void => {
      ctx.fillStyle = 'rgba(44,40,34,0.6)';
      ctx.fillRect(px + 1, py + 1.5, w - 2, h);
      ctx.fillStyle = tone;
      ctx.fillRect(px, py, w - 3, h - 1);
      // Rough-hewn facet tones.
      ctx.fillStyle = 'rgba(255,248,226,0.18)';
      ctx.fillRect(px + 2, py + 1.5, w - 8, 4);
      ctx.fillStyle = 'rgba(52,48,42,0.16)';
      ctx.fillRect(px + 2, py + h - 7, w - 8, 5);
      // Chipped corners.
      ctx.fillStyle = 'rgba(52,48,42,0.32)';
      ctx.fillRect(px + w - 11, py, 5, 5 + rng() * 4);
      ctx.fillRect(px + 3, py + h - 7, 4 + rng() * 4, 4);
    };
    if (wrapBottom && y + h > size) {
      drawBrick(x, y);
      drawBrick(x, y - size);
    } else {
      drawBrick(x, y);
    }
    // Wrap bricks that cross the left/right edge.
    if (x < 0) drawBrick(x + size, y);
    else if (x + w > size) drawBrick(x - size, y);
    x += w;
  }
}

export function getStoneBrickBumpTexture(): THREE.CanvasTexture {
  if (stoneBrickBumpTexture) return stoneBrickBumpTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), false);
  stoneBrickBumpTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 1013, (n) => {
    const v = 40 + n * 28;
    return [v, v, v];
  });
  const rng = rngFor(0xc2b2ae35);
  const rows = 4;
  const rowH = size / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rowH + 3;
    const h = rowH - 6;
    let x = row % 2 === 0 ? 0 : -34 - rng() * 14;
    while (x < size) {
      const w = 54 + rng() * 42;
      const base = 178 + Math.floor(rng() * 46);
      const drawBrick = (px: number, py: number): void => {
        const g = ctx.createLinearGradient(0, py, 0, py + h);
        g.addColorStop(0, `rgb(${Math.min(255, base + 26)},${Math.min(255, base + 26)},${Math.min(255, base + 26)})`);
        g.addColorStop(0.55, `rgb(${base},${base},${base})`);
        g.addColorStop(1, `rgb(${Math.max(0, base - 40)},${Math.max(0, base - 40)},${Math.max(0, base - 40)})`);
        ctx.fillStyle = 'rgb(18,18,18)';
        ctx.fillRect(px + 1, py + 1, w - 2, h);
        ctx.fillStyle = g;
        ctx.fillRect(px + 2, py + 1.5, w - 7, h - 3);
        // Pocked face.
        ctx.fillStyle = 'rgba(40,40,40,0.45)';
        ctx.fillRect(px + w * 0.2, py + h * 0.35, 4, 3);
        ctx.fillRect(px + w * 0.6, py + h * 0.6, 5, 2.5);
      };
      if (y + h > size) {
        drawBrick(x, y);
        drawBrick(x, y - size);
      } else {
        drawBrick(x, y);
      }
      if (x < 0) drawBrick(x + size, y);
      else if (x + w > size) drawBrick(x - size, y);
      x += w;
    }
  }
  // Mortar joints dark.
  ctx.fillStyle = 'rgb(20,20,20)';
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * rowH - 2.5, size, 5);
  texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------------------
// Legacy grain + water + foam
// ---------------------------------------------------------------------------

let groundGrainTexture: THREE.CanvasTexture | null = null;

/** Subtle tileable soil / grass grain multiplied over vertex colours. */
export function getGroundGrainTexture(): THREE.CanvasTexture {
  if (groundGrainTexture) return groundGrainTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  groundGrainTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  fillNoiseBase(ctx, size, 103, (n) => {
    const value = 228 + (n - 0.5) * 28;
    return [value + 2, value, value - 3];
  });
  texture.needsUpdate = true;
  return texture;
}

let waterTexture: THREE.CanvasTexture | null = null;
let waterBumpTexture: THREE.CanvasTexture | null = null;

/** Stylized tileable ripple and glint map scrolled across rivers and ponds. */
export function getWaterTexture(): THREE.CanvasTexture {
  if (waterTexture) return waterTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  waterTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const waveA = Math.sin((u * 3 + v * 2) * Math.PI * 2 + Math.sin(v * Math.PI * 4) * 0.9);
      const waveB = Math.sin((u * -2 + v * 5) * Math.PI * 2 + 1.7);
      const waveC = Math.sin((u * 5 + v * -3) * Math.PI * 2 + 0.4 + Math.sin(u * Math.PI * 2) * 0.7);
      const noise = tileNoise(u * 8, v * 8, 8, 19);
      const ridge = Math.max(0, waveA * 0.45 + waveB * 0.3 + waveC * 0.18 + (noise - 0.5) * 0.65);
      const shimmer = Math.pow(ridge, 1.55);
      const deep = Math.max(0, 1 - ridge * 1.25);
      const idx = (y * size + x) * 4;
      image.data[idx] = Math.max(0, Math.min(255, 64 + shimmer * 170 - deep * 22));
      image.data[idx + 1] = Math.max(0, Math.min(255, 148 + shimmer * 96 - deep * 14));
      image.data[idx + 2] = Math.max(0, Math.min(255, 178 + shimmer * 70 - deep * 10));
      image.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Stylized elongated glints riding the ripple crests.
  const rng = rngFor(0x9e3779b9);
  for (let i = 0; i < 46; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 4 + rng() * 12;
    wrapped(ctx, size, x, y, w + 2, (px, py) => {
      ctx.fillStyle = `rgba(232,255,255,${0.3 + rng() * 0.3})`;
      roundRect(ctx, px, py, w, 1.5 + rng() * 1.5, 1.5);
      ctx.fill();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

/** Tileable ripple height map for glossy bump-lit water waves. */
export function getWaterBumpTexture(): THREE.CanvasTexture {
  if (waterBumpTexture) return waterBumpTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), false);
  waterBumpTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const waveA = Math.sin((u * 3 + v * 2) * Math.PI * 2 + Math.sin(v * Math.PI * 4) * 0.9);
      const waveB = Math.sin((u * -2 + v * 5) * Math.PI * 2 + 1.7);
      const waveC = Math.sin((u * 5 + v * -3) * Math.PI * 2 + 0.4 + Math.sin(u * Math.PI * 2) * 0.7);
      const waveD = Math.sin((u * 7 + v * 4) * Math.PI * 2 + 2.3);
      const h = 0.42 + waveA * 0.23 + waveB * 0.18 + waveC * 0.1 + waveD * 0.07;
      const gray = Math.max(0, Math.min(255, Math.round(h * 255)));
      const idx = (y * size + x) * 4;
      image.data[idx] = gray;
      image.data[idx + 1] = gray;
      image.data[idx + 2] = gray;
      image.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.needsUpdate = true;
  return texture;
}

let foamTexture: THREE.CanvasTexture | null = null;

/** Bright patchy white foam band; U runs along the shore and V across the band. */
export function getFoamTexture(): THREE.CanvasTexture {
  if (foamTexture) return foamTexture;
  const size = 128;
  const made = makeCanvas(size, size);
  const texture = makeTexture(made?.canvas ?? document.createElement('canvas'), true);
  texture.wrapT = THREE.ClampToEdgeWrapping;
  foamTexture = texture;
  if (!made) return texture;
  const { ctx } = made;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const band = Math.max(0, 1 - Math.abs(v - 0.5) * 2);
    const core = Math.pow(band, 0.65);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileNoise(u * 10, v * 4, 10, 37) * 0.52 + tileNoise(u * 24, v * 7, 24, 59) * 0.48;
      const lace = Math.max(0, n * 0.82 + core * 0.68 - 0.48);
      const alpha = Math.min(1, lace * 2.8) * core;
      const idx = (y * size + x) * 4;
      image.data[idx] = 246;
      image.data[idx + 1] = 255;
      image.data[idx + 2] = 253;
      image.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  // A few bright foam bubbles for a tactile lacy edge.
  const rng = rngFor(0x2c1b3c6d);
  for (let i = 0; i < 36; i++) {
    const u = rng();
    const v = 0.5 + (rng() - 0.5) * 0.36;
    const r = 1.2 + rng() * 2.6;
    const x = u * size;
    const y = v * size;
    ctx.strokeStyle = `rgba(255,255,255,${0.35 + rng() * 0.35})`;
    ctx.lineWidth = 1;
    for (const dx of x < 20 ? [0, size] : x > size - 20 ? [0, -size] : [0]) {
      ctx.beginPath();
      ctx.arc(x + dx, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  texture.needsUpdate = true;
  return texture;
}
