import './style.css';
import { InputManager } from './game/Input';
import { Sfx } from './audio/Sfx';
import { sanitizeChatText } from './game/simulation/chat';
import { Game, type GameEvents } from './game/Game';
import { Network, sanitizeName } from './game/Network';
import { SaveManager, type AuthResult, type SaveData, type SaveStatus } from './game/SaveManager';
import { BOSS_DEFS, type StationKind } from './game/config';
import { sanitizeAppearance } from './game/progression';
import { saveGraphicsQuality } from './game/graphicsQuality';
import {
  accountBar,
  accountSignOutBtn,
  accountStatus,
  authForm,
  authMessage,
  authPanel,
  authPassword,
  authSubmitBtn,
  authSubmitText,
  authTabs,
  authUsername,
  body,
  bootScreen,
  bossBar,
  callsignInput,
  callsignRow,
  canvas,
  chatToggle,
  coopCloseBtn,
  coopCopyBtn,
  coopCopyText,
  coopLeaveBtn,
  coopPanel,
  coopRosterEl,
  craftCloseBtn,
  craftDrawer,
  creatorSection,
  drawerTabButtons,
  downedBanner,
  enterWorldText,
  graphicsToggleBtn,
  graphicsToggleState,
  guestPlayBtn,
  heroCardBtn,
  homeTeleportBtn,
  hud,
  landingError,
  landingScreen,
  landingSub,
  minimapToggle,
  minimapWrap,
  promptEl,
  pvpWarning,
  quickChatClose,
  quickChatForm,
  quickChatInput,
  quickChatOverlay,
  quickChatPhraseBtns,
  rationChip,
  roomChip,
  settingsAccountName,
  settingsCloseBtn,
  settingsMenu,
  settingsSaveBtn,
  settingsSaveState,
  settingsSignOutBtn,
  settingsToggle,
  skillsToggle,
  slayerClaimBtn,
  soloPlayBtn,
  soundToggleBtn,
  soundToggleState,
} from './ui/dom';
import {
  clearRemoteTags,
  removeRemoteTag,
  resetFloats,
  showToast,
  spawnFloat,
  updatePrompt,
  updateRemoteTag,
} from './ui/floatingText';
import {
  resetChatBubbles,
  showChatBubble,
  updateChatBubbleAnchor,
} from './ui/chat';
import {
  applyGuardUi,
  applyHomeUi,
  applyHp,
  applyStats,
  hideLevelUpBanner,
  hideZoneBanner,
  resetBlockUi,
  resetHomeTeleportUi,
  setBossBar,
  setHudHero,
  setLocation,
  showLevelUpBanner,
  showZoneBanner,
  updateControlHint,
  updateNetUi,
} from './ui/hud';
import {
  applyMinimapVisibility,
  drawMinimap,
  startMinimapLoop,
  toggleMinimap,
} from './ui/minimap';
import {
  hideWorldMap,
  initWorldMap,
  isWorldMapOpen,
  showWorldMap,
} from './ui/worldMap';
import {
  hideCraftDrawer,
  isStationDrawerOpen,
  renderProgress,
  setDrawerTab,
  showCraftDrawer,
  showStationDrawer,
} from './ui/drawers';
import {
  initCreatorInteractions,
  startCreatorGamepadPoll,
  renderCreator,
  syncPreviewAnchor,
} from './ui/characterCreator';
import { renderRoster } from './ui/lobby';
import { appState, makeInitialState, saveProfile, type AuthMode, type DrawerTab } from './ui/state';
import {
  applyTouchControls,
  initTouchControls,
  resetJoystickState,
} from './ui/touchControls';
import { initPerfHud, updatePerfHud } from './ui/perfHud';

// ---------------------------------------------------------------------------
// Input and touch controls
// ---------------------------------------------------------------------------

const input = new InputManager(canvas);
initTouchControls(input);
// Gameplay UI buttons never keep keyboard focus: WASD / Space / E / F stay with the game.
document.addEventListener('focusin', (event) => {
  if (body.dataset.screen !== 'game') return;
  const target = event.target;
  if (target instanceof HTMLButtonElement) target.blur();
});
const sfx = new Sfx();
sfx.installUnlock();

// ---------------------------------------------------------------------------
// Game instance
// ---------------------------------------------------------------------------

