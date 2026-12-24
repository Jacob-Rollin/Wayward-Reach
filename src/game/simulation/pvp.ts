// Wilderness PvP rules: area check, damage clamp and death loot drop.

import { WILDERNESS_CENTER, WILDERNESS_RADIUS } from '../config';
import { clamp } from '../math';
import type { PartyInventory } from './inventory';

/** True when a position lies inside the Wilderness PvP zone. */
export function isInWilderness(x: number, z: number): boolean {
  return Math.hypot(x - WILDERNESS_CENTER.x, z - WILDERNESS_CENTER.z) <= WILDERNESS_RADIUS;
}

/** PvP hits are allowed only when both players stand in the Wilderness. */
export function canPvpHit(attackerX: number, attackerZ: number, targetX: number, targetZ: number): boolean {
  return isInWilderness(attackerX, attackerZ) && isInWilderness(targetX, targetZ);
}

/** PvP damage is clamped to 1..80 per hit. */
export function clampPvpHitDamage(damage: number): number {
  return clamp(Math.floor(damage), 1, 80);
}

export interface PvpLootDrop {
  logs: number;
  ores: number;
  coins: number;
}

/** Drops half of the victim's logs, ores and coins on a Wilderness death. */
export function dropHalfPvpLoot(inventory: PartyInventory): PvpLootDrop {
  const logKeys = ['wood', 'oak', 'willow', 'yew', 'magic'] as const;
  const oreKeys = ['copper', 'tin', 'iron', 'mithril', 'runite'] as const;
  let logs = 0;
  let ores = 0;
  let coins = 0;
  for (const key of logKeys) {
    const drop = Math.floor(inventory[key] / 2);
    if (drop > 0) {
      inventory[key] -= drop;
      logs += drop;
    }
  }
  for (const key of oreKeys) {
    const drop = Math.floor(inventory[key] / 2);
    if (drop > 0) {
      inventory[key] -= drop;
      ores += drop;
    }
  }
  const coinDrop = Math.floor(inventory.coins / 2);
  if (coinDrop > 0) {
    inventory.coins -= coinDrop;
    coins = coinDrop;
  }
  return { logs, ores, coins };
}
