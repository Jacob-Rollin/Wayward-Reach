// Worn equipment slots, definitions and stat totals.

import type { BowKind, GearTier, ShieldTier } from './types';
import type { InventoryKey } from './inventory';

export type WornSlot = 'head' | 'body' | 'legs' | 'mainhand' | 'offhand' | 'cape';
export type WornEquipment = Record<WornSlot, InventoryKey | null>;

export const EQUIP_SLOT_ORDER: WornSlot[] = ['head', 'body', 'legs', 'mainhand', 'offhand', 'cape'];
export const EQUIP_SLOT_LABELS: Record<WornSlot, string> = {
  head: 'Head',
  body: 'Body',
  legs: 'Legs',
  mainhand: 'Main-Hand Weapon',
  offhand: 'Off-Hand Shield',
  cape: 'Cape',
};

export interface EquipDef {
  slot: WornSlot;
  label: string;
  attack: number;
  defense: number;
  ranged: number;
  swordTier?: GearTier;
  weaponStyle?: 'sword' | 'dagger' | 'wooden' | 'bow';
  bowKind?: BowKind;
  shieldTier?: ShieldTier;
}

const EQUIP_LIST: Array<[InventoryKey, EquipDef]> = [
  ['woodenSword', { slot: 'mainhand', label: 'Wooden Sword', attack: 4, defense: 0, ranged: 0, weaponStyle: 'wooden' }],
  ['bronzeDagger', { slot: 'mainhand', label: 'Bronze Dagger', attack: 6, defense: 0, ranged: 0, weaponStyle: 'dagger' }],
  ['woodenBow', { slot: 'mainhand', label: 'Wooden Bow', attack: 0, defense: 0, ranged: 7, weaponStyle: 'bow', bowKind: 'wooden' }],
  ['oakBow', { slot: 'mainhand', label: 'Oak Bow', attack: 0, defense: 0, ranged: 11, weaponStyle: 'bow', bowKind: 'oak' }],
  ['willowBow', { slot: 'mainhand', label: 'Willow Bow', attack: 0, defense: 0, ranged: 16, weaponStyle: 'bow', bowKind: 'willow' }],
  ['leatherBody', { slot: 'body', label: 'Leather Body', attack: 0, defense: 2, ranged: 0 }],
  ['leatherLegs', { slot: 'legs', label: 'Leather Legs', attack: 0, defense: 1, ranged: 0 }],
  ['hardLeatherBody', { slot: 'body', label: 'Hard Leather Body', attack: 0, defense: 4, ranged: 0 }],
  ['hardLeatherLegs', { slot: 'legs', label: 'Hard Leather Legs', attack: 0, defense: 3, ranged: 0 }],
  ['dragonhideBody', { slot: 'body', label: 'Dragonhide Body', attack: 0, defense: 6, ranged: 3 }],
  ['dragonhideLegs', { slot: 'legs', label: 'Dragonhide Legs', attack: 0, defense: 4, ranged: 2 }],
  ['capeRed', { slot: 'cape', label: 'Red Cape', attack: 0, defense: 0, ranged: 0 }],
  ['capeBlue', { slot: 'cape', label: 'Blue Cape', attack: 0, defense: 0, ranged: 0 }],
  ['capeForest', { slot: 'cape', label: 'Forest Cape', attack: 0, defense: 0, ranged: 0 }],
  ['capeGold', { slot: 'cape', label: 'Gilded Cape', attack: 0, defense: 1, ranged: 0 }],
];

const METAL_TIERS: Array<{ id: 'bronze' | 'iron' | 'steel' | 'mithril'; label: string }> = [
  { id: 'bronze', label: 'Bronze' },
  { id: 'iron', label: 'Iron' },
  { id: 'steel', label: 'Steel' },
  { id: 'mithril', label: 'Mithril' },
];
METAL_TIERS.forEach(({ id, label }, index) => {
  const rank = index + 1;
  const dmg = [5, 9, 14, 20][index];
  EQUIP_LIST.push(
    [`${id}Sword` as InventoryKey, { slot: 'mainhand', label: `${label} Sword`, attack: dmg, defense: 0, ranged: 0, swordTier: id, weaponStyle: 'sword' }],
    [`${id}Shield` as InventoryKey, { slot: 'offhand', label: `${label} Shield`, attack: 0, defense: rank * 2, ranged: 0, shieldTier: id }],
    [`${id}Helmet` as InventoryKey, { slot: 'head', label: `${label} Helmet`, attack: 0, defense: rank * 2, ranged: 0 }],
    [`${id}Platebody` as InventoryKey, { slot: 'body', label: `${label} Platebody`, attack: 0, defense: rank * 4 + 1, ranged: 0 }],
    [`${id}Platelegs` as InventoryKey, { slot: 'legs', label: `${label} Platelegs`, attack: 0, defense: rank * 2 + 1, ranged: 0 }],
  );
});

export const EQUIP_DEFS: Partial<Record<InventoryKey, EquipDef>> = Object.fromEntries(EQUIP_LIST);
export const TOOL_KEYS: InventoryKey[] = [
  'bronzeHatchet', 'ironHatchet', 'steelHatchet', 'mithrilHatchet',
  'bronzePickaxe', 'ironPickaxe', 'steelPickaxe', 'mithrilPickaxe',
];
const TOOL_KEY_SET = new Set<string>(TOOL_KEYS);

export function isEquippableKey(key: unknown): key is InventoryKey {
  return typeof key === 'string' && Boolean(EQUIP_DEFS[key as InventoryKey]);
}

export function isToolKey(key: unknown): key is InventoryKey {
  return typeof key === 'string' && TOOL_KEY_SET.has(key);
}

export function defaultWorn(): WornEquipment {
  return { head: null, body: null, legs: null, mainhand: null, offhand: null, cape: null };
}

export function sanitizeWorn(raw: unknown): WornEquipment {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const worn = defaultWorn();
  for (const slot of EQUIP_SLOT_ORDER) {
    const key = value[slot];
    if (isEquippableKey(key) && EQUIP_DEFS[key]?.slot === slot) worn[slot] = key;
  }
  return worn;
}

export interface GearStatTotals {
  attack: number;
  defense: number;
  ranged: number;
}

export function gearStats(worn: WornEquipment): GearStatTotals {
  const totals: GearStatTotals = { attack: 0, defense: 0, ranged: 0 };
  for (const slot of EQUIP_SLOT_ORDER) {
    const key = worn[slot];
    if (!key) continue;
    const def = EQUIP_DEFS[key];
    if (!def) continue;
    totals.attack += def.attack;
    totals.defense += def.defense;
    totals.ranged += def.ranged;
  }
  return totals;
}

export function gearStatText(def: EquipDef): string {
  const parts: string[] = [];
  if (def.attack > 0) parts.push(`Attack ${def.attack}`);
  if (def.ranged > 0) parts.push(`Ranged ${def.ranged}`);
  if (def.defense > 0) parts.push(`Defense ${def.defense}`);
  if (parts.length === 0) parts.push('Cosmetic');
  return parts.join(' · ');
}
