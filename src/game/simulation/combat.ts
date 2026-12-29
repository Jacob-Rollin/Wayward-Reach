// Headless combat rules: timed guard/parry, melee and ranged damage formulas.
// No Three.js or gameplay state imports; Game calls these at runtime.

import { EQUIP_DEFS } from './equipment';
import { GEAR_TIERS } from './skills';
import { UNARMED_DAMAGE } from './party';
import {
  HIDE_ARMOR_REDUCTION,
  PRAYER_BUFF_MULT,
  STRENGTH_POTION_MULT,
  type InventoryKey,
} from './inventory';
import { SHIELD_INFO } from './loadout';
import type { GearTier, ShieldTier } from './types';

export const BLOCK_BASE_WINDOW = 0.22;
export const BLOCK_COOLDOWN = 1.2;
/** Speed multipliers while an upper-body action is active; none of them stop movement. */
export const GUARD_MOVE_FACTOR = 0.75;
export const ATTACK_MOVE_FACTOR = 1;
export const INTERACT_MOVE_FACTOR = 1;
export const GUARD_INVULN = 0.7;

/** Timed parry window for the equipped shield. */
export function parryWindowFor(shield: ShieldTier): number {
  return BLOCK_BASE_WINDOW + SHIELD_INFO[shield].parryBonus;
}

/** Damage multiplier removed while guarding with the equipped shield. */
export function guardReductionFor(shield: ShieldTier): number {
  return SHIELD_INFO[shield].guardReduction;
}

export function isParryReady(blockPressClock: number, shield: ShieldTier): boolean {
  return blockPressClock >= 0 && blockPressClock <= parryWindowFor(shield);
}

export function isGuarding(guardHeld: boolean, blockCooldown: number, downed: boolean): boolean {
  return guardHeld && blockCooldown <= 0 && !downed;
}

/** Base melee attack from the equipped main hand or legacy sword tier. */
export function meleeBaseDamage(mainhand: InventoryKey | null, swordTier: GearTier): number {
  const meleeDef = mainhand ? EQUIP_DEFS[mainhand] : undefined;
  if (meleeDef && meleeDef.weaponStyle !== 'bow' && !meleeDef.bowKind) {
    return meleeDef.attack > 0 ? meleeDef.attack : UNARMED_DAMAGE;
  }
  if (!mainhand && swordTier !== 'none') return GEAR_TIERS[swordTier].swordDamage;
  return UNARMED_DAMAGE;
}

/** Final melee damage with critical, Strength potion and Prayer buffs. */
export function finalMeleeDamage(
  baseDamage: number,
  critical: boolean,
  strengthActive: boolean,
  prayerActive: boolean,
  surgeActive = false,
): number {
  const strengthMult = strengthActive ? STRENGTH_POTION_MULT : 1;
  const prayerMult = prayerActive ? PRAYER_BUFF_MULT : 1;
  const surgeMult = surgeActive ? 1.2 : 1;
  return Math.max(1, Math.round(baseDamage * (critical ? 2 : 1) * strengthMult * prayerMult * surgeMult));
}

/** Final arrow damage with arrow bonus, critical and Prayer buffs. */
export function finalRangedDamage(
  bowDamage: number,
  arrowBonus: number,
  critical: boolean,
  prayerActive: boolean,
  surgeActive = false,
): number {
  const prayerMult = prayerActive ? PRAYER_BUFF_MULT : 1;
  const surgeMult = surgeActive ? 1.2 : 1;
  return Math.max(1, Math.round((bowDamage + arrowBonus) * (critical ? 2 : 1) * prayerMult * surgeMult));
}

export interface IncomingDamageResult {
  damage: number;
  guarded: boolean;
  armor: boolean;
}

/** Applies timed guard reduction, then Monster-Hide Armor reduction. */
export function resolveIncomingDamage(
  amount: number,
  guarding: boolean,
  shield: ShieldTier,
  hideArmor: boolean,
): IncomingDamageResult {
  let damage = Math.max(1, Math.round(amount));
  if (guarding) {
    damage = Math.max(1, Math.round(amount * (1 - guardReductionFor(shield))));
  }
  let armorApplied = false;
  if (hideArmor) {
    damage = Math.max(1, Math.round(damage * (1 - HIDE_ARMOR_REDUCTION)));
    armorApplied = true;
  }
  return { damage, guarded: guarding, armor: armorApplied };
}
