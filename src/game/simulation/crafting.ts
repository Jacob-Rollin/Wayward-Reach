// Station recipe lookups, requirements, state and apply rules.
import { BACKPACK_SLOTS, INVENTORY_ITEMS, slotsForCount, type InventoryKey, type PartyInventory } from './inventory';
import type { PartyCounters, Upgrades } from './party';
import { findRecipe, recipesForStation, STATION_COPY, type RecipeStation, type StationRecipe } from './recipes';
import { BOW_INFO, SHIELD_INFO, bowEquipBlocked, shieldEquipBlocked } from './loadout';
import { GEAR_SLOT_SKILL, GEAR_TIERS, SKILL_LABELS, bowRank, gearName, gearTierRank, shieldRank } from './skills';
import type { BowKind, GearSlot, GearTier, ShieldTier, SkillsState } from './types';

/** Any raw fish item can satisfy the generic `rawFish` recipe ingredient. */
const RAW_FISH_FLEX_KEYS: InventoryKey[] = ['rawFish', 'shrimp', 'trout', 'salmon', 'lobster', 'swordfish'];

function flexibleStock(inventory: PartyInventory, key: InventoryKey): number {
  if (key === 'rawFish') {
    let total = 0;
    for (const raw of RAW_FISH_FLEX_KEYS) total += Math.max(0, inventory[raw] ?? 0);
    return total;
  }
  return Math.max(0, inventory[key] ?? 0);
}

/** Deducts a recipe cost, taking flexible raw-fish requirements from any fish stack. */
export function deductRecipeCost(cost: Partial<PartyInventory>, inventory: PartyInventory): void {
  for (const item of INVENTORY_ITEMS) {
    const amount = cost[item.key] ?? 0;
    if (amount <= 0) continue;
    if (item.key === 'rawFish') {
      let left = amount;
      for (const raw of RAW_FISH_FLEX_KEYS) {
        if (left <= 0) break;
        const take = Math.min(left, Math.max(0, inventory[raw] ?? 0));
        if (take > 0) {
          inventory[raw] -= take;
          left -= take;
        }
      }
    } else {
      inventory[item.key] -= amount;
    }
  }
}

export function recipeFitsBackpack(recipe: StationRecipe, inventory: PartyInventory): boolean {
  if (!recipe.gain) return true;
  const after = { ...inventory };
  deductRecipeCost(recipe.cost, after);
  let used = 0;
  for (const item of INVENTORY_ITEMS) {
    const next = after[item.key] + (recipe.gain[item.key] ?? 0);
    used += slotsForCount(item.key, next);
  }
  return used <= BACKPACK_SLOTS;
}

export function canAfford(cost: Partial<PartyInventory>, inventory: PartyInventory): boolean {
  return INVENTORY_ITEMS.every((item) => {
    const amount = cost[item.key] ?? 0;
    if (amount <= 0) return true;
    return flexibleStock(inventory, item.key) >= amount;
  });
}

export function costLabel(cost: Partial<PartyInventory>): string {
  const parts: string[] = [];
  for (const item of INVENTORY_ITEMS) {
    const amount = cost[item.key];
    if (amount) parts.push(`${amount} ${item.label}`);
  }
  return parts.join(' · ');
}

export function gainLabel(gain: Partial<PartyInventory> | undefined): string {
  if (!gain) return '';
  const parts: string[] = [];
  for (const item of INVENTORY_ITEMS) {
    const amount = gain[item.key];
    if (amount) parts.push(`${amount} ${item.label}`);
  }
  return parts.join(' · ');
}

export interface RecipeState {
  owned: boolean;
  equipped: boolean;
  ready: boolean;
  actionLabel: string;
  reason: string;
  levelLocked: boolean;
}

export function gearEquipBlocked(
  slot: GearSlot,
  tier: GearTier,
  skills: SkillsState,
  upgrades: Upgrades,
): string | null {
  if (tier === 'none') return null;
  const skill = GEAR_SLOT_SKILL[slot];
  const need = GEAR_TIERS[tier].level;
  if (skills[skill].level < need) {
    return `Requires ${SKILL_LABELS[skill]} Lv ${need}`;
  }
  if (!upgrades.owned[slot].includes(tier)) {
    return `Forge ${gearName(slot, tier)} first`;
  }
  return null;
}

function ownedEquipState(
  owned: boolean,
  equipped: boolean,
  blocked: string | null,
  actionLabel: string,
  reasonIfNew: string,
  levelLocked: boolean,
): RecipeState | null {
  if (equipped) {
    return { owned: true, equipped: true, ready: false, actionLabel: 'Equipped', reason: 'Equipped', levelLocked: false };
  }
  if (owned) {
    return {
      owned: true,
      equipped: false,
      ready: !blocked,
      actionLabel: 'Equip',
      reason: blocked ?? 'Owned · press Equip',
      levelLocked: Boolean(blocked),
    };
  }
  if (blocked) {
    return { owned: false, equipped: false, ready: false, actionLabel, reason: blocked, levelLocked };
  }
  return null;
}

