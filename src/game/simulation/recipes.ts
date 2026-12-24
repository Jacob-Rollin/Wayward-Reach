// Station recipe data tables: smithing, smelting, cooking, trading, fletching.
import type { InventoryKey, PartyInventory } from './inventory';
import { SHIELD_INFO } from './loadout';
import type { BowKind, GearSlot, GearTier, ShieldTier, SkillName } from './types';

// Station recipes: furnace, anvil, hearth, store, smelter, quartermaster,
// fletching and campfire
// ---------------------------------------------------------------------------

export type RecipeStation =
  | 'anvil'
  | 'furnace'
  | 'hearth'
  | 'store'
  | 'smelter'
  | 'quartermaster'
  | 'fletching'
  | 'campfire'
  | 'alchemy'
  | 'bank';

export interface StationRecipe {
  id: string;
  station: RecipeStation;
  name: string;
  description: string;
  cost: Partial<PartyInventory>;
  gain?: Partial<PartyInventory>;
  xp: number;
  xpSkill?: SkillName;
  gear?: { slot: GearSlot; tier: GearTier };
  bow?: BowKind;
  shield?: ShieldTier;
  levelReq?: { skill: SkillName; level: number };
  actionLabel: string;
}

const ANVIL_TIER_DATA: Array<{
  id: 'bronze' | 'iron' | 'steel' | 'mithril';
  label: string;
  level: number;
  bar: InventoryKey;
  log: InventoryKey;
  xp: number;
}> = [
  { id: 'bronze', label: 'Bronze', level: 1, bar: 'bronzeBar', log: 'wood', xp: 20 },
  { id: 'iron', label: 'Iron', level: 5, bar: 'ironBar', log: 'oak', xp: 36 },
  { id: 'steel', label: 'Steel', level: 12, bar: 'steelBar', log: 'willow', xp: 60 },
  { id: 'mithril', label: 'Mithril', level: 20, bar: 'mithrilBar', log: 'yew', xp: 95 },
];

const ANVIL_RECIPES: StationRecipe[] = ANVIL_TIER_DATA.flatMap((tier, index) => {
  const rank = index + 1;
  const dmg = [5, 9, 14, 20][index];
  const levelReq = { skill: 'crafting' as SkillName, level: tier.level };
  const piece = (
    id: string,
    name: string,
    description: string,
    cost: Partial<PartyInventory>,
    xp: number,
    itemKey: InventoryKey,
  ): StationRecipe => ({
    id,
    station: 'anvil',
    name,
    description,
    cost,
    gain: { [itemKey]: 1 },
    xp,
    levelReq,
    actionLabel: 'Forge',
  });
  const t = tier.id;
  return [
    piece(`${t}_helmet`, `${tier.label} Helmet`, `Head armor: Defense ${rank * 2}. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 2 }, Math.round(tier.xp * 0.9), `${t}Helmet` as InventoryKey),
    piece(`${t}_platebody`, `${tier.label} Platebody`, `Body armor: Defense ${rank * 4 + 1}. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 4 }, Math.round(tier.xp * 1.3), `${t}Platebody` as InventoryKey),
    piece(`${t}_platelegs`, `${tier.label} Platelegs`, `Leg armor: Defense ${rank * 2 + 1}. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 3 }, Math.round(tier.xp * 1.1), `${t}Platelegs` as InventoryKey),
    piece(`forge_shield_${t}`, `${tier.label} Shield`, `Off-hand shield: Defense ${rank * 2} and Guard ${Math.round(SHIELD_INFO[t].guardReduction * 100)}% damage reduction. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 3, [tier.log]: 1 }, Math.round(tier.xp * 1.2), `${t}Shield` as InventoryKey),
    piece(`${t}_sword`, `${tier.label} Sword`, `Main-hand weapon: Attack ${dmg}. Equip it from your backpack. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 2, [tier.log]: 1 }, tier.xp, `${t}Sword` as InventoryKey),
    piece(`${t}_hatchet`, `${tier.label} Hatchet`, `Woodcutting tool in your backpack. Chops ${t === 'bronze' ? 'oak' : t === 'iron' ? 'willow' : t === 'steel' ? 'yew' : 'magic'} trees. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 2, [tier.log]: 1 }, tier.xp, `${t}Hatchet` as InventoryKey),
    piece(`${t}_pickaxe`, `${tier.label} Pickaxe`, `Mining tool in your backpack. Mines ${t === 'bronze' ? 'iron' : t === 'iron' ? 'mithril' : t === 'steel' ? 'mithril' : 'runite'} rocks. Requires Crafting Lv ${tier.level}.`, { [tier.bar]: 2, [tier.log]: 1 }, tier.xp, `${t}Pickaxe` as InventoryKey),
  ];
});

