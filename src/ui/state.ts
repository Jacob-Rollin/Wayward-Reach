import { CALLSIGNS, PLAYER_THEMES, SPAWN_POINTS } from '../game/config';
import { sanitizeAppearance, defaultWorn, type ProgressView, type RecipeStation } from '../game/progression';
import { sanitizeName, type Network } from '../game/Network';
import type { SaveManager } from '../game/SaveManager';
import type { Game } from '../game/Game';
import type { InputManager } from '../game/Input';
import type { GameStats, NetPlayerState, PlayerProfile, PromptInfo, RosterPlayer } from '../game/types';

export type ScreenName = 'landing' | 'game';
export type PersonalDrawerTab = 'backpack' | 'worn' | 'skills' | 'quests';
export type DrawerTab = PersonalDrawerTab | RecipeStation | 'slayer' | 'bounty' | 'hero';
export type AuthMode = 'login' | 'register';

export interface RemoteTag {
  el: HTMLDivElement;
  dot: HTMLSpanElement;
  nameEl: HTMLSpanElement;
  name: string;
  color: number;
}

export function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function loadProfile(): PlayerProfile {
  let name = '';
  let color = Math.floor(Math.random() * PLAYER_THEMES.length);
  let appearance = sanitizeAppearance(undefined);
  try {
    name = localStorage.getItem('wayward-reach:name') ?? '';
    const savedColor = localStorage.getItem('wayward-reach:color');
    if (savedColor !== null && /^[0-3]$/.test(savedColor)) color = Number(savedColor);
    const savedAppearance = localStorage.getItem('wayward-reach:appearance');
    if (savedAppearance) {
      try {
        appearance = sanitizeAppearance(JSON.parse(savedAppearance));
      } catch {
        appearance = sanitizeAppearance(undefined);
      }
    }
  } catch {
    // Storage may be unavailable in private browsing; defaults are fine.
  }
  const safeName = sanitizeName(name || pickRandom(CALLSIGNS));
  return { name: safeName, color, appearance };
}

export function saveProfile(profileToSave: PlayerProfile): void {
  try {
    localStorage.setItem('wayward-reach:name', profileToSave.name);
    localStorage.setItem('wayward-reach:color', String(profileToSave.color));
    localStorage.setItem('wayward-reach:appearance', JSON.stringify(profileToSave.appearance));
  } catch {
    // Ignore storage failures.
  }
}

export function makeInitialState(profileForState: PlayerProfile): NetPlayerState {
  return {
    id: '',
    name: profileForState.name,
    color: profileForState.color,
    appearance: sanitizeAppearance(profileForState.appearance),
    worn: defaultWorn(),
    x: SPAWN_POINTS[0].x,
    z: SPAWN_POINTS[0].z,
    yaw: SPAWN_POINTS[0].yaw,
    anim: 'idle',
    attackSeq: 0,
    parrySeq: 0,
  };
}

// Shared mutable UI state. Modules read and update this object; main.ts wires
// the Game, InputManager, Network and screen transitions.
export const appState = {
  screen: 'landing' as ScreenName,
  profile: loadProfile(),
  network: null as Network | null,
  saveManager: null as SaveManager | null,
  authMode: 'login' as AuthMode,
  authBusy: false,
  guestMode: false,
  signedIn: false,
  online: false,
  isHost: false,
  peerReady: false,
  worldSaveApplied: false,
  currentRoster: [] as RosterPlayer[],
  lastStats: { wood: 0, ore: 0, combatXp: 0 } as GameStats,
  currentPrompt: null as PromptInfo | null,
  promptVisible: false,
  currentPromptKey: '',
  currentProgress: null as ProgressView | null,
  activeDrawerTab: 'backpack' as DrawerTab,
  selectedSkillId: 'combat' as string,
  renderedRecipesStation: null as RecipeStation | null,
  creatorPadRow: 0,
  hurtTimer: 0,
  copyResetTimer: 0,
  game: null as unknown as Game,
  input: null as unknown as InputManager,
};
