import type { BossId, FishKind, GearTier, OreKind, RecipeStation, TreeKind } from './progression';

export const MAP_SEED = 74421;
export const MAP_HALF = 140; // The playable world is 280 x 280.
export const WORLD_SIZE = 280;
/** Authored coordinates use a 420-unit design space; everything is tightened to 280. */
export const WORLD_SCALE = WORLD_SIZE / 420;
export const RESOURCE_RESPAWN_MS = 22000;
export const CLEARING_RADIUS = 46;

export type ZoneId = 'village' | 'woods' | 'quarry' | 'outpost' | 'fen' | 'summit' | 'wilderness';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  danger: boolean;
  pvp?: boolean;
  x: number;
  z: number;
  radius: number;
}

export const ZONES: ZoneDef[] = [
  { id: 'village', name: 'Emberwood Village', subtitle: 'Safe hub · Blacksmith, Tavern, Bank, Store & Skill Guild', danger: false, x: 0, z: 52, radius: 48 },
  { id: 'woods', name: 'Whispering Woods', subtitle: 'Oak, willow & yew · Sylvan Ranger Camp and the Moss Giant', danger: true, x: -92, z: 34, radius: 38 },
  { id: 'quarry', name: 'Ironridge Quarry', subtitle: 'Iron & mithril veins · Highland Dwarf Outpost and Stone Golem', danger: true, x: 102, z: 14, radius: 34 },
  { id: 'outpost', name: 'Goblin Outpost', subtitle: 'Goblin scouts & brutes · The Goblin Warlord rules here', danger: true, x: -80, z: -62, radius: 34 },
  { id: 'fen', name: 'Murkwater Fen', subtitle: 'River fishing spots · The Swamp Lich waits in the marsh', danger: true, x: 86, z: 102, radius: 34 },
  { id: 'summit', name: 'Scorched Summit', subtitle: 'North-west peak · Dark knights, ash and the Ember Dragon', danger: true, x: -38, z: -108, radius: 34 },
  { id: 'wilderness', name: 'The Ashlands (Wilderness)', subtitle: 'WILDERNESS - PVP ENABLED · Magic trees, runite & the Chaos Titan', danger: true, pvp: true, x: 86, z: -96, radius: 43 },
];

export const WILDERNESS_CENTER = { x: 86, z: -96 };
export let WILDERNESS_RADIUS = 43;

export type RoadKind = 'cobble' | 'dirt' | 'trail' | 'marsh' | 'mountain' | 'ash';

export interface RoadDef {
  id: string;
  name: string;
  kind: RoadKind;
  halfWidth: number;
  points: Array<[number, number]>;
}

/**
 * Wide natural land roads join every region across the 420 x 420 map. Each road
 * is fully walkable from edge to edge, with no bridge-only bottlenecks.
 */
export const ROADS: RoadDef[] = [
  { id: 'village-woods', name: 'Whispering Trail', kind: 'trail', halfWidth: 3.0, points: [[-10, 62], [-26, 58], [-44, 50], [-62, 43], [-78, 38], [-92, 34], [-102, 28]] },
  { id: 'village-outpost', name: 'Outpost Road', kind: 'dirt', halfWidth: 3.2, points: [[-12, 56], [-20, 46], [-34, 34], [-44, 18], [-52, 0], [-62, -24], [-70, -42], [-72, -52]] },
  { id: 'outpost-summit', name: 'Archway Pass', kind: 'mountain', halfWidth: 2.8, points: [[-72, -52], [-74, -74], [-88, -84], [-84, -94], [-70, -98], [-58, -102], [-48, -108], [-42, -112]] },
  { id: 'village-quarry', name: 'Quarry Road', kind: 'dirt', halfWidth: 3.2, points: [[13, 58], [28, 52], [42, 46], [58, 40], [72, 36], [84, 30], [96, 24], [102, 16]] },
  { id: 'village-south', name: 'Marsh Path', kind: 'dirt', halfWidth: 3.2, points: [[0, 76], [0, 84], [0, 92], [2, 102], [10, 110], [26, 114], [46, 114], [64, 108], [80, 102], [86, 102]] },
  { id: 'village-pond', name: 'Pond Path', kind: 'trail', halfWidth: 2.4, points: [[1.1, 100.6], [-5, 101.2], [-11, 102], [-13.5, 102.4]] },
  { id: 'pasture-loop', name: 'Meadow Ring', kind: 'dirt', halfWidth: 3.0, points: [[47, 44], [47, 31], [47, 4], [47, -25], [20, -25], [-8, -25], [-35, -25], [-35, 4], [-35, 31], [-18, 31], [6, 31], [28, 31], [47, 31], [47, 44]] },
  { id: 'pasture-path', name: 'Meadow Gate Walk', kind: 'trail', halfWidth: 2.3, points: [[0, 50], [1, 42], [3, 31], [5, 24], [6, 20.4]] },
  { id: 'altar-path', name: 'Altar Walk', kind: 'trail', halfWidth: 2.0, points: [[-8, -25], [-8, -28.8]] },
  { id: 'dwarf-spur', name: 'Dwarf Way', kind: 'dirt', halfWidth: 2.6, points: [[84, 30], [91, 34], [95, 38], [97, 41.5]] },
  { id: 'fen-quarry', name: 'Fen Ridge', kind: 'marsh', halfWidth: 2.8, points: [[86, 102], [98, 94], [110, 82], [116, 66], [116, 50], [112, 36], [106, 24], [102, 16]] },
  { id: 'quarry-wilderness', name: 'Ashlands Road', kind: 'ash', halfWidth: 3.0, points: [[102, 16], [100, 2], [96, -16], [88, -38], [80, -62], [78, -82], [84, -92]] },
  { id: 'woods-outpost', name: 'Deep Forest Trail', kind: 'trail', halfWidth: 2.8, points: [[-72, -52], [-82, -42], [-92, -24], [-100, -4], [-102, 14], [-100, 30], [-96, 40], [-95, 49], [-96, 56], [-102, 58], [-114, 60]] },
  { id: 'camp-spur', name: 'Ranger Path', kind: 'trail', halfWidth: 2.2, points: [[-78, 38], [-79, 32], [-81, 26]] },
];

