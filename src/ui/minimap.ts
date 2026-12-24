import {
  collectMapSnapshot,
  drawMapMarkers,
  drawMapTerrain,
  drawPlayerArrow,
  drawWildernessBorder,
} from './mapRenderer';
import { body, minimapCanvas, minimapCompass, minimapToggle, minimapWrap } from './dom';
import { showToast } from './floatingText';
import { appState } from './state';

/** World units visible from the centre of the radar to its inner rim. */
export const LOCAL_RADAR_RADIUS = 34;
const MINIMAP_FRAME_MS = 125;

let minimapEnabled = true;
try {
  minimapEnabled = localStorage.getItem('wayward-reach:minimap') !== 'off';
} catch {
  minimapEnabled = true;
}
let minimapLastDraw = 0;
let minimapDrawCount = 0;

/** Zoomed-in local radar: 34-unit radius, rotated to the camera orbit angle. Redraws at 8 FPS. */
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

  // Subtle inner rim shadow keeps the radar edge crisp.
  const rim = ctx.createRadialGradient(c, c, R * 0.72, c, c, R);
  rim.addColorStop(0, 'rgba(6, 14, 12, 0)');
  rim.addColorStop(1, 'rgba(6, 14, 12, 0.4)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  // Centred hero arrow.
  drawPlayerArrow(ctx, c, c, snapshot.player.facing, yaw, snapshot.inWilderness, 1.8);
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
  ctx.strokeStyle = snapshot.inWilderness ? 'rgba(255, 120, 110, 0.92)' : 'rgba(255, 216, 145, 0.82)';
  ctx.stroke();

  minimapDrawCount += 1;
  minimapWrap.dataset.draws = String(minimapDrawCount);
}

/** Keeps the N compass badge gliding around the radar border with the camera. */
function compassFrame(): void {
  if (appState.screen === 'game') {
    const yaw = appState.game.cameraInfo.yaw;
    const width = minimapWrap.clientWidth || 102;
    const radius = Math.max(18, width / 2 - 9);
    minimapCompass.style.transform = `translate(-50%, -50%) rotate(${yaw}rad) translateY(${-radius}px) rotate(${-yaw}rad)`;
  }
  window.requestAnimationFrame(compassFrame);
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

function minimapFrame(now: number): void {
  // 8 FPS radar redraws (every 125 ms). The compass badge updates separately
  // with a cheap DOM transform every animation frame.
  if (minimapEnabled && appState.screen === 'game' && now - minimapLastDraw >= MINIMAP_FRAME_MS) {
    minimapLastDraw = now;
    drawMinimap();
  }
  window.requestAnimationFrame(minimapFrame);
}

export function startMinimapLoop(): void {
  window.requestAnimationFrame(minimapFrame);
  window.requestAnimationFrame(compassFrame);
}
