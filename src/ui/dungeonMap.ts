import type { DungeonDef, DungeonId, DungeonMapFeature, DungeonShape } from '../game/dungeons';

/**
 * Top-down plan renderer for the instanced underground dungeons.
 * Draws directly from def.shapes (walls, rooms, corridors) and def.mapFeatures,
 * so the World Map and Mini-Map show the real multi-room layout while underground.
 * Canvas 2D only: no DOM access, no game state.
 */
export interface DungeonPlanClip {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DungeonPlanOptions {
  /** Optional clip rectangle in canvas pixels. */
  clip?: DungeonPlanClip;
  /** Radar mode (small mini-map): fewer tiny marks. */
  compact?: boolean;
}

interface PlanTheme {
  void: string;
  wall: string;
  floor: string;
  floorAlt: string;
  accent: string;
  lava: string;
  lavaHot: string;
}

const THEMES: Record<DungeonId, PlanTheme> = {
  dwarvenDeepMine: {
    void: '#0d0b09',
    wall: '#1b1510',
    floor: '#5a4b3a',
    floorAlt: '#665644',
    accent: '#ffb347',
    lava: '#ff5a1a',
    lavaHot: '#ffd36e',
  },
  shadowCrypt: {
    void: '#090b10',
    wall: '#14171e',
    floor: '#404652',
    floorAlt: '#4a505d',
    accent: '#b088ff',
    lava: '#7a4dff',
    lavaHot: '#d8c2ff',
  },
  goblinWarrens: {
    void: '#110c08',
    wall: '#1d140d',
    floor: '#5b4630',
    floorAlt: '#684f37',
    accent: '#ff9b3d',
    lava: '#ff5a1a',
    lavaHot: '#ffd36e',
  },
  dragonsCaldera: {
    void: '#160808',
    wall: '#120e16',
    floor: '#2c2734',
    floorAlt: '#373040',
    accent: '#ff6a4a',
    lava: '#ff5a1a',
    lavaHot: '#ffd36e',
  },
  robotBunker: {
    void: '#0a0d10',
    wall: '#14181d',
    floor: '#39434d',
    floorAlt: '#434e59',
    accent: '#ffa24a',
    lava: '#ff8a3c',
    lavaHot: '#ffe0a0',
  },
  robotCoolant: {
    void: '#061014',
    wall: '#0d1a20',
    floor: '#243a44',
    floorAlt: '#2c4652',
    accent: '#45d8ff',
    lava: '#1f7f99',
    lavaHot: '#7df3ff',
  },
  robotCoreVault: {
    void: '#0c090c',
    wall: '#171216',
    floor: '#3a3038',
    floorAlt: '#463842',
    accent: '#ff7a4a',
    lava: '#ff4a3a',
    lavaHot: '#ffd36e',
  },
};

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  shape: DungeonShape,
  toX: (localX: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
): void {
  ctx.beginPath();
  if (shape.kind === 'rect') {
    const x = toX(shape.x - shape.halfW);
    const y = toY(shape.z - shape.halfD);
    const w = shape.halfW * 2 * pxPerUnit;
    const h = shape.halfD * 2 * pxPerUnit;
    const r = Math.min(w, h) * 0.14;
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  } else if (shape.kind === 'circle') {
    const cx = toX(shape.x);
    const cy = toY(shape.z);
    const r = shape.r * pxPerUnit;
    ctx.ellipse(cx, cy, r, r, 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(toX(shape.x1), toY(shape.z1));
    ctx.lineTo(toX(shape.x2), toY(shape.z2));
  }
}

/** Traces the capsule as a closed pill outline (for fills and thick wall strokes). */
function traceCapsulePill(
  ctx: CanvasRenderingContext2D,
  shape: Extract<DungeonShape, { kind: 'capsule' }>,
  toX: (localX: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
  growUnits: number,
): void {
  const x1 = toX(shape.x1);
  const y1 = toY(shape.z1);
  const x2 = toX(shape.x2);
  const y2 = toY(shape.z2);
  const r = (shape.r + growUnits) * pxPerUnit;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.arc(x1, y1, r, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.arc(x2, y2, r, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
}

function fillShape(
  ctx: CanvasRenderingContext2D,
  shape: DungeonShape,
  toX: (localX: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
  fill: string,
): void {
  ctx.fillStyle = fill;
  if (shape.kind === 'capsule') {
    traceCapsulePill(ctx, shape, toX, toY, pxPerUnit, 0);
  } else {
    traceShapePath(ctx, shape, toX, toY, pxPerUnit);
  }
  ctx.fill();
}

function strokeWall(
  ctx: CanvasRenderingContext2D,
  shape: DungeonShape,
  toX: (localX: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
  wallPx: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = wallPx;
  ctx.lineJoin = 'round';
  if (shape.kind === 'capsule') {
    traceCapsulePill(ctx, shape, toX, toY, pxPerUnit, 0);
  } else {
    traceShapePath(ctx, shape, toX, toY, pxPerUnit);
  }
  ctx.stroke();
}

function traceStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawFeature(
  ctx: CanvasRenderingContext2D,
  def: DungeonDef,
  f: DungeonMapFeature,
  index: number,
  toX: (localX: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
  theme: PlanTheme,
  compact: boolean,
): void {
  const x = toX(f.x);
  const y = toY(f.z);
  switch (f.kind) {
    case 'torch': {
      if (compact) return;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.3, pxPerUnit * 0.2), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 190, 96, 0.9)';
      ctx.fill();
      break;
    }
    case 'vein': {
      const colors = ['#5be8de', '#6fffe0', '#c07bff'];
      const r = Math.max(2.2, pxPerUnit * 0.62);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = colors[index % colors.length];
      ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#07161a';
      ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.restore();
      break;
    }
    case 'plasma_vein': {
      const r = Math.max(2.2, pxPerUnit * 0.62);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#c08cff';
      ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#1b0d2c';
      ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.restore();
      break;
    }
    case 'core_vein': {
      const r = Math.max(2.2, pxPerUnit * 0.62);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ff935c';
      ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#3c1608';
      ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.restore();
      break;
    }
    case 'laser': {
      const radius = (f.r ?? 8) * pxPerUnit;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 74, 74, 0.55)';
      ctx.lineWidth = Math.max(1, pxPerUnit * 0.14);
      for (let i = -2; i <= 2; i += 1) {
        const off = i * radius * 0.34;
        ctx.beginPath();
        ctx.moveTo(x + off, y - radius);
        ctx.lineTo(x + off, y + radius);
        ctx.moveTo(x - radius, y + off);
        ctx.lineTo(x + radius, y + off);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case 'chest': {
      const r = Math.max(2.1, pxPerUnit * 0.58);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd15c';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#4a2c10';
      ctx.stroke();
      break;
    }
    case 'pillar': {
      if (compact) return;
      const s = Math.max(2.4, pxPerUnit * 0.72);
      ctx.fillStyle = '#9aa1ad';
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#14161c';
      ctx.strokeRect(x - s / 2, y - s / 2, s, s);
      break;
    }
    case 'relic': {
      const r = Math.max(4.2, pxPerUnit * 1.15);
      traceStar(ctx, x, y, r);
      ctx.fillStyle = '#ffd75e';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#5d3c0c';
      ctx.stroke();
      break;
    }
    case 'exit': {
      const r = Math.max(3.4, pxPerUnit * 0.82);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#9ff8ff';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#0d1914';
      ctx.stroke();
      break;
    }
    case 'boss': {
      const r = Math.max(4.6, pxPerUnit * 0.95);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#3a1116';
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, r * 0.22);
      ctx.strokeStyle = '#ff7a6a';
      ctx.stroke();
      // Simple skull glyph.
      ctx.fillStyle = '#ffe9cf';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.14, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - r * 0.28, y + r * 0.12, r * 0.56, r * 0.36);
      ctx.fillStyle = '#2b0d10';
      ctx.beginPath();
      ctx.arc(x - r * 0.2, y - r * 0.14, r * 0.13, 0, Math.PI * 2);
      ctx.arc(x + r * 0.2, y - r * 0.14, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'dais': {
      if (!f.r) break;
      ctx.beginPath();
      ctx.arc(x, y, f.r * pxPerUnit, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.2, pxPerUnit * 0.22);
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.7;
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }
    case 'bridge': {
      if (!f.r) break;
      const half = f.r * pxPerUnit * 0.82;
      ctx.strokeStyle = 'rgba(255, 235, 200, 0.55)';
      ctx.lineWidth = Math.max(1, pxPerUnit * 0.16);
      for (let i = -3; i <= 3; i++) {
        const py = y + i * pxPerUnit * 1.35;
        ctx.beginPath();
        ctx.moveTo(x - half, py);
        ctx.lineTo(x + half, py);
        ctx.stroke();
      }
      break;
    }
    case 'lava': {
      const r = Math.max(2, (f.r ?? 3) * pxPerUnit);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = theme.lava;
      ctx.fill();
      ctx.lineWidth = Math.max(1, pxPerUnit * 0.16);
      ctx.strokeStyle = '#7a1f0c';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = theme.lavaHot;
      ctx.fill();
      break;
    }
    default:
      break;
  }
  void def;
}

/**
 * Draws a top-down plan of `def`.
 * `toX(localX)` and `toY(z)` map dungeon-local coordinates to canvas pixels;
 * `pxPerUnit` is the world-to-pixel scale of that mapping.
 */
export function drawDungeonPlan(
  ctx: CanvasRenderingContext2D,
  def: DungeonDef,
  toX: (localX: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
  opts: DungeonPlanOptions = {},
): void {
  const theme = THEMES[def.id];
  const compact = opts.compact ?? false;
  ctx.save();
  if (opts.clip) {
    ctx.beginPath();
    ctx.rect(opts.clip.x, opts.clip.y, opts.clip.w, opts.clip.h);
    ctx.clip();
    ctx.fillStyle = theme.void;
    ctx.fillRect(opts.clip.x, opts.clip.y, opts.clip.w, opts.clip.h);
  }

  // Lava pools sit under the obsidian floors.
  for (const f of def.mapFeatures) {
    if (f.kind !== 'lava') continue;
    drawFeature(ctx, def, f, 0, toX, toY, pxPerUnit, theme, compact);
  }

  // 1) Thick dark rock walls around every shape (outer band survives after floors).
  const wallPx = Math.max(compact ? 2.6 : 3.2, pxPerUnit * (compact ? 1.1 : 1.35));
  for (const shape of def.shapes) {
    ctx.save();
    if (opts.clip) {
      ctx.beginPath();
      ctx.rect(opts.clip.x - 4, opts.clip.y - 4, opts.clip.w + 8, opts.clip.h + 8);
      ctx.clip();
    }
    strokeWall(ctx, shape, toX, toY, pxPerUnit, wallPx * 2, theme.wall);
    ctx.restore();
  }

  // 2) Stone floors covering the inside of every shape; overlapping rooms merge.
  for (const shape of def.shapes) {
    fillShape(ctx, shape, toX, toY, pxPerUnit, theme.floor);
  }
  // Subtle alternating shade on the second half of the shapes for depth.
  for (let i = 0; i < def.shapes.length; i++) {
    if (i % 2 === 0) continue;
    ctx.save();
    ctx.globalAlpha = 0.35;
    fillShape(ctx, def.shapes[i], toX, toY, pxPerUnit, theme.floorAlt);
    ctx.restore();
  }

  // 3) Thin accent floor trim, clipped inside the floors so openings stay open.
  const trimPx = Math.max(1, pxPerUnit * 0.2);
  for (const shape of def.shapes) {
    if (shape.kind === 'capsule') continue;
    traceShapePath(ctx, shape, toX, toY, pxPerUnit);
    ctx.lineWidth = trimPx;
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.26;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const shape of def.shapes) {
    if (shape.kind !== 'capsule') continue;
    ctx.beginPath();
    ctx.moveTo(toX(shape.x1), toY(shape.z1));
    ctx.lineTo(toX(shape.x2), toY(shape.z2));
    ctx.lineWidth = trimPx;
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.22;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 4) Faint flagstone hints inside the clip for the full map.
  if (!compact && opts.clip) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(opts.clip.x, opts.clip.y, opts.clip.w, opts.clip.h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    const step = Math.max(10, pxPerUnit * 4.5);
    const x0 = opts.clip.x - ((opts.clip.x - toX(0)) % step + step) % step;
    const y0 = opts.clip.y - ((opts.clip.y - toY(0)) % step + step) % step;
    for (let gx = x0; gx < opts.clip.x + opts.clip.w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, opts.clip.y);
      ctx.lineTo(gx, opts.clip.y + opts.clip.h);
      ctx.stroke();
    }
    for (let gy = y0; gy < opts.clip.y + opts.clip.h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(opts.clip.x, gy);
      ctx.lineTo(opts.clip.x + opts.clip.w, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5) Features: exit, boss, relic, chests, veins, pillars, torches, dais, bridge.
  let veinIndex = 0;
  for (const f of def.mapFeatures) {
    if (f.kind === 'lava' || f.kind === 'entry') continue;
    drawFeature(ctx, def, f, veinIndex, toX, toY, pxPerUnit, theme, compact);
    if (f.kind === 'vein') veinIndex++;
  }

  ctx.restore();
}