export function recipeState(
  recipe: StationRecipe,
  skills: SkillsState,
  inventory: PartyInventory,
  upgrades: Upgrades,
): RecipeState {
  if (recipe.gear) {
    const { slot, tier } = recipe.gear;
    const skill = GEAR_SLOT_SKILL[slot];
    const need = GEAR_TIERS[tier].level;
    const owned = upgrades.owned[slot].includes(tier);
    const equipped = upgrades[slot] === tier;
    if (!owned && skills[skill].level < need) {
      return {
        owned: false,
        equipped: false,
        ready: false,
        actionLabel: recipe.actionLabel,
        reason: `Requires ${SKILL_LABELS[skill]} Lv ${need}`,
        levelLocked: true,
      };
    }
    const ownedState = ownedEquipState(owned, equipped, owned ? gearEquipBlocked(slot, tier, skills, upgrades) : null, recipe.actionLabel, '', false);
    if (ownedState) return ownedState;
    if (!canAfford(recipe.cost, inventory)) {
      return { owned: false, equipped: false, ready: false, actionLabel: recipe.actionLabel, reason: 'Need more materials', levelLocked: false };
    }
    return { owned: false, equipped: false, ready: true, actionLabel: recipe.actionLabel, reason: 'Ready to forge', levelLocked: false };
  }

  if (recipe.bow) {
    const tier = recipe.bow;
    const need = BOW_INFO[tier].level;
    const owned = upgrades.ownedBow.includes(tier);
    const equipped = upgrades.bow === tier;
    if (!owned && skills.combat.level < need) {
      return { owned: false, equipped: false, ready: false, actionLabel: recipe.actionLabel, reason: `Requires Combat Lv ${need}`, levelLocked: true };
    }
    const ownedState = ownedEquipState(owned, equipped, owned ? bowEquipBlocked(tier, skills, upgrades) : null, recipe.actionLabel, '', false);
    if (ownedState) return ownedState;
    if (!canAfford(recipe.cost, inventory)) {
      return { owned: false, equipped: false, ready: false, actionLabel: recipe.actionLabel, reason: 'Need more materials', levelLocked: false };
    }
    return { owned: false, equipped: false, ready: true, actionLabel: recipe.actionLabel, reason: 'Ready to fletch', levelLocked: false };
  }

  if (recipe.shield) {
    const tier = recipe.shield;
    const need = SHIELD_INFO[tier].level;
    const owned = upgrades.ownedShield.includes(tier);
    const equipped = upgrades.shield === tier;
    if (!owned && skills.combat.level < need) {
      return { owned: false, equipped: false, ready: false, actionLabel: recipe.actionLabel, reason: `Requires Combat Lv ${need}`, levelLocked: true };
    }
    const ownedState = ownedEquipState(owned, equipped, owned ? shieldEquipBlocked(tier, skills, upgrades) : null, recipe.actionLabel, '', false);
    if (ownedState) return ownedState;
    if (!canAfford(recipe.cost, inventory)) {
      return { owned: false, equipped: false, ready: false, actionLabel: recipe.actionLabel, reason: 'Need more materials', levelLocked: false };
    }
    return { owned: false, equipped: false, ready: true, actionLabel: recipe.actionLabel, reason: 'Ready to forge', levelLocked: false };
  }

  if (recipe.levelReq && skills[recipe.levelReq.skill].level < recipe.levelReq.level) {
    return {
      owned: false,
      equipped: false,
      ready: false,
      actionLabel: recipe.actionLabel,
      reason: `Requires ${SKILL_LABELS[recipe.levelReq.skill]} Lv ${recipe.levelReq.level}`,
      levelLocked: true,
    };
  }
  const ready = canAfford(recipe.cost, inventory);
  const craftStation = recipe.station === 'anvil' || recipe.station === 'fletching';
  const readyText =
    recipe.station === 'furnace' || recipe.station === 'smelter'
      ? 'Ready to smelt'
      : recipe.station === 'hearth' || recipe.station === 'campfire'
        ? 'Ready to cook'
        : craftStation
          ? 'Ready to craft'
          : recipe.station === 'quartermaster'
            ? 'Ready to claim'
            : 'Ready to trade';
  const needText =
    recipe.station === 'furnace' || recipe.station === 'smelter'
      ? 'Need more ore'
      : recipe.station === 'hearth' || recipe.station === 'campfire'
        ? 'Need more ingredients'
        : craftStation
          ? 'Need more materials'
          : 'Need more goods';
  return {
    owned: false,
    equipped: false,
    ready,
    actionLabel: recipe.actionLabel,
    reason: ready ? readyText : needText,
    levelLocked: false,
  };
}

export interface StationApplyResult {
  ok: boolean;
  reason?: string;
  ownedEquip?: boolean;
  name: string;
  station: RecipeStation;
  equippedTier?: GearTier;
  equippedSlot?: GearSlot;
  equippedBow?: BowKind;
  equippedShield?: ShieldTier;
}