const FURNACE_RECIPES: StationRecipe[] = [
  {
    id: 'smelt_bronze',
    station: 'furnace',
    name: 'Bronze Bar',
    description: 'Smelt 1 Copper Ore and 1 Tin Ore into a Bronze Bar.',
    cost: { copper: 1, tin: 1 },
    gain: { bronzeBar: 1 },
    xp: 12,
    actionLabel: 'Smelt',
  },
  {
    id: 'smelt_iron',
    station: 'furnace',
    name: 'Iron Bar',
    description: 'Smelt 2 Iron Ore into an Iron Bar.',
    cost: { iron: 2 },
    gain: { ironBar: 1 },
    xp: 20,
    actionLabel: 'Smelt',
  },
  {
    id: 'smelt_steel',
    station: 'furnace',
    name: 'Steel Bar',
    description: 'Smelt 1 Iron Bar with 1 Smithing Flux into a Steel Bar.',
    cost: { ironBar: 1, flux: 1 },
    gain: { steelBar: 1 },
    xp: 35,
    actionLabel: 'Smelt',
  },
  {
    id: 'smelt_mithril',
    station: 'furnace',
    name: 'Mithril Bar',
    description: 'Smelt 2 Mithril Ore with 1 Smithing Flux into a Mithril Bar.',
    cost: { mithril: 2, flux: 1 },
    gain: { mithrilBar: 1 },
    xp: 55,
    actionLabel: 'Smelt',
  },
  {
    id: 'smelt_runite',
    station: 'furnace',
    name: 'Runite Bar',
    description: 'Smelt 2 Runite Ore with 1 Smithing Flux into a Runite Bar.',
    cost: { runite: 2, flux: 1 },
    gain: { runiteBar: 1 },
    xp: 80,
    actionLabel: 'Smelt',
  },
];

const SMELTER_RECIPES: StationRecipe[] = [
  {
    id: 'fast_bronze',
    station: 'smelter',
    name: 'Bronze Bar ×2',
    description: 'Advanced Smeltery double batch: 2 Copper and 2 Tin make 2 Bronze Bars in one action.',
    cost: { copper: 2, tin: 2 },
    gain: { bronzeBar: 2 },
    xp: 20,
    actionLabel: 'Smelt ×2',
  },
  {
    id: 'fast_iron',
    station: 'smelter',
    name: 'Iron Bar ×2',
    description: 'Advanced Smeltery double batch: 4 Iron Ore make 2 Iron Bars in one action.',
    cost: { iron: 4 },
    gain: { ironBar: 2 },
    xp: 34,
    actionLabel: 'Smelt ×2',
  },
  {
    id: 'fast_steel',
    station: 'smelter',
    name: 'Steel Bar ×2',
    description: 'Advanced Smeltery double batch: 2 Iron Bars and 2 Flux make 2 Steel Bars.',
    cost: { ironBar: 2, flux: 2 },
    gain: { steelBar: 2 },
    xp: 60,
    actionLabel: 'Smelt ×2',
  },
  {
    id: 'fast_mithril',
    station: 'smelter',
    name: 'Mithril Bar ×2',
    description: 'Advanced Smeltery double batch: 4 Mithril Ore and 2 Flux make 2 Mithril Bars.',
    cost: { mithril: 4, flux: 2 },
    gain: { mithrilBar: 2 },
    xp: 95,
    actionLabel: 'Smelt ×2',
  },
  {
    id: 'fast_runite',
    station: 'smelter',
    name: 'Runite Bar ×2',
    description: 'Advanced Smeltery double batch: 4 Runite Ore and 2 Flux make 2 Runite Bars.',
    cost: { runite: 4, flux: 2 },
    gain: { runiteBar: 2 },
    xp: 130,
    actionLabel: 'Smelt ×2',
  },
];

