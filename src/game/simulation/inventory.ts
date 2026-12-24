// Inventory, backpack limits, consumables, food and item lookups.

import type { FoodKind } from './types';

export interface PartyInventory {
  // Logs
  wood: number;
  oak: number;
  willow: number;
  yew: number;
  magic: number;
  // Ores and smithing flux
  copper: number;
  tin: number;
  iron: number;
  mithril: number;
  runite: number;
  flux: number;
  // Bars
  bronzeBar: number;
  ironBar: number;
  steelBar: number;
  mithrilBar: number;
  runiteBar: number;
  // Food
  rawFish: number;
  rawMeat: number;
  rations: number;
  cookedFish: number;
  cookedMeat: number;
  heartyRation: number;
  shrimp: number;
  trout: number;
  lobster: number;
  cookedShrimp: number;
  cookedTrout: number;
  cookedLobster: number;
  roastShrimp: number;
  roastTrout: number;
  roastLobster: number;
  rawBeef: number;
  rawChicken: number;
  cookedBeef: number;
  cookedChicken: number;
  // Loot, ammo, armor, potions
  bones: number;
  hide: number;
  cowhide: number;
  feathers: number;
  arrows: number;
  hideArmor: number;
  speedPotion: number;
  strengthPotion: number;
  // Weapons and tools
  woodenSword: number;
  bronzeDagger: number;
  bronzeSword: number;
  ironSword: number;
  steelSword: number;
  mithrilSword: number;
  bronzeHatchet: number;
  ironHatchet: number;
  steelHatchet: number;
  mithrilHatchet: number;
  bronzePickaxe: number;
  ironPickaxe: number;
  steelPickaxe: number;
  mithrilPickaxe: number;
  woodenBow: number;
  oakBow: number;
  willowBow: number;
  bronzeShield: number;
  ironShield: number;
  steelShield: number;
  mithrilShield: number;
  // Worn armor and capes
  bronzeHelmet: number;
  ironHelmet: number;
  steelHelmet: number;
  mithrilHelmet: number;
  bronzePlatebody: number;
  ironPlatebody: number;
  steelPlatebody: number;
  mithrilPlatebody: number;
  bronzePlatelegs: number;
  ironPlatelegs: number;
  steelPlatelegs: number;
  mithrilPlatelegs: number;
  leatherBody: number;
  leatherLegs: number;
  hardLeatherBody: number;
  hardLeatherLegs: number;
  dragonhideBody: number;
  dragonhideLegs: number;
  capeRed: number;
  capeBlue: number;
  capeForest: number;
  capeGold: number;
  // Currency
  coins: number;
}

export type InventoryKey = keyof PartyInventory;

export interface InventoryItemDef {
  key: InventoryKey;
  label: string;
  short: string;
  color: string;
  group: 'logs' | 'ores' | 'smithing' | 'food' | 'coins' | 'craft' | 'potions' | 'gear';
}

