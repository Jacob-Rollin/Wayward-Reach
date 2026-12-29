// Two-way buy and sell shop catalogs and trades.

import { canAddInventory, isInventoryKey, type InventoryKey, type PartyInventory } from './inventory';

export type ShopId = 'store' | 'quartermaster' | 'provisioner' | 'fletching' | 'mastery' | 'tech';

export interface ShopEntry {
  key: InventoryKey;
  amount: number;
  price: number;
}

export const SHOP_COPY: Record<ShopId, { title: string; note: string; description: string }> = {
  store: {
    title: 'GENERAL STORE Â· BUY & SELL',
    note: 'Emberwood Village Â· anyone can sell items here',
    description: 'Merchant Pip sells Fishing Rods, Bronze Hatchets, Bronze Pickaxes, Arrows, starter weapons, potions, cooked food and cosmetic capes for Gold Coins. Sell any backpack item for GP.',
  },
  quartermaster: {
    title: 'DWARF ARMORER Â· BUY & SELL',
    note: 'Highland Dwarf Outpost Â· armor and shields',
    description: 'Buy metal armor, shields and weapons from the Dwarf Armorer. Sell any backpack item for GP.',
  },
  provisioner: {
    title: "MINER'S REST · PROVISIONER SHOP",
    note: 'Dwarven Provisioner · mining & travel supplies',
    description: "Brakk Copperkettle sells cooked food, Vitality Potions, mining pickaxes, Coal, Torches and Hearthstone Recall Charges. Sell any backpack item for GP.",
  },
  fletching: {
    title: 'RANGER BENCH & QUARTERMASTER Â· BUY & SELL',
    note: 'Sylvan Ranger Camp Â· bows, leathers and arrows',
    description: 'Buy bows, arrows, leather armor and capes from the Ranger Quartermaster. Sell any backpack item for GP.',
  },
  mastery: {
    title: 'SKILL GUILD YARD Â· MASTERY CAPES',
    note: '9 Lv 50 mastery capes Â· buy each one when its skill reaches Lv 50',
    description: 'Buy any of the 9 Level 50 Mastery Skill Capes once its skill reaches Lv 50. Each cape has its own colour, trim and passive perk.',
  },
  tech: {
    title: 'SCRAPYARD SANCTUARY Â· TECH VENDOR',
    note: 'Iron Lattice components, ores, bars and supplies',
    description: 'Buy scrap, coils, gears, circuit boards, coal, bars, shards, rations and potions. Sell any backpack item for GP.',
  },
};

