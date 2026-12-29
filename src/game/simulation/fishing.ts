// RuneScape-style "fish anywhere in water": tools, water context and catch tables.
// No fixed fishing-spot nodes are used; the overworld Tiled water/dock tiles
// decide where a cast can land and which fish can be hooked.

import type { WornEquipment } from './equipment';
import type { InventoryKey, PartyInventory } from './inventory';
import { FISH_INFO } from './resources';
import type { FishKind } from './types';

export type FishingToolKind = 'rod' | 'net';
/** river = normal river/lake water tile, deep = water tile ringed by water, dock = wooden dock tile. */
export type FishingWaterKind = 'river' | 'dock' | 'deep';

export const FISHING_ROD_KEY: InventoryKey = 'fishingRod';
export const FISHING_NET_KEY: InventoryKey = 'fishingNet';
export const RARE_FISH_KEY: InventoryKey = 'deepRay';

/** Cast wait before the bobber splashes (seconds). */
export const FISHING_CAST_MIN = 2.0;
export const FISHING_CAST_MAX = 4.0;
/** Time the "!" splash window stays open for a bonus reel (seconds). */
export const FISHING_BITE_WINDOW = 1.8;
/** Extra wait before an ignored splash auto-reels a slower catch (seconds). */
export const FISHING_HANG_DELAY = 1.25;
/** Bonus Fishing XP multiplier for reeling during the splash window. */
export const FISHING_BONUS_XP_MULT = 1.5;
/** Max distance from the bobber before the line is reeled in. */
export const FISHING_REACH = 6.5;

export interface FishingCatch {
  key: InventoryKey;
  label: string;
  xp: number;
  level: number;
  color: number;
  rare: boolean;
}

/** Raw Shrimp / Trout / Salmon / Lobster / Swordfish come from the shared FISH_INFO table. */
function fishCatch(kind: FishKind): FishingCatch {
  const info = FISH_INFO[kind];
  return { key: info.item, label: info.name, xp: info.xp, level: info.level, color: info.color, rare: false };
}

/** Deep-water rare catch unlocked at Fishing Lv 22. */
export const RARE_FISH: FishingCatch = {
  key: RARE_FISH_KEY,
  label: 'Deepwater Ray',
  xp: 70,
  level: 22,
  color: 0x7ce8ff,
  rare: true,
};

/** The Fishing Rod or Net carried in the backpack (or worn gear). */
export function fishingTool(inventory: PartyInventory, worn?: WornEquipment | null): FishingToolKind | null {
  if (inventory[FISHING_ROD_KEY] > 0) return 'rod';
  if (inventory[FISHING_NET_KEY] > 0) return 'net';
  if (worn) {
    for (const key of Object.values(worn)) {
      if (key === FISHING_ROD_KEY) return 'rod';
      if (key === FISHING_NET_KEY) return 'net';
    }
  }
  return null;
}

/** True when the backpack holds a Fishing Rod or Net (or worn gear does). */
export function hasFishingTool(inventory: PartyInventory, worn?: WornEquipment | null): boolean {
  return fishingTool(inventory, worn) !== null;
}

/**
 * Rolls the caught fish for the current Fishing level and water kind:
 * Rivers: Lv 1 mixes Raw Trout (55%) and Raw Shrimp (45%); Raw Salmon unlocks
 * at Lv 10, Raw Lobster at Lv 20 and Raw Swordfish at Lv 30. Docks and deep
 * water use the same unlock thresholds plus the rare Deepwater Ray.
 */
export function rollFishingCatch(
  level: number,
  water: FishingWaterKind,
  random: () => number = Math.random,
): FishingCatch {
  const canSalmon = level >= FISH_INFO.salmon.level;
  const canLobster = level >= FISH_INFO.lobster.level;
  const canSwordfish = level >= FISH_INFO.swordfish.level;
  if (water === 'dock') {
    if (canSwordfish && random() < 0.1) return fishCatch('swordfish');
    if (canLobster && random() < 0.2) return fishCatch('lobster');
    if (canSalmon && random() < 0.3) return fishCatch('salmon');
    return random() < 0.55 ? fishCatch('trout') : fishCatch('shrimp');
  }
  if (water === 'deep') {
    if (canSwordfish && random() < 0.12) return fishCatch('swordfish');
    if (level >= RARE_FISH.level && random() < 0.12) return { ...RARE_FISH };
    if (canLobster && random() < 0.2) return fishCatch('lobster');
    if (canSalmon && random() < 0.3) return fishCatch('salmon');
    return random() < 0.55 ? fishCatch('trout') : fishCatch('shrimp');
  }
  // River: Fishing Lv 1 already catches Trout 55% / Shrimp 45%.
  if (canSwordfish && random() < 0.1) return fishCatch('swordfish');
  if (canLobster && random() < 0.14) return fishCatch('lobster');
  if (canSalmon && random() < 0.24) return fishCatch('salmon');
  return random() < 0.55 ? fishCatch('trout') : fishCatch('shrimp');
}
