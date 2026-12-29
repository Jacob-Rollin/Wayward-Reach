import './style.css';
import './ui/polish.css';
import { InputManager } from './game/Input';
import { Sfx } from './audio/Sfx';
import { sanitizeChatText } from './game/simulation/chat';
import { Game, type GameEvents } from './game/Game';
import { Network, sanitizeName } from './game/Network';
import { SaveManager, type AuthResult, type SaveData, type SaveStatus } from './game/SaveManager';
import { BOSS_DEFS, STATION_BY_ID, isNamedNpcStation, type StationKind } from './game/config';
import { sanitizeAppearance, skillProgress } from './game/progression';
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
  controlHint,
  controlsCloseBtn,
  controlsHelpBtn,
  controlsKeybindsBtn,
  controlsPopup,
  keybindsBody,
  keybindsCloseBtn,
  keybindsOverlay,
  coopCloseBtn,
  coopCopyBtn,
  coopCopyText,
  coopLeaveBtn,
  coopPanel,
  coopRosterEl,
  craftBackdrop,
  craftCloseBtn,
  craftDrawer,
  creatorSection,
  dialogueCloseX,
  dialogueOverlay,
  drawerTabButtons,
  downedBanner,
  enterWorldText,
  graphicsPresetButtons,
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
  roomChip,
  settingsAccountName,
  settingsCloseBtn,
  settingsMenu,
  settingsSaveBtn,
  settingsSaveState,
  settingsSignOutBtn,
  settingsToggle,
  devUnlimitedGpBtn,
  devUnlimitedGpState,
  devAddGpBtn,
  devMaxSkillsBtn,
  devTeleportLatticeBtn,
  devTeleportEmberwoodBtn,
  slayerClaimBtn,
  soloPlayBtn,
  soundToggleBtn,
  soundToggleState,
  worldMapBtn,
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
  applyBuffIcons,
  applyGuardUi,
  applyHomeUi,
  applyHp,
  applyPrayer,
  applyStats,
  applyXpSliver,
  hideLevelUpBanner,
  hideZoneBanner,
  initHudPolish,
  initQuestTracker,
  resetBlockUi,
  resetHomeTeleportUi,
  setBossBar,
  setHudHero,
  setLocation,
  setXpTooltip,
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
import { closeNpcDialogue, isNpcDialogueOpen, openNpcDialogue } from './ui/dialogue';
import {
  hideCraftDrawer,
  isStationDrawerOpen,
  renderProgress,
  setDrawerTab,
  showCraftDrawer,
  showStationDrawer,
} from './ui/drawers';
import {
  closeHotbarPicker,
  initHotbar,
  resetHotbar,
  setHotbarHomeState,
  triggerHotbarSlot,
  updateHotbar,
} from './ui/hotbar';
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
import { prewarmItemThumbnails } from './ui/itemThumbnails';
import {
  gltfActorSnapshot,
  gltfActorStats,
  gltfLibraryFullyLoaded,
  gltfLibrarySummary,
  preloadGltfLibrary,
} from './engine/GltfLibrary';
import { buildWorldGlb } from './world/worldExport';
import { preloadTiledMaps, tiledSummary } from './world/tiled/tiledMaps';
import { preloadPbrTextures } from './world/pbrTextures';
import { getTiledWorldStats } from './world/tiled/tiledRuntime';
import { loadWorldOverrides } from './editor/worldOverrides';

// ---------------------------------------------------------------------------
// Input and touch controls
// ---------------------------------------------------------------------------

const input = new InputManager(canvas);
initTouchControls(input);
initHudPolish();
initQuestTracker();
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

const dungeonFadeEl = document.getElementById('dungeon-fade');

