import { CALLSIGNS } from '../game/config';
import {
  HAIR_COLORS,
  HAIR_STYLES,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
  sanitizeAppearance,
  type CharacterAppearance,
} from '../game/progression';
import {
  callsignInput,
  characterStage,
  creatorPanels,
  creatorPill,
  creatorPillChip,
  creatorPillText,
  hexCss,
  landingError,
  randomNameBtn,
} from './dom';
import { appState, pickRandom, saveProfile } from './state';

// ---------------------------------------------------------------------------
// Character Creator (landing screen; touch, mouse, keyboard and gamepad)
// ---------------------------------------------------------------------------

const CREATOR_GROUPS: Array<{
  key: keyof CharacterAppearance;
  label: string;
  short: string;
  colors?: number[];
  names: string[];
}> = [
  {
    key: 'skin',
    label: 'Skin Tone',
    short: 'Skin',
    colors: SKIN_TONES,
    names: ['Fair', 'Light', 'Tan', 'Warm', 'Bronze', 'Deep'],
  },
  { key: 'hairStyle', label: 'Hair Style', short: 'Hair', names: [...HAIR_STYLES] },
  {
    key: 'hairColor',
    label: 'Hair Color',
    short: 'Color',
    colors: HAIR_COLORS,
    names: ['Jet', 'Chestnut', 'Auburn', 'Golden', 'Crimson', 'Silver'],
  },
  {
    key: 'shirt',
    label: 'Shirt Color',
    short: 'Shirt',
    colors: SHIRT_COLORS,
    names: ['Forest', 'Crimson', 'Cobalt', 'Amber', 'Violet', 'Slate'],
  },
  {
    key: 'pants',
    label: 'Pants Color',
    short: 'Pants',
    colors: PANTS_COLORS,
    names: ['Charcoal', 'Plum', 'Indigo', 'Mocha', 'Olive', 'Taupe'],
  },
];

function creatorOptionName(group: (typeof CREATOR_GROUPS)[number], index: number): string {
  return group.names[index] ?? `${group.label} ${index + 1}`;
}

export function renderCreator(): void {
  const profile = appState.profile;
  const activeIndex = Math.max(0, Math.min(CREATOR_GROUPS.length - 1, appState.creatorPadRow));
  for (const panel of creatorPanels) {
    for (let index = 0; index < CREATOR_GROUPS.length; index++) {
      const group = CREATOR_GROUPS[index];
      const row = panel.querySelector<HTMLElement>(`[data-creator-row="${group.key}"]`);
      if (!row) continue;
      const values: Array<number | string> = group.colors ?? group.names;
      const count = values.length;
      const current = Math.max(0, Math.min(count - 1, profile.appearance[group.key]));
      const name = creatorOptionName(group, current);
      const chip = row.querySelector<HTMLElement>(`[data-creator-chip="${group.key}"]`);
      if (chip) {
        if (group.colors) {
          chip.style.display = 'inline-block';
          chip.style.background = hexCss(group.colors[current]);
        } else {
          chip.style.display = 'none';
        }
      }
      const text = row.querySelector<HTMLElement>(`[data-creator-text="${group.key}"]`);
      if (text) text.textContent = name;
      row.dataset.value = String(current);
      row.classList.toggle('cc-active', index === activeIndex);
      row.setAttribute('aria-label', `${group.label}: ${name}`);
      row.querySelectorAll<HTMLButtonElement>('[data-creator-arrow]').forEach((btn) => {
        const dir = btn.dataset.dir === '-1' ? 'Previous' : 'Next';
        btn.setAttribute('aria-label', `${dir} ${group.label.toLowerCase()} (${name})`);
      });
    }
  }
  // Subtle option pill on the landing stage (for example "Skin • Warm").
  const activeGroup = CREATOR_GROUPS[activeIndex];
  const activeValues: Array<number | string> = activeGroup.colors ?? activeGroup.names;
  const activeCurrent = Math.max(0, Math.min(activeValues.length - 1, profile.appearance[activeGroup.key]));
  const activeName = creatorOptionName(activeGroup, activeCurrent);
  creatorPillText.textContent = `${activeGroup.short} • ${activeName}`;
  creatorPill.dataset.group = activeGroup.key;
  creatorPill.dataset.value = activeName;
  if (activeGroup.colors) {
    creatorPillChip.style.display = 'inline-block';
    creatorPillChip.style.background = hexCss(activeGroup.colors[activeCurrent]);
  } else {
    creatorPillChip.style.display = 'none';
  }
}

