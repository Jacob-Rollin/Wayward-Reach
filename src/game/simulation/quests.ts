// Quest definitions and progress views for the Emberwood Frontier, Awakening of
// the Iron Lattice and The Iron Lattice storylines.

import type { SkillName } from './types';
import type { InventoryKey } from './inventory';

export type QuestMetric =
  | 'fish'
  | 'logs'
  | 'cookFish'
  | 'mineCopper'
  | 'mineTin'
  | 'mineIron'
  | 'cookMinerMeal'
  | 'gatherRedberries'
  | 'smeltBronze'
  | 'smithBronzeSword'
  | 'gatherCowhide'
  | 'gatherFeathers'
  | 'buryBones'
  | 'craftShortbow'
  | 'craftBronzeArrows'
  | 'shearSheep'
  | 'spinWool'
  | 'bankDeposit'
  | 'perfectParry'
  | 'goblins'
  | 'scoutDroneLens'
  | 'ancientSchematic'
  | 'smeltMithril'
  | 'stoneGolemCore'
  | 'craftCapacitor'
  | 'dormantMechMatrix'
  | 'craftRiftBeacon'
  | 'placeRiftBeacon'
  | 'salvageScrap'
  | 'mineTitanium'
  | 'mineMithril'
  | 'watchtowerSkeleton'
  | 'fallenStarShard'
  | 'mistshoreFish'
  | 'cookMistshoreFish'
  | 'rogueTurretCore'
  | 'collectPlasma'
  | 'defeatOverlordPrime';

export interface QuestObjectiveDef {
  id: string;
  label: string;
  metric: QuestMetric;
  target: number;
}