/** Wide stone archways mark the far-north approaches to the Scorched Summit. */
export const ARCHWAYS = [
  { x: -66, z: -99.5, rotation: -0.742, span: 7.4 },
  { x: -49, z: -109, rotation: 0.983, span: 6.8 },
];

export const VILLAGE_CENTER = { x: 0, z: 64 };
/** Runtime radius of the single flat cobblestone plaza disc. */
export const PLAZA_RADIUS = 18;
export const CAMPFIRE = { x: 0, z: 64, radius: 1.55 };
export const SPAWN_POINTS = [
  { x: 0, z: 81.0, yaw: Math.PI },
  { x: -2.4, z: 81.5, yaw: Math.PI + 0.22 },
  { x: 2.4, z: 81.5, yaw: Math.PI - 0.22 },
  { x: 0, z: 82.8, yaw: Math.PI },
];

/** Fenced Skill Guild yard on the east side of Emberwood Village (gate on its north edge). */
export const GUILD_YARD = { x: 28, z: 70, radius: 7.6, gateX: 28, gateZ: 62.4, gateRadius: 1.3 };
export const GUILD_RESOURCES: Array<{ kind: TreeKind | 'rock'; oreTier?: OreKind; x: number; z: number }> = [
  { kind: 'yew', x: 24.4, z: 70.8 },
  { kind: 'rock', oreTier: 'mithril', x: 28.2, z: 73.2 },
  { kind: 'yew', x: 31.4, z: 71.6 },
  { kind: 'rock', oreTier: 'mithril', x: 30.8, z: 67.6 },
  { kind: 'yew', x: 25.4, z: 67.0 },
];

/** Unlockable Quest Shortcut Gate at the Goblin Outpost (unlocks after Goblin Menace). */
export const SHORTCUT_GATE = { x: -64, z: -70, targetX: -44, targetZ: -108 };

/** Large fenced livestock pasture in the central meadow north-east of Emberwood Village (gate on the south side). */
export const PASTURE = { x: 6, z: 2, halfW: 31, halfD: 18 };

export type StationKind =
  | 'campfire'
  | 'furnace'
  | 'anvil'
  | 'hearth'
  | 'alchemy'
  | 'store'
  | 'bounty'
  | 'bank'
  | 'quests'
  | 'guild_gate'
  | 'smelter'
  | 'dwarf_anvil'
  | 'quartermaster'
  | 'campfire_dwarf'
  | 'bank_dwarf'
  | 'fletching'
  | 'slayer'
  | 'campfire_ranger'
  | 'shortcut_gate'
  | 'altar';

export type StationTab = 'hero' | RecipeStation | 'bounty' | 'slayer' | 'bank' | 'quests';

export interface StationDef {
  id: StationKind;
  name: string;
  eyebrow: string;
  description: string;
  verb: string;
  x: number;
  z: number;
  radius: number;
  anchorY: number;
  tab: StationTab;
  /** Recipe station used for proximity checks. */
  recipe?: RecipeStation;
}