export function stepAppearance(groupKey: string, direction: number): void {
  const group = CREATOR_GROUPS.find((entry) => entry.key === groupKey);
  if (!group) return;
  const values: Array<number | string> = group.colors ?? group.names;
  const count = values.length;
  if (count <= 1) return;
  const current = Math.max(0, Math.min(count - 1, appState.profile.appearance[group.key]));
  const next = ((current + direction) % count + count) % count;
  applyAppearance(groupKey, next);
}

function applyAppearance(group: string, value: number): void {
  if (!CREATOR_GROUPS.some((entry) => entry.key === group)) return;
  appState.profile.appearance = sanitizeAppearance({ ...appState.profile.appearance, [group]: value });
  saveProfile(appState.profile);
  renderCreator();
  // Update the live 3D character immediately, even before entering the world.
  appState.game.setPreviewAppearance(appState.profile.appearance);
  if (appState.network) {
    appState.network.setLocalAppearance(appState.profile.appearance);
  }
  landingError.hidden = true;
}

export function randomizeName(): void {
  let next = pickRandom(CALLSIGNS);
  for (let i = 0; i < 6 && next === callsignInput.value; i++) next = pickRandom(CALLSIGNS);
  callsignInput.value = next;
  appState.profile.name = next;
  saveProfile(appState.profile);
  landingError.hidden = true;
}

// Gamepad creator navigation: D-pad Up/Down selects a row, Left/Right changes
// the value, X picks a random name.
const creatorPadPrev = { left: false, right: false, up: false, down: false, x: false };

let creatorPadRaf = 0;

function scheduleCreatorGamepad(): void {
  if (creatorPadRaf !== 0) return;
  creatorPadRaf = window.requestAnimationFrame(pollCreatorGamepad);
}

export function startCreatorGamepadPoll(): void {
  scheduleCreatorGamepad();
}

export function pollCreatorGamepad(): void {
  creatorPadRaf = 0;
  const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
  let pad: Gamepad | null = null;
  for (const candidate of pads) {
    if (candidate && candidate.connected) {
      pad = candidate;
      break;
    }
  }
  const panel = appState.screen === 'landing' ? document.getElementById('creator-panel') : null;
  if (!pad || !panel) {
    creatorPadPrev.left = false;
    creatorPadPrev.right = false;
    creatorPadPrev.up = false;
    creatorPadPrev.down = false;
    creatorPadPrev.x = false;
    scheduleCreatorGamepad();
    return;
  }
  const rows = Array.from(panel.querySelectorAll<HTMLElement>('.creator-row'));
  const b = (index: number) => Boolean(pad!.buttons[index]?.pressed || (pad!.buttons[index]?.value ?? 0) > 0.5);
  const ax = pad.axes[0] ?? 0;
  const ay = pad.axes[1] ?? 0;
  const left = b(14) || ax < -0.55;
  const right = b(15) || ax > 0.55;
  const up = b(12) || ay < -0.55;
  const down = b(13) || ay > 0.55;
  const x = b(2);
  if (rows.length > 0) {
    appState.creatorPadRow =
      ((appState.creatorPadRow % rows.length) + rows.length) % rows.length;
    if (!up && creatorPadPrev.up && rows.length > 0) {
      appState.creatorPadRow = (appState.creatorPadRow - 1 + rows.length) % rows.length;
      renderCreator();
    }
    if (!down && creatorPadPrev.down && rows.length > 0) {
      appState.creatorPadRow = (appState.creatorPadRow + 1) % rows.length;
      renderCreator();
    }
    for (const other of creatorPanels) {
      other.querySelectorAll<HTMLElement>('.creator-row').forEach((row) => row.classList.remove('pad-focus'));
    }
    rows[appState.creatorPadRow].classList.add('pad-focus');
    const group = rows[appState.creatorPadRow].dataset.creatorRow;
    const leftEdge = !left && creatorPadPrev.left;
    const rightEdge = !right && creatorPadPrev.right;
    if (group && (leftEdge || rightEdge)) {
      stepAppearance(group, rightEdge ? 1 : -1);
    }
    if (!x && creatorPadPrev.x) randomizeName();
  }
  creatorPadPrev.left = left;
  creatorPadPrev.right = right;
  creatorPadPrev.up = up;
  creatorPadPrev.down = down;
  creatorPadPrev.x = x;
  scheduleCreatorGamepad();
}

