import { PLAYER_THEMES } from '../game/config';
import { SHIRT_COLORS, type BossId } from '../game/progression';
import type { PlayerProfile } from '../game/types';
import {
  body,
  bossBar,
  bossFill,
  bossHpText,
  bossNameEl,
  btnBlock,
  controlHint,
  hexCss,
  homeTeleportBtn,
  homeTeleportLabel,
  hpFill,
  hpText,
  hudAvatar,
  hudName,
  levelUpBanner,
  levelUpLevel,
  levelUpSkill,
  locationNameEl,
  locationWrap,
  netStatus,
  netStatusText,
  oreCount,
  promptKeyEl,
  roomChip,
  roomChipCode,
  roomChipCount,
  roomChipLabel,
  roomChipSep,
  woodCount,
  xpCount,
  zoneBanner,
  zoneBannerKicker,
  zoneBannerSub,
  zoneBannerTitle,
} from './dom';
import { promptKeyLabel } from './floatingText';
import { appState } from './state';

export function setHudHero(hero: PlayerProfile): void {
  hudName.textContent = hero.name;
  const theme = PLAYER_THEMES[((hero.color % PLAYER_THEMES.length) + PLAYER_THEMES.length) % PLAYER_THEMES.length];
  const shirtColor = hero.appearance ? SHIRT_COLORS[hero.appearance.shirt] : undefined;
  hudAvatar.style.setProperty('--theme-color', shirtColor !== undefined ? hexCss(shirtColor) : theme.css);
}

export function bumpResource(counter: HTMLElement): void {
  const wrapper = counter.closest('.resource');
  if (!wrapper) return;
  wrapper.classList.remove('bump');
  void (wrapper as HTMLElement).offsetWidth;
  wrapper.classList.add('bump');
}

export function setLocation(name: string, danger: boolean): void {
  // The old persistent zone label stays hidden. Zone changes show the timed
  // toast banner instead (see showZoneBanner).
  locationNameEl.textContent = name;
  locationWrap.classList.toggle('danger', danger);
  locationWrap.hidden = true;
}

const HINT_KEYBOARD =
  '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move<span class="hint-sep">·</span><kbd>Q</kbd><kbd>E</kbd> Orbit<span class="hint-sep">·</span>Right-click / <kbd>Shift</kbd> Block<span class="hint-sep">·</span>Wheel Zoom<span class="hint-sep">·</span><kbd>Space</kbd> / Click Attack<span class="hint-sep">·</span><kbd>F</kbd> Interact<span class="hint-sep">·</span><kbd>R</kbd> Food<span class="hint-sep">·</span><kbd>C</kbd> Chat<span class="hint-sep">·</span><kbd>H</kbd> Home<span class="hint-sep">·</span><kbd>M</kbd> Map';
const HINT_GAMEPAD =
  '<kbd>LS</kbd> Move<span class="hint-sep">·</span><kbd>RS</kbd> Look<span class="hint-sep">·</span><kbd>A</kbd> Attack<span class="hint-sep">·</span><kbd>X</kbd> Interact<span class="hint-sep">·</span><kbd>LB</kbd> Block / Parry<span class="hint-sep">·</span><kbd>D-Pad ↑</kbd> Quick Chat<span class="hint-sep">·</span><kbd>View</kbd> Map';

export function updateControlHint(): void {
  controlHint.innerHTML = appState.input.mode === 'gamepad' ? HINT_GAMEPAD : HINT_KEYBOARD;
  promptKeyEl.textContent = promptKeyLabel();
  appState.currentPromptKey = '';
}

export function applyStats(stats: { wood: number; ore: number; combatXp: number }): void {
  const previous = appState.lastStats;
  appState.lastStats = { ...stats };
  woodCount.textContent = String(stats.wood);
  oreCount.textContent = String(stats.ore);
  xpCount.textContent = String(stats.combatXp);
  if (stats.wood !== previous.wood) bumpResource(woodCount);
  if (stats.ore !== previous.ore) bumpResource(oreCount);
  if (stats.combatXp !== previous.combatXp) bumpResource(xpCount);
}

export function applyHp(hp: number, maxHp: number): void {
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  hpFill.style.width = `${(ratio * 100).toFixed(1)}%`;
  hpFill.classList.toggle('low', ratio < 0.32);
  hpText.textContent = String(Math.max(0, Math.ceil(hp)));
}

let zoneBannerTimer = 0;

export function showZoneBanner(name: string, subtitle: string, danger: boolean): void {
  window.clearTimeout(zoneBannerTimer);
  zoneBannerTitle.textContent = name;
  zoneBannerSub.textContent = subtitle;
  zoneBannerKicker.textContent = danger ? 'DANGEROUS AREA' : 'ENTERING';
  zoneBanner.classList.toggle('danger', danger);
  zoneBanner.hidden = false;
  zoneBanner.classList.remove('show');
  void zoneBanner.offsetWidth;
  zoneBanner.classList.add('show');
  // 2.5 second fade-in / fade-out toast.
  zoneBannerTimer = window.setTimeout(() => {
    zoneBanner.classList.remove('show');
    zoneBanner.hidden = true;
  }, 2500);
}