const gameEvents: GameEvents = {
  onStats: (stats) => applyStats(stats),
  onHp: (hp, maxHp) => applyHp(hp, maxHp),
  onPrompt: (info, x, y, visible) => updatePrompt(info, x, y, visible),
  onFloat: (text, x, y, kind) => spawnFloat(text, x, y, kind),
  onSfx: (name) => sfx.play(name),
  onChatBubble: (id, text) => showChatBubble(id, text),
  onChatAnchor: (id, x, y, visible) => updateChatBubbleAnchor(id, x, y, visible),
  onChatSend: (text) => appState.network?.sendChat(text),
  onLocation: (name, danger, pvp) => {
    setLocation(name, danger);
    const inPvp = Boolean(pvp);
    pvpWarning.hidden = !inPvp;
    body.classList.toggle('pvp-active', inPvp);
  },
  onGuard: (state) => applyGuardUi(state),
  onHomeTeleport: (progress, active, cooldown) => applyHomeUi(progress, active, cooldown),
  onDowned: (downed) => {
    downedBanner.hidden = !downed;
    if (downed) {
      promptEl.hidden = true;
      appState.currentPromptKey = '';
    }
  },
  onHurt: () => {
    body.classList.add('hurt');
    window.clearTimeout(appState.hurtTimer);
    appState.hurtTimer = window.setTimeout(() => body.classList.remove('hurt'), 240);
  },
  onRemoteTag: (id, x, y, visible, name, color) => updateRemoteTag(id, x, y, visible, name, color),
  onRemoteRemoved: (id) => removeRemoteTag(id),
  onLocalState: (state) => appState.network?.sendState(state),
  onProgress: (view) => {
    renderProgress(view);
    if (appState.saveManager && appState.game.isPlaying) {
      appState.saveManager.observe(appState.game.getSaveData());
      syncSaveUi();
    }
  },
  onZoneBanner: (name, subtitle, danger) => showZoneBanner(name, subtitle, danger),
  onBoss: (bar) => setBossBar(bar),
  onOpenStation: (station) => openStationDrawer(station),
  onToast: (message) => showToast(message, 2800),
  onLevelUp: (label, level) => {
    showLevelUpBanner(label, level);
    showToast(`${label} reached level ${level}!`, 2400);
  },
  onBossDefeated: (bossId, trophy, allDone) => {
    const def = BOSS_DEFS.find((entry) => entry.id === bossId);
    const name = def?.name ?? 'Boss';
    showToast(
      allDone
        ? `${name} defeated! ${trophy} collected — all 6 boss trophies complete!`
        : `${name} defeated! ${trophy} added to the party pack.`,
      4600,
    );
  },
  onSaveCheckpoint: (reason) => appState.saveManager?.checkpoint(reason),
  onPerf: (fps, frameMs, calls, triangles, visible) => updatePerfHud(fps, frameMs, calls, triangles, visible),
  onPartyChanged: (snapshot) => appState.network?.publishParty(snapshot),
  onPartyAction: (action) => appState.network?.sendPartyAction(action),
};

const game = new Game(canvas, input, gameEvents);
appState.game = game;
initPerfHud();
const saveManager = new SaveManager();
appState.saveManager = saveManager;
saveManager.setProvider(() => (game.isPlaying ? game.getSaveData() : null));

// ---------------------------------------------------------------------------
// Account, save status and landing flow
// ---------------------------------------------------------------------------

let pendingSave: SaveData | null = null;

function syncSaveUi(): void {
  const signedIn = saveManager.isSignedIn;
  settingsAccountName.textContent = signedIn
    ? `Signed in as ${saveManager.username}`
    : appState.guestMode
      ? 'Guest · offline'
      : 'Signed out';
  if (!signedIn) {
    settingsSaveState.textContent = appState.guestMode
      ? 'Guest progress lasts for this session only.'
      : 'Sign in to save your hero to the cloud.';
    return;
  }
  if (saveManager.isDirty) {
    settingsSaveState.textContent = 'Unsaved changes — autosaves every 3 minutes and at checkpoints.';
  } else if (saveManager.lastSavedAt > 0) {
    settingsSaveState.textContent = 'All progress saved to your account.';
  } else {
    settingsSaveState.textContent = 'Signed in. Your hero saves automatically.';
  }
}

saveManager.onStatus = (status: SaveStatus, message?: string) => {
  syncSaveUi();
  if (status === 'error' && message && appState.signedIn) showToast(message, 3200);
};

function showAuthMessage(text: string, isError = false): void {
  authMessage.textContent = text;
  authMessage.classList.toggle('error', isError);
  authMessage.hidden = !text;
}

function setAuthMode(mode: AuthMode): void {
  appState.authMode = mode;
  for (const tab of authTabs) {
    const active = tab.dataset.authMode === mode;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  }
  authSubmitText.textContent = mode === 'login' ? 'Sign In' : 'Create Account';
  authPassword.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  showAuthMessage('');
}