export const STATIONS: StationDef[] = [
  {
    id: 'campfire',
    name: 'Village Campfire',
    eyebrow: 'EMBERWOOD VILLAGE',
    description: 'Cook fish, Raw Beef and Raw Chicken over the fire. For stronger food, use the Stone Cooking Range at the Village Tavern.',
    verb: 'Use Village Campfire',
    x: CAMPFIRE.x,
    z: CAMPFIRE.z,
    radius: CAMPFIRE.radius,
    anchorY: 1.9,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'furnace',
    name: 'Smelting Furnace',
    eyebrow: 'BLACKSMITH BUILDING · SMELTING FURNACE',
    description: 'Smelt raw ore into Metal Bars. Bronze needs copper and tin. Iron, steel, mithril and runite bars also need flux.',
    verb: 'Use Smelting Furnace',
    x: -19.4,
    z: 68.1,
    radius: 1.0,
    anchorY: 2.15,
    tab: 'furnace',
    recipe: 'furnace',
  },
  {
    id: 'anvil',
    name: 'Smithing Anvil',
    eyebrow: 'BLACKSMITH BUILDING · SMITHING ANVIL',
    description: 'Forge Swords, Shields, Hatchets and Pickaxes from Bronze, Iron, Steel and Mithril bars.',
    verb: 'Smith at Smithing Anvil',
    x: -18.6,
    z: 71.0,
    radius: 0.9,
    anchorY: 1.75,
    tab: 'anvil',
    recipe: 'anvil',
  },
  {
    id: 'hearth',
    name: 'Stone Cooking Range',
    eyebrow: 'VILLAGE TAVERN · STONE COOKING RANGE',
    description: 'Cook raw fish and meat, or roast Shrimp, Trout and Lobster for higher healing than outdoor campfires.',
    verb: 'Cook at Stone Cooking Range',
    x: 6.2,
    z: 48.9,
    radius: 1.0,
    anchorY: 1.85,
    tab: 'hearth',
    recipe: 'hearth',
  },
  {
    id: 'alchemy',
    name: 'Alchemy Table',
    eyebrow: 'VILLAGE TAVERN · ALCHEMY TABLE',
    description: 'Brew temporary Speed and Strength Potions with Smithing Flux and raw ingredients.',
    verb: 'Brew at Alchemy Table',
    x: 9.0,
    z: 50.4,
    radius: 1.0,
    anchorY: 1.85,
    tab: 'alchemy',
    recipe: 'alchemy',
  },
  {
    id: 'store',
    name: 'General Store',
    eyebrow: 'GENERAL STORE · GOLD COINS',
    description: 'Buy food and supplies with Gold Coins (GP), or sell logs, ores, hides and Ashlands goods for GP.',
    verb: 'Trade at General Store',
    x: -11.2,
    z: 76.5,
    radius: 1.0,
    anchorY: 1.7,
    tab: 'store',
    recipe: 'store',
  },
  {
    id: 'bank',
    name: 'Bank Chest',
    eyebrow: 'EMBERWOOD BANK BUILDING',
    description: 'Deposit and withdraw items. Banked items are completely safe if you are defeated in the Wilderness.',
    verb: 'Open Bank Chest',
    x: 7.8,
    z: 79.2,
    radius: 1.0,
    anchorY: 1.6,
    tab: 'bank',
    recipe: 'bank',
  },
  {
    id: 'quests',
    name: 'Quest Giver',
    eyebrow: 'EMBERWOOD VILLAGE · QUEST GIVER',
    description: 'Three short mini-quests for Gold Coins, bonus XP and the Goblin Outpost Quest Shortcut Gate.',
    verb: 'Talk to Quest Giver',
    x: -5.5,
    z: 48.5,
    radius: 0.9,
    anchorY: 2.25,
    tab: 'quests',
  },
  {
    id: 'bounty',
    name: 'Co-Op Bounty Board',
    eyebrow: 'CO-OP BOUNTY BOARD',
    description: 'Tracks every boss trophy and gathering milestone for the whole room.',
    verb: 'Read Co-Op Bounty Board',
    x: -10.5,
    z: 82.5,
    radius: 0.9,
    anchorY: 2.5,
    tab: 'bounty',
  },
  {
    id: 'guild_gate',
    name: 'Skill Guild Gate',
    eyebrow: 'SKILL GUILD YARD · LV 15+',
    description: 'Opens for heroes with Woodcutting Lv 15+ or Mining Lv 15+. Inside are dense yew trees and mithril veins.',
    verb: 'Inspect Skill Guild Gate',
    x: GUILD_YARD.gateX,
    z: GUILD_YARD.gateZ,
    radius: 1.25,
    anchorY: 2.1,
    tab: 'hero',
  },
  {
    id: 'smelter',
    name: 'Advanced Smeltery',
    eyebrow: 'HIGHLAND DWARF OUTPOST · BLACKSMITH',
    description: 'Dwarf double-batch smeltery. Smelt two bars in one action.',
    verb: 'Use Advanced Smeltery',
    x: 101.0,
    z: 43.5,
    radius: 1.1,
    anchorY: 3.0,
    tab: 'smelter',
    recipe: 'smelter',
  },
  {
    id: 'dwarf_anvil',
    name: 'Smithing Anvil',
    eyebrow: 'HIGHLAND DWARF OUTPOST · BLACKSMITH',
    description: 'Forge Swords, Shields, Hatchets and Pickaxes at the Dwarf Outpost anvil.',
    verb: 'Smith at Dwarf Anvil',
    x: 92.5,
    z: 46.8,
    radius: 0.9,
    anchorY: 1.75,
    tab: 'anvil',
    recipe: 'anvil',
  },
  {
    id: 'quartermaster',
    name: 'Dwarf Armorer',
    eyebrow: 'HIGHLAND DWARF OUTPOST · DWARF ARMORER',
    description: 'Forge Iron and Steel Shields to boost Guard and parry timing. Claim Mining bounties for Gold Coins and bonus Mining XP.',
    verb: 'Talk to Dwarf Armorer',
    x: 105.5,
    z: 50.5,
    radius: 1.0,
    anchorY: 2.1,
    tab: 'quartermaster',
    recipe: 'quartermaster',
  },
  {
    id: 'bank_dwarf',
    name: 'Bank Chest',
    eyebrow: 'HIGHLAND DWARF OUTPOST · BANK CHEST',
    description: 'Secondary Bank Chest. Deposit and withdraw items safely before you enter the Wilderness.',
    verb: 'Open Dwarf Bank Chest',
    x: 109.0,
    z: 50.5,
    radius: 1.0,
    anchorY: 1.6,
    tab: 'bank',
    recipe: 'bank',
  },
  {
    id: 'campfire_dwarf',
    name: 'Dwarf Campfire',
    eyebrow: 'HIGHLAND DWARF OUTPOST',
    description: 'Cook raw fish over the fire. Works the same as every other campfire.',
    verb: 'Use Dwarf Campfire',
    x: 99.5,
    z: 50.8,
    radius: 1.0,
    anchorY: 1.6,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'fletching',
    name: 'Fletching & Leather Bench',
    eyebrow: 'SYLVAN RANGER CAMP · RANGER SHED',
    description: 'Fletch bows from logs, carve Arrows with Logs & Feathers, and stitch Cowhide into Leather Armor at the Ranger Shed.',
    verb: 'Use Fletching & Leather Bench',
    x: -74.2,
    z: 25.5,
    radius: 1.0,
    anchorY: 1.8,
    tab: 'fletching',
    recipe: 'fletching',
  },
  {
    id: 'slayer',
    name: 'Slayer Master',
    eyebrow: 'SYLVAN RANGER CAMP',
    description: 'Takes monster-hunting contracts. Claim Gold Coins and bonus Combat XP, then get the next task.',
    verb: 'Talk to Slayer Master',
    x: -93.0,
    z: 20.0,
    radius: 0.9,
    anchorY: 2.35,
    tab: 'slayer',
  },
  {
    id: 'campfire_ranger',
    name: 'Ranger Campfire',
    eyebrow: 'SYLVAN RANGER CAMP',
    description: 'Cook raw fish over the fire. Works the same as every other campfire.',
    verb: 'Use Ranger Campfire',
    x: -85.0,
    z: 22.5,
    radius: 1.0,
    anchorY: 1.6,
    tab: 'campfire',
    recipe: 'campfire',
  },
  {
    id: 'shortcut_gate',
    name: 'Quest Shortcut Gate',
    eyebrow: 'GOBLIN OUTPOST · QUEST SHORTCUT GATE',
    description: 'Complete the Goblin Menace mini-quest to unlock a fast shortcut from the Goblin Outpost to the Scorched Summit.',
    verb: 'Use Quest Shortcut Gate',
    x: SHORTCUT_GATE.x,
    z: SHORTCUT_GATE.z,
    radius: 1.2,
    anchorY: 2.4,
    tab: 'hero',
  },
  {
    id: 'altar',
    name: 'Prayer Altar',
    eyebrow: 'CENTRAL RUINS · PRAYER ALTAR',
    description: 'Pray at the old stone altar to restore stamina and gain a Prayer buff (+25% damage for 60 seconds).',
    verb: 'Pray at Prayer Altar',
    x: -8,
    z: -32.2,
    radius: 1.35,
    anchorY: 1.75,
    tab: 'hero',
  },
];