export function hideZoneBanner(): void {
  window.clearTimeout(zoneBannerTimer);
  zoneBanner.hidden = true;
  zoneBanner.classList.remove('show');
}

export function setBossBar(bar: { visible: boolean; id: BossId | null; name: string; hp: number; maxHp: number }): void {
  bossBar.hidden = !bar.visible;
  body.classList.toggle('boss-active', bar.visible);
  if (!bar.visible) return;
  if (bar.name) bossNameEl.textContent = bar.name;
  bossBar.dataset.boss = bar.id ?? '';
  const pct = Math.min(1, Math.max(0, bar.hp / Math.max(1, bar.maxHp)));
  bossFill.style.width = `${(pct * 100).toFixed(1)}%`;
  bossFill.classList.toggle('low', pct < 0.3);
  bossHpText.textContent = `${bar.hp} / ${bar.maxHp}`;
}

export function updateNetUi(): void {
  const { network, currentRoster, isHost, screen, online, guestMode } = appState;
  const inWorld = Boolean(online && network && network.modeKind);
  const count = Math.max(1, currentRoster.length || 1);
  roomChip.hidden = screen !== 'game';
  roomChip.classList.toggle('solo', !inWorld);
  roomChipLabel.hidden = !inWorld;
  roomChipCode.textContent = inWorld ? 'OPEN' : guestMode ? 'GUEST' : 'SOLO';
  roomChipSep.hidden = !inWorld;
  roomChipCount.hidden = !inWorld;
  roomChipCount.textContent = inWorld ? `${count} online` : '';
  roomChip.setAttribute(
    'aria-label',
    inWorld ? `Wayward Reach open world, ${count} online. Open party panel` : 'Offline play',
  );
  netStatus.classList.remove('online', 'lost');

  if (!inWorld) {
    roomChip.setAttribute('tabindex', '-1');
    netStatusText.textContent = guestMode ? 'Guest · offline' : 'Solo';
    return;
  }
  roomChip.removeAttribute('tabindex');
  netStatus.classList.add('online');
  if (count > 1) netStatusText.textContent = `Open world · ${count} online`;
  else if (isHost) netStatusText.textContent = 'Open world · waiting for players';
  else netStatusText.textContent = 'Open world · connected';
}

export function resetBlockUi(): void {
  btnBlock.classList.remove('guarding', 'parry-ready', 'crit-armed', 'cooldown');
  btnBlock.setAttribute('aria-pressed', 'false');
}

export function applyGuardUi(state: { guarding: boolean; parryReady: boolean; cooldown: number; crit: boolean }): void {
  btnBlock.classList.toggle('guarding', state.guarding);
  btnBlock.classList.toggle('parry-ready', state.parryReady);
  btnBlock.classList.toggle('crit-armed', state.crit);
  btnBlock.classList.toggle('cooldown', state.cooldown > 0.05);
  btnBlock.setAttribute('aria-pressed', String(state.guarding));
}

export function applyHomeUi(progress: number, active: boolean, cooldown: number): void {
  homeTeleportBtn.classList.toggle('channeling', active);
  homeTeleportBtn.classList.toggle('cooldown', !active && cooldown > 0.05);
  homeTeleportBtn.style.setProperty('--tp', progress.toFixed(3));
  homeTeleportBtn.setAttribute('aria-pressed', String(active));
  if (active) homeTeleportLabel.textContent = `${Math.max(0.1, (1 - progress) * 5).toFixed(1)}s`;
  else if (cooldown > 0.05) homeTeleportLabel.textContent = `${Math.ceil(cooldown)}s`;
  else homeTeleportLabel.textContent = 'Home';
}

export function resetHomeTeleportUi(): void {
  homeTeleportBtn.classList.remove('channeling', 'cooldown');
  homeTeleportBtn.style.setProperty('--tp', '0');
  homeTeleportBtn.setAttribute('aria-pressed', 'false');
  homeTeleportLabel.textContent = 'Home';
}

let levelUpTimer = 0;

export function showLevelUpBanner(skill: string, level: number): void {
  window.clearTimeout(levelUpTimer);
  levelUpSkill.textContent = skill;
  levelUpLevel.textContent = `Level ${level}`;
  levelUpBanner.hidden = false;
  levelUpBanner.classList.remove('show');
  void levelUpBanner.offsetWidth;
  levelUpBanner.classList.add('show');
  levelUpTimer = window.setTimeout(() => {
    levelUpBanner.classList.remove('show');
    levelUpBanner.hidden = true;
  }, 2400);
}

export function hideLevelUpBanner(): void {
  window.clearTimeout(levelUpTimer);
  levelUpBanner.classList.remove('show');
  levelUpBanner.hidden = true;
}
