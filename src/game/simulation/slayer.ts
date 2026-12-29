// Enemy loot rolls, Slayer tasks and bounty milestones.

import type { InventoryKey } from './inventory';
import type { SlayerEnemy } from './types';

export interface LootDrop {
  key: InventoryKey;
  amount: number;
}

/** Guaranteed Bones plus one weighted roll of coins, hide or raw food. */
export function rollEnemyLoot(kind: SlayerEnemy): LootDrop[] {
  if (kind === 'cyberHound' || kind === 'shieldBot' || kind === 'assaultMech' || kind === 'eliteAssaultMech' || kind === 'scoutDrone' || kind === 'dormantMech' || kind === 'laserDrone' || kind === 'defenseTurret') {
    const drops: LootDrop[] = [];
    if (kind === 'cyberHound') drops.push({ key: 'scrap', amount: 1 }, { key: 'copperCoil', amount: Math.random() < 0.55 ? 1 : 0 });
    else if (kind === 'laserDrone') drops.push({ key: 'scrap', amount: 1 }, { key: 'circuitBoard', amount: Math.random() < 0.5 ? 1 : 0 }, { key: 'gear', amount: Math.random() < 0.3 ? 1 : 0 });
    else if (kind === 'defenseTurret') drops.push({ key: 'scrap', amount: 2 }, { key: 'copperCoil', amount: Math.random() < 0.45 ? 1 : 0 });
    else if (kind === 'shieldBot') drops.push({ key: 'aetherShard', amount: 1 }, { key: 'scrap', amount: 1 });
    else if (kind === 'assaultMech') drops.push({ key: 'scrap', amount: 2 }, { key: 'copperCoil', amount: 1 }, { key: 'aetherShard', amount: Math.random() < 0.5 ? 1 : 0 });
    else if (kind === 'eliteAssaultMech') drops.push({ key: 'scrap', amount: 3 }, { key: 'copperCoil', amount: 2 }, { key: 'aetherShard', amount: 1 }, { key: 'overclockedCore', amount: Math.random() < 0.35 ? 1 : 0 });
    else if (kind === 'scoutDrone') drops.push({ key: 'scrap', amount: 1 });
    else drops.push({ key: 'copperCoil', amount: 1 });
    // Robot World consumables and drone/shield upgrade cells.
    if (kind === 'cyberHound') drops.push({ key: 'nanoRepairGel', amount: Math.random() < 0.4 ? 1 : 0 }, { key: 'plasmaCells', amount: Math.random() < 0.25 ? 1 : 0 });
    else if (kind === 'shieldBot') drops.push({ key: 'nanoRepairGel', amount: Math.random() < 0.3 ? 1 : 0 }, { key: 'plasmaCells', amount: Math.random() < 0.5 ? 1 : 0 });
    else if (kind === 'assaultMech') drops.push({ key: 'nanoRepairGel', amount: Math.random() < 0.5 ? 1 : 0 }, { key: 'plasmaCells', amount: Math.random() < 0.7 ? 1 : 0 });
    else if (kind === 'eliteAssaultMech') drops.push({ key: 'nanoRepairGel', amount: 1 }, { key: 'plasmaCells', amount: 1 + (Math.random() < 0.5 ? 1 : 0) });
    return drops.filter((drop) => drop.amount > 0);
  }
  const drops: LootDrop[] = [{ key: 'bones', amount: 1 }];
  // Foraging ingredients and skilling reagents in the regular enemy tables.
  if (kind === 'spider' && Math.random() < 0.6) drops.push({ key: 'thickSpiderSilk', amount: 1 + (Math.random() < 0.25 ? 1 : 0) });
  if (kind === 'rockCrab' && Math.random() < 0.6) drops.push({ key: 'crushedShellPowder', amount: 1 + (Math.random() < 0.2 ? 1 : 0) });
  if (kind === 'skeleton' || kind === 'darkKnight') {
    if (Math.random() < (kind === 'darkKnight' ? 0.7 : 0.45)) drops.push({ key: 'cursedDust', amount: 1 });
  }
  if (kind === 'goblinScout' || kind === 'goblinBrute') {
    if (Math.random() < 0.35) drops.push({ key: Math.random() < 0.5 ? 'sunleaf' : 'redberries', amount: 1 });
  }
  if (kind === 'goblinBrute' && Math.random() < 0.25) drops.push({ key: 'ironbarkMoss', amount: 1 });
  if ((kind === 'darkKnight' || kind === 'goblinBrute') && Math.random() < 0.18) drops.push({ key: 'glowberry', amount: 1 });
  const roll = Math.random() * 100;
  const tier = kind === 'darkKnight' ? 4 : kind === 'goblinBrute' || kind === 'skeleton' ? 3 : 2;
  if (roll < 50) {
    const base = kind === 'darkKnight' ? 18 : kind === 'goblinBrute' || kind === 'skeleton' ? 10 : 5;
    drops.push({ key: 'coins', amount: base + Math.floor(Math.random() * 6) + tier });
  } else if (roll < 75) {
    const amount = kind === 'darkKnight' || kind === 'goblinBrute' || kind === 'skeleton' ? 1 : Math.random() < 0.45 ? 1 : 0;
    drops.push(amount > 0 ? { key: 'hide', amount } : { key: 'coins', amount: 4 + tier });
  } else {
    const rawFish = kind === 'rockCrab' || kind === 'spider' || kind === 'skeleton';
    drops.push({ key: rawFish ? 'rawFish' : 'rawMeat', amount: 1 });
  }
  return drops;
}

// ---------------------------------------------------------------------------
// Slayer tasks
// ---------------------------------------------------------------------------

export interface SlayerTask {
  id: string;
  enemy: SlayerEnemy;
  enemyName: string;
  count: number;
  coins: number;
  xp: number;
  description: string;
}

export const SLAYER_TASKS: SlayerTask[] = [
  { id: 'spiders', enemy: 'spider', enemyName: 'Giant Spider', count: 3, coins: 60, xp: 70, description: 'Cull Giant Spiders in Whispering Woods.' },
  { id: 'skeletons', enemy: 'skeleton', enemyName: 'Skeleton', count: 3, coins: 90, xp: 110, description: 'Put Skeletons in Murkwater Fen to rest.' },
  { id: 'darkKnights', enemy: 'darkKnight', enemyName: 'Dark Knight', count: 2, coins: 150, xp: 180, description: 'Defeat Dark Knights on the Scorched Summit.' },
];

// ---------------------------------------------------------------------------
// Bounty board milestones
// ---------------------------------------------------------------------------

export interface MilestoneDef {
  id: string;
  label: string;
  description: string;
  metric: 'logs' | 'ores' | 'bars' | 'cooked' | 'bosses';
  target: number;
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'logs', label: 'Timber Run', description: 'Gather 10 logs for the village', metric: 'logs', target: 10 },
  { id: 'ores', label: 'Ore Haul', description: 'Mine 10 ores from Emberwood rocks', metric: 'ores', target: 10 },
  { id: 'bars', label: 'Smelted Stock', description: 'Smelt 8 bars at a furnace or smeltery', metric: 'bars', target: 8 },
  { id: 'cooked', label: 'Hearth Feast', description: 'Cook 5 meals at a hearth or campfire', metric: 'cooked', target: 5 },
  { id: 'bosses', label: 'World Champion', description: 'Defeat all 8 region bosses', metric: 'bosses', target: 8 },
];