function setAuthBusy(busy: boolean): void {
  appState.authBusy = busy;
  authUsername.disabled = busy;
  authPassword.disabled = busy;
  authSubmitBtn.disabled = busy;
  guestPlayBtn.disabled = busy;
  soloPlayBtn.disabled = busy;
  if (busy) {
    authSubmitText.textContent = appState.authMode === 'login' ? 'Signing in…' : 'Creating account…';
  } else {
    authSubmitText.textContent = appState.authMode === 'login' ? 'Sign In' : 'Create Account';
  }
}

function updateAccountBar(): void {
  if (saveManager.isSignedIn) {
    accountStatus.textContent = pendingSave
      ? `Signed in as ${saveManager.username} · saved hero loaded`
      : `Signed in as ${saveManager.username} · new hero`;
    accountSignOutBtn.textContent = 'Sign Out';
  } else if (appState.guestMode) {
    accountStatus.textContent = 'Guest · offline mode (no cloud saves)';
    accountSignOutBtn.textContent = 'Exit Guest';
  }
}

function setLandingStage(stage: 'auth' | 'creator'): void {
  const creator = stage === 'creator';
  authPanel.hidden = creator;
  accountBar.hidden = !creator;
  callsignRow.hidden = !creator;
  creatorSection.hidden = !creator;
  soloPlayBtn.hidden = !creator;
  landingError.hidden = true;
  if (!creator) {
    landingSub.textContent = 'Sign in to load your saved hero and join the shared open world, or play offline as a guest.';
    return;
  }
  updateAccountBar();
  if (saveManager.isSignedIn) {
    landingSub.textContent = pendingSave
      ? 'Welcome back. Your saved hero is loaded — customize your look or enter the shared open world.'
      : 'Create your hero. Your starter character is saved when you enter the world.';
    enterWorldText.textContent = 'Enter World';
  } else {
    landingSub.textContent = 'Guest Mode is offline. Customize your hero, then enter Emberwood Village.';
    enterWorldText.textContent = 'Enter World (Guest)';
  }
  requestAnimationFrame(syncPreviewAnchor);
  requestAnimationFrame(() => {
    if (stage === 'creator' && appState.screen === 'landing') callsignInput.focus({ preventScroll: true });
  });
}

function showLandingError(message: string): void {
  landingError.textContent = message;
  landingError.hidden = false;
  requestAnimationFrame(syncPreviewAnchor);
}

function applySavedProfile(save: SaveData | null): void {
  if (!save) return;
  if (save.appearance && typeof save.appearance === 'object') {
    appState.profile.appearance = sanitizeAppearance(save.appearance);
    saveProfile(appState.profile);
    game.setPreviewAppearance(appState.profile.appearance);
  }
  callsignInput.value = appState.profile.name;
  renderCreator();
}

function handleAuthSuccess(result: AuthResult, username: string): void {
  appState.signedIn = true;
  appState.guestMode = false;
  pendingSave = result.saveData;
  applySavedProfile(pendingSave);
  if (!pendingSave) {
    renderCreator();
  }
  syncSaveUi();
  setLandingStage('creator');
  updateAccountBar();
  setAuthBusy(false);
  authPassword.value = '';
  showAuthMessage('');
  showToast(
    result.saveData ? `Welcome back, ${username}. Hero loaded.` : `Account created, ${username}. Build your hero.`,
    2600,
  );
}

async function submitAuth(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  if (appState.authBusy) return;
  const username = authUsername.value.trim();
  const password = authPassword.value;
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    showAuthMessage('Username must be 3-20 letters, numbers or underscores.', true);
    authUsername.focus();
    return;
  }
  if (appState.authMode === 'register' && (password.length < 6 || password.length > 72)) {
    showAuthMessage('Password must be 6-72 characters.', true);
    authPassword.focus();
    return;
  }
  if (appState.authMode === 'login' && password.length === 0) {
    showAuthMessage('Enter your password.', true);
    authPassword.focus();
    return;
  }
  showAuthMessage('');
  setAuthBusy(true);
  try {
    const result =
      appState.authMode === 'login'
        ? await saveManager.login(username, password)
        : await saveManager.register(username, password);
    handleAuthSuccess(result, saveManager.username);
  } catch (error) {
    setAuthBusy(false);
    showAuthMessage(error instanceof Error ? error.message : 'Could not reach the account service.', true);
  }
}

