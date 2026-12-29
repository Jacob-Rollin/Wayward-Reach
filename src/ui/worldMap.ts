import { MAP_HALF } from '../game/config';
import { CHUNK_SIZE } from '../world/chunks/chunkGrid';
import { DUNGEON_BY_ID } from '../game/dungeons';
import {
  collectMapSnapshot,
  drawMapMarkers,
  drawMapTerrain,
  drawPlayerArrow,
  drawTrackedQuestLabel,
  drawWildernessBorder,
  drawWorldLabels,
  trackedQuestPillBox,
  MAP_WATER,
  MAP_WATER_DEEP,
  type MapRect,
  type MapRectAvoid,
  type MapSnapshot,
} from './mapRenderer';
import {
  clampNumber,
  worldMapCanvas,
  worldMapClose,
  worldMapMarker,
  worldMapOverlay,
  worldMapRecenter,
  worldMapTabOverworld,
  worldMapTabRealm,
  worldMapTabs,
  worldMapViewport,
  worldMapZoomIn,
  worldMapZoomOut,
} from './dom';
import { drawDungeonPlan } from './dungeonMap';
import { drawLatticePanel } from './latticeMap';
import { appState } from './state';

const MIN_ZOOM_FACTOR = 0.82;
const MAX_ZOOM_FACTOR = 7;
const MAP_PADDING_UNITS = 13;

interface WorldMapView {
  scale: number;
  offsetX: number;
  offsetY: number;
  fit: number;
}

const view: WorldMapView = { scale: 1, offsetX: 0, offsetY: 0, fit: 1 };
const viewportSize = { width: 0, height: 0, dpr: 1 };
const activePointers = new Map<number, { x: number; y: number }>();
let dragPointer: { id: number; x: number; y: number } | null = null;
let pinch:
  | { startDistance: number; startScale: number; worldX: number; worldZ: number }
  | null = null;
let worldMapOpen = false;
let requestClose: (() => void) | null = null;
let openFrame = 0;
let liveTimer = 0;
/** While inside a sub-realm: show the active realm layout or inspect the overworld. */
let mapViewMode: 'realm' | 'overworld' = 'realm';
let lastMapRect: MapRect = { left: 0, top: 0, right: 0, bottom: 0 };

interface OverlayLayout {
  markerVisible: boolean;
  pillLeft: number;
  pillTop: number;
  pillRect: MapRectAvoid | null;
  markerRect: MapRectAvoid;
}

