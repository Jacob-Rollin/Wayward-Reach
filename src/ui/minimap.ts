import {
  collectMapSnapshot,
  drawMapMarkers,
  drawTrackedQuestLabel,
  drawMapTerrain,
  drawPlayerArrow,
  drawWildernessBorder,
  getWorldLabels,
  LABEL_COLORS,
} from './mapRenderer';
import { DUNGEON_BY_ID } from '../game/dungeons';
import { drawDungeonPlan } from './dungeonMap';
import { drawLatticeMap } from './latticeMap';
import { body, minimapCanvas, minimapCompass, minimapToggle, minimapWrap } from './dom';
import { showToast } from './floatingText';
import { appState } from './state';

/** World units visible from the centre of the radar to its inner rim. */
export const LOCAL_RADAR_RADIUS = 34;
const MINIMAP_TIMER_MS = 250;

let minimapEnabled = true;
try {
  minimapEnabled = localStorage.getItem('wayward-reach:minimap') !== 'off';
} catch {
  minimapEnabled = true;
}
let minimapLastDraw = 0;
let minimapDrawCount = 0;

/** Zoomed-in local radar: 34-unit radius, rotated to the camera orbit angle. Redraws at 4 FPS. */
export function drawMinimap(): void {
  const ctx = minimapCanvas.getContext('2d');
  if (!ctx) return;
  const size = minimapCanvas.width;
  const c = size / 2;
  const R = c - 5;
  const scale = (R - 5) / LOCAL_RADAR_RADIUS;
  const game = appState.game;
  const snapshot = collectMapSnapshot(game);
  const yaw = snapshot.cameraYaw;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const px = snapshot.player.x;
  const pz = snapshot.player.z;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, R - 2, 0, Math.PI * 2);
  ctx.clip();

  if (snapshot.inDungeon) {
    // Underground: live plan of the real dungeon rooms, walls and corridors around the hero.
    const dungeon = snapshot.dungeonId ? DUNGEON_BY_ID[snapshot.dungeonId] : null;
    const accent = dungeon ? `#${dungeon.accent.toString(16).padStart(6, '0')}` : '#c9a35a';
    ctx.fillStyle = '#0b0a0d';
    ctx.fillRect(0, 0, size, size);

    if (dungeon) {
      const radarScale = scale * 0.9;
      const localX = px - dungeon.originX;
      ctx.save();
      ctx.translate(c, c);
      drawDungeonPlan(
        ctx,
        dungeon,
        (lx: number) => (lx - localX) * radarScale,
        (z: number) => (z - pz) * radarScale,
        radarScale,
        { clip: { x: -R - 4, y: -R - 4, w: R * 2 + 8, h: R * 2 + 8 }, compact: true },
      );
      ctx.restore();
    }

    const glow = ctx.createRadialGradient(c, c, R * 0.55, c, c, R);
    glow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    glow.addColorStop(1, `${accent}33`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    if (dungeon) {
      ctx.save();
      let fontSize = Math.max(8, Math.round(size * 0.095));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontFor = (pxSize: number) => `800 ${pxSize}px 'Palatino Linotype', 'Book Antiqua', Georgia, serif`;
      ctx.font = fontFor(fontSize);
      const maxWidth = R * 1.72;
      while (fontSize > 7 && ctx.measureText(dungeon.name).width > maxWidth) {
        fontSize -= 1;
        ctx.font = fontFor(fontSize);
      }
      const ty = c - R * 0.52;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6, 8, 12, 0.95)';
      ctx.strokeText(dungeon.name, c, ty);
      ctx.fillStyle = '#ffe2a0';
      ctx.fillText(dungeon.name, c, ty);
      ctx.restore();
    }
  } else if (snapshot.inIronLattice) {
    // Sub-realm: dark-slate and cyan-grid Iron Lattice Sector Map around the hero.
    ctx.fillStyle = '#071320';
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(c, c);
    drawLatticeMap(ctx, snapshot, (x: number) => (x - px) * scale, (z: number) => (z - pz) * scale, scale, {
      compact: true,
      hidePlayer: true,
    });
    ctx.restore();

    const glow = ctx.createRadialGradient(c, c, R * 0.55, c, c, R);
    glow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    glow.addColorStop(1, 'rgba(8, 47, 73, 0.35)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    let fontSize = Math.max(8, Math.round(size * 0.095));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontFor = (pxSize: number) => `800 ${pxSize}px 'Palatino Linotype', 'Book Antiqua', Georgia, serif`;
    ctx.font = fontFor(fontSize);
    const maxWidth = R * 1.72;
    while (fontSize > 7 && ctx.measureText('The Iron Lattice').width > maxWidth) {
      fontSize -= 1;
      ctx.font = fontFor(fontSize);
    }
    const ty = c - R * 0.52;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4, 10, 18, 0.95)';
    ctx.strokeText('The Iron Lattice', c, ty);
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText('The Iron Lattice', c, ty);
    ctx.restore();
  } else {
    // Deep backdrop beyond the landmass edge; the continuous terrain draws on top.
    const water = ctx.createRadialGradient(c, c, size * 0.08, c, c, R);
    water.addColorStop(0, '#2a6d82');
    water.addColorStop(0.7, '#1f586d');
    water.addColorStop(1, '#143c4c');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, size, size);

    // World-space terrain, rotated around the player by the camera orbit angle.
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(yaw);
    ctx.scale(scale, scale);
    ctx.translate(-px, -pz);
    drawMapTerrain(ctx, 'radar');
    ctx.restore();

    const project = (x: number, z: number) => {
      const dx = x - px;
      const dz = z - pz;
      return {
        x: c + (dx * cos - dz * sin) * scale,
        y: c + (dx * sin + dz * cos) * scale,
      };
    };

    drawWildernessBorder(ctx, project, scale, 'radar', { x: c, y: c, r: R - 3 });
    drawMapMarkers(ctx, snapshot, project, 'radar', { x: c, y: c, r: R - 2 });
    drawMinimapRegionLabels(ctx, project, c, R);
    if (snapshot.trackedQuest) {
      drawTrackedQuestLabel(ctx, snapshot.trackedQuest, project, 'radar', { x: c, y: c, r: R - 2 });
    }
  }

  // Subtle inner rim shadow keeps the radar edge crisp.
  const rim = ctx.createRadialGradient(c, c, R * 0.72, c, c, R);
  rim.addColorStop(0, 'rgba(6, 14, 12, 0)');
  rim.addColorStop(1, 'rgba(6, 14, 12, 0.4)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  // Centred hero arrow.
  drawPlayerArrow(
    ctx,
    c,
    c,
    snapshot.player.facing,
    snapshot.inDungeon || snapshot.inIronLattice ? 0 : yaw,
    snapshot.inWilderness,
    1.8,
  );
  ctx.restore();

  // Orbiting compass ticks and outer ring.
  ctx.save();
  ctx.translate(c, c);
  ctx.rotate(yaw);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -(R - 7));
    ctx.lineTo(0, -(R - (i === 0 ? 13 : 11)));
    ctx.lineWidth = i === 0 ? 3.4 : 2.2;
    ctx.strokeStyle = i === 0 ? '#ffd98c' : 'rgba(255, 235, 196, 0.5)';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(c, c, R - 1, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = snapshot.inIronLattice
    ? 'rgba(96, 220, 255, 0.9)'
    : snapshot.inWilderness
      ? 'rgba(255, 120, 110, 0.92)'
      : 'rgba(255, 216, 145, 0.82)';
  ctx.stroke();

  minimapDrawCount += 1;
  minimapWrap.dataset.draws = String(minimapDrawCount);
}

