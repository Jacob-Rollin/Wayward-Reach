// Co-Op Bounty Board, Renown Marks, cosmetic capes/titles and Weapon Awakening.
import { addInventory, canAddInventory, type InventoryKey, type PartyInventory } from './inventory';
import { EQUIP_DEFS, type EquipDef } from './equipment';
import type { PartyCounters, Upgrades } from './party';
import type { BossId } from './types';

export type AwakenSlot = 'sword' | 'bow' | 'shield' | 'hatchet' | 'pickaxe';

export const AWAKEN_SLOTS: AwakenSlot[] = ['sword', 'bow', 'shield', 'hatchet', 'pickaxe'];

export const MAX_AWAKEN_LEVEL = 3;

export interface AwakenDef {
  slot: AwakenSlot;
  label: string;
  effect: string;
}

export const AWAKEN_DEFS: Record<AwakenSlot, AwakenDef> = {
  sword: { slot: 'sword', label: 'Sword', effect: '+2 melee damage per level' },
  bow: { slot: 'bow', label: 'Bow', effect: '+2 ranged damage per level' },
  shield: { slot: 'shield', label: 'Shield', effect: '+3% Guard reduction per level' },
  hatchet: { slot: 'hatchet', label: 'Hatchet', effect: '+5% double-log chance per level' },
  pickaxe: { slot: 'pickaxe', label: 'Pickaxe', effect: '+5% double-ore chance per level' },
};

export function defaultAwaken(): Record<AwakenSlot, number> {
  return { sword: 0, bow: 0, shield: 0, hatchet: 0, pickaxe: 0 };
}

export function defaultBossKills(): Record<BossId, number> {
  return { mossGiant: 0, stoneGolem: 0, goblinWarlord: 0, swampLich: 0, emberDragon: 0, chaosTitan: 0, arcWarden: 0, overlordPrime: 0, prototypeHarvester: 0, rogueTurretCore: 0 };
}

export type BountyTier = 'normal' | 'heroic';
export type BountyMetric = 'boss' | 'bars' | 'cooked' | 'ores' | 'fish';

export interface BountyDef {
  id: string;
  name: string;
  tier: BountyTier;
  kind: 'boss' | 'trial';
  metric: BountyMetric;
  bossId?: BossId;
  target: number;
  description: string;
  marks: number;
  crystals: number;
  title?: string;
}

/** Repeatable co-op bounties: boss hunts count kills, trials count shared party counters. */
export const BOUNTIES: BountyDef[] = [
  {
    id: 'bounty_moss_giant',
    name: 'Cull the Moss Giant',
    tier: 'normal',
    kind: 'boss',
    metric: 'boss',
    bossId: 'mossGiant',
    target: 1,
    description: 'Defeat the Moss Giant in Whispering Woods.',
    marks: 6,
    crystals: 1,
  },
  {
    id: 'bounty_goblin_warlord',
    name: 'Break the Goblin Warlord',
    tier: 'normal',
    kind: 'boss',
    metric: 'boss',
    bossId: 'goblinWarlord',
    target: 1,
    description: 'Defeat the Goblin Warlord at the Goblin Outpost.',
    marks: 6,
    crystals: 1,
  },
  {
    id: 'bounty_stone_golem',
    name: 'Shatter the Stone Golem',
    tier: 'normal',
    kind: 'boss',
    metric: 'boss',
    bossId: 'stoneGolem',
    target: 1,
    description: 'Defeat the Stone Golem at Ironridge Quarry.',
    marks: 7,
    crystals: 1,
  },
  {
    id: 'trial_iron_forge',
    name: 'Trial of the Forge',
    tier: 'normal',
    kind: 'trial',
    metric: 'bars',
    target: 10,
    description: 'Smelt 10 bars with your party at any furnace or smeltery.',
    marks: 5,
    crystals: 1,
  },
  {
    id: 'trial_ember_kitchen',
    name: 'Trial of the Hearth',
    tier: 'normal',
    kind: 'trial',
    metric: 'cooked',
    target: 10,
    description: 'Cook 10 meals with your party at campfires or the Tavern range.',
    marks: 5,
    crystals: 1,
  },
  {
    id: 'bounty_swamp_lich',
    name: 'Heroic: Banish the Swamp Lich',
    tier: 'heroic',
    kind: 'boss',
    metric: 'boss',
    bossId: 'swampLich',
    target: 1,
    description: 'Defeat the Swamp Lich in Murkwater Fen.',
    marks: 14,
    crystals: 2,
    title: 'Fen Warden',
  },
  {
    id: 'bounty_ember_dragon',
    name: 'Heroic: Slay the Ember Dragon',
    tier: 'heroic',
    kind: 'boss',
    metric: 'boss',
    bossId: 'emberDragon',
    target: 1,
    description: 'Defeat the Ember Dragon at Scorched Summit.',
    marks: 14,
    crystals: 2,
    title: 'Caldera Breaker',
  },
  {
    id: 'bounty_chaos_titan',
    name: 'Heroic: Fell the Chaos Titan',
    tier: 'heroic',
    kind: 'boss',
    metric: 'boss',
    bossId: 'chaosTitan',
    target: 1,
    description: 'Defeat the Chaos Titan in the Ashlands Wilderness.',
    marks: 18,
    crystals: 3,
    title: 'Titan Slayer',
  },
  {
    id: 'trial_deep_mines',
    name: 'Heroic Trial of the Deep Mines',
    tier: 'heroic',
    kind: 'trial',
    metric: 'ores',
    target: 25,
    description: 'Mine 25 ores with your party.',
    marks: 12,
    crystals: 2,
    title: 'Deep Delver',
  },
  {
    id: 'trial_tidecaller',
    name: 'Heroic Trial of the Tide',
    tier: 'heroic',
    kind: 'trial',
    metric: 'fish',
    target: 20,
    description: 'Catch 20 fish with your party.',
    marks: 12,
    crystals: 2,
    title: 'Tidecaller',
  },
];

