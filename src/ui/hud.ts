import { PLAYER_THEMES } from '../game/config';
import { BLOCK_COOLDOWN, BUFF_ICONS, PRAYER_BUFF_TIME, SHIRT_COLORS, type ActiveBuffs, type BossId } from '../game/progression';
import type { PlayerProfile } from '../game/types';
import {
  body,
  bossBar,
  bossFill,
  bossHpText,
  bossNameEl,
  btnBlock,
  btnDodge,
  buffIconsEl,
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
  prayerFill,
  promptKeyEl,
  roomChip,
  roomChipCode,
  roomChipCount,
  roomChipLabel,
  roomChipSep,
  staminaFill,
  woodCount,
  xpCount,
  xpSliverFill,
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

type ControlRow = [keys: string[], label: string];

const KEYBOARD_ROWS: ControlRow[] = [
  [['W', 'A', 'S', 'D'], 'Move'],
  [['Shift'], 'Sprint'],
  [['C', 'Space'], 'Dodge Roll'],
  [['Left-Click'], 'Attack'],
  [['Right / Middle Drag'], 'Camera Orbit & Pitch'],
  [['Right-Click'], 'Block / Parry'],
  [['E', 'F'], 'Interact'],
  [['Q'], 'Orbit camera'],
  [['1', '–', '8'], 'Hotbar Slots'],
  [['R'], 'Eat food'],
  [['V'], 'Quick Chat'],
  [['M'], 'World map'],
  [['H'], 'Home teleport'],
  [['Tab'], 'Backpack'],
  [['Esc'], 'Close / Menu'],
  [['Wheel'], 'Zoom'],
];

const GAMEPAD_ROWS: ControlRow[] = [
  [['LS'], 'Move'],
  [['RS'], 'Look'],
  [['A'], 'Attack'],
  [['X'], 'Interact'],
  [['LB'], 'Block / Parry'],
  [['B', 'Circle'], 'Dodge Roll'],
  [['D-Pad ↑'], 'Quick Chat'],
  [['View'], 'World map'],
  [['Menu'], 'Backpack'],
];

function controlsGroup(title: string, rows: ControlRow[]): string {
  const body = rows
    .map(
      ([keys, label]) =>
        `<div class="controls-row"><span class="controls-label">${label}</span><span class="controls-keys">${keys
          .map((key) => `<kbd>${key}</kbd>`)
          .join('')}</span></div>`,
    )
    .join('');
  return `<div class="controls-group"><span class="controls-group-title">${title}</span>${body}</div>`;
}

export function updateControlHint(): void {
  controlHint.innerHTML = controlsGroup('KEYBOARD & MOUSE', KEYBOARD_ROWS) + controlsGroup('CONTROLLER', GAMEPAD_ROWS);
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

let staminaValueEl: HTMLElement | null = null;
let prayerValueEl: HTMLElement | null = null;

/** Adds larger HUD value readouts for the Player Frame and XP bar tooltip. */
export function initHudPolish(): void {
  const ensureValue = (barSelector: string, id: string): HTMLElement | null => {
    const bar = document.querySelector<HTMLElement>(barSelector);
    if (!bar) return null;
    let el = bar.querySelector<HTMLElement>(`#${id}`);
    if (!el) {
      el = document.createElement('span');
      el.id = id;
      el.className = 'rpg-bar-value';
      bar.append(el);
    }
    return el;
  };
  staminaValueEl = ensureValue('#hero-card .rpg-bar.stamina', 'stamina-text');
  prayerValueEl = ensureValue('#hero-card .rpg-bar.prayer', 'prayer-text');
  if (staminaValueEl) staminaValueEl.textContent = '100/100';
  if (prayerValueEl) prayerValueEl.textContent = `0/${PRAYER_BUFF_TIME}`;
  const xp = document.querySelector<HTMLElement>('#hero-card .xp-sliver');
  if (xp) xp.setAttribute('role', 'progressbar');
}

export function applyHp(hp: number, maxHp: number): void {
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  hpFill.style.width = `${(ratio * 100).toFixed(1)}%`;
  hpFill.classList.toggle('low', ratio < 0.32);
  hpText.textContent = `${Math.max(0, Math.ceil(hp))}/${Math.max(0, Math.ceil(maxHp))}`;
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
    netStatusText.textContent = 'Offline';
    netStatus.setAttribute('aria-label', guestMode ? 'Offline · Guest play' : 'Offline · Solo play');
    return;
  }
  roomChip.removeAttribute('tabindex');
  netStatus.classList.add('online');
  const cloudLabel = count > 1 ? `Cloud · ${count} online` : isHost ? 'Cloud · open world' : 'Cloud · connected';
  netStatusText.textContent = 'Cloud';
  netStatus.setAttribute('aria-label', cloudLabel);
}

export function resetBlockUi(): void {
  btnBlock.classList.remove('guarding', 'parry-ready', 'crit-armed', 'cooldown');
  btnBlock.setAttribute('aria-pressed', 'false');
  btnDodge.classList.remove('cooldown', 'dodging', 'jet');
  staminaFill.style.width = '100%';
  if (staminaValueEl) staminaValueEl.textContent = '100/100';
  staminaFill.classList.remove('guarding', 'parrying');
}

export function applyGuardUi(state: {
  guarding: boolean;
  parryReady: boolean;
  cooldown: number;
  crit: boolean;
  stamina?: number;
  dodgeCooldown?: number;
  dodgeMax?: number;
  jet?: boolean;
}): void {
  btnBlock.classList.toggle('guarding', state.guarding);
  btnBlock.classList.toggle('parry-ready', state.parryReady);
  btnBlock.classList.toggle('crit-armed', state.crit);
  btnBlock.classList.toggle('cooldown', state.cooldown > 0.05);
  btnBlock.setAttribute('aria-pressed', String(state.guarding));
  const staminaRatio =
    typeof state.stamina === 'number'
      ? Math.max(0, Math.min(1, state.stamina / 100))
      : state.cooldown > 0.05
        ? Math.max(0, 1 - state.cooldown / BLOCK_COOLDOWN)
        : 1;
  staminaFill.style.width = `${(staminaRatio * 100).toFixed(1)}%`;
  if (staminaValueEl) {
    const points = typeof state.stamina === 'number' ? state.stamina : staminaRatio * 100;
    staminaValueEl.textContent = `${Math.round(Math.max(0, Math.min(100, points)))}/100`;
  }
  staminaFill.classList.toggle('guarding', state.guarding);
  staminaFill.classList.toggle('parrying', state.parryReady || state.crit);
  staminaFill.classList.toggle('low', staminaRatio < 0.25);
  const dodgeCd = state.dodgeCooldown ?? 0;
  btnDodge.classList.toggle('cooldown', dodgeCd > 0.05);
  btnDodge.classList.toggle('jet', Boolean(state.jet));
  btnDodge.style.setProperty('--dodge-cd', String(Math.max(0, Math.min(1, dodgeCd / Math.max(0.1, state.dodgeMax ?? 1.2)))));
  if (dodgeCd > 0.05) btnDodge.style.setProperty('--tp', String(Math.max(0, Math.min(1, 1 - dodgeCd / Math.max(0.1, state.dodgeMax ?? 1.2)))));
  else btnDodge.style.removeProperty('--tp');
}

/** Active potion/food buff icons beneath the top-left HP/Stamina frame. */
export function applyBuffIcons(buffs: ActiveBuffs): void {
  if (!buffIconsEl) return;
  const nodes: HTMLElement[] = [];
  for (const def of BUFF_ICONS) {
    const seconds = buffs[def.key] ?? 0;
    if (seconds <= 0.05) continue;
    const chip = document.createElement('span');
    chip.className = 'buff-icon';
    chip.style.setProperty('--buff-color', def.color);
    chip.setAttribute('aria-label', `${def.label} · ${Math.ceil(seconds)}s`);
    const label = document.createElement('b');
    label.textContent = def.short;
    const time = document.createElement('span');
    time.textContent = `${Math.ceil(seconds)}s`;
    chip.append(label, time);
    nodes.push(chip);
  }
  buffIconsEl.replaceChildren(...nodes);
  buffIconsEl.hidden = nodes.length === 0;
}

export function applyPrayer(seconds: number): void {
  const ratio = Math.max(0, Math.min(1, seconds / PRAYER_BUFF_TIME));
  prayerFill.style.width = `${(ratio * 100).toFixed(1)}%`;
  prayerFill.classList.toggle('active', seconds > 0.05);
  if (prayerValueEl) prayerValueEl.textContent = `${Math.max(0, Math.ceil(seconds))}/${PRAYER_BUFF_TIME}`;
}

export function applyXpSliver(pct: number): void {
  xpSliverFill.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
}

/** Hover tooltip for the Combat XP bar with exact XP into / needed for next level. */
export function setXpTooltip(progress: { into: number; need: number; level: number }): void {
  const xp = document.querySelector<HTMLElement>('#hero-card .xp-sliver');
  if (!xp) return;
  const label = progress.need > 0
    ? `Combat XP Lv ${progress.level}: ${Math.floor(progress.into)}/${progress.need} XP (${Math.max(0, Math.ceil(progress.need - progress.into))} XP to next level)`
    : `Combat XP Lv ${progress.level}: maximum level`;
  xp.setAttribute('aria-label', label);
  xp.dataset.tooltip = label;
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
  }, 4500);
}