export const INVENTORY_ITEMS: InventoryItemDef[] = [
  { key: 'wood', label: 'Normal Log', short: 'Normal', color: '#d9bb84', group: 'logs' },
  { key: 'oak', label: 'Oak Log', short: 'Oak', color: '#b58c58', group: 'logs' },
  { key: 'willow', label: 'Willow Log', short: 'Willow', color: '#b8c98a', group: 'logs' },
  { key: 'yew', label: 'Yew Log', short: 'Yew', color: '#6f8f5a', group: 'logs' },
  { key: 'magic', label: 'Magic Log', short: 'Magic', color: '#8ef0e6', group: 'logs' },
  { key: 'copper', label: 'Copper Ore', short: 'Copper', color: '#f2a45a', group: 'ores' },
  { key: 'tin', label: 'Tin Ore', short: 'Tin', color: '#d7dde3', group: 'ores' },
  { key: 'iron', label: 'Iron Ore', short: 'Iron', color: '#a9c2d6', group: 'ores' },
  { key: 'mithril', label: 'Mithril Ore', short: 'Mithril', color: '#63e5dc', group: 'ores' },
  { key: 'runite', label: 'Runite Ore', short: 'Runite', color: '#ff8a6b', group: 'ores' },
  { key: 'flux', label: 'Smithing Flux', short: 'Flux', color: '#ff9d5c', group: 'smithing' },
  { key: 'bronzeBar', label: 'Bronze Bar', short: 'Bronze Bar', color: '#c9854f', group: 'smithing' },
  { key: 'ironBar', label: 'Iron Bar', short: 'Iron Bar', color: '#b8c3ce', group: 'smithing' },
  { key: 'steelBar', label: 'Steel Bar', short: 'Steel Bar', color: '#e4edf4', group: 'smithing' },
  { key: 'mithrilBar', label: 'Mithril Bar', short: 'Mithril Bar', color: '#7df3e6', group: 'smithing' },
  { key: 'runiteBar', label: 'Runite Bar', short: 'Runite Bar', color: '#ff9d7a', group: 'smithing' },
  { key: 'rawFish', label: 'Raw Fish', short: 'Raw Fish', color: '#8fb7d6', group: 'food' },
  { key: 'rawMeat', label: 'Raw Meat', short: 'Raw Meat', color: '#d97f7f', group: 'food' },
  { key: 'rawBeef', label: 'Raw Beef', short: 'Raw Beef', color: '#d96464', group: 'food' },
  { key: 'rawChicken', label: 'Raw Chicken', short: 'Raw Chicken', color: '#f0c9a4', group: 'food' },
  { key: 'shrimp', label: 'Raw Shrimp', short: 'Shrimp', color: '#f2b7a0', group: 'food' },
  { key: 'trout', label: 'Raw Trout', short: 'Trout', color: '#9fc4c9', group: 'food' },
  { key: 'lobster', label: 'Raw Lobster', short: 'Lobster', color: '#e0604a', group: 'food' },
  { key: 'rations', label: 'Ration', short: 'Rations', color: '#ff7d6b', group: 'food' },
  { key: 'cookedFish', label: 'Cooked Fish', short: 'Cooked Fish', color: '#f3b46f', group: 'food' },
  { key: 'cookedMeat', label: 'Cooked Meat', short: 'Cooked Meat', color: '#c96f4c', group: 'food' },
  { key: 'heartyRation', label: 'Hearty Meal', short: 'Hearty Meal', color: '#ffd36e', group: 'food' },
  { key: 'cookedShrimp', label: 'Cooked Shrimp', short: 'Cooked Shrimp', color: '#ffb38c', group: 'food' },
  { key: 'cookedTrout', label: 'Cooked Trout', short: 'Cooked Trout', color: '#f0c98e', group: 'food' },
  { key: 'cookedLobster', label: 'Cooked Lobster', short: 'Cooked Lobster', color: '#ff7a5c', group: 'food' },
  { key: 'roastShrimp', label: 'Tavern Roast Shrimp', short: 'Roast Shrimp', color: '#ffc49e', group: 'food' },
  { key: 'roastTrout', label: 'Tavern Roast Trout', short: 'Roast Trout', color: '#f5d79b', group: 'food' },
  { key: 'roastLobster', label: 'Tavern Roast Lobster', short: 'Roast Lobster', color: '#ff8a63', group: 'food' },
  { key: 'cookedBeef', label: 'Cooked Beef', short: 'Cooked Beef', color: '#b8603d', group: 'food' },
  { key: 'cookedChicken', label: 'Cooked Chicken', short: 'Cooked Chicken', color: '#e0ad6b', group: 'food' },
  { key: 'bones', label: 'Bones', short: 'Bones', color: '#ece4cf', group: 'craft' },
  { key: 'hide', label: 'Monster Hide', short: 'Hide', color: '#a57a58', group: 'craft' },
  { key: 'cowhide', label: 'Cowhide', short: 'Cowhide', color: '#c49a6c', group: 'craft' },
  { key: 'feathers', label: 'Feathers', short: 'Feathers', color: '#f2efe4', group: 'craft' },
  { key: 'arrows', label: 'Arrows', short: 'Arrows', color: '#d9c79d', group: 'craft' },
  { key: 'hideArmor', label: 'Monster-Hide Armor', short: 'Hide Armor', color: '#8e623f', group: 'craft' },
  { key: 'speedPotion', label: 'Speed Potion', short: 'Speed Pot', color: '#7ce8f2', group: 'potions' },
  { key: 'strengthPotion', label: 'Strength Potion', short: 'Str Pot', color: '#ff8760', group: 'potions' },
  // Weapons, tools, armor and capes (equippable gear)
  { key: 'woodenSword', label: 'Wooden Sword', short: 'Wood Sword', color: '#c49a62', group: 'gear' },
  { key: 'bronzeDagger', label: 'Bronze Dagger', short: 'Bronze Dagger', color: '#d99255', group: 'gear' },
  { key: 'bronzeSword', label: 'Bronze Sword', short: 'Bronze Sword', color: '#d99255', group: 'gear' },
  { key: 'ironSword', label: 'Iron Sword', short: 'Iron Sword', color: '#b9c4ce', group: 'gear' },
  { key: 'steelSword', label: 'Steel Sword', short: 'Steel Sword', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilSword', label: 'Mithril Sword', short: 'Mithril Sword', color: '#7df3e6', group: 'gear' },
  { key: 'bronzeHatchet', label: 'Bronze Hatchet', short: 'Bronze Hatchet', color: '#c9854f', group: 'gear' },
  { key: 'ironHatchet', label: 'Iron Hatchet', short: 'Iron Hatchet', color: '#b9c4ce', group: 'gear' },
  { key: 'steelHatchet', label: 'Steel Hatchet', short: 'Steel Hatchet', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilHatchet', label: 'Mithril Hatchet', short: 'Mithril Hatchet', color: '#7df3e6', group: 'gear' },
  { key: 'bronzePickaxe', label: 'Bronze Pickaxe', short: 'Bronze Pickaxe', color: '#c9854f', group: 'gear' },
  { key: 'ironPickaxe', label: 'Iron Pickaxe', short: 'Iron Pickaxe', color: '#b9c4ce', group: 'gear' },
  { key: 'steelPickaxe', label: 'Steel Pickaxe', short: 'Steel Pickaxe', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilPickaxe', label: 'Mithril Pickaxe', short: 'Mithril Pickaxe', color: '#7df3e6', group: 'gear' },
  { key: 'woodenBow', label: 'Wooden Bow', short: 'Wooden Bow', color: '#b98a52', group: 'gear' },
  { key: 'oakBow', label: 'Oak Bow', short: 'Oak Bow', color: '#9a6a3c', group: 'gear' },
  { key: 'willowBow', label: 'Willow Bow', short: 'Willow Bow', color: '#a9c68a', group: 'gear' },
  { key: 'bronzeShield', label: 'Bronze Shield', short: 'Bronze Shield', color: '#c9854f', group: 'gear' },
  { key: 'ironShield', label: 'Iron Shield', short: 'Iron Shield', color: '#9aa6b2', group: 'gear' },
  { key: 'steelShield', label: 'Steel Shield', short: 'Steel Shield', color: '#dde8f0', group: 'gear' },
  { key: 'mithrilShield', label: 'Mithril Shield', short: 'Mithril Shield', color: '#7df3e6', group: 'gear' },
  { key: 'bronzeHelmet', label: 'Bronze Helmet', short: 'Bronze Helm', color: '#c9854f', group: 'gear' },
  { key: 'ironHelmet', label: 'Iron Helmet', short: 'Iron Helm', color: '#b9c4ce', group: 'gear' },
  { key: 'steelHelmet', label: 'Steel Helmet', short: 'Steel Helm', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilHelmet', label: 'Mithril Helmet', short: 'Mithril Helm', color: '#7df3e6', group: 'gear' },
  { key: 'bronzePlatebody', label: 'Bronze Platebody', short: 'Bronze Plate', color: '#c9854f', group: 'gear' },
  { key: 'ironPlatebody', label: 'Iron Platebody', short: 'Iron Plate', color: '#b9c4ce', group: 'gear' },
  { key: 'steelPlatebody', label: 'Steel Platebody', short: 'Steel Plate', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilPlatebody', label: 'Mithril Platebody', short: 'Mithril Plate', color: '#7df3e6', group: 'gear' },
  { key: 'bronzePlatelegs', label: 'Bronze Platelegs', short: 'Bronze Legs', color: '#c9854f', group: 'gear' },
  { key: 'ironPlatelegs', label: 'Iron Platelegs', short: 'Iron Legs', color: '#b9c4ce', group: 'gear' },
  { key: 'steelPlatelegs', label: 'Steel Platelegs', short: 'Steel Legs', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilPlatelegs', label: 'Mithril Platelegs', short: 'Mithril Legs', color: '#7df3e6', group: 'gear' },
  { key: 'leatherBody', label: 'Leather Body', short: 'Leather Body', color: '#a9744a', group: 'gear' },
  { key: 'leatherLegs', label: 'Leather Legs', short: 'Leather Legs', color: '#a9744a', group: 'gear' },
  { key: 'hardLeatherBody', label: 'Hard Leather Body', short: 'Hard Body', color: '#7a5234', group: 'gear' },
  { key: 'hardLeatherLegs', label: 'Hard Leather Legs', short: 'Hard Legs', color: '#7a5234', group: 'gear' },
  { key: 'dragonhideBody', label: 'Dragonhide Body', short: 'Dragonhide Body', color: '#3f7a52', group: 'gear' },
  { key: 'dragonhideLegs', label: 'Dragonhide Legs', short: 'Dragonhide Legs', color: '#3f7a52', group: 'gear' },
  { key: 'capeRed', label: 'Red Cape', short: 'Red Cape', color: '#b63a32', group: 'gear' },
  { key: 'capeBlue', label: 'Blue Cape', short: 'Blue Cape', color: '#3b5fa8', group: 'gear' },
  { key: 'capeForest', label: 'Forest Cape', short: 'Forest Cape', color: '#2f7a4d', group: 'gear' },
  { key: 'capeGold', label: 'Gilded Cape', short: 'Gold Cape', color: '#c79a3a', group: 'gear' },
  { key: 'coins', label: 'Gold Coins', short: 'GP', color: '#ffd75e', group: 'coins' },
];

/** Any inventory key check shared by Game, Network and shop handlers. */
const INVENTORY_KEY_SET = new Set<string>(INVENTORY_ITEMS.map((item) => item.key));
export function isInventoryKey(value: unknown): value is InventoryKey {
  return typeof value === 'string' && INVENTORY_KEY_SET.has(value);
}

const ITEM_BY_KEY = new Map(INVENTORY_ITEMS.map((item) => [item.key, item] as const));

export const BACKPACK_SLOTS = 28;

export function backpackUsed(inventory: PartyInventory): number {
  let used = 0;
  for (const item of INVENTORY_ITEMS) {
    if (inventory[item.key] > 0) used += 1;
  }
  return used;
}

export function canAddInventory(inventory: PartyInventory, key: InventoryKey, amount: number): boolean {
  if (amount <= 0) return true;
  if (inventory[key] > 0) return true;
  return backpackUsed(inventory) < BACKPACK_SLOTS;
}

/** Adds items while enforcing the 28-slot backpack limit for new item stacks. */
export function addInventory(inventory: PartyInventory, key: InventoryKey, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (!canAddInventory(inventory, key, amount)) return 0;
  const add = Math.floor(amount);
  inventory[key] = Math.min(9999, inventory[key] + add);
  return add;
}

export const BONES_PRAYER_XP = 15;
export const PRAYER_BUFF_TIME = 30;
export const PRAYER_BUFF_MULT = 1.25;
export const POTION_TIME = 30;
export const SPEED_POTION_MULT = 1.35;
export const STRENGTH_POTION_MULT = 1.5;
export const HIDE_ARMOR_REDUCTION = 0.15;

export interface ActiveBuffs {
  prayer: number;
  strength: number;
  speed: number;
}

export const POTION_INFO: Record<'speedPotion' | 'strengthPotion', { label: string; description: string }> = {
  speedPotion: { label: 'Speed Potion', description: 'Drink: +35% movement speed for 30 seconds.' },
  strengthPotion: { label: 'Strength Potion', description: 'Drink: +50% melee damage for 30 seconds.' },
};
export const ITEM_USE_INFO: Record<string, string> = {
  bones: 'Tap to bury: +15 Prayer XP and a 25% combat damage buff for 30 seconds.',
  speedPotion: POTION_INFO.speedPotion.description,
  strengthPotion: POTION_INFO.strengthPotion.description,
  hideArmor: 'Carry to wear: reduces incoming damage by 15%.',
  cowhide: 'Craft into Leather Body or Leather Legs at the Ranger Shed (Fletching Bench).',
  feathers: 'Craft 15 Arrows with 1 Normal Log at the Fletching Bench.',
  arrows: 'Ammo: each bow shot uses 1 arrow for +2 damage.',
};

export function itemLabel(key: InventoryKey): string {
  return ITEM_BY_KEY.get(key)?.label ?? key;
}

export function itemDef(key: InventoryKey): InventoryItemDef {
  return ITEM_BY_KEY.get(key) ?? { key, label: key, short: key, color: '#fff', group: 'logs' };
}

export const RATION_HEAL = 40;

export const FOOD_HEAL: Record<FoodKind, number> = {
  rations: 40,
  cookedShrimp: 45,
  cookedFish: 55,
  cookedMeat: 70,
  cookedTrout: 75,
  heartyRation: 100,
  cookedLobster: 115,
  roastShrimp: 65,
  roastTrout: 95,
  roastLobster: 135,
  cookedBeef: 80,
  cookedChicken: 55,
};

export const FOOD_LABELS: Record<FoodKind, string> = {
  rations: 'Ration',
  cookedShrimp: 'Cooked Shrimp',
  cookedFish: 'Cooked Fish',
  cookedMeat: 'Cooked Meat',
  cookedTrout: 'Cooked Trout',
  heartyRation: 'Hearty Meal',
  cookedLobster: 'Cooked Lobster',
  roastShrimp: 'Tavern Roast Shrimp',
  roastTrout: 'Tavern Roast Trout',
  roastLobster: 'Tavern Roast Lobster',
  cookedBeef: 'Cooked Beef',
  cookedChicken: 'Cooked Chicken',
};

/** Best food first, so the quick-heal button always uses the strongest meal. */
export const FOOD_ORDER: FoodKind[] = [
  'roastLobster',
  'roastTrout',
  'roastShrimp',
  'cookedLobster',
  'cookedBeef',
  'heartyRation',
  'cookedChicken',
  'cookedTrout',
  'cookedMeat',
  'cookedFish',
  'cookedShrimp',
  'rations',
];

export function totalMeals(inventory: PartyInventory): number {
  return (
    inventory.rations +
    inventory.cookedFish +
    inventory.cookedMeat +
    inventory.heartyRation +
    inventory.cookedShrimp +
    inventory.cookedTrout +
    inventory.cookedLobster +
    inventory.roastShrimp +
    inventory.roastTrout +
    inventory.roastLobster +
    inventory.cookedBeef +
    inventory.cookedChicken
  );
}

export function bestFood(inventory: PartyInventory): FoodKind | null {
  for (const food of FOOD_ORDER) {
    if (inventory[food] > 0) return food;
  }
  return null;
}

export function defaultInventory(): PartyInventory {
  return {
    wood: 0,
    oak: 0,
    willow: 0,
    yew: 0,
    magic: 0,
    copper: 0,
    tin: 0,
    iron: 0,
    mithril: 0,
    runite: 0,
    flux: 0,
    bronzeBar: 0,
    ironBar: 0,
    steelBar: 0,
    mithrilBar: 0,
    runiteBar: 0,
    rawFish: 0,
    rawMeat: 0,
    rations: 0,
    cookedFish: 0,
    cookedMeat: 0,
    heartyRation: 0,
    shrimp: 0,
    trout: 0,
    lobster: 0,
    cookedShrimp: 0,
    cookedTrout: 0,
    cookedLobster: 0,
    roastShrimp: 0,
    roastTrout: 0,
    roastLobster: 0,
    rawBeef: 0,
    rawChicken: 0,
    cookedBeef: 0,
    cookedChicken: 0,
    bones: 0,
    hide: 0,
    cowhide: 0,
    feathers: 0,
    arrows: 0,
    hideArmor: 0,
    speedPotion: 0,
    strengthPotion: 0,
    woodenSword: 0,
    bronzeDagger: 0,
    bronzeSword: 0,
    ironSword: 0,
    steelSword: 0,
    mithrilSword: 0,
    bronzeHatchet: 0,
    ironHatchet: 0,
    steelHatchet: 0,
    mithrilHatchet: 0,
    bronzePickaxe: 0,
    ironPickaxe: 0,
    steelPickaxe: 0,
    mithrilPickaxe: 0,
    woodenBow: 0,
    oakBow: 0,
    willowBow: 0,
    bronzeShield: 0,
    ironShield: 0,
    steelShield: 0,
    mithrilShield: 0,
    bronzeHelmet: 0,
    ironHelmet: 0,
    steelHelmet: 0,
    mithrilHelmet: 0,
    bronzePlatebody: 0,
    ironPlatebody: 0,
    steelPlatebody: 0,
    mithrilPlatebody: 0,
    bronzePlatelegs: 0,
    ironPlatelegs: 0,
    steelPlatelegs: 0,
    mithrilPlatelegs: 0,
    leatherBody: 0,
    leatherLegs: 0,
    hardLeatherBody: 0,
    hardLeatherLegs: 0,
    dragonhideBody: 0,
    dragonhideLegs: 0,
    capeRed: 0,
    capeBlue: 0,
    capeForest: 0,
    capeGold: 0,
    coins: 0,
  };
}

/** Fresh hero kit: unarmed, 25 GP, and a Bronze Hatchet + Bronze Pickaxe in the backpack. */
export function starterInventory(): PartyInventory {
  const inventory = defaultInventory();
  inventory.bronzeHatchet = 1;
  inventory.bronzePickaxe = 1;
  inventory.coins = 25;
  return inventory;
}