export const VILLAGE_STATION_IDS = new Set<StationKind>([
  'campfire',
  'furnace',
  'anvil',
  'hearth',
  'alchemy',
  'store',
  'bounty',
  'bank',
  'quests',
]);

export const GATE_STATION_IDS = new Set<StationKind>(['guild_gate', 'shortcut_gate']);

export interface BuildingDef {
  id: 'forge' | 'tavern' | 'store' | 'bank';
  x: number;
  z: number;
  radius: number;
  rotation: number;
}

/** Village buildings arranged around the spacious perimeter plaza, all faces turned to the campfire. */
export const VILLAGE_BUILDINGS: BuildingDef[] = [
  { id: 'forge', x: -24, z: 71, radius: 4.4, rotation: 1.855 },
  { id: 'tavern', x: 10, z: 45, radius: 4.4, rotation: -0.485 },
  { id: 'store', x: -16, z: 79, radius: 4.1, rotation: 2.324 },
  { id: 'bank', x: 10, z: 84, radius: 4.1, rotation: -2.678 },
];

export interface FactionBuildingDef {
  id: string;
  faction: 'dwarf' | 'ranger';
  kind: 'dwarfHall' | 'dwarfStore' | 'treehouse' | 'tent' | 'slayerTent' | 'rangerShed';
  x: number;
  z: number;
  radius: number;
  rotation: number;
}

/** Faction village buildings. Resources and ponds stay clear of these. */
export const FACTION_BUILDINGS: FactionBuildingDef[] = [
  { id: 'dwarf-hall', faction: 'dwarf', kind: 'dwarfHall', x: 94, z: 42, radius: 3.2, rotation: 0.15 },
  { id: 'dwarf-vault', faction: 'dwarf', kind: 'dwarfStore', x: 107, z: 45.5, radius: 2.6, rotation: -0.45 },
  { id: 'ranger-treehouse-a', faction: 'ranger', kind: 'treehouse', x: -90, z: 16, radius: 2.1, rotation: 0.3 },
  { id: 'ranger-treehouse-b', faction: 'ranger', kind: 'treehouse', x: -78, z: 14, radius: 2.1, rotation: -0.4 },
  { id: 'ranger-shed', faction: 'ranger', kind: 'rangerShed', x: -76, z: 22, radius: 2.3, rotation: 0.25 },
  { id: 'ranger-tent', faction: 'ranger', kind: 'tent', x: -92, z: 26, radius: 1.8, rotation: 0.55 },
  { id: 'ranger-slayer-tent', faction: 'ranger', kind: 'slayerTent', x: -96, z: 18, radius: 1.7, rotation: -0.4 },
];