export const SHOP_DEFS: Record<ShopId, ShopEntry[]> = {
  store: [
    { key: 'woodenSword', amount: 1, price: 20 },
    { key: 'bronzeDagger', amount: 1, price: 24 },
    { key: 'fishingRod', amount: 1, price: 25 },
    { key: 'fishingNet', amount: 1, price: 15 },
    { key: 'shears', amount: 1, price: 28 },
    { key: 'bronzeHatchet', amount: 1, price: 30 },
    { key: 'bronzePickaxe', amount: 1, price: 30 },
    { key: 'arrows', amount: 5, price: 12 },
    { key: 'rations', amount: 1, price: 8 },
    { key: 'cookedShrimp', amount: 1, price: 10 },
    { key: 'cookedTrout', amount: 1, price: 14 },
    { key: 'cookedFish', amount: 1, price: 12 },
    { key: 'cookedMeat', amount: 1, price: 15 },
    { key: 'cookedChicken', amount: 1, price: 12 },
    { key: 'cookedBeef', amount: 1, price: 16 },
    { key: 'roastShrimp', amount: 1, price: 18 },
    { key: 'roastTrout', amount: 1, price: 24 },
    { key: 'roastLobster', amount: 1, price: 32 },
    { key: 'speedPotion', amount: 1, price: 35 },
    { key: 'strengthPotion', amount: 1, price: 35 },
    { key: 'vialOfWater', amount: 1, price: 6 },
    { key: 'sugar', amount: 1, price: 5 },
    { key: 'wheatFlour', amount: 1, price: 7 },
    { key: 'capeRed', amount: 1, price: 40 },
    { key: 'capeBlue', amount: 1, price: 40 },
    { key: 'capeForest', amount: 1, price: 40 },
    { key: 'capeGold', amount: 1, price: 80 },
  ],
  quartermaster: [
    { key: 'bronzeHelmet', amount: 1, price: 30 },
    { key: 'ironHelmet', amount: 1, price: 55 },
    { key: 'steelHelmet', amount: 1, price: 95 },
    { key: 'mithrilHelmet', amount: 1, price: 150 },
    { key: 'bronzePlatebody', amount: 1, price: 50 },
    { key: 'ironPlatebody', amount: 1, price: 95 },
    { key: 'steelPlatebody', amount: 1, price: 160 },
    { key: 'mithrilPlatebody', amount: 1, price: 260 },
    { key: 'bronzePlatelegs', amount: 1, price: 40 },
    { key: 'ironPlatelegs', amount: 1, price: 75 },
    { key: 'steelPlatelegs', amount: 1, price: 125 },
    { key: 'mithrilPlatelegs', amount: 1, price: 210 },
    { key: 'bronzeShield', amount: 1, price: 35 },
    { key: 'ironShield', amount: 1, price: 60 },
    { key: 'steelShield', amount: 1, price: 100 },
    { key: 'mithrilShield', amount: 1, price: 170 },
    { key: 'bronzeSword', amount: 1, price: 30 },
    { key: 'ironSword', amount: 1, price: 55 },
    { key: 'steelSword', amount: 1, price: 95 },
    { key: 'mithrilSword', amount: 1, price: 160 },
    { key: 'capeGold', amount: 1, price: 90 },
  ],
  provisioner: [
    { key: 'cookedTrout', amount: 1, price: 14 },
    { key: 'berryPie', amount: 1, price: 24 },
    { key: 'vitalityPotion', amount: 1, price: 28 },
    { key: 'ironPickaxe', amount: 1, price: 90 },
    { key: 'steelPickaxe', amount: 1, price: 150 },
    { key: 'coal', amount: 5, price: 45 },
    { key: 'torches', amount: 5, price: 16 },
    { key: 'hearthstoneRecall', amount: 1, price: 45 },
  ],
  fletching: [
    { key: 'woodenBow', amount: 1, price: 30 },
    { key: 'oakBow', amount: 1, price: 60 },
    { key: 'willowBow', amount: 1, price: 110 },
    { key: 'arrows', amount: 15, price: 24 },
    { key: 'leatherBody', amount: 1, price: 38 },
    { key: 'leatherLegs', amount: 1, price: 32 },
    { key: 'hardLeatherBody', amount: 1, price: 70 },
    { key: 'hardLeatherLegs', amount: 1, price: 58 },
    { key: 'dragonhideBody', amount: 1, price: 130 },
    { key: 'dragonhideLegs', amount: 1, price: 105 },
    { key: 'capeForest', amount: 1, price: 45 },
    { key: 'capeBlue', amount: 1, price: 45 },
  ],
  tech: [
    { key: 'scrap', amount: 2, price: 18 },
    { key: 'copperCoil', amount: 1, price: 38 },
    { key: 'gear', amount: 1, price: 32 },
    { key: 'circuitBoard', amount: 1, price: 44 },
    { key: 'coal', amount: 2, price: 26 },
    { key: 'titaniumBar', amount: 1, price: 120 },
    { key: 'aetherShard', amount: 1, price: 95 },
    { key: 'rations', amount: 2, price: 14 },
    { key: 'speedPotion', amount: 1, price: 42 },
    { key: 'strengthPotion', amount: 1, price: 42 },
  ],
  mastery: [
    { key: 'capeMasteryWoodcutting', amount: 1, price: 25000 },
    { key: 'capeMasteryMining', amount: 1, price: 25000 },
    { key: 'capeMasteryFishing', amount: 1, price: 25000 },
    { key: 'capeMasteryCrafting', amount: 1, price: 25000 },
    { key: 'capeMasteryCombat', amount: 1, price: 25000 },
    { key: 'capeMasteryRanged', amount: 1, price: 25000 },
    { key: 'capeMasteryPrayer', amount: 1, price: 25000 },
    { key: 'capeMasterySmithing', amount: 1, price: 25000 },
    { key: 'capeMasteryCooking', amount: 1, price: 25000 },
  ],
};

