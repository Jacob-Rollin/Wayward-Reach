import {
  COOLANT_BRIDGES,
  COOLANT_RIVER_HALF_WIDTH,
  COOLANT_RIVER_SAMPLES,
  ROBOT_BOUNDS,
  ROBOT_HUB,
  ROBOT_LAYOUT,
  ROBOT_ROADS,
  ROBOT_ZONES,
} from '../game/robotLayout';
import { drawPlayerArrow, type MapSnapshot } from './mapRenderer';

export interface LatticeMapOptions {
  /** Radar mode (small mini-map): fewer labels and tiny marks. */
  compact?: boolean;
  /** Skip the player arrow so the mini-map can draw its own centred arrow. */
  hidePlayer?: boolean;
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.rect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, r * 0.16);
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: CanvasTextAlign = 'center',
): void {
  ctx.save();
  ctx.font = `800 ${size}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, size * 0.38);
  ctx.strokeStyle = 'rgba(4, 10, 18, 0.92)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Dark-slate & cyan-grid Iron Lattice Sector Map.
 * `toX` / `toY` map world coordinates to canvas pixels; `pxPerUnit` is the world scale.
 */
export function drawLatticeMap(
  ctx: CanvasRenderingContext2D,
  snapshot: MapSnapshot,
  toX: (x: number) => number,
  toY: (z: number) => number,
  pxPerUnit: number,
  opts: LatticeMapOptions = {},
): void {
  const compact = opts.compact ?? false;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Cyan sector grid.
  const step = compact ? 40 : 20;
  ctx.beginPath();
  for (let gx = ROBOT_BOUNDS.minX; gx <= ROBOT_BOUNDS.maxX; gx += step) {
    ctx.moveTo(toX(gx), toY(ROBOT_BOUNDS.minZ));
    ctx.lineTo(toX(gx), toY(ROBOT_BOUNDS.maxZ));
  }
  for (let gz = ROBOT_BOUNDS.minZ; gz <= ROBOT_BOUNDS.maxZ; gz += step) {
    ctx.moveTo(toX(ROBOT_BOUNDS.minX), toY(gz));
    ctx.lineTo(toX(ROBOT_BOUNDS.maxX), toY(gz));
  }
  ctx.strokeStyle = compact ? 'rgba(56, 189, 248, 0.08)' : 'rgba(56, 189, 248, 0.13)';
  ctx.lineWidth = compact ? 0.8 : 1;
  ctx.stroke();

  // Zone platforms (Silicon Canyon, Rust Wastes, Aether Crystal Grove, Reactor Citadel).
  for (const zone of ROBOT_ZONES) {
    const cx = toX(zone.x);
    const cy = toY(zone.z);
    const rx = zone.rx * pxPerUnit;
    const rz = zone.rz * pxPerUnit;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rz, 0, 0, Math.PI * 2);
    ctx.fillStyle = zone.id === 'citadel' ? 'rgba(51, 28, 46, 0.82)' : 'rgba(15, 23, 42, 0.78)';
    ctx.fill();
    ctx.lineWidth = compact ? 1.2 : 2;
    ctx.strokeStyle =
      zone.id === 'citadel'
        ? 'rgba(255, 122, 74, 0.55)'
        : zone.id === 'aether'
          ? 'rgba(168, 85, 247, 0.5)'
          : 'rgba(56, 189, 248, 0.42)';
    ctx.stroke();
    if (!compact) {
      label(ctx, zone.name.toUpperCase(), cx, cy - rz + Math.max(9, 12), '#a5f3fc', 12);
    }
  }

  // Coolant river energy conduit.
  ctx.beginPath();
  for (let i = 0; i < COOLANT_RIVER_SAMPLES.length; i++) {
    const p = COOLANT_RIVER_SAMPLES[i];
    if (i === 0) ctx.moveTo(toX(p.x), toY(p.z));
    else ctx.lineTo(toX(p.x), toY(p.z));
  }
  ctx.lineWidth = Math.max(2, COOLANT_RIVER_HALF_WIDTH * 2 * pxPerUnit);
  ctx.strokeStyle = '#0e7490';
  ctx.stroke();
  ctx.lineWidth = Math.max(1, COOLANT_RIVER_HALF_WIDTH * 1.1 * pxPerUnit);
  ctx.strokeStyle = 'rgba(125, 243, 255, 0.65)';
  ctx.stroke();

  // Energy conduits linking the hub to the Aether nodes and the Core.
  ctx.save();
  ctx.setLineDash([Math.max(3, pxPerUnit * 1.4), Math.max(3, pxPerUnit * 1.2)]);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.lineWidth = Math.max(1, pxPerUnit * 0.28);
  for (const node of ROBOT_LAYOUT.aetherNodes) {
    ctx.beginPath();
    ctx.moveTo(toX(ROBOT_HUB.x), toY(ROBOT_HUB.z));
    ctx.lineTo(toX(node.x), toY(node.z));
    ctx.stroke();
  }
  for (const node of ROBOT_LAYOUT.coreNodes) {
    ctx.beginPath();
    ctx.moveTo(toX(ROBOT_HUB.x), toY(ROBOT_HUB.z));
    ctx.lineTo(toX(node.x), toY(node.z));
    ctx.stroke();
  }
  ctx.restore();

  // Steel walkways / roads.
  for (const road of ROBOT_ROADS) {
    ctx.beginPath();
    for (let i = 0; i < road.points.length; i++) {
      const p = road.points[i];
      if (i === 0) ctx.moveTo(toX(p.x), toY(p.z));
      else ctx.lineTo(toX(p.x), toY(p.z));
    }
    ctx.lineWidth = Math.max(2, road.width * pxPerUnit);
    ctx.strokeStyle = '#334155';
    ctx.stroke();
    ctx.lineWidth = Math.max(1, road.width * pxPerUnit * 0.32);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
    ctx.stroke();
  }

  // Bridges across the coolant river.
  for (const bridge of COOLANT_BRIDGES) {
    const bx = toX(bridge.x);
    const by = toY(bridge.z);
    const len = bridge.length * pxPerUnit;
    const wid = bridge.width * pxPerUnit;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-bridge.angle + Math.PI / 2);
    rounded(ctx, -wid / 2, -len / 2, wid, len, Math.max(1, wid * 0.18));
    ctx.fillStyle = '#94a3b8';
    ctx.fill();
    ctx.lineWidth = Math.max(1, pxPerUnit * 0.22);
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
    ctx.restore();
  }

  // Scrapyard Sanctuary hub platform.
  ctx.beginPath();
  ctx.arc(toX(ROBOT_HUB.x), toY(ROBOT_HUB.z), ROBOT_HUB.radius * pxPerUnit, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 58, 74, 0.9)';
  ctx.fill();
  ctx.lineWidth = compact ? 1.4 : 2.2;
  ctx.strokeStyle = 'rgba(125, 243, 255, 0.78)';
  ctx.stroke();

  // Aether Conduit nodes.
  for (const node of ROBOT_LAYOUT.aetherNodes) {
    const nx = toX(node.x);
    const ny = toY(node.z);
    const r = Math.max(2.2, pxPerUnit * (compact ? 0.75 : 1.05));
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = nx + Math.cos(a) * r;
      const py = ny + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#67e8f9';
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.25);
    ctx.strokeStyle = '#083344';
    ctx.stroke();
  }
  if (!compact && ROBOT_LAYOUT.aetherNodes.length > 0) {
    const n0 = ROBOT_LAYOUT.aetherNodes[0];
    label(ctx, 'Aether Conduits', toX(n0.x), toY(n0.z) - Math.max(10, pxPerUnit * 2.2), '#a5f3fc', 11);
  }

  // Entry Nexus / Return Portal.
  {
    const px = toX(ROBOT_LAYOUT.returnPortal.x);
    const pz = toY(ROBOT_LAYOUT.returnPortal.z);
    const r = Math.max(3.4, pxPerUnit * 1.15);
    ctx.beginPath();
    ctx.arc(px, pz, r * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, pz, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0ea5e9';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.3);
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();
    if (!compact) {
      label(ctx, 'Entry Nexus / Return Portal', px, pz - r - 12, '#e0f2fe', 12);
    }
  }

  // Boss and objective landmarks.
  const mark = (
    x: number,
    z: number,
    name: string,
    fill: string,
    rim: string,
    offset = -12,
  ): void => {
    const px = toX(x);
    const pz = toY(z);
    const r = Math.max(3.4, pxPerUnit * (compact ? 1.0 : 1.35));
    diamond(ctx, px, pz, r, fill, rim);
    if (!compact) label(ctx, name, px, pz + offset, rim, 11.5);
  };
  mark(ROBOT_LAYOUT.arcWarden.x, ROBOT_LAYOUT.arcWarden.z, 'Aether Sentinel', '#1e3a5f', '#67e8f9', 16);
  mark(ROBOT_LAYOUT.overlordPrime.x, ROBOT_LAYOUT.overlordPrime.z, 'Lattice Overlord', '#3b1219', '#ff8f82');
  mark(ROBOT_LAYOUT.coreVault.x, ROBOT_LAYOUT.coreVault.z, 'Core Prime Reactor Heart', '#3b1224', '#ff7a9c', 16);

  // Live "You Are Here" marker.
  if (!opts.hidePlayer) {
    const hx = toX(snapshot.player.x);
    const hy = toY(snapshot.player.z);
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(6, pxPerUnit * 2.0), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(125, 243, 255, 0.22)';
    ctx.fill();
    drawPlayerArrow(ctx, hx, hy, snapshot.player.facing, 0, false, compact ? 0.8 : 1.05);
  }
  ctx.restore();
}

/** Full-screen Iron Lattice Sector Map panel for the M World Map modal. */
export function drawLatticePanel(
  ctx: CanvasRenderingContext2D,
  snapshot: MapSnapshot,
  width: number,
  height: number,
): void {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0c1a2a');
  bg.addColorStop(0.55, '#07111f');
  bg.addColorStop(1, '#040912');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const pad = Math.max(10, Math.min(width, height) * 0.035);
  const px = pad;
  const py = pad;
  const pw = width - pad * 2;
  const ph = height - pad * 2;
  rounded(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = 'rgba(8, 18, 32, 0.94)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
  ctx.stroke();
  rounded(ctx, px + 6, py + 6, pw - 12, ph - 12, 12);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(165, 243, 252, 0.16)';
  ctx.stroke();

  const titleSize = Math.max(17, Math.min(28, Math.round(pw * 0.055)));
  const titleY = py + 22 + titleSize * 0.5;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${titleSize}px 'Palatino Linotype', 'Book Antiqua', Georgia, serif`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(3, 8, 15, 0.92)';
  ctx.strokeText('THE IRON LATTICE · SECTOR MAP', width / 2, titleY);
  ctx.fillStyle = '#a5f3fc';
  ctx.fillText('THE IRON LATTICE · SECTOR MAP', width / 2, titleY);

  const subSize = Math.max(9, Math.min(12, Math.round(pw * 0.025)));
  ctx.font = `600 ${subSize}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Scrapyard Sanctuary · Silicon Canyon · Rust Wastes · Aether Crystal Grove · Reactor Citadel', width / 2, titleY + titleSize * 0.72 + 6);
  ctx.restore();

  const availTop = titleY + titleSize * 0.72 + 28;
  const availBottom = py + ph - 40;
  const span = ROBOT_BOUNDS.maxX - ROBOT_BOUNDS.minX;
  const spanZ = ROBOT_BOUNDS.maxZ - ROBOT_BOUNDS.minZ;
  const scale = Math.max(0.5, Math.min((pw - 90) / span, (availBottom - availTop) / spanZ));
  const originX = width / 2 - (span * scale) / 2;
  const originY = availTop + ((availBottom - availTop) - spanZ * scale) / 2;
  const toX = (x: number) => originX + (x - ROBOT_BOUNDS.minX) * scale;
  const toY = (z: number) => originY + (z - ROBOT_BOUNDS.minZ) * scale;

  ctx.save();
  rounded(ctx, originX, originY, span * scale, spanZ * scale, 10);
  ctx.clip();
  ctx.fillStyle = '#071320';
  ctx.fillRect(originX, originY, span * scale, spanZ * scale);
  drawLatticeMap(ctx, snapshot, toX, toY, scale, { compact: false });
  ctx.restore();

  rounded(ctx, originX, originY, span * scale, spanZ * scale, 10);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.stroke();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.max(10, Math.min(12, Math.round(pw * 0.025)))}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('Sub-realm · The Return Portal takes you back to Wayward Reach', width / 2, py + ph - 20);
  ctx.restore();
}
