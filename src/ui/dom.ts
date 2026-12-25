import { PLAYER_THEMES } from '../game/config';

// Shared DOM handles and tiny presentation helpers used by the UI modules.
export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexCss(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function themeCss(color: number): string {
  return PLAYER_THEMES[((color % PLAYER_THEMES.length) + PLAYER_THEMES.length) % PLAYER_THEMES.length].css;
}

export const body = document.body;
export const canvas = byId<HTMLCanvasElement>('game-canvas');
export const bootScreen = byId('boot-screen');

export const landingScreen = byId('landing-screen');
export const callsignInput = byId<HTMLInputElement>('callsign');
export const callsignRow = byId('callsign-row');
export const randomNameBtn = byId<HTMLButtonElement>('random-name');
export const soloPlayBtn = byId<HTMLButtonElement>('enter-world');
export const enterWorldText = byId('enter-world-text');
export const creatorSection = byId('creator-panel');
export const characterStage = byId<HTMLElement>('character-stage');
export const creatorPill = byId<HTMLElement>('creator-pill');
export const creatorPillChip = byId<HTMLElement>('creator-pill-chip');
export const creatorPillText = byId<HTMLElement>('creator-pill-text');
export const landingError = byId('landing-error');
export const authPanel = byId('auth-panel');
export const authTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-auth-mode]'));
export const authForm = byId<HTMLFormElement>('auth-form');
export const authUsername = byId<HTMLInputElement>('auth-username');
export const authPassword = byId<HTMLInputElement>('auth-password');
export const authSubmitBtn = byId<HTMLButtonElement>('auth-submit');
export const authSubmitText = byId('auth-submit-text');
export const authMessage = byId('auth-message');
export const guestPlayBtn = byId<HTMLButtonElement>('guest-play');
export const accountBar = byId('account-bar');
export const accountStatus = byId('account-status');
export const accountSignOutBtn = byId<HTMLButtonElement>('account-signout');
export const landingSub = byId('landing-sub');
export const landingFooter = byId('landing-footer');

export const hud = byId('hud');
export const perfPill = byId('perf-pill');
export const perfToggleBtn = byId<HTMLButtonElement>('perf-toggle');
export const perfToggleState = byId('perf-toggle-state');
export const hudName = byId('hud-name');
export const hudLevel = byId('hud-level');
export const hudAvatar = byId('hud-avatar');
export const hpFill = byId('hp-fill');
export const hpText = byId('hp-text');
export const woodCount = byId('wood-count');
export const oreCount = byId('ore-count');
export const xpCount = byId('xp-count');
export const controlHint = byId('control-hint');
export const locationWrap = byId('location-wrap');
export const locationNameEl = byId('location-name');
export const downedBanner = byId('downed-banner');
export const roomChip = byId<HTMLButtonElement>('room-chip');
export const roomChipCode = byId('room-chip-code');
export const netStatus = byId('net-status');
export const netStatusText = byId('net-status-text');

export const promptEl = byId('interaction-prompt');
export const promptKeyEl = byId('prompt-key');
export const promptTextEl = byId('prompt-text');
export const floatingLayer = byId('floating-layer');
export const remoteTagsLayer = byId('remote-tags');
export const toastEl = byId('toast');

export const coopPanel = byId('coop-panel');
export const coopRosterEl = byId('coop-roster');
export const coopCloseBtn = byId<HTMLButtonElement>('coop-close');
export const coopCopyBtn = byId<HTMLButtonElement>('coop-copy');
export const coopCopyText = byId('coop-copy-text');
export const coopLeaveBtn = byId<HTMLButtonElement>('coop-leave');