/** Positions the "You Are Here" pill above the hero marker and clamps it inside the map border. */
function computeOverlayLayout(
  snapshot: MapSnapshot,
  playerScreen: { x: number; y: number },
  hideMarker = false,
): OverlayLayout {
  const markerRect: MapRectAvoid = { x: playerScreen.x - 17, y: playerScreen.y - 17, w: 34, h: 34 };
  if (snapshot.inDungeon || snapshot.inIronLattice || hideMarker) {
    return { markerVisible: false, pillLeft: 0, pillTop: 0, pillRect: null, markerRect };
  }
  const pill = worldMapMarker.querySelector<HTMLElement>('.worldmap-marker-label');
  const compact = viewportSize.width < 540;
  const pillW = pill?.offsetWidth || (compact ? 96 : 112);
  const pillH = pill?.offsetHeight || (compact ? 18 : 22);
  const mapLeft = lastMapRect.left + 6;
  const mapRight = lastMapRect.right - 6;
  const mapTop = lastMapRect.top + 6;
  const mapBottom = lastMapRect.bottom - 6;
  let centerX = playerScreen.x;
  if (mapRight - mapLeft < pillW) centerX = (mapLeft + mapRight) / 2;
  else centerX = clampNumber(centerX, mapLeft + pillW / 2, mapRight - pillW / 2);
  const desiredTop = playerScreen.y - pillH - 24;
  const top = clampNumber(desiredTop, mapTop, Math.max(mapTop, mapBottom - pillH));
  return {
    markerVisible: true,
    pillLeft: centerX - playerScreen.x,
    pillTop: top - playerScreen.y,
    pillRect: { x: centerX - pillW / 2 - 2, y: top - 2, w: pillW + 4, h: pillH + 4 },
    markerRect,
  };
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const BOSS_NAMES: Record<string, string> = {
  stoneGolem: 'Stone Golem',
  swampLich: 'Swamp Lich',
  goblinWarlord: 'Goblin Warlord',
  emberDragon: 'Ember Dragon',
  prototypeHarvester: 'Prototype Harvester',
  rogueTurretCore: 'Rogue Turret Core',
};

/** Dark stone underground panel shown in the World Map modal while inside a dungeon. */
function drawUndergroundMap(
  ctx: CanvasRenderingContext2D,
  snapshot: MapSnapshot,
  width: number,
  height: number,
): void {
  const dungeon = snapshot.dungeonId ? DUNGEON_BY_ID[snapshot.dungeonId] : null;
  const accent = dungeon ? `#${dungeon.accent.toString(16).padStart(6, '0')}` : '#c9a35a';
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#171920');
  bg.addColorStop(0.55, '#0d0f14');
  bg.addColorStop(1, '#07080b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const pad = Math.max(10, Math.min(width, height) * 0.035);
  const px = pad;
  const py = pad;
  const pw = width - pad * 2;
  const ph = height - pad * 2;
  roundedRectPath(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = 'rgba(24, 25, 31, 0.96)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(201, 163, 90, 0.7)';
  ctx.stroke();
  roundedRectPath(ctx, px + 6, py + 6, pw - 12, ph - 12, 12);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 238, 200, 0.14)';
  ctx.stroke();
  if (!dungeon) return;

  const titleSize = Math.max(18, Math.min(30, Math.round(pw * 0.06)));
  const titleY = py + 24 + titleSize * 0.5;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${titleSize}px 'Palatino Linotype', 'Book Antiqua', Georgia, serif`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(8, 8, 10, 0.9)';
  ctx.strokeText(dungeon.name, width / 2, titleY);
  ctx.fillStyle = '#ffe2a0';
  ctx.fillText(dungeon.name, width / 2, titleY);

  const subSize = Math.max(10, Math.min(13, Math.round(pw * 0.028)));
  ctx.font = `600 ${subSize}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
  ctx.fillStyle = '#cfd6cf';
  const subLines = wrapLines(ctx, dungeon.subtitle, pw - 56);
  let subY = titleY + titleSize * 0.72 + 6;
  for (const line of subLines) {
    ctx.fillText(line, width / 2, subY);
    subY += subSize * 1.35;
  }

  const b = dungeon.bounds;
  const cw = b.maxX - b.minX;
  const ch = b.maxZ - b.minZ;
  const availTop = subY + 10;
  const availBottom = py + ph - 48;
  const scale = Math.max(0.5, Math.min((pw - 96) / cw, (availBottom - availTop) / ch));
  const originX = width / 2 - (cw * scale) / 2;
  const originY = availTop + ((availBottom - availTop) - ch * scale) / 2;
  const localMinX = b.minX - dungeon.originX;
  const mapX = (lx: number) => originX + (lx - localMinX) * scale;
  const mapY = (wz: number) => originY + (wz - b.minZ) * scale;
  const clip = { x: originX, y: originY, w: cw * scale, h: ch * scale };

  // Real multi-room dungeon plan: walls, halls, corridors, lava and room icons.
  ctx.save();
  roundedRectPath(ctx, originX, originY, cw * scale, ch * scale, 10);
  ctx.clip();
  drawDungeonPlan(ctx, dungeon, mapX, mapY, scale, { clip });
  ctx.restore();
  roundedRectPath(ctx, originX, originY, cw * scale, ch * scale, 10);
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.stroke();
  ctx.globalAlpha = 1;

  const exitName = dungeon.id === 'dragonsCaldera' || dungeon.id === 'robotCoreVault' ? 'Exit Portal' : 'Exit Ladder';
  const ex = mapX(dungeon.exit.x - dungeon.originX);
  const ey = mapY(dungeon.exit.z);
  const noteSize = Math.max(9, Math.min(11, Math.round(pw * 0.024)));
  ctx.font = `700 ${noteSize}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#bff8ff';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(6, 8, 12, 0.9)';
  const exitLabelX = Math.max(originX + 6, Math.min(ex + 10, originX + cw * scale - 74));
  const exitLabelY = Math.max(originY + 12, ey - 10);
  ctx.strokeText(exitName, exitLabelX, exitLabelY);
  ctx.fillText(exitName, exitLabelX, exitLabelY);

  if (dungeon.bossId) {
    const bossName = BOSS_NAMES[dungeon.bossId];
    const boss = dungeon.mapFeatures.find((feature) => feature.kind === 'boss');
    if (bossName && boss) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb3a6';
      ctx.font = `700 ${noteSize + 1}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
      const bx = clampNumber(mapX(boss.x), originX + 54, originX + cw * scale - 54);
      const by = clampNumber(mapY(boss.z - (boss.r ?? 8) - 0.6), originY + 14, originY + ch * scale - 10);
      ctx.strokeText(bossName, bx, by);
      ctx.fillText(bossName, bx, by);
    }
  }

  const plx = mapX(clampNumber(snapshot.player.x - dungeon.originX, localMinX + 0.5, localMinX + cw - 0.5));
  const ply = mapY(clampNumber(snapshot.player.z, b.minZ + 0.5, b.maxZ - 0.5));
  drawPlayerArrow(ctx, plx, ply, snapshot.player.facing, 0, false, 1.05);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe2a0';
  ctx.font = `700 ${Math.max(10, Math.min(12, Math.round(pw * 0.026)))}px 'Avenir Next', 'Segoe UI', system-ui, sans-serif`;
  ctx.fillText(`Underground · ${exitName} returns you to the surface`, width / 2, py + ph - 22);
  ctx.restore();
}

