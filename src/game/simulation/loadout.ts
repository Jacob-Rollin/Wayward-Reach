// Bow and shield loadouts and equip requirements.

import type { Upgrades } from './party';
import type { BowKind, ShieldTier, SkillsState } from './types';

export interface BowInfo {
  kind: BowKind;
  label: string;
  level: number;
  damage: number;
  range: number;
  wood: number;
  string: number;
}

export const BOW_INFO: Record<BowKind, BowInfo> = {
  none: { kind: 'none', label: 'No Bow', level: 0, damage: 0, range: 0, wood: 0x8a6a46, string: 0xd9d2bd },
  wooden: { kind: 'wooden', label: 'Wooden Bow', level: 1, damage: 7, range: 22, wood: 0xb98a52, string: 0xe8dfc4 },
  oak: { kind: 'oak', label: 'Oak Bow', level: 8, damage: 11, range: 22, wood: 0x9a6a3c, string: 0xf0e6cc },
  willow: { kind: 'willow', label: 'Willow Bow', level: 15, damage: 16, range: 22, wood: 0xa9c68a, string: 0xe9fff0 },
};

export function bowName(tier: BowKind): string {
  return tier === 'none' ? 'Bow (none)' : BOW_INFO[tier].label;
}

export interface ShieldInfo {
  tier: ShieldTier;
  label: string;
  level: number;
  guardReduction: number;
  parryBonus: number;
  face: number;
  rim: number;
}

export const SHIELD_INFO: Record<ShieldTier, ShieldInfo> = {
  none: { tier: 'none', label: 'No Shield', level: 0, guardReduction: 0.5, parryBonus: 0, face: 0x8a6a46, rim: 0xc29a5e },
  bronze: { tier: 'bronze', label: 'Bronze Shield', level: 1, guardReduction: 0.55, parryBonus: 0.03, face: 0xc9854f, rim: 0x8a552c },
  iron: { tier: 'iron', label: 'Iron Shield', level: 5, guardReduction: 0.62, parryBonus: 0.07, face: 0x9aa6b2, rim: 0x5f6a74 },
  steel: { tier: 'steel', label: 'Steel Shield', level: 12, guardReduction: 0.72, parryBonus: 0.14, face: 0xdde8f0, rim: 0x8fa6ba },
  mithril: { tier: 'mithril', label: 'Mithril Shield', level: 20, guardReduction: 0.78, parryBonus: 0.18, face: 0x7df3e6, rim: 0x3fb8b0 },
  titanium: { tier: 'titanium', label: 'Titanium Shield', level: 30, guardReduction: 0.84, parryBonus: 0.24, face: 0xbfd0e0, rim: 0x5c7b94 },
};

export function shieldName(tier: ShieldTier): string {
  return tier === 'none' ? 'No Shield' : SHIELD_INFO[tier].label;
}

export function bowEquipBlocked(tier: BowKind, skills: SkillsState, upgrades: Upgrades): string | null {
  if (tier === 'none') return null;
  const need = BOW_INFO[tier].level;
  if (skills.combat.level < need) return `Requires Combat Lv ${need}`;
  if (!upgrades.ownedBow.includes(tier)) return `Fletch the ${BOW_INFO[tier].label} first`;
  return null;
}

export function shieldEquipBlocked(tier: ShieldTier, skills: SkillsState, upgrades: Upgrades): string | null {
  if (tier === 'none') return null;
  const need = SHIELD_INFO[tier].level;
  if (skills.combat.level < need) return `Requires Combat Lv ${need}`;
  if (!upgrades.ownedShield.includes(tier)) return `Forge the ${SHIELD_INFO[tier].label} first`;
  return null;
}