export function hideLevelUpBanner(): void {
  window.clearTimeout(levelUpTimer);
  levelUpBanner.classList.remove('show');
  levelUpBanner.hidden = true;
}

// ---------------------------------------------------------------------------
// Active Quest Tracker HUD (bottom-left desktop, top-left mobile safe area)
// ---------------------------------------------------------------------------

let trackerCard: HTMLElement | null = null;
let trackerKickerEl: HTMLElement | null = null;
let trackerTitleEl: HTMLElement | null = null;
let trackerHintEl: HTMLElement | null = null;
let trackerRowsEl: HTMLElement | null = null;
let trackerCollapseBtn: HTMLButtonElement | null = null;
let trackerCloseBtn: HTMLButtonElement | null = null;
let trackerAcceptedSeen = new Set<string>();
let trackerInitialized = false;
let trackerLastTrackedId: string | null = null;
let trackerManuallyHidden = false;
let trackerCollapsed = false;
let trackerSignature = '';

/** Creates the compact Active Quest Tracker card once and keeps it live. */
export function initQuestTracker(): void {
  if (document.getElementById('active-quest-tracker')) return;
  const card = document.createElement('aside');
  card.id = 'active-quest-tracker';
  card.className = 'active-quest-tracker';
  card.hidden = true;
  card.setAttribute('aria-label', 'Active Quest Tracker');
  const head = document.createElement('div');
  head.className = 'aqt-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'aqt-title-wrap';
  const kicker = document.createElement('span');
  kicker.className = 'aqt-kicker';
  kicker.textContent = 'ACTIVE QUEST';
  const title = document.createElement('strong');
  title.className = 'aqt-title';
  titleWrap.append(kicker, title);
  const controls = document.createElement('div');
  controls.className = 'aqt-controls';
  const collapse = document.createElement('button');
  collapse.type = 'button';
  collapse.className = 'aqt-btn';
  collapse.textContent = '−';
  collapse.setAttribute('aria-label', 'Collapse quest tracker');
  collapse.addEventListener('click', () => {
    trackerCollapsed = !trackerCollapsed;
    card.classList.toggle('collapsed', trackerCollapsed);
    collapse.textContent = trackerCollapsed ? '+' : '−';
    collapse.setAttribute('aria-label', trackerCollapsed ? 'Expand quest tracker' : 'Collapse quest tracker');
  });
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'aqt-btn';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Hide quest tracker');
  close.addEventListener('click', () => {
    trackerManuallyHidden = true;
    card.hidden = true;
  });
  controls.append(collapse, close);
  head.append(titleWrap, controls);
  const hint = document.createElement('div');
  hint.className = 'aqt-hint';
  const rows = document.createElement('ul');
  rows.className = 'aqt-rows';
  card.append(head, hint, rows);
  body.append(card);
  trackerCard = card;
  trackerKickerEl = kicker;
  trackerTitleEl = title;
  trackerHintEl = hint;
  trackerRowsEl = rows;
  trackerCollapseBtn = collapse;
  trackerCloseBtn = close;
  window.setInterval(updateQuestTracker, 200);
  updateQuestTracker();
}