const HEARTH_RECIPES: StationRecipe[] = [
  {
    id: 'roast_shrimp',
    station: 'hearth',
    name: 'Tavern Roast Shrimp',
    description: 'Heals 65 HP. The Stone Cooking Range roasts shrimp for more healing than an outdoor campfire (45 HP).',
    cost: { shrimp: 1 },
    gain: { roastShrimp: 1 },
    xp: 16,
    actionLabel: 'Roast',
  },
  {
    id: 'roast_trout',
    station: 'hearth',
    name: 'Tavern Roast Trout',
    description: 'Heals 95 HP. The Stone Cooking Range roasts trout for more healing than an outdoor campfire (75 HP).',
    cost: { trout: 1 },
    gain: { roastTrout: 1 },
    xp: 24,
    actionLabel: 'Roast',
  },
  {
    id: 'roast_lobster',
    station: 'hearth',
    name: 'Tavern Roast Lobster',
    description: 'Heals 135 HP. The Stone Cooking Range roasts lobster for more healing than an outdoor campfire (115 HP).',
    cost: { lobster: 1 },
    gain: { roastLobster: 1 },
    xp: 38,
    actionLabel: 'Roast',
  },
  {
    id: 'cook_fish',
    station: 'hearth',
    name: 'Cooked Fish',
    description: 'Heals 55 HP. Cook 1 Raw Fish at the hearth.',
    cost: { rawFish: 1 },
    gain: { cookedFish: 1 },
    xp: 12,
    actionLabel: 'Cook',
  },
  {
    id: 'cook_meat',
    station: 'hearth',
    name: 'Cooked Meat',
    description: 'Heals 70 HP. Cook 1 Raw Meat at the hearth.',
    cost: { rawMeat: 1 },
    gain: { cookedMeat: 1 },
    xp: 16,
    actionLabel: 'Cook',
  },
  {
    id: 'cook_feast',
    station: 'hearth',
    name: 'Hearty Meal',
    description: 'Heals 100 HP. Cook 1 Ration, 1 Raw Fish and 1 Raw Meat together.',
    cost: { rations: 1, rawFish: 1, rawMeat: 1 },
    gain: { heartyRation: 1 },
    xp: 30,
    actionLabel: 'Cook',
  },
];

const CAMPFIRE_RECIPES: StationRecipe[] = [
  {
    id: 'cook_shrimp',
    station: 'campfire',
    name: 'Cooked Shrimp',
    description: 'Heals 45 HP. Cook 1 Raw Shrimp over any campfire.',
    cost: { shrimp: 1 },
    gain: { cookedShrimp: 1 },
    xp: 10,
    actionLabel: 'Cook',
  },
  {
    id: 'cook_trout',
    station: 'campfire',
    name: 'Cooked Trout',
    description: 'Heals 75 HP. Cook 1 Raw Trout over any campfire.',
    cost: { trout: 1 },
    gain: { cookedTrout: 1 },
    xp: 18,
    actionLabel: 'Cook',
  },
  {
    id: 'cook_lobster',
    station: 'campfire',
    name: 'Cooked Lobster',
    description: 'Heals 115 HP. Cook 1 Raw Lobster over any campfire.',
    cost: { lobster: 1 },
    gain: { cookedLobster: 1 },
    xp: 30,
    actionLabel: 'Cook',
  },
  {
    id: 'cook_beef',
    station: 'campfire',
    name: 'Cooked Beef',
    description: 'Heals 80 HP. Cook 1 Raw Beef over any campfire or range.',
    cost: { rawBeef: 1 },
    gain: { cookedBeef: 1 },
    xp: 20,
    actionLabel: 'Cook',
  },
  {
    id: 'cook_chicken',
    station: 'campfire',
    name: 'Cooked Chicken',
    description: 'Heals 55 HP. Cook 1 Raw Chicken over any campfire or range.',
    cost: { rawChicken: 1 },
    gain: { cookedChicken: 1 },
    xp: 14,
    actionLabel: 'Cook',
  },
];