function enterGuestMode(): void {
  appState.guestMode = true;
  appState.signedIn = false;
  pendingSave = null;
  saveManager.clearSession();
  // Stop any live WebRTC room/timers before starting an offline guest session.
  const activeNetwork = appState.network;
  appState.network = null;
  try {
    activeNetwork?.leave();
  } catch {
    // Room is already closed.
  }
  syncSaveUi();
  setLandingStage('creator');
  renderCreator();
}

// ---------------------------------------------------------------------------
// Profile, screen switching and transient UI
// ---------------------------------------------------------------------------

function readCallsign(): string {
  const safe = sanitizeName(callsignInput.value || appState.profile.name);
  appState.profile.name = safe;
  callsignInput.value = safe;
  saveProfile(appState.profile);
  return safe;
}

function resetTransientUi(): void {
  promptEl.hidden = true;
  appState.currentPromptKey = '';
  resetFloats();
  clearRemoteTags();
  downedBanner.hidden = true;
  coopPanel.hidden = true;
  hideCraftDrawer();
  hideWorldMap();
  skillsToggle.setAttribute('aria-pressed', 'false');
  settingsMenu.hidden = true;
  settingsToggle.setAttribute('aria-expanded', 'false');
  hideQuickChatUi();
  hideLevelUpBanner();
  resetChatBubbles();
  resetJoystickState();
  hideZoneBanner();
  bossBar.hidden = true;
  pvpWarning.hidden = true;
  body.classList.remove('hurt', 'ui-paused', 'boss-active', 'pvp-active');
  window.clearTimeout(appState.hurtTimer);
  resetBlockUi();
  resetHomeTeleportUi();
}

function setScreen(next: 'landing' | 'game'): void {
  appState.screen = next;
  body.dataset.screen = next;
  landingScreen.hidden = next !== 'landing';
  hud.setAttribute('aria-hidden', next === 'game' ? 'false' : 'true');
  if (next === 'game') {
    resetTransientUi();
    game.setPaused(false);
  } else {
    resetTransientUi();
  }
  updateNetUi();
  updateControlHint();
  applyMinimapVisibility();
  if (next === 'game') drawMinimap();
  if (next === 'landing') requestAnimationFrame(syncPreviewAnchor);
  else appState.game.setPreviewAnchor(0.5, 0.5);
}

function anyModalOpen(): boolean {
  return (
    !craftDrawer.hidden ||
    !coopPanel.hidden ||
    !settingsMenu.hidden ||
    !quickChatOverlay.hidden ||
    isWorldMapOpen()
  );
}

function hideQuickChatUi(): void {
  quickChatOverlay.hidden = true;
  chatToggle.setAttribute('aria-expanded', 'false');
  quickChatInput.value = '';
}

function openQuickChat(): void {
  if (appState.screen !== 'game' || !quickChatOverlay.hidden) return;
  closeCraftDrawer(false);
  closeSettingsMenu(false);
  closeCoopPanel(false);
  closeWorldMap(false);
  resetJoystickState();
  quickChatOverlay.hidden = false;
  chatToggle.setAttribute('aria-expanded', 'true');
  syncPauseState(true);
}

function closeQuickChat(resume = true): void {
  if (quickChatOverlay.hidden) return;
  hideQuickChatUi();
  resetJoystickState();
  syncPauseState(resume);
}

function toggleQuickChat(): void {
  if (quickChatOverlay.hidden) openQuickChat();
  else closeQuickChat(true);
}

function submitQuickChat(raw: string): void {
  if (appState.screen !== 'game') return;
  const text = sanitizeChatText(raw);
  if (!text) {
    quickChatInput.focus();
    return;
  }
  game.sendChat(text);
  closeQuickChat(true);
}

function syncPauseState(resume = true): void {
  const open = anyModalOpen();
  body.classList.toggle('ui-paused', open);
  if (resume && appState.screen === 'game') game.setPaused(open);
}