const gameEvents: GameEvents = {
  onStats: (stats) => applyStats(stats),
  onHp: (hp, maxHp) => applyHp(hp, maxHp),
  onPrompt: (info, x, y, visible) => updatePrompt(info, x, y, visible),
  onFloat: (text, x, y, kind) => spawnFloat(text, x, y, kind),
  onSfx: (name) => sfx.play(name),
  onAmbience: (snapshot) => sfx.updateAmbience(snapshot),
  onChatBubble: (id, text, persistent) => showChatBubble(id, text, persistent),
  onChatAnchor: (id, x, y, visible) => updateChatBubbleAnchor(id, x, y, visible),
  onChatSend: (text) => appState.network?.sendChat(text),
  onLocation: (name, danger, pvp) => {
    setLocation(name, danger);
    const inPvp = Boolean(pvp);
    pvpWarning.hidden = !inPvp;
    body.classList.toggle('pvp-active', inPvp);
  },
  onGuard: (state) => applyGuardUi(state),
  onHomeTeleport: (progress, active, cooldown) => {
    applyHomeUi(progress, active, cooldown);
    setHotbarHomeState(progress, active, cooldown);
  },
  onFade: (opacity) => {
    if (dungeonFadeEl) dungeonFadeEl.style.opacity = opacity.toFixed(2);
  },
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
    updateHotbar(view);
    applyPrayer(view.buffs.prayer);
    applyBuffIcons(view.buffs);
    const combatXp = skillProgress(view.skills.combat);
    applyXpSliver(combatXp.pct);
    setXpTooltip(combatXp);
    if (appState.saveManager && appState.game.isPlaying) {
      appState.saveManager.observe(appState.game.getSaveData());
      syncSaveUi();
    }
  },
  onZoneBanner: (name, subtitle, danger) => showZoneBanner(name, subtitle, danger),
  onBoss: (bar) => setBossBar(bar),
  onOpenStation: (station) => openStationDrawer(station),
  onToast: (message) => showToast(message, 4500),
  onLevelUp: (label, level) => {
    showLevelUpBanner(label, level);
    showToast(`${label} reached level ${level}!`, 4500);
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

// Load the CC0 GLB library before the world is built so tree/rock prototypes and
// the hero rig can use the real meshes. A failed or slow file keeps its
// procedural fallback, so boot never blocks on the assets.
await preloadGltfLibrary();
// Render every cached 64x64 inventory thumbnail once at startup so opening the
// backpack, bank, shop or crafting UI never touches the offscreen renderer.
const prewarmThumbnails = (): void => {
  try {
    prewarmItemThumbnails();
  } catch (error) {
    console.warn('[thumbnails] prewarm skipped; lazy rendering stays active.', error);
  }
};
prewarmThumbnails();
// If the boot timeout resolved before a few GLBs settled, finish the cache as
// soon as the full library is ready (idempotent: cached keys are skipped).
void gltfLibraryFullyLoaded().then(prewarmThumbnails);
// Load the 1K PBR ground/building texture set before the world and its static
// atlas are built so merged surfaces sample the real files.
await preloadPbrTextures();

// Load the Tiled maps (public/maps/*.json) before the world is built. Missing
// or malformed maps fall back to the procedural layout without blocking boot.
await preloadTiledMaps();

// Load the non-destructive World Override Editor patch (plus any local draft)
// before the world is built so moved/hidden/added objects appear at startup.
await loadWorldOverrides();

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
  if (status === 'error' && message && appState.signedIn) showToast(message, 4500);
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
  body.dataset.landingStage = stage;
  game.setPreviewStage(stage);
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
  closeNpcDialogue(false);
  hideCraftDrawer();
  hideWorldMap();
  settingsMenu.hidden = true;
  settingsToggle.setAttribute('aria-expanded', 'false');
  settingsToggle.classList.remove('active');
  controlsPopup.hidden = true;
  controlsHelpBtn.setAttribute('aria-expanded', 'false');
  keybindsOverlay.hidden = true;
  resetHotbar();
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
    isNpcDialogueOpen() ||
    !coopPanel.hidden ||
    !settingsMenu.hidden ||
    !keybindsOverlay.hidden ||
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
  closeKeybindsModal(false);
  closeNpcDialogue(false);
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
  closeKeybindsModal(false);
  closeWorldMap(false);
  closeSettingsMenu(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  closeNpcDialogue(false);
  resetJoystickState();
  // The personal Character Drawer only ever shows Backpack, Worn, Skills, Quests.
  showCraftDrawer(tab);
  syncPauseState(true);
}

/** Opens a station or shop UI. Only reached from Interact / tapping a station in the world. */
function openStationDrawer(station: StationKind, bypassNamedDialogue = false): void {
  if (appState.screen !== 'game') return;
  closeKeybindsModal(false);
  closeWorldMap(false);
  closeSettingsMenu(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  resetJoystickState();
  const stationDef = STATION_BY_ID.get(station);
  // Bank counters and tellers open the shared Bank Vault modal directly.
  const directBankService = stationDef?.tab === 'bank';
  if (!bypassNamedDialogue && !directBankService && isNamedNpcStation(station)) {
    hideCraftDrawer();
    dialogueOverlayOpenFor(station);
    syncPauseState(true);
    return;
  }
  closeNpcDialogue(false);
  showStationDrawer(station);
  syncPauseState(true);
}

function dialogueOverlayOpenFor(station: StationKind): void {
  openNpcDialogue(station, {
    onOpenService: (serviceStation) => openStationDrawer(serviceStation, true),
    onClose: (resume) => {
      if (resume) syncPauseState(true);
    },
  });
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

function hideControlsPopup(): void {
  controlsPopup.hidden = true;
  controlsHelpBtn.setAttribute('aria-expanded', 'false');
}

function closeKeybindsModal(resume = true): void {
  if (keybindsOverlay.hidden) return;
  keybindsOverlay.hidden = true;
  resetJoystickState();
  syncPauseState(resume);
}

function openKeybindsModal(): void {
  if (appState.screen !== 'game') return;
  hideControlsPopup();
  keybindsBody.innerHTML = controlHint.innerHTML;
  keybindsOverlay.hidden = false;
  syncPauseState(true);
}

function openSettingsMenu(): void {
  if (appState.screen !== 'game' || !settingsMenu.hidden) return;
  closeKeybindsModal(false);
  closeNpcDialogue(false);
  closeCraftDrawer(false);
  closeCoopPanel(false);
  closeQuickChat(false);
  resetJoystickState();
  syncSaveUi();
  hideControlsPopup();
  settingsMenu.hidden = false;
  settingsToggle.setAttribute('aria-expanded', 'true');
  settingsToggle.classList.add('active');
  syncDeveloperGpUi();
  syncPauseState(true);
}

function closeSettingsMenu(resume = true): void {
  if (settingsMenu.hidden) return;
  settingsMenu.hidden = true;
  settingsToggle.setAttribute('aria-expanded', 'false');
  settingsToggle.classList.remove('active');
  hideControlsPopup();
  resetJoystickState();
  syncPauseState(resume);
}

function openWorldMap(): void {
  if (appState.screen !== 'game' || isWorldMapOpen()) return;
  closeKeybindsModal(false);
  closeNpcDialogue(false);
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
  closeNpcDialogue(false);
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

craftBackdrop.addEventListener('click', () => closeCraftDrawer(true));

homeTeleportBtn.addEventListener('click', () => {
  if (appState.screen === 'game') game.startHomeTeleport();
});

minimapToggle.addEventListener('click', () => toggleMinimap());
worldMapBtn.addEventListener('click', () => openWorldMap());
initHotbar();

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

drawerTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab as DrawerTab | undefined;
    if (!tab) return;
    if (craftDrawer.hidden || isStationDrawerOpen()) {
      openCraftDrawer(tab);
      return;
    }
    if (appState.activeDrawerTab === tab) {
      closeCraftDrawer(true);
      return;
    }
    setDrawerTab(tab);
  });
});

