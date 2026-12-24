// Two-way buy and sell shop catalogs and trades.

import { canAddInventory, isInventoryKey, type InventoryKey, type PartyInventory } from './inventory';

export type ShopId = 'store' | 'quartermaster' | 'fletching';

export interface ShopEntry {
  key: InventoryKey;
  amount: number;
  price: number;
}

export const SHOP_COPY: Record<ShopId, { title: string; note: string; description: string }> = {
  store: {
    title: 'GENERAL STORE · BUY & SELL',
    note: 'Emberwood Village · anyone can sell items here',
    description: 'Buy starter weapons, arrows, potions, cooked food and cosmetic capes with Gold Coins. Sell any backpack item for GP.',
  },
  quartermaster: {
    title: 'DWARF ARMORER · BUY & SELL',
    note: 'Highland Dwarf Outpost · armor and shields',
    description: 'Buy metal armor, shields and weapons from the Dwarf Armorer. Sell any backpack item for GP.',
  },
  fletching: {
    title: 'RANGER BENCH & QUARTERMASTER · BUY & SELL',
    note: 'Sylvan Ranger Camp · bows, leathers and arrows',
    description: 'Buy bows, arrows, leather armor and capes from the Ranger Quartermaster. Sell any backpack item for GP.',
  },
};

export const SHOP_DEFS: Record<ShopId, ShopEntry[]> = {
  store: [
    { key: 'woodenSword', amount: 1, price: 20 },
    { key: 'bronzeDagger', amount: 1, price: 24 },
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
};

export const SELL_PRICES: Partial<Record<InventoryKey, number>> = {
  wood: 4, oak: 6, willow: 9, yew: 14, magic: 45,
  copper: 4, tin: 4, iron: 8, mithril: 20, runite: 55,
  flux: 7, bronzeBar: 8, ironBar: 14, steelBar: 24, mithrilBar: 42, runiteBar: 70,
  rawFish: 5, rawMeat: 6, shrimp: 4, trout: 8, lobster: 16,
  rations: 4, cookedFish: 7, cookedMeat: 8, heartyRation: 18,
  cookedShrimp: 6, cookedTrout: 11, cookedLobster: 22,
  roastShrimp: 12, roastTrout: 18, roastLobster: 28,
  rawBeef: 6, rawChicken: 4, cookedBeef: 12, cookedChicken: 8,
  bones: 3, hide: 7, cowhide: 8, feathers: 2, arrows: 1, hideArmor: 25, speedPotion: 16, strengthPotion: 16,
  woodenSword: 9, bronzeDagger: 11,
  bronzeSword: 10, ironSword: 20, steelSword: 34, mithrilSword: 55,
  bronzeHatchet: 10, ironHatchet: 20, steelHatchet: 34, mithrilHatchet: 55,
  bronzePickaxe: 10, ironPickaxe: 20, steelPickaxe: 34, mithrilPickaxe: 55,
  woodenBow: 15, oakBow: 30, willowBow: 55,
  bronzeShield: 12, ironShield: 22, steelShield: 36, mithrilShield: 60,
  bronzeHelmet: 10, ironHelmet: 20, steelHelmet: 34, mithrilHelmet: 56,
  bronzePlatebody: 18, ironPlatebody: 34, steelPlatebody: 58, mithrilPlatebody: 95,
  bronzePlatelegs: 14, ironPlatelegs: 28, steelPlatelegs: 48, mithrilPlatelegs: 78,
  leatherBody: 14, leatherLegs: 11, hardLeatherBody: 26, hardLeatherLegs: 21,
  dragonhideBody: 50, dragonhideLegs: 40,
  capeRed: 20, capeBlue: 20, capeForest: 20, capeGold: 40,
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
