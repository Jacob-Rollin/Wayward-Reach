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
  ['rangerCloak', { slot: 'cape', label: 'Ranger Cloak', attack: 0, defense: 2, ranged: 1 }],
  ['capeRed', { slot: 'cape', label: 'Red Cape', attack: 0, defense: 0, ranged: 0 }],
  ['capeBlue', { slot: 'cape', label: 'Blue Cape', attack: 0, defense: 0, ranged: 0 }],
  ['capeForest', { slot: 'cape', label: 'Forest Cape', attack: 0, defense: 0, ranged: 0 }],
  ['capeGold', { slot: 'cape', label: 'Gilded Cape', attack: 0, defense: 1, ranged: 0 }],
  ['capeMasteryWoodcutting', { slot: 'cape', label: 'Woodcutting Mastery Cape', attack: 0, defense: 2, ranged: 0 }],
  ['capeMasteryMining', { slot: 'cape', label: 'Mining Mastery Cape', attack: 0, defense: 2, ranged: 0 }],
  ['capeMasteryFishing', { slot: 'cape', label: 'Fishing Mastery Cape', attack: 0, defense: 2, ranged: 0 }],
  ['capeMasteryCrafting', { slot: 'cape', label: 'Artisan Mastery Cape', attack: 0, defense: 2, ranged: 0 }],
  ['capeMasteryCombat', { slot: 'cape', label: 'Combat Mastery Cape', attack: 1, defense: 2, ranged: 0 }],
  ['capeMasteryRanged', { slot: 'cape', label: 'Ranged Mastery Cape', attack: 0, defense: 2, ranged: 1 }],
  ['capeMasteryPrayer', { slot: 'cape', label: 'Prayer Mastery Cape', attack: 0, defense: 3, ranged: 0 }],
  ['capeMasterySmithing', { slot: 'cape', label: 'Smithing Mastery Cape', attack: 0, defense: 2, ranged: 0 }],
  ['capeMasteryCooking', { slot: 'cape', label: 'Cooking Mastery Cape', attack: 0, defense: 2, ranged: 0 }],
  ['capeRenown', { slot: 'cape', label: 'Renown Cape', attack: 0, defense: 1, ranged: 0 }],
  ['capeHeroic', { slot: 'cape', label: 'Heroic Cape', attack: 0, defense: 2, ranged: 0 }],
  // Cross-world hybrid gear crafted at the Cyber-Forge.
  ['plasmaBlade', { slot: 'mainhand', label: 'Plasma Blade', attack: 34, defense: 0, ranged: 0, weaponStyle: 'sword' }],
  ['deflectorShield', { slot: 'offhand', label: 'Deflector Shield', attack: 0, defense: 12, ranged: 0, shieldTier: 'mithril' }],
  ['thrusterBoots', { slot: 'legs', label: 'Thruster Dash Boots', attack: 0, defense: 5, ranged: 0 }],
  ['harvesterDrone', { slot: 'cape', label: 'Auto-Harvester Companion Drone', attack: 0, defense: 2, ranged: 0 }],
  // Signature boss-forged and endgame hybrid gear.
  ['entwoodLongbow', { slot: 'mainhand', label: 'Entwood Longbow', attack: 0, defense: 0, ranged: 27, weaponStyle: 'bow', bowKind: 'willow' }],
  ['serratedCleaver', { slot: 'mainhand', label: 'Serrated Cleaver', attack: 24, defense: 0, ranged: 0, weaponStyle: 'sword' }],
  ['bulwarkTowerShield', { slot: 'offhand', label: 'Bulwark Tower Shield', attack: 0, defense: 16, ranged: 0, shieldTier: 'titanium' }],
  ['dragonscalePlate', { slot: 'body', label: 'Dragonscale Plate Armor', attack: 0, defense: 24, ranged: 0 }],
  ['aetherRuniteSword', { slot: 'mainhand', label: 'Aether-Runite Blade', attack: 42, defense: 0, ranged: 0, weaponStyle: 'sword' }],
  ['aetherRuniteShield', { slot: 'offhand', label: 'Aether-Runite Ward', attack: 0, defense: 18, ranged: 0, shieldTier: 'titanium' }],
  ['aetherRunitePlatebody', { slot: 'body', label: 'Aether-Runite Cuirass', attack: 0, defense: 26, ranged: 0 }],
  ['aetherRunitePlatelegs', { slot: 'legs', label: 'Aether-Runite Greaves', attack: 0, defense: 16, ranged: 0 }],
];

