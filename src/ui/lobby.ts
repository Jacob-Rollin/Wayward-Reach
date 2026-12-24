import { SHIRT_COLORS } from '../game/progression';
import { sanitizeName } from '../game/Network';
import type { RosterPlayer } from '../game/types';
import { hexCss, themeCss } from './dom';
import { appState } from './state';

/** Renders the shared open-world roster (party panel). */
export function renderRoster(container: HTMLElement, roster: RosterPlayer[]): void {
  const rows: HTMLElement[] = [];
  const localId = appState.network?.localId ?? '';
  const sorted = [...roster].sort((a, b) => a.slot - b.slot);

  for (const player of sorted) {
    const row = document.createElement('div');
    row.className = 'roster-row';
    const isYou = player.id === localId;
    if (isYou) row.classList.add('is-you');

    const avatar = document.createElement('div');
    avatar.className = 'roster-avatar';
    const shirtTint = player.appearance ? SHIRT_COLORS[player.appearance.shirt] : undefined;
    avatar.style.setProperty('--slot-color', shirtTint !== undefined ? hexCss(shirtTint) : themeCss(player.color));
    avatar.textContent = sanitizeName(player.name).charAt(0).toUpperCase() || '?';

    const info = document.createElement('div');
    info.className = 'roster-info';
    const nameEl = document.createElement('div');
    nameEl.className = 'roster-name';
    nameEl.textContent = player.name;
    const metaEl = document.createElement('div');
    metaEl.className = 'roster-meta';
    metaEl.textContent = player.isHost ? 'World host · keeping the signal' : 'Exploring Wayward Reach';
    info.append(nameEl, metaEl);

    const tags = document.createElement('div');
    tags.className = 'roster-tags';
    if (player.isHost) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = 'Host';
      tags.appendChild(tag);
    }
    if (isYou) {
      const tag = document.createElement('span');
      tag.className = 'tag tag-you';
      tag.textContent = 'You';
      tags.appendChild(tag);
    }

    row.append(avatar, info, tags);
    rows.push(row);
  }

  if (rows.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'roster-row empty';
    empty.textContent = 'No other wanderers in the shared world yet.';
    rows.push(empty);
  }

  container.replaceChildren(...rows);
}