/** Draws region / village names from the Tiled `Labels` layer on the radar. */
function drawMinimapRegionLabels(
  ctx: CanvasRenderingContext2D,
  project: (x: number, z: number) => { x: number; y: number },
  c: number,
  R: number,
): void {
  const labels = getWorldLabels().filter(
    (entry) => entry.tone === 'region' || entry.tone === 'wild' || entry.tone === 'village' || entry.text === 'Old Watchtower Ruins',
  );
  if (labels.length === 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const baseSize = Math.max(8, Math.min(11, Math.round(R * 0.2)));
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  const inner = R - 5;
  const insideCircle = (tx: number, ty: number, w: number, h: number): boolean => {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        if (Math.hypot(tx + (sx * w) / 2 - c, ty + (sy * h) / 2 - c) > inner) return false;
      }
    }
    return true;
  };
  const overlaps = (box: { x: number; y: number; w: number; h: number }): boolean =>
    placed.some((other) => Math.abs(box.x - other.x) * 2 < box.w + other.w + 4 && Math.abs(box.y - other.y) * 2 < box.h + other.h + 3);
  // Draw the most important labels first (priority 4 tower label, then regions/villages before wilds).
  const ordered = [...labels].sort(
    (a, b) =>
      (b.priority ?? 0) - (a.priority ?? 0) ||
      (a.tone === 'wild' ? 1 : 0) - (b.tone === 'wild' ? 1 : 0),
  );
  for (const entry of ordered) {
    const p = project(entry.x, entry.z);
    if (Math.hypot(p.x - c, p.y - c) > R - 4) continue;
    const family = "'Palatino Linotype', 'Book Antiqua', Georgia, serif";
    const weight = 800;
    let size = entry.tone === 'village' ? baseSize + 1 : baseSize;
    ctx.font = `${weight} ${size}px ${family}`;
    const maxWidth = inner * 1.55;
    while (size > 7 && ctx.measureText(entry.text).width > maxWidth) {
      size -= 1;
      ctx.font = `${weight} ${size}px ${family}`;
    }
    const w = Math.min(inner * 2 - 2, ctx.measureText(entry.text).width);
    const h = size + 2;
    const candidates: Array<[number, number]> = [
      [p.x, p.y],
      [p.x, p.y - h - 2],
      [p.x, p.y + h + 2],
      [p.x - w * 0.3, p.y - h * 1.5],
      [p.x + w * 0.3, p.y + h * 1.5],
    ];
    let chosen: { x: number; y: number; w: number; h: number } | null = null;
    for (const [cx, cy] of candidates) {
      // Pull the label centre inward so every corner stays inside the radar rim.
      const dx = cx - c;
      const dy = cy - c;
      const maxCentre = Math.max(0, inner - Math.hypot(w / 2, h / 2));
      const dist = Math.hypot(dx, dy);
      const k = dist > maxCentre && dist > 0.001 ? maxCentre / dist : 1;
      const tx = c + dx * k;
      const ty = c + dy * k;
      if (!insideCircle(tx, ty, w, h)) continue;
      const box = { x: tx, y: ty, w, h };
      if (overlaps(box)) continue;
      chosen = box;
      break;
    }
    if (!chosen) continue;
    placed.push(chosen);
    ctx.lineWidth = Math.max(3, size * 0.42);
    ctx.strokeStyle = 'rgba(8, 16, 13, 0.92)';
    ctx.strokeText(entry.text, chosen.x, chosen.y);
    ctx.fillStyle = LABEL_COLORS[entry.tone];
    ctx.fillText(entry.text, chosen.x, chosen.y);
  }
  ctx.restore();
}

