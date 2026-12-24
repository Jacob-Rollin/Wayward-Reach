// Skill labels, gear tiers, ranks and XP progression.

import type { BowKind, GearSlot, GearTier, ShieldTier, SkillName, SkillState, SkillsState } from './types';

export const SKILL_INFO: Array<{ id: SkillName; label: string }> = [
  { id: 'woodcutting', label: 'Woodcutting' },
  { id: 'mining', label: 'Mining' },
  { id: 'fishing', label: 'Fishing' },
  { id: 'crafting', label: 'Crafting' },
  { id: 'combat', label: 'Combat' },
  { id: 'ranged', label: 'Ranged' },
  { id: 'prayer', label: 'Prayer' },
];

export const SKILL_LABELS: Record<SkillName, string> = {
  woodcutting: 'Woodcutting',
  mining: 'Mining',
  crafting: 'Crafting',
  combat: 'Combat',
  ranged: 'Ranged',
  fishing: 'Fishing',
  prayer: 'Prayer',
};

export const GEAR_TIER_ORDER: GearTier[] = ['bronze', 'iron', 'steel', 'mithril'];
export const BOW_ORDER: BowKind[] = ['wooden', 'oak', 'willow'];
export const SHIELD_ORDER: ShieldTier[] = ['bronze', 'iron', 'steel', 'mithril'];

export interface GearTierDef {
  label: string;
  level: number;
  swordDamage: number;
  blade: number;
  bladeEmissive: number;
  edge: number;
  guard: number;
  scale: number;
}

export const GEAR_TIERS: Record<GearTier, GearTierDef> = {
  none: { label: 'Unarmed', level: 1, swordDamage: 2, blade: 0xe4edf2, bladeEmissive: 0x355a6e, edge: 0xfff8e6, guard: 0xe0b153, scale: 0.92 },
  bronze: { label: 'Bronze', level: 1, swordDamage: 5, blade: 0xd99255, bladeEmissive: 0x7a3a12, edge: 0xffd7a3, guard: 0xb87333, scale: 1.0 },
  iron: { label: 'Iron', level: 5, swordDamage: 9, blade: 0xb9c4ce, bladeEmissive: 0x3b4a58, edge: 0xf2f7fb, guard: 0x7c8792, scale: 1.08 },
  steel: { label: 'Steel', level: 12, swordDamage: 14, blade: 0xe8f1f8, bladeEmissive: 0x6e99c4, edge: 0xffffff, guard: 0xa9bccd, scale: 1.18 },
  mithril: { label: 'Mithril', level: 20, swordDamage: 20, blade: 0x7df3e6, bladeEmissive: 0x1c9a9a, edge: 0xe6fffc, guard: 0x3fb8b0, scale: 1.32 },
};

export const GEAR_SLOT_LABELS: Record<GearSlot, string> = {
  sword: 'Sword',
  hatchet: 'Hatchet',
  pickaxe: 'Pickaxe',
};

export const GEAR_SLOT_SKILL: Record<GearSlot, SkillName> = {
  sword: 'combat',
  hatchet: 'woodcutting',
  pickaxe: 'mining',
};

export function gearTierRank(tier: GearTier): number {
  if (tier === 'none') return 0;
  return GEAR_TIER_ORDER.indexOf(tier) + 1;
}

export function bowRank(tier: BowKind): number {
  return tier === 'none' ? 0 : BOW_ORDER.indexOf(tier) + 1;
}

export function shieldRank(tier: ShieldTier): number {
  return tier === 'none' ? 0 : SHIELD_ORDER.indexOf(tier) + 1;
}

export function gearName(slot: GearSlot, tier: GearTier): string {
  if (slot === 'sword') return tier === 'none' ? 'Unarmed (Fists)' : `${GEAR_TIERS[tier].label} Sword`;
  if (tier === 'none') return 'Bare Hands';
  return `${GEAR_TIERS[tier].label} ${GEAR_SLOT_LABELS[slot]}`;
}

export function gearShortLabel(slot: GearSlot, tier: GearTier): string {
  if (slot === 'sword' && tier === 'none') return 'Unarmed (Fists)';
  if (tier === 'none') return `No ${GEAR_SLOT_LABELS[slot]}`;
  return `${GEAR_TIERS[tier].label} ${GEAR_SLOT_LABELS[slot]}`;
}

export function xpForNextLevel(level: number): number {
  return 40 + (level - 1) * 18;
}

export function createSkills(): SkillsState {
  return {
    woodcutting: { level: 1, xp: 0 },
    mining: { level: 1, xp: 0 },
    crafting: { level: 1, xp: 0 },
    combat: { level: 1, xp: 0 },
    ranged: { level: 1, xp: 0 },
    fishing: { level: 1, xp: 0 },
    prayer: { level: 1, xp: 0 },
  };
}

export function cloneSkills(skills: SkillsState): SkillsState {
  return {
    woodcutting: { ...skills.woodcutting },
    mining: { ...skills.mining },
    crafting: { ...skills.crafting },
    combat: { ...skills.combat },
    ranged: { ...skills.ranged },
    fishing: { ...skills.fishing },
    prayer: { ...skills.prayer },
  };
}

export function skillProgress(skill: SkillState): { level: number; into: number; need: number; pct: number } {
  const need = xpForNextLevel(skill.level);
  return {
    level: skill.level,
    into: skill.xp,
    need,
    pct: Math.min(100, Math.max(0, (skill.xp / need) * 100)),
  };
}

/** Adds XP in place and returns every new level reached. */
export function addSkillXp(skills: SkillsState, name: SkillName, amount: number): number[] {
  const gained: number[] = [];
  if (!Number.isFinite(amount) || amount <= 0) return gained;
  const state = skills[name];
  state.xp += Math.floor(amount);
  let need = xpForNextLevel(state.level);
  while (state.xp >= need) {
    state.xp -= need;
    state.level += 1;
    gained.push(state.level);
    need = xpForNextLevel(state.level);
  }
  return gained;
}