export const BOUNTY_BY_ID = new Map(BOUNTIES.map((def) => [def.id, def]));

export interface RenownCosmetic {
  key: InventoryKey;
  label: string;
  costMarks: number;
  title: string;
}

/** Exclusive cosmetic capes bought with Renown Marks (no GP price). */
export const RENOWN_COSMETICS: RenownCosmetic[] = [
  { key: 'capeRenown', label: 'Renown Cape', costMarks: 20, title: 'Renown Champion' },
  { key: 'capeHeroic', label: 'Heroic Cape', costMarks: 45, title: 'Lattice Breaker' },
];

export const RENOWN_COSMETIC_BY_KEY = new Map(RENOWN_COSMETICS.map((item) => [item.key, item]));

function metricTotal(def: BountyDef, upgrades: Upgrades, counters: PartyCounters): number {
  switch (def.metric) {
    case 'boss':
      return def.bossId ? upgrades.bossKills[def.bossId] ?? 0 : 0;
    case 'bars':
      return counters.bars;
    case 'cooked':
      return counters.cooked;
    case 'ores':
      return counters.ores;
    case 'fish':
      return counters.fish;
    default:
      return 0;
  }
}

/** Completed units toward the next claim (clamped to the target). */
export function bountyProgress(def: BountyDef, upgrades: Upgrades, counters: PartyCounters): number {
  const claims = upgrades.bountyClaims[def.id] ?? 0;
  const total = metricTotal(def, upgrades, counters);
  return Math.max(0, Math.min(def.target, total - claims * def.target));
}

export function bountyClaimable(def: BountyDef, upgrades: Upgrades, counters: PartyCounters): boolean {
  return bountyProgress(def, upgrades, counters) >= def.target;
}

export interface BountyClaimResult {
  ok: boolean;
  reason?: string;
  marks?: number;
  crystals?: number;
  title?: string;
}

/** Claims one repeatable bounty into the shared Upgrades state. */
export function claimBountyReward(
  def: BountyDef,
  upgrades: Upgrades,
  counters: PartyCounters,
): BountyClaimResult {
  if (!bountyClaimable(def, upgrades, counters)) return { ok: false, reason: 'Bounty not complete yet' };
  upgrades.bountyClaims[def.id] = (upgrades.bountyClaims[def.id] ?? 0) + 1;
  upgrades.renownMarks += def.marks;
  upgrades.awakenCrystals += def.crystals;
  let title: string | undefined;
  if (def.title && !upgrades.titles.includes(def.title)) {
    upgrades.titles.push(def.title);
    title = def.title;
  }
  return { ok: true, marks: def.marks, crystals: def.crystals, title };
}