function measureViewport(): { width: number; height: number; dpr: number } {
  const rect = worldMapViewport.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const pixelWidth = Math.max(1, Math.round(width * dpr));
  const pixelHeight = Math.max(1, Math.round(height * dpr));
  if (worldMapCanvas.width !== pixelWidth || worldMapCanvas.height !== pixelHeight) {
    worldMapCanvas.width = pixelWidth;
    worldMapCanvas.height = pixelHeight;
  }
  viewportSize.width = width;
  viewportSize.height = height;
  viewportSize.dpr = dpr;
  return { width, height, dpr };
}

function clampView(): void {
  const halfWidth = MAP_HALF * view.scale;
  const halfHeight = MAP_HALF * view.scale;
  const limitX = Math.max(0, halfWidth - viewportSize.width / 2) + 64;
  const limitY = Math.max(0, halfHeight - viewportSize.height / 2) + 64;
  view.offsetX = clampNumber(view.offsetX, viewportSize.width / 2 - limitX, viewportSize.width / 2 + limitX);
  view.offsetY = clampNumber(view.offsetY, viewportSize.height / 2 - limitY, viewportSize.height / 2 + limitY);
}

function resetView(): void {
  const { width, height } = measureViewport();
  const fit = Math.max(0.2, (Math.min(width, height) - 12) / (MAP_HALF * 2 + MAP_PADDING_UNITS * 2));
  view.fit = fit;
  view.scale = fit;
  view.offsetX = width / 2;
  view.offsetY = height / 2;
}

function zoomAt(factor: number, focusX: number, focusY: number): void {
  const next = clampNumber(view.scale * factor, view.fit * MIN_ZOOM_FACTOR, view.fit * MAX_ZOOM_FACTOR);
  if (Math.abs(next - view.scale) < 0.0001) return;
  const worldX = (focusX - view.offsetX) / view.scale;
  const worldZ = (focusY - view.offsetY) / view.scale;
  view.scale = next;
  view.offsetX = focusX - worldX * next;
  view.offsetY = focusY - worldZ * next;
  clampView();
  drawWorldMap();
}

function project(x: number, z: number): { x: number; y: number } {
  return { x: view.offsetX + x * view.scale, y: view.offsetY + z * view.scale };
}

function positionMarker(snapshot: MapSnapshot, layout: OverlayLayout, playerScreen: { x: number; y: number }): void {
  worldMapMarker.hidden = !layout.markerVisible;
  if (!layout.markerVisible) return;
  worldMapMarker.style.left = `${playerScreen.x.toFixed(1)}px`;
  worldMapMarker.style.top = `${playerScreen.y.toFixed(1)}px`;
  worldMapMarker.classList.toggle('in-wilderness', snapshot.inWilderness);
  const pill = worldMapMarker.querySelector<HTMLElement>('.worldmap-marker-label');
  if (pill) {
    pill.style.left = `${layout.pillLeft.toFixed(1)}px`;
    pill.style.top = `${layout.pillTop.toFixed(1)}px`;
  }
}