function openCraftDrawer(tab: DrawerTab = 'backpack'): void {
  if (appState.screen !== 'game') return;
  closeWorldMap(false);
  closeSettingsMenu(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  resetJoystickState();
  // The personal Character Drawer only ever shows Backpack, Worn, Skills, Quests.
  showCraftDrawer(tab);
  syncPauseState(true);
}

/** Opens a station or shop UI. Only reached from Interact / tapping a station in the world. */
function openStationDrawer(station: StationKind): void {
  if (appState.screen !== 'game') return;
  closeWorldMap(false);
  closeSettingsMenu(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  resetJoystickState();
  showStationDrawer(station);
  syncPauseState(true);
}

function toggleCharacterDrawer(): void {
  if (
    appState.screen !== 'game' ||
    !settingsMenu.hidden ||
    !coopPanel.hidden ||
    !quickChatOverlay.hidden ||
    isWorldMapOpen()
  ) {
    return;
  }
  if (craftDrawer.hidden || isStationDrawerOpen()) openCraftDrawer('backpack');
  else closeCraftDrawer(true);
}

function closeCraftDrawer(resume = true): void {
  if (craftDrawer.hidden) return;
  hideCraftDrawer();
  resetJoystickState();
  syncPauseState(resume);
}

function openSettingsMenu(): void {
  if (appState.screen !== 'game' || !settingsMenu.hidden) return;
  closeCraftDrawer(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  resetJoystickState();
  syncSaveUi();
  settingsMenu.hidden = false;
  settingsToggle.setAttribute('aria-expanded', 'true');
  syncPauseState(true);
}

function closeSettingsMenu(resume = true): void {
  if (settingsMenu.hidden) return;
  settingsMenu.hidden = true;
  settingsToggle.setAttribute('aria-expanded', 'false');
  resetJoystickState();
  syncPauseState(resume);
}

function openWorldMap(): void {
  if (appState.screen !== 'game' || isWorldMapOpen()) return;
  closeCraftDrawer(false);
  closeSettingsMenu(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  resetJoystickState();
  showWorldMap();
  syncPauseState(true);
}

function closeWorldMap(resume = true): void {
  if (!isWorldMapOpen()) return;
  hideWorldMap();
  resetJoystickState();
  syncPauseState(resume);
}

// ---------------------------------------------------------------------------
// Shared open world (trystero WebRTC)
// ---------------------------------------------------------------------------

function attachNetworkHandlers(net: Network): void {
  net.requestPartyPublish = () => {
    if (appState.network !== net || !game.isPlaying) return;
    if (net.isHost) game.setAuthority('host');
    game.syncPartyNow();
  };

  net.onRoster = (roster) => {
    if (appState.network !== net) return;
    appState.currentRoster = roster;
    updateNetUi();
    if (appState.screen === 'game') renderRoster(coopRosterEl, appState.currentRoster);
  };

  net.onRemoteState = (state) => {
    if (appState.network !== net) return;
    game.setRemoteState(state);
  };

  net.onPlayerLeft = (id) => {
    if (appState.network !== net) return;
    game.removeRemote(id);
    removeRemoteTag(id);
    appState.currentRoster = appState.currentRoster.filter((player) => player.id !== id);
    if (appState.screen === 'game') {
      renderRoster(coopRosterEl, appState.currentRoster);
      updateNetUi();
    }
  };

  net.onAuthorityChanged = (role) => {
    if (appState.network !== net) return;
    appState.isHost = role === 'host';
    if (!game.isPlaying) return;
    game.setAuthority(role);
    if (role === 'host') game.syncPartyNow();
    updateNetUi();
  };

  net.onStatus = (status) => {
    if (appState.network !== net) return;
    appState.online = status === 'ready' && net.isOnline;
    appState.peerReady = appState.online;
    updateNetUi();
  };

  net.onPartySnapshot = (snapshot) => {
    if (appState.network !== net) return;
    game.applyPartySnapshot(snapshot);
  };

  net.onPartyAction = (action) => {
    if (appState.network !== net) return;
    game.handleRemoteAction(action);
  };

  net.onChat = (message) => {
    if (appState.network !== net) return;
    game.receiveRemoteChat(message.id, message.text);
  };
}

async function enterWorld(): Promise<void> {
  if (appState.authBusy) return;
  landingError.hidden = true;
  const signedIn = saveManager.isSignedIn;
  if (!signedIn && !appState.guestMode) {
    setLandingStage('auth');
    return;
  }
  const name = readCallsign();
  soloPlayBtn.disabled = true;
  enterWorldText.textContent = 'Opening the trail…';

  if (!signedIn) {
    // Guest Mode: offline, no cloud reads or writes, no shared world.
    appState.network?.leave();
    appState.network = null;
    appState.online = false;
    appState.isHost = false;
    appState.peerReady = false;
    appState.currentRoster = [];
    game.clearRemotes();
    closeCoopPanel(false);
    setHudHero(appState.profile);
    setScreen('game');
    game.setAuthority('solo');
    game.setLocalId('');
    game.startPlaying(appState.profile, 0, true);
    appState.worldSaveApplied = true;
    soloPlayBtn.disabled = false;
    enterWorldText.textContent = 'Enter World (Guest)';
    updateNetUi();
    updateControlHint();
    return;
  }

  const net = new Network();
  appState.network = net;
  attachNetworkHandlers(net);
  try {
    const me = await net.joinWorld({ ...appState.profile, name }, makeInitialState(appState.profile));
    if (appState.network !== net) return;
    appState.signedIn = true;
    appState.guestMode = false;
    appState.online = net.isOnline;
    appState.peerReady = net.isOnline;
    appState.isHost = net.isHost;
    appState.currentRoster = net.getRoster();
    appState.profile = {
      name: me.name,
      color: me.color,
      appearance: sanitizeAppearance(me.appearance ?? appState.profile.appearance),
    };
    saveProfile(appState.profile);
    setHudHero(appState.profile);
    closeCoopPanel(false);
    setScreen('game');
    const role = net.isHost ? 'host' : 'client';
    game.setAuthority(role);
    game.setLocalId(net.localId);
    game.startPlaying(appState.profile, 0, true, pendingSave ?? undefined);
    appState.worldSaveApplied = true;

    if (pendingSave) {
      // Freshly loaded save: this snapshot is the clean baseline.
      saveManager.markClean(game.getSaveData());
    } else {
      // New hero: persist the starter character on "Enter World" (one write).
      const starter = game.getSaveData();
      saveManager.markClean(starter);
      saveManager.observe(starter);
      saveManager.isDirty = true;
      void saveManager.flush('starter', { force: true }).then(() => {
        pendingSave = saveManager.saveData ?? game.getSaveData();
        updateAccountBar();
      });
    }
    soloPlayBtn.disabled = false;
    enterWorldText.textContent = 'Enter World';
    updateNetUi();
    updateControlHint();
    renderRoster(coopRosterEl, appState.currentRoster);
    showToast('Wayward Reach · shared open world connected', 2400);
  } catch (error) {
    if (appState.network === net) appState.network = null;
    try {
      net.leave();
    } catch {
      // Already cleaned up.
    }
    appState.online = false;
    appState.peerReady = false;
    appState.isHost = false;
    soloPlayBtn.disabled = false;
    enterWorldText.textContent = 'Enter World';
    updateNetUi();
    showLandingError(error instanceof Error ? error.message : 'Could not join the shared open world. Try again.');
  }
}

async function signOutFlow(): Promise<void> {
  const wasSignedIn = saveManager.isSignedIn;
  closeSettingsMenu(false);
  closeCoopPanel(false);
  if (wasSignedIn && game.isPlaying) {
    showToast('Saving your hero…', 1400);
    await saveManager.signOutAndSave();
  } else {
    saveManager.clearSession();
  }
  const net = appState.network;
  appState.network = null;
  try {
    net?.leave();
  } catch {
    // Leaving should never block the UI.
  }
  game.clearRemotes();
  game.stopPlaying();
  game.setAuthority('solo');
  game.setLocalId('');
  appState.currentRoster = [];
  appState.online = false;
  appState.isHost = false;
  appState.peerReady = false;
  appState.signedIn = false;
  appState.guestMode = false;
  appState.worldSaveApplied = false;
  pendingSave = null;
  landingError.hidden = true;
  authPassword.value = '';
  showAuthMessage('');
  setScreen('landing');
  setAuthMode('login');
  setLandingStage('auth');
  syncSaveUi();
  updateNetUi();
  if (wasSignedIn) showToast('Signed out · progress saved to your account.', 2600);
}

// ---------------------------------------------------------------------------
// Party panel
// ---------------------------------------------------------------------------

function openCoopPanel(): void {
  if (!appState.network || !appState.online) {
    showToast('Guest Mode is offline. Sign in to join the shared open world.', 2800);
    return;
  }
  closeSettingsMenu(false);
  closeCraftDrawer(false);
  closeQuickChat(false);
  resetJoystickState();
  renderRoster(coopRosterEl, appState.currentRoster);
  coopCopyText.textContent = 'Copy game link';
  coopPanel.hidden = false;
  syncPauseState(true);
}

function closeCoopPanel(resume = true): void {
  if (coopPanel.hidden) return;
  coopPanel.hidden = true;
  coopCopyText.textContent = 'Copy game link';
  resetJoystickState();
  syncPauseState(resume);
}

async function copyGameLink(): Promise<void> {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  const link = url.toString();
  try {
    await navigator.clipboard.writeText(link);
    coopCopyText.textContent = 'Copied!';
    window.clearTimeout(appState.copyResetTimer);
    appState.copyResetTimer = window.setTimeout(() => {
      coopCopyText.textContent = 'Copy game link';
    }, 2200);
    showToast('Game link copied · invite friends to the shared world', 2200);
  } catch {
    showToast(`Share this link: ${link}`, 5000);
  }
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------

initCreatorInteractions();

authTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const mode = tab.dataset.authMode;
    if (mode === 'login' || mode === 'register') setAuthMode(mode);
  });
});

authForm.addEventListener('submit', (event) => {
  void submitAuth(event);
});

guestPlayBtn.addEventListener('click', enterGuestMode);
soloPlayBtn.addEventListener('click', () => {
  void enterWorld();
});
accountSignOutBtn.addEventListener('click', () => {
  void signOutFlow();
});

callsignInput.addEventListener('input', () => {
  landingError.hidden = true;
});

callsignInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    if (appState.screen === 'landing' && !appState.authBusy) void enterWorld();
  }
});

