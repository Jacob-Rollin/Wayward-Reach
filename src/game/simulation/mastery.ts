// Level 50 Mastery Skill Capes: colours, perks, prices and helpers.
import type { WornEquipment } from './equipment';
import type { InventoryKey } from './inventory';
import type { SkillName } from './types';

export const MASTERY_CAPE_LEVEL = 50;

export interface MasteryCapeDef {
  key: InventoryKey;
  skill: SkillName;
  label: string;
  short: string;
  color: string;
  trim: number;
  perk: string;
  price: number;
}

/** Nine Mastery Capes sold at the Skill Guild Yard; every cape unlocks once its skill reaches Lv 50. */
export const MASTERY_CAPES: MasteryCapeDef[] = [
  {
    key: 'capeMasteryWoodcutting',
    skill: 'woodcutting',
    label: 'Woodcutting Mastery Cape',
    short: 'Woodcut Cape',
    color: '#3f8a4a',
    trim: 0x9fe08a,
    perk: '+20% chance for double logs when chopping trees.',
    price: 25000,
  },
  {
    key: 'capeMasteryMining',
    skill: 'mining',
    label: 'Mining Mastery Cape',
    short: 'Mining Cape',
    color: '#5d7d99',
    trim: 0x7df3ff,
    perk: '+20% chance for double ore when mining rocks.',
    price: 25000,
  },
  {
    key: 'capeMasteryFishing',
    skill: 'fishing',
    label: 'Fishing Mastery Cape',
    short: 'Fishing Cape',
    color: '#2f8f9a',
    trim: 0xaef3ff,
    perk: '+20% chance for a double catch when fishing.',
    price: 25000,
  },
  {
    key: 'capeMasteryCrafting',
    skill: 'crafting',
    label: 'Artisan Mastery Cape',
    short: 'Artisan Cape',
    color: '#8a5a32',
    trim: 0xf2c65c,
    perk: 'Zero-burn cooking and +15% chance to save materials at Anvils, Forges and Campfires.',
    price: 25000,
  },
  {
    key: 'capeMasteryCombat',
    skill: 'combat',
    label: 'Combat Mastery Cape',
    short: 'Combat Cape',
    color: '#8f2f2f',
    trim: 0xffd36e,
    perk: '+10% critical chance and +10% Perfect Parry window.',
    price: 25000,
  },
  {
    key: 'capeMasteryRanged',
    skill: 'ranged',
    label: 'Ranged Mastery Cape',
    short: 'Ranged Cape',
    color: '#2f6a4a',
    trim: 0xffe29a,
    perk: '+10% critical chance and 25% chance to save an arrow when shooting.',
    price: 25000,
  },
  {
    key: 'capeMasterySmithing',
    skill: 'crafting',
    label: 'Smithing Mastery Cape',
    short: 'Smithing Cape',
    color: '#8c6a3a',
    trim: 0xffe08a,
    perk: '+20% chance to smelt an extra bar at a Furnace or Cyber-Forge.',
    price: 25000,
  },
  {
    key: 'capeMasteryCooking',
    skill: 'crafting',
    label: 'Cooking Mastery Cape',
    short: 'Cooking Cape',
    color: '#b5652e',
    trim: 0xffd2a0,
    perk: '+20% chance to cook an extra portion at a Hearth or Campfire.',
    price: 25000,
  },
  {
    key: 'capeMasteryPrayer',
    skill: 'prayer',
    label: 'Prayer Mastery Cape',
    short: 'Prayer Cape',
    color: '#5b3fa0',
    trim: 0xe6dcff,
    perk: '+50% Prayer XP from burying bones and +30s Prayer buff duration.',
    price: 25000,
  },
];

export const MASTERY_CAPE_BY_KEY: Partial<Record<InventoryKey, MasteryCapeDef>> = Object.fromEntries(
  MASTERY_CAPES.map((cape) => [cape.key, cape]),
);

export function masteryCapeFor(skill: SkillName): MasteryCapeDef | undefined {
  return MASTERY_CAPES.find((cape) => cape.skill === skill);
}

/** True only for the primary cape of a skill (extra crafting capes have their own hooks). */
export function hasMasteryCape(worn: WornEquipment, skill: SkillName): boolean {
  const key = worn.cape;
  const cape = key ? MASTERY_CAPE_BY_KEY[key] : undefined;
  return Boolean(cape && cape.skill === skill && cape.key === masteryCapeFor(skill)?.key);
}