/** Renders the full 280 x 280 world map with live markers and labels. */
export function drawWorldMap(): void {
  if (!worldMapOpen) return;
  const ctx = worldMapCanvas.getContext('2d');
  if (!ctx) return;
  const { width, height, dpr } = measureViewport();
  const snapshot = collectMapSnapshot(appState.game);

  const inRealm = snapshot.inDungeon || snapshot.inIronLattice;
  syncRealmTabs(snapshot, inRealm);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // Inside a sub-realm: render the active dungeon floor or Iron Lattice sector map.
  if (inRealm && mapViewMode === 'realm') {
    if (snapshot.inDungeon) drawUndergroundMap(ctx, snapshot, width, height);
    else drawLatticePanel(ctx, snapshot, width, height);
    positionMarker(snapshot, computeOverlayLayout(snapshot, { x: width / 2, y: height / 2 }), { x: width / 2, y: height / 2 });
    return;
  }
  // The overworld can still be inspected from a sub-realm via the header tab;
  // hide the subsurface player arrow and tracked quest marker in that view.
  const realmOverworldView = inRealm && mapViewMode === 'overworld';

  // Deep-water backdrop outside the map frame.
  const ocean = ctx.createLinearGradient(0, 0, width, height);
  ocean.addColorStop(0, '#173f4d');
  ocean.addColorStop(0.55, '#0e2c37');
  ocean.addColorStop(1, '#091c24');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);

  const mapSize = MAP_HALF * 2 * view.scale;
  const left = view.offsetX - MAP_HALF * view.scale;
  const top = view.offsetY - MAP_HALF * view.scale;
  lastMapRect = { left, top, right: left + mapSize, bottom: top + mapSize };

  // Soft drop shadow behind the world square.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = MAP_WATER_DEEP;
  ctx.fillRect(left, top, mapSize, mapSize);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, mapSize, mapSize);
  ctx.clip();

  // Base fill inside the map bounds (covered by the continuous landmass).
  const water = ctx.createRadialGradient(
    view.offsetX,
    view.offsetY,
    mapSize * 0.05,
    view.offsetX,
    view.offsetY,
    mapSize * 0.72,
  );
  water.addColorStop(0, MAP_WATER);
  water.addColorStop(0.7, '#184a5d');
  water.addColorStop(1, MAP_WATER_DEEP);
  ctx.fillStyle = water;
  ctx.fillRect(left, top, mapSize, mapSize);

  // World-space terrain, river, lakes, roads, footbridges and buildings.
  ctx.save();
  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);
  drawMapTerrain(ctx, 'world');
  ctx.restore();

  // Faint chunk grid matching the 4 x 4 chunk layout.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 238, 200, 0.08)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 6]);
  for (let gx = -MAP_HALF; gx <= MAP_HALF; gx += CHUNK_SIZE) {
    const p = project(gx, 0);
    ctx.beginPath();
    ctx.moveTo(p.x, top);
    ctx.lineTo(p.x, top + mapSize);
    ctx.stroke();
  }
  for (let gz = -MAP_HALF; gz <= MAP_HALF; gz += CHUNK_SIZE) {
    const p = project(0, gz);
    ctx.beginPath();
    ctx.moveTo(left, p.y);
    ctx.lineTo(left + mapSize, p.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  const projectPoint = (x: number, z: number) => project(x, z);
  drawWildernessBorder(ctx, projectPoint, view.scale, 'world');

  drawMapMarkers(ctx, snapshot, projectPoint, 'world');

  const player = projectPoint(snapshot.player.x, snapshot.player.z);
  const overlay = computeOverlayLayout(snapshot, player, realmOverworldView);

  // Labels sit above the dots and carry a dark halo so place names stay clear.
  // Every label is clamped inside the map border and avoids the hero marker and pill.
  const fontScale = width < 540 ? 0.82 : clampNumber(view.scale / 1.25, 0.9, 1.12);
  const avoid: MapRectAvoid[] = [overlay.markerRect];
  if (overlay.pillRect) avoid.push(overlay.pillRect);
  if (snapshot.trackedQuest && !realmOverworldView) {
    avoid.push(trackedQuestPillBox(snapshot.trackedQuest, projectPoint, 'world'));
  }
  drawWorldLabels(ctx, projectPoint, fontScale, { width, height }, lastMapRect, avoid);
  // Draw the tracked-quest pill last so it stays on the top canvas layer above all labels.
  if (snapshot.trackedQuest && !realmOverworldView) drawTrackedQuestLabel(ctx, snapshot.trackedQuest, projectPoint, 'world');

  if (!realmOverworldView) {
    drawPlayerArrow(ctx, player.x, player.y, snapshot.player.facing, 0, snapshot.inWilderness, 1.05);
  }
  ctx.restore();

  // Map frame and inner highlight.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 216, 145, 0.62)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left + 0.5, top + 0.5, mapSize - 1, mapSize - 1);
  ctx.strokeStyle = 'rgba(8, 16, 13, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left - 2.5, top - 2.5, mapSize + 5, mapSize + 5);
  ctx.restore();

  positionMarker(snapshot, overlay, player);
}

export function isWorldMapOpen(): boolean {
  return worldMapOpen;
}

export function showWorldMap(): void {
  if (worldMapOpen) return;
  worldMapOpen = true;
  mapViewMode = 'realm';
  worldMapOverlay.hidden = false;
  activePointers.clear();
  dragPointer = null;
  pinch = null;
  resetView();
  drawWorldMap();
  window.cancelAnimationFrame(openFrame);
  openFrame = window.requestAnimationFrame(() => {
    if (!worldMapOpen) return;
    resetView();
    drawWorldMap();
  });
  // Keep the live "You Are Here" marker tracking while the map modal is open.
  window.clearInterval(liveTimer);
  liveTimer = window.setInterval(() => {
    if (worldMapOpen) drawWorldMap();
  }, 120);
}

export function hideWorldMap(): void {
  if (!worldMapOpen) return;
  worldMapOpen = false;
  window.cancelAnimationFrame(openFrame);
  window.clearInterval(liveTimer);
  liveTimer = 0;
  worldMapOverlay.hidden = true;
  activePointers.clear();
  dragPointer = null;
  pinch = null;
}

/** Shows the Current Realm / Overworld Map pills only inside a sub-realm. */
function syncRealmTabs(snapshot: MapSnapshot, inRealm: boolean): void {
  if (worldMapTabs) worldMapTabs.hidden = !inRealm;
  if (worldMapTabRealm) {
    const active = mapViewMode === 'realm';
    worldMapTabRealm.classList.toggle('is-active', active);
    worldMapTabRealm.setAttribute('aria-selected', String(active));
  }
  if (worldMapTabOverworld) {
    const active = mapViewMode === 'overworld';
    worldMapTabOverworld.classList.toggle('is-active', active);
    worldMapTabOverworld.setAttribute('aria-selected', String(active));
  }
  const headerEyebrow = worldMapOverlay.querySelector<HTMLElement>('.worldmap-heading .eyebrow');
  if (!headerEyebrow) return;
  if (inRealm && mapViewMode === 'realm') {
    headerEyebrow.textContent = snapshot.inIronLattice
      ? 'THE IRON LATTICE · SUB-REALM SECTOR MAP'
      : 'UNDERGROUND · DUNGEON FLOOR MAP';
  } else {
    headerEyebrow.textContent = 'WAYWARD REACH · 360 × 360 WORLD';
  }
}

/** Resets the map pan/zoom view to the full 280 x 280 world. */
export function recenterWorldMap(): void {
  resetView();
  drawWorldMap();
}

function pointerPosition(event: PointerEvent): { x: number; y: number } {
  const rect = worldMapViewport.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function beginPinch(): void {
  if (activePointers.size < 2) return;
  const [a, b] = Array.from(activePointers.values());
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  pinch = {
    startDistance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    startScale: view.scale,
    worldX: (midX - view.offsetX) / view.scale,
    worldZ: (midY - view.offsetY) / view.scale,
  };
  dragPointer = null;
}

function onPointerDown(event: PointerEvent): void {
  if (!worldMapOpen) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  event.preventDefault();
  try {
    worldMapViewport.setPointerCapture(event.pointerId);
  } catch {
    // Pointer capture is optional.
  }
  const p = pointerPosition(event);
  activePointers.set(event.pointerId, p);
  if (activePointers.size === 1) {
    dragPointer = { id: event.pointerId, x: p.x, y: p.y };
    pinch = null;
  } else if (activePointers.size === 2) {
    beginPinch();
  }
}

function onPointerMove(event: PointerEvent): void {
  if (!worldMapOpen || !activePointers.has(event.pointerId)) return;
  event.preventDefault();
  const p = pointerPosition(event);
  activePointers.set(event.pointerId, p);
  if (activePointers.size >= 2 && pinch) {
    const [a, b] = Array.from(activePointers.values());
    const midpointX = (a.x + b.x) / 2;
    const midpointY = (a.y + b.y) / 2;
    const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const nextScale = clampNumber(
      pinch.startScale * (distance / pinch.startDistance),
      view.fit * MIN_ZOOM_FACTOR,
      view.fit * MAX_ZOOM_FACTOR,
    );
    view.scale = nextScale;
    view.offsetX = midpointX - pinch.worldX * nextScale;
    view.offsetY = midpointY - pinch.worldZ * nextScale;
    clampView();
    drawWorldMap();
  } else if (dragPointer && dragPointer.id === event.pointerId) {
    view.offsetX += p.x - dragPointer.x;
    view.offsetY += p.y - dragPointer.y;
    dragPointer.x = p.x;
    dragPointer.y = p.y;
    clampView();
    drawWorldMap();
  }
}

function onPointerEnd(event: PointerEvent): void {
  if (!activePointers.has(event.pointerId)) return;
  activePointers.delete(event.pointerId);
  try {
    worldMapViewport.releasePointerCapture(event.pointerId);
  } catch {
    // Capture may already be released.
  }
  if (activePointers.size === 1) {
    const [id, p] = Array.from(activePointers.entries())[0];
    dragPointer = { id, x: p.x, y: p.y };
    pinch = null;
  } else if (activePointers.size === 0) {
    dragPointer = null;
    pinch = null;
  }
}

/** Binds the world map modal controls and pointer pan / pinch zoom. */
export function initWorldMap(onRequestClose: () => void): void {
  requestClose = onRequestClose;
  const headerEyebrow = worldMapOverlay.querySelector<HTMLElement>('.worldmap-heading .eyebrow');
  if (headerEyebrow) headerEyebrow.textContent = 'WAYWARD REACH · 360 × 360 WORLD';

  worldMapClose.addEventListener('click', () => requestClose?.());
  worldMapOverlay.addEventListener('click', (event) => {
    if (event.target === worldMapOverlay) requestClose?.();
  });

  worldMapZoomIn.addEventListener('click', (event) => {
    event.stopPropagation();
    zoomAt(1.3, viewportSize.width / 2, viewportSize.height / 2);
  });
  worldMapZoomOut.addEventListener('click', (event) => {
    event.stopPropagation();
    zoomAt(1 / 1.3, viewportSize.width / 2, viewportSize.height / 2);
  });
  worldMapRecenter.addEventListener('click', (event) => {
    event.stopPropagation();
    recenterWorldMap();
  });
  const selectView = (mode: 'realm' | 'overworld'): void => {
    if (mapViewMode === mode) return;
    mapViewMode = mode;
    drawWorldMap();
  };
  worldMapTabRealm?.addEventListener('click', (event) => {
    event.stopPropagation();
    selectView('realm');
  });
  worldMapTabOverworld?.addEventListener('click', (event) => {
    event.stopPropagation();
    selectView('overworld');
  });

  worldMapViewport.addEventListener('pointerdown', onPointerDown);
  worldMapViewport.addEventListener('pointermove', onPointerMove);
  worldMapViewport.addEventListener('pointerup', onPointerEnd);
  worldMapViewport.addEventListener('pointercancel', onPointerEnd);
  worldMapViewport.addEventListener('lostpointercapture', onPointerEnd);
  worldMapViewport.addEventListener('contextmenu', (event) => event.preventDefault());

  worldMapViewport.addEventListener(
    'wheel',
    (event) => {
      if (!worldMapOpen) return;
      event.preventDefault();
      const p = pointerPosition(event as unknown as PointerEvent);
      const factor = Math.exp(-event.deltaY * 0.0015);
      zoomAt(factor, p.x, p.y);
    },
    { passive: false },
  );

  window.addEventListener('resize', () => {
    if (!worldMapOpen) return;
    resetView();
    drawWorldMap();
  });
}