/**
 * Applies a station recipe. When `skipLevel` is true (host handling a remote
 * client's action) the level gate is skipped, because the client checked its
 * own skill levels before sending the action.
 */
export function applyStationRecipe(
  recipe: StationRecipe,
  inventory: PartyInventory,
  upgrades: Upgrades,
  counters: PartyCounters,
  skills: SkillsState | null,
  skipLevel = false,
): StationApplyResult {
  if (recipe.gear) {
    const { slot, tier } = recipe.gear;
    if (upgrades.owned[slot].includes(tier)) return { ok: false, name: recipe.name, station: recipe.station };
    if (!skipLevel && skills) {
      const skill = GEAR_SLOT_SKILL[slot];
      if (skills[skill].level < GEAR_TIERS[tier].level) {
        return { ok: false, name: recipe.name, station: recipe.station };
      }
    }
    if (!canAfford(recipe.cost, inventory)) return { ok: false, name: recipe.name, station: recipe.station };
    deductRecipeCost(recipe.cost, inventory);
    upgrades.owned[slot].push(tier);
    upgrades.owned[slot].sort((a, b) => gearTierRank(a) - gearTierRank(b));
    let equippedTier: GearTier | undefined;
    if (gearTierRank(tier) > gearTierRank(upgrades[slot])) {
      upgrades[slot] = tier;
      equippedTier = tier;
    }
    return {
      ok: true,
      name: recipe.name,
      station: recipe.station,
      equippedSlot: slot,
      equippedTier,
    };
  }

  if (recipe.bow) {
    const tier = recipe.bow;
    if (upgrades.ownedBow.includes(tier)) return { ok: false, name: recipe.name, station: recipe.station };
    if (!skipLevel && skills && skills.combat.level < BOW_INFO[tier].level) {
      return { ok: false, name: recipe.name, station: recipe.station };
    }
    if (!canAfford(recipe.cost, inventory)) return { ok: false, name: recipe.name, station: recipe.station };
    deductRecipeCost(recipe.cost, inventory);
    upgrades.ownedBow.push(tier);
    upgrades.ownedBow.sort((a, b) => bowRank(a) - bowRank(b));
    let equippedBow: BowKind | undefined;
    if (bowRank(tier) > bowRank(upgrades.bow)) {
      upgrades.bow = tier;
      equippedBow = tier;
    }
    return { ok: true, name: recipe.name, station: recipe.station, equippedBow };
  }

  if (recipe.shield) {
    const tier = recipe.shield;
    if (upgrades.ownedShield.includes(tier)) return { ok: false, name: recipe.name, station: recipe.station };
    if (!skipLevel && skills && skills.combat.level < SHIELD_INFO[tier].level) {
      return { ok: false, name: recipe.name, station: recipe.station };
    }
    if (!canAfford(recipe.cost, inventory)) return { ok: false, name: recipe.name, station: recipe.station };
    deductRecipeCost(recipe.cost, inventory);
    upgrades.ownedShield.push(tier);
    upgrades.ownedShield.sort((a, b) => shieldRank(a) - shieldRank(b));
    let equippedShield: ShieldTier | undefined;
    if (shieldRank(tier) > shieldRank(upgrades.shield)) {
      upgrades.shield = tier;
      equippedShield = tier;
    }
    return { ok: true, name: recipe.name, station: recipe.station, equippedShield };
  }

  if (!skipLevel && skills && recipe.levelReq && skills[recipe.levelReq.skill].level < recipe.levelReq.level) {
    return { ok: false, name: recipe.name, station: recipe.station, reason: `Requires ${SKILL_LABELS[recipe.levelReq.skill]} Lv ${recipe.levelReq.level}` };
  }
  if (!canAfford(recipe.cost, inventory)) return { ok: false, name: recipe.name, station: recipe.station, reason: 'Need more materials' };
  if (!recipeFitsBackpack(recipe, inventory)) return { ok: false, name: recipe.name, station: recipe.station, reason: 'Backpack full (28 slots)' };
  deductRecipeCost(recipe.cost, inventory);
  if (recipe.gain) {
    for (const item of INVENTORY_ITEMS) {
      inventory[item.key] += recipe.gain[item.key] ?? 0;
    }
  }
  if (recipe.station === 'furnace' || recipe.station === 'smelter') {
    counters.bars += recipe.gain?.bronzeBar ?? 0;
    counters.bars += (recipe.gain?.ironBar ?? 0) + (recipe.gain?.steelBar ?? 0) + (recipe.gain?.mithrilBar ?? 0) + (recipe.gain?.titaniumBar ?? 0) + (recipe.gain?.runiteBar ?? 0);
    if (counters.bars === 0) counters.bars += 1;
  }
  if (recipe.station === 'hearth' || recipe.station === 'campfire') counters.cooked += 1;
  return { ok: true, name: recipe.name, station: recipe.station };
}
