import { PLAYER_THEMES } from '../game/config';
import type { FloatKind, PromptInfo } from '../game/types';
import {
  body,
  clampNumber,
  floatingLayer,
  promptEl,
  promptKeyEl,
  promptTextEl,
  remoteTagsLayer,
  toastEl,
} from './dom';
import { appState, type RemoteTag } from './state';

let toastTimer = 0;
let toastFadeTimer = 0;
const WARNING_TOAST_RE = /requires|inventory full|not enough|cannot|can't|locked|blocked|too low|need |must |backpack full|nothing to|unknown|unavailable/i;

/** Upper-center RPG toast banner. Requirement/error toasts hide the interact prompt and stay 4.5s. */
export function showToast(message: string, duration = 4500): void {
  window.clearTimeout(toastTimer);
  window.clearTimeout(toastFadeTimer);
  toastEl.textContent = message;
  toastEl.hidden = false;
  toastEl.classList.remove('toast-out');
  toastEl.classList.remove('toast-show');
  // Restart the transition when a new message replaces an active toast.
  void toastEl.offsetWidth;
  toastEl.classList.add('toast-show');
  body.classList.toggle('toast-warning', WARNING_TOAST_RE.test(message));
  const fade = Math.min(320, Math.max(120, duration * 0.2));
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('toast-out');
    toastEl.classList.remove('toast-show');
    toastFadeTimer = window.setTimeout(() => {
      toastEl.hidden = true;
      toastEl.classList.remove('toast-out');
      body.classList.remove('toast-warning');
    }, fade);
  }, Math.max(0, duration - fade));
}

interface FloatPopup {
  el: HTMLDivElement;
  timer: number;
  active: boolean;
}

// Fixed DOM pool for floating XP/damage popups: hits never create elements.
const FLOAT_POOL_SIZE = 28;
const floatPool: FloatPopup[] = [];
let floatCursor = 0;

function releaseFloat(entry: FloatPopup): void {
  if (!entry.active) return;
  entry.active = false;
  window.clearTimeout(entry.timer);
  entry.el.style.display = 'none';
}

function initFloatPool(): void {
  if (floatPool.length > 0) return;
  for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.style.display = 'none';
    floatingLayer.appendChild(el);
    const entry: FloatPopup = { el, timer: 0, active: false };
    el.addEventListener('animationend', () => releaseFloat(entry));
    floatPool.push(entry);
  }
}

export function resetFloats(): void {
  for (const entry of floatPool) releaseFloat(entry);
}

export function spawnFloat(text: string, x: number, y: number, kind: FloatKind): void {
  if (x < -80 || x > window.innerWidth + 80 || y < -60 || y > window.innerHeight + 40) return;
  initFloatPool();
  let entry = floatPool.find((item) => !item.active);
  if (!entry) {
    entry = floatPool[floatCursor % floatPool.length];
    floatCursor += 1;
  }
  const el = entry.el;
  window.clearTimeout(entry.timer);
  entry.active = true;
  el.className = `float-text ${kind}`;
  el.textContent = text;
  const jitter = Math.round((Math.random() - 0.5) * 24);
  el.style.left = `${clampNumber(x + jitter, 70, window.innerWidth - 70)}px`;
  el.style.top = `${clampNumber(y, 24, window.innerHeight - 24)}px`;
  el.style.display = 'block';
  // Restart the CSS keyframes when a pooled element is reused mid-flight.
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  entry.timer = window.setTimeout(() => releaseFloat(entry), 1500);
}

export function promptKeyLabel(): string {
  if (appState.input.mode === 'gamepad') return 'X';
  if (appState.input.mode === 'touch') return 'Tap';
  return 'F';
}

export function updatePrompt(info: PromptInfo | null, _x: number, _y: number, visible: boolean): void {
  if (!info || !visible || appState.screen !== 'game') {
    if (!promptEl.hidden) promptEl.hidden = true;
    appState.currentPromptKey = '';
    return;
  }

  const key = `${appState.input.mode}|${info.kind}|${info.verb}`;
  if (key !== appState.currentPromptKey) {
    appState.currentPromptKey = key;
    promptKeyEl.textContent = promptKeyLabel();
    promptTextEl.textContent = info.verb;
    promptEl.hidden = false;
  }
  // Fixed lower-center HUD pill above the hotbar: never projected over the
  // target's nameplate or quest marker. Clear any stale inline coordinates.
  promptEl.style.left = '';
  promptEl.style.top = '';
  promptEl.classList.toggle('is-touch', body.classList.contains('is-touch'));
}

const remoteTags = new Map<string, RemoteTag>();

export function updateRemoteTag(
  id: string,
  x: number,
  y: number,
  visible: boolean,
  name: string,
  color: number,
): void {
  let tag = remoteTags.get(id);
  if (!tag) {
    const el = document.createElement('div');
    el.className = 'remote-tag';
    const dot = document.createElement('span');
    dot.className = 'tag-dot';
    const nameEl = document.createElement('span');
    nameEl.textContent = name;
    el.append(dot, nameEl);
    remoteTagsLayer.appendChild(el);
    tag = { el, dot, nameEl, name, color };
    remoteTags.set(id, tag);
  }
  if (tag.name !== name) {
    tag.name = name;
    tag.nameEl.textContent = name;
  }
  if (tag.color !== color) {
    tag.color = color;
    const css = PLAYER_THEMES[((color % PLAYER_THEMES.length) + PLAYER_THEMES.length) % PLAYER_THEMES.length].css;
    tag.dot.style.setProperty('--tag-color', css);
  }
  if (!visible || appState.screen !== 'game') {
    tag.el.hidden = true;
    return;
  }
  tag.el.hidden = false;
  tag.el.style.left = `${clampNumber(x, 44, window.innerWidth - 44)}px`;
  tag.el.style.top = `${Math.max(34, y)}px`;
}

export function removeRemoteTag(id: string): void {
  const tag = remoteTags.get(id);
  if (!tag) return;
  tag.el.remove();
  remoteTags.delete(id);
}

export function clearRemoteTags(): void {
  for (const tag of remoteTags.values()) tag.el.remove();
  remoteTags.clear();
}