export interface FishingSpotDef {
  id: string;
  fish: FishKind;
  x: number;
  z: number;
  /** Dock/ripple facing angle toward the shore. */
  facing: number;
  dock: boolean;
}

/** Shimmering fishing spots along the village riverbank, fen river and south fen bank. */
export const FISHING_SPOTS: FishingSpotDef[] = [
  // Winding river spots between Whispering Woods and Emberwood Village.
  { id: 'fish-shrimp-1', fish: 'shrimp', x: 12.5, z: 89.0, facing: -1.6, dock: true },
  { id: 'fish-shrimp-2', fish: 'shrimp', x: -14.0, z: 88.6, facing: 1.6, dock: true },
  { id: 'fish-trout-1', fish: 'trout', x: -58.0, z: 64.8, facing: -1.5, dock: true },
  { id: 'fish-trout-2', fish: 'trout', x: -110.0, z: 52.8, facing: 0.2, dock: false },
  // Murkwater Fen lobster spots over the fen pools and lake.
  { id: 'fish-lobster-1', fish: 'lobster', x: 106.0, z: 113.0, facing: 1.43, dock: true },
  { id: 'fish-lobster-2', fish: 'lobster', x: 115.0, z: 110.5, facing: 1.83, dock: true },
  // Dedicated Emberwood Fishing Pond, south-west of the village across the river bridge.
  { id: 'fish-pond-shrimp', fish: 'shrimp', x: -22.0, z: 103.0, facing: -1.2, dock: true },
  { id: 'fish-pond-trout', fish: 'trout', x: -36.0, z: 108.5, facing: 0.4, dock: true },
  { id: 'fish-pond-lobster', fish: 'lobster', x: -29.0, z: 114.0, facing: 1.9, dock: true },
];

export const COBBLE_SPOKES: Array<Array<[number, number]>> = [
  // Clean walkways from the plaza to each building's front apron (never through a building).
  [[0, 64], [-7, 66.2], [-13.5, 68.3]],
  [[0, 64], [-3.2, 57.6], [3.2, 52.6]],
  [[0, 64], [-5, 69.7], [-9.6, 73.6]],
  [[0, 64], [5, 69.5], [7.2, 75.8]],
  [[0, 64], [9, 64.6], [17, 63.8], [24, 62.8]],
  [[0, 64], [-0.4, 56.5], [0, 50.2]],
];

export type EnemyKind = 'spider' | 'rockCrab' | 'goblinScout' | 'goblinBrute' | 'skeleton' | 'darkKnight';

export interface EnemyDef {
  name: string;
  maxHp: number;
  damage: number;
  speed: number;
  scale: number;
  killXp: number;
  respawn: number;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  spider: { name: 'Giant Spider', maxHp: 12, damage: 10, speed: 2.75, scale: 1.12, killXp: 26, respawn: 11 },
  rockCrab: { name: 'Rock Crab', maxHp: 18, damage: 12, speed: 1.75, scale: 1.08, killXp: 34, respawn: 13 },
  goblinScout: { name: 'Goblin Scout', maxHp: 16, damage: 12, speed: 2.9, scale: 0.95, killXp: 32, respawn: 10 },
  goblinBrute: { name: 'Goblin Brute', maxHp: 30, damage: 19, speed: 2.15, scale: 1.22, killXp: 52, respawn: 14 },
  skeleton: { name: 'Skeleton', maxHp: 22, damage: 15, speed: 2.35, scale: 1.02, killXp: 44, respawn: 12 },
  darkKnight: { name: 'Dark Knight', maxHp: 38, damage: 22, speed: 2.45, scale: 1.12, killXp: 68, respawn: 15 },
};

export interface EnemySpawnDef {
  type: EnemyKind;
  home: { x: number; z: number };
  patrol: Array<{ x: number; z: number }>;
  zone: ZoneId;
  leash: number;
}