/** Buys an exclusive Renown cosmetic cape and unlocks its title. */
export function buyRenownCosmetic(
  key: string,
  upgrades: Upgrades,
  inventory: PartyInventory,
): BountyClaimResult {
  const item = RENOWN_COSMETIC_BY_KEY.get(key as InventoryKey);
  if (!item) return { ok: false, reason: 'Unknown Renown reward' };
  if (upgrades.renownMarks < item.costMarks) return { ok: false, reason: `Requires ${item.costMarks} Renown Marks` };
  if (!canAddInventory(inventory, item.key, 1)) return { ok: false, reason: 'Backpack full (28 slots)' };
  upgrades.renownMarks -= item.costMarks;
  addInventory(inventory, item.key, 1);
  let title: string | undefined;
  if (!upgrades.titles.includes(item.title)) {
    upgrades.titles.push(item.title);
    title = item.title;
  }
  return { ok: true, marks: -item.costMarks, title };
}

/** Scrap and dust cost for the next +1/+2/+3 gear upgrade, alongside one Awakening Crystal. */
export function awakenSalvageCost(level: number): { metalScraps: number; aetherDust: number } {
  const next = Math.max(1, Math.min(MAX_AWAKEN_LEVEL, level + 1));
  return { metalScraps: next * 2, aetherDust: next };
}

/** Applies one gear upgrade (+1, up to +3). Spends Crystal + salvaged materials when inventory is supplied. */
export function awakenWeapon(slot: AwakenSlot, upgrades: Upgrades, inventory?: PartyInventory): BountyClaimResult {
  const current = upgrades.awaken[slot] ?? 0;
  if (current >= MAX_AWAKEN_LEVEL) return { ok: false, reason: `${AWAKEN_DEFS[slot].label} is already +${MAX_AWAKEN_LEVEL}` };
  if (upgrades.awakenCrystals <= 0) return { ok: false, reason: 'Requires 1 Awakening Crystal' };
  const cost = awakenSalvageCost(current);
  if (inventory) {
    if (inventory.metalScraps < cost.metalScraps) return { ok: false, reason: `Requires ${cost.metalScraps} Metal Scraps (Dismantle unwanted gear)` };
    if (inventory.aetherDust < cost.aetherDust) return { ok: false, reason: `Requires ${cost.aetherDust} Aether Dust (Dismantle unwanted gear)` };
    inventory.metalScraps -= cost.metalScraps;
    inventory.aetherDust -= cost.aetherDust;
  }
  upgrades.awakenCrystals -= 1;
  upgrades.awaken[slot] = current + 1;
  return { ok: true };
}

export interface SalvageYield {
  metalScraps: number;
  aetherDust: number;
}

/** Scrap value of a weapon/armor/shield item broken down at an Anvil or Cyber-Forge. */
export function salvageYieldFor(key: InventoryKey): SalvageYield | null {
  const def: EquipDef | undefined = EQUIP_DEFS[key];
  if (!def) return null;
  const power = Math.max(1, def.attack + def.defense + def.ranged);
  const aetherGear = /aether|plasma|thruster|deflector|harvester|dragonscale|bulwark|entwood|serrated/i.test(key);
  return {
    metalScraps: Math.max(1, Math.min(8, Math.round(power / 4) + (aetherGear ? 1 : 0))),
    aetherDust: aetherGear ? Math.max(1, Math.round(power / 12)) : 0,
  };
}

/** Dismantles one unwanted gear item from the backpack into Metal Scraps and Aether Dust. */
export function salvageGear(rawKey: string, inventory: PartyInventory): { ok: boolean; reason?: string; metalScraps?: number; aetherDust?: number } {
  if (!(rawKey in EQUIP_DEFS)) return { ok: false, reason: 'Only weapons, armor and shields can be dismantled' };
  const key = rawKey as InventoryKey;
  if (inventory[key] <= 0) return { ok: false, reason: 'Not in backpack' };
  const yieldInfo = salvageYieldFor(key);
  if (!yieldInfo) return { ok: false, reason: 'Cannot be dismantled' };
  if (!canAddInventory(inventory, 'metalScraps', yieldInfo.metalScraps) || (yieldInfo.aetherDust > 0 && !canAddInventory(inventory, 'aetherDust', yieldInfo.aetherDust))) {
    return { ok: false, reason: 'Backpack full (28 slots)' };
  }
  inventory[key] -= 1;
  addInventory(inventory, 'metalScraps', yieldInfo.metalScraps);
  if (yieldInfo.aetherDust > 0) addInventory(inventory, 'aetherDust', yieldInfo.aetherDust);
  return { ok: true, metalScraps: yieldInfo.metalScraps, aetherDust: yieldInfo.aetherDust };
}

/** Weapon awakening bonus per slot (sword/bow add flat damage). */
export function awakenBonus(upgrades: Upgrades, slot: AwakenSlot): number {
  const level = upgrades.awaken[slot] ?? 0;
  if (slot === 'sword' || slot === 'bow') return level * 2;
  return 0;
}