craftCloseBtn.addEventListener('click', () => closeCraftDrawer(true));

dialogueCloseX.addEventListener('click', () => closeNpcDialogue(true));
dialogueOverlay.addEventListener('click', (event) => {
  if (event.target === dialogueOverlay) closeNpcDialogue(true);
});

settingsToggle.addEventListener('click', () => {
  if (settingsMenu.hidden) openSettingsMenu();
  else closeSettingsMenu(true);
});

settingsCloseBtn.addEventListener('click', () => closeSettingsMenu(true));
controlsHelpBtn.addEventListener('click', () => {
  controlsHelpBtn.setAttribute('aria-expanded', 'true');
  openKeybindsModal();
  controlsHelpBtn.setAttribute('aria-expanded', 'false');
});
controlsKeybindsBtn.addEventListener('click', () => openKeybindsModal());
controlsCloseBtn.addEventListener('click', () => hideControlsPopup());
keybindsCloseBtn.addEventListener('click', () => closeKeybindsModal(true));
keybindsOverlay.addEventListener('click', (event) => {
  if (event.target === keybindsOverlay) closeKeybindsModal(true);
});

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
  syncAudioUi();
}

const audioMuteBtn = document.getElementById('audio-mute-btn') as HTMLButtonElement | null;
const audioMixBtn = document.getElementById('audio-mix-btn') as HTMLButtonElement | null;
const audioPopover = document.getElementById('audio-popover') as HTMLElement | null;
const audioPopoverClose = document.getElementById('audio-popover-close') as HTMLButtonElement | null;
const audioMuteWave = document.getElementById('audio-mute-wave');
const audioMuteSlash = document.getElementById('audio-mute-slash');
const audioMasterInput = document.getElementById('audio-master') as HTMLInputElement | null;
const audioMusicInput = document.getElementById('audio-music') as HTMLInputElement | null;
const audioSfxInput = document.getElementById('audio-sfx') as HTMLInputElement | null;
const audioMasterVal = document.getElementById('audio-master-val');
const audioMusicVal = document.getElementById('audio-music-val');
const audioSfxVal = document.getElementById('audio-sfx-val');