callsignInput.addEventListener('blur', () => {
  if (callsignInput.value.trim().length === 0) {
    callsignInput.value = appState.profile.name;
  }
});

coopLeaveBtn.addEventListener('click', () => {
  void signOutFlow();
});
coopCopyBtn.addEventListener('click', () => {
  void copyGameLink();
});
coopCloseBtn.addEventListener('click', () => closeCoopPanel(true));
roomChip.addEventListener('click', () => {
  if (coopPanel.hidden) openCoopPanel();
  else closeCoopPanel(true);
});

rationChip.addEventListener('click', () => {
  if (appState.screen === 'game') game.useRation();
});

homeTeleportBtn.addEventListener('click', () => {
  if (appState.screen === 'game') game.startHomeTeleport();
});

minimapToggle.addEventListener('click', () => toggleMinimap());

minimapWrap.addEventListener('click', (event) => {
  event.preventDefault();
  openWorldMap();
});
minimapWrap.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  openWorldMap();
});

initWorldMap(() => closeWorldMap(true));
input.onViewPressed = () => {
  if (appState.screen !== 'game') return;
  if (!quickChatOverlay.hidden) return;
  if (isWorldMapOpen()) closeWorldMap(true);
  else openWorldMap();
};
input.onBackPressed = () => {
  if (!quickChatOverlay.hidden) closeQuickChat(true);
  else if (isWorldMapOpen()) closeWorldMap(true);
  else if (!craftDrawer.hidden) closeCraftDrawer(true);
};
input.onChatPressed = () => {
  if (appState.screen !== 'game') return;
  toggleQuickChat();
};
input.onMenuPressed = () => {
  if (appState.screen !== 'game') return;
  if (isWorldMapOpen()) closeWorldMap(false);
  toggleCharacterDrawer();
};