const STORE_RECIPES: StationRecipe[] = [
  {
    id: 'trade_rations',
    station: 'store',
    name: 'Rations for Logs',
    description: 'Swap 3 Normal Logs for 1 Ration (heals 40 HP).',
    cost: { wood: 3 },
    gain: { rations: 1 },
    xp: 6,
    actionLabel: 'Trade',
  },
  {
    id: 'trade_raw_fish',
    station: 'store',
    name: 'Raw Fish for Oak',
    description: 'Swap 2 Oak Logs for 1 Raw Fish to cook at the hearth.',
    cost: { oak: 2 },
    gain: { rawFish: 1 },
    xp: 6,
    actionLabel: 'Trade',
  },
  {
    id: 'trade_raw_meat',
    station: 'store',
    name: 'Raw Meat for Willow',
    description: 'Swap 2 Willow Logs for 1 Raw Meat to cook at the hearth.',
    cost: { willow: 2 },
    gain: { rawMeat: 1 },
    xp: 6,
    actionLabel: 'Trade',
  },
  {
    id: 'trade_flux_copper',
    station: 'store',
    name: 'Flux for Copper',
    description: 'Swap 3 Copper Ore for 1 Smithing Flux (used for steel, mithril and runite bars).',
    cost: { copper: 3 },
    gain: { flux: 1 },
    xp: 6,
    actionLabel: 'Trade',
  },
  {
    id: 'trade_flux_iron',
    station: 'store',
    name: 'Flux for Iron',
    description: 'Swap 2 Iron Ore for 1 Smithing Flux (used for steel, mithril and runite bars).',
    cost: { iron: 2 },
    gain: { flux: 1 },
    xp: 6,
    actionLabel: 'Trade',
  },
  {
    id: 'trade_magic_bank',
    station: 'store',
    name: 'Sell Magic Logs',
    description: 'Sell 1 Magic Log from the Ashlands for 45 Gold Coins.',
    cost: { magic: 1 },
    gain: { coins: 45 },
    xp: 12,
    actionLabel: 'Sell',
  },
  {
    id: 'trade_runite_bank',
    station: 'store',
    name: 'Sell Runite Ore',
    description: 'Sell 1 Runite Ore from the Ashlands for 55 Gold Coins.',
    cost: { runite: 1 },
    gain: { coins: 55 },
    xp: 14,
    actionLabel: 'Sell',
  },
  {
    id: 'buy_rations',
    station: 'store',
    name: 'Buy Ration',
    description: 'Pay 8 Gold Coins for 1 Ration (heals 40 HP).',
    cost: { coins: 8 },
    gain: { rations: 1 },
    xp: 2,
    actionLabel: 'Buy',
  },
  {
    id: 'buy_flux',
    station: 'store',
    name: 'Buy Smithing Flux',
    description: 'Pay 14 Gold Coins for 1 Smithing Flux.',
    cost: { coins: 14 },
    gain: { flux: 1 },
    xp: 2,
    actionLabel: 'Buy',
  },
  {
    id: 'buy_raw_fish',
    station: 'store',
    name: 'Buy Raw Fish',
    description: 'Pay 10 Gold Coins for 1 Raw Fish.',
    cost: { coins: 10 },
    gain: { rawFish: 1 },
    xp: 2,
    actionLabel: 'Buy',
  },
  {
    id: 'buy_raw_meat',
    station: 'store',
    name: 'Buy Raw Meat',
    description: 'Pay 12 Gold Coins for 1 Raw Meat.',
    cost: { coins: 12 },
    gain: { rawMeat: 1 },
    xp: 2,
    actionLabel: 'Buy',
  },
  {
    id: 'sell_wood',
    station: 'store',
    name: 'Sell Normal Logs',
    description: 'Sell 1 Normal Log for 4 Gold Coins.',
    cost: { wood: 1 },
    gain: { coins: 4 },
    xp: 4,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_oak',
    station: 'store',
    name: 'Sell Oak Logs',
    description: 'Sell 1 Oak Log for 6 Gold Coins.',
    cost: { oak: 1 },
    gain: { coins: 6 },
    xp: 5,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_willow',
    station: 'store',
    name: 'Sell Willow Logs',
    description: 'Sell 1 Willow Log for 9 Gold Coins.',
    cost: { willow: 1 },
    gain: { coins: 9 },
    xp: 6,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_yew',
    station: 'store',
    name: 'Sell Yew Logs',
    description: 'Sell 1 Yew Log for 14 Gold Coins.',
    cost: { yew: 1 },
    gain: { coins: 14 },
    xp: 8,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_copper',
    station: 'store',
    name: 'Sell Copper Ore',
    description: 'Sell 1 Copper Ore for 4 Gold Coins.',
    cost: { copper: 1 },
    gain: { coins: 4 },
    xp: 4,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_tin',
    station: 'store',
    name: 'Sell Tin Ore',
    description: 'Sell 1 Tin Ore for 4 Gold Coins.',
    cost: { tin: 1 },
    gain: { coins: 4 },
    xp: 4,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_iron',
    station: 'store',
    name: 'Sell Iron Ore',
    description: 'Sell 1 Iron Ore for 8 Gold Coins.',
    cost: { iron: 1 },
    gain: { coins: 8 },
    xp: 6,
    actionLabel: 'Sell',
  },
  {
    id: 'sell_hide',
    station: 'store',
    name: 'Sell Monster Hide',
    description: 'Sell 1 Monster Hide for 7 Gold Coins.',
    cost: { hide: 1 },
    gain: { coins: 7 },
    xp: 5,
    actionLabel: 'Sell',
  },
];

