// Co-op party progression types, upgrades and default loadouts.

import type { ActiveBuffs, InventoryKey, PartyInventory } from './inventory';
import type { WornEquipment, WornSlot } from './equipment';
import type { ShopId } from './shop';
import type { QuestStateView } from './quests';
import type { BossId, BowKind, FoodKind, GearSlot, GearTier, ShieldTier, SkillName, SkillsState } from './types';
import type { AwakenSlot } from './bounties';

export const UNARMED_DAMAGE = 2;

export const BOSS_IDS: BossId[] = ['mossGiant', 'stoneGolem', 'goblinWarlord', 'swampLich', 'emberDragon', 'chaosTitan', 'arcWarden', 'overlordPrime'];

export interface Upgrades {
  sword: GearTier;
  hatchet: GearTier;
  pickaxe: GearTier;
  bow: BowKind;
  shield: ShieldTier;
  owned: Record<GearSlot, GearTier[]>;
  ownedBow: BowKind[];
  ownedShield: ShieldTier[];
  trophies: Record<BossId, boolean>;
  /** Co-Op Bounty Board currencies and repeatable progress. */
  renownMarks: number;
  awakenCrystals: number;
  bossKills: Record<BossId, number>;
  bountyClaims: Record<string, number>;
  titles: string[];
  awaken: Record<AwakenSlot, number>;
}

export interface PvpNetEvent {
  seq: number;
  fromId: string;
  targetId: string;
  damage: number;
  critical: boolean;
}

export interface PartyCounters {
  logs: number;
  ores: number;
  bars: number;
  cooked: number;
  fish: number;
}

export interface ResourceSyncState {
  hitsLeft: number;
  depleted: boolean;
  respawnAt: number;
}

export type BossAnimState = 'idle' | 'chase' | 'slam' | 'hit' | 'dead';

/** Telegraph / hit-test shape vocabulary shared by boss AI, networking and UI. */
export type BossAttackShape = 'circle' | 'cone' | 'ring' | 'line' | 'cross' | 'fan';

/** Resolved attack footprint used for both telegraph rendering and hit tests. */
export interface BossHitEvent {
  shape: BossAttackShape;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  inner: number;
  length: number;
  halfAngle: number;
  width: number;
  spread: number;
  count: number;
  damage: number;
  parryable: boolean;
  projectile: boolean;
  seq: number;
}

export interface BossNetState {
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  state: BossAnimState;
  slamSeq: number;
  slamX: number;
  slamZ: number;
  telegraph: boolean;
  defeatedSeq: number;
  staggerSeq: number;
  /** Current cast (telegraph) so clients can draw the exact same shape. */
  attackId: string;
  attackShape: BossAttackShape;
  attackX: number;
  attackZ: number;
  attackYaw: number;
  attackRadius: number;
  attackInner: number;
  attackLength: number;
  attackHalfAngle: number;
  attackWidth: number;
  attackSpread: number;
  attackCount: number;
  attackParryable: boolean;
  attackProjectile: boolean;
  attackStep: number;
  castT: number;
  castWindup: number;
  /** Last resolved impact, applied by each client when slamSeq advances. */
  hitShape: BossAttackShape;
  hitX: number;
  hitZ: number;
  hitYaw: number;
  hitRadius: number;
  hitInner: number;
  hitLength: number;
  hitHalfAngle: number;
  hitWidth: number;
  hitSpread: number;
  hitCount: number;
  hitDamage: number;
  hitParryable: boolean;
  hitProjectile: boolean;
  blinkSeq: number;
}

export interface GroundDrop {
  id: string;
  key: InventoryKey;
  amount: number;
  x: number;
  z: number;
}

export interface PartySnapshot {
  inventory: PartyInventory;
  bank: PartyInventory;
  upgrades: Upgrades;
  worn: WornEquipment;
  counters: PartyCounters;
  resources: Record<string, ResourceSyncState>;
  bosses: Record<BossId, BossNetState>;
  pvp: PvpNetEvent | null;
  drops: GroundDrop[];
}