function syncAudioUi(): void {
  if (audioMuteBtn) {
    audioMuteBtn.setAttribute('aria-pressed', String(sfx.muted));
    audioMuteBtn.setAttribute('aria-label', sfx.muted ? 'Unmute audio (M)' : 'Mute audio (M)');
  }
  if (audioMuteWave) audioMuteWave.toggleAttribute('hidden', sfx.muted);
  if (audioMuteSlash) audioMuteSlash.toggleAttribute('hidden', !sfx.muted);
  const master = Math.round(sfx.masterVolume * 100);
  const music = Math.round(sfx.musicVolume * 100);
  const sfxPct = Math.round(sfx.sfxVolume * 100);
  if (audioMasterInput) audioMasterInput.value = String(master);
  if (audioMusicInput) audioMusicInput.value = String(music);
  if (audioSfxInput) audioSfxInput.value = String(sfxPct);
  if (audioMasterVal) audioMasterVal.textContent = String(master);
  if (audioMusicVal) audioMusicVal.textContent = String(music);
  if (audioSfxVal) audioSfxVal.textContent = String(sfxPct);
}

function toggleAudioMixer(force?: boolean): void {
  if (!audioMixBtn || !audioPopover) return;
  const open = force ?? audioPopover.hidden;
  audioPopover.hidden = !open;
  audioMixBtn.setAttribute('aria-expanded', String(open));
  if (open) syncAudioUi();
}

audioMuteBtn?.addEventListener('click', () => {
  sfx.toggleMuted();
  syncAudioUi();
  if (sfx.enabled) sfx.play('uiClick');
});
audioMixBtn?.addEventListener('click', () => {
  toggleAudioMixer();
  if (sfx.enabled) sfx.play('uiClick');
});
audioPopoverClose?.addEventListener('click', () => toggleAudioMixer(false));
audioMasterInput?.addEventListener('input', () => {
  sfx.setVolume('master', Number(audioMasterInput.value) / 100);
  syncAudioUi();
});
audioMusicInput?.addEventListener('input', () => {
  sfx.setVolume('music', Number(audioMusicInput.value) / 100);
  syncAudioUi();
});
audioSfxInput?.addEventListener('input', () => {
  sfx.setVolume('sfx', Number(audioSfxInput.value) / 100);
  syncAudioUi();
});
document.addEventListener('pointerdown', (event) => {
  if (!audioPopover || audioPopover.hidden) return;
  const target = event.target as Node | null;
  if (!target) return;
  if (audioPopover.contains(target) || audioMixBtn?.contains(target)) return;
  toggleAudioMixer(false);
});

