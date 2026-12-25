import { perfPill, perfToggleBtn, perfToggleState } from './dom';
import { appState } from './state';

const STORAGE_KEY = 'wayward-reach:perf-hud';

let perfHudEnabled = true;
try {
  perfHudEnabled = localStorage.getItem(STORAGE_KEY) !== 'off';
} catch {
  perfHudEnabled = true;
}
let lastText = '';

function syncToggle(): void {
  perfToggleBtn.setAttribute('aria-pressed', String(perfHudEnabled));
  perfToggleState.textContent = perfHudEnabled ? 'On' : 'Off';
}

function applyVisibility(): void {
  const show = perfHudEnabled && appState.screen === 'game';
  perfPill.hidden = !show;
  if (!show) lastText = '';
}

export function isPerfHudEnabled(): boolean {
  return perfHudEnabled;
}

export function initPerfHud(): void {
  syncToggle();
  applyVisibility();
  perfToggleBtn.addEventListener('click', () => {
    perfHudEnabled = !perfHudEnabled;
    try {
      localStorage.setItem(STORAGE_KEY, perfHudEnabled ? 'on' : 'off');
    } catch {
      // Storage is optional.
    }
    syncToggle();
    applyVisibility();
  });
}

/** Called at 4 Hz from the game loop after render; writes only changed text. */
export function updatePerfHud(fps: number, frameMs: number, calls: number, triangles: number, visible: boolean): void {
  if (!perfHudEnabled || !visible || appState.screen !== 'game') {
    if (!perfPill.hidden) perfPill.hidden = true;
    lastText = '';
    return;
  }
  const trisK = Math.round(triangles / 1000);
  const frame = Math.max(0, frameMs).toFixed(1);
  const text = `FPS: ${Math.round(fps)} | Frame: ${frame}ms | Calls: ${Math.round(calls)} | Tris: ${trisK}k`;
  if (perfPill.hidden) perfPill.hidden = false;
  if (text !== lastText) {
    lastText = text;
    perfPill.textContent = text;
  }
}