const ALCHEMY_RECIPES: StationRecipe[] = [
  {
    id: 'brew_speed',
    station: 'alchemy',
    name: 'Speed Potion',
    description: 'Brew at the Tavern Alchemy Table: drink for +35% movement speed for 30 seconds.',
    cost: { flux: 2, rawFish: 1 },
    gain: { speedPotion: 1 },
    xp: 26,
    actionLabel: 'Brew',
  },
  {
    id: 'brew_strength',
    station: 'alchemy',
    name: 'Strength Potion',
    description: 'Brew at the Tavern Alchemy Table: drink for +50% melee damage for 30 seconds.',
    cost: { flux: 2, rawMeat: 2 },
    gain: { strengthPotion: 1 },
    xp: 32,
    actionLabel: 'Brew',
  },
];

const FLETCHING_RECIPES: StationRecipe[] = [
  {
    id: 'craft_leather_body',
    station: 'fletching',
    name: 'Leather Body',
    description: 'Body armor: Defense 2, stitched from Cowhide at the Ranger Shed. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv 1.',
    cost: { cowhide: 1, wood: 1 },
    gain: { leatherBody: 1 },
    xp: 14,
    levelReq: { skill: 'crafting', level: 1 },
    actionLabel: 'Craft',
  },
  {
    id: 'craft_leather_legs',
    station: 'fletching',
    name: 'Leather Legs',
    description: 'Leg armor: Defense 1, stitched from Cowhide at the Ranger Shed. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv 1.',
    cost: { cowhide: 1 },
    gain: { leatherLegs: 1 },
    xp: 12,
    levelReq: { skill: 'crafting', level: 1 },
    actionLabel: 'Craft',
  },
  {
    id: 'craft_hard_body',
    station: 'fletching',
    name: 'Hard Leather Body',
    description: 'Body armor: Defense 4. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv 8.',
    cost: { hide: 3, oak: 1 },
    gain: { hardLeatherBody: 1 },
    xp: 30,
    levelReq: { skill: 'crafting', level: 8 },
    actionLabel: 'Craft',
  },
  {
    id: 'craft_hard_legs',
    station: 'fletching',
    name: 'Hard Leather Legs',
    description: 'Leg armor: Defense 3. Goes to your backpack — equip it from Worn Equipment. Requires Crafting Lv 8.',
    cost: { hide: 2, oak: 1 },
    gain: { hardLeatherLegs: 1 },
    xp: 26,
    levelReq: { skill: 'crafting', level: 8 },
    actionLabel: 'Craft',
  },
  {
    id: 'craft_dragonhide_body',
    station: 'fletching',
    name: 'Dragonhide Body',
    description: 'Body armor: Defense 6 and Ranged +3. Requires Crafting Lv 16.',
    cost: { hide: 5, yew: 1 },
    gain: { dragonhideBody: 1 },
    xp: 52,
    levelReq: { skill: 'crafting', level: 16 },
    actionLabel: 'Craft',
  },
  {
    id: 'craft_dragonhide_legs',
    station: 'fletching',
    name: 'Dragonhide Legs',
    description: 'Leg armor: Defense 4 and Ranged +2. Requires Crafting Lv 16.',
    cost: { hide: 4, yew: 1 },
    gain: { dragonhideLegs: 1 },
    xp: 46,
    levelReq: { skill: 'crafting', level: 16 },
    actionLabel: 'Craft',
  },
  {
    id: 'bow_wooden',
    station: 'fletching',
    name: 'Wooden Bow',
    description: 'Ranged weapon: 7 damage, auto-aims enemies up to 22 m ahead. Goes to your backpack — equip it in Main-Hand. Requires Combat Lv 1.',
    cost: { wood: 2 },
    gain: { woodenBow: 1 },
    xp: 18,
    levelReq: { skill: 'combat', level: 1 },
    actionLabel: 'Fletch',
  },
  {
    id: 'bow_oak',
    station: 'fletching',
    name: 'Oak Bow',
    description: 'Ranged weapon: 11 damage, auto-aims enemies up to 22 m ahead. Goes to your backpack — equip it in Main-Hand. Requires Combat Lv 8.',
    cost: { oak: 3, wood: 1 },
    gain: { oakBow: 1 },
    xp: 36,
    levelReq: { skill: 'combat', level: 8 },
    actionLabel: 'Fletch',
  },
  {
    id: 'bow_willow',
    station: 'fletching',
    name: 'Willow Bow',
    description: 'Ranged weapon: 16 damage, auto-aims enemies up to 22 m ahead. Goes to your backpack — equip it in Main-Hand. Requires Combat Lv 15.',
    cost: { willow: 4, oak: 2 },
    gain: { willowBow: 1 },
    xp: 58,
    levelReq: { skill: 'combat', level: 15 },
    actionLabel: 'Fletch',
  },
  {
    id: 'fletch_arrows',
    station: 'fletching',
    name: 'Arrows ×15',
    description: 'Fletch 15 arrows from 1 Normal Log and 3 Feathers at the Ranger Bench. Each bow shot uses 1 arrow for +2 damage.',
    cost: { wood: 1, feathers: 3 },
    gain: { arrows: 15 },
    xp: 14,
    actionLabel: 'Fletch',
  },
  {
    id: 'craft_hide_armor',
    station: 'fletching',
    name: 'Monster-Hide Armor',
    description: 'Stitch Monster-Hide Armor at the Leather Bench. Carry it to reduce incoming damage by 15%.',
    cost: { hide: 3, oak: 2 },
    gain: { hideArmor: 1 },
    xp: 42,
    actionLabel: 'Craft',
  },
];