export const rationChip = byId<HTMLButtonElement>('ration-chip');
export const rationCount = byId('ration-count');
export const heroCardBtn = byId<HTMLButtonElement>('hero-card');
export const skillsToggle = byId<HTMLButtonElement>('skills-toggle');
export const itemTooltipEl = byId('item-tooltip');
export const roomChipLabel = byId('room-chip-label');
export const roomChipSep = byId('room-chip-sep');
export const roomChipCount = byId('room-chip-count');
export const settingsToggle = byId<HTMLButtonElement>('settings-toggle');
export const graphicsToggleBtn = byId<HTMLButtonElement>('graphics-toggle');
export const graphicsToggleState = byId('graphics-toggle-state');
export const settingsMenu = byId('settings-menu');
export const settingsCloseBtn = byId<HTMLButtonElement>('settings-close');
export const soundToggleBtn = byId<HTMLButtonElement>('sound-toggle');
export const soundToggleState = byId('sound-toggle-state');
export const touchToggleState = byId('touch-toggle-state');
export const settingsAccountName = byId('settings-account-name');
export const settingsSaveState = byId('settings-save-state');
export const settingsSaveBtn = byId<HTMLButtonElement>('settings-save');
export const settingsSignOutBtn = byId<HTMLButtonElement>('settings-signout');
export const chatToggle = byId<HTMLButtonElement>('chat-toggle');
export const quickChatOverlay = byId('quickchat-overlay');
export const quickChatWheel = byId('quickchat-wheel');
export const quickChatClose = byId<HTMLButtonElement>('quickchat-close');
export const quickChatInput = byId<HTMLInputElement>('quickchat-input');
export const quickChatForm = byId<HTMLFormElement>('quickchat-form');
export const quickChatPhraseBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-chat-phrase]'));
export const chatLayer = byId('chat-layer');
export const levelUpBanner = byId('levelup-banner');
export const levelUpSkill = byId('levelup-skill');
export const levelUpLevel = byId('levelup-level');
export const btnRation = byId<HTMLButtonElement>('btn-ration');
export const touchRationCount = byId('touch-ration-count');
export const craftDrawer = byId('craft-drawer');
export const craftCloseBtn = byId<HTMLButtonElement>('craft-close');
export const craftGoal = byId('craft-goal');
export const craftEyebrowEl = byId('craft-eyebrow');
export const drawerTabsEl = byId('drawer-tabs');
export const skillListEl = byId('skill-list');
export const packRowEl = byId('pack-row');
export const packTrophyEl = byId('pack-trophy');
export const gearListEl = byId('gear-list');
export const recipeListEl = byId('recipe-list');
export const stationEyebrowEl = byId('station-eyebrow');
export const stationNoteEl = byId('station-note');
export const stationDescEl = byId('station-desc');
export const bountyBossesEl = byId('bounty-bosses');
export const bountyMilestonesEl = byId('bounty-milestones');
export const bountyBossCountEl = byId('bounty-boss-count');
export const tabSkills = byId('tab-skills');
export const tabStation = byId('tab-station');
export const tabBounty = byId('tab-bounty');
export const drawerTabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.drawer-tab'));
export const zoneBanner = byId('zone-banner');
export const zoneBannerKicker = byId('zone-banner-kicker');
export const zoneBannerTitle = byId('zone-banner-title');
export const zoneBannerSub = byId('zone-banner-sub');
export const bossBar = byId('boss-bar');
export const bossNameEl = byId('boss-name');
export const bossFill = byId('boss-fill');
export const bossHpText = byId('boss-hp-text');

export const joystick = byId('joystick');
export const joystickKnob = byId('joystick-knob');
export const btnAttack = byId<HTMLButtonElement>('btn-attack');
export const btnInteract = byId<HTMLButtonElement>('btn-interact');
export const btnBlock = byId<HTMLButtonElement>('btn-block');
export const touchToggleBtn = byId<HTMLButtonElement>('touch-toggle');
export const minimapWrap = byId('minimap-wrap');
export const minimapCanvas = byId<HTMLCanvasElement>('minimap-canvas');
export const minimapCompass = byId('minimap-compass');
export const minimapToggle = byId<HTMLButtonElement>('minimap-toggle');

export const worldMapOverlay = byId('worldmap-overlay');
export const worldMapCanvas = byId<HTMLCanvasElement>('worldmap-canvas');
export const worldMapViewport = byId('worldmap-viewport');
export const worldMapClose = byId<HTMLButtonElement>('worldmap-close');
export const worldMapMarker = byId('worldmap-marker');
export const worldMapZoomIn = byId<HTMLButtonElement>('worldmap-zoom-in');
export const worldMapZoomOut = byId<HTMLButtonElement>('worldmap-zoom-out');
export const worldMapRecenter = byId<HTMLButtonElement>('worldmap-recenter');
export const pvpWarning = byId('pvp-warning');
export const homeTeleportBtn = byId<HTMLButtonElement>('home-teleport-btn');
export const homeTeleportRing = byId('home-teleport-ring');
export const homeTeleportLabel = byId('home-teleport-label');
export const tabSlayer = byId('tab-slayer');
export const slayerDesc = byId('slayer-desc');
export const slayerCard = byId('slayer-card');
export const slayerClaimBtn = byId<HTMLButtonElement>('slayer-claim');
export const backpackGridEl = byId('backpack-grid');
export const backpackCountEl = byId('backpack-count');
export const backpackActionsEl = byId('backpack-actions');
export const backpackActionsIcon = byId('backpack-actions-icon');
export const backpackActionsName = byId('backpack-actions-name');
export const backpackActionsMeta = byId('backpack-actions-meta');
export const backpackActionUse = byId<HTMLButtonElement>('backpack-action-use');
export const backpackActionDrop1 = byId<HTMLButtonElement>('backpack-action-drop1');
export const backpackActionDropAll = byId<HTMLButtonElement>('backpack-action-dropall');
export const backpackActionCancel = byId<HTMLButtonElement>('backpack-action-cancel');
export const buffChipsEl = byId('buff-chips');
export const bankPackListEl = byId('bank-pack-list');
export const bankVaultListEl = byId('bank-vault-list');
export const bankGoldEl = byId('bank-gold');
export const bankDescEl = byId('bank-desc');
export const questListEl = byId('quest-list');
export const questDescEl = byId('quest-desc');
export const questGateNoteEl = byId('quest-gate-note');
export const tabBackpack = byId('tab-backpack');
export const tabWorn = byId('tab-worn');
export const tabBank = byId('tab-bank');
export const tabQuests = byId('tab-quests');
export const wornStatsEl = byId('worn-stats');
export const wornGridEl = byId('worn-grid');
export const shopWrap = byId('shop-wrap');
export const shopGoldEl = byId('shop-gold');
export const shopDescEl = byId('shop-desc');
export const shopBuyListEl = byId('shop-buy-list');
export const shopSellListEl = byId('shop-sell-list');
export const creatorPanels = Array.from(document.querySelectorAll<HTMLElement>('[data-creator-panel]'));