export const ENEMY_SPAWNS: EnemySpawnDef[] = [
  // Whispering Woods: Giant Spiders.
  { type: 'spider', home: { x: -102, z: 74 }, patrol: [{ x: -98, z: 78 }, { x: -106, z: 78 }, { x: -104, z: 70 }, { x: -98, z: 70 }], zone: 'woods', leash: 13 },
  { type: 'spider', home: { x: -70, z: 30 }, patrol: [{ x: -64, z: 34 }, { x: -72, z: 36 }, { x: -78, z: 28 }, { x: -66, z: 24 }], zone: 'woods', leash: 13 },
  { type: 'spider', home: { x: -116, z: 22 }, patrol: [{ x: -112, z: 26 }, { x: -120, z: 26 }, { x: -118, z: 16 }, { x: -110, z: 18 }], zone: 'woods', leash: 12 },
  // Ironridge Quarry: Rock Crabs.
  { type: 'rockCrab', home: { x: 124, z: 20 }, patrol: [{ x: 120, z: 24 }, { x: 128, z: 22 }, { x: 126, z: 14 }, { x: 120, z: 16 }], zone: 'quarry', leash: 11 },
  { type: 'rockCrab', home: { x: 84, z: 10 }, patrol: [{ x: 78, z: 14 }, { x: 86, z: 18 }, { x: 90, z: 8 }, { x: 82, z: 4 }], zone: 'quarry', leash: 11 },
  { type: 'rockCrab', home: { x: 122, z: -8 }, patrol: [{ x: 128, z: -4 }, { x: 118, z: -12 }, { x: 124, z: -16 }, { x: 130, z: -10 }], zone: 'quarry', leash: 11 },
  { type: 'rockCrab', home: { x: 88, z: -10 }, patrol: [{ x: 84, z: -6 }, { x: 92, z: -4 }, { x: 94, z: -14 }, { x: 82, z: -16 }], zone: 'quarry', leash: 11 },
  // Goblin Outpost: Scouts and Brutes.
  { type: 'goblinScout', home: { x: -94, z: -48 }, patrol: [{ x: -88, z: -46 }, { x: -96, z: -44 }, { x: -100, z: -52 }, { x: -90, z: -54 }], zone: 'outpost', leash: 12 },
  { type: 'goblinScout', home: { x: -56, z: -72 }, patrol: [{ x: -54, z: -68 }, { x: -58, z: -76 }, { x: -50, z: -76 }, { x: -62, z: -68 }], zone: 'outpost', leash: 12 },
  { type: 'goblinScout', home: { x: -96, z: -74 }, patrol: [{ x: -92, z: -72 }, { x: -98, z: -78 }, { x: -102, z: -70 }, { x: -94, z: -68 }], zone: 'outpost', leash: 12 },
  { type: 'goblinBrute', home: { x: -100, z: -58 }, patrol: [{ x: -96, z: -62 }, { x: -104, z: -62 }, { x: -102, z: -52 }, { x: -94, z: -54 }], zone: 'outpost', leash: 12 },
  { type: 'goblinBrute', home: { x: -64, z: -84 }, patrol: [{ x: -60, z: -86 }, { x: -68, z: -88 }, { x: -66, z: -78 }, { x: -58, z: -80 }], zone: 'outpost', leash: 12 },
  // Murkwater Fen: Skeletons.
  { type: 'skeleton', home: { x: 66, z: 98 }, patrol: [{ x: 62, z: 100 }, { x: 70, z: 102 }, { x: 68, z: 94 }, { x: 60, z: 96 }], zone: 'fen', leash: 12 },
  { type: 'skeleton', home: { x: 110, z: 128 }, patrol: [{ x: 108, z: 130 }, { x: 114, z: 134 }, { x: 116, z: 126 }, { x: 108, z: 124 }], zone: 'fen', leash: 12 },
  { type: 'skeleton', home: { x: 84, z: 130 }, patrol: [{ x: 80, z: 128 }, { x: 88, z: 132 }, { x: 86, z: 136 }, { x: 80, z: 134 }], zone: 'fen', leash: 12 },
  { type: 'skeleton', home: { x: 92, z: 120 }, patrol: [{ x: 88, z: 118 }, { x: 98, z: 122 }, { x: 96, z: 128 }, { x: 88, z: 124 }], zone: 'fen', leash: 12 },
  // Scorched Summit: Dark Knights.
  { type: 'darkKnight', home: { x: -58, z: -118 }, patrol: [{ x: -64, z: -122 }, { x: -54, z: -124 }, { x: -62, z: -112 }, { x: -52, z: -114 }], zone: 'summit', leash: 13 },
  { type: 'darkKnight', home: { x: -18, z: -104 }, patrol: [{ x: -14, z: -108 }, { x: -22, z: -100 }, { x: -24, z: -108 }, { x: -12, z: -112 }], zone: 'summit', leash: 13 },
  { type: 'darkKnight', home: { x: -30, z: -128 }, patrol: [{ x: -24, z: -130 }, { x: -36, z: -132 }, { x: -32, z: -124 }, { x: -22, z: -124 }], zone: 'summit', leash: 13 },
  { type: 'darkKnight', home: { x: -14, z: -132 }, patrol: [{ x: -10, z: -136 }, { x: -20, z: -136 }, { x: -16, z: -126 }, { x: -8, z: -126 }], zone: 'summit', leash: 13 },
  // The Ashlands (Wilderness): two Dark Knights guard the Chaos Titan road.
  { type: 'darkKnight', home: { x: 68, z: -112 }, patrol: [{ x: 64, z: -108 }, { x: 72, z: -116 }, { x: 74, z: -106 }, { x: 64, z: -118 }], zone: 'wilderness', leash: 12 },
  { type: 'darkKnight', home: { x: 104, z: -110 }, patrol: [{ x: 110, z: -114 }, { x: 100, z: -106 }, { x: 106, z: -118 }, { x: 96, z: -114 }], zone: 'wilderness', leash: 12 },
  // Transition trails: wandering low-level enemies between the regions.
  { type: 'spider', home: { x: -58, z: 48 }, patrol: [{ x: -54, z: 50 }, { x: -62, z: 52 }, { x: -60, z: 44 }, { x: -52, z: 46 }], zone: 'village', leash: 10 },
  { type: 'goblinScout', home: { x: -48, z: -36 }, patrol: [{ x: -44, z: -32 }, { x: -52, z: -38 }, { x: -50, z: -30 }, { x: -42, z: -40 }], zone: 'outpost', leash: 10 },
  { type: 'rockCrab', home: { x: 74, z: 22 }, patrol: [{ x: 70, z: 26 }, { x: 78, z: 26 }, { x: 76, z: 18 }, { x: 70, z: 18 }], zone: 'quarry', leash: 9 },
];