heroCardBtn.addEventListener('click', () => {
  toggleCharacterDrawer();
});

promptEl.addEventListener('click', (event) => {
  if (promptEl.hidden) return;
  event.preventDefault();
  input.triggerInteract();
});

slayerClaimBtn.addEventListener('click', () => {
  if (appState.screen === 'game') game.claimSlayerTask();
});

skillsToggle.addEventListener('click', () => {
  if (craftDrawer.hidden) openCraftDrawer('backpack');
  else closeCraftDrawer(true);
});

drawerTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab as DrawerTab | undefined;
    if (!tab) return;
    setDrawerTab(tab);
  });
});

craftCloseBtn.addEventListener('click', () => closeCraftDrawer(true));

settingsToggle.addEventListener('click', () => {
  if (settingsMenu.hidden) openSettingsMenu();
  else closeSettingsMenu(true);
});

settingsCloseBtn.addEventListener('click', () => closeSettingsMenu(true));

settingsSaveBtn.addEventListener('click', async () => {
  if (!saveManager.isSignedIn) {
    showToast('Guest Mode is offline. Sign in to save to the cloud.', 2400);
    return;
  }
  settingsSaveBtn.disabled = true;
  const ok = await saveManager.flush('manual', { force: true });
  settingsSaveBtn.disabled = false;
  showToast(ok ? 'Progress saved to your account.' : 'Could not save right now. Try again.', 2400);
});

settingsSignOutBtn.addEventListener('click', () => {
  void signOutFlow();
});

function syncSoundUi(): void {
  soundToggleBtn.setAttribute('aria-pressed', String(sfx.enabled));
  soundToggleState.textContent = sfx.enabled ? 'On' : 'Off';
}

function syncGraphicsUi(): void {
  const high = game.graphicsQuality === 'high';
  graphicsToggleBtn.setAttribute('aria-pressed', String(high));
  graphicsToggleState.textContent = high ? 'High' : 'Low';
}

graphicsToggleBtn.addEventListener('click', () => {
  const next = game.graphicsQuality === 'high' ? 'low' : 'high';
  game.setGraphicsQuality(next);
  saveGraphicsQuality(next);
  syncGraphicsUi();
});