export interface QuestDef {
  id: string;
  act: 'Act I' | 'Act II' | 'Act III';
  name: string;
  giver: string;
  /** Station id of the named NPC who gives and completes this quest. */
  giverStation: string;
  description: string;
  dialogue: string;
  objectives: QuestObjectiveDef[];
  coins: number;
  xpRewards: Partial<Record<SkillName, number>>;
  /** Optional display names when a reward maps onto another skill (e.g. Cooking -> crafting). */
  xpLabels?: Partial<Record<SkillName, string>>;
  itemRewards?: Partial<Record<InventoryKey, number>>;
  /** Items added to the backpack immediately when the quest is accepted. */
  autoGrant?: Partial<Record<InventoryKey, number>>;
  requiredLevel?: { skill: SkillName; level: number };
  /** Earlier quest that must be claimed before this one is available. */
  requires?: string;
  unlocks?: string[];
  title?: string;
  awakeningCrystals?: number;
  /** Display-only aliases for reward names that differ from inventory labels. */
  rewardAliases?: Record<string, string>;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'q1_rations_riverbanks',
    act: 'Act I',
    name: 'Rations & Riverbanks',
    giver: 'Mayor Aldric',
    giverStation: 'quests',
    description: 'Learn fishing, woodcutting and tavern cooking in Emberwood.',
    dialogue:
      'Welcome to Emberwood! Before you cross the bridges, take this spare Fishing Rod and Hatchet. Catch 3 fish along the south riverbank, chop 3 logs, and cook the fish on my Tavern Range.',
    objectives: [
      { id: 'fish', label: 'Catch 3 fish along the river', metric: 'fish', target: 3 },
      { id: 'logs', label: 'Chop 3 logs', metric: 'logs', target: 3 },
      { id: 'cook', label: 'Cook 3 fish on the Tavern Range', metric: 'cookFish', target: 3 },
    ],
    coins: 150,
    xpRewards: { fishing: 250, crafting: 250 },
    xpLabels: { crafting: 'Cooking' },
    itemRewards: { cookedTrout: 5 },
    autoGrant: { fishingRod: 1, bronzeHatchet: 1 },
  },
  {
    id: 'q2_iron_anvil',
    act: 'Act I',
    name: 'Iron & Anvil',
    giver: 'Garrick Ironhand',
    giverStation: 'garrick',
    description: 'Mine copper and tin, smelt Bronze Bars and smith a Bronze Sword.',
    dialogue:
      "A wooden stick won't last long against goblins. Take this Bronze Pickaxe, mine 3 Copper Ore and 3 Tin Ore in the eastern foothills, smelt 3 Bronze Bars at my Furnace, and smith a Bronze Sword on my Anvil.",
    objectives: [
      { id: 'copper', label: 'Mine 3 Copper Ore', metric: 'mineCopper', target: 3 },
      { id: 'tin', label: 'Mine 3 Tin Ore', metric: 'mineTin', target: 3 },
      { id: 'bars', label: 'Smelt 3 Bronze Bars at the Smelting Furnace', metric: 'smeltBronze', target: 3 },
      { id: 'sword', label: 'Smith a Bronze Sword on the Smithing Anvil', metric: 'smithBronzeSword', target: 1 },
    ],
    coins: 0,
    xpRewards: { mining: 300, crafting: 300 },
    xpLabels: { crafting: 'Smithing' },
    itemRewards: { bronzeShield: 1 },
    autoGrant: { bronzePickaxe: 1 },
    rewardAliases: { bronzeShield: 'Bronze Square Shield' },
  },
  {
    id: 'q3_hides_fletching',
    act: 'Act I',
    name: 'Hides, Feathers & Fletching',
    giver: 'Maren Swiftbow',
    giverStation: 'maren',
    description: 'Gather pasture hides and feathers, bury bones and fletch a bow and arrows.',
    dialogue:
      'Want to strike before foes reach your shield? Gather 3 Cowhides and 6 Feathers from the central Livestock Pasture, bury 3 Bones for Prayer, and craft a Shortbow + Bronze Arrows at my Fletching Bench.',
    objectives: [
      { id: 'cowhide', label: 'Gather 3 Cowhides from the Livestock Pasture', metric: 'gatherCowhide', target: 3 },
      { id: 'feathers', label: 'Gather 6 Feathers from the Livestock Pasture', metric: 'gatherFeathers', target: 6 },
      { id: 'bones', label: 'Bury 3 Bones', metric: 'buryBones', target: 3 },
      { id: 'bow', label: 'Fletch a Shortbow at the Fletching Bench', metric: 'craftShortbow', target: 1 },
      { id: 'arrows', label: 'Fletch 15 Bronze Arrows at the Fletching Bench', metric: 'craftBronzeArrows', target: 15 },
    ],
    coins: 0,
    xpRewards: { ranged: 350, crafting: 350, prayer: 350 },
    itemRewards: { leatherBody: 1 },
  },
  {
    id: 'q3b_shearing_season',
    act: 'Act I',
    name: 'Shearing Season',
    giver: 'Farmer Barnaby',
    giverStation: 'farmer_barnaby',
    description: 'Shear 4 Sheep and spin 2 Balls of Wool at Sunvale Homestead.',
    dialogue:
      'Sunvale wool is the softest in the valley! Take these Shears, shear 4 Sheep in my pasture, and spin 2 Balls of Wool at the Spinning Wheel beside the barn. Bring them back for a fine Ranger Cloak.',
    objectives: [
      { id: 'shear', label: 'Shear 4 Sheep at Sunvale Homestead', metric: 'shearSheep', target: 4 },
      { id: 'spin', label: 'Spin 2 Balls of Wool at the Spinning Wheel', metric: 'spinWool', target: 2 },
    ],
    coins: 80,
    xpRewards: { crafting: 450 },
    itemRewards: { rangerCloak: 1 },
    autoGrant: { shears: 1 },
  },
  {
    id: 'q4_vault_vanguard',
    act: 'Act I',
    name: 'Vault & Vanguard',
    giver: 'Captain Roland',
    giverStation: 'roland',
    description: 'Use the Grand Bank Vault, land a Perfect Parry and defeat goblins.',
    dialogue:
      'Step inside the Grand Bank Hall and deposit at least 1 item into your vault so your loot stays safe. Then cross into Whispering Woods, land 1 Perfect Parry in combat, and defeat 3 Goblins.',
    objectives: [
      { id: 'bank', label: 'Deposit at least 1 item into your Bank Vault', metric: 'bankDeposit', target: 1 },
      { id: 'parry', label: 'Land 1 Perfect Parry in combat', metric: 'perfectParry', target: 1 },
      { id: 'goblins', label: 'Defeat 3 Goblins', metric: 'goblins', target: 3 },
    ],
    coins: 300,
    xpRewards: { combat: 400 },
    itemRewards: { ironHelmet: 1 },
    unlocks: ['slayer', 'shortcut_gate'],
    rewardAliases: { ironHelmet: 'Iron Helm' },
  },
  {
    id: 'q5_whispers_quarry',
    act: 'Act II',
    name: 'Whispers in the Quarry',
    giver: 'Archivist Vaelen',
    giverStation: 'archivist',
    description: 'Destroy the rogue Scout Drone in Dwarven Deep Mine and recover its lens.',
    dialogue:
      'Dwarf miners in Ironridge Quarry broke into a sealed chamber inside Dwarven Deep Mine—and a strange machine attacked them! Descend the ladder, destroy the rogue Scout Drone, and bring me its Cracked Aether Lens.',
    objectives: [
      { id: 'lens', label: 'Destroy the Scout Drone in Dwarven Deep Mine', metric: 'scoutDroneLens', target: 1 },
    ],
    coins: 200,
    xpRewards: { combat: 500 },
    requiredLevel: { skill: 'combat', level: 8 },
  },
  {
    id: 'q6_buried_blueprints',
    act: 'Act II',
    name: 'Buried Blueprints',
    giver: 'Archivist Vaelen',
    giverStation: 'archivist',
    description: 'Recover the Ancient Schematic from Shadow Crypt in Murkwater Fen.',
    dialogue:
      'That lens pulses toward Murkwater Fen. Brave the undead inside Shadow Crypt, reach the Quest Relic Altar, and recover the Ancient Schematic.',
    objectives: [
      { id: 'schematic', label: 'Recover the Ancient Schematic in Shadow Crypt', metric: 'ancientSchematic', target: 1 },
    ],
    coins: 250,
    xpRewards: { combat: 600 },
    requires: 'q5_whispers_quarry',
  },
  {
    id: 'q7_conductive_alloy',
    act: 'Act II',
    name: 'Conductive Alloy',
    giver: 'Archivist Vaelen',
    giverStation: 'archivist',
    description: 'Smelt 3 Mithril Bars, defeat the Stone Golem and forge a Resonance Capacitor.',
    dialogue:
      "To anchor a dimensional bridge, smelt 3 Mithril Bars, defeat the Stone Golem in Dwarven Deep Mine for a Storm Core, and forge a Resonance Capacitor at Thrain's Dwarven Forge Hall.",
    objectives: [
      { id: 'mithril', label: 'Smelt 3 Mithril Bars', metric: 'smeltMithril', target: 3 },
      { id: 'core', label: 'Defeat the Stone Golem for a Storm Core', metric: 'stoneGolemCore', target: 1 },
      { id: 'capacitor', label: "Forge a Resonance Capacitor at Thrain's Dwarven Forge Hall", metric: 'craftCapacitor', target: 1 },
    ],
    coins: 300,
    xpRewards: { mining: 700, crafting: 700 },
    requires: 'q6_buried_blueprints',
  },
  {
    id: 'q8_scavenged_matrix',
    act: 'Act II',
    name: 'Scavenged Matrix',
    giver: 'Archivist Vaelen',
    giverStation: 'archivist',
    description: 'Defeat the Dormant Mech in Goblin Warrens and recover its ignition matrix.',
    dialogue:
      'Goblin scavengers in Goblin Warrens dragged a fallen metal sentinel into their tunnels! Defeat the Dormant Mech inside Goblin Warrens and recover its Primary Ignition Matrix.',
    objectives: [
      { id: 'matrix', label: 'Defeat the Dormant Mech in Goblin Warrens', metric: 'dormantMechMatrix', target: 1 },
    ],
    coins: 350,
    xpRewards: { combat: 800 },
    requires: 'q7_conductive_alloy',
  },
  {
    id: 'q9_opening_conduit',
    act: 'Act II',
    name: 'Opening the Conduit',
    giver: 'Archivist Vaelen',
    giverStation: 'archivist',
    description: 'Forge the Rift Beacon at an anvil and place it on the Stone Ruins Pedestal.',
    dialogue:
      'Combine the Cracked Aether Lens, Resonance Capacitor, and Primary Ignition Matrix at any Smithing Anvil to forge the Rift Beacon—then place it right here on the Stone Ruins Pedestal!',
    objectives: [
      { id: 'craft', label: 'Forge the Rift Beacon at any Smithing Anvil', metric: 'craftRiftBeacon', target: 1 },
      { id: 'place', label: 'Place the Rift Beacon on the Stone Ruins Pedestal', metric: 'placeRiftBeacon', target: 1 },
    ],
    coins: 400,
    xpRewards: { crafting: 1000, combat: 500 },
    requires: 'q8_scavenged_matrix',
    unlocks: ['rift_gate'],
  },
  {
    id: 'q10_rust_reboot',
    act: 'Act III',
    name: 'Rust & Reboot',
    giver: 'Unit K-9 "Kestrel"',
    giverStation: 'tech_vendor',
    description: 'Salvage 6 Scrap Piles and mine 4 Titanium Ore in Rust Wastes.',
    dialogue:
      'Welcome to the Iron Lattice, Riftwalker. The Cyber-Forge is starved of parts. Salvage 6 Scrap Piles and mine 4 Titanium Ore in Rust Wastes, then I will unlock full Titanium Smithing for you.',
    objectives: [
      { id: 'scrap', label: 'Salvage 6 Scrap Piles in Rust Wastes', metric: 'salvageScrap', target: 6 },
      { id: 'titanium', label: 'Mine 4 Titanium Ore', metric: 'mineTitanium', target: 4 },
    ],
    coins: 500,
    xpRewards: { mining: 1500, crafting: 1500 },
    xpLabels: { crafting: 'Smithing' },
    requiredLevel: { skill: 'combat', level: 22 },
    requires: 'q9_opening_conduit',
    unlocks: ['titanium_smithing'],
  },
  {
    id: 'q11_sublevel_blackout',
    act: 'Act III',
    name: 'Sub-Level Blackout',
    giver: 'Unit K-9 "Kestrel"',
    giverStation: 'tech_vendor',
    description: 'Defeat the Rogue Turret Core in Coolant Sub-Level and collect 3 Plasma Crystals.',
    dialogue:
      'The Coolant Sub-Level in Silicon Canyon has gone dark. Descend into Coolant Sub-Level, defeat the Rogue Turret Core, and bring back 3 Plasma Crystals. I will unlock the Aether Plasma Blade and Deflector Shield schematics.',
    objectives: [
      { id: 'boss', label: 'Defeat the Rogue Turret Core in Coolant Sub-Level', metric: 'rogueTurretCore', target: 1 },
      { id: 'plasma', label: 'Collect 3 Plasma Crystals', metric: 'collectPlasma', target: 3 },
    ],
    coins: 750,
    xpRewards: { combat: 3500 },
    requiredLevel: { skill: 'combat', level: 28 },
    requires: 'q10_rust_reboot',
    unlocks: ['aether_plasma_blade', 'deflector_shield'],
  },
  {
    id: 'q12_dethroning_overlord',
    act: 'Act III',
    name: 'Dethroning Overlord Prime',
    giver: 'Unit K-9 "Kestrel"',
    giverStation: 'tech_vendor',
    description: 'Breach Reactor Citadel and defeat the raid boss Overlord Prime.',
    dialogue:
      'This is the final strike. Breach Reactor Citadel in the north and defeat Overlord Prime. The Riftwalker title and a Weapon Awakening Crystal (+2) are yours when the core goes dark.',
    objectives: [
      { id: 'overlord', label: 'Defeat Overlord Prime in Reactor Citadel', metric: 'defeatOverlordPrime', target: 1 },
    ],
    coins: 0,
    xpRewards: { combat: 10000 },
    requiredLevel: { skill: 'combat', level: 38 },
    requires: 'q11_sublevel_blackout',
    title: 'Riftwalker',
    awakeningCrystals: 2,
    unlocks: ['riftwalker'],
  },
  {
    id: 'q_echoes_watchtower',
    act: 'Act I',
    name: 'Echoes of the Watchtower',
    giver: 'Astral Wayfinder Lyra',
    giverStation: 'astral_lyra',
    description: 'Defeat 4 Watchtower Skeletons along the northern ridge and recover 3 Fallen Star-Shards for Starfall Sanctuary.',
    dialogue: 'The old watchtower bones still walk the north ridge, scattering fallen starlight across the trail. Defeat 4 Watchtower Skeletons and gather 3 Fallen Star-Shards from them. Bring them to me and I will bind their light into a Starlight Amulet for you.',
    objectives: [
      { id: 'skeletons', label: 'Defeat 4 Watchtower Skeletons along the north ridge', metric: 'watchtowerSkeleton', target: 4 },
      { id: 'shards', label: 'Recover 3 Fallen Star-Shards', metric: 'fallenStarShard', target: 3 },
    ],
    coins: 450,
    xpRewards: { combat: 650 },
    itemRewards: { starlightAmulet: 1 },
  },
  {
    id: 'q_one_that_got_away',
    act: 'Act I',
    name: 'The One That Got Away',
    giver: 'Old Fisherman Pike',
    giverStation: 'fisherman_pike',
    description: 'Catch 3 fish off Mistshore Pier and cook them on Pike’s beach campfire.',
    dialogue: 'There is a monster trout out past Mistshore Pier that has snapped every line I own. Catch 3 fish off the pier, then cook them on my beach campfire. Do that and my spare Sturdy Angler’s Rod is yours.',
    objectives: [
      { id: 'catch', label: 'Catch 3 fish off Mistshore Pier', metric: 'mistshoreFish', target: 3 },
      { id: 'cook', label: 'Cook 3 Mistshore fish on Pike’s beach campfire', metric: 'cookMistshoreFish', target: 3 },
    ],
    coins: 380,
    xpRewards: { fishing: 700, crafting: 450 },
    xpLabels: { crafting: 'Cooking' },
    itemRewards: { sturdyAnglersRod: 1 },
  },
  {
    id: 'q_dwarven_vein_survey',
    act: 'Act I',
    name: 'Dwarven Vein Survey',
    giver: 'Prospector Durnik',
    giverStation: 'prospector_durnik',
    description: 'Mine 5 Mithril Ore on the upper Highland Deep-Vein Terraces.',
    dialogue: 'The upper terraces north of Ironridge Quarry are thick with deep mithril seams, but those Rock Golems make swinging a pick a risky business. Mine 5 Mithril Ore up there and I will fit you with a proper Dwarven Prospector Helm.',
    objectives: [
      { id: 'mithril', label: 'Mine 5 Mithril Ore on the upper terraces', metric: 'mineMithril', target: 5 },
    ],
    coins: 500,
    xpRewards: { mining: 900 },
    itemRewards: { dwarvenProspectorHelm: 1 },
  },
  {
    id: 'q_highland_miners_feast',
    act: 'Act I',
    name: "Highland Miner's Feast",
    giver: 'Brakk Copperkettle',
    giverStation: 'dwarf_provisioner',
    description: 'Gather a hearty feast for the quarry miners at the Highland Dwarf Outpost.',
    dialogue: 'The quarry crews have been swinging picks since dawn. Bring me 4 Iron Ore, 3 Cooked Trout or Cooked Meat, and 2 Redberries, and I will pack them a proper highland feast.',
    objectives: [
      { id: 'iron', label: 'Gather 4 Iron Ore', metric: 'mineIron', target: 4 },
      { id: 'meal', label: 'Cook 3 Cooked Trout or Cooked Meat', metric: 'cookMinerMeal', target: 3 },
      { id: 'berries', label: 'Gather 2 Redberries', metric: 'gatherRedberries', target: 2 },
    ],
    coins: 250,
    xpRewards: { mining: 350, crafting: 350 },
    xpLabels: { crafting: 'Cooking' },
    itemRewards: { steelPickaxe: 1 },
  },
];