const QUARTERMASTER_RECIPES: StationRecipe[] = [
  {
    id: 'shield_iron',
    station: 'quartermaster',
    name: 'Iron Shield',
    description: 'Forge an Iron Shield for your backpack: Defense 4, Guard 62% and Parry 0.42s. Requires Combat Lv 5.',
    cost: { ironBar: 3, oak: 2 },
    gain: { ironShield: 1 },
    xp: 45,
    levelReq: { skill: 'combat', level: 5 },
    actionLabel: 'Forge',
  },
  {
    id: 'shield_steel',
    station: 'quartermaster',
    name: 'Steel Shield',
    description: 'Forge a Steel Shield for your backpack: Defense 6, Guard 72% and Parry 0.49s. Requires Combat Lv 12.',
    cost: { steelBar: 4, willow: 2 },
    gain: { steelShield: 1 },
    xp: 80,
    levelReq: { skill: 'combat', level: 12 },
    actionLabel: 'Forge',
  },
  {
    id: 'mining_bounty_iron',
    station: 'quartermaster',
    name: 'Mining Bounty · Iron',
    description: 'Deliver 5 Iron Ore to earn 60 GP and bonus Mining XP.',
    cost: { iron: 5 },
    gain: { coins: 60 },
    xp: 60,
    xpSkill: 'mining',
    actionLabel: 'Claim',
  },
  {
    id: 'mining_bounty_mithril',
    station: 'quartermaster',
    name: 'Mining Bounty · Mithril',
    description: 'Deliver 4 Mithril Ore to earn 130 GP and bonus Mining XP.',
    cost: { mithril: 4 },
    gain: { coins: 130 },
    xp: 110,
    xpSkill: 'mining',
    actionLabel: 'Claim',
  },
  {
    id: 'mining_bounty_runite',
    station: 'quartermaster',
    name: 'Mining Bounty · Runite',
    description: 'Deliver 3 Runite Ore from the Ashlands to earn 260 GP and bonus Mining XP.',
    cost: { runite: 3 },
    gain: { coins: 260 },
    xp: 160,
    xpSkill: 'mining',
    actionLabel: 'Claim',
  },
];