export function syncPreviewAnchor(): void {
  if (!characterStage) return;
  if (appState.screen === 'landing') {
    const rect = characterStage.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const cx = (rect.left + rect.width / 2) / Math.max(1, window.innerWidth);
      const cy = (rect.top + rect.height * 0.53) / Math.max(1, window.innerHeight);
      appState.game.setPreviewAnchor(Math.max(0.1, Math.min(0.9, cx)), Math.max(0.1, Math.min(0.9, cy)));
      return;
    }
  }
  appState.game.setPreviewAnchor(0.5, 0.5);
}

/** Binds creator arrows, random name buttons and the turntable drag stage. */
export function initCreatorInteractions(): void {
  randomNameBtn.addEventListener('click', randomizeName);

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const arrow = target.closest<HTMLButtonElement>('[data-creator-arrow]');
    if (arrow && arrow.dataset.creatorArrow) {
      const row = arrow.closest<HTMLElement>('.creator-row');
      if (row) {
        const panel = arrow.closest<HTMLElement>('[data-creator-panel]');
        if (panel) {
          const rows = Array.from(panel.querySelectorAll<HTMLElement>('.creator-row'));
          appState.creatorPadRow = Math.max(0, rows.indexOf(row));
        }
      }
      stepAppearance(arrow.dataset.creatorArrow, arrow.dataset.dir === '-1' ? -1 : 1);
      return;
    }
    const randomBtn = target.closest<HTMLButtonElement>('[data-random-name]');
    if (randomBtn) randomizeName();
  });

  // Touch / mouse drag to spin the live 3D preview turntable.
  if (characterStage) {
    let dragId: number | null = null;
    let lastX = 0;
    characterStage.addEventListener('pointerdown', (event) => {
      if (appState.screen !== 'landing') return;
      dragId = event.pointerId;
      lastX = event.clientX;
      try {
        characterStage.setPointerCapture(event.pointerId);
      } catch {
        // Ignore a capture that was not granted.
      }
      characterStage.classList.add('dragging');
      event.preventDefault();
    });
    characterStage.addEventListener('pointermove', (event) => {
      if (dragId !== event.pointerId) return;
      const dx = event.clientX - lastX;
      lastX = event.clientX;
      appState.game.spinPreview(dx);
    });
    const endDrag = (event: PointerEvent) => {
      if (dragId !== event.pointerId) return;
      dragId = null;
      characterStage.classList.remove('dragging');
      try {
        characterStage.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore a capture that has already ended.
      }
    };
    characterStage.addEventListener('pointerup', endDrag);
    characterStage.addEventListener('pointercancel', endDrag);
  }

  window.addEventListener('resize', syncPreviewAnchor);
  window.addEventListener('orientationchange', () => window.setTimeout(syncPreviewAnchor, 120));
}