export const SELL_PRICES: Partial<Record<InventoryKey, number>> = {
  shears: 12, rawWool: 6, ballOfWool: 18, bowstring: 16, paddedLining: 24, rangerCloak: 85,
  wood: 4, oak: 6, willow: 9, yew: 14, magic: 45,
  copper: 4, tin: 4, iron: 8, mithril: 20, runite: 55,
  flux: 7, bronzeBar: 8, ironBar: 14, steelBar: 24, mithrilBar: 42, runiteBar: 70,
  rawFish: 5, rawMeat: 6, shrimp: 4, trout: 8, lobster: 16, deepRay: 90,
  fishingRod: 10, fishingNet: 7,
  rations: 4, cookedFish: 7, cookedMeat: 8, heartyRation: 18,
  cookedShrimp: 6, cookedTrout: 11, cookedLobster: 22,
  roastShrimp: 12, roastTrout: 18, roastLobster: 28,
  rawBeef: 6, rawChicken: 4, cookedBeef: 12, cookedChicken: 8,
  bones: 3, hide: 7, cowhide: 8, feathers: 2, arrows: 1, hideArmor: 25, speedPotion: 16, strengthPotion: 16,
  scrap: 6, copperCoil: 18, coal: 12, gear: 15, circuitBoard: 22, aetherShard: 45, overchargedCapacitor: 250,
  swordfish: 55, cookedSwordfish: 95, titanium: 22, aetherCrystal: 40, overclockedCore: 80, titaniumBar: 95,
  plasmaBlade: 420, deflectorShield: 380, thrusterBoots: 300, harvesterDrone: 360,
  woodenSword: 9, bronzeDagger: 11,
  bronzeSword: 10, ironSword: 20, steelSword: 34, mithrilSword: 55, titaniumSword: 85,
  bronzeHatchet: 10, ironHatchet: 20, steelHatchet: 34, mithrilHatchet: 55, titaniumHatchet: 85,
  bronzePickaxe: 10, ironPickaxe: 20, steelPickaxe: 34, mithrilPickaxe: 55, titaniumPickaxe: 85,
  woodenBow: 15, oakBow: 30, willowBow: 55,
  bronzeShield: 12, ironShield: 22, steelShield: 36, mithrilShield: 60, titaniumShield: 95,
  bronzeHelmet: 10, ironHelmet: 20, steelHelmet: 34, mithrilHelmet: 56, titaniumHelmet: 90,
  bronzePlatebody: 18, ironPlatebody: 34, steelPlatebody: 58, mithrilPlatebody: 95, titaniumPlatebody: 150,
  bronzePlatelegs: 14, ironPlatelegs: 28, steelPlatelegs: 48, mithrilPlatelegs: 78, titaniumPlatelegs: 120,
  leatherBody: 14, leatherLegs: 11, hardLeatherBody: 26, hardLeatherLegs: 21,
  dragonhideBody: 50, dragonhideLegs: 40,
  capeRed: 20, capeBlue: 20, capeForest: 20, capeGold: 40,
  capeMasteryWoodcutting: 500, capeMasteryMining: 500, capeMasteryFishing: 500, capeMasteryCrafting: 500, capeMasteryCombat: 500, capeMasteryRanged: 500, capeMasteryPrayer: 500, capeMasterySmithing: 500, capeMasteryCooking: 500,
  capeRenown: 0, capeHeroic: 0,
  vialOfWater: 3, sugar: 2, wheatFlour: 4, wheat: 3, redberries: 3, sunleaf: 4, glowberry: 8, ironbarkMoss: 8, firepepper: 12,
  thickSpiderSilk: 12, crushedShellPowder: 12, cursedDust: 18, nanoRepairGel: 24, plasmaCells: 40,
  livingHeartwood: 120, warlordsWhetstone: 120, runicGeode: 120, necroticPhylactery: 150, dragonfireScale: 200, voidSigil: 300, gyroStabilizer: 280, singularityCore: 320,
  metalScraps: 8, aetherDust: 18, reinforcedBowstrings: 45,
  torches: 4, hearthstoneRecall: 20, vitalityPotion: 18, ironskinPotion: 28, regenerationDraught: 38, aetherSurgePotion: 60, stoneskinElixir: 40, lichLeechElixir: 90,
  berryPie: 18, herbFishStew: 34, spicedHuntersRoast: 48,
  entwoodLongbow: 260, serratedCleaver: 260, bulwarkTowerShield: 260, dragonscalePlate: 420,
  aetherRuniteSword: 720, aetherRuniteShield: 680, aetherRunitePlatebody: 760, aetherRunitePlatelegs: 620,
};

export function sellPrice(key: InventoryKey): number {
  if (key === 'coins') return 0;
  return SELL_PRICES[key] ?? 2;
}

export interface ShopTradeResult {
  ok: boolean;
  reason?: string;
  cost?: number;
  gained?: number;
}

function shopClamp(value: unknown, min: number, max: number): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** Applies one buy bundle or sell action to the shared backpack. */
export function applyShopTrade(
  direction: 'buy' | 'sell',
  shop: ShopId,
  rawKey: string,
  amount: number,
  inventory: PartyInventory,
): ShopTradeResult {
  if (!isInventoryKey(rawKey)) return { ok: false, reason: 'Unknown item' };
  const key = rawKey;
  if (direction === 'buy') {
    const entry = (SHOP_DEFS[shop] ?? []).find((item) => item.key === key);
    if (!entry) return { ok: false, reason: 'Not sold here' };
    const bundles = shopClamp(amount, 1, 10);
    const cost = entry.price * bundles;
    const qty = entry.amount * bundles;
    if (inventory.coins < cost) return { ok: false, reason: 'Not enough GP' };
    if (!canAddInventory(inventory, key, qty)) return { ok: false, reason: 'Backpack full (28 slots)' };
    inventory.coins -= cost;
    inventory[key] = Math.min(9999, inventory[key] + qty);
    return { ok: true, cost, gained: qty };
  }
  if (key === 'coins') return { ok: false, reason: 'Coins cannot be sold' };
  const qty = Math.min(shopClamp(amount, 1, 9999), inventory[key]);
  if (qty <= 0) return { ok: false, reason: 'Nothing to sell' };
  const price = sellPrice(key);
  if (price <= 0) return { ok: false, reason: 'Cannot be sold' };
  inventory[key] -= qty;
  inventory.coins = Math.min(999999, inventory.coins + price * qty);
  return { ok: true, gained: price * qty };
}