export type PartyAction =
  | { kind: 'gather'; nodeId: string }
  | { kind: 'fish-catch'; key: string }
  | { kind: 'station'; recipeId: string }
  | { kind: 'equip'; slot: GearSlot; tier: GearTier }
  | { kind: 'equip-bow'; tier: BowKind }
  | { kind: 'equip-shield'; tier: ShieldTier }
  | { kind: 'use-food'; food: FoodKind }
  | { kind: 'boss-hit'; bossId: BossId; damage: number; dirX: number; dirZ: number }
  | { kind: 'boss-stagger'; bossId: BossId }
  | { kind: 'claim-slayer'; taskIndex: number }
  | { kind: 'coins'; amount: number }
  | { kind: 'loot'; items: Partial<PartyInventory> }
  | { kind: 'consume'; key: string; amount: number }
  | { kind: 'bank-deposit'; key: string; amount: number }
  | { kind: 'bank-withdraw'; key: string; amount: number }
  | { kind: 'equip-item'; key: string }
  | { kind: 'unequip-slot'; slot: WornSlot }
  | { kind: 'shop'; shop: ShopId; direction: 'buy' | 'sell'; key: string; amount: number }
  | { kind: 'pvp-attack'; targetId: string; damage: number; critical: boolean; fromId?: string; fromX?: number; fromZ?: number }
  | { kind: 'pvp-death-drop'; targetId: string; fromId?: string }
  | { kind: 'drop-item'; key: string; amount: number; x: number; z: number }
  | { kind: 'pickup-drop'; dropId: string }
  | { kind: 'claim-bounty'; id: string }
  | { kind: 'buy-renown'; key: string }
  | { kind: 'awaken-crystals'; amount: number }
  | { kind: 'awaken-weapon'; slot: AwakenSlot }
  | { kind: 'salvage'; key: string };

export interface ProgressView {
  skills: SkillsState;
  inventory: PartyInventory;
  bank: PartyInventory;
  upgrades: Upgrades;
  worn: WornEquipment;
  counters: PartyCounters;
  buffs: ActiveBuffs;
  quests: QuestStateView;
}

export function starterUpgrades(): Upgrades {
  const upgrades = defaultUpgrades();
  upgrades.hatchet = 'bronze';
  upgrades.pickaxe = 'bronze';
  upgrades.owned.hatchet = ['bronze'];
  upgrades.owned.pickaxe = ['bronze'];
  return upgrades;
}

export function defaultUpgrades(): Upgrades {
  return {
    sword: 'none',
    hatchet: 'none',
    pickaxe: 'none',
    bow: 'none',
    shield: 'none',
    owned: { sword: [], hatchet: [], pickaxe: [] },
    ownedBow: [],
    ownedShield: [],
    trophies: { mossGiant: false, stoneGolem: false, goblinWarlord: false, swampLich: false, emberDragon: false, chaosTitan: false, arcWarden: false, overlordPrime: false, prototypeHarvester: false, rogueTurretCore: false },
    renownMarks: 0,
    awakenCrystals: 0,
    bossKills: { mossGiant: 0, stoneGolem: 0, goblinWarlord: 0, swampLich: 0, emberDragon: 0, chaosTitan: 0, arcWarden: 0, overlordPrime: 0, prototypeHarvester: 0, rogueTurretCore: 0 },
    bountyClaims: {},
    titles: [],
    awaken: { sword: 0, bow: 0, shield: 0, hatchet: 0, pickaxe: 0 },
  };
}

export function defaultCounters(): PartyCounters {
  return { logs: 0, ores: 0, bars: 0, cooked: 0, fish: 0 };
}

export function trophyCount(upgrades: Upgrades): number {
  return BOSS_IDS.filter((id) => upgrades.trophies[id]).length;
}

export function allTrophies(upgrades: Upgrades): boolean {
  return BOSS_IDS.every((id) => upgrades.trophies[id]);
}