/** Positions the N compass badge; called only with the throttled mini-map tick. */
function updateCompass(): void {
  const yaw = appState.game.cameraInfo.yaw;
  const width = minimapWrap.clientWidth || 102;
  const radius = Math.max(18, width / 2 - 9);
  minimapCompass.style.transform = `translate(-50%, -50%) rotate(${yaw}rad) translateY(${-radius}px) rotate(${-yaw}rad)`;
}

export function applyMinimapVisibility(): void {
  const show = minimapEnabled && appState.screen === 'game';
  minimapWrap.hidden = !show;
  minimapToggle.setAttribute('aria-pressed', String(minimapEnabled));
  body.classList.toggle('minimap-on', show);
}

export function toggleMinimap(): void {
  minimapEnabled = !minimapEnabled;
  try {
    localStorage.setItem('wayward-reach:minimap', minimapEnabled ? 'on' : 'off');
  } catch {
    // Storage is optional.
  }
  applyMinimapVisibility();
  if (minimapEnabled) {
    minimapLastDraw = 0;
    drawMinimap();
    showToast('Mini-map shown', 1500);
  } else {
    showToast('Mini-map hidden', 1500);
  }
}

let minimapTimer = 0;

/** Draws the mini-map on a separate 4 FPS timer, outside requestAnimationFrame. */
export function startMinimapLoop(): void {
  if (minimapTimer !== 0) return;
  minimapTimer = window.setInterval(() => {
    if (appState.screen !== 'game' || !minimapEnabled) return;
    minimapLastDraw = performance.now();
    drawMinimap();
    updateCompass();
  }, MINIMAP_TIMER_MS);
}