const METAL_TIERS: Array<{ id: 'bronze' | 'iron' | 'steel' | 'mithril' | 'titanium'; label: string }> = [
  { id: 'bronze', label: 'Bronze' },
  { id: 'iron', label: 'Iron' },
  { id: 'steel', label: 'Steel' },
  { id: 'mithril', label: 'Mithril' },
  { id: 'titanium', label: 'Titanium' },
];
METAL_TIERS.forEach(({ id, label }, index) => {
  const rank = index + 1;
  const dmg = [5, 9, 14, 20, 28][index];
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
  'bronzeHatchet', 'ironHatchet', 'steelHatchet', 'mithrilHatchet', 'titaniumHatchet',
  'bronzePickaxe', 'ironPickaxe', 'steelPickaxe', 'mithrilPickaxe', 'titaniumPickaxe',
  'fishingRod', 'fishingNet',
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

export interface ArmorSetBonus {
  id: string;
  label: string;
  detail: string;
  defenseMult: number;
  maxHpMult: number;
  rangedSpeedMult: number;
  rangedCritBonus: number;
  spellPowerMult: number;
  manaRegenMult: number;
}

/** Matching Head + Body + Legs of one tier/class unlock a full armor set bonus. */
export function armorSetBonus(worn: WornEquipment): ArmorSetBonus | null {
  const head = worn.head ?? '';
  const body = worn.body ?? '';
  const legs = worn.legs ?? '';
  for (const tier of ['bronze', 'iron', 'steel', 'mithril', 'runite', 'titanium']) {
    const id = tier === 'runite' ? 'runite' : tier;
    const helm = tier === 'runite' ? 'runiteHelmet' : `${id}Helmet`;
    const plate = tier === 'runite' ? 'runitePlatebody' : `${id}Platebody`;
    const greaves = tier === 'runite' ? 'runitePlatelegs' : `${id}Platelegs`;
    if ((head === helm && body === plate && legs === greaves) ||
        (body === plate && legs === greaves && /^(dragonscalePlate|aetherRunitePlatebody)$/.test(body) && head === helm)) {
      const label = `${tier[0].toUpperCase()}${tier.slice(1)} Set Bonus`;
      return { id, label, detail: '+12% Defense & +5% Max HP', defenseMult: 1.12, maxHpMult: 1.05, rangedSpeedMult: 1, rangedCritBonus: 0, spellPowerMult: 1, manaRegenMult: 1 };
    }
  }
  for (const hide of ['leather', 'hardLeather', 'dragonhide']) {
    if (body === `${hide}Body` && legs === `${hide}Legs` && /^(leather|hardLeather|dragonhide|ranger)(Helmet|Coif|Hat)$/.test(head)) {
      const label = hide === 'leather' ? 'Full Ranger Set Bonus' : hide === 'hardLeather' ? 'Full Ranger Set Bonus' : 'Full Dragonhide Ranger Set Bonus';
      return { id: 'ranger', label, detail: '+12% Ranged Speed & Crit', defenseMult: 1, maxHpMult: 1, rangedSpeedMult: 1.12, rangedCritBonus: 0.12, spellPowerMult: 1, manaRegenMult: 1 };
    }
  }
  if (/^(wizard|mage|arcane)(Hat|Helmet|Hood)$/.test(head) && /(Robe|Body)$/.test(body) && /(Robe|Legs|Skirt)$/.test(legs)) {
    return { id: 'mage', label: 'Full Mage Set Bonus', detail: '+15% Spell Power & Mana Regen', defenseMult: 1, maxHpMult: 1, rangedSpeedMult: 1, rangedCritBonus: 0, spellPowerMult: 1.15, manaRegenMult: 1.15 };
  }
  return null;
}

export function gearStatText(def: EquipDef): string {
  const parts: string[] = [];
  if (def.attack > 0) parts.push(`Attack ${def.attack}`);
  if (def.ranged > 0) parts.push(`Ranged ${def.ranged}`);
  if (def.defense > 0) parts.push(`Defense ${def.defense}`);
  if (parts.length === 0) parts.push('Cosmetic');
  return parts.join(' · ');
}
