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
  cookedVenison: number;
  heartyRation: number;
  shrimp: number;
  trout: number;
  salmon: number;
  lobster: number;
  deepRay: number;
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
  shears: number;
  rawWool: number;
  ballOfWool: number;
  bowstring: number;
  rangerCloak: number;
  paddedLining: number;
  arrows: number;
  hideArmor: number;
  speedPotion: number;
  strengthPotion: number;
  scrap: number;
  copperCoil: number;
  coal: number;
  gear: number;
  circuitBoard: number;
  aetherShard: number;
  overchargedCapacitor: number;
  // Iron Lattice quest, resource and hybrid crafting items
  crackedAetherLens: number;
  ancientSchematic: number;
  stoneGolemCore: number;
  resonanceCapacitor: number;
  primaryIgnitionMatrix: number;
  riftBeacon: number;
  titanium: number;
  aetherCrystal: number;
  overclockedCore: number;
  plasmaCrystal: number;
  titaniumBar: number;
  swordfish: number;
  cookedSwordfish: number;
  plasmaBlade: number;
  deflectorShield: number;
  thrusterBoots: number;
  harvesterDrone: number;
  // Weapons and tools
  woodenSword: number;
  bronzeDagger: number;
  bronzeSword: number;
  ironSword: number;
  steelSword: number;
  mithrilSword: number;
  titaniumSword: number;
  bronzeHatchet: number;
  ironHatchet: number;
  steelHatchet: number;
  mithrilHatchet: number;
  titaniumHatchet: number;
  bronzePickaxe: number;
  ironPickaxe: number;
  steelPickaxe: number;
  mithrilPickaxe: number;
  titaniumPickaxe: number;
  fishingRod: number;
  fishingNet: number;
  woodenBow: number;
  oakBow: number;
  willowBow: number;
  bronzeShield: number;
  ironShield: number;
  steelShield: number;
  mithrilShield: number;
  titaniumShield: number;
  // Worn armor and capes
  bronzeHelmet: number;
  ironHelmet: number;
  steelHelmet: number;
  mithrilHelmet: number;
  titaniumHelmet: number;
  bronzePlatebody: number;
  ironPlatebody: number;
  steelPlatebody: number;
  mithrilPlatebody: number;
  titaniumPlatebody: number;
  bronzePlatelegs: number;
  ironPlatelegs: number;
  steelPlatelegs: number;
  mithrilPlatelegs: number;
  titaniumPlatelegs: number;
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
  capeMasteryWoodcutting: number;
  capeMasteryMining: number;
  capeMasteryFishing: number;
  capeMasteryCrafting: number;
  capeMasteryCombat: number;
  capeMasteryRanged: number;
  capeMasteryPrayer: number;
  capeMasterySmithing: number;
  capeMasteryCooking: number;
  capeRenown: number;
  capeHeroic: number;
  // Alchemy, cooking, foraging and boss crafting materials
  vialOfWater: number;
  sugar: number;
  wheatFlour: number;
  wheat: number;
  redberries: number;
  sunleaf: number;
  glowberry: number;
  sunberry: number;
  starberry: number;
  duskberry: number;
  frostberry: number;
  fallenStarShard: number;
  starlightAmulet: number;
  sturdyAnglersRod: number;
  dwarvenProspectorHelm: number;
  ironbarkMoss: number;
  firepepper: number;
  thickSpiderSilk: number;
  crushedShellPowder: number;
  cursedDust: number;
  nanoRepairGel: number;
  plasmaCells: number;
  livingHeartwood: number;
  warlordsWhetstone: number;
  runicGeode: number;
  necroticPhylactery: number;
  dragonfireScale: number;
  voidSigil: number;
  gyroStabilizer: number;
  singularityCore: number;
  metalScraps: number;
  aetherDust: number;
  reinforcedBowstrings: number;
  // Mining & travel supplies
  torches: number;
  hearthstoneRecall: number;
  // Alchemy potions and advanced cooking
  vitalityPotion: number;
  ironskinPotion: number;
  regenerationDraught: number;
  aetherSurgePotion: number;
  stoneskinElixir: number;
  lichLeechElixir: number;
  berryPie: number;
  herbFishStew: number;
  spicedHuntersRoast: number;
  // Signature and endgame gear
  entwoodLongbow: number;
  serratedCleaver: number;
  bulwarkTowerShield: number;
  dragonscalePlate: number;
  aetherRuniteSword: number;
  aetherRunitePlatebody: number;
  aetherRunitePlatelegs: number;
  aetherRuniteShield: number;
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
  /** Maximum amount carried in one stacked slot. */
  maxStack: number;
}

/** Lightweight currency, ammo and common drops stack to 9,999. */
const STACK_9999_KEYS = new Set<InventoryKey>(['coins', 'arrows', 'feathers', 'bones', 'scrap', 'metalScraps']);

/** Standardized per-slot stack limits: 9,999 lightweight, 250 resources, 10 consumables, 1 gear. */
export function stackLimitForItem(
  item: Pick<InventoryItemDef, 'key' | 'group'>,
): number {
  if (item.key === 'coins') return 99_999_999;
  if (STACK_9999_KEYS.has(item.key)) return 9999;
  if (item.group === 'gear' || item.key === 'hideArmor') return 1;
  if (item.group === 'food' || item.group === 'potions') return 10;
  return 250;
}