soundToggleBtn.addEventListener('click', () => {
  sfx.setEnabled(!sfx.enabled);
  syncSoundUi();
  if (sfx.enabled) sfx.play('coin');
});

chatToggle.addEventListener('click', () => {
  if (appState.screen === 'game') toggleQuickChat();
});
quickChatClose.addEventListener('click', () => closeQuickChat(true));
quickChatOverlay.addEventListener('click', (event) => {
  if (event.target === quickChatOverlay) closeQuickChat(true);
});
quickChatPhraseBtns.forEach((btn) => {
  btn.addEventListener('click', () => submitQuickChat(btn.dataset.chatPhrase ?? ''));
});
quickChatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitQuickChat(quickChatInput.value);
});

document.addEventListener('pointerdown', (event) => {
  if (settingsMenu.hidden) return;
  const target = event.target as Node | null;
  if (!target) return;
  if (settingsMenu.contains(target) || settingsToggle.contains(target)) return;
  closeSettingsMenu(true);
});

window.addEventListener('keydown', (event) => {
  const target = event.target;
  const typing =
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
  if ((event.code === 'Tab' || event.code === 'KeyI') && !event.repeat && !typing && appState.screen === 'game') {
    event.preventDefault();
    toggleCharacterDrawer();
    return;
  }
  if (event.code === 'KeyM' && !event.repeat && !typing && appState.screen === 'game') {
    event.preventDefault();
    if (isWorldMapOpen()) closeWorldMap(true);
    else openWorldMap();
    return;
  }
  if (event.code === 'KeyC' && !event.repeat && !typing && appState.screen === 'game') {
    event.preventDefault();
    toggleQuickChat();
    return;
  }
  if (event.key !== 'Escape') return;
  if (!quickChatOverlay.hidden) {
    event.preventDefault();
    closeQuickChat(true);
  } else if (isWorldMapOpen()) {
    event.preventDefault();
    closeWorldMap(true);
  } else if (!settingsMenu.hidden) {
    event.preventDefault();
    closeSettingsMenu(true);
  } else if (!craftDrawer.hidden) {
    event.preventDefault();
    closeCraftDrawer(true);
  } else if (!coopPanel.hidden) {
    event.preventDefault();
    closeCoopPanel(true);
  } else if (appState.screen === 'game' && appState.network && appState.online) {
    openCoopPanel();
  } else if (appState.screen === 'game') {
    openSettingsMenu();
  }
});

// Save on tab hide and browser close with a keepalive request.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    void saveManager.flush('visibilitychange', { keepalive: true });
  }
});
window.addEventListener('pagehide', () => {
  void saveManager.flush('pagehide', { keepalive: true });
  appState.network?.leave();
});

// ---------------------------------------------------------------------------
// Initialisation
// ---------------------------------------------------------------------------

function initialise(): void {
  callsignInput.value = appState.profile.name;
  renderCreator();
  game.setPreviewAppearance(appState.profile.appearance);
  startCreatorGamepadPoll();
  setHudHero(appState.profile);
  appState.lastStats = { wood: 0, ore: 0, combatXp: 0 };

  applyTouchControls();
  syncSoundUi();
  syncGraphicsUi();
  syncSaveUi();
  setAuthMode('login');
  updateControlHint();
  updateNetUi();
  setScreen('landing');
  setLandingStage('auth');
  applyMinimapVisibility();
  startMinimapLoop();
  requestAnimationFrame(syncPreviewAnchor);

  // Expose a small read-only debug surface for automated checks.
  const debugApi = {
    game,
    input,
    sfx,
    saveManager,
    get network() {
      return appState.network;
    },
    get screen() {
      return appState.screen;
    },
    get roster() {
      return appState.currentRoster;
    },
    get profile() {
      return appState.profile;
    },
    get signedIn() {
      return appState.signedIn;
    },
    get guestMode() {
      return appState.guestMode;
    },
    get online() {
      return appState.online;
    },
    enterGuestMode,
    enterWorld,
    signOutFlow,
    openDrawer: (tab: DrawerTab = 'backpack') => openCraftDrawer(tab),
    closeDrawer: () => closeCraftDrawer(true),
    openQuickChat,
    closeQuickChat,
  };
  const globals = window as unknown as Record<string, unknown>;
  globals.__waywardReach = debugApi;
  globals.__emberwood = debugApi;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      bootScreen.classList.add('loaded');
      window.setTimeout(() => {
        bootScreen.hidden = true;
      }, 750);
    });
  });
}

initialise();