function updateQuestTracker(): void {
  const card = trackerCard;
  if (!card) return;
  const game = appState.game;
  if (!game || appState.screen !== 'game' || !game.isPlaying) {
    card.hidden = true;
    return;
  }
  const views = game.questState.quests;
  const acceptedIds = new Set(views.filter((v) => v.accepted && !v.claimed).map((v) => v.def.id));
  const newlyAccepted = [...acceptedIds].filter((id) => !trackerAcceptedSeen.has(id));
  if (!trackerInitialized) {
    trackerInitialized = true;
    if (!game.trackedQuestId) {
      const first = views.find((v) => v.accepted && !v.claimed && v.def.act === 'Act I') ?? views.find((v) => v.accepted && !v.claimed);
      if (first) game.trackedQuestId = first.def.id;
    }
  } else if (newlyAccepted.length > 0) {
    game.trackedQuestId = newlyAccepted[0];
    trackerManuallyHidden = false;
  }
  trackerAcceptedSeen = acceptedIds;
  const currentId = game.trackedQuestId;
  if (currentId !== trackerLastTrackedId) {
    trackerLastTrackedId = currentId;
    trackerManuallyHidden = false;
  }
  const target = game.trackedQuestTarget;
  const view = currentId ? views.find((v) => v.def.id === currentId) : null;
  if (!currentId || !target || !view || view.claimed) {
    card.hidden = true;
    return;
  }
  card.hidden = trackerManuallyHidden;
  if (trackerManuallyHidden) return;
  const isLead = !view.accepted;
  const rows = isLead ? [] : view.objectives.map((o) => ({
    label: o.def.label,
    progress: o.progress,
    target: o.def.target,
    complete: o.complete,
  }));
  const sig = [currentId, view.def.name, isLead ? 'lead' : 'accepted', target.hint, target.ready, rows.map((r) => `${r.label}:${r.progress}/${r.target}`).join('|')].join('~');
  if (sig === trackerSignature) return;
  trackerSignature = sig;
  card.classList.toggle('lead', isLead);
  card.classList.toggle('ready', !isLead && target.ready);
  if (trackerKickerEl) {
    trackerKickerEl.textContent = isLead ? 'QUEST LEAD · NOT STARTED' : 'ACTIVE QUEST';
  }
  if (trackerTitleEl) trackerTitleEl.textContent = view.def.name;
  if (trackerHintEl) {
    trackerHintEl.textContent = !isLead && target.ready ? `Return to ${view.def.giver}` : target.hint;
    trackerHintEl.classList.toggle('ready', !isLead && target.ready);
  }
  if (trackerRowsEl) {
    trackerRowsEl.hidden = isLead;
    if (isLead) {
      trackerRowsEl.replaceChildren();
      return;
    }
    const nodes = rows.map((row) => {
      const li = document.createElement('li');
      li.className = row.complete ? 'done' : '';
      const mark = document.createElement('span');
      mark.className = 'aqt-mark';
      mark.textContent = row.complete ? '✓' : '○';
      const label = document.createElement('span');
      label.className = 'aqt-label';
      label.textContent = row.label;
      const count = document.createElement('span');
      count.className = 'aqt-count';
      count.textContent = `${row.progress}/${row.target}${row.complete ? ' ✓' : ''}`;
      li.append(mark, label, count);
      return li;
    });
    trackerRowsEl.replaceChildren(...nodes);
  }
}