const INVENTORY_ITEM_BASE: Array<Omit<InventoryItemDef, 'maxStack'>> = [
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
  { key: 'salmon', label: 'Raw Salmon', short: 'Salmon', color: '#e58a7a', group: 'food' },
  { key: 'lobster', label: 'Raw Lobster', short: 'Lobster', color: '#e0604a', group: 'food' },
  { key: 'deepRay', label: 'Deepwater Ray', short: 'Deep Ray', color: '#7ce8ff', group: 'food' },
  { key: 'rations', label: 'Ration', short: 'Rations', color: '#ff7d6b', group: 'food' },
  { key: 'cookedFish', label: 'Cooked Fish', short: 'Cooked Fish', color: '#f3b46f', group: 'food' },
  { key: 'cookedMeat', label: 'Cooked Meat', short: 'Cooked Meat', color: '#c96f4c', group: 'food' },
  { key: 'cookedVenison', label: 'Cooked Venison', short: 'Venison', color: '#9c5a3c', group: 'food' },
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
  { key: 'shears', label: 'Shears', short: 'Shears', color: '#c9d2db', group: 'gear' },
  { key: 'rawWool', label: 'Raw Wool', short: 'Raw Wool', color: '#efe9dc', group: 'craft' },
  { key: 'ballOfWool', label: 'Ball of Wool', short: 'Wool Ball', color: '#f7f1e3', group: 'craft' },
  { key: 'bowstring', label: 'Bowstring', short: 'Bowstring', color: '#e6dcc0', group: 'craft' },
  { key: 'paddedLining', label: 'Padded Armor Lining', short: 'Padded Lining', color: '#d9c9a8', group: 'craft' },
  { key: 'arrows', label: 'Arrows', short: 'Arrows', color: '#d9c79d', group: 'craft' },
  { key: 'hideArmor', label: 'Monster-Hide Armor', short: 'Hide Armor', color: '#8e623f', group: 'craft' },
  { key: 'speedPotion', label: 'Speed Potion', short: 'Speed Pot', color: '#7ce8f2', group: 'potions' },
  { key: 'strengthPotion', label: 'Strength Potion', short: 'Str Pot', color: '#ff8760', group: 'potions' },
  // Robot World loot (Scrapyard hounds, Crystal Fields shield bots, Arc Warden)
  { key: 'scrap', label: 'Scrap', short: 'Scrap', color: '#a2a9b0', group: 'craft' },
  { key: 'copperCoil', label: 'Copper Coil', short: 'Copper Coil', color: '#d9823f', group: 'craft' },
  { key: 'coal', label: 'Coal', short: 'Coal', color: '#5d6570', group: 'ores' },
  { key: 'gear', label: 'Gear', short: 'Gear', color: '#b8c2cc', group: 'craft' },
  { key: 'circuitBoard', label: 'Circuit Board', short: 'Circuit Board', color: '#5fd1a0', group: 'craft' },
  { key: 'aetherShard', label: 'Aether Shard', short: 'Aether Shard', color: '#d7b3ff', group: 'craft' },
  { key: 'overchargedCapacitor', label: 'Overcharged Capacitor', short: 'Overcharged Cap', color: '#7df3ff', group: 'craft' },
  { key: 'swordfish', label: 'Raw Swordfish', short: 'Swordfish', color: '#a9ddff', group: 'food' },
  { key: 'cookedSwordfish', label: 'Cooked Swordfish', short: 'Cooked Swordfish', color: '#f2d08a', group: 'food' },
  { key: 'titanium', label: 'Titanium Ore', short: 'Titanium', color: '#c4d2df', group: 'ores' },
  { key: 'aetherCrystal', label: 'Aether Crystal', short: 'Aether', color: '#d7b3ff', group: 'ores' },
  { key: 'overclockedCore', label: 'Overclocked Core', short: 'Overclocked', color: '#ff935c', group: 'ores' },
  { key: 'plasmaCrystal', label: 'Plasma Crystal', short: 'Plasma Crystal', color: '#c08cff', group: 'ores' },
  { key: 'titaniumBar', label: 'Titanium Bar', short: 'Titanium Bar', color: '#dbe6f0', group: 'smithing' },
  { key: 'crackedAetherLens', label: 'Cracked Aether Lens', short: 'Aether Lens', color: '#8ef0e6', group: 'craft' },
  { key: 'ancientSchematic', label: 'Ancient Schematic', short: 'Schematic', color: '#e6cf9a', group: 'craft' },
  { key: 'stoneGolemCore', label: 'Stone Golem Core', short: 'Golem Core', color: '#d6a55c', group: 'craft' },
  { key: 'resonanceCapacitor', label: 'Resonance Capacitor', short: 'Resonance Cap', color: '#7df3ff', group: 'craft' },
  { key: 'primaryIgnitionMatrix', label: 'Primary Ignition Matrix', short: 'Ignition Matrix', color: '#ff9d5c', group: 'craft' },
  { key: 'riftBeacon', label: 'Rift Beacon', short: 'Rift Beacon', color: '#c7a6ff', group: 'craft' },
  { key: 'plasmaBlade', label: 'Plasma Blade', short: 'Plasma Blade', color: '#7df3ff', group: 'gear' },
  { key: 'deflectorShield', label: 'Deflector Shield', short: 'Deflector', color: '#9fd9ff', group: 'gear' },
  { key: 'thrusterBoots', label: 'Thruster Dash Boots', short: 'Thruster Boots', color: '#ffb46e', group: 'gear' },
  { key: 'harvesterDrone', label: 'Auto-Harvester Companion Drone', short: 'Harvester Drone', color: '#9be7a8', group: 'gear' },
  // Weapons, tools, armor and capes (equippable gear)
  { key: 'woodenSword', label: 'Wooden Sword', short: 'Wood Sword', color: '#c49a62', group: 'gear' },
  { key: 'bronzeDagger', label: 'Bronze Dagger', short: 'Bronze Dagger', color: '#d99255', group: 'gear' },
  { key: 'bronzeSword', label: 'Bronze Sword', short: 'Bronze Sword', color: '#d99255', group: 'gear' },
  { key: 'ironSword', label: 'Iron Sword', short: 'Iron Sword', color: '#b9c4ce', group: 'gear' },
  { key: 'steelSword', label: 'Steel Sword', short: 'Steel Sword', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilSword', label: 'Mithril Sword', short: 'Mithril Sword', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumSword', label: 'Titanium Sword', short: 'Titanium Sword', color: '#bfd0e0', group: 'gear' },
  { key: 'bronzeHatchet', label: 'Bronze Hatchet', short: 'Bronze Hatchet', color: '#c9854f', group: 'gear' },
  { key: 'ironHatchet', label: 'Iron Hatchet', short: 'Iron Hatchet', color: '#b9c4ce', group: 'gear' },
  { key: 'steelHatchet', label: 'Steel Hatchet', short: 'Steel Hatchet', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilHatchet', label: 'Mithril Hatchet', short: 'Mithril Hatchet', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumHatchet', label: 'Titanium Hatchet', short: 'Titanium Hatchet', color: '#bfd0e0', group: 'gear' },
  { key: 'bronzePickaxe', label: 'Bronze Pickaxe', short: 'Bronze Pickaxe', color: '#c9854f', group: 'gear' },
  { key: 'ironPickaxe', label: 'Iron Pickaxe', short: 'Iron Pickaxe', color: '#b9c4ce', group: 'gear' },
  { key: 'steelPickaxe', label: 'Steel Pickaxe', short: 'Steel Pickaxe', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilPickaxe', label: 'Mithril Pickaxe', short: 'Mithril Pickaxe', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumPickaxe', label: 'Titanium Pickaxe', short: 'Titanium Pickaxe', color: '#bfd0e0', group: 'gear' },
  { key: 'fishingRod', label: 'Fishing Rod', short: 'Fishing Rod', color: '#c49a62', group: 'gear' },
  { key: 'fishingNet', label: 'Fishing Net', short: 'Fishing Net', color: '#8fb7d6', group: 'gear' },
  { key: 'woodenBow', label: 'Wooden Bow', short: 'Wooden Bow', color: '#b98a52', group: 'gear' },
  { key: 'oakBow', label: 'Oak Bow', short: 'Oak Bow', color: '#9a6a3c', group: 'gear' },
  { key: 'willowBow', label: 'Willow Bow', short: 'Willow Bow', color: '#a9c68a', group: 'gear' },
  { key: 'bronzeShield', label: 'Bronze Shield', short: 'Bronze Shield', color: '#c9854f', group: 'gear' },
  { key: 'ironShield', label: 'Iron Shield', short: 'Iron Shield', color: '#9aa6b2', group: 'gear' },
  { key: 'steelShield', label: 'Steel Shield', short: 'Steel Shield', color: '#dde8f0', group: 'gear' },
  { key: 'mithrilShield', label: 'Mithril Shield', short: 'Mithril Shield', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumShield', label: 'Titanium Shield', short: 'Titanium Shield', color: '#bfd0e0', group: 'gear' },
  { key: 'bronzeHelmet', label: 'Bronze Helmet', short: 'Bronze Helm', color: '#c9854f', group: 'gear' },
  { key: 'ironHelmet', label: 'Iron Helmet', short: 'Iron Helm', color: '#b9c4ce', group: 'gear' },
  { key: 'steelHelmet', label: 'Steel Helmet', short: 'Steel Helm', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilHelmet', label: 'Mithril Helmet', short: 'Mithril Helm', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumHelmet', label: 'Titanium Helmet', short: 'Titanium Helm', color: '#bfd0e0', group: 'gear' },
  { key: 'bronzePlatebody', label: 'Bronze Platebody', short: 'Bronze Plate', color: '#c9854f', group: 'gear' },
  { key: 'ironPlatebody', label: 'Iron Platebody', short: 'Iron Plate', color: '#b9c4ce', group: 'gear' },
  { key: 'steelPlatebody', label: 'Steel Platebody', short: 'Steel Plate', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilPlatebody', label: 'Mithril Platebody', short: 'Mithril Plate', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumPlatebody', label: 'Titanium Platebody', short: 'Titanium Plate', color: '#bfd0e0', group: 'gear' },
  { key: 'bronzePlatelegs', label: 'Bronze Platelegs', short: 'Bronze Legs', color: '#c9854f', group: 'gear' },
  { key: 'ironPlatelegs', label: 'Iron Platelegs', short: 'Iron Legs', color: '#b9c4ce', group: 'gear' },
  { key: 'steelPlatelegs', label: 'Steel Platelegs', short: 'Steel Legs', color: '#e8f1f8', group: 'gear' },
  { key: 'mithrilPlatelegs', label: 'Mithril Platelegs', short: 'Mithril Legs', color: '#7df3e6', group: 'gear' },
  { key: 'titaniumPlatelegs', label: 'Titanium Platelegs', short: 'Titanium Legs', color: '#bfd0e0', group: 'gear' },
  { key: 'leatherBody', label: 'Leather Body', short: 'Leather Body', color: '#a9744a', group: 'gear' },
  { key: 'leatherLegs', label: 'Leather Legs', short: 'Leather Legs', color: '#a9744a', group: 'gear' },
  { key: 'hardLeatherBody', label: 'Hard Leather Body', short: 'Hard Body', color: '#7a5234', group: 'gear' },
  { key: 'hardLeatherLegs', label: 'Hard Leather Legs', short: 'Hard Legs', color: '#7a5234', group: 'gear' },
  { key: 'dragonhideBody', label: 'Dragonhide Body', short: 'Dragonhide Body', color: '#3f7a52', group: 'gear' },
  { key: 'dragonhideLegs', label: 'Dragonhide Legs', short: 'Dragonhide Legs', color: '#3f7a52', group: 'gear' },
  { key: 'capeRed', label: 'Red Cape', short: 'Red Cape', color: '#b63a32', group: 'gear' },
  { key: 'capeBlue', label: 'Blue Cape', short: 'Blue Cape', color: '#3b5fa8', group: 'gear' },
  { key: 'capeForest', label: 'Forest Cape', short: 'Forest Cape', color: '#2f7a4d', group: 'gear' },
  { key: 'rangerCloak', label: 'Ranger Cloak', short: 'Ranger Cloak', color: '#355f3d', group: 'gear' },
  { key: 'capeGold', label: 'Gilded Cape', short: 'Gold Cape', color: '#c79a3a', group: 'gear' },
  // Level 50 Mastery Skill Capes + Renown cosmetic capes
  { key: 'capeMasteryWoodcutting', label: 'Woodcutting Mastery Cape', short: 'Woodcut Cape', color: '#3f8a4a', group: 'gear' },
  { key: 'capeMasteryMining', label: 'Mining Mastery Cape', short: 'Mining Cape', color: '#5d7d99', group: 'gear' },
  { key: 'capeMasteryFishing', label: 'Fishing Mastery Cape', short: 'Fishing Cape', color: '#2f8f9a', group: 'gear' },
  { key: 'capeMasteryCrafting', label: 'Artisan Mastery Cape', short: 'Artisan Cape', color: '#8a5a32', group: 'gear' },
  { key: 'capeMasteryCombat', label: 'Combat Mastery Cape', short: 'Combat Cape', color: '#8f2f2f', group: 'gear' },
  { key: 'capeMasteryRanged', label: 'Ranged Mastery Cape', short: 'Ranged Cape', color: '#2f6a4a', group: 'gear' },
  { key: 'capeMasteryPrayer', label: 'Prayer Mastery Cape', short: 'Prayer Cape', color: '#5b3fa0', group: 'gear' },
  { key: 'capeMasterySmithing', label: 'Smithing Mastery Cape', short: 'Smithing Cape', color: '#8c6a3a', group: 'gear' },
  { key: 'capeMasteryCooking', label: 'Cooking Mastery Cape', short: 'Cooking Cape', color: '#b5652e', group: 'gear' },
  { key: 'capeRenown', label: 'Renown Cape', short: 'Renown Cape', color: '#a8324a', group: 'gear' },
  { key: 'capeHeroic', label: 'Heroic Cape', short: 'Heroic Cape', color: '#1c2a44', group: 'gear' },
  // Foraging, alchemy, cooking and boss crafting
  { key: 'vialOfWater', label: 'Vial of Water', short: 'Water Vial', color: '#7fd8ff', group: 'craft' },
  { key: 'sugar', label: 'Sugar', short: 'Sugar', color: '#f7efe0', group: 'craft' },
  { key: 'wheatFlour', label: 'Wheat Flour', short: 'Flour', color: '#ead7ad', group: 'craft' },
  { key: 'wheat', label: 'Wheat', short: 'Wheat', color: '#e6c25a', group: 'craft' },
  { key: 'redberries', label: 'Redberries', short: 'Redberries', color: '#e04b45', group: 'craft' },
  { key: 'sunleaf', label: 'Sunleaf', short: 'Sunleaf', color: '#b7e35b', group: 'craft' },
  { key: 'glowberry', label: 'Glowberry', short: 'Glowberry', color: '#22d3ee', group: 'craft' },
  { key: 'sunberry', label: 'Sunberry', short: 'Sunberry', color: '#f59e0b', group: 'craft' },
  { key: 'starberry', label: 'Starberry', short: 'Starberry', color: '#93c5fd', group: 'craft' },
  { key: 'duskberry', label: 'Duskberry', short: 'Duskberry', color: '#a855f7', group: 'craft' },
  { key: 'frostberry', label: 'Frostberry', short: 'Frostberry', color: '#7dd3fc', group: 'craft' },
  { key: 'fallenStarShard', label: 'Fallen Star-Shard', short: 'Star-Shard', color: '#c4b5fd', group: 'craft' },
  { key: 'starlightAmulet', label: 'Starlight Amulet', short: 'Starlight Amulet', color: '#a78bfa', group: 'gear' },
  { key: 'sturdyAnglersRod', label: "Sturdy Angler's Rod", short: 'Angler Rod', color: '#d9a35e', group: 'gear' },
  { key: 'dwarvenProspectorHelm', label: 'Dwarven Prospector Helm', short: 'Prospector Helm', color: '#f2b84b', group: 'gear' },
  { key: 'ironbarkMoss', label: 'Ironbark Moss', short: 'Ironbark Moss', color: '#6fae8a', group: 'craft' },
  { key: 'firepepper', label: 'Firepepper', short: 'Firepepper', color: '#ff7b3d', group: 'craft' },
  { key: 'thickSpiderSilk', label: 'Thick Spider Silk', short: 'Spider Silk', color: '#d9d7ee', group: 'craft' },
  { key: 'crushedShellPowder', label: 'Crushed Shell Powder', short: 'Shell Powder', color: '#e7d7c2', group: 'craft' },
  { key: 'cursedDust', label: 'Cursed Dust', short: 'Cursed Dust', color: '#b08cff', group: 'craft' },
  { key: 'nanoRepairGel', label: 'Nano-Repair Gel', short: 'Nano Gel', color: '#6ff0b0', group: 'potions' },
  { key: 'plasmaCells', label: 'Plasma Cells', short: 'Plasma Cell', color: '#ff9de2', group: 'craft' },
  { key: 'livingHeartwood', label: 'Living Heartwood', short: 'Heartwood', color: '#8fd070', group: 'craft' },
  { key: 'warlordsWhetstone', label: "Warlord's Whetstone", short: 'Whetstone', color: '#ffb05c', group: 'craft' },
  { key: 'runicGeode', label: 'Runic Geode', short: 'Runic Geode', color: '#83d7ff', group: 'craft' },
  { key: 'necroticPhylactery', label: 'Necrotic Phylactery', short: 'Phylactery', color: '#9df27a', group: 'craft' },
  { key: 'dragonfireScale', label: 'Dragonfire Scale', short: 'Dragon Scale', color: '#ff7448', group: 'craft' },
  { key: 'voidSigil', label: 'Void Sigil', short: 'Void Sigil', color: '#9b7dff', group: 'craft' },
  { key: 'gyroStabilizer', label: 'Gyro-Stabilizer', short: 'Gyro-Stabilizer', color: '#7df3ff', group: 'craft' },
  { key: 'singularityCore', label: 'Singularity Core', short: 'Singularity', color: '#ff8de0', group: 'craft' },
  { key: 'metalScraps', label: 'Metal Scraps', short: 'Metal Scraps', color: '#b9c4ce', group: 'craft' },
  { key: 'aetherDust', label: 'Aether Dust', short: 'Aether Dust', color: '#d7b3ff', group: 'craft' },
  { key: 'reinforcedBowstrings', label: 'Reinforced Bowstrings', short: 'Bowstrings', color: '#e6dcc0', group: 'craft' },
  { key: 'torches', label: 'Torches', short: 'Torches', color: '#ffb347', group: 'craft' },
  { key: 'hearthstoneRecall', label: 'Hearthstone Recall Charges', short: 'Recall Charge', color: '#7df3ff', group: 'potions' },
  { key: 'vitalityPotion', label: 'Vitality Potion', short: 'Vitality Pot', color: '#ff7d7d', group: 'potions' },
  { key: 'ironskinPotion', label: 'Ironskin Potion', short: 'Ironskin Pot', color: '#b8c7d4', group: 'potions' },
  { key: 'regenerationDraught', label: 'Regeneration Draught', short: 'Regen Draught', color: '#8cf0a4', group: 'potions' },
  { key: 'aetherSurgePotion', label: 'Aether Surge Potion', short: 'Aether Surge', color: '#d7b3ff', group: 'potions' },
  { key: 'stoneskinElixir', label: 'Stoneskin Elixir', short: 'Stoneskin', color: '#d6b58a', group: 'potions' },
  { key: 'lichLeechElixir', label: "Lich's Leech Elixir", short: 'Leech Elixir', color: '#9df27a', group: 'potions' },
  { key: 'berryPie', label: 'Berry Pie', short: 'Berry Pie', color: '#d95b59', group: 'food' },
  { key: 'herbFishStew', label: 'Herb Fish Stew', short: 'Herb Stew', color: '#f1d08a', group: 'food' },
  { key: 'spicedHuntersRoast', label: "Spiced Hunter's Roast", short: 'Spiced Roast', color: '#ff9d5c', group: 'food' },
  { key: 'entwoodLongbow', label: 'Entwood Longbow', short: 'Entwood Bow', color: '#8fd070', group: 'gear' },
  { key: 'serratedCleaver', label: 'Serrated Cleaver', short: 'Cleaver', color: '#ffb05c', group: 'gear' },
  { key: 'bulwarkTowerShield', label: 'Bulwark Tower Shield', short: 'Bulwark Shield', color: '#83d7ff', group: 'gear' },
  { key: 'dragonscalePlate', label: 'Dragonscale Plate Armor', short: 'Dragonscale', color: '#ff7448', group: 'gear' },
  { key: 'aetherRuniteSword', label: 'Aether-Runite Blade', short: 'Aether-Runite Blade', color: '#c7a6ff', group: 'gear' },
  { key: 'aetherRunitePlatebody', label: 'Aether-Runite Cuirass', short: 'Aether-Runite Body', color: '#c7a6ff', group: 'gear' },
  { key: 'aetherRunitePlatelegs', label: 'Aether-Runite Greaves', short: 'Aether-Runite Legs', color: '#c7a6ff', group: 'gear' },
  { key: 'aetherRuniteShield', label: 'Aether-Runite Ward', short: 'Aether-Runite Shield', color: '#c7a6ff', group: 'gear' },
  { key: 'coins', label: 'Gold Coins', short: 'GP', color: '#ffd75e', group: 'coins' },
];

export const INVENTORY_ITEMS: InventoryItemDef[] = INVENTORY_ITEM_BASE.map((item) => ({
  ...item,
  maxStack: stackLimitForItem(item),
}));

/** Any inventory key check shared by Game, Network and shop handlers. */
const INVENTORY_KEY_SET = new Set<string>(INVENTORY_ITEMS.map((item) => item.key));
export function isInventoryKey(value: unknown): value is InventoryKey {
  return typeof value === 'string' && INVENTORY_KEY_SET.has(value);
}

const ITEM_BY_KEY = new Map(INVENTORY_ITEMS.map((item) => [item.key, item] as const));

/** Returns the standardized stack cap for an inventory item key. */
export function stackLimitForKey(key: InventoryKey): number {
  return ITEM_BY_KEY.get(key)?.maxStack ?? 1;
}

export const BACKPACK_SLOTS = 28;

/** Number of backpack slots a quantity occupies, including overflow stacks. */
export function slotsForCount(key: InventoryKey, count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  // Coins live in the currency pouch: any GP total takes one backpack slot.
  if (key === 'coins') return 1;
  return Math.ceil(count / Math.max(1, stackLimitForKey(key)));
}

export function backpackUsed(inventory: PartyInventory): number {
  let used = 0;
  for (const item of INVENTORY_ITEMS) {
    used += slotsForCount(item.key, inventory[item.key]);
  }
  return used;
}

/** Total free units for `key`: room in the partial stack plus every empty slot. */
function freeCapacityFor(inventory: PartyInventory, key: InventoryKey): number {
  const cap = stackLimitForKey(key);
  const current = Math.max(0, inventory[key] ?? 0);
  const partial = current % cap;
  const roomInPartial = partial > 0 ? cap - partial : 0;
  const used = backpackUsed(inventory);
  // When the key is already present its first partial/full slot is already
  // counted; every unused slot can take a fresh stack of `cap` units.
  const emptySlots = Math.max(0, BACKPACK_SLOTS - used);
  return roomInPartial + emptySlots * cap;
}

export function canAddInventory(inventory: PartyInventory, key: InventoryKey, amount: number): boolean {
  if (amount <= 0) return true;
  return freeCapacityFor(inventory, key) >= Math.floor(amount);
}

/**
 * Adds items while enforcing the 28-slot backpack limit. Partial stacks are
 * topped up first and any overflow automatically spills into empty slots;
 * counts above maxStack simply occupy ceil(count / maxStack) slots.
 */
export function addInventory(inventory: PartyInventory, key: InventoryKey, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const current = Math.max(0, inventory[key] ?? 0);
  const capacity = freeCapacityFor(inventory, key);
  const add = Math.min(Math.floor(amount), capacity);
  if (add <= 0) return 0;
  inventory[key] = current + add;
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
  ironskin: number;
  regeneration: number;
  aetherSurge: number;
  staminaStew: number;
  wellFed: number;
  leech: number;
  stoneskin: number;
}

export function defaultBuffs(): ActiveBuffs {
  return { prayer: 0, strength: 0, speed: 0, ironskin: 0, regeneration: 0, aetherSurge: 0, staminaStew: 0, wellFed: 0, leech: 0, stoneskin: 0 };
}

export const BUFF_ICONS: Array<{ key: keyof ActiveBuffs; label: string; short: string; color: string }> = [
  { key: 'prayer', label: 'Prayer', short: 'PR', color: '#ffe29a' },
  { key: 'strength', label: 'Strength', short: 'STR', color: '#ff8760' },
  { key: 'speed', label: 'Speed', short: 'SPD', color: '#7ce8f2' },
  { key: 'ironskin', label: 'Ironskin', short: 'IRON', color: '#b8c7d4' },
  { key: 'stoneskin', label: 'Stoneskin', short: 'STONE', color: '#d6b58a' },
  { key: 'regeneration', label: 'Regeneration', short: 'REGEN', color: '#8cf0a4' },
  { key: 'aetherSurge', label: 'Aether Surge', short: 'SURGE', color: '#d7b3ff' },
  { key: 'staminaStew', label: 'Herb Fish Stew', short: 'STEW', color: '#f1d08a' },
  { key: 'wellFed', label: 'Well-Fed (+20% Stamina Regen)', short: 'FED', color: '#f4c56a' },
  { key: 'leech', label: 'Lich Leech', short: 'LEECH', color: '#9df27a' },
];

export const POTION_INFO: Record<'speedPotion' | 'strengthPotion', { label: string; description: string }> = {
  speedPotion: { label: 'Speed Potion', description: 'Drink: +35% movement speed for 30 seconds.' },
  strengthPotion: { label: 'Strength Potion', description: 'Drink: +50% melee damage for 30 seconds.' },
};
export const ITEM_USE_INFO: Record<string, string> = {
  bones: 'Tap to bury: +15 Prayer XP and a 25% combat damage buff for 30 seconds.',
  speedPotion: POTION_INFO.speedPotion.description,
  strengthPotion: POTION_INFO.strengthPotion.description,
  hideArmor: 'Carry to wear: reduces incoming damage by 15%.',
  cowhide: 'Deerhide or cowhide. Craft into Leather Body or Leather Legs at the Ranger Shed (Fletching Bench).',
  cookedVenison: 'Eat: heals +22 HP. Cook Raw Meat at any campfire or cooking range.',
  feathers: 'Craft 15 Arrows with 1 Normal Log at the Fletching Bench.',
  arrows: 'Ammo: each bow shot uses 1 arrow for +2 damage.',
  fishingRod: 'Fishing tool: stand beside any river water or wooden dock and tap Interact to Fish. Reel in on the "!" splash for bonus XP.',
  fishingNet: 'Fishing tool: stand beside any river water or wooden dock and tap Interact to Fish. Reel in on the "!" splash for bonus XP.',
  deepRay: 'Rare catch from deep water (Fishing Lv 22+). Sell at any shop.',
  scrap: 'Salvaged parts from Cyber Hounds in the Robot World Scrapyard fields.',
  copperCoil: 'Robot World component dropped by Cyber Hounds and Defense Turrets.',
  coal: 'Mined from Silicon Canyon coal veins (Mining Lv 22+). Useful at the Cyber-Forge and sold to the Tech Vendor.',
  gear: 'Salvaged from Rust Wastes scrap piles and Laser Drones.',
  circuitBoard: 'Salvaged from Rust Wastes scrap piles and Laser Drones.',
  aetherShard: 'Crystal shard dropped by Shield Bots in the Robot World Crystal Fields.',
  overchargedCapacitor: 'Arc Warden boss drop. Used in Plasma Blade and Thruster Dash Boots hybrid recipes.',
  plasmaCrystal: 'Mined from Plasma Crystal veins in the Coolant Sub-Level (Mining Lv 26+).',
  overclockedCore: 'Mined from Overclocked Core veins in the Core Vault (Mining Lv 30+) or dropped by Core Vault caches.',
  swordfish: 'Raw catch from docks or deep water (Fishing Lv 35+). Cook it for a large heal or sell it.',
  cookedSwordfish: 'Heals 175 HP. Cook a Raw Swordfish at a campfire or the Tavern hearth.',
  crackedAetherLens: 'Quest item: recovered from a Scout Drone in Dwarven Deep Mine.',
  ancientSchematic: 'Quest item: recovered from Shadow Crypt.',
  stoneGolemCore: 'The Stone Golem boss core. Used to craft a Resonance Capacitor.',
  resonanceCapacitor: 'Quest item: crafted at an Anvil from Mithril Bars and a Stone Golem Core.',
  primaryIgnitionMatrix: 'Quest item: looted from the Dormant Mech in Goblin Warrens.',
  riftBeacon: 'Place on the Stone Ruins Prayer Altar to unlock the Dimensional Rift Gate.',
  plasmaBlade: 'Hybrid main-hand weapon: Attack 34. Equip it from your backpack.',
  deflectorShield: 'Hybrid off-hand shield: Defense 12. A Perfect Parry reflects ranged projectiles back at the attacker. Equip it from your backpack.',
  thrusterBoots: 'Hybrid leg armor: Defense 5 and Thruster Stride (+25% movement speed). Equip from your backpack.',
  harvesterDrone: 'Hybrid companion cape: Defense 2. Auto-harvests a nearby resource node every 12 seconds while worn.',
  capeMasteryWoodcutting: 'Lv 50 Mastery Cape · +20% chance for double logs when chopping trees.',
  capeMasteryMining: 'Lv 50 Mastery Cape · +20% chance for double ore when mining rocks.',
  capeMasteryFishing: 'Lv 50 Mastery Cape · +20% chance for a double catch when fishing.',
  capeMasteryCrafting: 'Lv 50 Mastery Cape · Zero-burn cooking and +15% chance to save materials at Anvils, Forges and Campfires.',
  capeMasteryCombat: 'Lv 50 Mastery Cape · +10% critical chance and +10% Perfect Parry window.',
  capeMasteryRanged: 'Lv 50 Mastery Cape · +10% critical chance and 25% chance to save an arrow when shooting.',
  capeMasteryPrayer: 'Lv 50 Mastery Cape · +50% Prayer XP from burying bones and +30s Prayer buff duration.',
  capeMasterySmithing: 'Lv 50 Mastery Cape · +20% chance to smelt an extra bar at a Furnace or Cyber-Forge.',
  capeMasteryCooking: 'Lv 50 Mastery Cape · +20% chance to cook an extra portion at a Hearth or Campfire.',
  capeRenown: 'Renown cosmetic cape from the Co-Op Bounty Board.',
  capeHeroic: 'Heroic cosmetic cape from the Co-Op Bounty Board.',
  vialOfWater: 'Alchemy base. Buy from Merchant Pip or fill at the Tavern.',
  sugar: 'Advanced cooking ingredient. Buy from Merchant Pip.',
  wheatFlour: 'Baking ingredient for Berry Pie and Herb Fish Stew. Buy from Merchant Pip.',
  wheat: 'Foraged from Wheat Patches outside Emberwood Village.',
  redberries: 'Foraged from Redberry Bushes outside Emberwood Village.',
  sunleaf: 'Foraged from Sunleaf Bushes outside Emberwood Village and Whispering Woods.',
  glowberry: 'Foraged from Glowberry Bushes in Whispering Woods and Murkwater Fen.',
  sunberry: 'Foraged from Sunberry Bushes across sunlit meadows and frontier edges.',
  starberry: 'Foraged from Starberry Bushes around Starfall Sanctuary.',
  duskberry: 'Foraged from Duskberry Bushes in the shaded marsh and woodland edges.',
  frostberry: 'Foraged from Frostberry Bushes along the cold highland ridges.',
  fallenStarShard: 'Quest item: recovered from Watchtower Skeletons along the northern ridge.',
  starlightAmulet: 'Quest reward from Astral Wayfinder Lyra for Echoes of the Watchtower.',
  sturdyAnglersRod: "Quest reward from Old Fisherman Pike for The One That Got Away.",
  dwarvenProspectorHelm: "Quest reward from Prospector Durnik for Dwarven Vein Survey.",
  ironbarkMoss: 'Foraged from Ironbark Moss in Murkwater Fen.',
  firepepper: 'Foraged from Firepepper plants near Scorched Summit.',
  thickSpiderSilk: 'Dropped by Giant Spiders. Craft Reinforced Bowstrings at the Fletching Bench.',
  crushedShellPowder: 'Dropped by Rock Crabs. Brew Stoneskin Elixir at the Alchemy Table.',
  cursedDust: 'Dropped by Skeletons and Dark Knights. Offer with Bones at any Prayer Altar for 3× Prayer XP.',
  nanoRepairGel: 'Robot enemy drop. Use for an instant +40 HP heal.',
  plasmaCells: 'Robot enemy drop. Used to craft and upgrade Companion Drones and Deflector Shields at the Cyber-Forge.',
  livingHeartwood: 'Moss Giant signature drop. Craft the Entwood Longbow with Yew Logs at the Fletching Bench.',
  warlordsWhetstone: "Goblin Warlord signature drop. Craft the Serrated Cleaver with Mithril Bars at the Anvil.",
  runicGeode: 'Stone Golem signature drop. Forge the Bulwark Tower Shield with Mithril Bars at the Anvil.',
  necroticPhylactery: "Swamp Lich signature drop. Brew Lich's Leech Elixir with Glowberries at the Alchemy Table.",
  dragonfireScale: 'Ember Dragon signature drop. Forge Dragonscale Plate Armor with Runite Bars at the Anvil.',
  voidSigil: 'Chaos Titan signature drop. Used in endgame Aether-Runite Hybrid Gear.',
  gyroStabilizer: 'Arc Warden signature drop. Used to forge Thruster Dash Boots, Aether-Runite gear and +3 Weapon Awakenings.',
  singularityCore: 'Overlord Prime signature drop. Used to forge Aether-Runite Hybrid Gear and +3 Weapon Awakenings.',
  metalScraps: 'Salvaged at an Anvil or Cyber-Forge. Spent with Aether Dust and Awakening Crystals for +1, +2 and +3 gear upgrades.',
  aetherDust: 'Salvaged at an Anvil or Cyber-Forge from aether gear. Spent with Metal Scraps and Awakening Crystals for +1, +2 and +3 upgrades.',
  reinforcedBowstrings: 'Carry in your backpack for +20% bow range and arrow velocity.',
  torches: 'A bundle of sturdy dwarven torches for dark caves and mines.',
  hearthstoneRecall: 'A charged recall stone that returns a hero to the last attuned hearth.',
  vitalityPotion: 'Drink: instantly restores +35 HP.',
  ironskinPotion: 'Drink: +20% Defense for 90 seconds.',
  regenerationDraught: 'Drink: regenerates +3 HP every 2 seconds for 120 seconds.',
  aetherSurgePotion: 'Drink: +20% Attack/Ranged damage and +25% faster Stamina/Dodge recovery for 120 seconds.',
  stoneskinElixir: 'Drink: +25% Defense for 90 seconds.',
  lichLeechElixir: 'Drink: +4 HP lifesteal per melee or ranged hit for 90 seconds.',
  berryPie: 'Eat: heals +22 HP as two bites of 11 HP.',
  herbFishStew: 'Eat: heals +32 HP and grants +15% faster Stamina regen for 60 seconds.',
  spicedHuntersRoast: "Eat: heals +45 HP in one burst.",
};

export function itemLabel(key: InventoryKey): string {
  return ITEM_BY_KEY.get(key)?.label ?? key;
}

export function itemDef(key: InventoryKey): InventoryItemDef {
  return ITEM_BY_KEY.get(key) ?? { key, label: key, short: key, color: '#fff', group: 'logs', maxStack: stackLimitForItem({ key, group: 'logs' }) };
}

export const RATION_HEAL = 40;

export const FOOD_HEAL: Record<FoodKind, number> = {
  rations: 40,
  cookedShrimp: 45,
  cookedFish: 55,
  cookedMeat: 70,
  cookedVenison: 22,
  cookedTrout: 75,
  heartyRation: 100,
  cookedLobster: 115,
  roastShrimp: 65,
  roastTrout: 95,
  roastLobster: 135,
  cookedBeef: 80,
  cookedChicken: 55,
  cookedSwordfish: 175,
  berryPie: 11,
  herbFishStew: 32,
  spicedHuntersRoast: 45,
};

export const FOOD_LABELS: Record<FoodKind, string> = {
  rations: 'Ration',
  cookedShrimp: 'Cooked Shrimp',
  cookedFish: 'Cooked Fish',
  cookedMeat: 'Cooked Meat',
  cookedVenison: 'Cooked Venison',
  cookedTrout: 'Cooked Trout',
  heartyRation: 'Hearty Meal',
  cookedLobster: 'Cooked Lobster',
  roastShrimp: 'Tavern Roast Shrimp',
  roastTrout: 'Tavern Roast Trout',
  roastLobster: 'Tavern Roast Lobster',
  cookedBeef: 'Cooked Beef',
  cookedChicken: 'Cooked Chicken',
  cookedSwordfish: 'Cooked Swordfish',
  berryPie: 'Berry Pie',
  herbFishStew: 'Herb Fish Stew',
  spicedHuntersRoast: "Spiced Hunter's Roast",
};

/** Best food first, so the quick-heal button always uses the strongest meal. */
export const FOOD_ORDER: FoodKind[] = [
  'spicedHuntersRoast',
  'herbFishStew',
  'cookedSwordfish',
  'berryPie',
  'roastLobster',
  'roastTrout',
  'roastShrimp',
  'cookedLobster',
  'cookedBeef',
  'heartyRation',
  'cookedChicken',
  'cookedTrout',
  'cookedMeat',
  'cookedVenison',
  'cookedFish',
  'cookedShrimp',
  'rations',
];

export function totalMeals(inventory: PartyInventory): number {
  return (
    inventory.rations +
    inventory.cookedFish +
    inventory.cookedMeat +
    inventory.cookedVenison +
    inventory.heartyRation +
    inventory.cookedShrimp +
    inventory.cookedTrout +
    inventory.cookedLobster +
    inventory.roastShrimp +
    inventory.roastTrout +
    inventory.roastLobster +
    inventory.cookedBeef +
    inventory.cookedChicken +
    inventory.cookedSwordfish +
    inventory.berryPie +
    inventory.herbFishStew +
    inventory.spicedHuntersRoast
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
    cookedVenison: 0,
    heartyRation: 0,
    shrimp: 0,
    trout: 0,
    salmon: 0,
    lobster: 0,
    deepRay: 0,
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
    shears: 0,
    rawWool: 0,
    ballOfWool: 0,
    bowstring: 0,
    rangerCloak: 0,
    paddedLining: 0,
    arrows: 0,
    hideArmor: 0,
    speedPotion: 0,
    strengthPotion: 0,
    scrap: 0,
    copperCoil: 0,
    coal: 0,
    gear: 0,
    circuitBoard: 0,
    aetherShard: 0,
    overchargedCapacitor: 0,
    crackedAetherLens: 0,
    ancientSchematic: 0,
    stoneGolemCore: 0,
    resonanceCapacitor: 0,
    primaryIgnitionMatrix: 0,
    riftBeacon: 0,
    titanium: 0,
    aetherCrystal: 0,
    overclockedCore: 0,
    plasmaCrystal: 0,
    titaniumBar: 0,
    swordfish: 0,
    cookedSwordfish: 0,
    plasmaBlade: 0,
    deflectorShield: 0,
    thrusterBoots: 0,
    harvesterDrone: 0,
    woodenSword: 0,
    bronzeDagger: 0,
    bronzeSword: 0,
    ironSword: 0,
    steelSword: 0,
    mithrilSword: 0,
    titaniumSword: 0,
    bronzeHatchet: 0,
    ironHatchet: 0,
    steelHatchet: 0,
    mithrilHatchet: 0,
    titaniumHatchet: 0,
    bronzePickaxe: 0,
    ironPickaxe: 0,
    steelPickaxe: 0,
    mithrilPickaxe: 0,
    titaniumPickaxe: 0,
    fishingRod: 0,
    fishingNet: 0,
    woodenBow: 0,
    oakBow: 0,
    willowBow: 0,
    bronzeShield: 0,
    ironShield: 0,
    steelShield: 0,
    mithrilShield: 0,
    titaniumShield: 0,
    bronzeHelmet: 0,
    ironHelmet: 0,
    steelHelmet: 0,
    mithrilHelmet: 0,
    titaniumHelmet: 0,
    bronzePlatebody: 0,
    ironPlatebody: 0,
    steelPlatebody: 0,
    mithrilPlatebody: 0,
    titaniumPlatebody: 0,
    bronzePlatelegs: 0,
    ironPlatelegs: 0,
    steelPlatelegs: 0,
    mithrilPlatelegs: 0,
    titaniumPlatelegs: 0,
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
    capeMasteryWoodcutting: 0,
    capeMasteryMining: 0,
    capeMasteryFishing: 0,
    capeMasteryCrafting: 0,
    capeMasteryCombat: 0,
    capeMasteryRanged: 0,
    capeMasteryPrayer: 0,
    capeMasterySmithing: 0,
    capeMasteryCooking: 0,
    capeRenown: 0,
    capeHeroic: 0,
    vialOfWater: 0,
    sugar: 0,
    wheatFlour: 0,
    wheat: 0,
    redberries: 0,
    sunleaf: 0,
    glowberry: 0,
    sunberry: 0,
    starberry: 0,
    duskberry: 0,
    frostberry: 0,
    fallenStarShard: 0,
    starlightAmulet: 0,
    sturdyAnglersRod: 0,
    dwarvenProspectorHelm: 0,
    ironbarkMoss: 0,
    firepepper: 0,
    thickSpiderSilk: 0,
    crushedShellPowder: 0,
    cursedDust: 0,
    nanoRepairGel: 0,
    plasmaCells: 0,
    livingHeartwood: 0,
    warlordsWhetstone: 0,
    runicGeode: 0,
    necroticPhylactery: 0,
    dragonfireScale: 0,
    voidSigil: 0,
    gyroStabilizer: 0,
    singularityCore: 0,
    metalScraps: 0,
    aetherDust: 0,
    reinforcedBowstrings: 0,
    torches: 0,
    hearthstoneRecall: 0,
    vitalityPotion: 0,
    ironskinPotion: 0,
    regenerationDraught: 0,
    aetherSurgePotion: 0,
    stoneskinElixir: 0,
    lichLeechElixir: 0,
    berryPie: 0,
    herbFishStew: 0,
    spicedHuntersRoast: 0,
    entwoodLongbow: 0,
    serratedCleaver: 0,
    bulwarkTowerShield: 0,
    dragonscalePlate: 0,
    aetherRuniteSword: 0,
    aetherRunitePlatebody: 0,
    aetherRunitePlatelegs: 0,
    aetherRuniteShield: 0,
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