function syncGraphicsUi(): void {
  const quality = game.graphicsQuality;
  for (const btn of graphicsPresetButtons) {
    const on = btn.dataset.graphicsQuality === quality;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
}

for (const btn of graphicsPresetButtons) {
  btn.addEventListener('click', () => {
    const quality = btn.dataset.graphicsQuality;
    if (quality !== 'low' && quality !== 'medium' && quality !== 'ultra') return;
    game.setGraphicsQuality(quality);
    saveGraphicsQuality(quality);
    syncGraphicsUi();
  });
}

soundToggleBtn.addEventListener('click', () => {
  sfx.setEnabled(!sfx.enabled);
  syncSoundUi();
  if (sfx.enabled) sfx.play('coin');
});

function syncDeveloperGpUi(): void {
  const on = game.isUnlimitedGp();
  devUnlimitedGpBtn.classList.toggle('on', on);
  devUnlimitedGpBtn.setAttribute('aria-pressed', String(on));
  devUnlimitedGpState.textContent = on ? 'On' : 'Off';
}

devUnlimitedGpBtn.addEventListener('click', () => {
  game.setUnlimitedGp(!game.isUnlimitedGp());
  syncDeveloperGpUi();
});
devAddGpBtn.addEventListener('click', () => {
  game.addDeveloperGp(1_000_000);
  syncDeveloperGpUi();
});
devMaxSkillsBtn.addEventListener('click', () => {
  game.maxAllSkillsDeveloper();
});
devTeleportLatticeBtn.addEventListener('click', () => {
  game.teleportToIronLatticeDeveloper();
  closeSettingsMenu(true);
});
devTeleportEmberwoodBtn.addEventListener('click', () => {
  game.teleportToEmberwoodDeveloper();
  closeSettingsMenu(true);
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
  if (
    !event.repeat &&
    !typing &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    appState.screen === 'game' &&
    !body.classList.contains('ui-paused')
  ) {
    const hotbarMatch = /^(?:Digit|Numpad)([1-8])$/.exec(event.code);
    if (hotbarMatch) {
      event.preventDefault();
      triggerHotbarSlot(Number(hotbarMatch[1]) - 1, true);
      return;
    }
  }
  if ((event.code === 'Tab' || event.code === 'KeyI') && !event.repeat && !typing && appState.screen === 'game') {
    event.preventDefault();
    toggleCharacterDrawer();
    return;
  }
  if (event.code === 'F1' && !event.repeat) {
    event.preventDefault();
    const photo = body.classList.toggle('photo-mode');
    if (appState.screen === 'game') showToast(photo ? 'Photo mode on · press F1 to restore HUD' : 'HUD restored', 1500);
    return;
  }
  if (event.code === 'KeyM' && !event.repeat && !typing && appState.screen === 'game' && !body.classList.contains('ui-paused')) {
    event.preventDefault();
    if (event.shiftKey) {
      if (isWorldMapOpen()) closeWorldMap(true);
      else openWorldMap();
    } else {
      sfx.toggleMuted();
      syncAudioUi();
      showToast(sfx.muted ? 'Audio muted · press M to unmute' : 'Audio on', 1200);
    }
    return;
  }
  if (event.code === 'KeyV' && !event.repeat && !typing && appState.screen === 'game') {
    event.preventDefault();
    toggleQuickChat();
    return;
  }
  if (event.key !== 'Escape') return;
  closeHotbarPicker();
  if (!keybindsOverlay.hidden) {
    event.preventDefault();
    closeKeybindsModal(true);
  } else if (!controlsPopup.hidden) {
    event.preventDefault();
    hideControlsPopup();
  } else if (!quickChatOverlay.hidden) {
    event.preventDefault();
    closeQuickChat(true);
  } else if (isWorldMapOpen()) {
    event.preventDefault();
    closeWorldMap(true);
  } else if (!settingsMenu.hidden) {
    event.preventDefault();
    closeSettingsMenu(true);
  } else if (isNpcDialogueOpen()) {
    event.preventDefault();
    closeNpcDialogue(true);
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
    gltf: {
      library: () => gltfLibrarySummary(),
      stats: () => gltfActorStats(),
      actors: () => gltfActorSnapshot(),
    },
    tiled: {
      summary: () => tiledSummary(),
      stats: () => getTiledWorldStats(),
    },
    enterGuestMode,
    enterWorld,
    signOutFlow,
    /** Builds the editable overworld world.glb (browser download, or POST when uploadUrl is given). */
    exportWorldGlb: (uploadUrl?: string) =>
      buildWorldGlb(uploadUrl ? { uploadUrl } : {}).then((result) => result.stats),
    openDrawer: (tab: DrawerTab = 'backpack') => openCraftDrawer(tab),
    closeDrawer: () => closeCraftDrawer(true),
    openDialogue: (station: StationKind) => openStationDrawer(station),
    openQuickChat,
    closeQuickChat,
  };
  const globals = window as unknown as Record<string, unknown>;
  globals.__waywardReach = debugApi;
  globals.__emberwood = debugApi;

  // Pre-warm every biome shader, shadow program and 1K texture while the
  // loading screen is still visible so biome transitions never hitch.
  try {
    game.prewarmScene();
  } catch (error) {
    console.warn('[prewarm] shader prewarm skipped.', error);
  }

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