export type BossModel = 'mossGiant' | 'stoneGolem' | 'goblinWarlord' | 'swampLich' | 'emberDragon' | 'chaosTitan';

export interface BossDef {
  id: BossId;
  name: string;
  zone: ZoneId;
  x: number;
  z: number;
  model: BossModel;
  maxHp: number;
  slamRadius: number;
  slamDamage: number;
  telegraph: number;
  slamTotal: number;
  slamCooldown: number;
  chaseSpeed: number;
  arenaRadius: number;
  aggroRadius: number;
  trophy: string;
  trophyDesc: string;
  slamColor: number;
  slamEdge: number;
  accent: number;
  scale: number;
  /** Fraction of incoming damage ignored (Stone Golem's stone hide). */
  defense?: number;
  moveStyle?: 'steady' | 'lunge' | 'blink' | 'burst';
  engageRange?: number;
  lungeDistance?: number;
  lungeCooldown?: number;
  blinkDistance?: number;
  blinkCooldown?: number;
}

export const BOSS_DEFS: BossDef[] = [
  {
    id: 'mossGiant',
    name: 'Moss Giant',
    zone: 'woods',
    x: -116,
    z: 36,
    model: 'mossGiant',
    maxHp: 650,
    slamRadius: 7,
    slamDamage: 30,
    telegraph: 0.85,
    slamTotal: 1.5,
    slamCooldown: 0.85,
    chaseSpeed: 1.45,
    arenaRadius: 12.5,
    aggroRadius: 16,
    trophy: "Moss Giant's Heart",
    trophyDesc: 'A slow-beating seed of ancient forest strength.',
    slamColor: 0x7dff8a,
    slamEdge: 0xc8ffb0,
    accent: 0x7db35c,
    scale: 2.1,
    moveStyle: 'steady',
    engageRange: 4.8,
  },
  {
    id: 'stoneGolem',
    name: 'Stone Golem',
    zone: 'quarry',
    x: 114,
    z: 6,
    model: 'stoneGolem',
    maxHp: 950,
    slamRadius: 6.5,
    slamDamage: 28,
    telegraph: 0.95,
    slamTotal: 1.65,
    slamCooldown: 1.0,
    chaseSpeed: 1.05,
    arenaRadius: 12.5,
    aggroRadius: 16,
    trophy: 'Stone Golem Core',
    trophyDesc: 'A humming rune stone from the heart of Ironridge.',
    slamColor: 0xffb347,
    slamEdge: 0xffe0a3,
    accent: 0xb9a57a,
    scale: 2.15,
    defense: 0.25,
    moveStyle: 'steady',
    engageRange: 5.6,
  },
  {
    id: 'goblinWarlord',
    name: 'Goblin Warlord',
    zone: 'outpost',
    x: -86,
    z: -62,
    model: 'goblinWarlord',
    maxHp: 350,
    slamRadius: 5.6,
    slamDamage: 18,
    telegraph: 0.45,
    slamTotal: 1.05,
    slamCooldown: 0.75,
    chaseSpeed: 3.15,
    arenaRadius: 12.5,
    aggroRadius: 16,
    trophy: "Warlord's Banner",
    trophyDesc: 'The torn war banner of the goblin camp.',
    slamColor: 0xffb43a,
    slamEdge: 0xffe9a8,
    accent: 0xff6b4a,
    scale: 2.0,
    moveStyle: 'lunge',
    engageRange: 4.4,
    lungeDistance: 3.4,
    lungeCooldown: 2.6,
  },
  {
    id: 'swampLich',
    name: 'Swamp Lich',
    zone: 'fen',
    x: 96,
    z: 112,
    model: 'swampLich',
    maxHp: 800,
    slamRadius: 9,
    slamDamage: 34,
    telegraph: 1.2,
    slamTotal: 2.0,
    slamCooldown: 1.0,
    chaseSpeed: 2.05,
    arenaRadius: 13,
    aggroRadius: 17,
    trophy: "Lich's Phylactery",
    trophyDesc: 'A cold green vessel that still whispers in the marsh.',
    slamColor: 0x9b4dff,
    slamEdge: 0xd8b8ff,
    accent: 0x6de3c1,
    scale: 2.05,
    moveStyle: 'blink',
    engageRange: 7.6,
    blinkDistance: 4.6,
    blinkCooldown: 3.0,
  },
  {
    id: 'emberDragon',
    name: 'Ember Dragon',
    zone: 'summit',
    x: -38,
    z: -114,
    model: 'emberDragon',
    maxHp: 1800,
    slamRadius: 14,
    slamDamage: 42,
    telegraph: 1.0,
    slamTotal: 1.8,
    slamCooldown: 0.85,
    chaseSpeed: 3.0,
    arenaRadius: 15,
    aggroRadius: 19,
    trophy: 'Ember Dragon Scale',
    trophyDesc: 'A burning scale from the endgame dragon of the summit.',
    slamColor: 0xd91f4a,
    slamEdge: 0xff4d6d,
    accent: 0xff7a2f,
    scale: 2.5,
    moveStyle: 'lunge',
    engageRange: 9.5,
    lungeDistance: 5.5,
    lungeCooldown: 2.8,
  },
  {
    id: 'chaosTitan',
    name: 'Chaos Titan',
    zone: 'wilderness',
    x: 102,
    z: -84,
    model: 'chaosTitan',
    maxHp: 2200,
    slamRadius: 10,
    slamDamage: 38,
    telegraph: 0.8,
    slamTotal: 1.5,
    slamCooldown: 1.1,
    chaseSpeed: 2.6,
    arenaRadius: 14,
    aggroRadius: 18,
    trophy: 'Chaos Titan Core',
    trophyDesc: 'A fractured heart of Ashlands fire and wild magic.',
    slamColor: 0x9b4dff,
    slamEdge: 0xff4d6d,
    accent: 0xff4b3a,
    scale: 2.5,
    moveStyle: 'burst',
    engageRange: 6.2,
  },
];