export const STATION_RECIPES: StationRecipe[] = [
  ...ANVIL_RECIPES,
  ...FURNACE_RECIPES,
  ...HEARTH_RECIPES,
  ...CAMPFIRE_RECIPES,
  ...STORE_RECIPES,
  ...SMELTER_RECIPES,
  ...FLETCHING_RECIPES,
  ...QUARTERMASTER_RECIPES,
  ...ALCHEMY_RECIPES,
];

const RECIPE_BY_ID = new Map(STATION_RECIPES.map((recipe) => [recipe.id, recipe]));

export function findRecipe(id: string): StationRecipe | null {
  return RECIPE_BY_ID.get(id) ?? null;
}

export function recipesForStation(station: RecipeStation): StationRecipe[] {
  if (station === 'hearth') return [...HEARTH_RECIPES, ...CAMPFIRE_RECIPES];
  if (station === 'furnace') return FURNACE_RECIPES;
  if (station === 'anvil') return ANVIL_RECIPES;
  if (station === 'store') return STORE_RECIPES;
  if (station === 'bank') return [];
  const list = STATION_RECIPES.filter((recipe) => recipe.station === station);
  return list;
}

export const STATION_COPY: Record<RecipeStation, { title: string; note: string; empty: string }> = {
  anvil: { title: 'SMITHING ANVIL · FULL METAL SETS', note: 'Blacksmith Building · Bronze, Iron, Steel & Mithril', empty: '' },
  furnace: { title: 'SMELTING FURNACE · SMELT BARS', note: 'Blacksmith Building · ore to bars', empty: '' },
  hearth: { title: 'STONE COOKING RANGE · TAVERN FOOD', note: 'Village Tavern · heals more than campfires', empty: '' },
  alchemy: { title: 'ALCHEMY TABLE · POTIONS', note: 'Village Tavern · temporary buffs', empty: '' },
  bank: { title: 'BANK CHEST', note: 'Banked items are safe in the Wilderness', empty: '' },
  store: { title: 'GENERAL STORE · BUY & SELL', note: 'Buy starter gear, food, potions & capes', empty: '' },
  smelter: { title: 'ADVANCED SMELTERY · DOUBLE BATCH', note: 'Highland Dwarf Outpost · faster smelting', empty: '' },
  quartermaster: { title: 'DWARF ARMORER · BUY & SELL', note: 'Highland Dwarf Outpost · armor, shields & bounties', empty: '' },
  fletching: { title: 'RANGER BENCH & QUARTERMASTER · CRAFT & BUY', note: 'Sylvan Ranger Camp · leathers, bows & arrows', empty: '' },
  campfire: { title: 'CAMPFIRE · COOK FISH & MEAT', note: 'Works at every campfire; also cooks Raw Beef & Raw Chicken', empty: '' },
};
