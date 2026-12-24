import { MAP_HALF, VILLAGE_CENTER } from '../game/config';
import {
  collectMapSnapshot,
  drawMapMarkers,
  drawMapTerrain,
  drawPlayerArrow,
  drawWildernessBorder,
  drawWorldLabels,
  MAP_WATER,
  MAP_WATER_DEEP,
  type MapSnapshot,
} from './mapRenderer';
import {
  clampNumber,
  worldMapCanvas,
  worldMapClose,
  worldMapMarker,
  worldMapOverlay,
  worldMapRecenter,
  worldMapViewport,
  worldMapZoomIn,
  worldMapZoomOut,
} from './dom';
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

function positionMarker(snapshot: MapSnapshot): void {
  const p = project(snapshot.player.x, snapshot.player.z);
  worldMapMarker.style.left = `${p.x.toFixed(1)}px`;
  worldMapMarker.style.top = `${p.y.toFixed(1)}px`;
  worldMapMarker.classList.toggle('in-wilderness', snapshot.inWilderness);

  // Keep the "You Are Here" pill above the icon and clear of the Emberwood
  // Village label at every zoom level (the label is drawn above the village).
  const fontScale = viewportSize.width < 540 ? 0.82 : clampNumber(view.scale / 1.25, 0.9, 1.12);
  const labelScale = Math.max(0.8, fontScale);
  const village = project(VILLAGE_CENTER.x, VILLAGE_CENTER.z);
  // The village label is drawn 36px below the village centre (see WORLD_LABELS).
  const labelY = village.y + 36 * labelScale;
  const pillHeight = viewportSize.width < 540 ? 18 : 22;
  const halfLabelHeight = 14 * fontScale * 0.65;
  const safeTop = labelY - halfLabelHeight - 8 - pillHeight - p.y;
  // Slightly above the player icon, and always above the village label.
  const pillTop = Math.min(-46, safeTop);
  const pill = worldMapMarker.querySelector<HTMLElement>('.worldmap-marker-label');
  if (pill) pill.style.top = `${pillTop.toFixed(1)}px`;
}

/** Renders the full 280 x 280 world map with live markers and labels. */
export function drawWorldMap(): void {
  if (!worldMapOpen) return;
  const ctx = worldMapCanvas.getContext('2d');
  if (!ctx) return;
  const { width, height, dpr } = measureViewport();
  const snapshot = collectMapSnapshot(appState.game);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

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

  // Faint 70-unit chart grid matching the 4 x 4 chunk layout.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 238, 200, 0.08)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 6]);
  for (let gx = -MAP_HALF; gx <= MAP_HALF; gx += 70) {
    const p = project(gx, 0);
    ctx.beginPath();
    ctx.moveTo(p.x, top);
    ctx.lineTo(p.x, top + mapSize);
    ctx.stroke();
  }
  for (let gz = -MAP_HALF; gz <= MAP_HALF; gz += 70) {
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

  // Labels sit above the dots and carry a dark halo so place names stay clear.
  const fontScale = width < 540 ? 0.82 : clampNumber(view.scale / 1.25, 0.9, 1.12);
  drawWorldLabels(ctx, projectPoint, fontScale, { width, height });

  const player = projectPoint(snapshot.player.x, snapshot.player.z);
  drawPlayerArrow(ctx, player.x, player.y, snapshot.player.facing, 0, snapshot.inWilderness, 1.05);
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

  positionMarker(snapshot);
}

export function isWorldMapOpen(): boolean {
  return worldMapOpen;
}

export function showWorldMap(): void {
  if (worldMapOpen) return;
  worldMapOpen = true;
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
}

export function hideWorldMap(): void {
  if (!worldMapOpen) return;
  worldMapOpen = false;
  window.cancelAnimationFrame(openFrame);
  worldMapOverlay.hidden = true;
  activePointers.clear();
  dragPointer = null;
  pinch = null;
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