export interface HeroTheme {
  name: string;
  tunic: number;
  tunicDark: number;
  accent: number;
  leather: number;
  cloak: number;
  skin: number;
  hair: number;
  pants: number;
  boots: number;
  trailA: number;
  trailB: number;
  css: string;
}

export const PLAYER_THEMES: HeroTheme[] = [
  {
    name: 'Moss Ranger',
    tunic: 0x2f7f6b,
    tunicDark: 0x235f53,
    accent: 0xe0b153,
    leather: 0x6a432c,
    cloak: 0x1d4b43,
    skin: 0xe6b187,
    hair: 0x5c3622,
    pants: 0x3b4058,
    boots: 0x3c2a21,
    trailA: 0xffb24a,
    trailB: 0xfff3c7,
    css: '#49b89c',
  },
  {
    name: 'Ember Knight',
    tunic: 0xa4432f,
    tunicDark: 0x7d3024,
    accent: 0xf2c65c,
    leather: 0x53352a,
    cloak: 0x7e2f2b,
    skin: 0x9a6544,
    hair: 0x241815,
    pants: 0x3a3442,
    boots: 0x2c211e,
    trailA: 0xff8a3c,
    trailB: 0xffe6a8,
    css: '#f07a55',
  },
  {
    name: 'Tide Warden',
    tunic: 0x3b609f,
    tunicDark: 0x2b4779,
    accent: 0xe8d18e,
    leather: 0x6e4b36,
    cloak: 0x243a67,
    skin: 0xf0c39b,
    hair: 0xd8b56c,
    pants: 0x2d334b,
    boots: 0x342a26,
    trailA: 0x65d8ec,
    trailB: 0xeefcff,
    css: '#6ea8ff',
  },
  {
    name: 'Dusk Mystic',
    tunic: 0x79488f,
    tunicDark: 0x5c3470,
    accent: 0xf3ae63,
    leather: 0x4f342f,
    cloak: 0x402755,
    skin: 0x72503d,
    hair: 0x181418,
    pants: 0x2f2a3d,
    boots: 0x261d24,
    trailA: 0xe68cff,
    trailB: 0xffe5ff,
    css: '#c48bea',
  },
];

export const CALLSIGNS = [
  'Rowan', 'Briar', 'Ash', 'Wren', 'Tamsin', 'Orin', 'Marlo', 'Juniper',
  'Fenn', 'Sable', 'Elowen', 'Corin', 'Hollis', 'Lark', 'Pippin', 'Quill',
];

export interface GatherableLayout {
  id: string;
  kind: TreeKind | 'rock' | FishKind;
  oreTier?: OreKind;
  x: number;
  z: number;
  scale: number;
  radius: number;
  rotation: number;
  maxHits: number;
  variant: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  tag: string;
  disabled?: boolean;
  /** Optional second endpoint: when present the collider is a solid capsule segment. */
  x2?: number;
  z2?: number;
  /** Internal spatial-query stamp so multi-cell segments are tested once per push-out. */
  stamp?: number;
}

// ---------------------------------------------------------------------------
// 280 x 280 world tightening
// Every authored coordinate above lives in a 420-unit design space. Scale all
// positions once here so the whole world fits a dense 280 x 280 landmass and
// every module (3D world, collision, minimap, world map) agrees on the result.
// ---------------------------------------------------------------------------
// World coordinates above are authored directly in the final 280 x 280 space.
// WORLD_SCALE remains exported for legacy helpers that still reference the old design space.


export const BOSS_BY_ID = new Map(BOSS_DEFS.map((def) => [def.id, def]));
export const ZONE_BY_ID = new Map(ZONES.map((zone) => [zone.id, zone]));
export const STATION_BY_ID = new Map(STATIONS.map((station) => [station.id, station]));

export function requiredToolLabel(required: GearTier | null, kind: 'tree' | 'ore'): string {
  switch (required) {
    case 'bronze':
      return kind === 'tree' ? 'Bronze Hatchet' : 'Bronze Pickaxe';
    case 'iron':
      return kind === 'tree' ? 'Iron Hatchet' : 'Iron Pickaxe';
    case 'steel':
      return kind === 'tree' ? 'Steel Hatchet' : 'Steel Pickaxe';
    case 'mithril':
      return kind === 'tree' ? 'Mithril Hatchet' : 'Mithril Pickaxe';
    default:
      return '';
  }
}