export interface QuestObjectiveProgressView {
  def: QuestObjectiveDef;
  progress: number;
  complete: boolean;
}

export interface QuestProgressView {
  def: QuestDef;
  /** Aggregate objective progress across all objectives. */
  progress: number;
  /** Aggregate objective target across all objectives. */
  target: number;
  objectives: QuestObjectiveProgressView[];
  accepted: boolean;
  available: boolean;
  complete: boolean;
  claimed: boolean;
}

export interface QuestStateView {
  quests: QuestProgressView[];
  shortcutUnlocked: boolean;
  ironGateUnlocked: boolean;
  riftUnlocked: boolean;
  slayerUnlocked: boolean;
  titaniumUnlocked: boolean;
  plasmaGearUnlocked: boolean;
}

export const QUEST_BY_ID = new Map(QUESTS.map((quest) => [quest.id, quest]));

/** Maps legacy save quest ids onto the new 12-quest chain. */
export const LEGACY_QUEST_MAP: Record<string, string> = {
  goblin_menace: 'q4_vault_vanguard',
  tavern_timber: 'q1_rations_riverbanks',
  river_supper: 'q1_rations_riverbanks',
  lattice_1: 'q5_whispers_quarry',
  lattice_2: 'q6_buried_blueprints',
  lattice_3: 'q7_conductive_alloy',
  lattice_4: 'q8_scavenged_matrix',
  lattice_5: 'q9_opening_conduit',
  robot_data: 'q10_rust_reboot',
  robot_purge: 'q11_sublevel_blackout',
};

export function questTarget(def: QuestDef): number {
  return def.objectives.reduce((sum, objective) => sum + objective.target, 0);
}
